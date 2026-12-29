import { isRouterNode, type RouterNode } from '../../schemas/mission-types'
import { isHostAddress, isValidIpv4, networkOf, sameSubnet, validateGateway } from '../addressing/ipv4'
import { getNode, nodeName, routerUnits, type L3Unit } from '../core/state'
import type { FailureInfo, HopKind } from '../core/types'
import { resolveArp } from '../ethernet/arp'
import { describeRoute, lookupRoute } from '../routing/routing'
import { pushEvent, pushSteps, type TraceContext } from './context'

export interface TraceOutcome {
  delivered: boolean
  targetNodeId?: string
  targetUnit?: L3Unit
  /** IP de origen vista por el destino (puede cambiar si hay NAT por el camino). */
  effectiveSourceIp?: string
  failure?: FailureInfo
}

function ipMatches(ip: string, spec: string): boolean {
  if (spec === 'any' || spec === '0.0.0.0/0') return true
  const [net, prefixText] = spec.split('/')
  const prefix = prefixText === undefined ? 32 : Number(prefixText)
  if (!isValidIpv4(ip) || !isValidIpv4(net) || !Number.isInteger(prefix)) return false
  return sameSubnet(ip, net, prefix)
}

function matchesAclRule(
  rule: { action: 'permit' | 'deny'; protocol: 'ip' | 'icmp'; source: string; destination: string },
  kind: HopKind,
  sourceIp: string,
  destinationIp: string,
): boolean {
  if (rule.protocol === 'icmp' && kind !== 'icmp-request' && kind !== 'icmp-reply') return false
  return ipMatches(sourceIp, rule.source) && ipMatches(destinationIp, rule.destination)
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
    case 'ntp-request':
      return 'petición NTP'
    case 'ntp-response':
      return 'respuesta NTP'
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
  targetDestIp: string,
  kind: HopKind,
): TraceOutcome {
  const state = ctx.state
  let destIp = targetDestIp
  const proto =
    kind === 'dns-query' || kind === 'dns-response'
      ? 'DNS'
      : kind === 'ntp-request' || kind === 'ntp-response'
        ? 'NTP'
        : 'ICMP'
  ctx.protocols.add(proto)
  const isFirstForward = kind === 'icmp-request' || kind === 'dns-query' || kind === 'ntp-request'
  const pkt = packetName(kind)
  const originName = unitLabel(ctx, origin)
  let currentSourceIp = origin.ip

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
        message: `${targetName} (${recipient.ip}) recibe ${pkt}${isFirstForward ? ` desde ${currentSourceIp}` : ''}.`,
        severity: 'success',
        protocol: proto,
      })
      return { delivered: true, targetNodeId: recipient.nodeId, targetUnit: recipient, effectiveSourceIp: currentSourceIp }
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
    // 4a) ACL entrante en la interfaz física del router
    const inIface = router.interfaces.find((i) => i.id === recipient.physicalInterfaceId)
    const inboundRules = inIface?.aclIn ?? []
    const matchedRule = inboundRules.find((rule) => matchesAclRule(rule, kind, currentSourceIp, destIp))
    if (matchedRule && matchedRule.action === 'deny') {
      const failure: FailureInfo = {
        nodeId: router.id,
        nodeName: router.name,
        interfaceId: inIface?.id,
        reasonCode: 'aclDenied',
        reasonMessage: `La ACL entrante de ${router.name} ${inIface?.name ?? ''} bloquea el tráfico de ${currentSourceIp} hacia ${destIp}.`,
      }
      failEvent(ctx, failure, 'acl-denied', proto)
      return { delivered: false, failure }
    }

    // 4b) NAT/PAT de vuelta: paquete para la IP externa → traducir a la IP interna
    if (router.nat?.enabled && recipient.ip === destIp) {
      const outsideIface = router.interfaces.find((i) => i.id === router.nat?.outsideInterface)
      const mapping = state.runtime.nat[`${router.id}|${currentSourceIp}`]
      if (outsideIface && recipient.physicalInterfaceId === outsideIface.id && mapping) {
        const [insideIp, outsideIp] = mapping.split('|')
        if (outsideIp === destIp) {
          pushEvent(ctx, {
            type: 'nat-translate',
            sourceNodeId: router.id,
            interfaceId: recipient.physicalInterfaceId,
            message: `${router.name} traduce la respuesta dirigida a ${outsideIp} hacia ${insideIp} (NAT/PAT).`,
            severity: 'info',
            protocol: 'NAT',
          })
          ctx.protocols.add('NAT')
          destIp = insideIp
        }
      }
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
      return { delivered: true, targetNodeId: router.id, targetUnit: recipient, effectiveSourceIp: currentSourceIp }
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

    // 4c) NAT/PAT de ida: sale por la interfaz externa → origen traducido a la IP externa
    if (router.nat?.enabled) {
      const insideIface = router.interfaces.find((i) => i.id === router.nat?.insideInterface)
      if (
        insideIface &&
        recipient.physicalInterfaceId === insideIface.id &&
        lookup.egress.physicalInterfaceId === router.nat.outsideInterface
      ) {
        const outsideUnit = routerUnits(state, router).find(
          (u) => u.physicalInterfaceId === router.nat?.outsideInterface && u.subinterfaceId === undefined && u.adminUp,
        )
        if (outsideUnit) {
          const insideIp = currentSourceIp
          state.runtime.nat[`${router.id}|${destIp}`] = `${insideIp}|${outsideUnit.ip}`
          pushEvent(ctx, {
            type: 'nat-translate',
            sourceNodeId: router.id,
            interfaceId: lookup.egress.physicalInterfaceId,
            message: `${router.name} traduce el origen ${insideIp} a ${outsideUnit.ip} al salir por ${outsideUnit.physicalInterfaceName} (NAT/PAT).`,
            severity: 'info',
            protocol: 'NAT',
          })
          ctx.protocols.add('NAT')
          currentSourceIp = outsideUnit.ip
        }
      }
    }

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

