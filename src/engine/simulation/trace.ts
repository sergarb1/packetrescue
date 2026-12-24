import { isRouterNode, type RouterNode } from '../../schemas/mission-types'
import { isHostAddress, networkOf, sameSubnet, validateGateway } from '../addressing/ipv4'
import { getNode, nodeName, type L3Unit } from '../core/state'
import type { FailureInfo, HopKind } from '../core/types'
import { resolveArp } from '../ethernet/arp'
import { describeRoute, lookupRoute } from '../routing/routing'
import { pushEvent, pushSteps, type TraceContext } from './context'

export interface TraceOutcome {
  delivered: boolean
  targetNodeId?: string
  targetUnit?: L3Unit
  failure?: FailureInfo
}

type NextHopDecision =
  | { ok: true; nextHopIp: string; viaGateway: boolean }
  | { ok: false; failure: FailureInfo }

function packetName(kind: HopKind): string {
  switch (kind) {
    case 'icmp-request':
      return 'Echo Request (ICMP)'
    case 'icmp-reply':
      return 'Echo Reply (ICMP)'
    case 'dns-query':
      return 'consulta DNS'
    case 'dns-response':
      return 'respuesta DNS'
    default:
      return 'trama'
  }
}

function unitLabel(ctx: TraceContext, unit: L3Unit): string {
  const base = `${nodeName(ctx.state, unit.nodeId)} ${unit.physicalInterfaceName}`
  return unit.subinterfaceName ? `${nodeName(ctx.state, unit.nodeId)} ${unit.subinterfaceName}` : base
}

function decideHostNextHop(state: TraceContext['state'], origin: L3Unit, destIp: string): NextHopDecision {
  const host = origin.nodeId
  const hostName = nodeName(state, host)
  if (!isHostAddress(origin.ip, origin.prefix)) {
    return {
      ok: false,
      failure: {
        nodeId: host,
        interfaceId: origin.physicalInterfaceId,
        reasonCode: 'invalidHostAddress',
        reasonMessage: `${hostName} tiene asignada ${origin.ip}/${origin.prefix}, que no es una dirección de host válida (es dirección de red o de difusión).`,
      },
    }
  }
  if (sameSubnet(origin.ip, destIp, origin.prefix)) {
    return { ok: true, nextHopIp: destIp, viaGateway: false }
  }
  const gw = origin.gateway
  if (!gw) {
    return {
      ok: false,
      failure: {
        nodeId: host,
        interfaceId: origin.physicalInterfaceId,
        reasonCode: 'noGateway',
        reasonMessage: `${hostName} no tiene puerta de enlace configurada y ${destIp} está en otra subred (${networkOf(origin.ip, origin.prefix)}/${origin.prefix}).`,
      },
    }
  }
  const validation = validateGateway(origin.ip, origin.prefix, gw)
  if (!validation.valid) {
    let message: string
    if (validation.reason === 'outside-subnet') {
      message = `La puerta de enlace configurada (${gw}) no pertenece a la subred local de ${hostName} (${networkOf(origin.ip, origin.prefix)}/${origin.prefix}).`
    } else if (validation.reason === 'not-host') {
      message = `La puerta de enlace configurada (${gw}) es una dirección de red o de difusión, no una dirección de host.`
    } else if (validation.reason === 'is-self') {
      message = `La puerta de enlace configurada (${gw}) es la propia dirección de ${hostName}.`
    } else {
      message = `La puerta de enlace configurada (${gw}) no es válida.`
    }
    return {
      ok: false,
      failure: {
        nodeId: host,
        interfaceId: origin.physicalInterfaceId,
        reasonCode: validation.reason === 'outside-subnet' ? 'gatewayOutsideSubnet' : 'gatewayInvalid',
        reasonMessage: message,
      },
    }
  }
  return { ok: true, nextHopIp: gw, viaGateway: true }
}

function failEvent(ctx: TraceContext, failure: FailureInfo, type: string, protocol: string): void {
  pushEvent(ctx, {
    type,
    sourceNodeId: failure.nodeId,
    interfaceId: failure.interfaceId,
    message: failure.reasonMessage,
    severity: 'error',
    protocol,
    metadata: { reasonCode: failure.reasonCode },
  })
}

/**
 * Traza un paquete L3 salto a salto: decisión de siguiente salto, ARP, reenvío por routers
 * (TTL, bucle, prefijo más largo) y entrega final. Registra eventos y saltos en el contexto.
 */
