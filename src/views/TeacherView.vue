<script setup lang="ts">
import { computed, ref } from 'vue'
import { useGameStore } from '@/stores/game'
import { campaigns, missionOrder } from '@/data/campaigns/campaigns'
import { getMission, missions } from '@/data/missions'
import { createPrng, normalizeSeed, shuffle } from '@/engine/core/prng'
import UiIcon from '@/components/common/UiIcon.vue'

const store = useGameStore()

const customText = ref('')
const importMessage = ref<string | null>(null)
const importErrors = ref<string[]>([])
const missionFile = ref<HTMLInputElement | null>(null)

const examSeed = ref('examen-2027')
const examCount = ref(5)
const examCampaign = ref('all')

function download(filename: string, content: string, mime: string): void {
  const blob = new Blob([content], { type: mime })
  const url = URL.createObjectURL(blob)
  const anchor = document.createElement('a')
  anchor.href = url
  anchor.download = filename
  anchor.click()
  URL.revokeObjectURL(url)
}

async function importMissionText(text: string): Promise<void> {
  importMessage.value = null
  importErrors.value = []
  let raw: unknown
  try {
    raw = JSON.parse(text)
  } catch {
    importMessage.value = 'El texto no es un JSON válido.'
    return
  }
  // Validación con Zod cargada bajo demanda para no incluirla en el bundle inicial.
  const { validateMission } = await import('@/engine/validation/validateMission')
  const result = validateMission(raw)
  if (!result.ok || !result.mission) {
    importMessage.value = 'La misión no es válida.'
    importErrors.value = result.errors.slice(0, 12)
    return
  }
  const saved = store.saveCustomMission(result.mission)
  importMessage.value = saved
    ? `Misión ${result.mission.id} importada y disponible para jugar.`
    : `Misión ${result.mission.id} importada, pero no se pudo guardar en este dispositivo.`
  customText.value = ''
}

async function onMissionFile(event: Event): Promise<void> {
  const input = event.target as HTMLInputElement
  const file = input.files?.[0]
  if (file) {
    try {
      await importMissionText(await file.text())
    } catch {
      importMessage.value = 'No se pudo leer el archivo.'
    }
  }
  input.value = ''
}

function exportMissions(): void {
  const all = [...missions, ...store.customMissions]
  download('packet-rescue-misiones.json', JSON.stringify(all, null, 2), 'application/json')
}

function playCustom(id: string): void {
  store.startMission(id)
}

function removeCustom(id: string): void {
  store.removeCustomMission(id)
}

const examPool = computed(() => {
  if (examCampaign.value === 'all') return missionOrder
  return campaigns.find((c) => c.id === examCampaign.value)?.missionIds ?? []
})

const examMissions = computed(() => {
  const prng = createPrng(normalizeSeed(examSeed.value.trim() || 'examen'))
  const count = Math.max(1, Math.min(examCount.value, examPool.value.length))
  return shuffle(prng, examPool.value)
    .slice(0, count)
    .map((id) => getMission(id))
    .filter((m): m is NonNullable<typeof m> => !!m)
})

function startExam(): void {
  if (examMissions.value.length === 0) return
  store.startExam(
    examMissions.value.map((m) => m.id),
    examSeed.value.trim() || 'examen',
  )
}

function exportExam(format: 'json' | 'csv'): void {
  const rows = examMissions.value.map((m) => ({ id: m.id, title: m.title, campaign: m.campaign, difficulty: m.difficulty }))
  if (format === 'json') {
    download(
      'packet-rescue-examen.json',
      JSON.stringify({ seed: examSeed.value, missions: rows }, null, 2),
      'application/json',
    )
    return
  }
  const csv = ['id,titulo,campana,dificultad', ...rows.map((r) => `${r.id},"${r.title.replace(/"/g, '""')}",${r.campaign},${r.difficulty}`)].join('\n')
  download('packet-rescue-examen.csv', csv, 'text/csv')
}

