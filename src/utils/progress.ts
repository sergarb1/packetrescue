import { campaigns, missionOrder } from '@/data/campaigns/campaigns'
import { getMission } from '@/data/missions'
import type { SaveData } from '@/services/persistence/storage'

export interface Achievement {
  id: string
  title: string
  description: string
  unlocked: boolean
  progress: string
}

export interface CampaignStat {
  id: string
  title: string
  completed: number
  total: number
  stars: number
  maxStars: number
  percent: number
}

export interface TopicStat {
  topic: string
  completed: number
  total: number
}

export interface GlobalStats {
  completed: number
  total: number
  stars: number
  maxStars: number
  xp: number
  perfect: number
  attempts: number
  streak: number
  bestStreak: number
  repairs: number
  diagnostics: number
  hints: number
}

/** Estadísticas por campaña a partir del progreso guardado. */
export function computeCampaignStats(save: SaveData): CampaignStat[] {
  return campaigns.map((campaign) => {
    const completed = campaign.missionIds.filter((id) => save.progress.completed[id]).length
    const stars = campaign.missionIds.reduce((acc, id) => acc + (save.progress.completed[id]?.stars ?? 0), 0)
    return {
      id: campaign.id,
      title: campaign.title,
      completed,
      total: campaign.missionIds.length,
      stars,
      maxStars: campaign.missionIds.length * 3,
      percent: campaign.missionIds.length > 0 ? Math.round((completed / campaign.missionIds.length) * 100) : 0,
    }
  })
}

/** Estadísticas por tema (unidad temática) a partir de las misiones completadas. */
export function computeTopicStats(save: SaveData): TopicStat[] {
  const map = new Map<string, { completed: number; total: number }>()
  for (const id of missionOrder) {
    const mission = getMission(id)
    if (!mission) continue
    const done = !!save.progress.completed[id]
    for (const topic of mission.curriculum.topics) {
      const entry = map.get(topic) ?? { completed: 0, total: 0 }
      entry.total += 1
      if (done) entry.completed += 1
      map.set(topic, entry)
    }
  }
  return [...map.entries()]
    .map(([topic, value]) => ({ topic, ...value }))
    .sort((a, b) => b.completed - a.completed || b.total - a.total || a.topic.localeCompare(b.topic))
}

export function computeGlobalStats(save: SaveData): GlobalStats {
  const entries = Object.values(save.progress.completed)
  return {
    completed: entries.length,
    total: missionOrder.length,
    stars: entries.reduce((acc, p) => acc + p.stars, 0),
    maxStars: missionOrder.length * 3,
    xp: save.progress.xp,
    perfect: entries.filter((p) => p.stars === 3).length,
    attempts: entries.reduce((acc, p) => acc + p.attempts, 0),
    streak: save.progress.streak,
    bestStreak: save.progress.bestStreak,
    repairs: save.stats.repairs,
    diagnostics: save.stats.diagnostics,
    hints: save.stats.hints,
  }
}

/** Logros evaluados de forma determinista a partir del progreso y las misiones. */
export function evaluateAchievements(save: SaveData): Achievement[] {
  const g = computeGlobalStats(save)
  const campaignStats = computeCampaignStats(save)
  const list: Achievement[] = [
    {
      id: 'first-ticket',
      title: 'Primer ticket resuelto',
      description: 'Resuelve tu primera incidencia.',
      unlocked: g.completed >= 1,
      progress: `${g.completed}/1`,
    },
    {
      id: 'ten-tickets',
      title: 'Técnico en prácticas',
      description: 'Resuelve 10 tickets.',
      unlocked: g.completed >= 10,
      progress: `${Math.min(g.completed, 10)}/10`,
    },
    {
      id: 'half-tickets',
      title: 'Media plantilla',
      description: 'Resuelve la mitad de los tickets disponibles.',
      unlocked: g.completed >= 22,
      progress: `${Math.min(g.completed, 22)}/22`,
    },
    {
      id: 'all-tickets',
      title: 'Operación completa',
      description: 'Resuelve todos los tickets de la campaña principal.',
      unlocked: g.completed >= g.total && g.total > 0,
      progress: `${g.completed}/${g.total}`,
    },
    {
      id: 'stars-25',
      title: 'Coleccionista de estrellas',
      description: 'Consigue 25 estrellas.',
      unlocked: g.stars >= 25,
      progress: `${Math.min(g.stars, 25)}/25`,
    },
    {
      id: 'stars-60',
      title: 'Excelencia operativa',
      description: 'Consigue 60 estrellas.',
      unlocked: g.stars >= 60,
      progress: `${Math.min(g.stars, 60)}/60`,
    },
    {
      id: 'stars-100',
      title: 'Red impecable',
      description: 'Consigue 100 estrellas.',
      unlocked: g.stars >= 100,
      progress: `${Math.min(g.stars, 100)}/100`,
    },
    {
      id: 'perfect-5',
      title: 'Sin margen de error',
      description: 'Resuelve 5 tickets con 3 estrellas.',
      unlocked: g.perfect >= 5,
      progress: `${Math.min(g.perfect, 5)}/5`,
    },
    {
      id: 'streak-5',
      title: 'Racha de cinco',
      description: 'Consigue una racha de 5 tickets seguidos.',
      unlocked: g.bestStreak >= 5,
      progress: `${Math.min(g.bestStreak, 5)}/5`,
    },
    {
      id: 'xp-1000',
      title: 'Veterano de guardia',
      description: 'Acumula 1000 XP.',
      unlocked: g.xp >= 1000,
      progress: `${Math.min(g.xp, 1000)}/1000`,
    },
    ...campaignStats.map((c) => ({
      id: `campaign-${c.id}`,
      title: `Campaña completada: ${c.title.replace(/^Campaña \d+ · /, '')}`,
      description: `Completa todas las misiones de ${c.title.toLowerCase()}.`,
      unlocked: c.total > 0 && c.completed >= c.total,
      progress: `${c.completed}/${c.total}`,
    })),
  ]
  return list
}

export function summaryCounts(save: SaveData): { total: number; unlocked: number } {
  const all = evaluateAchievements(save)
  return { total: all.length, unlocked: all.filter((a) => a.unlocked).length }
}
