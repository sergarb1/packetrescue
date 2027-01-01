import type { Mission, MissionLink, MissionNode, WinCondition } from '../../schemas/mission-types'
import { createPrng, normalizeSeed, randomInt } from '../core/prng'

export interface GeneratorTemplate {
  id: string
  missionId: string
  label: string
  description: string
}

/** Plantillas de práctica procedural. La misma semilla genera la misma variante. */
export const GENERATOR_TEMPLATES: GeneratorTemplate[] = [
  { id: 'gateway', missionId: '900', label: 'Puerta de enlace incorrecta', description: 'El PC apunta a una puerta de enlace que no existe en la red.' },
  { id: 'mask', missionId: '901', label: 'Máscara demasiado restrictiva', description: 'La máscara del PC deja la puerta de enlace fuera de su subred.' },
  { id: 'dns', missionId: '902', label: 'DNS mal configurado', description: 'El PC usa una IP de DNS que no existe.' },
  { id: 'duplicate-ip', missionId: '903', label: 'Dirección IP duplicada', description: 'Dos equipos comparten la misma dirección IP.' },
  { id: 'vlan', missionId: '904', label: 'VLAN equivocada en el switch', description: 'El puerto del servidor está en otra VLAN.' },
  { id: 'trunk', missionId: '905', label: 'Trunk sin una VLAN permitida', description: 'El trunk hacia el router solo deja pasar una de las dos VLAN.' },
  { id: 'route', missionId: '906', label: 'Ruta estática ausente', description: 'El router de la oficina no tiene ruta hacia la red del servidor.' },
  { id: 'dhcp', missionId: '907', label: 'El PC no recibe dirección DHCP', description: 'El servicio DHCP del servidor está detenido y el PC no obtiene IP.' },
  { id: 'vlsm', missionId: '908', label: 'Máscara incorrecta en el servidor', description: 'El servidor usa una máscara más restrictiva que el resto de la red.' },
]

export function getGeneratorTemplate(templateId: string): GeneratorTemplate | undefined {
  return GENERATOR_TEMPLATES.find((t) => t.id === templateId)
}

interface BuildOptions {
  nodes: MissionNode[]
  links: MissionLink[]
  win: WinCondition
  referenceSolution: Mission['referenceSolution']
  title?: string
  description: string
  context: string
  symptoms: string[]
  objectives: string[]
  hints: [string, string, string]
  debrief: Mission['debrief']
  topics: string[]
  difficulty?: number
  estimatedMinutes?: number
  xpBase?: number
  threeStarsMaxMoves?: number
  twoStarsMaxMoves?: number
}

function buildMission(template: GeneratorTemplate, seed: number, options: BuildOptions): Mission {
  return {
    schemaVersion: 1,
    id: template.missionId,
    version: 1,
    title: `${options.title ?? template.label} (variante ${seed})`,
    campaign: 'generator',
    sector: 'Práctica procedural',
    difficulty: options.difficulty ?? 2,
    estimatedMinutes: options.estimatedMinutes ?? 6,
    description: options.description,
    context: options.context,
    symptoms: options.symptoms,
    objectives: options.objectives,
    curriculum: { topics: options.topics, unitIds: [], learningOutcomes: [] },
    resources: { apuntesUrl: 'https://sergarb1.github.io/ApuntesRedes/' },
    hints: options.hints,
    nodes: options.nodes,
    links: options.links,
    winConditions: options.win,
    scoring: {
      threeStarsMaxMoves: options.threeStarsMaxMoves ?? 1,
      twoStarsMaxMoves: options.twoStarsMaxMoves ?? 3,
      hintPenalty: 1,
      xpBase: options.xpBase ?? 150,
    },
    referenceSolution: options.referenceSolution,
    debrief: options.debrief,
    seed,
  }
}

function defaultDebrief(template: GeneratorTemplate, extra?: { cause?: string; why?: string; commonMistakes?: string[] }): Mission['debrief'] {
  return {
    cause: extra?.cause ?? template.description,
    why: extra?.why ?? 'El fallo impide que el PC complete el recorrido hasta el servidor o resuelva su nombre.',
    concept:
      'La práctica procedural genera variantes del mismo tipo de incidencia con direcciones y nombres distintos; el método de diagnóstico es el mismo.',
    commonMistakes: extra?.commonMistakes ?? ['Cambiar valores que ya eran correctos.', 'No comprobar el resultado con diagnósticos tras cada cambio.'],
  }
}

