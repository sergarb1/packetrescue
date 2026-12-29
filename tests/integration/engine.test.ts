import { describe, expect, it } from 'vitest'
import { freshState, hostUnit } from '../../src/engine/core/state'
import { createContext } from '../../src/engine/simulation/context'
import { syncTime } from '../../src/engine/services/ntp'
import {
  applyRepair,
  evaluateWinConditions,
  ln,
  pcNode,
  ping,
  routerNode,
  serverNode,
  simpleRouterScenario,
  stateOf,
  switchNode,
} from './fixtures'

describe('Integración: mismo dominio y gateway', () => {
  it('ping en la misma subred a través de un switch', () => {
    const state = stateOf(
      [pcNode('pc1', '192.168.1.10', 24, '192.168.1.1'), pcNode('pc2', '192.168.1.20', 24, '192.168.1.1'), switchNode('sw1', [{ id: 'Fa0/1' }, { id: 'Fa0/2' }])],
      [ln('l1', 'pc1', 'eth0', 'sw1', 'Fa0/1'), ln('l2', 'pc2', 'eth0', 'sw1', 'Fa0/2')],
    )
    const res = ping(state, 'pc1', '192.168.1.20')
    expect(res.success).toBe(true)
    expect(res.hops.some((h) => h.kind === 'arp-request')).toBe(true)
    expect(res.hops.some((h) => h.kind === 'icmp-request')).toBe(true)
    expect(res.hops.some((h) => h.kind === 'icmp-reply')).toBe(true)
    expect(res.path).toContain('pc1')
    expect(res.path).toContain('pc2')
    expect(state.runtime.macTables.sw1).toBeDefined()
    expect(Object.keys(state.runtime.macTables.sw1).length).toBeGreaterThan(0)
  })

  it('ping entre subredes a través de un router', () => {
    const state = simpleRouterScenario()
    const res = ping(state, 'pc1', '10.0.1.10')
    expect(res.success).toBe(true)
    expect(res.failure).toBeUndefined()
    expect(res.path[0]).toBe('pc1')
    expect(res.failure).toBeUndefined()
    // La ruta incluye el router y el servidor
    expect(res.path).toContain('r1')
    expect(res.path).toContain('srv1')
    // Cachés ARP rellenas tras la prueba
    expect(res.caches.arp['pc1:eth0:-']?.some((e) => e.ip === '10.0.0.1')).toBe(true)
  })

  it('gateway incorrecto: sin respuesta ARP para la puerta de enlace', () => {
    const state = simpleRouterScenario()
    applyRepair(state, { type: 'setGateway', nodeId: 'pc1', interfaceId: 'eth0', gateway: '10.0.0.254' })
    const res = ping(state, 'pc1', '10.0.1.10')
    expect(res.success).toBe(false)
    expect(res.failure?.reasonCode).toBe('arpNoReply')
    expect(res.failure?.reasonMessage).toContain('ARP')
    expect(res.events.some((e) => e.type === 'arp-no-reply' && e.severity === 'error')).toBe(true)
    // El paquete nunca llega al router
    expect(res.hops.some((h) => h.kind === 'icmp-request')).toBe(false)
  })

  it('máscara incorrecta: la puerta de enlace queda fuera de la subred', () => {
    const state = stateOf(
      [
        pcNode('pc1', '192.168.1.70', 26, '192.168.1.1'),
        pcNode('pc2', '192.168.1.20', 25, '192.168.1.1'),
        switchNode('sw1', [{ id: 'Fa0/1' }, { id: 'Fa0/2' }, { id: 'Fa0/3' }]),
        routerNode('r1', [
          { id: 'G0/0', ip: '192.168.1.1', prefix: 25 },
          { id: 'G0/1', ip: '192.168.2.1', prefix: 24 },
        ]),
        serverNode('srv1', '192.168.2.10', 24, '192.168.2.1'),
      ],
      [
        ln('l1', 'pc1', 'eth0', 'sw1', 'Fa0/1'),
        ln('l2', 'pc2', 'eth0', 'sw1', 'Fa0/2'),
        ln('l3', 'sw1', 'Fa0/3', 'r1', 'G0/0'),
        ln('l4', 'r1', 'G0/1', 'srv1', 'eth0'),
      ],
    )
    const before = ping(state, 'pc1', '192.168.2.10')
    expect(before.success).toBe(false)
    expect(before.failure?.reasonCode).toBe('gatewayOutsideSubnet')
    expect(before.failure?.reasonMessage).toContain('192.168.1.64/26')
    // PC-Recepción sí funciona
    expect(ping(state, 'pc2', '192.168.2.10').success).toBe(true)
    // Corregir la máscara
    applyRepair(state, { type: 'setPrefix', nodeId: 'pc1', interfaceId: 'eth0', prefix: 25 })
    expect(ping(state, 'pc1', '192.168.2.10').success).toBe(true)
    expect(ping(state, 'pc1', '192.168.1.20').success).toBe(true)
  })

  it('sin gateway configurado no se sale de la subred', () => {
    const st = stateOf(
      [pcNode('pc1', '10.0.0.2', 24, '10.0.0.1'), pcNode('pc2', '10.0.1.2', 24, '10.0.1.1')],
      [],
    )
    // El modelo exige gateway en el esquema; se simula ausencia vaciándolo en el estado de trabajo
    const source = st.nodes[0]
    if (source.kind === 'pc') source.interfaces[0].gateway = ''
    const res = ping(st, 'pc1', '10.0.1.2')
    expect(res.success).toBe(false)
    expect(res.failure?.reasonCode).toBe('noGateway')
  })

  it('interfaz desactivada en el host y en el router', () => {
    const state = simpleRouterScenario()
    if (state.nodes[0].kind === 'pc') state.nodes[0].interfaces[0].adminUp = false
    const res = ping(state, 'pc1', '10.0.1.10')
    expect(res.failure?.reasonCode).toBe('interfaceDown')

    const state2 = simpleRouterScenario()
    applyRepair(state2, { type: 'setAdmin', nodeId: 'r1', interfaceId: 'G0/0', up: false })
    const res2 = ping(state2, 'pc1', '10.0.1.10')
    expect(res2.success).toBe(false)
    expect(res2.failure?.reasonCode).toBe('arpNoReply')
    applyRepair(state2, { type: 'setAdmin', nodeId: 'r1', interfaceId: 'G0/0', up: true })
    expect(ping(state2, 'pc1', '10.0.1.10').success).toBe(true)
  })

  it('IP duplicada en el mismo dominio de difusión', () => {
    const state = stateOf(
      [pcNode('pc1', '192.168.1.10', 24, '192.168.1.1'), pcNode('pc2', '192.168.1.10', 24, '192.168.1.1'), switchNode('sw1', [{ id: 'Fa0/1' }, { id: 'Fa0/2' }])],
      [ln('l1', 'pc1', 'eth0', 'sw1', 'Fa0/1'), ln('l2', 'pc2', 'eth0', 'sw1', 'Fa0/2')],
    )
    const res = ping(state, 'pc1', '192.168.1.1')
    expect(res.success).toBe(false)
    expect(res.failure?.reasonCode).toBe('duplicateIp')
    // Cambiar la IP del duplicado resuelve el conflicto
    applyRepair(state, { type: 'setIp', nodeId: 'pc2', interfaceId: 'eth0', ip: '192.168.1.11' })
    expect(ping(state, 'pc1', '192.168.1.20').failure?.reasonCode).not.toBe('duplicateIp')
  })
})

