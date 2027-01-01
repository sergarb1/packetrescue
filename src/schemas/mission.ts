import { z } from 'zod'
import { isValidIpv4 } from '../engine/addressing/ipv4'
import type { WinCondition } from './mission-types'

/** Validadores base reutilizables */

export const ipv4String = z.string().refine((v) => isValidIpv4(v), 'Dirección IPv4 no válida')
export const prefixNumber = z.number().int().min(0).max(32)
export const vlanIdNumber = z.number().int().min(1).max(4094)

/* -------------------------------------------------------------------------- */
/* Interfaces y dispositivos                                                   */
/* -------------------------------------------------------------------------- */

export const hostInterfaceSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  adminUp: z.boolean(),
  ip: ipv4String,
  prefix: prefixNumber,
  gateway: ipv4String,
  dns: ipv4String.optional(),
  ntp: ipv4String.optional(),
  dhcp: z.boolean().optional(),
  wifiSsid: z.string().optional(),
  wifiSecurity: z.enum(['abierta', 'WPA2', 'WPA3']).optional(),
  wifiChannel: z.number().int().min(1).max(14).optional(),
  wifiPower: z.enum(['baja', 'media', 'alta']).optional(),
})

export const dnsServiceSchema = z.object({
  enabled: z.boolean(),
  records: z.array(
    z.object({
      name: z.string().min(1),
      type: z.literal('A').default('A'),
      ip: ipv4String,
    }),
  ),
})

export const webServiceSchema = z.object({
  enabled: z.boolean(),
})

export const dhcpServiceSchema = z.object({
  enabled: z.boolean(),
  poolStart: ipv4String,
  poolEnd: ipv4String,
  prefix: prefixNumber,
  gateway: ipv4String,
  dns: ipv4String,
})

export const ntpServiceSchema = z.object({
  enabled: z.boolean(),
})

export const pcSchema = z.object({
  kind: z.literal('pc'),
  id: z.string().min(1),
  name: z.string().min(1),
  x: z.number(),
  y: z.number(),
  interfaces: z.array(hostInterfaceSchema).min(1),
})

export const serverSchema = z.object({
  kind: z.literal('server'),
  id: z.string().min(1),
  name: z.string().min(1),
  x: z.number(),
  y: z.number(),
  interfaces: z.array(hostInterfaceSchema).min(1),
  services: z
    .object({
      dns: dnsServiceSchema.optional(),
      web: webServiceSchema.optional(),
      dhcp: dhcpServiceSchema.optional(),
      ntp: ntpServiceSchema.optional(),
    })
    .optional(),
})

export const switchPortSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  adminUp: z.boolean(),
  mode: z.enum(['access', 'trunk']),
  accessVlan: vlanIdNumber.nullable(),
  allowedVlans: z.array(vlanIdNumber),
  nativeVlan: vlanIdNumber.optional(),
  stpBlocked: z.boolean().optional(),
  channelGroup: z.number().int().min(1).optional(),
})

export const switchSchema = z.object({
  kind: z.literal('switch'),
  id: z.string().min(1),
  name: z.string().min(1),
  x: z.number(),
  y: z.number(),
  vlans: z.array(z.object({ id: vlanIdNumber, name: z.string().min(1) })).min(1),
  ports: z.array(switchPortSchema).min(1),
  stack: z
    .object({
      enabled: z.boolean(),
      member: z.number().int().min(1).max(9),
    })
    .optional(),
})

export const subinterfaceSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  vlanId: vlanIdNumber,
  adminUp: z.boolean(),
  ip: ipv4String,
  prefix: prefixNumber,
})

export const aclRuleSchema = z.object({
  action: z.enum(['permit', 'deny']),
  protocol: z.enum(['ip', 'icmp']),
  source: z.string().min(1),
  destination: z.string().min(1),
})

export const routerInterfaceSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  adminUp: z.boolean(),
  ip: ipv4String.nullable(),
  prefix: prefixNumber.nullable(),
  subinterfaces: z.array(subinterfaceSchema),
  aclIn: z.array(aclRuleSchema).optional(),
  hsrp: z
    .object({
      enabled: z.boolean(),
      virtualIp: ipv4String,
      priority: z.number().int().min(0).max(255),
    })
    .optional(),
})

export const staticRouteSchema = z.object({
  id: z.string().min(1),
  network: ipv4String,
  prefix: prefixNumber,
  nextHop: ipv4String,
})

