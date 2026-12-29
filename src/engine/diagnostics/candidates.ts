import {
  isHostNode,
  isRouterNode,
  isSwitchNode,
  type HostNode,
  type MissionNode,
  type RouterNode,
  type SwitchNode,
  type WifiPower,
  type WifiSecurity,
} from '../../schemas/mission-types'
import { firstHostOf, intToIpv4, ipv4ToInt, isValidIpv4, lastHostOf, networkOf, sameSubnet, subnetInfo } from '../addressing/ipv4'
import { sortIps } from '../addressing/ipv4-extra'
import { allL3Units, getNode, hostUnit, routerUnits } from '../core/state'
import type { NetworkState } from '../core/types'

function hostOf(node: MissionNode): HostNode | undefined {
  return isHostNode(node) ? node : undefined
}

/**
 * Candidatos de dirección IP para un host. Incluye valores plausibles (correctos y erróneos):
 * dirección actual, direcciones de red/difusión, primeras direcciones de su subred,
 * gateways y direcciones de otros equipos.
 */
export function addressCandidates(state: NetworkState, nodeId: string, interfaceId: string): string[] {
  const node = getNode(state, nodeId)
  const host = hostOf(node ?? ({} as MissionNode))
  if (!host) return []
  const iface = host.interfaces.find((i) => i.id === interfaceId) ?? host.interfaces[0]
  if (!iface) return []
  const candidates = new Set<string>()
  candidates.add(iface.ip)
  candidates.add(iface.gateway)
  const info = subnetInfo(iface.ip, iface.prefix)
  candidates.add(info.network)
  candidates.add(info.broadcast)
  const netInt = ipv4ToInt(info.network)
  const size = info.total
  for (let i = 1; i <= Math.min(size - 1, 8); i++) {
    if (info.prefix >= 31 || i < size - 1) candidates.add(intToIpv4(netInt + i))
  }
  // Direcciones de host habituales y cercanas a la actual (para poder cambiar a una IP libre)
  const currentOffset = ipv4ToInt(iface.ip) - ipv4ToInt(info.network)
  const hostSpace = size > 2 ? size - 2 : 0
  const plausibleOffsets = [10, 11, 20, 21, 30, 40, 50, 70, 100, currentOffset + 1, currentOffset + 2, currentOffset + 3]
  for (const offset of plausibleOffsets) {
    if (offset >= 1 && offset <= hostSpace) candidates.add(intToIpv4(netInt + offset))
  }
  if (size > 3) {
    candidates.add(intToIpv4(netInt + size - 2))
    candidates.add(intToIpv4(netInt + size - 1))
  }
  // Si la IP actual no encaja con la puerta de enlace (por ejemplo, está en otra subred),
  // se añaden también direcciones de host libres de la subred de la puerta de enlace.
  if (isValidIpv4(iface.gateway)) {
    const gwInfo = subnetInfo(iface.gateway, iface.prefix)
    candidates.add(gwInfo.network)
    candidates.add(gwInfo.broadcast)
    candidates.add(gwInfo.firstHost)
    const gwNetInt = ipv4ToInt(gwInfo.network)
    const gwHostSpace = gwInfo.total > 2 ? gwInfo.total - 2 : 0
    for (const offset of [10, 11, 20, 21, 30, 40, 50, 70, 100]) {
      if (offset >= 1 && offset <= gwHostSpace) candidates.add(intToIpv4(gwNetInt + offset))
    }
  }
  for (const unit of allL3Units(state)) {
    if (unit.nodeId === nodeId) continue
    if (unit.nodeId === host.id) continue
    candidates.add(unit.ip)
  }
  // Otras direcciones del mismo equipo (no deberían ser candidatas, se excluyen)
  candidates.delete('')
  return sortIps([...candidates].filter((ip) => isValidIpv4(ip))).slice(0, 32)
}

