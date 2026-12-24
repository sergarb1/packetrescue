import { sameSubnet, networkOf } from '../addressing/ipv4'
import { routerUnits, type L3Unit } from '../core/state'
import type { NetworkState } from '../core/types'
import type { RouterNode } from '../../schemas/mission-types'

export interface RouteEntry {
  kind: 'connected' | 'static' | 'default'
  network: string
  prefix: number
  nextHop: string | null
  egressName: string | null
  reachable: boolean
  routeId?: string
}

function unitName(u: L3Unit): string {
  return u.subinterfaceName ?? u.physicalInterfaceName
}

/** Tabla de rutas efectiva de un router (conectadas + estáticas + por defecto). */
export function listRoutes(state: NetworkState, router: RouterNode): RouteEntry[] {
  const entries: RouteEntry[] = []
  const activeUnits = routerUnits(state, router).filter((u) => u.adminUp)
  for (const unit of activeUnits) {
    entries.push({
      kind: 'connected',
      network: networkOf(unit.ip, unit.prefix),
      prefix: unit.prefix,
      nextHop: null,
      egressName: unitName(unit),
      reachable: true,
    })
  }
  for (const route of router.staticRoutes) {
    const egress = activeUnits.find((u) => sameSubnet(route.nextHop, u.ip, u.prefix))
    entries.push({
      kind: route.prefix === 0 ? 'default' : 'static',
      network: networkOf(route.network, route.prefix),
      prefix: route.prefix,
      nextHop: route.nextHop,
      egressName: egress ? unitName(egress) : null,
      reachable: !!egress,
      routeId: route.id,
    })
  }
  return entries
}

export type RouteLookup =
  | { status: 'found'; egress: L3Unit; nextHopIp: string; route: RouteEntry }
  | { status: 'no-route' }
  | { status: 'unreachable-next-hop'; route: RouteEntry }

/**
 * Selección de ruta por prefijo más largo.
 * Las rutas conectadas se añaden antes que las estáticas, por lo que ganan los empates.
 */
export function lookupRoute(state: NetworkState, router: RouterNode, destIp: string): RouteLookup {
  const activeUnits = routerUnits(state, router).filter((u) => u.adminUp)
  interface Candidate {
    route: RouteEntry
    egress: L3Unit | null
    nextHopIp: string
  }
  const candidates: Candidate[] = []

  for (const unit of activeUnits) {
    if (sameSubnet(destIp, unit.ip, unit.prefix)) {
      candidates.push({
        route: {
          kind: 'connected',
          network: networkOf(unit.ip, unit.prefix),
          prefix: unit.prefix,
          nextHop: null,
          egressName: unitName(unit),
          reachable: true,
        },
        egress: unit,
        nextHopIp: destIp,
      })
    }
  }

  for (const route of router.staticRoutes) {
    if (!sameSubnet(destIp, route.network, route.prefix)) continue
    const egress = activeUnits.find((u) => sameSubnet(route.nextHop, u.ip, u.prefix)) ?? null
    candidates.push({
      route: {
        kind: route.prefix === 0 ? 'default' : 'static',
        network: networkOf(route.network, route.prefix),
        prefix: route.prefix,
        nextHop: route.nextHop,
        egressName: egress ? unitName(egress) : null,
        reachable: !!egress,
        routeId: route.id,
      },
      egress,
      nextHopIp: route.nextHop,
    })
  }

  if (candidates.length === 0) return { status: 'no-route' }

  let best = candidates[0]
  for (const candidate of candidates.slice(1)) {
    if (candidate.route.prefix > best.route.prefix) best = candidate
  }
  if (best.egress === null) return { status: 'unreachable-next-hop', route: best.route }
  return { status: 'found', egress: best.egress, nextHopIp: best.nextHopIp, route: best.route }
}

export function describeRoute(route: RouteEntry): string {
  if (route.kind === 'connected') {
    return `red conectada ${route.network}/${route.prefix} por ${route.egressName}`
  }
  if (route.kind === 'default') {
    return `ruta por defecto (0.0.0.0/0) vía ${route.nextHop}`
  }
  return `ruta estática ${route.network}/${route.prefix} vía ${route.nextHop}`
}