describe('Integración: VLAN, trunks y router-on-a-stick', () => {
  it('VLAN equivocada: el PC no alcanza su gateway', () => {
    const state = stateOf(
      [
        pcNode('pc-admin', '192.168.10.10', 24, '192.168.10.1'),
        pcNode('pc-ventas', '192.168.20.20', 24, '192.168.20.1'),
        pcNode('pc-ventas2', '192.168.20.21', 24, '192.168.20.1'),
        switchNode(
          'sw1',
          [{ id: 'Fa0/1', vlan: 10 }, { id: 'Fa0/2', vlan: 10 }, { id: 'Fa0/3', vlan: 1 }, { id: 'Fa0/4', vlan: 20 }, { id: 'Fa0/5', vlan: 20 }],
          [{ id: 1, name: 'DEFAULT' }, { id: 10, name: 'ADMIN' }, { id: 20, name: 'VENTAS' }],
        ),
        routerNode('r1', [
          { id: 'G0/0', ip: '192.168.10.1', prefix: 24 },
          { id: 'G0/1', ip: '192.168.20.1', prefix: 24 },
        ]),
      ],
      [
        ln('l1', 'pc-admin', 'eth0', 'sw1', 'Fa0/1'),
        ln('l2', 'pc-ventas', 'eth0', 'sw1', 'Fa0/3'),
        ln('l3', 'pc-ventas2', 'eth0', 'sw1', 'Fa0/5'),
        ln('l4', 'sw1', 'Fa0/2', 'r1', 'G0/0'),
        ln('l5', 'sw1', 'Fa0/4', 'r1', 'G0/1'),
      ],
    )
    const before = ping(state, 'pc-ventas', '192.168.10.10')
    expect(before.success).toBe(false)
    expect(before.failure?.reasonCode).toBe('arpNoReply')
    expect(ping(state, 'pc-ventas2', '192.168.10.10').success).toBe(true)
    expect(ping(state, 'pc-admin', '192.168.20.21').success).toBe(true)

    applyRepair(state, { type: 'setAccessVlan', nodeId: 'sw1', interfaceId: 'Fa0/3', vlan: 20 })
    expect(ping(state, 'pc-ventas', '192.168.10.10').success).toBe(true)
    expect(ping(state, 'pc-ventas', '192.168.20.21').success).toBe(true)
  })

  it('trunk incompleto: una VLAN no permitida no cruza el enlace', () => {
    const state = stateOf(
      [
        pcNode('pc1', '10.20.0.10', 24, '10.20.0.1'),
        switchNode('sw1', [{ id: 'Fa0/1', vlan: 20 }, { id: 'Fa0/24', mode: 'trunk', allowed: [10, 20] }], [{ id: 1, name: 'D' }, { id: 10, name: 'A' }, { id: 20, name: 'V' }]),
        switchNode('sw2', [{ id: 'Fa0/1', vlan: 20 }, { id: 'Fa0/24', mode: 'trunk', allowed: [10] }], [{ id: 1, name: 'D' }, { id: 10, name: 'A' }, { id: 20, name: 'V' }]),
        serverNode('srv1', '10.20.0.100', 24, '10.20.0.1'),
      ],
      [ln('l1', 'pc1', 'eth0', 'sw1', 'Fa0/1'), ln('l2', 'sw1', 'Fa0/24', 'sw2', 'Fa0/24'), ln('l3', 'srv1', 'eth0', 'sw2', 'Fa0/1')],
    )
    const before = ping(state, 'pc1', '10.20.0.100')
    expect(before.success).toBe(false)
    expect(before.failure?.reasonCode).toBe('arpNoReply')

    applyRepair(state, { type: 'setTrunkAllowed', nodeId: 'sw2', interfaceId: 'Fa0/24', allowedVlans: [10, 20] })
    expect(ping(state, 'pc1', '10.20.0.100').success).toBe(true)
  })

  it('trunk configurado como acceso: mismo síntoma, otra causa', () => {
    const state = stateOf(
      [
        pcNode('pc1', '10.20.0.10', 24, '10.20.0.1'),
        switchNode('sw1', [{ id: 'Fa0/1', vlan: 20 }, { id: 'Fa0/24', mode: 'trunk', allowed: [20] }], [{ id: 1, name: 'D' }, { id: 20, name: 'V' }]),
        switchNode('sw2', [{ id: 'Fa0/1', vlan: 20 }, { id: 'Fa0/24', mode: 'access', vlan: 20 }], [{ id: 1, name: 'D' }, { id: 20, name: 'V' }]),
        serverNode('srv1', '10.20.0.100', 24, '10.20.0.1'),
      ],
      [ln('l1', 'pc1', 'eth0', 'sw1', 'Fa0/1'), ln('l2', 'sw1', 'Fa0/24', 'sw2', 'Fa0/24'), ln('l3', 'srv1', 'eth0', 'sw2', 'Fa0/1')],
    )
    // El tráfico sale etiquetado del trunk de sw1 y llega a un puerto de acceso de sw2 → se descarta
    expect(ping(state, 'pc1', '10.20.0.100').success).toBe(false)
    applyRepair(state, { type: 'setPortMode', nodeId: 'sw2', interfaceId: 'Fa0/24', mode: 'trunk' })
    applyRepair(state, { type: 'setTrunkAllowed', nodeId: 'sw2', interfaceId: 'Fa0/24', allowedVlans: [20] })
    expect(ping(state, 'pc1', '10.20.0.100').success).toBe(true)
  })

  it('router-on-a-stick enruta entre VLANs', () => {
    const build = () =>
      stateOf(
        [
          pcNode('pc10', '192.168.10.10', 24, '192.168.10.1'),
          pcNode('pc20', '192.168.20.10', 24, '192.168.20.1'),
          switchNode(
            'sw1',
            [{ id: 'Fa0/1', vlan: 10 }, { id: 'Fa0/2', vlan: 20 }, { id: 'Fa0/24', mode: 'trunk', allowed: [10, 20] }],
            [{ id: 1, name: 'D' }, { id: 10, name: 'A' }, { id: 20, name: 'V' }],
          ),
          routerNode('r1', [
            {
              id: 'G0/0',
              ip: null,
              prefix: null,
              subinterfaces: [
                { id: 'G0/0.10', vlanId: 10, ip: '192.168.10.1', prefix: 24 },
                { id: 'G0/0.20', vlanId: 20, ip: '192.168.20.1', prefix: 24 },
              ],
            },
          ]),
        ],
        [
          ln('l1', 'pc10', 'eth0', 'sw1', 'Fa0/1'),
          ln('l2', 'pc20', 'eth0', 'sw1', 'Fa0/2'),
          ln('l3', 'sw1', 'Fa0/24', 'r1', 'G0/0'),
        ],
      )
    const ok = build()
    expect(ping(ok, 'pc10', '192.168.20.10').success).toBe(true)

    // Subinterfaz con VLAN incorrecta → sin conectividad
    const bad = build()
    const router = bad.nodes[3]
    if (router.kind === 'router' && router.interfaces[0].subinterfaces[0]) {
      router.interfaces[0].subinterfaces[0].vlanId = 99
    }
    const res = ping(bad, 'pc10', '192.168.20.10')
    expect(res.success).toBe(false)
    expect(res.failure?.reasonCode).toBe('arpNoReply')
  })
})