interface NodeOverrides {
  pcIp?: string
  pcPrefix?: number
  pcGateway?: string
  pcDns?: string
  pcDhcp?: boolean
  pc2?: boolean
  serverIp?: string
  serverPrefix?: number
  dhcpEnabled?: boolean
}

function baseNodes(x: number, overrides?: NodeOverrides): MissionNode[] {
  const serverIp = overrides?.serverIp ?? `192.168.${x}.10`
  const serverPrefix = overrides?.serverPrefix ?? 24
  const pcIp = overrides?.pcIp ?? (overrides?.pcDhcp ? '0.0.0.0' : `192.168.${x}.20`)
  const pcPrefix = overrides?.pcPrefix ?? 24
  const pcGateway = overrides?.pcGateway ?? (overrides?.pcDhcp ? '0.0.0.0' : `192.168.${x}.1`)
  const pcDns = overrides?.pcDns ?? serverIp
  const nodes: MissionNode[] = [
    {
      kind: 'pc',
      id: 'pc1',
      name: 'PC-Oficina',
      x: 34,
      y: 130,
      interfaces: [
        {
          id: 'eth0',
          name: 'eth0',
          adminUp: true,
          ip: pcIp,
          prefix: pcPrefix,
          gateway: pcGateway,
          dns: pcDns,
          ...(overrides?.pcDhcp ? { dhcp: true } : {}),
        },
      ],
    },
  ]
  if (overrides?.pc2) {
    nodes.push({
      kind: 'pc',
      id: 'pc2',
      name: 'PC-Almacén',
      x: 34,
      y: 220,
      interfaces: [{ id: 'eth0', name: 'eth0', adminUp: true, ip: pcIp, prefix: 24, gateway: pcGateway, dns: serverIp }],
    })
  }
  nodes.push(
    {
      kind: 'switch',
      id: 'sw1',
      name: 'SW-Oficina',
      x: 150,
      y: 130,
      vlans: [
        { id: 1, name: 'DEFAULT' },
        { id: 10, name: 'INVITADOS' },
      ],
      ports: [
        { id: 'Fa0/1', name: 'Fa0/1', adminUp: true, mode: 'access', accessVlan: 1, allowedVlans: [] },
        { id: 'Fa0/2', name: 'Fa0/2', adminUp: true, mode: 'access', accessVlan: 1, allowedVlans: [] },
        { id: 'Fa0/3', name: 'Fa0/3', adminUp: true, mode: 'access', accessVlan: 1, allowedVlans: [] },
        { id: 'Fa0/4', name: 'Fa0/4', adminUp: true, mode: 'access', accessVlan: 1, allowedVlans: [] },
      ],
    },
    {
      kind: 'server',
      id: 'server1',
      name: 'SRV-Intranet',
      x: 290,
      y: 60,
      interfaces: [
        {
          id: 'eth0',
          name: 'eth0',
          adminUp: true,
          ip: serverIp,
          prefix: serverPrefix,
          gateway: `192.168.${x}.1`,
          dns: serverIp,
        },
      ],
      services: {
        dns: { enabled: true, records: [{ name: 'portal.local', type: 'A', ip: serverIp }] },
        web: { enabled: true },
        ...(overrides?.dhcpEnabled !== undefined
          ? {
              dhcp: {
                enabled: overrides.dhcpEnabled,
                poolStart: `192.168.${x}.100`,
                poolEnd: `192.168.${x}.110`,
                prefix: 24,
                gateway: `192.168.${x}.1`,
                dns: serverIp,
              },
            }
          : {}),
      },
    },
    {
      kind: 'router',
      id: 'router1',
      name: 'R-EDGE',
      x: 290,
      y: 200,
      interfaces: [{ id: 'G0/0', name: 'G0/0', adminUp: true, ip: `192.168.${x}.1`, prefix: 24, subinterfaces: [] }],
      staticRoutes: [],
    },
  )
  return nodes
}

