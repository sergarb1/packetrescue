import { isHostNode, isRouterNode, isSwitchNode, type SwitchNode, type SwitchPort, type WifiPower } from '../../schemas/mission-types'
import { getNode, linksFromInterface, otherEnd } from '../core/state'
import type { MissionLink } from '../../schemas/mission-types'
import type { NetworkState } from '../core/types'

export interface PathStep {
  linkId: string
  from: string
  to: string
}

export interface OutFrame {
  srcMac: string
  /** null = difusión (broadcast) */
  dstMac: string | null
}

export interface L2Origin {
  nodeId: string
  physicalInterfaceId: string
  tag: number | null
}

export interface L2Recipient {
  nodeId: string
  physicalInterfaceId: string
  subinterfaceId?: string
  tag: number | null
  pathNodes: string[]
  pathSteps: PathStep[]
}

export interface L2Drop {
  nodeId: string
  interfaceId: string
  reason: string
}

export interface L2Delivery {
  recipients: L2Recipient[]
  dropped: L2Drop[]
}

interface QueueItem {
  nodeId: string
  inIfId: string
  tag: number | null
  pathNodes: string[]
  pathSteps: PathStep[]
}

function isVlanOnTrunk(port: SwitchPort, vlan: number): boolean {
  return port.allowedVlans.includes(vlan)
}

function vlanExists(sw: SwitchNode, vlan: number): boolean {
  return sw.vlans.some((v) => v.id === vlan)
}

interface ChannelEntry {
  linkId: string
  aGroup?: number
  bGroup?: number
}

/**
 * Un enlace entre dos switches pertenece a un bundle EtherChannel si algún extremo tiene
 * `channelGroup`. El bundle está suspendido si algún miembro no coincide (falta un extremo,
 * grupos distintos entre sí o entre miembros del mismo par de switches).
 */
function channelBundles(state: NetworkState): Map<string, ChannelEntry[]> {
  const bundles = new Map<string, ChannelEntry[]>()
  for (const link of state.links) {
    const aNode = getNode(state, link.a.nodeId)
    const bNode = getNode(state, link.b.nodeId)
    if (!aNode || !bNode || !isSwitchNode(aNode) || !isSwitchNode(bNode)) continue
    const aGroup = aNode.ports.find((p) => p.id === link.a.interfaceId)?.channelGroup
    const bGroup = bNode.ports.find((p) => p.id === link.b.interfaceId)?.channelGroup
    if (aGroup === undefined && bGroup === undefined) continue
    const key = [link.a.nodeId, link.b.nodeId].sort().join('|')
    const list = bundles.get(key) ?? []
    list.push({ linkId: link.id, aGroup, bGroup })
    bundles.set(key, list)
  }
  return bundles
}

function bundleSuspended(entries: ChannelEntry[]): boolean {
  let group: number | undefined
  for (const entry of entries) {
    if (entry.aGroup === undefined || entry.bGroup === undefined || entry.aGroup !== entry.bGroup) return true
    if (group === undefined) group = entry.aGroup
    else if (group !== entry.aGroup) return true
  }
  return false
}

/** Enlaces cuyo port-channel está suspendido por configuración incompatible entre extremos. */
export function suspendedEtherChannelLinkIds(state: NetworkState): Set<string> {
  const suspended = new Set<string>()
  for (const entries of channelBundles(state).values()) {
    if (entries.length > 0 && bundleSuspended(entries)) {
      for (const entry of entries) suspended.add(entry.linkId)
    }
  }
  return suspended
}

export function etherChannelLinkStatus(state: NetworkState, link: MissionLink): 'none' | 'ok' | 'suspended' {
  const aNode = getNode(state, link.a.nodeId)
  const bNode = getNode(state, link.b.nodeId)
  if (!aNode || !bNode || !isSwitchNode(aNode) || !isSwitchNode(bNode)) return 'none'
  const aGroup = aNode.ports.find((p) => p.id === link.a.interfaceId)?.channelGroup
  const bGroup = bNode.ports.find((p) => p.id === link.b.interfaceId)?.channelGroup
  if (aGroup === undefined && bGroup === undefined) return 'none'
  const key = [link.a.nodeId, link.b.nodeId].sort().join('|')
  return bundleSuspended(channelBundles(state).get(key) ?? []) ? 'suspended' : 'ok'
}

export interface SwitchChannelGroup {
  group: number
  members: string[]
  status: 'up' | 'suspended'
}

/** Grupos EtherChannel configurados en un switch y su estado (el bundle es del par de switches). */
export function switchEtherChannelGroups(state: NetworkState, switchId: string): SwitchChannelGroup[] {
  const sw = getNode(state, switchId)
  if (!sw || !isSwitchNode(sw)) return []
  const groups = new Map<number, string[]>()
  for (const port of sw.ports) {
    if (port.channelGroup === undefined) continue
    const members = groups.get(port.channelGroup) ?? []
    members.push(port.name)
    groups.set(port.channelGroup, members)
  }
  const result: SwitchChannelGroup[] = []
  for (const [group, members] of [...groups.entries()].sort((a, b) => a[0] - b[0])) {
    let suspended = false
    for (const port of sw.ports) {
      if (port.channelGroup !== group) continue
      for (const link of linksFromInterface(state, switchId, port.id)) {
        if (etherChannelLinkStatus(state, link) === 'suspended') suspended = true
      }
    }
    result.push({ group, members, status: suspended ? 'suspended' : 'up' })
  }
  return result
}

