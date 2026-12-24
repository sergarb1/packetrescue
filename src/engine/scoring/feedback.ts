import type { Repair } from '../../schemas/mission-types'

export interface FeedbackInput {
  /** Reparaciones aplicadas en la sesión, en orden. */
  repairs: Repair[]
  /** Número de diagnósticos ejecutados (incluidos pings). */
  diagnosticsRun: number
  /** Objetivos que pasaron de cumplirse a no cumplirse tras la última intervención. */
  brokenObjectives: string[]
}

/**
 * Feedback basado en reglas (sin IA externa). Ayuda a razonar y no revela la solución.
 * Devuelve un mensaje o null si no hay nada relevante que decir.
 */
export function buildFeedback(input: FeedbackInput): string | null {
  if (input.brokenObjectives.length > 0) {
    return `Este cambio ha interrumpido una comunicación que antes funcionaba: ${input.brokenObjectives[0]}`
  }
  if (input.repairs.length >= 3 && input.diagnosticsRun === 0) {
    return 'Antes de seguir modificando configuraciones, prueba a localizar el punto donde se interrumpe la comunicación.'
  }
  const last = input.repairs[input.repairs.length - 1]
  if (last && input.repairs.filter((r) => r.type === last.type).length >= 3) {
    if (last.type === 'setPrefix') {
      return 'Has modificado varias veces la máscara. Antes de continuar, comprueba a qué subred pertenecen el equipo y su puerta de enlace.'
    }
    if (last.type === 'setGateway') {
      return 'Has cambiado la puerta de enlace varias veces. Comprueba qué dirección tiene realmente el router en la red local del equipo.'
    }
    if (last.type === 'setAccessVlan') {
      return 'Has cambiado la VLAN del puerto varias veces. Revisa a qué VLAN pertenece realmente el departamento y qué VLAN usa el otro extremo.'
    }
  }
  return null
}
