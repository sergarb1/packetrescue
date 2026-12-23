import { z } from 'zod'

const missionProgressSchema = z.object({
  stars: z.number().int().min(1).max(3),
  bestMoves: z.number().int().min(0),
  bestXp: z.number().int().min(0),
  attempts: z.number().int().min(0),
  completedAt: z.string(),
})

const settingsSchema = z.object({
  sound: z.boolean(),
  haptics: z.boolean(),
  animations: z.boolean(),
  // Los guardados antiguos no tienen tema: se cargan en oscuro.
  theme: z.enum(['dark', 'light']).default('dark'),
})

export const saveSchema = z.object({
  version: z.literal(1),
  progress: z.object({
    completed: z.record(z.string(), missionProgressSchema),
    xp: z.number().int().min(0),
    lastMissionId: z.string().nullable(),
    streak: z.number().int().min(0),
    bestStreak: z.number().int().min(0),
  }),
  settings: settingsSchema,
})

export type SaveData = z.infer<typeof saveSchema>
export type Settings = z.infer<typeof settingsSchema>
export type MissionProgress = z.infer<typeof missionProgressSchema>

const STORAGE_KEY = 'packet-rescue:save'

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
    settings: defaultSettings(),
  }
}

/** Carga el guardado local validándolo con Zod. Si está corrupto o no existe, devuelve el estado inicial. */
export function loadSave(): SaveData {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (!raw) return defaultSave()
    const parsed: unknown = JSON.parse(raw)
    const result = saveSchema.safeParse(parsed)
    if (result.success) return result.data
    return defaultSave()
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
    const result = saveSchema.safeParse(parsed)
    return result.success ? result.data : null
  } catch {
    return null
  }
}
