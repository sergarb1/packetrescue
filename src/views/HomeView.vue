<script setup lang="ts">
import { computed, ref } from 'vue'
import { useGameStore } from '@/stores/game'
import { missionOrder } from '@/data/campaigns/campaigns'
import { getMission } from '@/data/missions'
import TricksPanel from '@/components/guides/TricksPanel.vue'
import UiIcon from '@/components/common/UiIcon.vue'
import { useInstall } from '@/composables/useInstall'
import { GENERATOR_TEMPLATES } from '@/engine/generator/variants'
import { computeCampaignStats, computeGlobalStats, computeTopicStats, evaluateAchievements, summaryCounts } from '@/utils/progress'

const store = useGameStore()
const { canInstall, installed, installApp } = useInstall()
const showSettings = ref(false)
const showGuide = ref(false)
const showInstall = ref(false)
const showAchievements = ref(false)
const showPractice = ref(false)
const practiceTemplate = ref(GENERATOR_TEMPLATES[0]?.id ?? 'gateway')
const practiceSeed = ref('1')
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

interface QuickMission {
  id: string
  title: string
  completed: boolean
  stars: number
  next: boolean
}

const quickMissions = computed<QuickMission[]>(() => {
  const list: QuickMission[] = []
  for (const id of missionOrder) {
    const mission = getMission(id)
    if (!mission) continue
    const progress = store.save.progress.completed[id]
    list.push({
      id,
      title: mission.title,
      completed: !!progress,
      stars: progress?.stars ?? 0,
      next: !progress && id === store.nextIncompleteMissionId,
    })
  }
  return list
})

function openQuickMission(item: QuickMission): void {
  store.startMission(item.id)
}

const achievements = computed(() => evaluateAchievements(store.save))
const achievementCounts = computed(() => summaryCounts(store.save))
const campaignStats = computed(() => computeCampaignStats(store.save))
const topicStats = computed(() => computeTopicStats(store.save).slice(0, 8))
const globalStats = computed(() => computeGlobalStats(store.save))

function startPractice(): void {
  if (store.startPractice(practiceTemplate.value, practiceSeed.value.trim() || '1')) {
    showPractice.value = false
  }
}

