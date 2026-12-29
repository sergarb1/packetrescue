import type { MissionLink, MissionNode, RouterNode } from '../../schemas/mission-types'
import { isHostNode, isRouterNode, isSwitchNode } from '../../schemas/mission-types'
import type { NetworkState, RuntimeState } from './types'
import { resolveDhcpLease } from '../services/dhcp'

export function emptyRuntime(): RuntimeState {
  return { arp: {}, macTables: {}, nat: {} }
}

/**
 * Clonado profundo de datos JSON puros. Se usa en lugar de structuredClone porque el estado
 * puede llegar envuelto en proxies reactivos (Pinia/Vue) que structuredClone no acepta.
 */
export function cloneData<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T
}

export function createState(input: { nodes: MissionNode[]; links: MissionLink[] }): NetworkState {
  return {
    nodes: cloneData(input.nodes),
    links: cloneData(input.links),
    runtime: emptyRuntime(),
  }
}

export function cloneState(state: NetworkState): NetworkState {
  return cloneData(state)
}

/** Estado con cachés vacías (para evaluar condiciones o reiniciar una misión). */
export function freshState(state: NetworkState): NetworkState {
  const copy = cloneState(state)
  copy.runtime = emptyRuntime()
  return copy
}

export function resetRuntime(state: NetworkState): void {
  state.runtime = emptyRuntime()
}

export function getNode(state: NetworkState, nodeId: string): MissionNode | undefined {
  return state.nodes.find((n) => n.id === nodeId)
}

export function nodeName(state: NetworkState, nodeId: string): string {
  return getNode(state, nodeId)?.name ?? nodeId
}

/** MAC determinista derivada de la posición del nodo y de la interfaz (no depende del reloj ni del azar). */
export function macOf(state: NetworkState, nodeId: string, interfaceId: string): string {
  const node = getNode(state, nodeId)
  const nodeIdx = state.nodes.findIndex((n) => n.id === nodeId) + 1
  let ifIdx = 1
  if (node) {
    if (isHostNode(node)) {
      ifIdx = node.interfaces.findIndex((i) => i.id === interfaceId) + 1
    } else if (isRouterNode(node)) {
      ifIdx = node.interfaces.findIndex((i) => i.id === interfaceId) + 1
    } else if (isSwitchNode(node)) {
      ifIdx = node.ports.findIndex((p) => p.id === interfaceId) + 1
    }
  }
  const hex = (n: number) => Math.max(0, n).toString(16).padStart(2, '0').toUpperCase()
  return `02:00:00:00:${hex(nodeIdx)}:${hex(ifIdx)}`
}

/** Enlace conectado al extremo indicado (o undefined). */
export function findLink(state: NetworkState, nodeId: string, interfaceId: string): MissionLink | undefined {
  return state.links.find(
    (l) =>
      (l.a.nodeId === nodeId && l.a.interfaceId === interfaceId) ||
      (l.b.nodeId === nodeId && l.b.interfaceId === interfaceId),
  )
}

export function otherEnd(link: MissionLink, nodeId: string, interfaceId: string): { nodeId: string; interfaceId: string } {
  if (link.a.nodeId === nodeId && link.a.interfaceId === interfaceId) return link.b
  return link.a
}

export function linksFromInterface(state: NetworkState, nodeId: string, interfaceId: string): MissionLink[] {
  return state.links.filter(
    (l) =>
      (l.a.nodeId === nodeId && l.a.interfaceId === interfaceId) ||
      (l.b.nodeId === nodeId && l.b.interfaceId === interfaceId),
  )
}

/** Unidad con direccionamiento de nivel 3 (interfaz de host, interfaz de router o subinterfaz). */
export interface L3Unit {
  role: 'host' | 'router'
  nodeId: string
  physicalInterfaceId: string
  physicalInterfaceName: string
  subinterfaceId?: string
  subinterfaceName?: string
  /** Etiqueta 802.1Q con la que sale el tráfico de esta unidad (null = sin etiqueta). */
  vlanTag: number | null
  vlanId?: number
  ip: string
  prefix: number
  adminUp: boolean
  mac: string
  gateway?: string
  dns?: string
}

