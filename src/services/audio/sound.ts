/**
 * Audio sintetizado con Web Audio API. No usa archivos externos.
 * Respeta la política de reproducción automática: el contexto se crea en el primer gesto del usuario.
 */
let context: AudioContext | null = null
let soundEnabled = true

export function setSoundEnabled(enabled: boolean): void {
  soundEnabled = enabled
}

function getContext(): AudioContext | null {
  if (typeof window === 'undefined') return null
  if (context) return context
  try {
    const Ctor = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
    if (!Ctor) return null
    context = new Ctor()
    return context
  } catch {
    return null
  }
}

function tone(freq: number, duration: number, type: OscillatorType, volume: number, delay = 0, freqEnd?: number): void {
  if (!soundEnabled) return
  const ctx = getContext()
  if (!ctx) return
  try {
    if (ctx.state === 'suspended') void ctx.resume()
    const start = ctx.currentTime + delay
    const osc = ctx.createOscillator()
    const gain = ctx.createGain()
    osc.type = type
    osc.frequency.setValueAtTime(freq, start)
    if (freqEnd !== undefined) osc.frequency.linearRampToValueAtTime(freqEnd, start + duration)
    gain.gain.setValueAtTime(0.0001, start)
    gain.gain.exponentialRampToValueAtTime(volume, start + 0.01)
    gain.gain.exponentialRampToValueAtTime(0.0001, start + duration)
    osc.connect(gain)
    gain.connect(ctx.destination)
    osc.start(start)
    osc.stop(start + duration + 0.02)
  } catch {
    // audio no disponible: continuar sin sonido
  }
}

export const sfx = {
  select(): void {
    tone(520, 0.05, 'sine', 0.04)
  },
  apply(): void {
    tone(420, 0.07, 'triangle', 0.06)
    tone(640, 0.08, 'triangle', 0.05, 0.06)
  },
  send(): void {
    tone(700, 0.09, 'sine', 0.05, 0, 950)
  },
  receive(): void {
    tone(880, 0.1, 'sine', 0.06)
    tone(1180, 0.12, 'sine', 0.05, 0.08)
  },
  error(): void {
    tone(210, 0.16, 'sawtooth', 0.045)
    tone(160, 0.2, 'sawtooth', 0.04, 0.12)
  },
  hint(): void {
    tone(780, 0.09, 'triangle', 0.05)
  },
  success(): void {
    tone(523, 0.12, 'triangle', 0.07)
    tone(659, 0.12, 'triangle', 0.07, 0.1)
    tone(784, 0.16, 'triangle', 0.08, 0.2)
    tone(1046, 0.25, 'triangle', 0.08, 0.32)
  },
}
