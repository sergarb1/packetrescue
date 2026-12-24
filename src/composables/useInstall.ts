import { computed, ref } from 'vue'

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>
}

const deferredPrompt = ref<BeforeInstallPromptEvent | null>(null)
const installed = ref(false)
let initialized = false

function isStandalone(): boolean {
  if (typeof window === 'undefined') return false
  return window.matchMedia('(display-mode: standalone)').matches
}

/** Escucha los eventos de instalación de la PWA (patrón de SQLab). Llamar una vez al arrancar. */
export function initInstall(): void {
  if (initialized || typeof window === 'undefined') return
  initialized = true
  installed.value = isStandalone()
  window.addEventListener('beforeinstallprompt', (event) => {
    event.preventDefault()
    deferredPrompt.value = event as BeforeInstallPromptEvent
  })
  window.addEventListener('appinstalled', () => {
    deferredPrompt.value = null
    installed.value = true
  })
}

const canInstall = computed(() => deferredPrompt.value !== null && !installed.value)

async function installApp(): Promise<void> {
  const prompt = deferredPrompt.value
  if (!prompt) return
  deferredPrompt.value = null
  try {
    await prompt.prompt()
    const choice = await prompt.userChoice
    if (choice.outcome === 'accepted') installed.value = true
  } catch {
    // El navegador decidió no mostrar el diálogo: no es un error de la app.
  }
}

export function useInstall() {
  return { canInstall, installed, installApp }
}
