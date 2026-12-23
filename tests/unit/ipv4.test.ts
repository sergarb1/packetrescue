import { describe, expect, it } from 'vitest'
import {
  allocateVlsm,
  broadcastOf,
  firstHostOf,
  intToIpv4,
  ipv4ToInt,
  isBroadcastAddress,
  isHostAddress,
  isNetworkAddress,
  isValidIpv4,
  lastHostOf,
  maskToPrefix,
  networkOf,
  prefixForHosts,
  prefixToMask,
  sameSubnet,
  subnetInfo,
  subnetsOverlap,
  usableHosts,
  validateGateway,
} from '../../src/engine/addressing/ipv4'

describe('IPv4: conversiones', () => {
  it('convierte IPv4 a entero sin signo y viceversa', () => {
    expect(ipv4ToInt('0.0.0.0')).toBe(0)
    expect(ipv4ToInt('255.255.255.255')).toBe(4294967295)
    expect(ipv4ToInt('192.168.10.25')).toBe(3232238105)
    expect(intToIpv4(3232238105)).toBe('192.168.10.25')
    expect(intToIpv4(ipv4ToInt('128.0.0.1'))).toBe('128.0.0.1')
    expect(intToIpv4(ipv4ToInt('203.0.113.255'))).toBe('203.0.113.255')
  })

  it('rechaza direcciones no válidas', () => {
    expect(isValidIpv4('192.168.1.256')).toBe(false)
    expect(isValidIpv4('192.168.1')).toBe(false)
    expect(isValidIpv4('192.168.01.1')).toBe(false)
    expect(isValidIpv4('192.168.1.1 ')).toBe(true)
    expect(() => ipv4ToInt('999.1.1.1')).toThrow()
  })
})

describe('IPv4: máscaras y CIDR', () => {
  it('convierte prefijos y máscaras', () => {
    expect(prefixToMask(24)).toBe('255.255.255.0')
    expect(prefixToMask(26)).toBe('255.255.255.192')
    expect(prefixToMask(0)).toBe('0.0.0.0')
    expect(prefixToMask(32)).toBe('255.255.255.255')
    expect(prefixToMask(25)).toBe('255.255.255.128')
    for (let p = 0; p <= 32; p++) {
      expect(maskToPrefix(prefixToMask(p))).toBe(p)
    }
    expect(maskToPrefix('255.255.255.192')).toBe(26)
    expect(maskToPrefix('255.0.255.0')).toBeNull()
    expect(maskToPrefix('255.255.255.1')).toBeNull()
    expect(maskToPrefix('no-es-mascara')).toBeNull()
  })

  it('calcula red, difusión, primer y último host (/26)', () => {
    expect(networkOf('192.168.1.70', 26)).toBe('192.168.1.64')
    expect(broadcastOf('192.168.1.70', 26)).toBe('192.168.1.127')
    expect(firstHostOf('192.168.1.70', 26)).toBe('192.168.1.65')
    expect(lastHostOf('192.168.1.70', 26)).toBe('192.168.1.126')
    expect(usableHosts(26)).toBe(62)
    expect(subnetInfo('192.168.1.70', 26).total).toBe(64)
  })

  it('trata /31 y /32 como casos especiales', () => {
    expect(usableHosts(31)).toBe(2)
    expect(usableHosts(32)).toBe(1)
    expect(isNetworkAddress('10.0.0.0', 31)).toBe(false)
    expect(isBroadcastAddress('10.0.0.1', 31)).toBe(false)
    expect(broadcastOf('10.0.0.0', 31)).toBe('10.0.0.0')
    expect(firstHostOf('10.0.0.0', 31)).toBe('10.0.0.0')
    expect(lastHostOf('10.0.0.0', 31)).toBe('10.0.0.1')
    expect(isHostAddress('10.0.0.0', 31)).toBe(true)
    expect(isHostAddress('10.0.0.1', 31)).toBe(true)
    expect(isHostAddress('10.0.0.0', 32)).toBe(true)
    expect(firstHostOf('10.0.0.7', 32)).toBe('10.0.0.7')
    expect(lastHostOf('10.0.0.7', 32)).toBe('10.0.0.7')
    expect(isHostAddress('192.168.1.64', 26)).toBe(false)
    expect(isHostAddress('192.168.1.127', 26)).toBe(false)
    expect(isHostAddress('192.168.1.65', 26)).toBe(true)
  })
})