export function maskCandidates(current: number): number[] {
  const base = [24, 25, 26, 27, 28, 29, 30]
  if (!base.includes(current)) base.push(current)
  return [...new Set(base)].sort((a, b) => a - b)
}

/** Candidatos de puerta de enlace: IPs de routers y extremos de subred (x.x.x.1, x.x.x.254...). */
export function gatewayCandidates(state: NetworkState, nodeId: string): string[] {
  const candidates = new Set<string>()
  const node = getNode(state, nodeId)
  if (node && isHostNode(node)) {
    const iface = node.interfaces[0]
    candidates.add(iface.gateway)
    const info = subnetInfo(iface.ip, iface.prefix)
    if (info.prefix <= 30) {
      candidates.add(info.firstHost)
      candidates.add(info.lastHost)
      const net = ipv4ToInt(info.network)
      if (info.total >= 16) {
        candidates.add(intToIpv4(net + 254))
      }
    }
  }
  for (const n of state.nodes) {
    if (isRouterNode(n)) {
      for (const unit of routerUnits(state, n)) candidates.add(unit.ip)
    }
    if (isHostNode(n) && n.id !== nodeId) {
      // Algunos errores típicos usan la IP de un servidor como gateway
      if (n.kind === 'server') candidates.add(n.interfaces[0].ip)
    }
  }
  return sortIps([...candidates].filter((ip) => isValidIpv4(ip)))
}

export function dnsCandidates(state: NetworkState, nodeId: string): string[] {
  const candidates = new Set<string>()
  const node = getNode(state, nodeId)
  if (node && isHostNode(node)) {
    const dns = node.interfaces[0].dns
    if (dns) candidates.add(dns)
  }
  for (const n of state.nodes) {
    if (isHostNode(n)) candidates.add(n.interfaces[0].ip)
  }
  return sortIps([...candidates].filter((ip) => isValidIpv4(ip)))
}

/** Candidatos de servidor NTP: el actual y las IPs de los equipos de la red. */
export function ntpCandidates(state: NetworkState, nodeId: string): string[] {
  const candidates = new Set<string>()
  const node = getNode(state, nodeId)
  if (node && isHostNode(node)) {
    const ntp = node.interfaces[0].ntp
    if (ntp) candidates.add(ntp)
  }
  for (const n of state.nodes) {
    if (isHostNode(n)) candidates.add(n.interfaces[0].ip)
  }
  return sortIps([...candidates].filter((ip) => isValidIpv4(ip)))
}

export function switchVlans(node: SwitchNode): { id: number; name: string }[] {
  return [...node.vlans].sort((a, b) => a.id - b.id)
}

export function vlanCandidates(state: NetworkState, nodeId: string): { id: number; name: string }[] {
  const node = getNode(state, nodeId)
  if (!node || !isSwitchNode(node)) return []
  return switchVlans(node)
}

export interface StaticRouteCandidate {
  network: string
  prefix: number
  nextHop: string
}

