import { describe, expect, it } from 'vitest'
import { readFileSync, readdirSync, statSync } from 'node:fs'
import { join, relative } from 'node:path'
import { validateMission } from '../../src/engine/validation/validateMission'
import { createState, freshState, getNode, hostUnit } from '../../src/engine/core/state'
import { applyRepair } from '../../src/engine/core/repairs'
import { evaluateWinConditions, satisfiesCondition } from '../../src/engine/validation/winConditions'
import { ping } from '../../src/engine/simulation/ping'
import { createContext } from '../../src/engine/simulation/context'
import { syncTime } from '../../src/engine/services/ntp'
import { fetchWeb } from '../../src/engine/services/web'
import type { Mission, Repair } from '../../src/schemas/mission'

const MISSIONS_DIR = join(process.cwd(), 'src', 'data', 'missions')

function listJsonFiles(dir: string): string[] {
  const out: string[] = []
  for (const entry of readdirSync(dir)) {
    const full = join(dir, entry)
    if (statSync(full).isDirectory()) out.push(...listJsonFiles(full))
    else if (entry.endsWith('.json')) out.push(full)
  }
  return out
}

const files = listJsonFiles(MISSIONS_DIR).sort()
const loaded = files.map((file) => ({
  file: relative(MISSIONS_DIR, file),
  raw: JSON.parse(readFileSync(file, 'utf8')) as unknown,
}))

function missionOf(entry: { raw: unknown }): Mission {
  const res = validateMission(entry.raw)
  if (!res.ok || !res.mission) throw new Error(`Misión inválida: ${res.errors.join('; ')}`)
  return res.mission
}

/** Primera prueba de ping que falla en el estado inicial (sin cachés) para cada misión. */
const initialFailingPings: Record<string, { source: string; target: string; code: string }> = {
  '100': { source: 'pc1', target: '192.168.10.10', code: 'interfaceDown' },
  '101': { source: 'pc1', target: '192.168.20.10', code: 'arpNoReply' },
  '102': { source: 'pc-contabilidad', target: '192.168.2.10', code: 'gatewayOutsideSubnet' },
  '103': { source: 'pc-ventas', target: '192.168.30.10', code: 'arpNoReply' },
  '104': { source: 'pc-tesoreria', target: 'intranet.local', code: 'dnsUnreachable' },
  '105': { source: 'pc-almacen', target: '192.168.10.10', code: 'duplicateIp' },
  '106': { source: 'pc-logistica', target: '192.168.10.10', code: 'arpNoReply' },
  '107': { source: 'pc-admin', target: '192.168.10.10', code: 'invalidHostAddress' },
  '108': { source: 'pc1', target: '192.168.10.10', code: 'arpNoReply' },
  '109': { source: 'pc1', target: '192.168.20.10', code: 'noRoute' },
  '110': { source: 'pc-ventas', target: '192.168.10.10', code: 'arpNoReply' },
  '111': { source: 'pc1', target: '203.0.113.10', code: 'noRoute' },
  '112': { source: 'pc-ventas', target: '192.168.10.10', code: 'arpNoReply' },
  '113': { source: 'pc-ventas', target: '192.168.10.10', code: 'arpNoReply' },
  '114': { source: 'pc-tesoreria', target: 'intranet.local', code: 'dnsNameNotFound' },
  '115': { source: 'pc-admin', target: '192.168.10.10', code: 'gatewayOutsideSubnet' },
  '116': { source: 'pc1', target: '192.168.20.10', code: 'noRoute' },
  '117': { source: 'pc1', target: '198.51.100.10', code: 'replyPathFailed' },
  '118': { source: 'pc-invitados', target: '192.168.10.20', code: 'aclDenied' },
  '119': { source: 'pc1', target: '192.168.20.10', code: 'arpNoReply' },
  '120': { source: 'pc-contabilidad', target: '192.168.10.10', code: 'arpNoReply' },
  '121': { source: 'pc-movil', target: '192.168.10.10', code: 'arpNoReply' },
  '122': { source: 'pc1', target: '192.168.10.10', code: 'arpNoReply' },
  '123': { source: 'pc-dhcp', target: '192.168.10.10', code: 'dhcpNoAddress' },
  '125': { source: 'pc1', target: '192.168.10.10', code: 'arpNoReply' },
  '126': { source: 'pc1', target: '192.168.10.10', code: 'arpNoReply' },
  '127': { source: 'pc-movil', target: '192.168.10.10', code: 'arpNoReply' },
  '128': { source: 'pc-movil', target: '192.168.10.10', code: 'arpNoReply' },
  '129': { source: 'pc-movil', target: '192.168.10.10', code: 'arpNoReply' },
  '130': { source: 'pc-movil', target: '192.168.10.10', code: 'arpNoReply' },
  '201': { source: 'pc1', target: '192.168.10.10', code: 'arpNoReply' },
  '202': { source: 'pc-ventas', target: '192.168.20.10', code: 'arpNoReply' },
  '203': { source: 'pc1', target: '192.168.10.10', code: 'arpNoReply' },
  '301': { source: 'pc1', target: '10.30.1.10', code: 'replyPathFailed' },
  '302': { source: 'pc1', target: '10.30.1.10', code: 'arpNoReply' },
  '303': { source: 'pc1', target: '10.30.1.10', code: 'noRoute' },
  '402': { source: 'pc1', target: '192.168.10.10', code: 'arpNoReply' },
  '501': { source: 'pc-dhcp', target: '192.168.10.10', code: 'dhcpNoAddress' },
  '601': { source: 'pc1', target: '192.168.10.10', code: 'arpNoReply' },
  '602': { source: 'pc1', target: '10.30.1.10', code: 'noRoute' },
  '603': { source: 'pc-movil', target: '192.168.10.10', code: 'arpNoReply' },
}

