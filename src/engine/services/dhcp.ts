import type { DhcpService, HostInterface, HostNode, ServerNode } from '../../schemas/mission-types'
import { intToIpv4, ipv4ToInt, isHostAddress, isValidIpv4 } from '../addressing/ipv4'
import { macOf } from '../core/state'
import type { NetworkState } from '../core/types'
import { deliverFrame } from '../ethernet/l2'

export interface DhcpLease {
  ip: string
  prefix: number
  gateway: string
  dns: string
  serverId: string
  serverName: string
}

export interface DhcpResolution {
  ok: boolean
  lease?: DhcpLease
  reasonCode?: string
  reasonMessage?: string
}

/**
 * Equipos que reciben una trama de difusión del cliente (mismo dominio L2).
 * Se usa una copia sin cachés para que calcular una concesión no altere tablas MAC.
 */
function broadcastRecipientIds(state: NetworkState, host: HostNode, iface: HostInterface): Set<string> {
  const temp: NetworkState = {
    nodes: state.nodes,
    links: state.links,
    runtime: { arp: {}, macTables: {}, nat: {} },
  }
  const delivery = deliverFrame(
    temp,
    { nodeId: host.id, physicalInterfaceId: iface.id, tag: null },
    { srcMac: macOf(state, host.id, iface.id), dstMac: null },
  )
  return new Set(delivery.recipients.map((r) => r.nodeId))
}

interface ServerPick {
  server?: ServerNode
  disabledServer?: ServerNode
}

/** Busca un servidor DHCP alcanzable por difusión desde el cliente. */
function pickServer(state: NetworkState, host: HostNode, iface: HostInterface): ServerPick {
  const recipients = broadcastRecipientIds(state, host, iface)
  const pick: ServerPick = {}
  for (const node of state.nodes) {
    if (node.kind !== 'server' || !recipients.has(node.id)) continue
    const dhcp = node.services?.dhcp
    if (!dhcp) continue
    if (dhcp.enabled) {
      pick.server = node
      return pick
    }
    pick.disabledServer ??= node
  }
  return pick
}

/** Direcciones ya ocupadas en la red: estáticas, routers, puerta de enlace y DNS del pool. */
function staticUsedIps(state: NetworkState, dhcp: DhcpService): Set<string> {
  const used = new Set<string>()
  if (isValidIpv4(dhcp.gateway)) used.add(dhcp.gateway)
  if (isValidIpv4(dhcp.dns)) used.add(dhcp.dns)
  for (const node of state.nodes) {
    if (node.kind === 'router') {
      for (const iface of node.interfaces) {
        if (iface.ip !== null && iface.prefix !== null) used.add(iface.ip)
        for (const sub of iface.subinterfaces) used.add(sub.ip)
      }
    } else if (node.kind === 'pc' || node.kind === 'server') {
      for (const iface of node.interfaces) {
        if (!iface.dhcp) used.add(iface.ip)
      }
    }
  }
  return used
}

function pickFromPool(dhcp: DhcpService, used: Set<string>): string | undefined {
  if (!isValidIpv4(dhcp.poolStart) || !isValidIpv4(dhcp.poolEnd)) return undefined
  const start = ipv4ToInt(dhcp.poolStart)
  const end = ipv4ToInt(dhcp.poolEnd)
  if (start > end) return undefined
  const limit = Math.min(end, start + 4096)
  for (let n = start; n <= limit; n++) {
    const ip = intToIpv4(n)
    if (!isHostAddress(ip, dhcp.prefix)) continue
    if (used.has(ip)) continue
    return ip
  }
  return undefined
}

/**
 * Concesión DHCP determinista: busca un servidor DHCP alcanzable en la red local del cliente
 * y le asigna la primera dirección libre de su rango. Las concesiones se calculan en orden
 * de nodos, de modo que dos clientes nunca reciben la misma IP.
 */
export function resolveDhcpLease(state: NetworkState, nodeId: string, interfaceId: string): DhcpResolution {
  const node = state.nodes.find((n) => n.id === nodeId)
  if (!node || (node.kind !== 'pc' && node.kind !== 'server')) {
    return { ok: false, reasonCode: 'dhcpNoServer', reasonMessage: `${nodeId} no es un equipo cliente.` }
  }
  const iface = node.interfaces.find((i) => i.id === interfaceId) ?? node.interfaces[0]
  if (!iface || !iface.dhcp) {
    return { ok: false, reasonCode: 'dhcpNoServer', reasonMessage: `${node.name} no usa DHCP en ${iface?.name ?? 'su interfaz'}.` }
  }
  if (!iface.adminUp) {
    return {
      ok: false,
      reasonCode: 'interfaceDown',
      reasonMessage: `La interfaz ${iface.name} de ${node.name} está desactivada.`,
    }
  }

  const pick = pickServer(state, node, iface)
  const server = pick.server
  if (!server) {
    if (pick.disabledServer) {
      return {
        ok: false,
        reasonCode: 'dhcpServiceDown',
        reasonMessage: `El servicio DHCP de ${pick.disabledServer.name} está detenido: ${node.name} no recibe dirección IP.`,
      }
    }
    return {
      ok: false,
      reasonCode: 'dhcpNoServer',
      reasonMessage: `${node.name} no recibe respuesta DHCP: no hay ningún servidor DHCP en su red local.`,
    }
  }
  const dhcp = server.services?.dhcp
  if (!dhcp) {
    return {
      ok: false,
      reasonCode: 'dhcpServiceDown',
      reasonMessage: `El servidor ${server.name} no tiene servicio DHCP.`,
    }
  }

  const used = staticUsedIps(state, dhcp)
  for (const other of state.nodes) {
    if (other.kind !== 'pc' && other.kind !== 'server') continue
    for (const otherIface of other.interfaces) {
      if (other.id === node.id && otherIface.id === iface.id) {
        const ip = pickFromPool(dhcp, used)
        if (!ip) {
          return {
            ok: false,
            reasonCode: 'dhcpPoolExhausted',
            reasonMessage: `El servidor DHCP ${server.name} no tiene direcciones libres en su rango para ${node.name}.`,
          }
        }
        used.add(ip)
        return {
          ok: true,
          lease: {
            ip,
            prefix: dhcp.prefix,
            gateway: dhcp.gateway,
            dns: dhcp.dns,
            serverId: server.id,
            serverName: server.name,
          },
        }
      }
      if (!otherIface.dhcp || !otherIface.adminUp) continue
      const otherPick = pickServer(state, other, otherIface)
      const otherPool = otherPick.server?.services?.dhcp
      if (!otherPool) continue
      const otherIp = pickFromPool(otherPool, used)
      if (otherIp) used.add(otherIp)
    }
  }
  return {
    ok: false,
    reasonCode: 'dhcpNoServer',
    reasonMessage: `${node.name} no recibe respuesta DHCP.`,
  }
}
