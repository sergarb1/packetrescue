import type { Mission, MissionNode, WinCondition } from '../../schemas/mission-types'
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
]

export function getGeneratorTemplate(templateId: string): GeneratorTemplate | undefined {
  return GENERATOR_TEMPLATES.find((t) => t.id === templateId)
}

function buildMission(
  template: GeneratorTemplate,
  x: number,
  seed: number,
  nodes: MissionNode[],
  win: WinCondition,
  referenceSolution: Mission['referenceSolution'],
  extra: { title?: string; hints?: [string, string, string]; debrief?: Mission['debrief']; topics?: string[]; wrongTrap?: string },
): Mission {
  const titleUpdate = extra.title ?? template.label
  const recordName = 'portal.local'
  return {
    schemaVersion: 1,
    id: template.missionId,
    version: 1,
    title: `${titleUpdate} (variante ${seed})`,
    campaign: 'generator',
    sector: 'Práctica procedural',
    difficulty: 2,
    estimatedMinutes: 6,
    description: `${template.description} El servidor SRV-Intranet aloja el registro ${recordName}.`,
    context: `Empresa Gestoría Norte. PC-Oficina pertenece a la red 192.168.${x}.0/24. SRV-Intranet aloja el DNS con el registro ${recordName}, el portal web y la puerta de enlace de la red.`,
    symptoms: [`PC-Oficina no puede abrir ${recordName}.`],
    objectives: [`Diagnosticar y corregir el fallo en la red 192.168.${x}.0/24.`, `Conseguir que PC-Oficina llegue a SRV-Intranet y cargue ${recordName}.`],
    curriculum: { topics: extra.topics ?? ['Práctica procedural', 'Diagnóstico de red'], unitIds: [], learningOutcomes: [] },
    resources: { apuntesUrl: 'https://sergarb1.github.io/ApuntesRedes/' },
    hints: extra.hints ?? [
      'Empieza comprobando la configuración IP del PC y su puerta de enlace.',
      'Diagnostica por capas: interfaz, IP y máscara, puerta de enlace y DNS.',
      'Revisa la configuración del PC en relación con la red y el servidor.',
    ],
    nodes,
    links: [
      { id: 'l1', a: { nodeId: nodes[0].id, interfaceId: 'eth0' }, b: { nodeId: 'sw1', interfaceId: 'Fa0/1' } },
      { id: 'l2', a: { nodeId: 'sw1', interfaceId: 'Fa0/2' }, b: { nodeId: 'server1', interfaceId: 'eth0' } },
      { id: 'l3', a: { nodeId: 'sw1', interfaceId: 'Fa0/3' }, b: { nodeId: 'router1', interfaceId: 'G0/0' } },
    ],
    winConditions: win,
    scoring: { threeStarsMaxMoves: 1, twoStarsMaxMoves: 3, hintPenalty: 1, xpBase: 150 },
    referenceSolution,
    debrief: extra.debrief ?? {
      cause: template.description,
      why: 'El fallo impide que el PC complete el recorrido hasta el servidor o resuelva su nombre.',
      concept: 'La práctica procedural genera variantes del mismo tipo de incidencia con direcciones y nombres distintos; el método de diagnóstico es el mismo.',
      commonMistakes: [extra.wrongTrap ?? 'Cambiar valores que ya eran correctos.', 'No comprobar el resultado con diagnósticos tras cada cambio.'],
    },
    seed,
  }
}