export const routerSchema = z.object({
  kind: z.literal('router'),
  id: z.string().min(1),
  name: z.string().min(1),
  x: z.number(),
  y: z.number(),
  interfaces: z.array(routerInterfaceSchema).min(1),
  staticRoutes: z.array(staticRouteSchema),
  ospf: z
    .object({
      enabled: z.boolean(),
      area: z.number().int().min(0).max(4294967295),
    })
    .optional(),
  nat: z
    .object({
      enabled: z.boolean(),
      insideInterface: z.string().min(1),
      outsideInterface: z.string().min(1),
    })
    .optional(),
})

export const nodeSchema = z.discriminatedUnion('kind', [pcSchema, serverSchema, switchSchema, routerSchema])

export const linkEndSchema = z.object({
  nodeId: z.string().min(1),
  interfaceId: z.string().min(1),
})

export const linkSchema = z.object({
  id: z.string().min(1),
  a: linkEndSchema,
  b: linkEndSchema,
  down: z.boolean().optional(),
  wireless: z
    .object({
      ssid: z.string().min(1),
      security: z.enum(['abierta', 'WPA2', 'WPA3']).optional(),
      channel: z.number().int().min(1).max(14).optional(),
      distanceM: z.number().int().min(1).max(500).optional(),
      noiseChannels: z.array(z.number().int().min(1).max(14)).optional(),
    })
    .optional(),
  stack: z.boolean().optional(),
})

/* -------------------------------------------------------------------------- */
/* Reparaciones                                                        */
/* -------------------------------------------------------------------------- */

export const repairSchema = z.discriminatedUnion('type', [
  z.object({ type: z.literal('setIp'), nodeId: z.string(), interfaceId: z.string(), ip: ipv4String }),
  z.object({ type: z.literal('setPrefix'), nodeId: z.string(), interfaceId: z.string(), prefix: prefixNumber }),
  z.object({ type: z.literal('setGateway'), nodeId: z.string(), interfaceId: z.string(), gateway: ipv4String }),
  z.object({ type: z.literal('setDns'), nodeId: z.string(), interfaceId: z.string(), dns: ipv4String }),
  z.object({ type: z.literal('setAdmin'), nodeId: z.string(), interfaceId: z.string(), up: z.boolean() }),
  z.object({ type: z.literal('setAccessVlan'), nodeId: z.string(), interfaceId: z.string(), vlan: vlanIdNumber }),
  z.object({ type: z.literal('setPortMode'), nodeId: z.string(), interfaceId: z.string(), mode: z.enum(['access', 'trunk']) }),
  z.object({
    type: z.literal('setTrunkAllowed'),
    nodeId: z.string(),
    interfaceId: z.string(),
    allowedVlans: z.array(vlanIdNumber),
  }),
  z.object({
    type: z.literal('setNativeVlan'),
    nodeId: z.string(),
    interfaceId: z.string(),
    nativeVlan: vlanIdNumber,
  }),
  z.object({
    type: z.literal('addStaticRoute'),
    nodeId: z.string(),
    network: ipv4String,
    prefix: prefixNumber,
    nextHop: ipv4String,
  }),
  z.object({ type: z.literal('removeStaticRoute'), nodeId: z.string(), routeId: z.string() }),
  z.object({
    type: z.literal('setOspf'),
    nodeId: z.string(),
    enabled: z.boolean(),
    area: z.number().int().min(0).max(4294967295),
  }),
  z.object({ type: z.literal('setNat'), nodeId: z.string(), enabled: z.boolean() }),
  z.object({
    type: z.literal('setAcl'),
    nodeId: z.string(),
    interfaceId: z.string(),
    rules: z.array(aclRuleSchema),
  }),
  z.object({
    type: z.literal('setHsrp'),
    nodeId: z.string(),
    interfaceId: z.string(),
    virtualIp: ipv4String,
  }),
  z.object({ type: z.literal('setLink'), linkId: z.string(), up: z.boolean() }),
  z.object({ type: z.literal('setWifi'), nodeId: z.string(), interfaceId: z.string(), ssid: z.string().min(1) }),
  z.object({ type: z.literal('setStp'), nodeId: z.string(), interfaceId: z.string(), blocked: z.boolean() }),
  z.object({
    type: z.literal('setService'),
    nodeId: z.string(),
    service: z.enum(['dhcp', 'ntp', 'web']),
    enabled: z.boolean(),
  }),
  z.object({ type: z.literal('setNtp'), nodeId: z.string(), interfaceId: z.string(), ntp: ipv4String }),
  z.object({
    type: z.literal('setWifiSecurity'),
    nodeId: z.string(),
    interfaceId: z.string(),
    security: z.enum(['abierta', 'WPA2', 'WPA3']),
  }),
  z.object({
    type: z.literal('setWifiChannel'),
    nodeId: z.string(),
    interfaceId: z.string(),
    channel: z.number().int().min(1).max(14),
  }),
  z.object({
    type: z.literal('setEtherChannel'),
    nodeId: z.string(),
    interfaceId: z.string(),
    group: z.number().int().min(1).nullable(),
  }),
  z.object({ type: z.literal('setStack'), nodeId: z.string(), enabled: z.boolean() }),
  z.object({
    type: z.literal('setWifiPower'),
    nodeId: z.string(),
    interfaceId: z.string(),
    power: z.enum(['baja', 'media', 'alta']),
  }),
  z.object({
    type: z.literal('setApChannel'),
    nodeId: z.string(),
    interfaceId: z.string(),
    channel: z.number().int().min(1).max(14),
  }),
])

