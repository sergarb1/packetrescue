import { describe, expect, it } from 'vitest'
import { GENERATOR_TEMPLATES, generateMission } from '../../src/engine/generator/variants'
import { validateMission } from '../../src/engine/validation/validateMission'

describe('Generador procedural de misiones', () => {
  it('todas las plantillas generan misiones válidas para varias semillas', () => {
    for (const template of GENERATOR_TEMPLATES) {
      for (const seed of ['1', 'examen-2027', 42, 1337]) {
        const mission = generateMission(template.id, seed)
        const result = validateMission(mission)
        expect(result.errors, `${template.id} seed ${seed}: ${result.errors.join('; ')}`).toEqual([])
        expect(result.ok, `${template.id} seed ${seed}`).toBe(true)
      }
    }
  })

  it('la misma semilla produce exactamente la misma misión', () => {
    for (const template of GENERATOR_TEMPLATES) {
      const a = generateMission(template.id, 'semilla-fija')
      const b = generateMission(template.id, 'semilla-fija')
      expect(a).toEqual(b)
      expect(a.seed).toBe(b.seed)
    }
  })

  it('semillas distintas suelen cambiar el direccionamiento', () => {
    const a = generateMission('gateway', 'semilla-a')
    const b = generateMission('gateway', 'semilla-b')
    const pcA = a.nodes.find((n) => n.id === 'pc1')
    const pcB = b.nodes.find((n) => n.id === 'pc1')
    expect(pcA && 'interfaces' in pcA ? pcA.interfaces[0]?.ip : '').not.toBe(
      pcB && 'interfaces' in pcB ? pcB.interfaces[0]?.ip : '',
    )
  })

  it('rechaza plantillas desconocidas', () => {
    expect(() => generateMission('no-existe', 1)).toThrow()
  })
})
