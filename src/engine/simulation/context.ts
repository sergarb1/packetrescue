import type { CacheSnapshot, HopKind, NetworkState, SimulationEvent, SimulationHop } from '../core/types'

export interface TraceContext {
  state: NetworkState
  events: SimulationEvent[]
  hops: SimulationHop[]
  protocols: Set<string>
}

export function createContext(state: NetworkState): TraceContext {
  return { state, events: [], hops: [], protocols: new Set<string>() }
}

/** Añade un evento con identificador y marca temporal lógica deterministas. Devuelve su índice. */
export function pushEvent(
  ctx: TraceContext,
  event: Omit<SimulationEvent, 'id' | 'timestamp'>,
): number {
  const index = ctx.events.length
  ctx.events.push({
    ...event,
    id: `ev-${index + 1}`,
    timestamp: index,
  })
  return index
}

export function pushSteps(
  ctx: TraceContext,
  steps: { linkId: string; from: string; to: string }[],
  kind: HopKind,
  eventIndex: number,
  ok = true,
): void {
  for (const step of steps) {
    ctx.hops.push({ from: step.from, to: step.to, linkId: step.linkId, kind, ok, eventIndex })
  }
}

export function snapshotCaches(state: NetworkState): CacheSnapshot {
  const arp: CacheSnapshot['arp'] = {}
  for (const [key, table] of Object.entries(state.runtime.arp)) {
    arp[key] = Object.entries(table)
      .map(([ip, mac]) => ({ ip, mac }))
      .sort((a, b) => a.ip.localeCompare(b.ip))
  }
  const macTables: CacheSnapshot['macTables'] = {}
  for (const [switchId, table] of Object.entries(state.runtime.macTables)) {
    macTables[switchId] = Object.entries(table)
      .map(([key, port]) => {
        const [vlanStr, mac] = key.split('|')
        return { vlan: Number(vlanStr), mac, port }
      })
      .sort((a, b) => a.vlan - b.vlan || a.mac.localeCompare(b.mac))
  }
  return { arp, macTables }
}
