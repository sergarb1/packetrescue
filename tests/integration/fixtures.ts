import type { MissionLink, MissionNode, PcNode, RouterNode, ServerNode, SwitchNode } from '../../src/schemas/mission'
import { createState } from '../../src/engine/core/state'
import type { NetworkState } from '../../src/engine/core/types'
import { applyRepair } from '../../src/engine/core/repairs'
import { ping } from '../../src/engine/simulation/ping'
import { evaluateWinConditions } from '../../src/engine/validation/winConditions'

export function pcNode(
  id: string,
  ip: string,
  prefix: number,
  gateway: string,
  extra: {
    dns?: string
    adminUp?: boolean
    dhcp?: boolean
    wifiSsid?: string
    wifiSecurity?: 'abierta' | 'WPA2' | 'WPA3'
    wifiChannel?: number
    wifiPower?: 'baja' | 'media' | 'alta'
  } = {},
): PcNode {
  return {
    kind: 'pc',
    id,
    name: id,
    x: 0,
    y: 0,
    interfaces: [
      {
        id: 'eth0',
        name: 'eth0',
        adminUp: extra.adminUp ?? true,
        ip,
        prefix,
        gateway,
        ...(extra.dns ? { dns: extra.dns } : {}),
        ...(extra.dhcp ? { dhcp: true } : {}),
        ...(extra.wifiSsid !== undefined ? { wifiSsid: extra.wifiSsid } : {}),
        ...(extra.wifiSecurity !== undefined ? { wifiSecurity: extra.wifiSecurity } : {}),
        ...(extra.wifiChannel !== undefined ? { wifiChannel: extra.wifiChannel } : {}),
        ...(extra.wifiPower !== undefined ? { wifiPower: extra.wifiPower } : {}),
      },
    ],
  }
}

export function serverNode(
  id: string,
  ip: string,
  prefix: number,
  gateway: string,
  extra: { dns?: string; records?: { name: string; ip: string }[]; dnsEnabled?: boolean } = {},
): ServerNode {
  const records = extra.records ?? []
  return {
    kind: 'server',
    id,
    name: id,
    x: 0,
    y: 0,
    interfaces: [
      {
        id: 'eth0',
        name: 'eth0',
        adminUp: true,
        ip,
        prefix,
        gateway,
        ...(extra.dns ? { dns: extra.dns } : {}),
      },
    ],
    services: {
      dns: { enabled: extra.dnsEnabled ?? true, records: records.map((r) => ({ name: r.name, type: 'A' as const, ip: r.ip })) },
      web: { enabled: true },
    },
  }
}

export interface RouterIfaceSpec {
  id: string
  ip: string | null
  prefix: number | null
  adminUp?: boolean
  subinterfaces?: { id: string; vlanId: number; ip: string; prefix: number; adminUp?: boolean }[]
}

export function routerNode(
  id: string,
  ifaces: RouterIfaceSpec[],
  staticRoutes: { id: string; network: string; prefix: number; nextHop: string }[] = [],
): RouterNode {
  return {
    kind: 'router',
    id,
    name: id,
    x: 0,
    y: 0,
    interfaces: ifaces.map((i) => ({
      id: i.id,
      name: i.id,
      adminUp: i.adminUp ?? true,
      ip: i.ip,
      prefix: i.prefix,
      subinterfaces: (i.subinterfaces ?? []).map((s) => ({
        id: s.id,
        name: `${i.id}.${s.vlanId}`,
        vlanId: s.vlanId,
        adminUp: s.adminUp ?? true,
        ip: s.ip,
        prefix: s.prefix,
      })),
    })),
    staticRoutes,
  }
}

export interface PortSpec {
  id: string
  mode?: 'access' | 'trunk'
  vlan?: number
  allowed?: number[]
  adminUp?: boolean
  nativeVlan?: number
  channelGroup?: number
}

export function switchNode(
  id: string,
  ports: PortSpec[],
  vlans: { id: number; name: string }[] = [{ id: 1, name: 'DEFAULT' }],
  stack?: { enabled: boolean; member: number },
): SwitchNode {
  return {
    kind: 'switch',
    id,
    name: id,
    x: 0,
    y: 0,
    vlans,
    ports: ports.map((p) => {
      const mode = p.mode ?? 'access'
      return {
        id: p.id,
        name: p.id,
        adminUp: p.adminUp ?? true,
        mode,
        accessVlan: mode === 'access' ? (p.vlan ?? 1) : null,
        allowedVlans: mode === 'trunk' ? (p.allowed ?? vlans.map((v) => v.id)) : [],
        ...(p.nativeVlan !== undefined ? { nativeVlan: p.nativeVlan } : {}),
        ...(p.channelGroup !== undefined ? { channelGroup: p.channelGroup } : {}),
      }
    }),
    ...(stack ? { stack } : {}),
  }
}

export function ln(id: string, aNode: string, aIf: string, bNode: string, bIf: string): MissionLink {
  return { id, a: { nodeId: aNode, interfaceId: aIf }, b: { nodeId: bNode, interfaceId: bIf } }
}

export function stateOf(nodes: MissionNode[], links: MissionLink[]): NetworkState {
  return createState({ nodes, links })
}

/** Escenario base: PC1 — SW1 — R1 — SRV1 */
export function simpleRouterScenario(): NetworkState {
  return stateOf(
    [
      pcNode('pc1', '10.0.0.2', 24, '10.0.0.1'),
      switchNode('sw1', [{ id: 'Fa0/1' }, { id: 'Fa0/2' }]),
      routerNode('r1', [
        { id: 'G0/0', ip: '10.0.0.1', prefix: 24 },
        { id: 'G0/1', ip: '10.0.1.1', prefix: 24 },
        { id: 'G0/2', ip: '10.0.2.1', prefix: 24 },
      ]),
      serverNode('srv1', '10.0.1.10', 24, '10.0.1.1'),
      pcNode('pc2', '10.0.2.2', 24, '10.0.2.1'),
    ],
    [ln('l1', 'pc1', 'eth0', 'sw1', 'Fa0/1'), ln('l2', 'sw1', 'Fa0/2', 'r1', 'G0/0'), ln('l3', 'r1', 'G0/1', 'srv1', 'eth0'), ln('l4', 'r1', 'G0/2', 'pc2', 'eth0')],
  )
}

export { applyRepair, evaluateWinConditions, ping }
