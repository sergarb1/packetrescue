/**
 * Tipos y guardas de misión sin dependencias (sin Zod).
 * El código de la aplicación importa desde aquí para que el validador
 * de esquemas no se incluya en el bundle del navegador.
 */

export type WifiSecurity = 'abierta' | 'WPA2' | 'WPA3'

/** Potencia de transmisión Wi-Fi del cliente (alcance educativo: baja 15 m, media 30 m, alta 50 m). */
export type WifiPower = 'baja' | 'media' | 'alta'

export interface HostInterface {
  id: string
  name: string
  adminUp: boolean
  ip: string
  prefix: number
  gateway: string
  dns?: string
  ntp?: string
  dhcp?: boolean
  wifiSsid?: string
  wifiSecurity?: WifiSecurity
  wifiChannel?: number
  wifiPower?: WifiPower
}

export interface DnsService {
  enabled: boolean
  records: { name: string; type: 'A'; ip: string }[]
}

export interface WebService {
  enabled: boolean
}

export interface DhcpService {
  enabled: boolean
  poolStart: string
  poolEnd: string
  prefix: number
  gateway: string
  dns: string
}

export interface NtpService {
  enabled: boolean
}

export interface PcNode {
  kind: 'pc'
  id: string
  name: string
  x: number
  y: number
  interfaces: HostInterface[]
}

export interface ServerNode {
  kind: 'server'
  id: string
  name: string
  x: number
  y: number
  interfaces: HostInterface[]
  services?: {
    dns?: DnsService
    web?: WebService
    dhcp?: DhcpService
    ntp?: NtpService
  }
}

export interface SwitchPort {
  id: string
  name: string
  adminUp: boolean
  mode: 'access' | 'trunk'
  accessVlan: number | null
  allowedVlans: number[]
  nativeVlan?: number
  stpBlocked?: boolean
  /** Grupo EtherChannel (port-channel) al que pertenece el puerto. */
  channelGroup?: number
}

export interface SwitchNode {
  kind: 'switch'
  id: string
  name: string
  x: number
  y: number
  vlans: { id: number; name: string }[]
  ports: SwitchPort[]
  /** Modo stacking (pila de switches). Si está desactivado, el switch funciona en modo autónomo. */
  stack?: {
    enabled: boolean
    member: number
  }
}

export interface Subinterface {
  id: string
  name: string
  vlanId: number
  adminUp: boolean
  ip: string
  prefix: number
}

export type AclRule = {
  action: 'permit' | 'deny'
  protocol: 'ip' | 'icmp'
  source: string
  destination: string
}

export interface HsrpConfig {
  enabled: boolean
  virtualIp: string
  priority: number
}

export interface RouterInterface {
  id: string
  name: string
  adminUp: boolean
  ip: string | null
  prefix: number | null
  subinterfaces: Subinterface[]
  aclIn?: AclRule[]
  hsrp?: HsrpConfig
}

export interface OspfConfig {
  enabled: boolean
  area: number
}

export interface NatConfig {
  enabled: boolean
  insideInterface: string
  outsideInterface: string
}

export interface StaticRoute {
  id: string
  network: string
  prefix: number
  nextHop: string
}

export interface RouterNode {
  kind: 'router'
  id: string
  name: string
  x: number
  y: number
  interfaces: RouterInterface[]
  staticRoutes: StaticRoute[]
  ospf?: OspfConfig
  nat?: NatConfig
}

export type MissionNode = PcNode | ServerNode | SwitchNode | RouterNode
export type HostNode = PcNode | ServerNode

export interface MissionLink {
  id: string
  a: { nodeId: string; interfaceId: string }
  b: { nodeId: string; interfaceId: string }
  down?: boolean
  wireless?: {
    ssid: string
    security?: WifiSecurity
    channel?: number
    /** Distancia cliente-punto de acceso en metros (cobertura). */
    distanceM?: number
    /** Canales usados por redes vecinas que interfieren (solape de ±4 canales en 2,4 GHz). */
    noiseChannels?: number[]
  }
  /** Enlace de stack entre dos switches de la misma pila. */
  stack?: boolean
}

