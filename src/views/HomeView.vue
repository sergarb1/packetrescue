<script setup lang="ts">
import { computed, ref } from 'vue'
import { useGameStore } from '@/stores/game'
import { missionOrder } from '@/data/campaigns/campaigns'
import TricksPanel from '@/components/guides/TricksPanel.vue'
import UiIcon from '@/components/common/UiIcon.vue'
import { useInstall } from '@/composables/useInstall'

const store = useGameStore()
const { canInstall, installApp } = useInstall()
const showSettings = ref(false)
const showGuide = ref(false)
const confirmReset = ref(false)
const importMessage = ref<string | null>(null)
const fileInput = ref<HTMLInputElement | null>(null)
const version = '0.4.0'

const totalMissions = missionOrder.length
const allCompleted = computed(() => totalMissions > 0 && store.completedCount >= totalMissions)
const continueLabel = computed(() => {
  if (allCompleted.value) return 'Ver campaña'
  if (store.completedCount === 0 && !store.save.progress.lastMissionId) return 'Comenzar campaña'
  return 'Continuar campaña'
})
const progressPercent = computed(() => (store.maxStars > 0 ? Math.round((store.totalStars / store.maxStars) * 100) : 0))

function exportProgress(): void {
  try {
    const data = store.exportProgress()
    const blob = new Blob([data], { type: 'application/json' })
    const url = URL.createObjectURL(blob)
    const anchor = document.createElement('a')
    anchor.href = url
    anchor.download = 'packet-rescue-progreso.json'
    anchor.click()
    URL.revokeObjectURL(url)
    importMessage.value = 'Progreso exportado.'
  } catch {
    importMessage.value = 'No se pudo exportar el progreso.'
  }
}

function triggerImport(): void {
  fileInput.value?.click()
}

async function onFileChange(event: Event): Promise<void> {
  const input = event.target as HTMLInputElement
  const file = input.files?.[0]
  if (!file) return
  try {
    const text = await file.text()
    const ok = store.importProgress(text)
    importMessage.value = ok ? 'Progreso importado correctamente.' : 'El archivo no contiene un progreso válido.'
  } catch {
    importMessage.value = 'No se pudo leer el archivo.'
  }
  input.value = ''
}

function resetProgress(): void {
  store.resetProgress()
  confirmReset.value = false
  importMessage.value = 'Progreso restablecido.'
}

const settingRows: { key: 'sound' | 'haptics' | 'animations'; label: string; description: string }[] = [
  { key: 'sound', label: 'Sonido', description: 'Efectos sintetizados' },
  { key: 'haptics', label: 'Vibración', description: 'Si el dispositivo lo permite' },
  { key: 'animations', label: 'Animaciones', description: 'Paquetes en la topología' },
]
</script>