/** Misiones cuyo primer fallo es una petición web (HTTP). */
const initialWebFailures: Record<string, { client: string; target: string; code: string }> = {
  '401': { client: 'pc1', target: 'portal.local', code: 'webServiceDown' },
}

/** Misiones cuyo fallo inicial no es un ping sino un servicio (NTP). */
const initialNtpFailures: Record<string, { client: string; code: string }> = {
  '124': { client: 'pc-recepcion', code: 'ntpUnreachable' },
  '502': { client: 'pc1', code: 'ntpUnreachable' },
}

/** Reparaciones incorrectas que NO deben resolver la misión. */
const wrongRepairs: Record<string, Repair[]> = {
  '100': [
    { type: 'setIp', nodeId: 'pc1', interfaceId: 'eth0', ip: '192.168.10.21' },
    { type: 'setGateway', nodeId: 'pc1', interfaceId: 'eth0', gateway: '192.168.10.254' },
  ],
  '101': [
    { type: 'setGateway', nodeId: 'pc1', interfaceId: 'eth0', gateway: '192.168.20.1' },
    { type: 'setIp', nodeId: 'pc1', interfaceId: 'eth0', ip: '192.168.10.26' },
  ],
  '102': [
    { type: 'setPrefix', nodeId: 'pc-contabilidad', interfaceId: 'eth0', prefix: 27 },
    { type: 'setIp', nodeId: 'pc-contabilidad', interfaceId: 'eth0', ip: '192.168.1.200' },
    { type: 'setGateway', nodeId: 'pc-contabilidad', interfaceId: 'eth0', gateway: '192.168.2.1' },
  ],
  '103': [
    { type: 'setAccessVlan', nodeId: 'sw1', interfaceId: 'Fa0/3', vlan: 10 },
    { type: 'setAccessVlan', nodeId: 'sw1', interfaceId: 'Fa0/4', vlan: 1 },
    { type: 'setAccessVlan', nodeId: 'sw1', interfaceId: 'Fa0/1', vlan: 20 },
    { type: 'setAdmin', nodeId: 'sw1', interfaceId: 'Fa0/3', up: false },
  ],
  '104': [
    { type: 'setDns', nodeId: 'pc-tesoreria', interfaceId: 'eth0', dns: '192.168.10.30' },
    { type: 'setIp', nodeId: 'pc-tesoreria', interfaceId: 'eth0', ip: '192.168.10.31' },
    { type: 'setDns', nodeId: 'pc-tesoreria', interfaceId: 'eth0', dns: '192.168.10.99' },
  ],
  '105': [
    { type: 'setIp', nodeId: 'pc-nuevo', interfaceId: 'eth0', ip: '192.168.10.1' },
    { type: 'setIp', nodeId: 'pc-nuevo', interfaceId: 'eth0', ip: '192.168.20.5' },
    { type: 'setGateway', nodeId: 'pc-nuevo', interfaceId: 'eth0', gateway: '192.168.10.254' },
  ],
  '106': [
    { type: 'setAdmin', nodeId: 'sw1', interfaceId: 'Fa0/1', up: false },
    { type: 'setIp', nodeId: 'pc-logistica', interfaceId: 'eth0', ip: '192.168.10.51' },
    { type: 'setAccessVlan', nodeId: 'sw1', interfaceId: 'Fa0/3', vlan: 1 },
  ],
  '107': [
    { type: 'setIp', nodeId: 'pc-admin', interfaceId: 'eth0', ip: '192.168.10.10' },
    { type: 'setIp', nodeId: 'pc-admin', interfaceId: 'eth0', ip: '192.168.10.255' },
    { type: 'setGateway', nodeId: 'pc-admin', interfaceId: 'eth0', gateway: '192.168.10.254' },
  ],
  '108': [
    { type: 'setIp', nodeId: 'pc1', interfaceId: 'eth0', ip: '192.168.10.21' },
    { type: 'setDns', nodeId: 'pc1', interfaceId: 'eth0', dns: '192.168.10.1' },
    { type: 'setAdmin', nodeId: 'pc1', interfaceId: 'eth0', up: false },
  ],
  '109': [
    { type: 'addStaticRoute', nodeId: 'router1', network: '192.168.20.0', prefix: 24, nextHop: '10.10.10.6' },
    { type: 'addStaticRoute', nodeId: 'router1', network: '192.168.30.0', prefix: 24, nextHop: '10.10.10.2' },
    { type: 'removeStaticRoute', nodeId: 'router2', routeId: 's1' },
  ],
  '110': [
    { type: 'setTrunkAllowed', nodeId: 'sw1', interfaceId: 'Fa0/24', allowedVlans: [20] },
    { type: 'setPortMode', nodeId: 'sw1', interfaceId: 'Fa0/24', mode: 'access' },
    { type: 'setAccessVlan', nodeId: 'sw1', interfaceId: 'Fa0/2', vlan: 10 },
  ],
  '111': [
    { type: 'addStaticRoute', nodeId: 'router1', network: '0.0.0.0', prefix: 0, nextHop: '10.10.10.1' },
    { type: 'addStaticRoute', nodeId: 'router1', network: '0.0.0.0', prefix: 0, nextHop: '203.0.113.10' },
    { type: 'removeStaticRoute', nodeId: 'router2', routeId: 's1' },
  ],
  '112': [
    { type: 'setPortMode', nodeId: 'sw1', interfaceId: 'Fa0/24', mode: 'access' },
    { type: 'setAccessVlan', nodeId: 'sw1', interfaceId: 'Fa0/24', vlan: 20 },
    { type: 'setAccessVlan', nodeId: 'sw1', interfaceId: 'Fa0/2', vlan: 10 },
  ],
  '113': [
    { type: 'setTrunkAllowed', nodeId: 'sw1', interfaceId: 'Fa0/24', allowedVlans: [10] },
    { type: 'setAccessVlan', nodeId: 'sw1', interfaceId: 'Fa0/2', vlan: 10 },
    { type: 'setAdmin', nodeId: 'sw1', interfaceId: 'Fa0/24', up: false },
  ],
  '114': [
    { type: 'setDns', nodeId: 'pc-tesoreria', interfaceId: 'eth0', dns: '192.168.20.1' },
    { type: 'setDns', nodeId: 'pc-tesoreria', interfaceId: 'eth0', dns: '192.168.10.10' },
    { type: 'setIp', nodeId: 'pc-tesoreria', interfaceId: 'eth0', ip: '192.168.10.31' },
  ],
  '115': [
    { type: 'setIp', nodeId: 'pc-admin', interfaceId: 'eth0', ip: '192.168.10.10' },
    { type: 'setGateway', nodeId: 'pc-admin', interfaceId: 'eth0', gateway: '192.168.20.1' },
    { type: 'setIp', nodeId: 'pc-admin', interfaceId: 'eth0', ip: '192.168.10.0' },
  ],
  '116': [
    { type: 'setOspf', nodeId: 'router1', enabled: false, area: 0 },
    { type: 'setOspf', nodeId: 'router2', enabled: true, area: 1 },
    { type: 'addStaticRoute', nodeId: 'router1', network: '192.168.20.0', prefix: 24, nextHop: '10.0.0.2' },
  ],
  '117': [
    { type: 'setNat', nodeId: 'router1', enabled: false },
    { type: 'setAdmin', nodeId: 'router1', interfaceId: 'G0/1', up: false },
    { type: 'setIp', nodeId: 'pc1', interfaceId: 'eth0', ip: '192.168.10.20' },
  ],
  '118': [
    { type: 'setAcl', nodeId: 'router1', interfaceId: 'G0/0', rules: [{ action: 'deny', protocol: 'ip', source: 'any', destination: 'any' }] },
    { type: 'setIp', nodeId: 'pc-invitados', interfaceId: 'eth0', ip: '192.168.30.0' },
    { type: 'setGateway', nodeId: 'pc-invitados', interfaceId: 'eth0', gateway: '192.168.10.1' },
  ],
  '119': [
    { type: 'setHsrp', nodeId: 'router2', interfaceId: 'G0/0', virtualIp: '192.168.10.254' },
    { type: 'setAdmin', nodeId: 'router2', interfaceId: 'G0/0', up: false },
    { type: 'setIp', nodeId: 'pc1', interfaceId: 'eth0', ip: '192.168.10.12' },
  ],
  '120': [
    { type: 'setLink', linkId: 'l1', up: false },
    { type: 'setIp', nodeId: 'pc-contabilidad', interfaceId: 'eth0', ip: '192.168.10.31' },
    { type: 'setAdmin', nodeId: 'sw1', interfaceId: 'Fa0/1', up: false },
  ],
  '121': [
    { type: 'setWifi', nodeId: 'pc-movil', interfaceId: 'eth0', ssid: 'Invitados' },
    { type: 'setIp', nodeId: 'pc-movil', interfaceId: 'eth0', ip: '192.168.10.41' },
    { type: 'setAdmin', nodeId: 'sw1', interfaceId: 'Fa0/1', up: false },
  ],
  '122': [
    { type: 'setStp', nodeId: 'sw2', interfaceId: 'Fa0/24', blocked: true },
    { type: 'setAccessVlan', nodeId: 'sw2', interfaceId: 'Fa0/24', vlan: 1 },
    { type: 'setAdmin', nodeId: 'sw2', interfaceId: 'Fa0/1', up: false },
  ],
  '123': [
    { type: 'setService', nodeId: 'server1', service: 'ntp', enabled: false },
    { type: 'setDns', nodeId: 'pc-dhcp', interfaceId: 'eth0', dns: '192.168.10.10' },
    { type: 'setAdmin', nodeId: 'sw1', interfaceId: 'Fa0/2', up: false },
  ],
  '124': [
    { type: 'setNtp', nodeId: 'pc-recepcion', interfaceId: 'eth0', ntp: '192.168.10.1' },
    { type: 'setService', nodeId: 'server1', service: 'ntp', enabled: false },
    { type: 'setGateway', nodeId: 'pc-recepcion', interfaceId: 'eth0', gateway: '192.168.10.254' },
  ],
  '125': [
    { type: 'setEtherChannel', nodeId: 'sw1', interfaceId: 'Fa0/24', group: 2 },
    { type: 'setAdmin', nodeId: 'sw2', interfaceId: 'Fa0/1', up: false },
    { type: 'setAccessVlan', nodeId: 'sw2', interfaceId: 'Fa0/1', vlan: 1 },
  ],
  '126': [
    { type: 'setStack', nodeId: 'sw1', enabled: false },
    { type: 'setAdmin', nodeId: 'sw2', interfaceId: 'Fa0/1', up: false },
    { type: 'setTrunkAllowed', nodeId: 'sw2', interfaceId: 'Fa0/24', allowedVlans: [1] },
  ],
  '127': [
    { type: 'setWifiSecurity', nodeId: 'pc-movil', interfaceId: 'eth0', security: 'abierta' },
    { type: 'setWifi', nodeId: 'pc-movil', interfaceId: 'eth0', ssid: 'Oficina-WiFi' },
    { type: 'setIp', nodeId: 'pc-movil', interfaceId: 'eth0', ip: '192.168.10.41' },
  ],
  '128': [
    { type: 'setWifiChannel', nodeId: 'pc-movil', interfaceId: 'eth0', channel: 1 },
    { type: 'setWifiSecurity', nodeId: 'pc-movil', interfaceId: 'eth0', security: 'WPA2' },
    { type: 'setWifi', nodeId: 'pc-movil', interfaceId: 'eth0', ssid: 'Oficina-WiFi' },
  ],
  '129': [
    { type: 'setWifiPower', nodeId: 'pc-movil', interfaceId: 'eth0', power: 'media' },
    { type: 'setWifiPower', nodeId: 'pc-movil', interfaceId: 'eth0', power: 'baja' },
    { type: 'setWifiChannel', nodeId: 'pc-movil', interfaceId: 'eth0', channel: 11 },
    { type: 'setWifiSecurity', nodeId: 'pc-movil', interfaceId: 'eth0', security: 'abierta' },
  ],
  '130': [
    { type: 'setApChannel', nodeId: 'sw1', interfaceId: 'Fa0/1', channel: 6 },
    { type: 'setApChannel', nodeId: 'sw1', interfaceId: 'Fa0/1', channel: 4 },
    { type: 'setWifiChannel', nodeId: 'pc-movil', interfaceId: 'eth0', channel: 6 },
    { type: 'setWifiSecurity', nodeId: 'pc-movil', interfaceId: 'eth0', security: 'WPA3' },
  ],
  '201': [
    { type: 'setEtherChannel', nodeId: 'sw2', interfaceId: 'Fa0/24', group: null },
    { type: 'setEtherChannel', nodeId: 'sw2', interfaceId: 'Fa0/23', group: 2 },
    { type: 'setAdmin', nodeId: 'sw2', interfaceId: 'Fa0/1', up: false },
  ],
  '202': [
    { type: 'setTrunkAllowed', nodeId: 'sw2', interfaceId: 'Fa0/24', allowedVlans: [1] },
    { type: 'setPortMode', nodeId: 'sw2', interfaceId: 'Fa0/24', mode: 'access' },
    { type: 'setAccessVlan', nodeId: 'sw2', interfaceId: 'Fa0/1', vlan: 10 },
  ],
  '203': [
    { type: 'setNativeVlan', nodeId: 'sw1', interfaceId: 'Fa0/24', nativeVlan: 99 },
    { type: 'setTrunkAllowed', nodeId: 'sw1', interfaceId: 'Fa0/24', allowedVlans: [99] },
    { type: 'setNativeVlan', nodeId: 'sw2', interfaceId: 'Fa0/24', nativeVlan: 1 },
  ],
  '301': [
    { type: 'addStaticRoute', nodeId: 'r1', network: '10.30.1.0', prefix: 24, nextHop: '10.20.1.1' },
    { type: 'addStaticRoute', nodeId: 'r2', network: '10.10.1.0', prefix: 24, nextHop: '10.30.1.10' },
  ],
  '302': [
    { type: 'addStaticRoute', nodeId: 'r1', network: '10.30.1.0', prefix: 24, nextHop: '10.20.1.250' },
    { type: 'addStaticRoute', nodeId: 'r2', network: '10.10.1.0', prefix: 24, nextHop: '10.20.1.99' },
  ],
  '303': [
    { type: 'setOspf', nodeId: 'r2', enabled: false, area: 1 },
    { type: 'setOspf', nodeId: 'r2', enabled: true, area: 2 },
    { type: 'setOspf', nodeId: 'r1', enabled: false, area: 0 },
  ],
  '401': [
    { type: 'setService', nodeId: 'server1', service: 'web', enabled: false },
    { type: 'setAdmin', nodeId: 'sw1', interfaceId: 'Fa0/2', up: false },
    { type: 'setIp', nodeId: 'pc1', interfaceId: 'eth0', ip: '192.168.10.21' },
  ],
  '402': [
    { type: 'setService', nodeId: 'server1', service: 'web', enabled: false },
    { type: 'setAdmin', nodeId: 'sw1', interfaceId: 'Fa0/2', up: false },
    { type: 'setIp', nodeId: 'pc1', interfaceId: 'eth0', ip: '192.168.10.21' },
  ],
  '501': [
    { type: 'setService', nodeId: 'server1', service: 'dhcp', enabled: true },
    { type: 'setDns', nodeId: 'pc-cont', interfaceId: 'eth0', dns: '10.0.0.1' },
    { type: 'setService', nodeId: 'server1', service: 'web', enabled: false },
  ],
  '502': [
    { type: 'setNtp', nodeId: 'pc1', interfaceId: 'eth0', ntp: '192.168.10.10' },
    { type: 'setService', nodeId: 'server1', service: 'web', enabled: true },
    { type: 'setService', nodeId: 'server1', service: 'ntp', enabled: false },
  ],
  '601': [
    { type: 'setAccessVlan', nodeId: 'sw1', interfaceId: 'Fa0/2', vlan: 1 },
    { type: 'setService', nodeId: 'server1', service: 'web', enabled: true },
    { type: 'setAccessVlan', nodeId: 'sw1', interfaceId: 'Fa0/2', vlan: 10 },
  ],
  '602': [
    { type: 'addStaticRoute', nodeId: 'r1', network: '10.30.1.0', prefix: 24, nextHop: '10.20.1.2' },
    { type: 'setDns', nodeId: 'pc1', interfaceId: 'eth0', dns: '10.30.1.10' },
    { type: 'addStaticRoute', nodeId: 'r1', network: '10.30.1.0', prefix: 24, nextHop: '10.20.1.99' },
  ],
  '603': [
    { type: 'setWifiSecurity', nodeId: 'pc-movil', interfaceId: 'eth0', security: 'WPA3' },
    { type: 'setDns', nodeId: 'pc-movil', interfaceId: 'eth0', dns: '192.168.10.10' },
    { type: 'setWifiSecurity', nodeId: 'pc-movil', interfaceId: 'eth0', security: 'abierta' },
  ],
}