describe('Integración: rutas estáticas, retorno y bucles', () => {
  function twoRouterScenario() {
    return stateOf(
      [
        pcNode('pc1', '10.1.0.2', 24, '10.1.0.1'),
        routerNode(
          'r1',
          [
            { id: 'G0/0', ip: '10.1.0.1', prefix: 24 },
            { id: 'G0/1', ip: '10.0.0.1', prefix: 30 },
          ],
          [{ id: 's1', network: '10.2.0.0', prefix: 24, nextHop: '10.0.0.2' }],
        ),
        routerNode(
          'r2',
          [
            { id: 'G0/0', ip: '10.0.0.2', prefix: 30 },
            { id: 'G0/1', ip: '10.2.0.1', prefix: 24 },
          ],
          [],
        ),
        serverNode('srv1', '10.2.0.10', 24, '10.2.0.1'),
      ],
      [ln('l1', 'pc1', 'eth0', 'r1', 'G0/0'), ln('l2', 'r1', 'G0/1', 'r2', 'G0/0'), ln('l3', 'r2', 'G0/1', 'srv1', 'eth0')],
    )
  }

  it('falta la ruta de retorno: llega la petición pero no vuelve la respuesta', () => {
    const state = twoRouterScenario()
    const res = ping(state, 'pc1', '10.2.0.10')
    expect(res.success).toBe(false)
    expect(res.failure?.reasonCode).toBe('replyPathFailed')
    expect(res.failure?.cause?.reasonCode).toBe('noRoute')
    expect(res.failure?.cause?.nodeId).toBe('r2')
    // La petición sí llegó al servidor
    expect(res.events.some((e) => e.type === 'packet-received' && e.sourceNodeId === 'srv1')).toBe(true)
    // Añadir la ruta de retorno en r2
    applyRepair(state, { type: 'addStaticRoute', nodeId: 'r2', network: '10.1.0.0', prefix: 24, nextHop: '10.0.0.1' })
    expect(ping(state, 'pc1', '10.2.0.10').success).toBe(true)
  })

  it('ruta estática ausente en r1', () => {
    const state = twoRouterScenario()
    if (state.nodes[1].kind === 'router') state.nodes[1].staticRoutes = []
    const res = ping(state, 'pc1', '10.2.0.10')
    expect(res.success).toBe(false)
    expect(res.failure?.reasonCode).toBe('noRoute')
    expect(res.failure?.nodeId).toBe('r1')
  })

  it('siguiente salto incorrecto en la ruta estática', () => {
    const state = twoRouterScenario()
    if (state.nodes[1].kind === 'router') state.nodes[1].staticRoutes[0].nextHop = '10.9.9.9'
    const res = ping(state, 'pc1', '10.2.0.10')
    expect(res.success).toBe(false)
    expect(res.failure?.reasonCode).toBe('staticNextHopUnreachable')
  })

  it('selección por prefijo más largo entre ruta por defecto y estática', () => {
    const state = stateOf(
      [
        pcNode('pc1', '10.1.0.2', 24, '10.1.0.1'),
        routerNode(
          'r1',
          [
            { id: 'G0/0', ip: '10.1.0.1', prefix: 24 },
            { id: 'G0/1', ip: '10.0.0.1', prefix: 30 },
            { id: 'G0/2', ip: '10.0.1.1', prefix: 30 },
          ],
          [
            { id: 's1', network: '0.0.0.0', prefix: 0, nextHop: '10.0.1.2' },
            { id: 's2', network: '10.2.0.0', prefix: 24, nextHop: '10.0.0.2' },
          ],
        ),
        routerNode('r2', [{ id: 'G0/0', ip: '10.0.0.2', prefix: 30 }, { id: 'G0/1', ip: '10.2.0.1', prefix: 24 }], [
          { id: 's1', network: '10.1.0.0', prefix: 24, nextHop: '10.0.0.1' },
        ]),
        routerNode('r3', [{ id: 'G0/0', ip: '10.0.1.2', prefix: 30 }, { id: 'G0/1', ip: '10.3.0.1', prefix: 24 }], [
          { id: 's1', network: '10.1.0.0', prefix: 24, nextHop: '10.0.1.1' },
        ]),
        serverNode('srv1', '10.2.0.10', 24, '10.2.0.1'),
        serverNode('srv2', '10.3.0.10', 24, '10.3.0.1'),
      ],
      [
        ln('l1', 'pc1', 'eth0', 'r1', 'G0/0'),
        ln('l2', 'r1', 'G0/1', 'r2', 'G0/0'),
        ln('l3', 'r1', 'G0/2', 'r3', 'G0/0'),
        ln('l4', 'r2', 'G0/1', 'srv1', 'eth0'),
        ln('l5', 'r3', 'G0/1', 'srv2', 'eth0'),
      ],
    )
    // 10.2.0.10 coincide con la ruta /24 y con la ruta por defecto → gana la /24 (r2)
    const r1 = ping(state, 'pc1', '10.2.0.10')
    expect(r1.success).toBe(true)
    expect(r1.path).toContain('r2')
    expect(r1.path).not.toContain('r3')
    // 10.3.0.10 solo coincide con la ruta por defecto → va por r3
    const r2 = ping(state, 'pc1', '10.3.0.10')
    expect(r2.success).toBe(true)
    expect(r2.path).toContain('r3')
  })

  it('bucle de encaminamiento: TTL y detección del bucle', () => {
    const state = stateOf(
      [
        pcNode('pc1', '10.1.0.2', 24, '10.1.0.1'),
        routerNode('r1', [{ id: 'G0/0', ip: '10.1.0.1', prefix: 24 }, { id: 'G0/1', ip: '10.0.0.1', prefix: 30 }], [
          { id: 's1', network: '0.0.0.0', prefix: 0, nextHop: '10.0.0.2' },
        ]),
        routerNode('r2', [{ id: 'G0/0', ip: '10.0.0.2', prefix: 30 }], [{ id: 's1', network: '0.0.0.0', prefix: 0, nextHop: '10.0.0.1' }]),
      ],
      [ln('l1', 'pc1', 'eth0', 'r1', 'G0/0'), ln('l2', 'r1', 'G0/1', 'r2', 'G0/0')],
    )
    const res = ping(state, 'pc1', '8.8.8.8')
    expect(res.success).toBe(false)
    expect(res.failure?.reasonCode).toBe('routingLoop')
    expect(res.events.some((e) => e.type === 'router-hop' && e.metadata?.ttl === 63)).toBe(true)
    expect(res.events.some((e) => e.type === 'router-hop' && e.metadata?.ttl === 62)).toBe(true)
  })
})

