export type Stars = 1 | 2 | 3

export interface ScoringRules {
  threeStarsMaxMoves: number
  twoStarsMaxMoves: number
  hintPenalty: number
  xpBase: number
}

export interface ScoreInput {
  /** Reparaciones aplicadas (incluidas las incorrectas). */
  moves: number
  /** Número de pistas desbloqueadas (0..3). */
  hintsUsed: number
}

/**
 * Estrellas:
 * 3★ → sin pistas y como máximo `threeStarsMaxMoves` intervenciones.
 * 2★ → coste efectivo (intervenciones + pistas × penalización) ≤ `twoStarsMaxMoves`.
 * 1★ → incidencia resuelta con más intervenciones o pistas.
 */
export function computeStars(rules: ScoringRules, input: ScoreInput): Stars {
  const effective = input.moves + input.hintsUsed * rules.hintPenalty
  if (input.hintsUsed === 0 && effective <= rules.threeStarsMaxMoves) return 3
  if (effective <= rules.twoStarsMaxMoves) return 2
  return 1
}

/** XP según estrellas: 1★ 60 %, 2★ 80 %, 3★ 100 % de xpBase. */
export function computeXp(rules: ScoringRules, stars: Stars): number {
  const factor = stars === 3 ? 1 : stars === 2 ? 0.8 : 0.6
  return Math.round(rules.xpBase * factor)
}

export interface Rank {
  name: string
  minXp: number
}

export const RANKS: Rank[] = [
  { name: 'Técnico en prácticas', minXp: 0 },
  { name: 'Técnico de soporte', minXp: 300 },
  { name: 'Operador de red', minXp: 800 },
  { name: 'Administrador de red', minXp: 1500 },
  { name: 'Especialista en infraestructura', minXp: 2500 },
  { name: 'Ingeniero de redes', minXp: 4000 },
]

export function rankForXp(xp: number): { current: Rank; next: Rank | null } {
  let current = RANKS[0]
  let next: Rank | null = null
  for (const rank of RANKS) {
    if (xp >= rank.minXp) current = rank
    else {
      next = rank
      break
    }
  }
  return { current, next }
}
