import { isHostNode, isRouterNode } from '../../schemas/mission-types'
import { findUnitsByIp, getNode, nodeName, routerUnits, unitKey, type L3Unit } from '../core/state'
import type { HopKind } from '../core/types'
import { deliverFrame, type L2Recipient, type PathStep } from './l2'
import { pushEvent, pushSteps, type TraceContext } from '../simulation/context'

export interface ArpResult {
  ok: boolean
  mac?: string
  targetNodeId?: string
  targetPhysicalInterfaceId?: string
  targetSubinterfaceId?: string
  targetUnit?: L3Unit
  pathSteps?: PathStep[]
  pathNodes?: string[]
  reasonCode?: string
  reasonMessage?: string
}

function sameEndpoint(unit: L3Unit, recipient: L2Recipient): boolean {
  return (
    unit.nodeId === recipient.nodeId &&
    unit.physicalInterfaceId === recipient.physicalInterfaceId &&
    (unit.subinterfaceId ?? undefined) === (recipient.subinterfaceId ?? undefined)
  )
}

function isAdminUpUnit(state: TraceContext['state'], unit: L3Unit): boolean {
  const node = getNode(state, unit.nodeId)
  if (!node) return false
  if (isHostNode(node)) {
    const iface = node.interfaces.find((i) => i.id === unit.physicalInterfaceId)
    return !!iface && iface.adminUp
  }
  if (isRouterNode(node)) {
    const iface = node.interfaces.find((i) => i.id === unit.physicalInterfaceId)
    if (!iface || !iface.adminUp) return false
    if (unit.subinterfaceId) {
      const sub = iface.subinterfaces.find((s) => s.id === unit.subinterfaceId)
      return !!sub && sub.adminUp
    }
    return true
  }
  return false
}

/**
 * Resolución ARP: busca la MAC de `targetIp` dentro del dominio de difusión de la unidad emisora.
 * Usa y actualiza la caché ARP y las tablas MAC del estado.
 */