describe('Integración: OSPF, NAT, ACL y HSRP', () => {
  function ospfScenario() {
    return stateOf(
      [
        pcNode('pc1', '192.168.10.10', 24, '192.168.10.1'),
        routerNode('r1', [
          { id: 'G0/0', ip: '192.168.10.1', prefix: 24 },
          { id: 'G0/1', ip: '10.0.0.1', prefix: 30 },
        ]),
        routerNode('r2', [
          { id: 'G0/0', ip: '10.0.0.2', prefix: 30 },
          { id: 'G0/1', ip: '192.168.20.1', prefix: 24 },
        ]),
        serverNode('srv1', '192.168.20.10', 24, '192.168.20.1'),
      ],
      [ln('l1', 'pc1', 'eth0', 'r1', 'G0/0'), ln('l2', 'r1', 'G0/1', 'r2', 'G0/0'), ln('l3', 'r2', 'G0/1', 'srv1', 'eth0')],
    )
  }

  it('OSPF: los routers del mismo área aprenden las redes del otro', () => {
    const state = ospfScenario()
    const r1 = state.nodes[1]
    const r2 = state.nodes[2]
    if (r1.kind !== 'router' || r2.kind !== 'router') throw new Error('fixture')
    r1.ospf = { enabled: true, area: 0 }
    r2.ospf = { enabled: false, area: 0 }
    const before = ping(state, 'pc1', '192.168.20.10')
    expect(before.success).toBe(false)
    expect(before.failure?.reasonCode).toBe('noRoute')

    // Áreas distintas: hay enlace pero no forman vecindad
    r2.ospf = { enabled: true, area: 1 }
    expect(ping(state, 'pc1', '192.168.20.10').success).toBe(false)

    const fixed = applyRepair(state, { type: 'setOspf', nodeId: 'r2', enabled: true, area: 0 })
    expect(fixed.ok).toBe(true)
    const after = ping(state, 'pc1', '192.168.20.10')
    expect(after.success).toBe(true)
    expect(after.events.some((e) => e.message.includes('ruta OSPF'))).toBe(true)
  })

  function natScenario() {
    return stateOf(
      [
        pcNode('pc1', '192.168.10.10', 24, '192.168.10.1'),
        routerNode(
          'r1',
          [
            { id: 'G0/0', ip: '192.168.10.1', prefix: 24 },
            { id: 'G0/1', ip: '203.0.113.1', prefix: 30 },
          ],
          [{ id: 's1', network: '0.0.0.0', prefix: 0, nextHop: '203.0.113.2' }],
        ),
        routerNode('r2', [
          { id: 'G0/0', ip: '203.0.113.2', prefix: 30 },
          { id: 'G0/1', ip: '198.51.100.1', prefix: 24 },
        ]),
        serverNode('srv1', '198.51.100.10', 24, '198.51.100.1'),
      ],
      [ln('l1', 'pc1', 'eth0', 'r1', 'G0/0'), ln('l2', 'r1', 'G0/1', 'r2', 'G0/0'), ln('l3', 'r2', 'G0/1', 'srv1', 'eth0')],
    )
  }

  it('NAT/PAT: traduce el origen al salir y deshace la traducción al volver', () => {
    const state = natScenario()
    const r1 = state.nodes[1]
    if (r1.kind !== 'router') throw new Error('fixture')
    r1.nat = { enabled: false, insideInterface: 'G0/0', outsideInterface: 'G0/1' }
    const before = ping(state, 'pc1', '198.51.100.10')
    expect(before.success).toBe(false)
    expect(before.failure?.reasonCode).toBe('replyPathFailed')

    applyRepair(state, { type: 'setNat', nodeId: 'r1', enabled: true })
    const after = ping(state, 'pc1', '198.51.100.10')
    expect(after.success).toBe(true)
    expect(after.protocols).toContain('NAT')
    expect(after.events.filter((e) => e.type === 'nat-translate').length).toBeGreaterThanOrEqual(2)
  })

  it('ACL: una regla deny en la interfaz de entrada descarta el tráfico', () => {
    const state = simpleRouterScenario()
    const r1 = state.nodes[2]
    if (r1.kind !== 'router') throw new Error('fixture')
    r1.interfaces[0].aclIn = [{ action: 'deny', protocol: 'ip', source: '10.0.0.0/24', destination: '10.0.1.10/32' }]
    const before = ping(state, 'pc1', '10.0.1.10')
    expect(before.success).toBe(false)
    expect(before.failure?.reasonCode).toBe('aclDenied')

    const cleared = applyRepair(state, { type: 'setAcl', nodeId: 'r1', interfaceId: 'G0/0', rules: [] })
    expect(cleared.ok).toBe(true)
    expect(ping(state, 'pc1', '10.0.1.10').success).toBe(true)
  })

  it('HSRP: el router de respaldo responde por la IP virtual si coincide', () => {
    const build = () =>
      stateOf(
        [
          pcNode('pc1', '10.0.0.10', 24, '10.0.0.1'),
          switchNode('sw1', [{ id: 'Fa0/1' }, { id: 'Fa0/2' }, { id: 'Fa0/3' }]),
          routerNode('r1', [
            { id: 'G0/0', ip: '10.0.0.2', prefix: 24, adminUp: false },
            { id: 'G0/1', ip: '10.1.0.1', prefix: 24 },
          ]),
          routerNode('r2', [
            { id: 'G0/0', ip: '10.0.0.3', prefix: 24 },
            { id: 'G0/1', ip: '10.2.0.1', prefix: 24 },
          ]),
          serverNode('srv1', '10.2.0.10', 24, '10.2.0.1'),
        ],
        [
          ln('l1', 'pc1', 'eth0', 'sw1', 'Fa0/1'),
          ln('l2', 'sw1', 'Fa0/2', 'r1', 'G0/0'),
          ln('l3', 'sw1', 'Fa0/3', 'r2', 'G0/0'),
          ln('l4', 'r2', 'G0/1', 'srv1', 'eth0'),
        ],
      )
    const state = build()
    const r1 = state.nodes[2]
    const r2 = state.nodes[3]
    if (r1.kind !== 'router' || r2.kind !== 'router') throw new Error('fixture')
    r1.interfaces[0].hsrp = { enabled: true, virtualIp: '10.0.0.1', priority: 110 }
    r2.interfaces[0].hsrp = { enabled: true, virtualIp: '10.0.0.254', priority: 90 }
    const before = ping(state, 'pc1', '10.2.0.10')
    expect(before.success).toBe(false)
    expect(before.failure?.reasonCode).toBe('arpNoReply')

    applyRepair(state, { type: 'setHsrp', nodeId: 'r2', interfaceId: 'G0/0', virtualIp: '10.0.0.1' })
    expect(ping(state, 'pc1', '10.2.0.10').success).toBe(true)
  })
})