/** Alcance educativo de cada potencia Wi-Fi del cliente, en metros. */
export const WIFI_POWER_RANGE_M: Record<WifiPower, number> = { baja: 15, media: 30, alta: 50 }

export function wifiPowerRangeM(power: WifiPower | undefined): number {
  return WIFI_POWER_RANGE_M[power ?? 'alta']
}

/** En 2,4 GHz dos canales se solapan si difieren en 4 o menos (1, 6 y 11 no se solapan). */
export function wifiChannelsOverlap(a: number, b: number): boolean {
  return Math.abs(a - b) <= 4
}

/** Canales de redes vecinas que interfieren con el canal del punto de acceso. */
export function wifiInterferingChannels(link: MissionLink): number[] {
  const w = link.wireless
  if (!w || w.channel === undefined || !w.noiseChannels) return []
  return w.noiseChannels.filter((noise) => wifiChannelsOverlap(noise, w.channel as number))
}

function wifiLinkUsable(state: NetworkState, link: MissionLink): boolean {
  if (!link.wireless) return true
  if (wifiInterferingChannels(link).length > 0) return false
  for (const end of [link.a, link.b]) {
    const node = getNode(state, end.nodeId)
    if (!node || !isHostNode(node)) continue
    const iface = node.interfaces.find((i) => i.id === end.interfaceId)
    if (!iface || iface.wifiSsid !== link.wireless.ssid) return false
    if (link.wireless.security !== undefined && (iface.wifiSecurity ?? 'abierta') !== link.wireless.security) return false
    if (link.wireless.channel !== undefined && iface.wifiChannel !== undefined && iface.wifiChannel !== link.wireless.channel) {
      return false
    }
    if (link.wireless.distanceM !== undefined && link.wireless.distanceM > wifiPowerRangeM(iface.wifiPower)) {
      return false
    }
  }
  return true
}

function stackLinkUsable(state: NetworkState, link: MissionLink): boolean {
  if (!link.stack) return true
  for (const end of [link.a, link.b]) {
    const node = getNode(state, end.nodeId)
    if (!node || !isSwitchNode(node) || node.stack?.enabled !== true) return false
  }
  return true
}

/** Un enlace es usable si no está caído, el stacking coincide, el EtherChannel no está suspendido y, en Wi-Fi, SSID, seguridad y canal encajan. */
function linkUsable(state: NetworkState, link: MissionLink, suspendedChannels: Set<string>): boolean {
  if (link.down) return false
  if (suspendedChannels.has(link.id)) return false
  if (!stackLinkUsable(state, link)) return false
  if (!wifiLinkUsable(state, link)) return false
  return true
}

/**
 * Entrega una trama二层 (Ethernet/802.1Q) desde un extremo emisor.
 * Modelo educativo: aprende MAC, reenvía o inunda según la tabla de conmutación,
 * aplica VLAN de acceso y trunks (802.1Q), y termina en hosts o interfaces de router.
 */
