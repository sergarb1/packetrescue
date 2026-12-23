export interface Segment {
  text: string
  cls: string
}

const TOKEN_RE =
  /(\b\d{1,3}(?:\.\d{1,3}){3}(?:\/\d{1,2})?\b)|(\b(?:[0-9A-Fa-f]{2}:){5}[0-9A-Fa-f]{2}\b)|(\b(?:Fa\d+\/\d+|G\d+\/\d+(?:\.\d+)?|eth\d+)\b)|(\bVLAN\s+\d+\b)/g

/** Resaltado de IPs, CIDR, MAC, interfaces y VLAN en la consola de solo lectura. */
export function highlightLine(line: string): Segment[] {
  const segments: Segment[] = []
  let lastIndex = 0
  TOKEN_RE.lastIndex = 0
  let match: RegExpExecArray | null
  while ((match = TOKEN_RE.exec(line)) !== null) {
    if (match.index > lastIndex) {
      segments.push({ text: line.slice(lastIndex, match.index), cls: '' })
    }
    let cls = 'text-accent'
    if (match[2]) cls = 'text-srv'
    else if (match[3]) cls = 'text-emerald-300'
    else if (match[4]) cls = 'text-warn'
    segments.push({ text: match[0], cls })
    lastIndex = match.index + match[0].length
  }
  if (lastIndex < line.length) segments.push({ text: line.slice(lastIndex), cls: '' })
  if (segments.length === 0) segments.push({ text: line, cls: '' })
  return segments
}

const ERROR_RE = /(ERROR|fallido|sin respuesta|no tiene|no pertenece|no es alcanzable|desactivada|Conflicto|no puede|se descarta|expirado|Bucle|no existe|NXDOMAIN|no responde|no es una dirección)/i

/** Color de la línea completa según su significado. */
export function lineTone(line: string): string {
  const trimmed = line.trim()
  if (trimmed.startsWith('$')) return 'text-slate-300'
  if (trimmed.startsWith('OK')) return 'text-green-300'
  if (trimmed.startsWith('ERROR') || trimmed.startsWith('!') || ERROR_RE.test(trimmed)) return 'text-red-300'
  if (trimmed.startsWith('AVISO')) return 'text-amber-300'
  if (trimmed.startsWith('··')) return 'text-slate-200'
  return 'text-slate-300'
}