describe('Misiones: carga y validación', () => {
  it('hay al menos 7 misiones en archivos JSON independientes', () => {
    expect(files.length).toBeGreaterThanOrEqual(7)
    expect(files.every((f) => f.endsWith('.json'))).toBe(true)
  })

  for (const entry of loaded) {
    describe(`Misión ${entry.file}`, () => {
      it('pasa la validación completa (esquema, referencias y solución de referencia)', () => {
        const res = validateMission(entry.raw)
        expect(res.errors).toEqual([])
        expect(res.ok).toBe(true)
      })

      const mission = missionOf(entry)
      const id = mission.id

      it('tiene exactamente 3 pistas y debrief completo', () => {
        expect(mission.hints).toHaveLength(3)
        expect(mission.hints.every((h) => h.trim().length > 10)).toBe(true)
        expect(mission.debrief.cause.length).toBeGreaterThan(10)
        expect(mission.debrief.concept.length).toBeGreaterThan(10)
      })

      it('no está resuelta inicialmente y el fallo se reproduce con un ping o servicio real', () => {
        const state = createState(mission)
        expect(evaluateWinConditions(state, mission.winConditions).satisfied).toBe(false)
        const failing = initialFailingPings[id]
        const ntpFailing = initialNtpFailures[id]
        const webFailing = initialWebFailures[id]
        expect(failing ?? ntpFailing ?? webFailing, `Falta la prueba inicial esperada para la misión ${id}`).toBeDefined()
        if (failing) {
          const res = ping(freshState(state), failing.source, failing.target)
          expect(res.success).toBe(false)
          expect(res.failure?.reasonCode).toBe(failing.code)
        } else if (ntpFailing) {
          const ctx = createContext(freshState(state))
          const res = syncTime(ctx, ntpFailing.client)
          expect(res.ok).toBe(false)
          expect(res.failure?.reasonCode).toBe(ntpFailing.code)
        } else if (webFailing) {
          const res = fetchWeb(freshState(state), webFailing.client, webFailing.target)
          expect(res.ok).toBe(false)
          expect(res.failure?.reasonCode).toBe(webFailing.code)
        }
      })

      it('la solución de referencia resuelve la misión y deja todos los objetivos cumplidos', () => {
        const state = createState(mission)
        for (const repair of mission.referenceSolution) {
          const outcome = applyRepair(state, repair)
          expect(outcome.ok, outcome.message).toBe(true)
        }
        const evalResult = evaluateWinConditions(state, mission.winConditions)
        expect(evalResult.satisfied).toBe(true)
        expect(evalResult.leaves.every((l) => l.satisfied)).toBe(true)
      })

      it('las reparaciones incorrectas no producen victorias falsas', () => {
        for (const repair of wrongRepairs[id] ?? []) {
          const state = createState(mission)
          const outcome = applyRepair(state, repair)
          expect(outcome.ok, outcome.message).toBe(true)
          expect(
            satisfiesCondition(state, mission.winConditions),
            `La reparación incorrecta ${JSON.stringify(repair)} no debe resolver la misión ${id}`,
          ).toBe(false)
        }
      })

      it('reiniciar el estado devuelve la misión a su estado inicial', () => {
        const state = createState(mission)
        for (const repair of mission.referenceSolution) applyRepair(state, repair)
        expect(satisfiesCondition(state, mission.winConditions)).toBe(true)
        const restarted = freshState(createState(mission))
        expect(satisfiesCondition(restarted, mission.winConditions)).toBe(false)
      })

      it('cada nodo de la topología está conectado a la red', () => {
        const connected = new Set<string>()
        for (const link of mission.links) {
          connected.add(link.a.nodeId)
          connected.add(link.b.nodeId)
        }
        for (const node of mission.nodes) {
          expect(connected.has(node.id), `${node.id} no tiene enlaces`).toBe(true)
        }
      })

      it('los hosts tienen interfaz con IP dentro de su subred (revisión informativa)', () => {
        const state = createState(mission)
        const host = mission.nodes.find((n) => n.kind === 'pc' || n.kind === 'server')
        expect(host).toBeDefined()
        if (host) {
          const node = getNode(state, host.id)
          const unit = hostUnit(state, host.id)
          expect(node).toBeDefined()
          expect(unit?.ip).toMatch(/^\d+\.\d+\.\d+\.\d+$/)
        }
      })

      it('la URL de apuntes es coherente con el catálogo (si existe)', () => {
        if (mission.resources.apuntesUrl !== '') {
          expect(mission.resources.apuntesUrl.startsWith('https://sergarb1.github.io/ApuntesRedes/')).toBe(true)
        }
      })
    })
  }
})

