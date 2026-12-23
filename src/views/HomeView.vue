<script setup lang="ts">
import { computed, ref } from 'vue'
import { useGameStore } from '@/stores/game'
import { missionOrder } from '@/data/campaigns/campaigns'
import UiIcon from '@/components/common/UiIcon.vue'

const store = useGameStore()
const showSettings = ref(false)
const confirmReset = ref(false)
const importMessage = ref<string | null>(null)
const fileInput = ref<HTMLInputElement | null>(null)
const version = '0.1.0'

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
  <div class="safe-top mx-auto flex min-h-dvh w-full max-w-md flex-col px-4 pb-6 pt-8">
    <header class="mb-6 text-center">
      <div class="mx-auto mb-3 flex h-16 w-16 items-center justify-center rounded-2xl border border-accent/40 bg-panel">
        <svg viewBox="0 0 48 48" class="h-11 w-11" aria-hidden="true">
          <circle cx="24" cy="24" r="17" fill="none" stroke="#38bdf8" stroke-width="2" opacity="0.5" />
          <path d="M24 31l-7-7 7-7 7 7z" fill="#38bdf8" />
          <circle cx="24" cy="24" r="2.4" fill="#ffffff" />
          <circle cx="41" cy="24" r="2.6" fill="#22c55e" />
          <circle cx="7" cy="24" r="2.6" fill="#a78bfa" />
        </svg>
      </div>
      <h1 class="text-2xl font-black tracking-[0.18em] text-slate-50">PACKET RESCUE</h1>
      <p class="mt-1 text-xs uppercase tracking-[0.25em] text-accent">Network Operations Simulator</p>
    </header>

    <section class="mb-4 rounded-xl border border-slate-700/60 bg-panel p-4" aria-label="Progreso global">
      <div class="mb-2 flex items-center justify-between text-sm">
        <span class="text-slate-300">Progreso global</span>
        <span class="font-mono text-accent">{{ store.completedCount }}/{{ totalMissions }} misiones</span>
      </div>
      <div class="h-2 overflow-hidden rounded-full bg-panel2">
        <div class="h-full rounded-full bg-accent" :style="{ width: progressPercent + '%' }"></div>
      </div>
      <div class="mt-3 grid grid-cols-3 gap-2 text-center">
        <div>
          <p class="font-mono text-base text-warn">{{ store.totalStars }}/{{ store.maxStars }}</p>
          <p class="text-[10px] uppercase tracking-wider text-slate-500">Estrellas</p>
        </div>
        <div>
          <p class="font-mono text-base text-accent">{{ store.save.progress.xp }}</p>
          <p class="text-[10px] uppercase tracking-wider text-slate-500">XP</p>
        </div>
        <div>
          <p class="font-mono text-base text-ok">{{ store.save.progress.streak }}</p>
          <p class="text-[10px] uppercase tracking-wider text-slate-500">Racha</p>
        </div>
      </div>
      <p class="mt-3 text-center text-xs text-slate-400">
        Rango: <span class="font-semibold text-slate-200">{{ store.rank.current.name }}</span>
        <span v-if="store.rank.next"> · siguiente rango a {{ store.rank.next.minXp }} XP</span>
      </p>
    </section>

    <nav class="space-y-2.5" aria-label="Menú principal">
      <button
        type="button"
        class="min-h-12 w-full rounded-xl bg-accent px-4 py-3 text-base font-bold text-slate-900 active:opacity-80"
        @click="store.continueCampaign()"
      >
        {{ continueLabel }}
      </button>
      <button
        type="button"
        class="min-h-12 w-full rounded-xl border border-slate-700 bg-panel px-4 py-3 text-sm font-semibold text-slate-100 active:border-accent"
        @click="store.goCampaign()"
      >
        Selección de misiones
      </button>
      <button
        type="button"
        class="min-h-12 w-full rounded-xl border border-slate-700 bg-panel px-4 py-3 text-sm font-semibold text-slate-100 active:border-accent"
        :aria-expanded="showSettings"
        @click="showSettings = !showSettings"
      >
        Ajustes
      </button>
    </nav>

    <section v-if="showSettings" class="mt-4 space-y-2.5 rounded-xl border border-slate-700/60 bg-panel p-4" aria-label="Ajustes">
      <h2 class="text-xs font-semibold uppercase tracking-wider text-slate-400">Ajustes</h2>
      <button
        v-for="row in settingRows"
        :key="row.key"
        type="button"
        role="switch"
        :aria-checked="store.save.settings[row.key]"
        class="flex min-h-11 w-full items-center justify-between gap-3 rounded-lg border border-slate-700 bg-panel2 px-3 py-2 text-left"
        @click="store.updateSetting(row.key, !store.save.settings[row.key])"
      >
        <span>
          <span class="block text-sm text-slate-100">{{ row.label }}</span>
          <span class="block text-[11px] text-slate-400">{{ row.description }}</span>
        </span>
        <span
          class="shrink-0 rounded-full px-2 py-0.5 text-[11px] font-semibold"
          :class="store.save.settings[row.key] ? 'bg-ok/20 text-green-300' : 'bg-slate-700 text-slate-400'"
        >
          {{ store.save.settings[row.key] ? 'Activado' : 'Desactivado' }}
        </span>
      </button>

      <div class="flex gap-2 pt-1">
        <button
          type="button"
          class="min-h-11 flex-1 rounded-lg border border-slate-700 bg-panel2 px-3 text-xs text-slate-200"
          @click="exportProgress"
        >
          Exportar progreso
        </button>
        <button
          type="button"
          class="min-h-11 flex-1 rounded-lg border border-slate-700 bg-panel2 px-3 text-xs text-slate-200"
          @click="triggerImport"
        >
          Importar progreso
        </button>
        <input ref="fileInput" type="file" accept=".json,application/json" class="hidden" aria-hidden="true" @change="onFileChange" />
      </div>

      <div v-if="confirmReset" class="rounded-lg border border-err/50 bg-err/10 p-3 text-sm">
        <p class="mb-2 text-red-100">¿Seguro? Se borrarán estrellas, XP, logros y misiones completadas.</p>
        <div class="flex gap-2">
          <button
            type="button"
            class="min-h-11 flex-1 rounded-lg bg-err px-3 text-sm font-semibold text-white"
            @click="resetProgress"
          >
            Sí, borrar
          </button>
          <button
            type="button"
            class="min-h-11 flex-1 rounded-lg border border-slate-600 px-3 text-sm text-slate-200"
            @click="confirmReset = false"
          >
            Cancelar
          </button>
        </div>
      </div>
      <button
        v-else
        type="button"
        class="min-h-11 w-full rounded-lg border border-err/40 px-3 text-xs text-red-300"
        @click="confirmReset = true"
      >
        Restablecer progreso…
      </button>

      <p v-if="importMessage" class="text-xs text-slate-300" role="status">{{ importMessage }}</p>
    </section>

    <footer class="mt-auto pt-8 text-center text-[11px] text-slate-500">
      <p class="flex items-center justify-center gap-1.5">
        <UiIcon :name="store.offline ? 'offline' : 'online'" :size="14" :class="store.offline ? 'text-warn' : 'text-ok'" />
        {{ store.offline ? 'Sin conexión · el juego funciona offline' : 'En línea · el juego funciona offline tras la primera carga' }}
      </p>
      <p class="mt-1">Versión {{ version }} · ApuntesRedes · Sin registro ni publicidad</p>
    </footer>
  </div>
</template>