function baseLinks(): MissionLink[] {
  return [
    { id: 'l1', a: { nodeId: 'pc1', interfaceId: 'eth0' }, b: { nodeId: 'sw1', interfaceId: 'Fa0/1' } },
    { id: 'l2', a: { nodeId: 'sw1', interfaceId: 'Fa0/2' }, b: { nodeId: 'server1', interfaceId: 'eth0' } },
    { id: 'l3', a: { nodeId: 'sw1', interfaceId: 'Fa0/3' }, b: { nodeId: 'router1', interfaceId: 'G0/0' } },
  ]
}

function baseWin(pcId = 'pc1'): WinCondition {
  return {
    type: 'all',
    conditions: [
      { type: 'icmpReachable', source: pcId, target: 'server1' },
      { type: 'icmpReachable', source: 'server1', target: pcId },
      { type: 'dnsResolves', client: pcId, name: 'portal.local' },
      { type: 'webReachable', client: pcId, target: 'portal.local' },
    ],
  }
}

function lanMissionFields(template: GeneratorTemplate, x: number) {
  return {
    description: `${template.description} El servidor SRV-Intranet aloja el registro portal.local.`,
    context: `Empresa Gestoría Norte. PC-Oficina pertenece a la red 192.168.${x}.0/24. SRV-Intranet aloja el DNS con el registro portal.local, el portal web y la puerta de enlace de la red.`,
    symptoms: ['PC-Oficina no puede abrir portal.local.'],
    objectives: [
      `Diagnosticar y corregir el fallo en la red 192.168.${x}.0/24.`,
      'Conseguir que PC-Oficina llegue a SRV-Intranet y cargue portal.local.',
    ],
  }
}