export function tracePacket(
  ctx: TraceContext,
  origin: L3Unit,
  destIp: string,
  kind: HopKind,
): TraceOutcome {
  const state = ctx.state
  const proto = kind === 'dns-query' || kind === 'dns-response' ? 'DNS' : 'ICMP'
  ctx.protocols.add(proto)
  const isFirstForward = kind === 'icmp-request' || kind === 'dns-query'
  const pkt = packetName(kind)
  const originName = unitLabel(ctx, origin)

  if (!origin.adminUp) {
    const failure: FailureInfo = {
      nodeId: origin.nodeId,
      interfaceId: origin.physicalInterfaceId,
      reasonCode: 'interfaceDown',
      reasonMessage: `La interfaz ${origin.physicalInterfaceName} de ${nodeName(state, origin.nodeId)} está desactivada administrativamente.`,
    }
    failEvent(ctx, failure, 'interface-down', proto)
    return { delivered: false, failure }
  }

  let current: L3Unit = origin
  let nextHopIp: string

  if (origin.role === 'host') {
    const decision = decideHostNextHop(state, origin, destIp)
    if (!decision.ok) {
      failEvent(ctx, decision.failure, 'next-hop-error', proto)
      return { delivered: false, failure: decision.failure }
    }
    nextHopIp = decision.nextHopIp
    if (decision.viaGateway) {
      pushEvent(ctx, {
        type: 'route-decision',
        sourceNodeId: origin.nodeId,
        interfaceId: origin.physicalInterfaceId,
        message: `${nodeName(state, origin.nodeId)} comprueba el destino ${destIp}: está en otra subred. Usa la puerta de enlace ${nextHopIp}.`,
        severity: 'info',
        protocol: proto,
      })
    } else {
      pushEvent(ctx, {
        type: 'route-decision',
        sourceNodeId: origin.nodeId,
        interfaceId: origin.physicalInterfaceId,
        message: `${nodeName(state, origin.nodeId)} comprueba el destino ${destIp}: está en su misma subred (${networkOf(origin.ip, origin.prefix)}/${origin.prefix}). Lo envía directamente.`,
        severity: 'info',
        protocol: proto,
      })
    }
  } else {
    // El paquete nace en una interfaz de router (por ejemplo, la respuesta de un ping al propio router)
    const router = getNode(state, origin.nodeId)
    if (!router || !isRouterNode(router)) {
      const failure: FailureInfo = {
        nodeId: origin.nodeId,
        reasonCode: 'invalidOrigin',
        reasonMessage: `Origen no válido: ${origin.nodeId}.`,
      }
      failEvent(ctx, failure, 'next-hop-error', proto)
      return { delivered: false, failure }
    }
    if (sameSubnet(origin.ip, destIp, origin.prefix)) {
      nextHopIp = destIp
    } else {
      const lookup = lookupRoute(state, router, destIp)
      if (lookup.status !== 'found') {
        const failure = routeLookupFailure(router, lookup, destIp)
        failEvent(ctx, failure, 'routing-error', proto)
        return { delivered: false, failure }
      }
      current = lookup.egress
      nextHopIp = lookup.nextHopIp
    }
  }

  const seenRouters = new Set<string>()
  let ttl = 64
  let guard = 0

  while (guard < 64) {
    guard += 1

    // 1) Resolución ARP del siguiente salto
    const arp = resolveArp(ctx, current, nextHopIp, kind)
    if (!arp.ok || !arp.pathSteps || !arp.targetNodeId || !arp.targetUnit) {
      const viaGateway = current.role === 'host' && nextHopIp !== destIp
      const message = viaGateway
        ? `Sin respuesta ARP para la puerta de enlace ${nextHopIp}: ${originName} no puede enviar el paquete fuera de su red local. El paquete no llega a ${destIp}.`
        : `Sin respuesta ARP para ${nextHopIp}: el paquete no puede continuar hacia ${destIp}.`
      const failure: FailureInfo = {
        nodeId: current.nodeId,
        nodeName: nodeName(state, current.nodeId),
        interfaceId: current.physicalInterfaceId,
        reasonCode: arp.reasonCode ?? 'arpNoReply',
        reasonMessage: message,
      }
      failEvent(ctx, failure, 'send-failed', proto)
      return { delivered: false, failure }
    }

    // 2) Envío de la trama al siguiente salto
    const sendIndex = pushEvent(ctx, {
      type: isFirstForward ? 'packet-sent' : 'reply-sent',
      sourceNodeId: current.nodeId,
      targetNodeId: arp.targetNodeId,
      interfaceId: current.physicalInterfaceId,
      message: `${unitLabel(ctx, current)} envía ${pkt} hacia ${nextHopIp} (MAC destino ${arp.mac}).`,
      severity: 'info',
      protocol: proto,
      metadata: { nextHopIp, dstMac: arp.mac },
    })
    pushSteps(ctx, arp.pathSteps, kind, sendIndex)

    const recipient = arp.targetUnit

    // 3) Entrega en host destino
    if (recipient.role === 'host') {
      const targetName = nodeName(state, recipient.nodeId)
      pushEvent(ctx, {
        type: 'packet-received',
        sourceNodeId: recipient.nodeId,
        targetNodeId: current.nodeId,
        interfaceId: recipient.physicalInterfaceId,
        message: `${targetName} (${recipient.ip}) recibe ${pkt}${isFirstForward ? ` desde ${origin.ip}` : ''}.`,
        severity: 'success',
        protocol: proto,
      })
      return { delivered: true, targetNodeId: recipient.nodeId, targetUnit: recipient }
    }

    // 4) Entrega en router
    const router = getNode(state, recipient.nodeId)
    if (!router || !isRouterNode(router)) {
      const failure: FailureInfo = {
        nodeId: recipient.nodeId,
        reasonCode: 'invalidRecipient',
        reasonMessage: `Receptor no válido para el siguiente salto ${nextHopIp}.`,
      }
      failEvent(ctx, failure, 'send-failed', proto)
      return { delivered: false, failure }
    }
    if (recipient.ip === destIp) {
      pushEvent(ctx, {
        type: 'packet-received',
        sourceNodeId: router.id,
        targetNodeId: current.nodeId,
        interfaceId: recipient.physicalInterfaceId,
        message: `${router.name} (${recipient.ip}) recibe ${pkt}: es el destino final.`,
        severity: 'success',
        protocol: proto,
      })
      return { delivered: true, targetNodeId: router.id, targetUnit: recipient }
    }

    // 5) Reenvío por el router
    ttl -= 1
    pushEvent(ctx, {
      type: 'router-hop',
      sourceNodeId: router.id,
      interfaceId: recipient.physicalInterfaceId,
      message: `${router.name} recibe el paquete para ${destIp} por ${recipient.subinterfaceName ?? recipient.physicalInterfaceName}. TTL=${ttl}.`,
      severity: 'info',
      protocol: proto,
      metadata: { ttl },
    })
    if (seenRouters.has(router.id)) {
      const failure: FailureInfo = {
        nodeId: router.id,
        nodeName: router.name,
        reasonCode: 'routingLoop',
        reasonMessage: `Bucle de encaminamiento: el paquete vuelve a ${router.name}. TTL expirado (${ttl}); el paquete se descarta.`,
      }
      failEvent(ctx, failure, 'routing-error', proto)
      return { delivered: false, failure }
    }
    seenRouters.add(router.id)
    if (ttl <= 0) {
      const failure: FailureInfo = {
        nodeId: router.id,
        nodeName: router.name,
        reasonCode: 'ttlExceeded',
        reasonMessage: `TTL expirado en ${router.name}: el paquete se descarta.`,
      }
      failEvent(ctx, failure, 'routing-error', proto)
      return { delivered: false, failure }
    }

    const lookup = lookupRoute(state, router, destIp)
    if (lookup.status !== 'found') {
      const failure = routeLookupFailure(router, lookup, destIp)
      failEvent(ctx, failure, 'routing-error', proto)
      return { delivered: false, failure }
    }

    pushEvent(ctx, {
      type: 'route-lookup',
      sourceNodeId: router.id,
      interfaceId: lookup.egress.physicalInterfaceId,
      message: `${router.name} consulta su tabla de rutas: ${describeRoute(lookup.route)}. Reenvía por ${lookup.egress.subinterfaceName ?? lookup.egress.physicalInterfaceName} hacia ${lookup.nextHopIp}.`,
      severity: 'info',
      protocol: proto,
      metadata: { nextHopIp: lookup.nextHopIp },
    })

    current = lookup.egress
    nextHopIp = lookup.nextHopIp
  }

  const failure: FailureInfo = {
    nodeId: current.nodeId,
    reasonCode: 'hopLimit',
    reasonMessage: `Se superó el número máximo de saltos intentando alcanzar ${destIp}.`,
  }
  failEvent(ctx, failure, 'routing-error', proto)
  return { delivered: false, failure }
}

function routeLookupFailure(
  router: RouterNode,
  lookup: Exclude<ReturnType<typeof lookupRoute>, { status: 'found' }>,
  destIp: string,
): FailureInfo {
  if (lookup.status === 'unreachable-next-hop') {
    return {
      nodeId: router.id,
      nodeName: router.name,
      reasonCode: 'staticNextHopUnreachable',
      reasonMessage: `${router.name} tiene una ruta hacia ${lookup.route.network}/${lookup.route.prefix} con siguiente salto ${lookup.route.nextHop}, pero ese siguiente salto no es alcanzable por ninguna interfaz conectada.`,
    }
  }
  return {
    nodeId: router.id,
    nodeName: router.name,
    reasonCode: 'noRoute',
    reasonMessage: `${router.name} no tiene ninguna ruta hacia ${destIp}. El paquete se descarta (destination unreachable).`,
  }
}