describe('Integración: cableado, Wi-Fi y STP', () => {
  it('enlace caído: sin capa 1 no hay conectividad hasta revisar el cable', () => {
    const state = stateOf(
      [pcNode('pc1', '192.168.10.10', 24, '192.168.10.1'), switchNode('sw1', [{ id: 'Fa0/1' }, { id: 'Fa0/2' }]), serverNode('srv1', '192.168.10.20', 24, '192.168.10.1')],
      [ln('l1', 'pc1', 'eth0', 'sw1', 'Fa0/1'), ln('l2', 'sw1', 'Fa0/2', 'srv1', 'eth0')],
    )
    state.links[0].down = true
    const before = ping(state, 'pc1', '192.168.10.20')
    expect(before.success).toBe(false)
    expect(before.failure?.reasonCode).toBe('arpNoReply')

    const fixed = applyRepair(state, { type: 'setLink', linkId: 'l1', up: true })
    expect(fixed.ok).toBe(true)
    expect(ping(state, 'pc1', '192.168.10.20').success).toBe(true)
  })

  it('Wi-Fi: un SSID distinto impide entrar en la LAN', () => {
    const state = stateOf(
      [pcNode('pc1', '192.168.10.10', 24, '192.168.10.1'), switchNode('sw1', [{ id: 'Fa0/1' }, { id: 'Fa0/2' }]), serverNode('srv1', '192.168.10.20', 24, '192.168.10.1')],
      [ln('l1', 'pc1', 'eth0', 'sw1', 'Fa0/1'), ln('l2', 'sw1', 'Fa0/2', 'srv1', 'eth0')],
    )
    const pc = state.nodes[0]
    if (pc.kind !== 'pc') throw new Error('fixture')
    pc.interfaces[0].wifiSsid = 'Invitados'
    state.links[0].wireless = { ssid: 'Corporativa' }
    expect(ping(state, 'pc1', '192.168.10.20').success).toBe(false)

    applyRepair(state, { type: 'setWifi', nodeId: 'pc1', interfaceId: 'eth0', ssid: 'Corporativa' })
    const after = ping(state, 'pc1', '192.168.10.20')
    expect(after.success).toBe(true)
  })

  it('STP: un puerto en blocking no reenvía tráfico', () => {
    const state = stateOf(
      [
        pcNode('pc1', '192.168.10.10', 24, '192.168.10.1'),
        switchNode('sw2', [{ id: 'Fa0/1', vlan: 1 }, { id: 'Fa0/24', mode: 'trunk', allowed: [1], nativeVlan: 1 }]),
        switchNode('sw1', [{ id: 'Fa0/24', mode: 'trunk', allowed: [1], nativeVlan: 1 }, { id: 'Fa0/1', vlan: 1 }]),
        serverNode('srv1', '192.168.10.20', 24, '192.168.10.1'),
      ],
      [
        ln('l1', 'pc1', 'eth0', 'sw2', 'Fa0/1'),
        ln('l2', 'sw2', 'Fa0/24', 'sw1', 'Fa0/24'),
        ln('l3', 'sw1', 'Fa0/1', 'srv1', 'eth0'),
      ],
    )
    const sw2 = state.nodes[1]
    if (sw2.kind !== 'switch') throw new Error('fixture')
    sw2.ports[1].stpBlocked = true
    const before = ping(state, 'pc1', '192.168.10.20')
    expect(before.success).toBe(false)
    expect(before.failure?.reasonCode).toBe('arpNoReply')

    applyRepair(state, { type: 'setStp', nodeId: 'sw2', interfaceId: 'Fa0/24', blocked: false })
    expect(ping(state, 'pc1', '192.168.10.20').success).toBe(true)
  })
})

