import { isHostNode } from '../../schemas/mission-types'
import { hostUnit, getNode, nodeName } from '../core/state'
import type { FailureInfo } from '../core/types'
import { pushEvent, type TraceContext } from '../simulation/context'
import { tracePacket } from '../simulation/trace'

export interface DnsResolution {
  ok: boolean
  ip?: string
  failure?: FailureInfo
}

/**
 * Resolución de nombres educativa:
 * 1) ¿El cliente tiene DNS configurado?
 * 2) ¿El servidor DNS es alcanzable (ida y vuelta)?
 * 3) ¿El servicio DNS está activo?
 * 4) ¿Existe el registro A?
 */
export function resolveName(ctx: TraceContext, sourceNodeId: string, name: string): DnsResolution {
  const state = ctx.state
  const sourceNode = getNode(state, sourceNodeId)
  if (!sourceNode || !isHostNode(sourceNode)) {
    return {
      ok: false,
      failure: { nodeId: sourceNodeId, reasonCode: 'invalidClient', reasonMessage: `El cliente ${sourceNodeId} no es un host.` },
    }
  }
  const unit = hostUnit(state, sourceNodeId)
  const clientName = sourceNode.name
  if (!unit) {
    return {
      ok: false,
      failure: { nodeId: sourceNodeId, reasonCode: 'invalidClient', reasonMessage: `${clientName} no tiene interfaz de red.` },
    }
  }
  if (!unit.adminUp) {
    const failure: FailureInfo = {
      nodeId: sourceNodeId,
      interfaceId: unit.physicalInterfaceId,
      reasonCode: 'interfaceDown',
      reasonMessage: `La interfaz ${unit.physicalInterfaceName} de ${clientName} está desactivada.`,
    }
    pushEvent(ctx, { type: 'dns-error', sourceNodeId, message: failure.reasonMessage, severity: 'error', protocol: 'DNS' })
    return { ok: false, failure }
  }

  const dnsIp = unit.dns ?? sourceNode.interfaces[0].dns
  if (!dnsIp) {
    const failure: FailureInfo = {
      nodeId: sourceNodeId,
      reasonCode: 'dnsNotConfigured',
      reasonMessage: `${clientName} no tiene servidor DNS configurado. No se puede resolver el nombre ${name}.`,
    }
    pushEvent(ctx, { type: 'dns-error', sourceNodeId, message: failure.reasonMessage, severity: 'error', protocol: 'DNS' })
    return { ok: false, failure }
  }

  ctx.protocols.add('DNS')
  pushEvent(ctx, {
    type: 'dns-query',
    sourceNodeId,
    message: `${clientName} consulta el nombre ${name} al servidor DNS ${dnsIp}.`,
    severity: 'info',
    protocol: 'DNS',
    metadata: { name, dnsIp },
  })

  // 1) ¿Es alcanzable el servidor DNS? (ida y vuelta)
  const forward = tracePacket(ctx, unit, dnsIp, 'dns-query')
  if (!forward.delivered || !forward.targetUnit) {
    const cause = forward.failure
    const failure: FailureInfo = {
      nodeId: sourceNodeId,
      reasonCode: 'dnsUnreachable',
      reasonMessage: `${clientName} no puede alcanzar el servidor DNS ${dnsIp}: ${cause?.reasonMessage ?? 'sin respuesta'}.`,
      cause,
    }
    pushEvent(ctx, { type: 'dns-error', sourceNodeId, message: failure.reasonMessage, severity: 'error', protocol: 'DNS' })
    return { ok: false, failure }
  }
  const reply = tracePacket(ctx, forward.targetUnit, forward.effectiveSourceIp ?? unit.ip, 'dns-response')
  if (!reply.delivered) {
    const cause = reply.failure
    const failure: FailureInfo = {
      nodeId: sourceNodeId,
      reasonCode: 'dnsUnreachable',
      reasonMessage: `La consulta DNS llega a ${dnsIp}, pero la respuesta no puede regresar a ${clientName}: ${cause?.reasonMessage ?? 'sin respuesta'}.`,
      cause,
    }
    pushEvent(ctx, { type: 'dns-error', sourceNodeId, message: failure.reasonMessage, severity: 'error', protocol: 'DNS' })
    return { ok: false, failure }
  }

  // 2) ¿Hay servicio DNS activo en esa dirección?
  const serverNode = getNode(state, forward.targetNodeId ?? '')
  if (!serverNode || serverNode.kind !== 'server') {
    const failure: FailureInfo = {
      nodeId: forward.targetNodeId,
      reasonCode: 'dnsServiceDown',
      reasonMessage: `En ${dnsIp} (${nodeName(state, forward.targetNodeId ?? '')}) no hay ningún servicio DNS activo.`,
    }
    pushEvent(ctx, { type: 'dns-error', sourceNodeId, message: failure.reasonMessage, severity: 'error', protocol: 'DNS' })
    return { ok: false, failure }
  }
  const dnsService = serverNode.services?.dns
  if (!dnsService || !dnsService.enabled) {
    const failure: FailureInfo = {
      nodeId: serverNode.id,
      reasonCode: 'dnsServiceDown',
      reasonMessage: `El servicio DNS de ${serverNode.name} (${dnsIp}) está detenido.`,
    }
    pushEvent(ctx, { type: 'dns-error', sourceNodeId, message: failure.reasonMessage, severity: 'error', protocol: 'DNS' })
    return { ok: false, failure }
  }

  // 3) ¿Existe el registro A?
  const record = dnsService.records.find((r) => r.name.toLowerCase() === name.toLowerCase())
  if (!record) {
    const failure: FailureInfo = {
      nodeId: serverNode.id,
      reasonCode: 'dnsNameNotFound',
      reasonMessage: `El servidor DNS ${dnsIp} no tiene ningún registro A para "${name}" (NXDOMAIN).`,
    }
    pushEvent(ctx, { type: 'dns-error', sourceNodeId, message: failure.reasonMessage, severity: 'error', protocol: 'DNS' })
    return { ok: false, failure }
  }

  pushEvent(ctx, {
    type: 'dns-response',
    sourceNodeId: serverNode.id,
    targetNodeId: sourceNodeId,
    message: `${serverNode.name} responde: ${name} → ${record.ip}`,
    severity: 'success',
    protocol: 'DNS',
    metadata: { name, ip: record.ip },
  })
  return { ok: true, ip: record.ip }
}

