/**
 * Operaciones IPv4 reales (sin dependencias, sin enteros con signo).
 * Todas las direcciones se tratan como enteros sin signo de 32 bits (>>> 0).
 */

const IPV4_RE = /^(25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)(\.(25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)){3}$/

export function isValidIpv4(value: string): boolean {
  return IPV4_RE.test(value.trim())
}

export function isValidPrefix(prefix: number): boolean {
  return Number.isInteger(prefix) && prefix >= 0 && prefix <= 32
}

export function ipv4ToInt(ip: string): number {
  if (!isValidIpv4(ip)) {
    throw new Error(`Dirección IPv4 no válida: ${ip}`)
  }
  const [a, b, c, d] = ip.trim().split('.').map(Number)
  return (a * 0x1000000 + b * 0x10000 + c * 0x100 + d) >>> 0
}

export function intToIpv4(value: number): string {
  const n = value >>> 0
  return [(n >>> 24) & 255, (n >>> 16) & 255, (n >>> 8) & 255, n & 255].join('.')
}

export function prefixToMaskInt(prefix: number): number {
  if (!isValidPrefix(prefix)) {
    throw new Error(`Prefijo no válido: ${prefix}`)
  }
  if (prefix === 0) return 0
  return (0xffffffff << (32 - prefix)) >>> 0
}

export function prefixToMask(prefix: number): string {
  return intToIpv4(prefixToMaskInt(prefix))
}

/** Devuelve el prefijo CIDR de una máscara decimal, o null si la máscara no es contigua. */
export function maskToPrefix(mask: string): number | null {
  if (!isValidIpv4(mask)) return null
  const m = ipv4ToInt(mask)
  const inverted = ~m >>> 0
  // En una máscara válida los ceros son contiguos por la derecha: inverted es 2^n - 1 (o 0).
  if ((inverted & ((inverted + 1) >>> 0)) !== 0) return null
  let ones = 0
  let x = m
  while (x !== 0) {
    ones += x & 1
    x = x >>> 1
  }
  return ones
}

export function networkAddressInt(ip: string, prefix: number): number {
  return (ipv4ToInt(ip) & prefixToMaskInt(prefix)) >>> 0
}

export function broadcastAddressInt(ip: string, prefix: number): number {
  if (prefix >= 31) {
    // /31 (RFC 3021) y /32 no tienen dirección de broadcast
    return networkAddressInt(ip, prefix)
  }
  const mask = prefixToMaskInt(prefix)
  return (networkAddressInt(ip, prefix) | (~mask >>> 0)) >>> 0
}

export function networkOf(ip: string, prefix: number): string {
  return intToIpv4(networkAddressInt(ip, prefix))
}

export function broadcastOf(ip: string, prefix: number): string {
  return intToIpv4(broadcastAddressInt(ip, prefix))
}

export function firstHostOf(ip: string, prefix: number): string {
  const net = networkAddressInt(ip, prefix)
  if (prefix === 32) return intToIpv4(net)
  if (prefix === 31) return intToIpv4(net)
  return intToIpv4(net + 1)
}

export function lastHostOf(ip: string, prefix: number): string {
  const net = networkAddressInt(ip, prefix)
  if (prefix === 32) return intToIpv4(net)
  if (prefix === 31) return intToIpv4(net + 1)
  return intToIpv4(net + (2 ** (32 - prefix) - 1) - 1)
}

export function totalAddresses(prefix: number): number {
  return 2 ** (32 - prefix)
}

/** Direcciones asignables a hosts. /31 → 2 (RFC 3021), /32 → 1. */
export function usableHosts(prefix: number): number {
  if (prefix === 32) return 1
  if (prefix === 31) return 2
  return 2 ** (32 - prefix) - 2
}

export function sameSubnet(a: string, b: string, prefix: number): boolean {
  return networkAddressInt(a, prefix) === networkAddressInt(b, prefix)
}

export function isNetworkAddress(ip: string, prefix: number): boolean {
  if (prefix >= 31) return false
  return ipv4ToInt(ip) === networkAddressInt(ip, prefix)
}

export function isBroadcastAddress(ip: string, prefix: number): boolean {
  if (prefix >= 31) return false
  return ipv4ToInt(ip) === broadcastAddressInt(ip, prefix)
}

/** Indica si la dirección puede usarse como host en una subred convencional (/0..-/30) o especial (/31, /32). */
export function isHostAddress(ip: string, prefix: number): boolean {
  if (!isValidIpv4(ip)) return false
  if (prefix >= 31) return true
  return !isNetworkAddress(ip, prefix) && !isBroadcastAddress(ip, prefix)
}