export type Repair =
  | { type: 'setIp'; nodeId: string; interfaceId: string; ip: string }
  | { type: 'setPrefix'; nodeId: string; interfaceId: string; prefix: number }
  | { type: 'setGateway'; nodeId: string; interfaceId: string; gateway: string }
  | { type: 'setDns'; nodeId: string; interfaceId: string; dns: string }
  | { type: 'setAdmin'; nodeId: string; interfaceId: string; up: boolean }
  | { type: 'setAccessVlan'; nodeId: string; interfaceId: string; vlan: number }
  | { type: 'setPortMode'; nodeId: string; interfaceId: string; mode: 'access' | 'trunk' }
  | { type: 'setTrunkAllowed'; nodeId: string; interfaceId: string; allowedVlans: number[] }
  | { type: 'setNativeVlan'; nodeId: string; interfaceId: string; nativeVlan: number }
  | { type: 'addStaticRoute'; nodeId: string; network: string; prefix: number; nextHop: string }
  | { type: 'removeStaticRoute'; nodeId: string; routeId: string }
  | { type: 'setOspf'; nodeId: string; enabled: boolean; area: number }
  | { type: 'setNat'; nodeId: string; enabled: boolean }
  | { type: 'setAcl'; nodeId: string; interfaceId: string; rules: AclRule[] }
  | { type: 'setHsrp'; nodeId: string; interfaceId: string; virtualIp: string }
  | { type: 'setLink'; linkId: string; up: boolean }
  | { type: 'setWifi'; nodeId: string; interfaceId: string; ssid: string }
  | { type: 'setStp'; nodeId: string; interfaceId: string; blocked: boolean }
  | { type: 'setService'; nodeId: string; service: 'dhcp' | 'ntp' | 'web'; enabled: boolean }
  | { type: 'setNtp'; nodeId: string; interfaceId: string; ntp: string }
  | { type: 'setWifiSecurity'; nodeId: string; interfaceId: string; security: WifiSecurity }
  | { type: 'setWifiChannel'; nodeId: string; interfaceId: string; channel: number }
  | { type: 'setEtherChannel'; nodeId: string; interfaceId: string; group: number | null }
  | { type: 'setStack'; nodeId: string; enabled: boolean }
  | { type: 'setWifiPower'; nodeId: string; interfaceId: string; power: WifiPower }
  | { type: 'setApChannel'; nodeId: string; interfaceId: string; channel: number }

export type WinCondition =
  | { type: 'all'; conditions: WinCondition[] }
  | { type: 'any'; conditions: WinCondition[] }
  | { type: 'not'; condition: WinCondition }
  | { type: 'icmpReachable'; source: string; target: string }
  | { type: 'dnsResolves'; client: string; name: string; expectedIp?: string }
  | { type: 'ntpSynced'; client: string }
  | { type: 'webReachable'; client: string; target: string }
  | { type: 'interfaceUp'; nodeId: string; interfaceId: string }
  | { type: 'addressWithinSubnet'; nodeId: string; interfaceId: string }
  | { type: 'noDuplicateAddresses' }

export interface Mission {
  schemaVersion: 1
  id: string
  version: number
  title: string
  campaign: string
  sector: string
  difficulty: number
  estimatedMinutes: number
  description: string
  context: string
  symptoms: string[]
  objectives: string[]
  curriculum: {
    topics: string[]
    unitIds: string[]
    learningOutcomes: string[]
  }
  resources: {
    apuntesUrl: string
  }
  hints: [string, string, string]
  nodes: MissionNode[]
  links: MissionLink[]
  winConditions: WinCondition
  scoring: {
    threeStarsMaxMoves: number
    twoStarsMaxMoves: number
    hintPenalty: number
    xpBase: number
  }
  referenceSolution: Repair[]
  debrief: {
    cause: string
    why: string
    concept: string
    commonMistakes: string[]
  }
  seed?: number
}

export function isHostNode(node: MissionNode): node is HostNode {
  return node.kind === 'pc' || node.kind === 'server'
}

export function isRouterNode(node: MissionNode): node is RouterNode {
  return node.kind === 'router'
}

export function isSwitchNode(node: MissionNode): node is SwitchNode {
  return node.kind === 'switch'
}