export function hostUnit(state: NetworkState, nodeId: string, interfaceId?: string): L3Unit | undefined {
  const node = getNode(state, nodeId)
  if (!node || !isHostNode(node)) return undefined
  const iface = interfaceId ? node.interfaces.find((i) => i.id === interfaceId) : node.interfaces[0]
  if (!iface) return undefined
  if (iface.dhcp) {
    // Cliente DHCP: la dirección, máscara, puerta de enlace y DNS salen de la concesión.
    const resolution = resolveDhcpLease(state, node.id, iface.id)
    const lease = resolution.ok ? resolution.lease : undefined
    return {
      role: 'host',
      nodeId: node.id,
      physicalInterfaceId: iface.id,
      physicalInterfaceName: iface.name,
      vlanTag: null,
      ip: lease?.ip ?? '0.0.0.0',
      prefix: lease?.prefix ?? iface.prefix,
      adminUp: iface.adminUp,
      mac: macOf(state, node.id, iface.id),
      gateway: lease?.gateway ?? '',
      dns: lease?.dns,
    }
  }
  return {
    role: 'host',
    nodeId: node.id,
    physicalInterfaceId: iface.id,
    physicalInterfaceName: iface.name,
    vlanTag: null,
    ip: iface.ip,
    prefix: iface.prefix,
    adminUp: iface.adminUp,
    mac: macOf(state, node.id, iface.id),
    gateway: iface.gateway,
    dns: iface.dns,
  }
}

export function routerUnits(state: NetworkState, router: RouterNode): L3Unit[] {
  const units: L3Unit[] = []
  for (const iface of router.interfaces) {
    const mac = macOf(state, router.id, iface.id)
    if (iface.subinterfaces.length > 0) {
      for (const sub of iface.subinterfaces) {
        units.push({
          role: 'router',
          nodeId: router.id,
          physicalInterfaceId: iface.id,
          physicalInterfaceName: iface.name,
          subinterfaceId: sub.id,
          subinterfaceName: sub.name,
          vlanTag: sub.vlanId,
          vlanId: sub.vlanId,
          ip: sub.ip,
          prefix: sub.prefix,
          adminUp: iface.adminUp && sub.adminUp,
          mac,
        })
      }
    } else if (iface.ip !== null && iface.prefix !== null) {
      units.push({
        role: 'router',
        nodeId: router.id,
        physicalInterfaceId: iface.id,
        physicalInterfaceName: iface.name,
        subinterfaceName: undefined,
        vlanTag: null,
        subinterfaceId: undefined,
        ip: iface.ip,
        prefix: iface.prefix,
        adminUp: iface.adminUp,
        mac,
      })
    }
  }
  return units
}

export function getRouterUnit(state: NetworkState, router: RouterNode, physicalInterfaceId: string, subinterfaceId?: string): L3Unit | undefined {
  const units = routerUnits(state, router)
  return units.find(
    (u) => u.physicalInterfaceId === physicalInterfaceId && (u.subinterfaceId ?? undefined) === (subinterfaceId ?? undefined),
  )
}

/** Todas las unidades L3 de la red (hosts y routers). */
export function allL3Units(state: NetworkState): L3Unit[] {
  const units: L3Unit[] = []
  for (const node of state.nodes) {
    if (isHostNode(node)) {
      const u = hostUnit(state, node.id)
      if (u) units.push(u)
    } else if (isRouterNode(node)) {
      units.push(...routerUnits(state, node))
    }
  }
  return units
}

export function findUnitsByIp(state: NetworkState, ip: string): L3Unit[] {
  return allL3Units(state).filter((u) => u.ip === ip)
}

export function unitKey(u: Pick<L3Unit, 'nodeId' | 'physicalInterfaceId' | 'subinterfaceId'>): string {
  return `${u.nodeId}:${u.physicalInterfaceId}:${u.subinterfaceId ?? '-'}`
}

export function unitLabel(state: NetworkState, u: Pick<L3Unit, 'nodeId' | 'physicalInterfaceName' | 'subinterfaceName'>): string {
  const name = nodeName(state, u.nodeId)
  return u.subinterfaceName ? `${name} ${u.subinterfaceName}` : `${name} ${u.physicalInterfaceName}`
}
