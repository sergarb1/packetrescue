import { isValidIpv4 } from '../addressing/ipv4'
import { isHostNode } from '../../schemas/mission-types'
import { deliverFrame } from '../ethernet/l2'
import { findUnitsByIp, getNode, hostUnit, nodeName, type L3Unit } from '../core/state'
import type { FailureInfo, NetworkState, SimulationResult } from '../core/types'
import { resolveName } from '../services/dns'
import { resolveDhcpLease } from '../services/dhcp'
import { createContext, pushEvent, snapshotCaches, type TraceContext } from './context'
import { tracePacket } from './trace'

function buildPath(ctx: TraceContext): string[] {
  const dataHops = ctx.hops.filter(
    (h) => h.kind === 'icmp-request' || h.kind === 'icmp-reply' || h.kind === 'dns-query' || h.kind === 'dns-response',
  )
  const hops = dataHops.length > 0 ? dataHops : ctx.hops
  const path: string[] = []
  for (const hop of hops) {
    if (path.length === 0) path.push(hop.from)
    if (path[path.length - 1] !== hop.to) path.push(hop.to)
  }
  return path
}

function finish(
  ctx: TraceContext,
  success: boolean,
  failure?: FailureInfo,
): SimulationResult {
  return {
    success,
    events: ctx.events,
    hops: ctx.hops,
    path: buildPath(ctx),
    failure,
    caches: snapshotCaches(ctx.state),
    protocols: [...ctx.protocols],
  }
}

/** Busca si otro equipo del mismo dominio de difusión usa la misma IP que el origen. */
export function findDuplicateIp(state: NetworkState, source: L3Unit): { nodeId: string; name: string; ip: string } | null {
  const ip = source.ip
  const delivery = deliverFrame(
    state,
    { nodeId: source.nodeId, physicalInterfaceId: source.physicalInterfaceId, tag: source.vlanTag },
    { srcMac: source.mac, dstMac: null },
  )
  const units = findUnitsByIp(state, ip)
  for (const recipient of delivery.recipients) {
    if (recipient.nodeId === source.nodeId) continue
    const other = units.find(
      (u) =>
        u.nodeId === recipient.nodeId &&
        u.physicalInterfaceId === recipient.physicalInterfaceId &&
        (u.subinterfaceId ?? undefined) === (recipient.subinterfaceId ?? undefined),
    )
    if (other) {
      return { nodeId: other.nodeId, name: nodeName(state, other.nodeId), ip }
    }
  }
  return null
}

/**
 * Simula `ping` (o resolución + ping) desde un host.
 * El éxito exige camino válido de ida Y de vuelta. Modifica las cachés del estado recibido.
 */