/* -------------------------------------------------------------------------- */
/* Condiciones de victoria declarativas                                        */
/* -------------------------------------------------------------------------- */

export const winConditionSchema: z.ZodType<WinCondition> = z.lazy(() =>
  z.union([
    z.object({ type: z.literal('all'), conditions: z.array(winConditionSchema) }),
    z.object({ type: z.literal('any'), conditions: z.array(winConditionSchema) }),
    z.object({ type: z.literal('not'), condition: winConditionSchema }),
    z.object({ type: z.literal('icmpReachable'), source: z.string(), target: z.string() }),
    z.object({ type: z.literal('dnsResolves'), client: z.string(), name: z.string(), expectedIp: ipv4String.optional() }),
    z.object({ type: z.literal('ntpSynced'), client: z.string() }),
    z.object({ type: z.literal('webReachable'), client: z.string(), target: z.string() }),
    z.object({ type: z.literal('interfaceUp'), nodeId: z.string(), interfaceId: z.string() }),
    z.object({ type: z.literal('addressWithinSubnet'), nodeId: z.string(), interfaceId: z.string() }),
    z.object({ type: z.literal('noDuplicateAddresses') }),
  ]),
)

/* -------------------------------------------------------------------------- */
/* Misión                                                                      */
/* -------------------------------------------------------------------------- */

export const missionSchema = z.object({
  schemaVersion: z.literal(1),
  id: z.string().regex(/^\d{3}$/, 'El ID debe tener 3 dígitos'),
  version: z.number().int().min(1),
  title: z.string().min(1),
  campaign: z.string().min(1),
  sector: z.string().min(1),
  difficulty: z.number().int().min(1).max(5),
  estimatedMinutes: z.number().int().min(1),
  description: z.string().min(1),
  context: z.string(),
  symptoms: z.array(z.string().min(1)).min(1),
  objectives: z.array(z.string().min(1)).min(1),
  curriculum: z.object({
    topics: z.array(z.string().min(1)).min(1),
    unitIds: z.array(z.string()),
    learningOutcomes: z.array(z.string()),
  }),
  resources: z.object({
    apuntesUrl: z.string(),
  }),
  hints: z.tuple([z.string().min(1), z.string().min(1), z.string().min(1)]),
  nodes: z.array(nodeSchema).min(2),
  links: z.array(linkSchema),
  winConditions: winConditionSchema,
  scoring: z.object({
    threeStarsMaxMoves: z.number().int().min(0),
    twoStarsMaxMoves: z.number().int().min(0),
    hintPenalty: z.number().int().min(0),
    xpBase: z.number().int().min(0),
  }),
  referenceSolution: z.array(repairSchema).min(1),
  debrief: z.object({
    cause: z.string().min(1),
    why: z.string().min(1),
    concept: z.string().min(1),
    commonMistakes: z.array(z.string()),
  }),
  seed: z.number().int().optional(),
})

export type {
  Mission,
  MissionNode,
  PcNode,
  ServerNode,
  SwitchNode,
  RouterNode,
  HostNode,
  SwitchPort,
  RouterInterface,
  Subinterface,
  StaticRoute,
  HostInterface,
  MissionLink,
  Repair,
  WinCondition,
} from './mission-types'
export { isHostNode, isRouterNode, isSwitchNode } from './mission-types'