export function deliverFrame(state: NetworkState, origin: L2Origin, frame: OutFrame): L2Delivery {
  const recipients: L2Recipient[] = []
  const dropped: L2Drop[] = []
  const visited = new Set<string>()
  const queue: QueueItem[] = []
  const suspendedChannels = suspendedEtherChannelLinkIds(state)

  for (const link of linksFromInterface(state, origin.nodeId, origin.physicalInterfaceId)) {
    if (!linkUsable(state, link, suspendedChannels)) continue
    const peer = otherEnd(link, origin.nodeId, origin.physicalInterfaceId)
    queue.push({
      nodeId: peer.nodeId,
      inIfId: peer.interfaceId,
      tag: origin.tag,
      pathNodes: [origin.nodeId, peer.nodeId],
      pathSteps: [{ linkId: link.id, from: origin.nodeId, to: peer.nodeId }],
    })
  }

  let guard = 0
  while (queue.length > 0 && guard < 10000) {
    guard += 1
    const item = queue.shift() as QueueItem
    const visitKey = `${item.nodeId}|${item.inIfId}|${item.tag === null ? 'u' : item.tag}`
    if (visited.has(visitKey)) continue
    visited.add(visitKey)

    const node = getNode(state, item.nodeId)
    if (!node) continue

    if (isSwitchNode(node)) {
      const ingress = node.ports.find((p) => p.id === item.inIfId)
      if (!ingress || !ingress.adminUp || ingress.stpBlocked) {
        dropped.push({ nodeId: node.id, interfaceId: item.inIfId, reason: 'Puerto desactivado o bloqueado por STP.' })
        continue
      }

      let vlan: number | null
      if (ingress.mode === 'access') {
        if (item.tag !== null) {
          dropped.push({ nodeId: node.id, interfaceId: ingress.id, reason: 'Trama etiquetada recibida en puerto de acceso.' })
          continue
        }
        vlan = ingress.accessVlan
        if (vlan === null || !vlanExists(node, vlan)) {
          dropped.push({ nodeId: node.id, interfaceId: ingress.id, reason: 'VLAN de acceso inexistente.' })
          continue
        }
      } else {
        vlan = item.tag ?? ingress.nativeVlan ?? 1
        if (!isVlanOnTrunk(ingress, vlan) || !vlanExists(node, vlan)) {
          dropped.push({ nodeId: node.id, interfaceId: ingress.id, reason: `VLAN ${vlan} no permitida en el trunk.` })
          continue
        }
      }

      // Aprendizaje de direcciones MAC por VLAN
      const tables = (state.runtime.macTables[node.id] ??= {})
      tables[`${vlan}|${frame.srcMac}`] = ingress.id

      // Decisión de reenvío
      let egressPorts: SwitchPort[]
      if (frame.dstMac !== null) {
        const learnedPortId = tables[`${vlan}|${frame.dstMac}`]
        if (learnedPortId !== undefined) {
          if (learnedPortId === ingress.id) {
            // La MAC destino está en el mismo puerto de entrada: se filtra la trama
            continue
          }
          const learnedPort = node.ports.find((p) => p.id === learnedPortId)
          egressPorts = learnedPort ? [learnedPort] : []
        } else {
          egressPorts = node.ports.filter((p) => p.id !== ingress.id)
        }
      } else {
        // Difusión: inunda todos los puertos salvo el de entrada
        egressPorts = node.ports.filter((p) => p.id !== ingress.id)
      }

      for (const egress of egressPorts) {
        if (!egress.adminUp || egress.stpBlocked) continue
        let outTag: number | null
        if (egress.mode === 'access') {
          if (egress.accessVlan !== vlan) continue
          outTag = null
        } else {
          if (!isVlanOnTrunk(egress, vlan)) continue
          outTag = egress.nativeVlan === vlan ? null : vlan
        }
        for (const link of linksFromInterface(state, node.id, egress.id)) {
          if (!linkUsable(state, link, suspendedChannels)) continue
          const peer = otherEnd(link, node.id, egress.id)
          queue.push({
            nodeId: peer.nodeId,
            inIfId: peer.interfaceId,
            tag: outTag,
            pathNodes: [...item.pathNodes, peer.nodeId],
            pathSteps: [...item.pathSteps, { linkId: link.id, from: node.id, to: peer.nodeId }],
          })
        }
      }
    } else if (isRouterNode(node)) {
      const iface = node.interfaces.find((i) => i.id === item.inIfId)
      if (!iface || !iface.adminUp) {
        dropped.push({ nodeId: node.id, interfaceId: item.inIfId, reason: 'Interfaz de router desactivada.' })
        continue
      }
      let subId: string | undefined
      if (iface.subinterfaces.length > 0) {
        if (item.tag !== null) {
          const sub = iface.subinterfaces.find((s) => s.vlanId === item.tag)
          if (!sub) {
            dropped.push({ nodeId: node.id, interfaceId: iface.id, reason: `No hay subinterfaz para la VLAN ${item.tag}.` })
            continue
          }
          if (!sub.adminUp) {
            dropped.push({ nodeId: node.id, interfaceId: iface.id, reason: 'Subinterfaz desactivada.' })
            continue
          }
          subId = sub.id
        } else if (iface.ip === null || iface.prefix === null) {
          // Trama sin etiqueta en una interfaz con subinterfaces y sin IP física: se descarta
          dropped.push({ nodeId: node.id, interfaceId: iface.id, reason: 'Trama sin etiqueta 802.1Q en interfaz con subinterfaces.' })
          continue
        }
      } else if (item.tag !== null) {
        dropped.push({ nodeId: node.id, interfaceId: iface.id, reason: 'Trama etiquetada recibida en interfaz física sin subinterfaces.' })
        continue
      }
      recipients.push({
        nodeId: node.id,
        physicalInterfaceId: iface.id,
        subinterfaceId: subId,
        tag: item.tag,
        pathNodes: item.pathNodes,
        pathSteps: item.pathSteps,
      })
    } else if (isHostNode(node)) {
      const iface = node.interfaces.find((i) => i.id === item.inIfId)
      if (!iface || !iface.adminUp) {
        dropped.push({ nodeId: node.id, interfaceId: item.inIfId, reason: 'Interfaz de host desactivada.' })
        continue
      }
      if (item.tag !== null) {
        dropped.push({ nodeId: node.id, interfaceId: iface.id, reason: 'El host no entiende tramas etiquetadas.' })
        continue
      }
      recipients.push({
        nodeId: node.id,
        physicalInterfaceId: iface.id,
        tag: null,
        pathNodes: item.pathNodes,
        pathSteps: item.pathSteps,
      })
    }
  }

  return { recipients, dropped }
}