/** Genera una misión reproducible a partir de una plantilla y una semilla. */
export function generateMission(templateId: string, seedInput: number | string): Mission {
  const template = getGeneratorTemplate(templateId)
  if (!template) throw new Error(`Plantilla desconocida: ${templateId}`)
  const seed = normalizeSeed(seedInput)
  const prng = createPrng(seed)
  const x = randomInt(prng, 20, 200)

  switch (template.id) {
    case 'gateway': {
      const nodes = baseNodes(x, { pcPrefix: 25, pcGateway: `192.168.${x}.126`, serverIp: `192.168.${x}.200`, pcDns: `192.168.${x}.200` })
      return buildMission(template, seed, {
        nodes,
        links: baseLinks(),
        win: baseWin(),
        referenceSolution: [{ type: 'setGateway', nodeId: 'pc1', interfaceId: 'eth0', gateway: `192.168.${x}.1` }],
        ...lanMissionFields(template, x),
        topics: ['Puerta de enlace', 'Direccionamiento IPv4', 'Práctica procedural'],
        hints: [
          'El servidor está fuera de la subred del PC, así que el PC envía el tráfico a su puerta de enlace. Revisa cuál tiene configurada.',
          'La puerta de enlace debe ser una IP válida de la misma subred que el PC y pertenecer a un router; .126 no existe.',
          `En PC-Oficina cambia la puerta de enlace a 192.168.${x}.1.`,
        ],
        debrief: defaultDebrief(template, { commonMistakes: ['Cambiar valores que ya eran correctos.', 'No comprobar el resultado con diagnósticos tras cada cambio.'] }),
      })
    }
    case 'mask': {
      const nodes = baseNodes(x, { pcIp: `192.168.${x}.130`, pcPrefix: 27, pcGateway: `192.168.${x}.1` })
      return buildMission(template, seed, {
        nodes,
        links: baseLinks(),
        win: {
          type: 'all',
          conditions: [
            { type: 'icmpReachable', source: 'pc1', target: 'server1' },
            { type: 'icmpReachable', source: 'server1', target: 'pc1' },
            { type: 'webReachable', client: 'pc1', target: 'portal.local' },
          ],
        },
        referenceSolution: [{ type: 'setPrefix', nodeId: 'pc1', interfaceId: 'eth0', prefix: 24 }],
        ...lanMissionFields(template, x),
        topics: ['Máscara de subred', 'Direccionamiento IPv4', 'Práctica procedural'],
        hints: [
          'El PC no puede usar su puerta de enlace porque la considera fuera de su subred. Revisa la máscara.',
          `Con máscara /27, la IP 192.168.${x}.130 está en la subred .128/27 y la puerta de enlace .1 queda fuera.`,
          'Cambia la máscara de PC-Oficina a 24 bits (/24).',
        ],
        debrief: defaultDebrief(template),
      })
    }
    case 'dns': {
      const nodes = baseNodes(x, { pcDns: `192.168.${x}.99` })
      return buildMission(template, seed, {
        nodes,
        links: baseLinks(),
        win: {
          type: 'all',
          conditions: [
            { type: 'icmpReachable', source: 'pc1', target: 'server1' },
            { type: 'dnsResolves', client: 'pc1', name: 'portal.local', expectedIp: `192.168.${x}.10` },
            { type: 'webReachable', client: 'pc1', target: 'portal.local' },
          ],
        },
        referenceSolution: [{ type: 'setDns', nodeId: 'pc1', interfaceId: 'eth0', dns: `192.168.${x}.10` }],
        ...lanMissionFields(template, x),
        topics: ['DNS', 'Servicios de red', 'Práctica procedural'],
        hints: [
          'El ping a la IP del servidor funciona, pero el nombre no se resuelve. Revisa el DNS del PC.',
          'El servidor DNS debe ser una IP que exista y que tenga servicio DNS activo. Aquí es la del servidor.',
          `Configura en PC-Oficina el DNS 192.168.${x}.10.`,
        ],
        debrief: defaultDebrief(template),
      })
    }
    case 'duplicate-ip': {
      const nodes = baseNodes(x, { pc2: true })
      return buildMission(template, seed, {
        nodes,
        links: baseLinks(),
        win: {
          type: 'all',
          conditions: [
            { type: 'noDuplicateAddresses' },
            { type: 'icmpReachable', source: 'pc1', target: 'server1' },
            { type: 'icmpReachable', source: 'server1', target: 'pc1' },
            { type: 'dnsResolves', client: 'pc1', name: 'portal.local' },
            { type: 'webReachable', client: 'pc1', target: 'portal.local' },
          ],
        },
        referenceSolution: [{ type: 'setIp', nodeId: 'pc2', interfaceId: 'eth0', ip: `192.168.${x}.30` }],
        ...lanMissionFields(template, x),
        topics: ['IP duplicada', 'Direccionamiento IPv4', 'Práctica procedural'],
        hints: [
          'PC-Oficina no consigue comunicarse aunque su configuración parece correcta. Comprueba si otra máquina usa su IP.',
          'Dos equipos de la red tienen la misma dirección IP: el diagnóstico de PC-Almacén lo delata.',
          `Cambia la IP de PC-Almacén a una libre de la red, por ejemplo 192.168.${x}.30.`,
        ],
        debrief: defaultDebrief(template, {
          commonMistakes: ['Cambiar la IP de PC-Oficina cuando el duplicado lo tiene el otro equipo.', 'No comprobar el resultado con diagnósticos tras cada cambio.'],
        }),
      })
    }
    case 'vlan': {
      const nodes = baseNodes(x)
      const sw = nodes.find((n) => n.kind === 'switch')
      if (sw && sw.kind === 'switch') {
        const port = sw.ports.find((p) => p.id === 'Fa0/2')
        if (port) port.accessVlan = 10
      }
      return buildMission(template, seed, {
        nodes,
        links: baseLinks(),
        win: baseWin(),
        referenceSolution: [{ type: 'setAccessVlan', nodeId: 'sw1', interfaceId: 'Fa0/2', vlan: 1 }],
        ...lanMissionFields(template, x),
        topics: ['VLAN', 'Switching', 'Práctica procedural'],
        hints: [
          'El PC y el servidor tienen IP de la misma red, pero no se ven. Mira el puerto del switch que conecta el servidor.',
          'Para comunicarse, dos equipos deben estar en la misma VLAN. El puerto Fa0/2 está en la VLAN 10 y el PC en la VLAN 1.',
          'Cambia el puerto Fa0/2 de SW-Oficina a la VLAN 1.',
        ],
        debrief: defaultDebrief(template, {
          commonMistakes: ['Mover el PC a la VLAN 10 en lugar de devolver el servidor a la VLAN 1.', 'No comprobar el resultado con diagnósticos tras cada cambio.'],
        }),
      })
    }
    case 'trunk': {
      const v = randomInt(prng, 20, 60)
      const nodes: MissionNode[] = [
        {
          kind: 'pc',
          id: 'pc-admin',
          name: 'PC-Administración',
          x: 34,
          y: 90,
          interfaces: [{ id: 'eth0', name: 'eth0', adminUp: true, ip: '192.168.10.10', prefix: 24, gateway: '192.168.10.1' }],
        },
        {
          kind: 'pc',
          id: 'pc-ventas',
          name: 'PC-Ventas',
          x: 34,
          y: 190,
          interfaces: [{ id: 'eth0', name: 'eth0', adminUp: true, ip: `192.168.${v}.10`, prefix: 24, gateway: `192.168.${v}.1` }],
        },
        {
          kind: 'switch',
          id: 'sw1',
          name: 'SW-Oficina',
          x: 150,
          y: 140,
          vlans: [
            { id: 1, name: 'DEFAULT' },
            { id: 10, name: 'ADMIN' },
            { id: v, name: 'VENTAS' },
          ],
          ports: [
            { id: 'Fa0/1', name: 'Fa0/1', adminUp: true, mode: 'access', accessVlan: 10, allowedVlans: [] },
            { id: 'Fa0/2', name: 'Fa0/2', adminUp: true, mode: 'access', accessVlan: v, allowedVlans: [] },
            { id: 'Fa0/24', name: 'Fa0/24', adminUp: true, mode: 'trunk', accessVlan: null, allowedVlans: [10], nativeVlan: 1 },
          ],
        },
        {
          kind: 'router',
          id: 'router1',
          name: 'R-STICK',
          x: 270,
          y: 140,
          interfaces: [
            {
              id: 'G0/0',
              name: 'G0/0',
              adminUp: true,
              ip: null,
              prefix: null,
              subinterfaces: [
                { id: 'G0/0.10', name: 'G0/0.10', vlanId: 10, adminUp: true, ip: '192.168.10.1', prefix: 24 },
                { id: `G0/0.${v}`, name: `G0/0.${v}`, vlanId: v, adminUp: true, ip: `192.168.${v}.1`, prefix: 24 },
              ],
            },
          ],
          staticRoutes: [],
        },
      ]
      return buildMission(template, seed, {
        nodes,
        links: [
          { id: 'l1', a: { nodeId: 'pc-admin', interfaceId: 'eth0' }, b: { nodeId: 'sw1', interfaceId: 'Fa0/1' } },
          { id: 'l2', a: { nodeId: 'pc-ventas', interfaceId: 'eth0' }, b: { nodeId: 'sw1', interfaceId: 'Fa0/2' } },
          { id: 'l3', a: { nodeId: 'sw1', interfaceId: 'Fa0/24' }, b: { nodeId: 'router1', interfaceId: 'G0/0' } },
        ],
        win: {
          type: 'all',
          conditions: [
            { type: 'icmpReachable', source: 'pc-ventas', target: 'pc-admin' },
            { type: 'icmpReachable', source: 'pc-admin', target: 'pc-ventas' },
          ],
        },
        referenceSolution: [{ type: 'setTrunkAllowed', nodeId: 'sw1', interfaceId: 'Fa0/24', allowedVlans: [10, v] }],
        description: `${template.description} PC-Ventas está en la VLAN ${v} y no puede comunicarse con la VLAN 10.`,
        context: `Empresa Gestoría Norte. SW-Oficina tiene la VLAN 10 (Administración, 192.168.10.0/24) y la VLAN ${v} (Ventas, 192.168.${v}.0/24). El router R-STICK atiende las dos VLAN con subinterfaces sobre el trunk Fa0/24.`,
        symptoms: [
          `PC-Ventas no responde a ping, ni siquiera a su puerta de enlace 192.168.${v}.1.`,
          'PC-Administración funciona con normalidad dentro de su VLAN.',
          'Los cables y las IP de los equipos son correctos.',
        ],
        objectives: [
          `Recuperar la conectividad IP entre PC-Ventas y PC-Administración.`,
          'Recuperar la conectividad IP entre PC-Administración y PC-Ventas.',
          'Mantener el funcionamiento de la VLAN 10.',
        ],
        topics: ['Trunk', '802.1Q', 'VLAN', 'Router-on-a-stick', 'Práctica procedural'],
        hints: [
          'PC-Administración sí tiene red, así que el switch y el router funcionan para la VLAN 10. El problema solo afecta a la otra VLAN.',
          'Un trunk transporta varias VLAN etiquetadas (802.1Q), pero solo deja pasar las que tiene permitidas.',
          `Revisa el trunk Fa0/24 de SW-Oficina y añade la VLAN ${v} a sus VLAN permitidas, manteniendo también la 10.`,
        ],
        debrief: defaultDebrief(template, {
          cause: `El trunk Fa0/24 de SW-Oficina solo permitía la VLAN 10. El tráfico etiquetado de la VLAN ${v} se descartaba al cruzar el enlace hacia el router.`,
          why: `PC-Ventas enviaba su petición ARP por su puerto de acceso en VLAN ${v}. La trama llegaba al trunk etiquetada, pero el trunk no la permitía y el switch la descartaba antes de llegar al router.`,
          commonMistakes: ['Quitar la VLAN 10 de la lista de permitidas en lugar de añadir la otra.', 'Cambiar la VLAN de acceso de PC-Ventas en lugar de revisar el trunk.'],
        }),
        twoStarsMaxMoves: 5,
      })
    }
    case 'route': {
      const y = randomInt(prng, 20, 200)
      const remote = `10.${y}.1.0`
      const office = `192.168.${x}.0`
      const nodes: MissionNode[] = [
        {
          kind: 'pc',
          id: 'pc1',
          name: 'PC-Oficina',
          x: 30,
          y: 130,
          interfaces: [
            {
              id: 'eth0',
              name: 'eth0',
              adminUp: true,
              ip: `192.168.${x}.10`,
              prefix: 24,
              gateway: `192.168.${x}.1`,
              dns: `10.${y}.1.10`,
            },
          ],
        },
        {
          kind: 'switch',
          id: 'sw1',
          name: 'SW-Oficina',
          x: 120,
          y: 130,
          vlans: [{ id: 1, name: 'DEFAULT' }],
          ports: [
            { id: 'Fa0/1', name: 'Fa0/1', adminUp: true, mode: 'access', accessVlan: 1, allowedVlans: [] },
            { id: 'Fa0/2', name: 'Fa0/2', adminUp: true, mode: 'access', accessVlan: 1, allowedVlans: [] },
          ],
        },
        {
          kind: 'router',
          id: 'router1',
          name: 'R-OFICINA',
          x: 205,
          y: 130,
          interfaces: [
            { id: 'G0/0', name: 'G0/0', adminUp: true, ip: `192.168.${x}.1`, prefix: 24, subinterfaces: [] },
            { id: 'G0/1', name: 'G0/1', adminUp: true, ip: `172.16.${x}.1`, prefix: 30, subinterfaces: [] },
          ],
          staticRoutes: [],
        },
        {
          kind: 'router',
          id: 'router2',
          name: 'R-DATACENTER',
          x: 285,
          y: 130,
          interfaces: [
            { id: 'G0/0', name: 'G0/0', adminUp: true, ip: `172.16.${x}.2`, prefix: 30, subinterfaces: [] },
            { id: 'G0/1', name: 'G0/1', adminUp: true, ip: `10.${y}.1.1`, prefix: 24, subinterfaces: [] },
          ],
          staticRoutes: [{ id: 's1', network: office, prefix: 24, nextHop: `172.16.${x}.1` }],
        },
        {
          kind: 'server',
          id: 'server1',
          name: 'SRV-Datacenter',
          x: 285,
          y: 50,
          interfaces: [
            {
              id: 'eth0',
              name: 'eth0',
              adminUp: true,
              ip: `10.${y}.1.10`,
              prefix: 24,
              gateway: `10.${y}.1.1`,
              dns: `10.${y}.1.10`,
            },
          ],
          services: {
            dns: { enabled: true, records: [{ name: 'portal.local', type: 'A', ip: `10.${y}.1.10` }] },
            web: { enabled: true },
          },
        },
      ]
      return buildMission(template, seed, {
        nodes,
        links: [
          { id: 'l1', a: { nodeId: 'pc1', interfaceId: 'eth0' }, b: { nodeId: 'sw1', interfaceId: 'Fa0/1' } },
          { id: 'l2', a: { nodeId: 'sw1', interfaceId: 'Fa0/2' }, b: { nodeId: 'router1', interfaceId: 'G0/0' } },
          { id: 'l3', a: { nodeId: 'router1', interfaceId: 'G0/1' }, b: { nodeId: 'router2', interfaceId: 'G0/0' } },
          { id: 'l4', a: { nodeId: 'router2', interfaceId: 'G0/1' }, b: { nodeId: 'server1', interfaceId: 'eth0' } },
        ],
        win: {
          type: 'all',
          conditions: [
            { type: 'icmpReachable', source: 'pc1', target: 'server1' },
            { type: 'icmpReachable', source: 'server1', target: 'pc1' },
            { type: 'dnsResolves', client: 'pc1', name: 'portal.local', expectedIp: `10.${y}.1.10` },
            { type: 'webReachable', client: 'pc1', target: 'portal.local' },
          ],
        },
        referenceSolution: [{ type: 'addStaticRoute', nodeId: 'router1', network: remote, prefix: 24, nextHop: `172.16.${x}.2` }],
        description: `${template.description} El PC llega a su router, pero no al servidor del datacenter.`,
        context: `Empresa Gestoría Norte. La oficina es 192.168.${x}.0/24 y el datacenter es 10.${y}.1.0/24. Los dos routers están unidos por el enlace 172.16.${x}.0/30. R-DATACENTER ya tiene una ruta de vuelta hacia la oficina.`,
        symptoms: [
          `PC-Oficina llega a su puerta de enlace 192.168.${x}.1.`,
          `PC-Oficina no alcanza el servidor 10.${y}.1.10.`,
          'Los routers se ven entre sí por el enlace 172.16.' + x + '.0/30.',
        ],
        objectives: [
          'Recuperar la conectividad IP entre PC-Oficina y SRV-Datacenter.',
          'Recuperar la conectividad de vuelta entre el servidor y el PC.',
          'Recuperar la resolución del nombre portal.local desde el PC.',
        ],
        topics: ['Enrutamiento estático', 'Rutas', 'Siguiente salto', 'Tabla de rutas', 'Práctica procedural'],
        hints: [
          'El PC llega a su router, así que la red local está bien. Lanza un ping al servidor y fíjate en el salto donde se detiene el paquete.',
          'Un router solo reenvía a redes que aparecen en su tabla de rutas. Las redes conectadas se conocen solas, pero las remotas necesitan una ruta estática.',
          `En R-OFICINA falta una ruta hacia la red 10.${y}.1.0/24. Añádela con siguiente salto 172.16.${x}.2.`,
        ],
        debrief: defaultDebrief(template, {
          cause: `R-OFICINA no tenía ninguna ruta hacia la red remota 10.${y}.1.0/24, así que descartaba los paquetes destinados al datacenter.`,
          why: 'El PC enviaba el paquete a su puerta de enlace, pero al llegar a R-OFICINA el router consultaba su tabla de rutas y no encontraba ninguna entrada para el servidor. El paquete se descartaba.',
          commonMistakes: ['Poner como siguiente salto una IP de la red de destino en lugar de la del router vecino en un enlace común.', 'Olvidar la máscara correcta de la red remota.'],
        }),
        difficulty: 3,
        estimatedMinutes: 8,
        xpBase: 170,
      })
    }
    case 'dhcp': {
      const nodes = baseNodes(x, { pcDhcp: true, dhcpEnabled: false })
      return buildMission(template, seed, {
        nodes,
        links: baseLinks(),
        win: baseWin(),
        referenceSolution: [{ type: 'setService', nodeId: 'server1', service: 'dhcp', enabled: true }],
        description: `${template.description} PC-Oficina está configurado como cliente DHCP.`,
        context: `Empresa Gestoría Norte. La red de la oficina es 192.168.${x}.0/24. SRV-Intranet aloja el DNS, el portal web y el servidor DHCP con el rango 192.168.${x}.100-192.168.${x}.110. PC-Oficina pide su dirección automáticamente.`,
        symptoms: [
          'PC-Oficina indica que no tiene dirección IP asignada.',
          'El ping desde PC-Oficina falla porque el equipo no tiene IP.',
          'El servidor y el router de la oficina funcionan con normalidad.',
        ],
        objectives: [
          'Conseguir que PC-Oficina obtenga una dirección IP válida por DHCP.',
          'Recuperar la conectividad entre PC-Oficina y SRV-Intranet.',
          'Recuperar la resolución de nombres desde PC-Oficina.',
        ],
        topics: ['DHCP', 'Concesión de direcciones', 'Servidor DHCP', 'Servicios de red', 'Práctica procedural'],
        hints: [
          'Un cliente DHCP no tiene IP propia: necesita que un servidor DHCP de su misma red local le conceda una. Mira primero el servidor.',
          'El servidor DHCP debe estar activo y su rango de direcciones libre. Un servicio detenido no responde a las peticiones del cliente.',
          'Selecciona SRV-Intranet, revisa sus servicios y activa el servicio DHCP.',
        ],
        debrief: defaultDebrief(template, {
          cause: 'El servicio DHCP de SRV-Intranet estaba detenido, así que PC-Oficina no recibía ninguna concesión.',
          why: 'PC-Oficina emite su petición DHCP en difusión, pero nadie en su red local le responde con una dirección IP, máscara, puerta de enlace y DNS.',
          commonMistakes: ['Intentar poner una IP fija a un equipo que debe seguir usando DHCP en lugar de reparar el servidor.', 'Buscar el servidor DHCP en otra red: las peticiones DHCP son de difusión y no cruzan routers.'],
        }),
        xpBase: 160,
      })
    }
    case 'vlsm': {
      const serverIp = `192.168.${x}.200`
      const nodes = baseNodes(x, { serverIp, serverPrefix: 27 })
      return buildMission(template, seed, {
        nodes,
        links: baseLinks(),
        win: baseWin(),
        referenceSolution: [{ type: 'setPrefix', nodeId: 'server1', interfaceId: 'eth0', prefix: 24 }],
        description: `${template.description} El servidor no responde al PC aunque los dos están en la misma LAN.`,
        context: `Empresa Gestoría Norte. La red de la oficina es 192.168.${x}.0/24. PC-Oficina tiene 192.168.${x}.20/24 y SRV-Intranet tiene 192.168.${x}.200 con una máscara más restrictiva. El router R-EDGE es la puerta de enlace 192.168.${x}.1.`,
        symptoms: [
          'PC-Oficina alcanza su puerta de enlace.',
          `PC-Oficina no recibe respuesta del servidor ${serverIp}.`,
          'El servidor usa una máscara /27 que no cubre al PC ni a la puerta de enlace.',
        ],
        objectives: [
          'Recuperar la conectividad IP entre PC-Oficina y SRV-Intranet.',
          'Recuperar la conectividad de vuelta entre el servidor y el PC.',
          'Recuperar la resolución del nombre portal.local desde el PC.',
        ],
        topics: ['Máscara de subred', 'VLSM', 'Direccionamiento IPv4', 'Práctica procedural'],
        hints: [
          'El PC envía el paquete al servidor, pero la respuesta no vuelve. Mira la máscara con la que el servidor interpreta su propia red.',
          `Con /27, la IP ${serverIp} está en la subred .192/27 y no incluye ni al PC (.20) ni a la puerta de enlace (.1).`,
          'Cambia la máscara de la interfaz eth0 de SRV-Intranet a 24 bits (/24).',
        ],
        debrief: defaultDebrief(template, {
          cause: 'La interfaz del servidor usaba una máscara /27 en una LAN /24, así que consideraba al PC y a la puerta de enlace fuera de su subred.',
          why: 'El servidor intentaba responder al PC enviando el paquete a su puerta de enlace, pero tampoco podía alcanzarla porque .1 quedaba fuera de su subred /27. La respuesta se perdía.',
          commonMistakes: ['Cambiar la IP del PC en lugar de corregir la máscara del servidor.', 'Pensar que el problema es el DNS cuando ni siquiera hay conectividad IP.'],
        }),
        difficulty: 3,
        estimatedMinutes: 8,
        xpBase: 170,
      })
    }
    default:
      throw new Error(`Plantilla sin generar: ${template.id}`)
  }
}
