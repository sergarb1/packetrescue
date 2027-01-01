/**
 * Persistencia local del progreso. La validación se hace a mano para no
 * cargar Zod en el bundle del navegador (Zod solo se usa en los scripts de
 * validación de misiones).
 */

export type ThemeName = 'dark' | 'light'

export interface MissionProgress {
  stars: 1 | 2 | 3
  bestMoves: number
  bestXp: number
  attempts: number
  completedAt: string
}

export interface Settings {
  sound: boolean
  haptics: boolean
  animations: boolean
  theme: ThemeName
}

export interface ActionStats {
  repairs: number
  diagnostics: number
  hints: number
}

export interface SaveData {
  version: 1
  progress: {
    completed: Record<string, MissionProgress>
    xp: number
    lastMissionId: string | null
    streak: number
    bestStreak: number
  }
  stats: ActionStats
  settings: Settings
}

const STORAGE_KEY = 'packet-rescue:save'
const CUSTOM_MISSIONS_KEY = 'packet-rescue:custom-missions'

export function defaultSettings(): Settings {
  return { sound: true, haptics: true, animations: true, theme: 'dark' }
}

export function defaultSave(): SaveData {
  return {
    version: 1,
    progress: {
      completed: {},
      xp: 0,
      lastMissionId: null,
      streak: 0,
      bestStreak: 0,
    },
    stats: { repairs: 0, diagnostics: 0, hints: 0 },
    settings: defaultSettings(),
  }
}

function defaultStats(): ActionStats {
  return { repairs: 0, diagnostics: 0, hints: 0 }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function isNonNegativeInt(value: unknown): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value >= 0
}

function parseMissionProgress(value: unknown): MissionProgress | null {
  if (!isRecord(value)) return null
  const { stars, bestMoves, bestXp, attempts, completedAt } = value
  if (stars !== 1 && stars !== 2 && stars !== 3) return null
  if (!isNonNegativeInt(bestMoves) || !isNonNegativeInt(bestXp) || !isNonNegativeInt(attempts)) return null
  if (typeof completedAt !== 'string') return null
  return { stars, bestMoves, bestXp, attempts, completedAt }
}

/** Valida y normaliza un guardado. Devuelve null si la estructura no es válida. */
export function parseSaveData(value: unknown): SaveData | null {
  if (!isRecord(value) || value.version !== 1) return null
  const progressRaw = value.progress
  const settingsRaw = value.settings
  if (!isRecord(progressRaw) || !isRecord(settingsRaw)) return null
  const statsRaw = value.stats
  let stats = defaultStats()
  if (statsRaw !== undefined) {
    if (!isRecord(statsRaw)) return null
    const { repairs, diagnostics, hints } = statsRaw
    if (!isNonNegativeInt(repairs) || !isNonNegativeInt(diagnostics) || !isNonNegativeInt(hints)) return null
    stats = { repairs, diagnostics, hints }
  }
  if (!isNonNegativeInt(progressRaw.xp)) return null
  if (!isNonNegativeInt(progressRaw.streak) || !isNonNegativeInt(progressRaw.bestStreak)) return null
  if (progressRaw.lastMissionId !== null && typeof progressRaw.lastMissionId !== 'string') return null
  if (!isRecord(progressRaw.completed)) return null

  const completed: Record<string, MissionProgress> = {}
  for (const [id, entry] of Object.entries(progressRaw.completed)) {
    const progress = parseMissionProgress(entry)
    if (!progress) return null
    completed[id] = progress
  }

  const { sound, haptics, animations, theme } = settingsRaw
  if (typeof sound !== 'boolean' || typeof haptics !== 'boolean' || typeof animations !== 'boolean') return null
  // Los guardados antiguos no tienen tema: se cargan en oscuro.
  if (theme !== undefined && theme !== 'dark' && theme !== 'light') return null

  return {
    version: 1,
    progress: {
      completed,
      xp: progressRaw.xp,
      lastMissionId: (progressRaw.lastMissionId as string | null),
      streak: progressRaw.streak,
      bestStreak: progressRaw.bestStreak,
    },
    stats,
    settings: { sound, haptics, animations, theme: (theme as ThemeName | undefined) ?? 'dark' },
  }
}

/** Carga el guardado local. Si está corrupto o no existe, devuelve el estado inicial. */
export function loadSave(): SaveData {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (!raw) return defaultSave()
    const parsed: unknown = JSON.parse(raw)
    return parseSaveData(parsed) ?? defaultSave()
  } catch {
    return defaultSave()
  }
}

export function persistSave(data: SaveData): boolean {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(data))
    return true
  } catch {
    return false
  }
}

export function clearSave(): void {
  try {
    localStorage.removeItem(STORAGE_KEY)
  } catch {
    // almacenamiento no disponible: se ignora
  }
}

export function serializeProgress(data: SaveData): string {
  return JSON.stringify(data, null, 2)
}

export function parseProgress(text: string): SaveData | null {
  try {
    const parsed: unknown = JSON.parse(text)
    return parseSaveData(parsed)
  } catch {
    return null
  }
}

/**
 * Misiones personalizadas del modo docente. Se guardan como JSON sin validar
 * con Zod en el navegador; la validación completa se hace al importarlas.
 */
export function loadCustomMissions(): unknown[] {
  try {
    const raw = localStorage.getItem(CUSTOM_MISSIONS_KEY)
    if (!raw) return []
    const parsed: unknown = JSON.parse(raw)
    if (!Array.isArray(parsed)) return []
    return parsed.filter(
      (item): item is Record<string, unknown> =>
        typeof item === 'object' &&
        item !== null &&
        typeof (item as Record<string, unknown>).id === 'string' &&
        typeof (item as Record<string, unknown>).title === 'string' &&
        Array.isArray((item as Record<string, unknown>).nodes) &&
        Array.isArray((item as Record<string, unknown>).links),
    )
  } catch {
    return []
  }
}

export function persistCustomMissions(missions: unknown[]): boolean {
  try {
    localStorage.setItem(CUSTOM_MISSIONS_KEY, JSON.stringify(missions))
    return true
  } catch {
    return false
  }
}