/** Redes remotas (no conectadas directamente) y posibles siguientes saltos para un router. */
export function staticRouteCandidates(state: NetworkState, routerId: string): StaticRouteCandidate[] {
  const node = getNode(state, routerId)
  if (!node || !isRouterNode(node)) return []
  const router: RouterNode = node
  const ownUnits = routerUnits(state, router)
  const ownSubnets = ownUnits.map((u) => ({ network: networkOf(u.ip, u.prefix), prefix: u.prefix }))
  const remote = new Map<string, { network: string; prefix: number }>()
  for (const unit of allL3Units(state)) {
    if (unit.nodeId === router.id) continue
    const network = networkOf(unit.ip, unit.prefix)
    if (ownSubnets.some((s) => sameSubnet(unit.ip, s.network, s.prefix))) continue
    remote.set(`${network}/${unit.prefix}`, { network, prefix: unit.prefix })
  }
  const nextHops = new Set<string>()
  for (const n of state.nodes) {
    if (isRouterNode(n) && n.id !== router.id) {
      for (const unit of routerUnits(state, n)) nextHops.add(unit.ip)
    }
  }
  // Siguientes saltos plausibles: router vecino o primeras direcciones de las subredes conectadas
  for (const unit of ownUnits) {
    nextHops.add(firstHostOf(unit.ip, unit.prefix))
    if (unit.prefix <= 30) nextHops.add(lastHostOf(unit.ip, unit.prefix))
  }
  // Errores plausibles: direcciones de otras redes
  const otherIps = new Set<string>()
  for (const n of state.nodes) {
    if (isHostNode(n) && n.id !== router.id) otherIps.add(n.interfaces[0].ip)
  }
  for (const ip of otherIps) nextHops.add(ip)

  const routes: StaticRouteCandidate[] = []
  const remoteList = [...remote.values()].sort((a, b) => a.prefix - b.prefix || a.network.localeCompare(b.network))
  const nextList = sortIps([...nextHops].filter((ip) => isValidIpv4(ip)))
  for (const net of remoteList) {
    for (const nextHop of nextList) routes.push({ network: net.network, prefix: net.prefix, nextHop })
  }
  // Ruta por defecto plausible
  for (const nextHop of nextList) routes.push({ network: '0.0.0.0', prefix: 0, nextHop })
  return routes.slice(0, 48)
}

/** Redes Wi-Fi visibles (SSID de los enlaces inalámbricos de la misión). */
export function wifiCandidates(state: NetworkState): string[] {
  const set = new Set<string>()
  for (const link of state.links) {
    if (link.wireless?.ssid) set.add(link.wireless.ssid)
  }
  return [...set].sort((a, b) => a.localeCompare(b))
}

export const WIFI_SECURITY_OPTIONS: WifiSecurity[] = ['abierta', 'WPA2', 'WPA3']

export const WIFI_POWER_OPTIONS: WifiPower[] = ['baja', 'media', 'alta']

/** Canales 2,4 GHz habituales (sin solape: 1, 6 y 11) y los que usan los enlaces de la misión. */
export function wifiChannelCandidates(state: NetworkState): number[] {
  const set = new Set<number>([1, 6, 11])
  for (const link of state.links) {
    if (link.wireless?.channel !== undefined) set.add(link.wireless.channel)
  }
  return [...set].sort((a, b) => a - b)
}

/** Candidatos de IP virtual HSRP: extremos de la subred, gateways de hosts y otros routers. */
export function hsrpVirtualCandidates(state: NetworkState, routerId: string, interfaceId: string): string[] {
  const node = getNode(state, routerId)
  if (!node || !isRouterNode(node)) return []
  const iface = node.interfaces.find((i) => i.id === interfaceId)
  if (!iface || iface.ip === null || iface.prefix === null) return []
  const set = new Set<string>()
  if (iface.hsrp?.virtualIp) set.add(iface.hsrp.virtualIp)
  const info = subnetInfo(iface.ip, iface.prefix)
  if (info.prefix <= 30) {
    set.add(info.firstHost)
    set.add(info.lastHost)
    const net = ipv4ToInt(info.network)
    if (info.total >= 256) set.add(intToIpv4(net + 254))
  }
  for (const n of state.nodes) {
    if (isHostNode(n)) {
      const hostIface = n.interfaces[0]
      if (hostIface && sameSubnet(hostIface.ip, iface.ip, iface.prefix)) set.add(hostIface.gateway)
    } else if (isRouterNode(n)) {
      for (const u of routerUnits(state, n)) {
        if (sameSubnet(u.ip, iface.ip, iface.prefix)) set.add(u.ip)
      }
    }
  }
  return sortIps([...set].filter((ip) => isValidIpv4(ip)))
}

export function hostInterfaceOptions(state: NetworkState, nodeId: string): { id: string; name: string }[] {
  const unit = hostUnit(state, nodeId)
  return unit ? [{ id: unit.physicalInterfaceId, name: unit.physicalInterfaceName }] : []
}
