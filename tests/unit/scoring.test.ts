import { describe, expect, it } from 'vitest'
import { computeStars, computeXp, rankForXp } from '../../src/engine/scoring/scoring'
import { buildFeedback } from '../../src/engine/scoring/feedback'
import { createPrng, normalizeSeed, pick, shuffle } from '../../src/engine/core/prng'

const rules = { threeStarsMaxMoves: 2, twoStarsMaxMoves: 5, hintPenalty: 1, xpBase: 120 }

describe('Puntuación', () => {
  it('calcula estrellas según movimientos y pistas', () => {
    expect(computeStars(rules, { moves: 1, hintsUsed: 0 })).toBe(3)
    expect(computeStars(rules, { moves: 2, hintsUsed: 0 })).toBe(3)
    expect(computeStars(rules, { moves: 3, hintsUsed: 0 })).toBe(2)
    expect(computeStars(rules, { moves: 5, hintsUsed: 0 })).toBe(2)
    expect(computeStars(rules, { moves: 6, hintsUsed: 0 })).toBe(1)
    // Una pista impide las 3 estrellas
    expect(computeStars(rules, { moves: 1, hintsUsed: 1 })).toBe(2)
    expect(computeStars(rules, { moves: 4, hintsUsed: 1 })).toBe(2)
    expect(computeStars(rules, { moves: 5, hintsUsed: 1 })).toBe(1)
  })

  it('calcula XP y rangos', () => {
    expect(computeXp(rules, 3)).toBe(120)
    expect(computeXp(rules, 2)).toBe(96)
    expect(computeXp(rules, 1)).toBe(72)
    expect(rankForXp(0).current.name).toBe('Técnico en prácticas')
    expect(rankForXp(350).current.name).toBe('Técnico de soporte')
    expect(rankForXp(1_000_000).next).toBeNull()
  })
})

describe('Feedback basado en reglas', () => {
  it('no devuelve nada sin señales', () => {
    expect(buildFeedback({ repairs: [], diagnosticsRun: 0, brokenObjectives: [] })).toBeNull()
  })
  it('avisa si se modifica sin diagnosticar', () => {
    const msg = buildFeedback({
      repairs: [
        { type: 'setPrefix', nodeId: 'a', interfaceId: 'eth0', prefix: 24 },
        { type: 'setPrefix', nodeId: 'a', interfaceId: 'eth0', prefix: 26 },
        { type: 'setPrefix', nodeId: 'a', interfaceId: 'eth0', prefix: 27 },
      ],
      diagnosticsRun: 0,
      brokenObjectives: [],
    })
    expect(msg).toContain('Antes de seguir')
  })
  it('avisa si se rompe algo que funcionaba', () => {
    const msg = buildFeedback({ repairs: [], diagnosticsRun: 2, brokenObjectives: ['Hay conectividad entre PC-Admin y SRV'] })
    expect(msg).toContain('interrumpido')
  })
  it('avisa de cambios repetidos de máscara', () => {
    const msg = buildFeedback({
      repairs: [
        { type: 'setPrefix', nodeId: 'a', interfaceId: 'eth0', prefix: 24 },
        { type: 'setPrefix', nodeId: 'a', interfaceId: 'eth0', prefix: 25 },
        { type: 'setPrefix', nodeId: 'a', interfaceId: 'eth0', prefix: 26 },
      ],
      diagnosticsRun: 2,
      brokenObjectives: [],
    })
    expect(msg).toContain('máscara')
  })
})

describe('PRNG con semilla', () => {
  it('es determinista y reproducible', () => {
    const a = createPrng(48291)
    const b = createPrng(48291)
    const seqA = Array.from({ length: 10 }, () => a())
    const seqB = Array.from({ length: 10 }, () => b())
    expect(seqA).toEqual(seqB)
    expect(createPrng(1)()).not.toBe(createPrng(2)())
  })
  it('normaliza semillas de texto', () => {
    expect(normalizeSeed('clase-1')).toBe(normalizeSeed('clase-1'))
    expect(normalizeSeed('clase-1')).not.toBe(normalizeSeed('clase-2'))
    expect(normalizeSeed(42)).toBe(42)
  })
  it('pick y shuffle no mutan el original', () => {
    const items = [1, 2, 3, 4, 5]
    const p = createPrng(7)
    expect(pick(p, items)).toBeLessThanOrEqual(5)
    const s = shuffle(p, items)
    expect(s).toHaveLength(5)
    expect(items).toEqual([1, 2, 3, 4, 5])
  })
})