function baseNodes(x: number, overrides?: { pcIp?: string; pcPrefix?: number; pcGateway?: string; pcDns?: string; pc2?: boolean; serverIp?: string }): MissionNode[] {
  const serverIp = overrides?.serverIp ?? `192.168.${x}.10`
  const pcIp = overrides?.pcIp ?? `192.168.${x}.20`
  const pcPrefix = overrides?.pcPrefix ?? 24
  const pcGateway = overrides?.pcGateway ?? `192.168.${x}.1`
  const pcDns = overrides?.pcDns ?? serverIp
  const nodes: MissionNode[] = [
    {
      kind: 'pc',
      id: 'pc1',
      name: 'PC-Oficina',
      x: 34,
      y: 130,
      interfaces: [{ id: 'eth0', name: 'eth0', adminUp: true, ip: pcIp, prefix: pcPrefix, gateway: pcGateway, dns: pcDns }],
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
      interfaces: [{ id: 'eth0', name: 'eth0', adminUp: true, ip: serverIp, prefix: 24, gateway: `192.168.${x}.1`, dns: serverIp }],
      services: {
        dns: { enabled: true, records: [{ name: 'portal.local', type: 'A', ip: serverIp }] },
        web: { enabled: true },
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
      return buildMission(
        template,
        x,
        seed,
        nodes,
        baseWin(),
        [{ type: 'setGateway', nodeId: 'pc1', interfaceId: 'eth0', gateway: `192.168.${x}.1` }],
        {
          topics: ['Puerta de enlace', 'Direccionamiento IPv4', 'Práctica procedural'],
          hints: [
            'El servidor está fuera de la subred del PC, así que el PC envía el tráfico a su puerta de enlace. Revisa cuál tiene configurada.',
            'La puerta de enlace debe ser una IP válida de la misma subred que el PC y pertenecer a un router; .126 no existe.',
            `En PC-Oficina cambia la puerta de enlace a 192.168.${x}.1.`,
          ],
        },
      )
    }
    case 'mask': {
      const nodes = baseNodes(x, { pcIp: `192.168.${x}.130`, pcPrefix: 27, pcGateway: `192.168.${x}.1` })
      return buildMission(
        template,
        x,
        seed,
        nodes,
        {
          type: 'all',
          conditions: [
            { type: 'icmpReachable', source: 'pc1', target: 'server1' },
            { type: 'icmpReachable', source: 'server1', target: 'pc1' },
            { type: 'webReachable', client: 'pc1', target: 'portal.local' },
          ],
        },
        [{ type: 'setPrefix', nodeId: 'pc1', interfaceId: 'eth0', prefix: 24 }],
        {
          topics: ['Máscara de subred', 'Direccionamiento IPv4', 'Práctica procedural'],
          hints: [
            'El PC no puede usar su puerta de enlace porque la considera fuera de su subred. Revisa la máscara.',
            'Con máscara /27, la IP 192.168.' + x + '.130 está en la subred .128/27 y la puerta de enlace .1 queda fuera.',
            'Cambia la máscara de PC-Oficina a 24 bits (/24).',
          ],
        },
      )
    }
    case 'dns': {
      const nodes = baseNodes(x, { pcDns: `192.168.${x}.99` })
      return buildMission(
        template,
        x,
        seed,
        nodes,
        {
          type: 'all',
          conditions: [
            { type: 'icmpReachable', source: 'pc1', target: 'server1' },
            { type: 'dnsResolves', client: 'pc1', name: 'portal.local', expectedIp: `192.168.${x}.10` },
            { type: 'webReachable', client: 'pc1', target: 'portal.local' },
          ],
        },
        [{ type: 'setDns', nodeId: 'pc1', interfaceId: 'eth0', dns: `192.168.${x}.10` }],
        {
          topics: ['DNS', 'Servicios de red', 'Práctica procedural'],
          hints: [
            'El ping a la IP del servidor funciona, pero el nombre no se resuelve. Revisa el DNS del PC.',
            'El servidor DNS debe ser una IP que exista y que tenga servicio DNS activo. Aquí es la del servidor.',
            `Configura en PC-Oficina el DNS 192.168.${x}.10.`,
          ],
        },
      )
    }
    case 'duplicate-ip': {
      const nodes = baseNodes(x, { pc2: true })
      return buildMission(
        template,
        x,
        seed,
        nodes,
        {
          type: 'all',
          conditions: [
            { type: 'noDuplicateAddresses' },
            { type: 'icmpReachable', source: 'pc1', target: 'server1' },
            { type: 'icmpReachable', source: 'server1', target: 'pc1' },
            { type: 'dnsResolves', client: 'pc1', name: 'portal.local' },
            { type: 'webReachable', client: 'pc1', target: 'portal.local' },
          ],
        },
        [{ type: 'setIp', nodeId: 'pc2', interfaceId: 'eth0', ip: `192.168.${x}.30` }],
        {
          topics: ['IP duplicada', 'Direccionamiento IPv4', 'Práctica procedural'],
          hints: [
            'PC-Oficina no consigue comunicarse aunque su configuración parece correcta. Comprueba si otra máquina usa su IP.',
            'Dos equipos de la red tienen la misma dirección IP: el diagnóstico de PC-Almacén lo delata.',
            `Cambia la IP de PC-Almacén a una libre de la red, por ejemplo 192.168.${x}.30.`,
          ],
          wrongTrap: 'Cambiar la IP de PC-Oficina cuando el duplicado lo tiene el otro equipo.',
        },
      )
    }
    case 'vlan': {
      const nodes = baseNodes(x)
      const sw = nodes.find((n) => n.kind === 'switch')
      if (sw && sw.kind === 'switch') {
        const port = sw.ports.find((p) => p.id === 'Fa0/2')
        if (port) port.accessVlan = 10
      }
      return buildMission(
        template,
        x,
        seed,
        nodes,
        baseWin(),
        [{ type: 'setAccessVlan', nodeId: 'sw1', interfaceId: 'Fa0/2', vlan: 1 }],
        {
          topics: ['VLAN', 'Switching', 'Práctica procedural'],
          hints: [
            'El PC y el servidor tienen IP de la misma red, pero no se ven. Mira el puerto del switch que conecta el servidor.',
            'Para comunicarse, dos equipos deben estar en la misma VLAN. El puerto Fa0/2 está en la VLAN 10 y el PC en la VLAN 1.',
            'Cambia el puerto Fa0/2 de SW-Oficina a la VLAN 1.',
          ],
          wrongTrap: 'Mover el PC a la VLAN 10 en lugar de devolver el servidor a la VLAN 1.',
        },
      )
    }
    default:
      throw new Error(`Plantilla sin generar: ${template.id}`)
  }
}
