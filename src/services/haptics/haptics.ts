let hapticsEnabled = true

export function setHapticsEnabled(enabled: boolean): void {
  hapticsEnabled = enabled
}

/** Vibración breve si el navegador la soporta. Si no existe, no hace nada. */
export function vibrate(pattern: number | number[]): void {
  if (!hapticsEnabled) return
  if (typeof navigator === 'undefined' || typeof navigator.vibrate !== 'function') return
  try {
    navigator.vibrate(pattern)
  } catch {
    // sin soporte: continuar
  }
}

export const haptic = {
  select(): void {
    vibrate(8)
  },
  success(): void {
    vibrate([25, 40, 25])
  },
  error(): void {
    vibrate([20, 40, 20])
  },
}
