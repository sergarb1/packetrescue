import { sameSubnet, networkOf } from '../addressing/ipv4'
import { routerUnits, type L3Unit } from '../core/state'
import type { NetworkState } from '../core/types'
import type { RouterNode } from '../../schemas/mission-types'

export interface RouteEntry {
  kind: 'connected' | 'static' | 'default' | 'ospf'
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

export interface OspfNeighbor {
  nodeId: string
  name: string
  ip: string
  area: number
  state: 'FULL' | 'MISMATCH' | 'DISABLED'
}

/** Vecinos OSPF directos: routers con una subred activa en común. */
export function ospfNeighbors(state: NetworkState, router: RouterNode): OspfNeighbor[] {
  const ownUnits = routerUnits(state, router).filter((u) => u.adminUp)
  const neighbors: OspfNeighbor[] = []
  for (const node of state.nodes) {
    if (node.kind !== 'router' || node.id === router.id) continue
    const otherUnits = routerUnits(state, node).filter((u) => u.adminUp)
    for (const lu of ownUnits) {
      const ru = otherUnits.find((u) => u.prefix === lu.prefix && sameSubnet(lu.ip, u.ip, lu.prefix))
      if (!ru) continue
      let neighborState: OspfNeighbor['state'] = 'DISABLED'
      if (router.ospf?.enabled && node.ospf?.enabled) {
        neighborState = router.ospf.area === node.ospf.area ? 'FULL' : 'MISMATCH'
      }
      neighbors.push({
        nodeId: node.id,
        name: node.name,
        ip: ru.ip,
        area: node.ospf?.area ?? 0,
        state: neighborState,
      })
      break
    }
  }
  return neighbors
}

/** Rutas que un router aprende por OSPF de sus vecinos directos del mismo área. */
export function ospfLearnedRoutes(state: NetworkState, router: RouterNode): RouteEntry[] {
  if (!router.ospf?.enabled) return []
  const ownUnits = routerUnits(state, router).filter((u) => u.adminUp)
  const routes: RouteEntry[] = []
  const seen = new Set<string>()
  for (const node of state.nodes) {
    if (node.kind !== 'router' || node.id === router.id) continue
    if (!node.ospf?.enabled || node.ospf.area !== router.ospf.area) continue
    const otherUnits = routerUnits(state, node).filter((u) => u.adminUp)
    let localUnit: L3Unit | undefined
    let remoteUnit: L3Unit | undefined
    for (const lu of ownUnits) {
      const ru = otherUnits.find((u) => u.prefix === lu.prefix && sameSubnet(lu.ip, u.ip, lu.prefix))
      if (ru) {
        localUnit = lu
        remoteUnit = ru
        break
      }
    }
    if (!localUnit || !remoteUnit) continue
    for (const u of otherUnits) {
      const network = networkOf(u.ip, u.prefix)
      const key = `${network}/${u.prefix}`
      if (seen.has(key)) continue
      seen.add(key)
      routes.push({
        kind: 'ospf',
        network,
        prefix: u.prefix,
        nextHop: remoteUnit.ip,
        egressName: unitName(localUnit),
        reachable: true,
      })
    }
  }
  return routes
}

/** Tabla de rutas efectiva de un router (conectadas + estáticas + por defecto + OSPF). */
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
  for (const route of ospfLearnedRoutes(state, router)) {
    // Si el router ya tiene una ruta conectada o estática más específica, no se duplica
    if (entries.some((e) => e.network === route.network && e.prefix === route.prefix)) continue
    entries.push(route)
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

  for (const route of ospfLearnedRoutes(state, router)) {
    if (!sameSubnet(destIp, route.network, route.prefix)) continue
    const egress = activeUnits.find((u) => sameSubnet(route.nextHop ?? '', u.ip, u.prefix)) ?? null
    candidates.push({
      route,
      egress,
      nextHopIp: route.nextHop ?? destIp,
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
  if (route.kind === 'ospf') {
    return `ruta OSPF ${route.network}/${route.prefix} vía ${route.nextHop}`
  }
  return `ruta estática ${route.network}/${route.prefix} vía ${route.nextHop}`
}