function exportReport(format: 'json' | 'csv'): void {
  const completed = store.save.progress.completed
  if (format === 'json') {
    download('packet-rescue-informe.json', JSON.stringify(store.save.progress, null, 2), 'application/json')
    return
  }
  const lines = ['mision,titulo,estrellas,mejor_intentos,intentos_completados,xp,fecha']
  for (const [id, p] of Object.entries(completed)) {
    const mission = getMission(id)
    const title = (mission?.title ?? '').replace(/"/g, '""')
    lines.push(`${id},"${title}",${p.stars},${p.bestMoves},${p.attempts},${p.bestXp},${p.completedAt}`)
  }
  download('packet-rescue-informe.csv', lines.join('\n'), 'text/csv')
}
</script>

<template>
  <div class="app-bg mx-auto flex min-h-dvh w-full max-w-md flex-col px-4 pb-10 pt-[calc(0.75rem+env(safe-area-inset-top))]">
    <header class="mb-4 flex items-center gap-2">
      <button
        type="button"
        class="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-line/50 bg-panel/60 text-slate-200 active:border-accent"
        aria-label="Volver al inicio"
        @click="store.goHome()"
      >
        <UiIcon name="back" :size="22" />
      </button>
      <div class="min-w-0 flex-1">
        <p class="font-display text-[10px] font-semibold uppercase tracking-[0.2em] text-accent">Packet Rescue</p>
        <h1 class="font-display text-xl font-bold leading-tight text-slate-50">Modo docente</h1>
      </div>
    </header>

    <div class="space-y-4">
      <section class="surface p-3" aria-label="Examen determinista">
        <h2 class="font-display text-sm font-semibold text-slate-50">Examen determinista</h2>
        <p class="mt-1 text-xs leading-snug text-slate-400">
          La misma semilla genera siempre el mismo examen. Durante el examen las pistas están desactivadas y no se guarda progreso.
        </p>
        <label class="mt-3 block text-xs text-slate-300">
          Semilla
          <input
            v-model="examSeed"
            type="text"
            class="mt-1 min-h-11 w-full rounded-xl border border-line/60 bg-panel2 px-3 text-sm text-slate-100"
            aria-label="Semilla del examen"
          />
        </label>
        <div class="mt-2 grid grid-cols-2 gap-2">
          <label class="block text-xs text-slate-300">
            Nº de misiones
            <select
              v-model.number="examCount"
              class="mt-1 min-h-11 w-full rounded-xl border border-line/60 bg-panel2 px-2 text-sm text-slate-100"
              aria-label="Número de misiones del examen"
            >
              <option :value="3">3</option>
              <option :value="5">5</option>
              <option :value="10">10</option>
            </select>
          </label>
          <label class="block text-xs text-slate-300">
            Campaña
            <select
              v-model="examCampaign"
              class="mt-1 min-h-11 w-full rounded-xl border border-line/60 bg-panel2 px-2 text-sm text-slate-100"
              aria-label="Campaña del examen"
            >
              <option value="all">Todas</option>
              <option v-for="c in campaigns" :key="c.id" :value="c.id">{{ c.title }}</option>
            </select>
          </label>
        </div>
        <p class="mt-2 text-xs text-slate-400">Misiones: {{ examMissions.map((m) => m.id).join(', ') || '—' }}</p>
        <button type="button" class="btn btn-primary mt-3 min-h-12 w-full" :disabled="examMissions.length === 0" @click="startExam">
          <UiIcon name="play" :size="17" /> Comenzar examen
        </button>
        <div class="mt-2 flex gap-2">
          <button type="button" class="btn btn-ghost min-h-11 flex-1 px-2 text-xs" @click="exportExam('json')">Examen JSON</button>
          <button type="button" class="btn btn-ghost min-h-11 flex-1 px-2 text-xs" @click="exportExam('csv')">Examen CSV</button>
        </div>
      </section>

      <section class="surface p-3" aria-label="Importar misión">
        <h2 class="font-display text-sm font-semibold text-slate-50">Importar misión personalizada</h2>
        <p class="mt-1 text-xs leading-snug text-slate-400">
          Pega el JSON de una misión o elige un archivo. Se valida el esquema y la solución de referencia antes de guardarla.
        </p>
        <textarea
          v-model="customText"
          rows="4"
          class="mt-2 w-full rounded-xl border border-line/60 bg-panel2 p-2 font-mono text-xs text-slate-100"
          aria-label="JSON de la misión"
          placeholder="Pega aquí el JSON de la misión"
        ></textarea>
        <div class="mt-2 flex gap-2">
          <button type="button" class="btn btn-primary min-h-11 flex-1 px-2 text-xs" :disabled="!customText.trim()" @click="importMissionText(customText)">
            Validar e importar
          </button>
          <button type="button" class="btn btn-ghost min-h-11 flex-1 px-2 text-xs" @click="missionFile?.click()">Elegir archivo</button>
          <input ref="missionFile" type="file" accept=".json,application/json" class="hidden" aria-hidden="true" @change="onMissionFile" />
        </div>
        <p v-if="importMessage" class="mt-2 text-xs text-slate-200" role="status">{{ importMessage }}</p>
        <ul v-if="importErrors.length" class="mt-2 list-disc space-y-1 pl-5 text-xs text-red-300">
          <li v-for="(err, i) in importErrors" :key="i">{{ err }}</li>
        </ul>
        <button type="button" class="btn btn-ghost mt-2 min-h-11 w-full px-2 text-xs" @click="exportMissions">
          Exportar todas las misiones (JSON)
        </button>
      </section>

      <section class="surface p-3" aria-label="Misiones personalizadas">
        <h2 class="font-display text-sm font-semibold text-slate-50">Misiones personalizadas ({{ store.customMissions.length }})</h2>
        <p v-if="store.customMissions.length === 0" class="mt-1 text-xs text-slate-400">Todavía no hay misiones importadas.</p>
        <ul v-else class="mt-2 space-y-2">
          <li v-for="m in store.customMissions" :key="m.id" class="surface-2 flex items-center gap-2 p-2">
            <div class="min-w-0 flex-1">
              <p class="font-mono text-[11px] text-accent">Ticket #{{ m.id }}</p>
              <p class="truncate text-sm text-slate-100">{{ m.title }}</p>
            </div>
            <button type="button" class="btn btn-primary min-h-11 px-3 text-xs" @click="playCustom(m.id)">Jugar</button>
            <button type="button" class="btn btn-ghost min-h-11 px-3 text-xs" :aria-label="`Eliminar misión ${m.id}`" @click="removeCustom(m.id)">
              Eliminar
            </button>
          </li>
        </ul>
      </section>

      <section class="surface p-3" aria-label="Informe de progreso">
        <h2 class="font-display text-sm font-semibold text-slate-50">Informe de progreso</h2>
        <p class="mt-1 text-xs leading-snug text-slate-400">Exporta el progreso guardado en este dispositivo para revisarlo o compartirlo.</p>
        <div class="mt-2 flex gap-2">
          <button type="button" class="btn btn-ghost min-h-11 flex-1 px-2 text-xs" @click="exportReport('json')">Informe JSON</button>
          <button type="button" class="btn btn-ghost min-h-11 flex-1 px-2 text-xs" @click="exportReport('csv')">Informe CSV</button>
        </div>
      </section>
    </div>
  </div>
</template>