describe('Integración: DNS y servicios', () => {
  function dnsScenario(opts: { dnsIp?: string; dnsEnabled?: boolean; records?: { name: string; ip: string }[] } = {}) {
    return stateOf(
      [
        pcNode('pc1', '10.0.0.2', 24, '10.0.0.1', { dns: opts.dnsIp ?? '10.0.1.10' }),
        switchNode('sw1', [{ id: 'Fa0/1' }, { id: 'Fa0/2' }]),
        routerNode('r1', [
          { id: 'G0/0', ip: '10.0.0.1', prefix: 24 },
          { id: 'G0/1', ip: '10.0.1.1', prefix: 24 },
        ]),
        serverNode('srv1', '10.0.1.10', 24, '10.0.1.1', {
          dns: '10.0.1.10',
          records: opts.records ?? [{ name: 'intranet.local', ip: '10.0.1.10' }],
          dnsEnabled: opts.dnsEnabled ?? true,
        }),
      ],
      [ln('l1', 'pc1', 'eth0', 'sw1', 'Fa0/1'), ln('l2', 'sw1', 'Fa0/2', 'r1', 'G0/0'), ln('l3', 'r1', 'G0/1', 'srv1', 'eth0')],
    )
  }

  it('resuelve el nombre y hace ping por nombre', () => {
    const res = ping(dnsScenario(), 'pc1', 'intranet.local')
    expect(res.success).toBe(true)
    expect(res.protocols).toContain('DNS')
    expect(res.events.some((e) => e.type === 'dns-response')).toBe(true)
    expect(res.events.some((e) => e.type === 'ping-success')).toBe(true)
  })

  it('DNS incorrecto: la IP funciona pero el nombre no', () => {
    const state = dnsScenario({ dnsIp: '10.0.0.99' })
    const byIp = ping(state, 'pc1', '10.0.1.10')
    expect(byIp.success).toBe(true)
    const byName = ping(state, 'pc1', 'intranet.local')
    expect(byName.success).toBe(false)
    expect(byName.failure?.reasonCode).toBe('dnsUnreachable')
    const fixed = applyRepair(state, { type: 'setDns', nodeId: 'pc1', interfaceId: 'eth0', dns: '10.0.1.10' })
    expect(fixed.ok).toBe(true)
    expect(ping(state, 'pc1', 'intranet.local').success).toBe(true)
  })

  it('servicio DNS detenido', () => {
    const res = ping(dnsScenario({ dnsEnabled: false }), 'pc1', 'intranet.local')
    expect(res.success).toBe(false)
    expect(res.failure?.reasonCode).toBe('dnsServiceDown')
  })

  it('nombre inexistente (NXDOMAIN)', () => {
    const res = ping(dnsScenario(), 'pc1', 'no-existe.local')
    expect(res.success).toBe(false)
    expect(res.failure?.reasonCode).toBe('dnsNameNotFound')
  })
})

describe('Integración: DHCP y NTP', () => {
  function dhcpScenario(serviceEnabled: boolean) {
    const state = stateOf(
      [
        pcNode('pc1', '0.0.0.0', 24, '0.0.0.0', { dhcp: true }),
        switchNode('sw1', [{ id: 'Fa0/1' }, { id: 'Fa0/2' }, { id: 'Fa0/3' }]),
        serverNode('srv1', '192.168.10.10', 24, '192.168.10.1', { dns: '192.168.10.10', records: [{ name: 'intranet.local', ip: '192.168.10.10' }] }),
        routerNode('r1', [{ id: 'G0/0', ip: '192.168.10.1', prefix: 24 }]),
      ],
      [
        ln('l1', 'pc1', 'eth0', 'sw1', 'Fa0/1'),
        ln('l2', 'sw1', 'Fa0/2', 'srv1', 'eth0'),
        ln('l3', 'sw1', 'Fa0/3', 'r1', 'G0/0'),
      ],
    )
    const srv = state.nodes[2]
    if (srv.kind !== 'server' || !srv.services) throw new Error('fixture')
    srv.services.dhcp = {
      enabled: serviceEnabled,
      poolStart: '192.168.10.100',
      poolEnd: '192.168.10.105',
      prefix: 24,
      gateway: '192.168.10.1',
      dns: '192.168.10.10',
    }
    srv.services.ntp = { enabled: true }
    return state
  }

  it('DHCP: sin concesión no hay IP; con el servicio activo el cliente obtiene una dirección libre', () => {
    const state = dhcpScenario(false)
    const before = ping(state, 'pc1', '192.168.10.10')
    expect(before.success).toBe(false)
    expect(before.failure?.reasonCode).toBe('dhcpNoAddress')

    const fixed = applyRepair(state, { type: 'setService', nodeId: 'srv1', service: 'dhcp', enabled: true })
    expect(fixed.ok).toBe(true)
    expect(ping(state, 'pc1', '192.168.10.10').success).toBe(true)
    const unit = hostUnit(state, 'pc1')
    expect(unit?.ip).toBe('192.168.10.100')
    expect(unit?.gateway).toBe('192.168.10.1')
    expect(unit?.dns).toBe('192.168.10.10')
    expect(ping(state, 'pc1', 'intranet.local').success).toBe(true)
  })

  it('DHCP: el rango se agota y no repite direcciones', () => {
    const state = dhcpScenario(true)
    const srv = state.nodes[2]
    if (srv.kind !== 'server' || !srv.services?.dhcp) throw new Error('fixture')
    srv.services.dhcp.poolStart = '192.168.10.101'
    srv.services.dhcp.poolEnd = '192.168.10.101'
    // El primer cliente recibe la única dirección libre; se añade un segundo cliente DHCP
    const second = pcNode('pc2', '0.0.0.0', 24, '0.0.0.0', { dhcp: true })
    state.nodes.push(second)
    state.links.push(ln('l4', 'pc2', 'eth0', 'sw1', 'Fa0/4'))
    const sw = state.nodes[1]
    if (sw.kind !== 'switch') throw new Error('fixture')
    sw.ports.push({ id: 'Fa0/4', name: 'Fa0/4', adminUp: true, mode: 'access', accessVlan: 1, allowedVlans: [] })
    expect(ping(state, 'pc1', '192.168.10.10').success).toBe(true)
    const res = ping(state, 'pc2', '192.168.10.10')
    expect(res.success).toBe(false)
    expect(res.failure?.reasonCode).toBe('dhcpNoAddress')
  })

  it('NTP: un servidor equivocado impide sincronizar; el servicio detenido también falla', () => {
    const state = dhcpScenario(true)
    const pc = state.nodes[0]
    if (pc.kind !== 'pc') throw new Error('fixture')
    pc.interfaces[0].ntp = '192.168.10.99'
    const fail = syncTime(createContext(freshState(state)), 'pc1')
    expect(fail.ok).toBe(false)
    expect(fail.failure?.reasonCode).toBe('ntpUnreachable')

    applyRepair(state, { type: 'setNtp', nodeId: 'pc1', interfaceId: 'eth0', ntp: '192.168.10.10' })
    expect(syncTime(createContext(freshState(state)), 'pc1').ok).toBe(true)

    applyRepair(state, { type: 'setService', nodeId: 'srv1', service: 'ntp', enabled: false })
    const down = syncTime(createContext(freshState(state)), 'pc1')
    expect(down.ok).toBe(false)
    expect(down.failure?.reasonCode).toBe('ntpServiceDown')
  })
})

