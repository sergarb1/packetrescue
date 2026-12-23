import { ipv4ToInt, isValidIpv4, networkOf, subnetInfo, type SubnetInfo } from './ipv4'

export type ParseResult = { ok: true; info: SubnetInfo } | { ok: false }

/** Interpreta "ip/prefix" o "ip mask decimal" y devuelve la información de subred. */
export function parse(value: string): ParseResult {
  const text = value.trim()
  const [ipPart, maskPart] = text.split('/')
  if (!isValidIpv4(ipPart)) return { ok: false }
  if (maskPart === undefined) return { ok: true, info: subnetInfo(ipPart, 32) }
  const prefix = Number(maskPart)
  if (!Number.isInteger(prefix) || prefix < 0 || prefix > 32) return { ok: false }
  return { ok: true, info: subnetInfo(ipPart, prefix) }
}

export function sortIps(ips: string[]): string[] {
  return [...ips].sort((a, b) => {
    if (!isValidIpv4(a) || !isValidIpv4(b)) return a.localeCompare(b)
    return ipv4ToInt(a) - ipv4ToInt(b)
  })
}

export { networkOf }