export function resolveArp(ctx: TraceContext, origin: L3Unit, targetIp: string, _kind: HopKind): ArpResult {
  const state = ctx.state
  const originLabel = origin.subinterfaceName
    ? `${nodeName(state, origin.nodeId)} ${origin.subinterfaceName}`
    : `${nodeName(state, origin.nodeId)} ${origin.physicalInterfaceName}`
  const cacheKey = unitKey(origin)
  const cache = (state.runtime.arp[cacheKey] ??= {})

  const targetCandidates = findUnitsByIp(state, targetIp)
  // HSRP: una IP virtual responde por el router activo (mayor prioridad) con la interfaz activa
  const hsrpCandidates: { unit: L3Unit; priority: number }[] = []
  for (const node of state.nodes) {
    if (!isRouterNode(node)) continue
    for (const iface of node.interfaces) {
      if (!iface.hsrp?.enabled || iface.hsrp.virtualIp !== targetIp || !iface.adminUp) continue
      const unit = routerUnits(state, node).find(
        (u) => u.physicalInterfaceId === iface.id && u.subinterfaceId === undefined,
      )
      if (unit) hsrpCandidates.push({ unit: { ...unit, ip: targetIp }, priority: iface.hsrp.priority })
    }
  }
  hsrpCandidates.sort((a, b) => b.priority - a.priority)
  const rankedCandidates: { unit: L3Unit; priority: number }[] = [
    ...targetCandidates.map((unit) => ({ unit, priority: Number.MAX_SAFE_INTEGER })),
    ...hsrpCandidates,
  ]

  // 1) Caché ARP: si la MAC está cacheada, se usa sin preguntar
  const cachedMac = cache[targetIp]
  if (cachedMac !== undefined) {
    const cachedUnit = [...targetCandidates, ...hsrpCandidates.map((c) => c.unit)].find((u) => u.mac === cachedMac)
    if (cachedUnit) {
      const delivery = deliverFrame(
        state,
        { nodeId: origin.nodeId, physicalInterfaceId: origin.physicalInterfaceId, tag: origin.vlanTag },
        { srcMac: origin.mac, dstMac: cachedMac },
      )
      const recipient = delivery.recipients.find((r) => sameEndpoint(cachedUnit, r))
      if (recipient) {
        return {
          ok: true,
          mac: cachedMac,
          targetNodeId: cachedUnit.nodeId,
          targetPhysicalInterfaceId: cachedUnit.physicalInterfaceId,
          targetSubinterfaceId: cachedUnit.subinterfaceId,
          targetUnit: cachedUnit,
          pathSteps: recipient.pathSteps,
          pathNodes: recipient.pathNodes,
        }
      }
    }
    // Entrada obsoleta: se descarta y se vuelve a preguntar
    delete cache[targetIp]
  }

  // 2) Petición ARP en difusión
  const requestIndex = pushEvent(ctx, {
    type: 'arp-request',
    sourceNodeId: origin.nodeId,
    interfaceId: origin.physicalInterfaceId,
    message: `${originLabel} pregunta por ARP: ¿quién tiene ${targetIp}? (trama de difusión)`,
    severity: 'info',
    protocol: 'ARP',
    metadata: { targetIp },
  })
  const requestDelivery = deliverFrame(
    state,
    { nodeId: origin.nodeId, physicalInterfaceId: origin.physicalInterfaceId, tag: origin.vlanTag },
    { srcMac: origin.mac, dstMac: null },
  )
  const seenSteps = new Set<string>()
  for (const recipient of requestDelivery.recipients) {
    const steps = recipient.pathSteps.filter((s) => {
      const key = `${s.linkId}|${s.from}`
      if (seenSteps.has(key)) return false
      seenSteps.add(key)
      return true
    })
    pushSteps(ctx, steps, 'arp-request', requestIndex)
  }

  // 3) ¿Algún dispositivo del dominio responde con esa IP?
  let responder: { unit: L3Unit; recipient: L2Recipient } | undefined
  for (const candidate of rankedCandidates) {
    if (!isAdminUpUnit(state, candidate.unit)) continue
    const recipient = requestDelivery.recipients.find((r) => sameEndpoint(candidate.unit, r))
    if (recipient) {
      responder = { unit: candidate.unit, recipient }
      break
    }
  }

  if (!responder) {
    pushEvent(ctx, {
      type: 'arp-no-reply',
      sourceNodeId: origin.nodeId,
      interfaceId: origin.physicalInterfaceId,
      message: `ARP sin respuesta: ningún equipo de la red local de ${originLabel} responde por ${targetIp}.`,
      severity: 'error',
      protocol: 'ARP',
      metadata: { targetIp },
    })
    return {
      ok: false,
      reasonCode: 'arpNoReply',
      reasonMessage: `Sin respuesta ARP para ${targetIp}.`,
    }
  }

  const { unit: responderUnit, recipient: responderRecipient } = responder
  cache[targetIp] = responderUnit.mac
  const responderCache = (state.runtime.arp[unitKey(responderUnit)] ??= {})
  responderCache[origin.ip] = origin.mac

  // 4) Respuesta ARP (unicast)
  const responderLabel = nodeName(state, responderUnit.nodeId)
  const replyIndex = pushEvent(ctx, {
    type: 'arp-reply',
    sourceNodeId: responderUnit.nodeId,
    targetNodeId: origin.nodeId,
    interfaceId: responderUnit.physicalInterfaceId,
    message: `${responderLabel} responde a ARP: ${targetIp} está en ${responderUnit.mac}`,
    severity: 'info',
    protocol: 'ARP',
    metadata: { targetIp, mac: responderUnit.mac },
  })
  const replyDelivery = deliverFrame(
    state,
    {
      nodeId: responderUnit.nodeId,
      physicalInterfaceId: responderUnit.physicalInterfaceId,
      tag: responderUnit.vlanTag,
    },
    { srcMac: responderUnit.mac, dstMac: origin.mac },
  )
  const replyRecipient = replyDelivery.recipients.find(
    (r) =>
      r.nodeId === origin.nodeId &&
      r.physicalInterfaceId === origin.physicalInterfaceId &&
      (r.subinterfaceId ?? undefined) === (origin.subinterfaceId ?? undefined),
  )
  const replySteps: PathStep[] = replyRecipient
    ? replyRecipient.pathSteps
    : [...responderRecipient.pathSteps].reverse().map((s) => ({ linkId: s.linkId, from: s.to, to: s.from }))
  pushSteps(ctx, replySteps, 'arp-reply', replyIndex)

  return {
    ok: true,
    mac: responderUnit.mac,
    targetNodeId: responderUnit.nodeId,
    targetPhysicalInterfaceId: responderUnit.physicalInterfaceId,
    targetSubinterfaceId: responderUnit.subinterfaceId,
    targetUnit: responderUnit,
    pathSteps: responderRecipient.pathSteps,
    pathNodes: responderRecipient.pathNodes,
  }
}
