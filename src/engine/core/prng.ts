/**
 * Generador pseudoaleatorio determinista con semilla (mulberry32).
 * Se usa para variantes de misión: la misma semilla produce siempre el mismo resultado.
 */
export function createPrng(seed: number): () => number {
  let state = (seed >>> 0) || 1
  return () => {
    state = (state + 0x6d2b79f5) >>> 0
    let t = state
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

/** Convierte una semilla (número o texto) en un entero sin signo de 32 bits. */
export function normalizeSeed(seed: number | string): number {
  if (typeof seed === 'number' && Number.isFinite(seed)) return Math.abs(Math.trunc(seed)) >>> 0
  const text = String(seed)
  let hash = 2166136261
  for (let i = 0; i < text.length; i++) {
    hash ^= text.charCodeAt(i)
    hash = Math.imul(hash, 16777619) >>> 0
  }
  return hash >>> 0
}

export function randomInt(prng: () => number, min: number, max: number): number {
  return min + Math.floor(prng() * (max - min + 1))
}

export function pick<T>(prng: () => number, items: readonly T[]): T {
  return items[Math.floor(prng() * items.length) % items.length]
}

export function shuffle<T>(prng: () => number, items: readonly T[]): T[] {
  const copy = [...items]
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(prng() * (i + 1))
    const tmp = copy[i]
    copy[i] = copy[j]
    copy[j] = tmp
  }
  return copy
}
