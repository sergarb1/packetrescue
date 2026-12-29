import { isHostNode } from '../../schemas/mission-types'
import { getNode, hostUnit } from '../core/state'
import type { FailureInfo } from '../core/types'
import { pushEvent, type TraceContext } from '../simulation/context'
import { tracePacket } from '../simulation/trace'

export interface NtpSyncResult {
  ok: boolean
  serverIp?: string
  failure?: FailureInfo
}

/**
 * Sincronización horaria educativa (NTP):
 * 1) ¿El cliente tiene servidor NTP configurado?
 * 2) ¿Es alcanzable (ida y vuelta)?
 * 3) ¿Hay servicio NTP activo en esa dirección?
 */
export function syncTime(ctx: TraceContext, sourceNodeId: string): NtpSyncResult {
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
    pushEvent(ctx, { type: 'ntp-error', sourceNodeId, message: failure.reasonMessage, severity: 'error', protocol: 'NTP' })
    return { ok: false, failure }
  }

  const ntpIp = sourceNode.interfaces[0].ntp
  if (!ntpIp) {
    const failure: FailureInfo = {
      nodeId: sourceNodeId,
      reasonCode: 'ntpNotConfigured',
      reasonMessage: `${clientName} no tiene servidor NTP configurado.`,
    }
    pushEvent(ctx, { type: 'ntp-error', sourceNodeId, message: failure.reasonMessage, severity: 'error', protocol: 'NTP' })
    return { ok: false, failure }
  }

  ctx.protocols.add('NTP')
  pushEvent(ctx, {
    type: 'ntp-query',
    sourceNodeId,
    message: `${clientName} pide la hora al servidor NTP ${ntpIp}.`,
    severity: 'info',
    protocol: 'NTP',
    metadata: { ntpIp },
  })

  const forward = tracePacket(ctx, unit, ntpIp, 'ntp-request')
  if (!forward.delivered || !forward.targetUnit) {
    const cause = forward.failure
    const failure: FailureInfo = {
      nodeId: sourceNodeId,
      reasonCode: 'ntpUnreachable',
      reasonMessage: `${clientName} no puede alcanzar el servidor NTP ${ntpIp}: ${cause?.reasonMessage ?? 'sin respuesta'}.`,
      cause,
    }
    pushEvent(ctx, { type: 'ntp-error', sourceNodeId, message: failure.reasonMessage, severity: 'error', protocol: 'NTP' })
    return { ok: false, failure }
  }
  const reply = tracePacket(ctx, forward.targetUnit, forward.effectiveSourceIp ?? unit.ip, 'ntp-response')
  if (!reply.delivered) {
    const cause = reply.failure
    const failure: FailureInfo = {
      nodeId: sourceNodeId,
      reasonCode: 'ntpUnreachable',
      reasonMessage: `La petición NTP llega a ${ntpIp}, pero la respuesta no puede regresar a ${clientName}: ${cause?.reasonMessage ?? 'sin respuesta'}.`,
      cause,
    }
    pushEvent(ctx, { type: 'ntp-error', sourceNodeId, message: failure.reasonMessage, severity: 'error', protocol: 'NTP' })
    return { ok: false, failure }
  }

  const serverNode = getNode(state, forward.targetNodeId ?? '')
  if (!serverNode || serverNode.kind !== 'server') {
    const failure: FailureInfo = {
      nodeId: forward.targetNodeId,
      reasonCode: 'ntpServiceDown',
      reasonMessage: `En ${ntpIp} (${serverNode?.name ?? 'equipo'}) no hay ningún servicio NTP activo.`,
    }
    pushEvent(ctx, { type: 'ntp-error', sourceNodeId, message: failure.reasonMessage, severity: 'error', protocol: 'NTP' })
    return { ok: false, failure }
  }
  const ntpService = serverNode.services?.ntp
  if (!ntpService || !ntpService.enabled) {
    const failure: FailureInfo = {
      nodeId: serverNode.id,
      reasonCode: 'ntpServiceDown',
      reasonMessage: `El servicio NTP de ${serverNode.name} (${ntpIp}) está detenido.`,
    }
    pushEvent(ctx, { type: 'ntp-error', sourceNodeId, message: failure.reasonMessage, severity: 'error', protocol: 'NTP' })
    return { ok: false, failure }
  }

  pushEvent(ctx, {
    type: 'ntp-synced',
    sourceNodeId: serverNode.id,
    targetNodeId: sourceNodeId,
    message: `${serverNode.name} responde con la hora: el reloj de ${clientName} queda sincronizado (${ntpIp}).`,
    severity: 'success',
    protocol: 'NTP',
    metadata: { ntpIp },
  })
  return { ok: true, serverIp: ntpIp }
}