export interface SubnetInfo {
  network: string
  broadcast: string
  prefix: number
  mask: string
  firstHost: string
  lastHost: string
  total: number
  usable: number
}

export function subnetInfo(ip: string, prefix: number): SubnetInfo {
  return {
    network: networkOf(ip, prefix),
    broadcast: broadcastOf(ip, prefix),
    prefix,
    mask: prefixToMask(prefix),
    firstHost: firstHostOf(ip, prefix),
    lastHost: lastHostOf(ip, prefix),
    total: totalAddresses(prefix),
    usable: usableHosts(prefix),
  }
}

export interface SubnetRef {
  ip: string
  prefix: number
}

export function subnetsOverlap(a: SubnetRef, b: SubnetRef): boolean {
  const aStart = networkAddressInt(a.ip, a.prefix)
  const aEnd = broadcastAddressInt(a.ip, a.prefix)
  const bStart = networkAddressInt(b.ip, b.prefix)
  const bEnd = broadcastAddressInt(b.ip, b.prefix)
  return aStart <= bEnd && bStart <= aEnd
}

export type GatewayValidation =
  | { valid: true }
  | { valid: false; reason: 'invalid' | 'outside-subnet' | 'is-self' | 'not-host' }

/** Valida que una puerta de enlace sea utilizable por un host con ip/prefix. */
export function validateGateway(ip: string, prefix: number, gateway: string): GatewayValidation {
  if (!isValidIpv4(gateway)) return { valid: false, reason: 'invalid' }
  if (!sameSubnet(ip, gateway, prefix)) return { valid: false, reason: 'outside-subnet' }
  if (ip === gateway) return { valid: false, reason: 'is-self' }
  if (!isHostAddress(gateway, prefix)) return { valid: false, reason: 'not-host' }
  return { valid: true }
}

export interface VlsmRequirement {
  name: string
  hosts: number
}

export interface VlsmAllocation {
  name: string
  hosts: number
  network: string
  prefix: number
  mask: string
  firstHost: string
  lastHost: string
  broadcast: string
}

/** Prefijo más específico (subred más pequeña) que admite al menos `hosts` hosts utilizables. */
export function prefixForHosts(hosts: number): number {
  if (hosts <= 0) throw new Error('El número de hosts debe ser positivo')
  for (let p = 32; p >= 0; p--) {
    if (usableHosts(p) >= hosts) return p
  }
  throw new Error('Bloque demasiado grande')
}

/**
 * Reparto VLSM determinista: ordena por tamaño decreciente y asigna bloques alineados
 * dentro del bloque indicado. Lanza un error si no cabe.
 */
export function allocateVlsm(blockIp: string, blockPrefix: number, requirements: VlsmRequirement[]): VlsmAllocation[] {
  if (!isHostAddress(blockIp, blockPrefix) && networkAddressInt(blockIp, blockPrefix) !== ipv4ToInt(blockIp)) {
    throw new Error('El bloque debe empezar por una dirección de red')
  }
  const blockStart = networkAddressInt(blockIp, blockPrefix)
  const blockEnd = broadcastAddressInt(blockIp, blockPrefix)
  const ordered = requirements
    .map((r, index) => ({ ...r, index }))
    .sort((a, b) => b.hosts - a.hosts || a.index - b.index)

  let cursor = blockStart
  const result: VlsmAllocation[] = []
  for (const req of ordered) {
    const prefix = prefixForHosts(req.hosts)
    const size = totalAddresses(prefix)
    // Alinear el cursor al tamaño del bloque
    const aligned = Math.ceil(cursor / size) * size
    if (aligned + size - 1 > blockEnd) {
      throw new Error(`No hay espacio en el bloque para ${req.name} (${req.hosts} hosts)`)
    }
    const network = aligned
    const broadcast = aligned + size - 1
    result.push({
      name: req.name,
      hosts: req.hosts,
      network: intToIpv4(network),
      prefix,
      mask: prefixToMask(prefix),
      firstHost: intToIpv4(prefix >= 31 ? network : network + 1),
      lastHost: intToIpv4(prefix >= 31 ? broadcast : broadcast - 1),
      broadcast: intToIpv4(broadcast),
    })
    cursor = broadcast + 1
  }
  return result.map((r) => result.find((x) => x.name === r.name) ?? r).sort((a, b) => requirements.findIndex((q) => q.name === a.name) - requirements.findIndex((q) => q.name === b.name))
}