describe('IPv4: subredes, solapamientos y gateway', () => {
  it('compara pertenencia a subred', () => {
    expect(sameSubnet('192.168.1.70', '192.168.1.1', 25)).toBe(true)
    expect(sameSubnet('192.168.1.70', '192.168.1.1', 26)).toBe(false)
    expect(sameSubnet('192.168.1.70', '192.168.1.20', 26)).toBe(false)
  })

  it('detecta solapamientos', () => {
    expect(subnetsOverlap({ ip: '10.0.0.0', prefix: 24 }, { ip: '10.0.0.128', prefix: 25 })).toBe(true)
    expect(subnetsOverlap({ ip: '10.0.0.0', prefix: 25 }, { ip: '10.0.0.128', prefix: 25 })).toBe(false)
    expect(subnetsOverlap({ ip: '10.0.0.0', prefix: 16 }, { ip: '10.0.5.0', prefix: 24 })).toBe(true)
  })

  it('valida puertas de enlace', () => {
    expect(validateGateway('192.168.10.25', 24, '192.168.10.1')).toEqual({ valid: true })
    expect(validateGateway('192.168.1.70', 26, '192.168.1.1')).toEqual({ valid: false, reason: 'outside-subnet' })
    expect(validateGateway('192.168.1.10', 24, '192.168.1.10')).toEqual({ valid: false, reason: 'is-self' })
    expect(validateGateway('192.168.1.10', 24, '192.168.1.255')).toEqual({ valid: false, reason: 'not-host' })
    expect(validateGateway('192.168.1.10', 24, '192.168.1.0')).toEqual({ valid: false, reason: 'not-host' })
    expect(validateGateway('192.168.1.10', 24, '300.1.1.1')).toEqual({ valid: false, reason: 'invalid' })
  })
})

describe('VLSM', () => {
  it('elige el prefijo mínimo que admite los hosts', () => {
    expect(prefixForHosts(1)).toBe(32)
    expect(prefixForHosts(2)).toBe(31)
    expect(prefixForHosts(6)).toBe(29)
    expect(prefixForHosts(12)).toBe(28)
    expect(prefixForHosts(25)).toBe(27)
    expect(prefixForHosts(50)).toBe(26)
  })

  it('reparte bloques sin solapamiento y en orden de tamaño', () => {
    const result = allocateVlsm('172.16.0.0', 24, [
      { name: 'Administración', hosts: 50 },
      { name: 'Ventas', hosts: 25 },
      { name: 'Soporte', hosts: 12 },
      { name: 'Servidores', hosts: 6 },
    ])
    expect(result.map((r) => `${r.name}:${r.network}/${r.prefix}`)).toEqual([
      'Administración:172.16.0.0/26',
      'Ventas:172.16.0.64/27',
      'Soporte:172.16.0.96/28',
      'Servidores:172.16.0.112/29',
    ])
    for (let i = 0; i < result.length; i++) {
      for (let j = i + 1; j < result.length; j++) {
        expect(subnetsOverlap({ ip: result[i].network, prefix: result[i].prefix }, { ip: result[j].network, prefix: result[j].prefix })).toBe(false)
      }
    }
    expect(usableHosts(26)).toBeGreaterThanOrEqual(50)
    expect(usableHosts(29)).toBeGreaterThanOrEqual(6)
  })

  it('falla si no cabe en el bloque', () => {
    expect(() =>
      allocateVlsm('192.168.0.0', 24, [
        { name: 'A', hosts: 100 },
        { name: 'B', hosts: 100 },
        { name: 'C', hosts: 100 },
      ]),
    ).toThrow()
  })
})
