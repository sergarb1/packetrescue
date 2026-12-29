import type { MissionLink, MissionNode } from '../../schemas/mission-types'

export interface SimulationEvent {
  id: string
  type: string
  sourceNodeId?: string
  targetNodeId?: string
  interfaceId?: string
  message: string
  severity: 'info' | 'success' | 'warning' | 'error'
  /** Marca de tiempo lógica y determinista (contador de eventos, no reloj real). */
  timestamp: number
  protocol?: string
  metadata?: Record<string, unknown>
}

export type HopKind =
  | 'arp-request'
  | 'arp-reply'
  | 'icmp-request'
  | 'icmp-reply'
  | 'dns-query'
  | 'dns-response'
  | 'ntp-request'
  | 'ntp-response'

/** Un salto físico (enlace) que recorre un paquete en la topología. */
export interface SimulationHop {
  from: string
  to: string
  linkId?: string
  kind: HopKind
  ok: boolean
  eventIndex?: number
}

export interface FailureInfo {
  nodeId?: string
  nodeName?: string
  interfaceId?: string
  reasonCode: string
  reasonMessage: string
  /** Fallo original cuando el fallo es de la ruta de vuelta. */
  cause?: FailureInfo
}

export interface CacheSnapshot {
  arp: Record<string, { ip: string; mac: string }[]>
  macTables: Record<string, { vlan: number; mac: string; port: string }[]>
}

export interface SimulationResult {
  success: boolean
  events: SimulationEvent[]
  hops: SimulationHop[]
  /** Secuencia de nodos recorrida (sin repetir nodos consecutivos). */
  path: string[]
  failure?: FailureInfo
  caches: CacheSnapshot
  protocols: string[]
}

export interface RuntimeState {
  /** Clave: `${nodeId}:${interfaceId}:${subinterfaceId ?? '-'}` → ip → mac */
  arp: Record<string, Record<string, string>>
  /** Clave: switchId → `${vlan}|${mac}` → portId */
  macTables: Record<string, Record<string, string>>
  /** Tabla NAT: `${routerId}|${ipRemota}` → `${ipInterna}|${ipExterna}` */
  nat: Record<string, string>
}

export interface NetworkState {
  nodes: MissionNode[]
  links: MissionLink[]
  runtime: RuntimeState
}