<template>
  <div class="app-bg mx-auto flex min-h-dvh w-full max-w-md flex-col px-4 pb-6 pt-[calc(1.75rem+env(safe-area-inset-top))]">
    <header class="mb-5">
      <div class="flex items-center gap-3">
        <div class="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl border border-accent/35 bg-panel/80 shadow-[0_0_34px_-10px_rgba(52,217,195,0.7)]">
          <svg viewBox="0 0 48 48" class="h-11 w-11" aria-hidden="true">
            <path
              d="M5 34h9l5-17 7 26 5-19h12"
              fill="none"
              :style="{ stroke: 'var(--color-accent)' }"
              stroke-width="2.2"
              stroke-linecap="round"
              stroke-linejoin="round"
              opacity="0.9"
            />
            <circle cx="5" cy="34" r="2.4" :style="{ fill: 'var(--color-accent2)' }" />
            <circle cx="19" cy="17" r="2.4" :style="{ fill: 'var(--color-warn)' }" />
            <circle cx="31" cy="42" r="2.2" :style="{ fill: 'var(--color-srv)' }" />
            <circle cx="43" cy="24" r="2.6" :style="{ fill: 'var(--color-ok)' }" />
          </svg>
        </div>
        <div class="min-w-0">
          <p class="font-display text-[11px] font-semibold tracking-[0.24em] text-accent">NETWORK OPERATIONS</p>
          <h1 class="font-display text-[30px] font-bold leading-none tracking-tight text-slate-50">PACKET RESCUE</h1>
        </div>
      </div>
      <p class="mt-3 text-sm leading-snug text-slate-400">Recibe tickets reales, diagnostica la red y devuélvela al servicio.</p>
    </header>

    <section class="surface mb-4 p-4" aria-label="Progreso global">
      <div class="flex items-start justify-between gap-3">
        <div class="min-w-0">
          <p class="text-[11px] font-semibold uppercase tracking-wider text-slate-400">Rango actual</p>
          <p class="font-display text-xl font-semibold leading-tight text-slate-50">{{ store.rank.current.name }}</p>
          <p class="mt-0.5 text-xs text-accent">
            <template v-if="store.rank.next">Siguiente rango a {{ store.rank.next.minXp }} XP</template>
            <template v-else>Rango máximo alcanzado</template>
          </p>
        </div>
        <div class="shrink-0 text-right">
          <p class="font-mono text-2xl font-bold leading-none text-warn">
            {{ store.totalStars }}<span class="text-sm text-slate-500">/{{ store.maxStars }}</span>
          </p>
          <p class="mt-1 text-[11px] text-slate-400">estrellas</p>
        </div>
      </div>

      <div class="mt-3 h-2 overflow-hidden rounded-full bg-panel2">
        <div
          class="h-full rounded-full bg-gradient-to-r from-accent to-accent2 transition-[width] duration-500"
          :style="{ width: progressPercent + '%' }"
        ></div>
      </div>

      <div class="mt-3 grid grid-cols-3 divide-x divide-line/70 text-center">
        <div class="px-1">
          <p class="font-mono text-sm font-semibold text-accent">{{ store.completedCount }}/{{ totalMissions }} misiones</p>
          <p class="mt-0.5 text-[10px] text-slate-500">completadas</p>
        </div>
        <div class="px-1">
          <p class="font-mono text-sm font-semibold text-slate-100">{{ store.save.progress.xp }} XP</p>
          <p class="mt-0.5 text-[10px] text-slate-500">experiencia</p>
        </div>
        <div class="px-1">
          <p class="font-mono text-sm font-semibold text-ok">{{ store.save.progress.streak }}</p>
          <p class="mt-0.5 text-[10px] text-slate-500">racha</p>
        </div>
      </div>
    </section>

    <nav class="space-y-2.5" aria-label="Menú principal">
      <button type="button" class="btn btn-primary min-h-12 w-full py-3 text-base" @click="store.continueCampaign()">
        <UiIcon name="play" :size="18" />
        {{ continueLabel }}
      </button>
      <button
        v-if="canInstall"
        type="button"
        class="btn min-h-12 w-full border border-accent/50 bg-accent/10 py-3 text-accent"
        @click="installApp"
      >
        <UiIcon name="download" :size="18" />
        Instalar aplicación
      </button>
      <div class="grid grid-cols-2 gap-2.5">
        <button type="button" class="btn btn-ghost min-h-12" @click="store.goCampaign()">
          <UiIcon name="grid" :size="17" />
          Elegir misión
        </button>
        <button type="button" class="btn btn-ghost min-h-12" @click="showGuide = true">
          <UiIcon name="guide" :size="17" />
          Guía rápida
        </button>
      </div>
      <div class="grid grid-cols-2 gap-2.5">
        <button
          type="button"
          class="btn btn-ghost min-h-12"
          :aria-expanded="showSettings"
          aria-controls="home-settings"
          @click="showSettings = !showSettings"
        >
          <UiIcon name="gear" :size="17" />
          Ajustes
        </button>
        <button
          type="button"
          class="btn btn-ghost min-h-12"
          :aria-label="`Cambiar a tema ${store.save.settings.theme === 'dark' ? 'claro' : 'oscuro'}`"
          @click="store.updateSetting('theme', store.save.settings.theme === 'dark' ? 'light' : 'dark')"
        >
          <UiIcon :name="store.save.settings.theme === 'dark' ? 'sun' : 'moon'" :size="17" />
          {{ store.save.settings.theme === 'dark' ? 'Tema claro' : 'Tema oscuro' }}
        </button>
      </div>
    </nav>

    <Transition name="fade">
      <section v-if="showSettings" id="home-settings" class="surface mt-3 space-y-2 p-3" aria-label="Ajustes">
        <h2 class="px-1 text-[11px] font-semibold uppercase tracking-wider text-slate-400">Ajustes</h2>
        <div class="surface-2 flex min-h-14 items-center justify-between gap-3 px-3 py-2">
          <span class="min-w-0">
            <span class="block text-sm text-slate-100">Tema</span>
            <span class="block text-[11px] text-slate-400">Oscuro para poca luz o claro para exteriores</span>
          </span>
          <span class="flex shrink-0 gap-1 rounded-xl border border-line/60 bg-panel p-1" role="radiogroup" aria-label="Tema de la interfaz">
            <button
              type="button"
              role="radio"
              :aria-checked="store.save.settings.theme === 'dark'"
              class="flex min-h-11 items-center gap-1 rounded-lg px-2.5 text-xs font-semibold transition-colors"
              :class="store.save.settings.theme === 'dark' ? 'bg-accent text-slate-950' : 'text-slate-300'"
              @click="store.updateSetting('theme', 'dark')"
            >
              <UiIcon name="moon" :size="14" /> Oscuro
            </button>
            <button
              type="button"
              role="radio"
              :aria-checked="store.save.settings.theme === 'light'"
              class="flex min-h-11 items-center gap-1 rounded-lg px-2.5 text-xs font-semibold transition-colors"
              :class="store.save.settings.theme === 'light' ? 'bg-accent text-slate-950' : 'text-slate-300'"
              @click="store.updateSetting('theme', 'light')"
            >
              <UiIcon name="sun" :size="14" /> Claro
            </button>
          </span>
        </div>
        <button
          v-for="row in settingRows"
          :key="row.key"
          type="button"
          role="switch"
          :aria-checked="store.save.settings[row.key]"
          class="surface-2 flex min-h-12 w-full items-center justify-between gap-3 px-3 py-2 text-left"
          @click="store.updateSetting(row.key, !store.save.settings[row.key])"
        >
          <span class="min-w-0">
            <span class="block text-sm text-slate-100">{{ row.label }}</span>
            <span class="block text-[11px] text-slate-400">{{ row.description }}</span>
          </span>
          <span
            class="relative h-6 w-11 shrink-0 rounded-full transition-colors"
            :class="store.save.settings[row.key] ? 'bg-accent' : 'bg-slate-700'"
            aria-hidden="true"
          >
            <span
              class="absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition-[left]"
              :class="store.save.settings[row.key] ? 'left-[1.4rem]' : 'left-0.5'"
            ></span>
          </span>
        </button>

        <div class="flex gap-2 pt-1">
          <button type="button" class="btn btn-ghost min-h-11 flex-1 px-2 text-xs" @click="exportProgress">
            Exportar progreso
          </button>
          <button type="button" class="btn btn-ghost min-h-11 flex-1 px-2 text-xs" @click="triggerImport">
            Importar progreso
          </button>
          <input ref="fileInput" type="file" accept=".json,application/json" class="hidden" aria-hidden="true" @change="onFileChange" />
        </div>

        <div v-if="confirmReset" class="rounded-xl border border-err/40 bg-err/10 p-3 text-sm">
          <p class="mb-2 text-red-100">¿Seguro? Se borrarán estrellas, XP, logros y misiones completadas.</p>
          <div class="flex gap-2">
            <button type="button" class="btn btn-danger min-h-11 flex-1 px-3" @click="resetProgress">Sí, borrar</button>
            <button type="button" class="btn btn-ghost min-h-11 flex-1 px-3" @click="confirmReset = false">Cancelar</button>
          </div>
        </div>
        <button
          v-else
          type="button"
          class="min-h-11 w-full rounded-xl border border-err/30 px-3 text-xs text-red-300"
          @click="confirmReset = true"
        >
          Restablecer progreso…
        </button>

        <p v-if="importMessage" class="px-1 text-xs text-slate-300" role="status">{{ importMessage }}</p>
        <p class="px-1 text-[11px] leading-snug text-slate-400">
          En iPhone o iPad: toca Compartir y elige «Añadir a pantalla de inicio» para instalar la app.
        </p>
      </section>
    </Transition>

    <footer class="mt-auto pt-8 text-center text-[11px] text-slate-500">
      <p class="flex items-center justify-center gap-1.5">
        <UiIcon :name="store.offline ? 'offline' : 'online'" :size="14" :class="store.offline ? 'text-warn' : 'text-ok'" />
        {{ store.offline ? 'Sin conexión · el juego funciona offline' : 'En línea · el juego funciona offline tras la primera carga' }}
      </p>
      <p class="mt-1">Versión {{ version }} · ApuntesRedes · Sin registro ni publicidad</p>
    </footer>

    <Transition name="fade">
      <div
        v-if="showGuide"
        class="overlay fixed inset-0 z-40 flex items-end justify-center sm:items-center"
        role="dialog"
        aria-modal="true"
        aria-labelledby="guide-title"
        @click.self="showGuide = false"
      >
        <div class="flex max-h-[86dvh] w-full max-w-md flex-col overflow-hidden rounded-t-2xl border border-line/70 bg-panel sm:rounded-2xl">
          <div class="mx-auto mt-2 h-1 w-10 rounded-full bg-line2 sm:hidden"></div>
          <header class="flex items-center justify-between gap-2 px-4 py-2.5">
            <div class="min-w-0">
              <h2 id="guide-title" class="font-display text-base font-semibold text-slate-50">Guía rápida del técnico</h2>
              <p class="text-xs text-slate-400">Trucos y habilidades para resolver cualquier ticket</p>
            </div>
            <button
              type="button"
              class="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-slate-300 hover:bg-panel2"
              aria-label="Cerrar guía"
              @click="showGuide = false"
            >
              <UiIcon name="close" :size="20" />
            </button>
          </header>
          <div class="min-h-0 flex-1 overflow-y-auto px-4 pb-5 pt-1">
            <TricksPanel />
          </div>
        </div>
      </div>
    </Transition>
  </div>
</template>
