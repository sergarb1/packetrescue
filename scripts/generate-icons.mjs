/**
 * Genera los iconos PNG de la PWA sin dependencias externas (solo Node + zlib).
 * Uso: npm run generate:icons
 */
import { deflateSync } from 'node:zlib'
import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

const CRC_TABLE = (() => {
  const table = new Uint32Array(256)
  for (let n = 0; n < 256; n++) {
    let c = n
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1
    table[n] = c >>> 0
  }
  return table
})()

function crc32(buf) {
  let c = 0xffffffff
  for (let i = 0; i < buf.length; i++) c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8)
  return (c ^ 0xffffffff) >>> 0
}

function pngChunk(type, data) {
  const len = Buffer.alloc(4)
  len.writeUInt32BE(data.length, 0)
  const typeBuf = Buffer.from(type, 'ascii')
  const crc = Buffer.alloc(4)
  crc.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0)
  return Buffer.concat([len, typeBuf, data, crc])
}

function encodePng(width, height, rgba) {
  const signature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])
  const ihdr = Buffer.alloc(13)
  ihdr.writeUInt32BE(width, 0)
  ihdr.writeUInt32BE(height, 4)
  ihdr[8] = 8
  ihdr[9] = 6
  const stride = width * 4
  const raw = Buffer.alloc((stride + 1) * height)
  for (let y = 0; y < height; y++) {
    raw[y * (stride + 1)] = 0
    rgba.copy(raw, y * (stride + 1) + 1, y * stride, (y + 1) * stride)
  }
  const idat = deflateSync(raw, { level: 9 })
  return Buffer.concat([signature, pngChunk('IHDR', ihdr), pngChunk('IDAT', idat), pngChunk('IEND', Buffer.alloc(0))])
}

const BG = [16, 24, 39]
const PANEL = [30, 41, 59]
const ACCENT = [56, 189, 248]
const ACCENT_LIGHT = [125, 211, 252]
const WHITE = [255, 255, 255]
const OK = [34, 197, 94]
const SRV = [167, 139, 250]
const WARN = [245, 158, 11]

function mix(a, b, t) {
  return [
    Math.round(a[0] + (b[0] - a[0]) * t),
    Math.round(a[1] + (b[1] - a[1]) * t),
    Math.round(a[2] + (b[2] - a[2]) * t),
  ]
}

function drawIcon(size, contentScale = 1) {
  const buf = Buffer.alloc(size * size * 4)
  const c = size / 2
  const k = contentScale
  const ringR = size * 0.33 * k
  const ringW = size * 0.03
  const satR = size * 0.05 * k
  const dia = size * 0.17 * k
  const core = size * 0.07 * k
  const satellites = [
    [0, OK],
    [Math.PI, SRV],
    [-Math.PI / 2, WARN],
  ]
  const S = 4
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      let r = 0
      let g = 0
      let b = 0
      for (let sy = 0; sy < S; sy++) {
        for (let sx = 0; sx < S; sx++) {
          const px = x + (sx + 0.5) / S
          const py = y + (sy + 0.5) / S
          const dx = px - c
          const dy = py - c
          const d = Math.hypot(dx, dy)
          const distCenter = Math.min(1, Math.hypot(px / size - 0.5, py / size - 0.5) / 0.7)
          let col = mix(BG, PANEL, 0.45 * (1 - distCenter))
          if (Math.abs(d - ringR) < ringW) col = mix(col, ACCENT, 0.6)
          for (const [angle, color] of satellites) {
            const nx = Math.cos(angle) * ringR
            const ny = Math.sin(angle) * ringR
            if (Math.hypot(dx - nx, dy - ny) < satR) col = color
          }
          const manhattan = Math.abs(dx) + Math.abs(dy)
          if (manhattan < dia) col = mix(ACCENT, ACCENT_LIGHT, 0.35)
          if (manhattan < core) col = WHITE
          r += col[0]
          g += col[1]
          b += col[2]
        }
      }
      const n = S * S
      const i = (y * size + x) * 4
      buf[i] = Math.round(r / n)
      buf[i + 1] = Math.round(g / n)
      buf[i + 2] = Math.round(b / n)
      buf[i + 3] = 255
    }
  }
  return buf
}

const outDir = join(process.cwd(), 'public', 'icons')
mkdirSync(outDir, { recursive: true })
const icons = [
  { size: 180, file: 'icon-180.png', scale: 1 },
  { size: 192, file: 'icon-192.png', scale: 1 },
  { size: 512, file: 'icon-512.png', scale: 1 },
  // Maskable: el contenido queda dentro de la zona segura central (80 %).
  { size: 512, file: 'icon-maskable-512.png', scale: 0.72 },
]
for (const icon of icons) {
  const png = encodePng(icon.size, icon.size, drawIcon(icon.size, icon.scale))
  const target = join(outDir, icon.file)
  writeFileSync(target, png)
  console.log(`Generado ${target} (${png.length} bytes)`)
}