async function handleInstall(): Promise<void> {
  await installApp()
  if (installed.value) showInstall.value = false
}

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
        v-if="!installed"
        type="button"
        class="flex min-h-14 w-full items-center gap-3 rounded-2xl border border-accent/30 bg-accent/[0.06] px-3 py-2.5 text-left transition-colors active:border-accent"
        @click="showInstall = true"
      >
        <span class="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-accent/15 text-accent">
          <UiIcon name="download" :size="19" />
        </span>
        <span class="min-w-0 flex-1">
          <span class="block text-sm font-semibold text-slate-100">Instalar aplicación</span>
          <span class="block text-[11px] text-slate-400">Opcional: puedes jugar sin instalar</span>
        </span>
        <UiIcon name="chevron-right" :size="16" class="shrink-0 text-slate-500" />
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
      <div class="grid grid-cols-2 gap-2.5">
        <button type="button" class="btn btn-ghost min-h-12" @click="showAchievements = true">
          <UiIcon name="star-filled" :size="17" class="text-warn" />
          Logros
          <span class="font-mono text-[10px] text-slate-400">{{ achievementCounts.unlocked }}/{{ achievementCounts.total }}</span>
        </button>
        <button type="button" class="btn btn-ghost min-h-12" @click="showPractice = true">
          <UiIcon name="spark" :size="17" />
          Práctica infinita
        </button>
      </div>
      <button type="button" class="btn btn-ghost min-h-12 w-full" @click="store.goTeacher()">
        <UiIcon name="guide" :size="17" />
        Modo docente
      </button>
    </nav>

    <section class="surface mt-4 p-3" aria-label="Elegir misión rápidamente">
      <div class="mb-2.5 flex items-center justify-between gap-2 px-1">
        <div class="min-w-0">
          <h2 class="font-display text-sm font-semibold text-slate-50">Elige misión</h2>
          <p class="text-[11px] text-slate-400">Todos los tickets están disponibles: toca uno para entrar</p>
        </div>
        <button type="button" class="chip min-h-9 shrink-0 bg-panel2 px-3 text-slate-200" @click="store.goCampaign()">
          Ver campaña
        </button>
      </div>
      <div class="grid grid-cols-4 gap-2">
        <button
          v-for="item in quickMissions"
          :key="item.id"
          type="button"
          class="relative flex min-h-16 flex-col items-center justify-center gap-0.5 rounded-xl border px-1 py-1.5 transition-colors"
          :class="
            item.next
              ? 'border-accent/70 bg-accent/10 active:border-accent'
              : 'border-line/60 bg-panel2/70 active:border-accent'
          "
          :aria-label="`Ir al ticket ${item.id}: ${item.title}`"
          @click="openQuickMission(item)"
        >
          <span
            class="font-display text-base font-bold leading-none"
            :class="item.completed ? 'text-ok' : 'text-slate-50'"
          >
            {{ item.id }}
          </span>
          <span v-if="item.completed" class="flex items-center gap-0.5" aria-hidden="true">
            <UiIcon
              v-for="i in 3"
              :key="i"
              :name="i <= item.stars ? 'star-filled' : 'star'"
              :size="9"
              :class="i <= item.stars ? 'text-warn' : 'text-slate-600'"
            />
          </span>
          <span v-else class="text-[9px] font-semibold uppercase tracking-wide text-accent">
            {{ item.next ? 'Siguiente' : 'Abrir' }}
          </span>
        </button>
      </div>
    </section>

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
          Instalar es opcional: puedes jugar sin instalar. En iPhone o iPad: toca Compartir y elige «Añadir a pantalla de inicio».
        </p>
      </section>
    </Transition>

    <footer class="mt-auto pt-8 text-center text-[11px] text-slate-500">
      <p class="flex items-center justify-center gap-1.5">
        <UiIcon :name="store.offline ? 'offline' : 'online'" :size="14" :class="store.offline ? 'text-warn' : 'text-ok'" />
        {{ store.offline ? 'Sin conexión · el juego funciona offline' : 'En línea · el juego funciona offline tras la primera carga' }}
      </p>
      <p class="mt-1">
        Versión {{ version }} ·
        <a
          href="https://sergarb1.github.io/ApuntesRedes/"
          target="_blank"
          rel="noopener noreferrer"
          class="text-slate-400 underline decoration-dotted underline-offset-2 hover:text-accent"
        >ApuntesRedes</a>
        · Sin registro ni publicidad
      </p>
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

    <Transition name="fade">
      <div
        v-if="showInstall"
        class="overlay fixed inset-0 z-40 flex items-end justify-center sm:items-center"
        role="dialog"
        aria-modal="true"
        aria-labelledby="install-title"
        @click.self="showInstall = false"
      >
        <div class="flex max-h-[86dvh] w-full max-w-md flex-col overflow-hidden rounded-t-2xl border border-line/70 bg-panel sm:rounded-2xl">
          <div class="mx-auto mt-2 h-1 w-10 rounded-full bg-line2 sm:hidden"></div>
          <header class="flex items-center justify-between gap-2 px-4 pb-2 pt-2.5">
            <div class="flex min-w-0 items-center gap-2.5">
              <span class="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-accent/15 text-accent">
                <UiIcon name="download" :size="20" />
              </span>
              <div class="min-w-0">
                <h2 id="install-title" class="font-display text-base font-semibold text-slate-50">Instalar Packet Rescue</h2>
                <p class="text-xs text-slate-400">Acceso desde tu pantalla de inicio</p>
              </div>
            </div>
            <button
              type="button"
              class="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-slate-300 hover:bg-panel2"
              aria-label="Cerrar instalación"
              @click="showInstall = false"
            >
              <UiIcon name="close" :size="20" />
            </button>
          </header>
          <div class="min-h-0 flex-1 space-y-3 overflow-y-auto px-4 pb-5 pt-1">
            <p class="lesson">
              <strong class="font-semibold text-slate-100">Puedes jugar sin instalar.</strong>
              La app funciona en el navegador y guarda tu progreso igual. Instalar solo añade un icono en tu pantalla de inicio.
            </p>

            <div v-if="canInstall" class="grid gap-2">
              <button type="button" class="btn btn-primary min-h-12 w-full text-base" @click="handleInstall">
                <UiIcon name="download" :size="18" />
                Instalar ahora
              </button>
              <button type="button" class="btn btn-ghost min-h-12 w-full" @click="showInstall = false">
                Seguir jugando sin instalar
              </button>
            </div>

            <template v-else>
              <div class="space-y-2">
                <div class="surface-2 flex items-start gap-3 p-3">
                  <UiIcon name="device-pc" :size="18" class="mt-0.5 shrink-0 text-accent" />
                  <p class="text-xs leading-snug text-slate-300">
                    <strong class="block text-sm font-semibold text-slate-100">En iPhone o iPad</strong>
                    Toca Compartir y elige «Añadir a pantalla de inicio».
                  </p>
                </div>
                <div class="surface-2 flex items-start gap-3 p-3">
                  <UiIcon name="grid" :size="18" class="mt-0.5 shrink-0 text-accent" />
                  <p class="text-xs leading-snug text-slate-300">
                    <strong class="block text-sm font-semibold text-slate-100">En Android o en un ordenador</strong>
                    Abre el menú del navegador y elige «Instalar aplicación» o «Añadir a pantalla de inicio».
                  </p>
                </div>
              </div>
              <button type="button" class="btn btn-primary min-h-12 w-full text-base" @click="showInstall = false">
                Entendido, seguir jugando
              </button>
            </template>

            <p class="px-1 text-[11px] leading-snug text-slate-400">
              Ventajas de instalar: se abre desde tu inicio y a pantalla completa. No hace falta para jugar.
            </p>
          </div>
        </div>
      </div>
    </Transition>

    <Transition name="fade">
      <div
        v-if="showPractice"
        class="overlay fixed inset-0 z-40 flex items-end justify-center sm:items-center"
        role="dialog"
        aria-modal="true"
        aria-labelledby="practice-title"
        @click.self="showPractice = false"
      >
        <div class="flex max-h-[86dvh] w-full max-w-md flex-col overflow-hidden rounded-t-2xl border border-line/70 bg-panel sm:rounded-2xl">
          <div class="mx-auto mt-2 h-1 w-10 rounded-full bg-line2 sm:hidden"></div>
          <header class="flex items-center justify-between gap-2 px-4 py-2.5">
            <div class="min-w-0">
              <h2 id="practice-title" class="font-display text-base font-semibold text-slate-50">Práctica infinita</h2>
              <p class="text-xs text-slate-400">Variantes procedurales: misma semilla, mismo ticket</p>
            </div>
            <button
              type="button"
              class="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-slate-300 hover:bg-panel2"
              aria-label="Cerrar práctica"
              @click="showPractice = false"
            >
              <UiIcon name="close" :size="20" />
            </button>
          </header>
          <div class="min-h-0 flex-1 space-y-3 overflow-y-auto px-4 pb-5 pt-1">
            <p class="lesson">La práctica procedural no guarda progreso ni estrellas: sirve para entrenar el diagnóstico con tickets nuevos.</p>
            <label class="block text-xs text-slate-300">
              Tipo de incidencia
              <select
                v-model="practiceTemplate"
                class="mt-1 min-h-11 w-full rounded-xl border border-line/60 bg-panel2 px-2 text-sm text-slate-100"
                aria-label="Plantilla de práctica"
              >
                <option v-for="t in GENERATOR_TEMPLATES" :key="t.id" :value="t.id">{{ t.label }}</option>
              </select>
            </label>
            <label class="block text-xs text-slate-300">
              Semilla
              <input
                v-model="practiceSeed"
                type="text"
                class="mt-1 min-h-11 w-full rounded-xl border border-line/60 bg-panel2 px-3 text-sm text-slate-100"
                aria-label="Semilla de práctica"
              />
            </label>
            <button type="button" class="btn btn-primary min-h-12 w-full text-base" @click="startPractice">
              <UiIcon name="play" :size="18" /> Empezar práctica
            </button>
          </div>
        </div>
      </div>
    </Transition>

    <Transition name="fade">
      <div
        v-if="showAchievements"
        class="overlay fixed inset-0 z-40 flex items-end justify-center sm:items-center"
        role="dialog"
        aria-modal="true"
        aria-labelledby="achievements-title"
        @click.self="showAchievements = false"
      >
        <div class="flex max-h-[86dvh] w-full max-w-md flex-col overflow-hidden rounded-t-2xl border border-line/70 bg-panel sm:rounded-2xl">
          <div class="mx-auto mt-2 h-1 w-10 rounded-full bg-line2 sm:hidden"></div>
          <header class="flex items-center justify-between gap-2 px-4 py-2.5">
            <div class="min-w-0">
              <h2 id="achievements-title" class="font-display text-base font-semibold text-slate-50">Logros y progreso</h2>
              <p class="text-xs text-slate-400">{{ achievementCounts.unlocked }} de {{ achievementCounts.total }} logros desbloqueados</p>
            </div>
            <button
              type="button"
              class="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-slate-300 hover:bg-panel2"
              aria-label="Cerrar logros"
              @click="showAchievements = false"
            >
              <UiIcon name="close" :size="20" />
            </button>
          </header>
          <div class="min-h-0 flex-1 space-y-4 overflow-y-auto px-4 pb-5 pt-1">
            <section aria-label="Logros">
              <h3 class="mb-2 text-[11px] font-semibold uppercase tracking-wider text-slate-400">Logros</h3>
              <ul class="space-y-2">
                <li
                  v-for="a in achievements"
                  :key="a.id"
                  class="surface-2 flex items-start gap-2.5 p-2.5"
                  :class="a.unlocked ? '' : 'opacity-70'"
                >
                  <UiIcon :name="a.unlocked ? 'star-filled' : 'star'" :size="16" :class="a.unlocked ? 'mt-0.5 shrink-0 text-warn' : 'mt-0.5 shrink-0 text-slate-500'" />
                  <div class="min-w-0 flex-1">
                    <p class="text-sm font-semibold text-slate-100">{{ a.title }}</p>
                    <p class="text-xs text-slate-400">{{ a.description }}</p>
                  </div>
                  <span class="shrink-0 font-mono text-[11px]" :class="a.unlocked ? 'text-ok' : 'text-slate-500'">{{ a.progress }}</span>
                </li>
              </ul>
            </section>
            <section aria-label="Actividad">
              <h3 class="mb-2 text-[11px] font-semibold uppercase tracking-wider text-slate-400">Actividad</h3>
              <ul class="grid grid-cols-3 gap-2">
                <li class="surface-2 p-2.5 text-center">
                  <p class="font-mono text-base font-semibold text-slate-100">{{ globalStats.repairs }}</p>
                  <p class="text-[11px] text-slate-400">Reparaciones</p>
                </li>
                <li class="surface-2 p-2.5 text-center">
                  <p class="font-mono text-base font-semibold text-slate-100">{{ globalStats.diagnostics }}</p>
                  <p class="text-[11px] text-slate-400">Diagnósticos</p>
                </li>
                <li class="surface-2 p-2.5 text-center">
                  <p class="font-mono text-base font-semibold text-slate-100">{{ globalStats.hints }}</p>
                  <p class="text-[11px] text-slate-400">Pistas</p>
                </li>
              </ul>
            </section>
            <section aria-label="Estadísticas por campaña">
              <h3 class="mb-2 text-[11px] font-semibold uppercase tracking-wider text-slate-400">Por campaña</h3>
              <ul class="space-y-2">
                <li v-for="c in campaignStats" :key="c.id" class="surface-2 p-2.5">
                  <div class="flex items-center justify-between gap-2 text-xs">
                    <span class="min-w-0 truncate text-slate-100">{{ c.title }}</span>
                    <span class="shrink-0 font-mono text-slate-400">{{ c.completed }}/{{ c.total }} · {{ c.stars }}/{{ c.maxStars }} ★</span>
                  </div>
                  <div class="mt-1.5 h-1.5 overflow-hidden rounded-full bg-panel">
                    <div class="h-full rounded-full bg-accent" :style="{ width: c.percent + '%' }"></div>
                  </div>
                </li>
              </ul>
            </section>
            <section v-if="topicStats.length" aria-label="Estadísticas por tema">
              <h3 class="mb-2 text-[11px] font-semibold uppercase tracking-wider text-slate-400">Por tema</h3>
              <ul class="flex flex-wrap gap-1.5">
                <li v-for="t in topicStats" :key="t.topic" class="chip bg-panel2 text-[11px] text-slate-300">
                  {{ t.topic }} <span class="font-mono text-slate-500">{{ t.completed }}/{{ t.total }}</span>
                </li>
              </ul>
            </section>
          </div>
        </div>
      </div>
    </Transition>
  </div>
</template>
