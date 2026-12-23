/**
 * Comprueba que la solución de referencia de cada misión resuelve de verdad
 * y que el fallo se reproduce en el estado inicial.
 * Uso: npm run check:missions-solutions
 */
import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join, relative } from 'node:path'
import { validateMission } from '../src/engine/validation/validateMission'
import { createState } from '../src/engine/core/state'
import { applyRepair } from '../src/engine/core/repairs'
import { evaluateWinConditions, satisfiesCondition } from '../src/engine/validation/winConditions'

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

let failed = 0
for (const file of listJsonFiles(MISSIONS_DIR).sort()) {
  const rel = relative(MISSIONS_DIR, file)
  const raw: unknown = JSON.parse(readFileSync(file, 'utf8'))
  const validation = validateMission(raw)
  if (!validation.ok || !validation.mission) {
    failed += 1
    console.error(`✗ ${rel}: ${validation.errors.join(' | ')}`)
    continue
  }
  const mission = validation.mission
  const initial = createState(mission)
  const initialEval = evaluateWinConditions(initial, mission.winConditions)
  const pending = initialEval.leaves.filter((l) => !l.satisfied)
  if (initialEval.satisfied) {
    failed += 1
    console.error(`✗ ${rel}: la misión ya está resuelta inicialmente.`)
    continue
  }
  const working = createState(mission)
  for (const repair of mission.referenceSolution) {
    const outcome = applyRepair(working, repair)
    if (!outcome.ok) {
      failed += 1
      console.error(`✗ ${rel}: ${outcome.message}`)
    }
  }
  const solved = satisfiesCondition(working, mission.winConditions)
  if (!solved) {
    failed += 1
    console.error(`✗ ${rel}: la solución de referencia no resuelve la misión.`)
    continue
  }
  console.log(`✓ ${mission.id} ${mission.title}`)
  console.log(`    estado inicial: ${pending.length} objetivo(s) pendientes`)
  for (const leaf of pending) console.log(`      - ${leaf.label}${leaf.detail ? ` → ${leaf.detail}` : ''}`)
  console.log(`    solución: ${mission.referenceSolution.map((r) => JSON.stringify(r)).join(' + ')} → resuelta`)
}

if (failed > 0) {
  console.error(`\nFallos: ${failed}`)
  process.exit(1)
}
console.log('\nTodas las misiones se reproducen y se resuelven con su solución de referencia.')