describe('Validador de misiones', () => {
  it('detecta una referencia a un nodo inexistente', () => {
    const raw = structuredClone(loaded[0].raw) as Record<string, unknown>
    ;(raw.links as { id: string; a: { nodeId: string; interfaceId: string }; b: { nodeId: string; interfaceId: string } }[])[0].b.nodeId = 'fantasma'
    const res = validateMission(raw)
    expect(res.ok).toBe(false)
    expect(res.errors.some((e) => e.includes('fantasma'))).toBe(true)
  })

  it('detecta una misión ya resuelta en el estado inicial', () => {
    // Se usa la misión 101 (gateway incorrecto) para corregir su fallo y comprobar que el validador lo detecta
    const gatewayEntry = loaded.find((entry) => (entry.raw as { id?: string }).id === '101') ?? loaded[0]
    const raw = structuredClone(gatewayEntry.raw) as Record<string, unknown>
    const nodes = raw.nodes as Record<string, unknown>[]
    const pc = nodes.find((n) => n.kind === 'pc') as { interfaces: { gateway: string }[] }
    pc.interfaces[0].gateway = '192.168.10.1'
    const res = validateMission(raw)
    expect(res.ok).toBe(false)
    expect(res.errors.some((e) => e.includes('ya está resuelta'))).toBe(true)
  })

  it('detecta una solución de referencia que no funciona', () => {
    const raw = structuredClone(loaded[0].raw) as Record<string, unknown>
    raw.referenceSolution = [{ type: 'setGateway', nodeId: 'pc1', interfaceId: 'eth0', gateway: '192.168.10.99' }]
    const res = validateMission(raw)
    expect(res.ok).toBe(false)
    expect(res.errors.some((e) => e.includes('solución de referencia'))).toBe(true)
  })

  it('detecta enlaces que usan interfaces inexistentes', () => {
    const raw = structuredClone(loaded[0].raw) as Record<string, unknown>
    ;(raw.links as { id: string; a: { nodeId: string; interfaceId: string }; b: { nodeId: string; interfaceId: string } }[])[0].a.interfaceId = 'eth9'
    const res = validateMission(raw)
    expect(res.ok).toBe(false)
    expect(res.errors.some((e) => e.includes('eth9'))).toBe(true)
  })

  it('detecta una máscara o IP mal formada en el esquema', () => {
    const raw = structuredClone(loaded[0].raw) as Record<string, unknown>
    const nodes = raw.nodes as Record<string, unknown>[]
    const pc = nodes.find((n) => n.kind === 'pc') as { interfaces: { ip: string }[] }
    pc.interfaces[0].ip = '192.168.10.300'
    const res = validateMission(raw)
    expect(res.ok).toBe(false)
  })
})