describe('Integración: EtherChannel, stacking y Wi-Fi avanzado', () => {
  function etherChannelScenario() {
    const trunk = { mode: 'trunk' as const, allowed: [1], nativeVlan: 1 }
    return stateOf(
      [
        pcNode('pc1', '192.168.10.10', 24, '192.168.10.1'),
        switchNode('sw2', [
          { id: 'Fa0/1' },
          { id: 'Fa0/23', ...trunk, channelGroup: 1 },
          { id: 'Fa0/24', ...trunk, channelGroup: 1 },
        ]),
        switchNode('sw1', [
          { id: 'Fa0/23', ...trunk, channelGroup: 1 },
          { id: 'Fa0/24', ...trunk, channelGroup: 2 },
          { id: 'Fa0/1' },
        ]),
        serverNode('srv1', '192.168.10.20', 24, '192.168.10.1'),
      ],
      [
        ln('l1', 'pc1', 'eth0', 'sw2', 'Fa0/1'),
        ln('l2', 'sw2', 'Fa0/23', 'sw1', 'Fa0/23'),
        ln('l3', 'sw2', 'Fa0/24', 'sw1', 'Fa0/24'),
        ln('l4', 'sw1', 'Fa0/1', 'srv1', 'eth0'),
      ],
    )
  }

  it('EtherChannel: un miembro con otro grupo suspende el port-channel completo', () => {
    const state = etherChannelScenario()
    const before = ping(state, 'pc1', '192.168.10.20')
    expect(before.success).toBe(false)
    expect(before.failure?.reasonCode).toBe('arpNoReply')

    // Cambiar Fa0/24 al grupo 2 en sw1 deja los dos miembros en grupos distintos: sigue suspendido
    applyRepair(state, { type: 'setEtherChannel', nodeId: 'sw1', interfaceId: 'Fa0/24', group: 2 })
    expect(ping(state, 'pc1', '192.168.10.20').success).toBe(false)

    // Mismo grupo en todos los extremos y miembros: el port-channel pasa a up
    const fixed = applyRepair(state, { type: 'setEtherChannel', nodeId: 'sw1', interfaceId: 'Fa0/24', group: 1 })
    expect(fixed.ok).toBe(true)
    expect(ping(state, 'pc1', '192.168.10.20').success).toBe(true)
  })

  function stackScenario() {
    const trunk = { mode: 'trunk' as const, allowed: [1], nativeVlan: 1 }
    return stateOf(
      [
        pcNode('pc1', '192.168.10.10', 24, '192.168.10.1'),
        switchNode('sw2', [{ id: 'Fa0/1' }, { id: 'Fa0/24', ...trunk }], undefined, { enabled: false, member: 2 }),
        switchNode('sw1', [{ id: 'Fa0/24', ...trunk }, { id: 'Fa0/1' }], undefined, { enabled: true, member: 1 }),
        serverNode('srv1', '192.168.10.20', 24, '192.168.10.1'),
      ],
      [
        ln('l1', 'pc1', 'eth0', 'sw2', 'Fa0/1'),
        { ...ln('l2', 'sw2', 'Fa0/24', 'sw1', 'Fa0/24'), stack: true },
        ln('l3', 'sw1', 'Fa0/1', 'srv1', 'eth0'),
      ],
    )
  }

  it('Stacking: un switch en modo autónomo no reenvía por el enlace de stack', () => {
    const state = stackScenario()
    const before = ping(state, 'pc1', '192.168.10.20')
    expect(before.success).toBe(false)
    expect(before.failure?.reasonCode).toBe('arpNoReply')

    // Desactivar el stacking en el otro extremo tampoco lo arregla
    applyRepair(state, { type: 'setStack', nodeId: 'sw1', enabled: false })
    expect(ping(state, 'pc1', '192.168.10.20').success).toBe(false)

    applyRepair(state, { type: 'setStack', nodeId: 'sw1', enabled: true })
    applyRepair(state, { type: 'setStack', nodeId: 'sw2', enabled: true })
    expect(ping(state, 'pc1', '192.168.10.20').success).toBe(true)
  })

  function wifiScenario(extra: { wifiSecurity?: 'abierta' | 'WPA2' | 'WPA3'; wifiChannel?: number }) {
    const state = stateOf(
      [
        pcNode('pc1', '192.168.10.10', 24, '192.168.10.1', {
          wifiSsid: 'Corporativa',
          wifiSecurity: extra.wifiSecurity,
          wifiChannel: extra.wifiChannel,
        }),
        switchNode('sw1', [{ id: 'Fa0/1' }, { id: 'Fa0/2' }]),
        serverNode('srv1', '192.168.10.20', 24, '192.168.10.1'),
      ],
      [ln('l1', 'pc1', 'eth0', 'sw1', 'Fa0/1'), ln('l2', 'sw1', 'Fa0/2', 'srv1', 'eth0')],
    )
    state.links[0].wireless = { ssid: 'Corporativa', security: 'WPA3', channel: 6 }
    return state
  }

  it('Wi-Fi: una seguridad distinta a la del punto de acceso impide asociarse', () => {
    const state = wifiScenario({ wifiSecurity: 'WPA2', wifiChannel: 6 })
    const before = ping(state, 'pc1', '192.168.10.20')
    expect(before.success).toBe(false)
    expect(before.failure?.reasonCode).toBe('arpNoReply')

    applyRepair(state, { type: 'setWifiSecurity', nodeId: 'pc1', interfaceId: 'eth0', security: 'abierta' })
    expect(ping(state, 'pc1', '192.168.10.20').success).toBe(false)

    applyRepair(state, { type: 'setWifiSecurity', nodeId: 'pc1', interfaceId: 'eth0', security: 'WPA3' })
    expect(ping(state, 'pc1', '192.168.10.20').success).toBe(true)
  })

  it('Wi-Fi: un canal distinto al del punto de acceso impide recibir la red', () => {
    const state = wifiScenario({ wifiSecurity: 'WPA3', wifiChannel: 11 })
    const before = ping(state, 'pc1', '192.168.10.20')
    expect(before.success).toBe(false)
    expect(before.failure?.reasonCode).toBe('arpNoReply')

    applyRepair(state, { type: 'setWifiChannel', nodeId: 'pc1', interfaceId: 'eth0', channel: 1 })
    expect(ping(state, 'pc1', '192.168.10.20').success).toBe(false)

    applyRepair(state, { type: 'setWifiChannel', nodeId: 'pc1', interfaceId: 'eth0', channel: 6 })
    expect(ping(state, 'pc1', '192.168.10.20').success).toBe(true)
  })

  function wifiSignalScenario(extra: { wifiPower?: 'baja' | 'media' | 'alta'; distanceM?: number; noiseChannels?: number[] }) {
    const state = stateOf(
      [
        pcNode('pc1', '192.168.10.10', 24, '192.168.10.1', {
          wifiSsid: 'Corporativa',
          wifiSecurity: 'WPA2',
          wifiPower: extra.wifiPower,
        }),
        switchNode('sw1', [{ id: 'Fa0/1' }, { id: 'Fa0/2' }]),
        serverNode('srv1', '192.168.10.20', 24, '192.168.10.1'),
      ],
      [ln('l1', 'pc1', 'eth0', 'sw1', 'Fa0/1'), ln('l2', 'sw1', 'Fa0/2', 'srv1', 'eth0')],
    )
    state.links[0].wireless = {
      ssid: 'Corporativa',
      security: 'WPA2',
      channel: 6,
      ...(extra.distanceM !== undefined ? { distanceM: extra.distanceM } : {}),
      ...(extra.noiseChannels !== undefined ? { noiseChannels: extra.noiseChannels } : {}),
    }
    return state
  }

  it('Wi-Fi: una distancia mayor que el alcance de la potencia del cliente deja el enlace sin cobertura', () => {
    const state = wifiSignalScenario({ wifiPower: 'baja', distanceM: 38 })
    const before = ping(state, 'pc1', '192.168.10.20')
    expect(before.success).toBe(false)
    expect(before.failure?.reasonCode).toBe('arpNoReply')

    applyRepair(state, { type: 'setWifiPower', nodeId: 'pc1', interfaceId: 'eth0', power: 'media' })
    expect(ping(state, 'pc1', '192.168.10.20').success).toBe(false)

    applyRepair(state, { type: 'setWifiPower', nodeId: 'pc1', interfaceId: 'eth0', power: 'alta' })
    expect(ping(state, 'pc1', '192.168.10.20').success).toBe(true)
  })

  it('Wi-Fi: una red vecina en un canal solapado interfiere y se evita cambiando el canal del punto de acceso', () => {
    const state = wifiSignalScenario({ noiseChannels: [6] })
    const before = ping(state, 'pc1', '192.168.10.20')
    expect(before.success).toBe(false)
    expect(before.failure?.reasonCode).toBe('arpNoReply')

    // El canal 4 se solapa con el 6 de la red vecina (diferencia <= 4)
    applyRepair(state, { type: 'setApChannel', nodeId: 'sw1', interfaceId: 'Fa0/1', channel: 4 })
    expect(ping(state, 'pc1', '192.168.10.20').success).toBe(false)

    // El canal 11 no se solapa con el 6
    applyRepair(state, { type: 'setApChannel', nodeId: 'sw1', interfaceId: 'Fa0/1', channel: 11 })
    expect(ping(state, 'pc1', '192.168.10.20').success).toBe(true)
  })
})