export function ping(state: NetworkState, sourceNodeId: string, target: string): SimulationResult {
  const ctx = createContext(state)
  const sourceNode = getNode(state, sourceNodeId)
  if (!sourceNode || !isHostNode(sourceNode)) {
    const failure: FailureInfo = {
      nodeId: sourceNodeId,
      reasonCode: 'invalidSource',
      reasonMessage: `El origen ${sourceNodeId} no es un equipo cliente.`,
    }
    pushEvent(ctx, { type: 'ping-failed', message: failure.reasonMessage, severity: 'error', protocol: 'ICMP' })
    return finish(ctx, false, failure)
  }
  const sourceUnit = hostUnit(state, sourceNodeId)
  if (!sourceUnit) {
    const failure: FailureInfo = {
      nodeId: sourceNodeId,
      reasonCode: 'invalidSource',
      reasonMessage: `${sourceNode.name} no tiene ninguna interfaz de red.`,
    }
    pushEvent(ctx, { type: 'ping-failed', message: failure.reasonMessage, severity: 'error', protocol: 'ICMP' })
    return finish(ctx, false, failure)
  }

  if (!sourceUnit.adminUp) {
    const failure: FailureInfo = {
      nodeId: sourceNodeId,
      interfaceId: sourceUnit.physicalInterfaceId,
      nodeName: sourceNode.name,
      reasonCode: 'interfaceDown',
      reasonMessage: `La interfaz ${sourceUnit.physicalInterfaceName} de ${sourceNode.name} está desactivada administrativamente.`,
    }
    pushEvent(ctx, { type: 'ping-failed', message: failure.reasonMessage, severity: 'error', protocol: 'ICMP' })
    return finish(ctx, false, failure)
  }

  const firstIface = sourceNode.interfaces[0]
  if (firstIface?.dhcp) {
    const lease = resolveDhcpLease(state, sourceNodeId, firstIface.id)
    if (!lease.ok) {
      const failure: FailureInfo = {
        nodeId: sourceNodeId,
        interfaceId: sourceUnit.physicalInterfaceId,
        nodeName: sourceNode.name,
        reasonCode: 'dhcpNoAddress',
        reasonMessage: lease.reasonMessage ?? `${sourceNode.name} no tiene dirección IP por DHCP.`,
      }
      pushEvent(ctx, { type: 'dhcp-failed', message: failure.reasonMessage, severity: 'error', protocol: 'DHCP' })
      pushEvent(ctx, { type: 'ping-failed', message: 'El ping falla porque el equipo no tiene dirección IP.', severity: 'error', protocol: 'ICMP' })
      return finish(ctx, false, failure)
    }
  }

  const targetText = target.trim()
  if (targetText.length === 0) {
    const failure: FailureInfo = { nodeId: sourceNodeId, reasonCode: 'invalidTarget', reasonMessage: 'El destino no puede estar vacío.' }
    pushEvent(ctx, { type: 'ping-failed', message: failure.reasonMessage, severity: 'error', protocol: 'ICMP' })
    return finish(ctx, false, failure)
  }

  // Conflicto de direcciones IP en la red local del origen
  const duplicate = findDuplicateIp(state, sourceUnit)
  if (duplicate) {
    const failure: FailureInfo = {
      nodeId: sourceNodeId,
      interfaceId: sourceUnit.physicalInterfaceId,
      nodeName: sourceNode.name,
      reasonCode: 'duplicateIp',
      reasonMessage: `Conflicto de direcciones IP: ${sourceNode.name} y ${duplicate.name} usan la misma dirección ${duplicate.ip}.`,
    }
    pushEvent(ctx, { type: 'ip-conflict', message: failure.reasonMessage, severity: 'error', protocol: 'ARP' })
    pushEvent(ctx, { type: 'ping-failed', message: 'El ping falla por conflicto de direcciones IP.', severity: 'error', protocol: 'ICMP' })
    return finish(ctx, false, failure)
  }

  // Resolución del destino (IP o nombre)
  let targetIp: string
  if (isValidIpv4(targetText)) {
    targetIp = targetText
  } else {
    if (/\s/.test(targetText)) {
      const failure: FailureInfo = {
        nodeId: sourceNodeId,
        reasonCode: 'invalidTarget',
        reasonMessage: `"${targetText}" no es una dirección IPv4 ni un nombre de equipo válido.`,
      }
      pushEvent(ctx, { type: 'ping-failed', message: failure.reasonMessage, severity: 'error', protocol: 'ICMP' })
      return finish(ctx, false, failure)
    }
    const dns = resolveName(ctx, sourceNodeId, targetText)
    if (!dns.ok || !dns.ip) {
      const failure: FailureInfo = {
        ...(dns.failure ?? { reasonCode: 'dnsFailed', reasonMessage: `No se pudo resolver ${targetText}.` }),
      }
      pushEvent(ctx, {
        type: 'ping-failed',
        message: `No se puede resolver el nombre ${targetText}: ${failure.reasonMessage}`,
        severity: 'error',
        protocol: 'ICMP',
      })
      return finish(ctx, false, failure)
    }
    targetIp = dns.ip
  }

  // Ida
  const forward = tracePacket(ctx, sourceUnit, targetIp, 'icmp-request')
  if (!forward.delivered || !forward.targetUnit) {
    const failure = forward.failure ?? {
      nodeId: sourceNodeId,
      reasonCode: 'unreachable',
      reasonMessage: `No se puede alcanzar ${targetIp}.`,
    }
    pushEvent(ctx, {
      type: 'ping-failed',
      message: `Ping fallido (${targetIp}): ${failure.reasonMessage}`,
      severity: 'error',
      protocol: 'ICMP',
    })
    return finish(ctx, false, failure)
  }

  // Vuelta: la respuesta sale del equipo destino hacia la IP de origen que vio (con NAT puede ser otra)
  const replyTargetIp = forward.effectiveSourceIp ?? sourceUnit.ip
  const reply = tracePacket(ctx, forward.targetUnit, replyTargetIp, 'icmp-reply')
  if (!reply.delivered) {
    const cause = reply.failure
    const failure: FailureInfo = {
      nodeId: cause?.nodeId,
      nodeName: cause?.nodeName,
      interfaceId: cause?.interfaceId,
      reasonCode: 'replyPathFailed',
      reasonMessage: `La petición llega a ${targetIp}, pero la respuesta no puede regresar a ${sourceNode.name} (${sourceUnit.ip}): ${cause?.reasonMessage ?? 'sin respuesta'}.`,
      cause,
    }
    pushEvent(ctx, {
      type: 'ping-failed',
      message: `Ping fallido: ${failure.reasonMessage}`,
      severity: 'error',
      protocol: 'ICMP',
    })
    return finish(ctx, false, failure)
  }

  pushEvent(ctx, {
    type: 'ping-success',
    sourceNodeId,
    targetNodeId: forward.targetNodeId,
    message: `Respuesta de ${targetIp}: 1 paquete enviado, 1 recibido, 0% de pérdida.`,
    severity: 'success',
    protocol: 'ICMP',
    metadata: { targetIp },
  })
  return finish(ctx, true)
}

