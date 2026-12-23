/**
 * Valida todas las misiones JSON de src/data/missions.
 * Uso: npm run validate:missions
 */
import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join, relative } from 'node:path'
import { validateMission } from '../src/engine/validation/validateMission'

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
const ids = new Map<string, string>()
let failed = 0

console.log(`Validando ${files.length} misiones...`)
console.log('')

for (const file of files) {
  const rel = relative(MISSIONS_DIR, file)
  let raw: unknown
  try {
    raw = JSON.parse(readFileSync(file, 'utf8'))
  } catch (error) {
    failed += 1
    console.error(`✗ ${rel}: JSON mal formado: ${(error as Error).message}`)
    continue
  }
  const res = validateMission(raw)
  if (res.mission) {
    const prev = ids.get(res.mission.id)
    if (prev) {
      failed += 1
      console.error(`✗ ${rel}: ID de misión duplicado "${res.mission.id}" (ya usado en ${prev})`)
      continue
    }
    ids.set(res.mission.id, rel)
  }
  if (!res.ok) {
    failed += 1
    console.error(`✗ ${rel}`)
    for (const error of res.errors) console.error(`    ERROR: ${error}`)
  } else {
    const mission = res.mission
    console.log(`✓ ${rel} — ${mission?.id} ${mission?.title}`)
    for (const warning of res.warnings) console.log(`    aviso: ${warning}`)
  }
}

console.log('')
if (failed > 0) {
  console.error(`Validación fallida: ${failed} misión(es) con errores.`)
  process.exit(1)
}
console.log(`Validación correcta: ${files.length} misión(es) OK.`)