describe('Determinismo y evaluación de condiciones', () => {
  it('dos ejecuciones idénticas producen el mismo resultado', () => {
    const a = ping(simpleRouterScenario(), 'pc1', '10.0.1.10')
    const b = ping(simpleRouterScenario(), 'pc1', '10.0.1.10')
    expect(JSON.stringify(a)).toBe(JSON.stringify(b))
  })

  it('evaluateWinConditions informa de hojas cumplidas e incumplidas', () => {
    const state = simpleRouterScenario()
    const cond = {
      type: 'all' as const,
      conditions: [
        { type: 'icmpReachable' as const, source: 'pc1', target: 'srv1' },
        { type: 'icmpReachable' as const, source: 'pc1', target: 'pc2' },
      ],
    }
    const evaluation = evaluateWinConditions(state, cond)
    expect(evaluation.satisfied).toBe(true)
    expect(evaluation.leaves).toHaveLength(2)
    expect(evaluation.leaves.every((l) => l.satisfied)).toBe(true)

    applyRepair(state, { type: 'setAdmin', nodeId: 'r1', interfaceId: 'G0/1', up: false })
    const failed = evaluateWinConditions(state, {
      type: 'all',
      conditions: [{ type: 'icmpReachable', source: 'pc1', target: 'srv1' }],
    })
    expect(failed.satisfied).toBe(false)
    expect(failed.leaves[0].satisfied).toBe(false)
    expect(failed.leaves[0].detail).toBeTruthy()
  })
})
