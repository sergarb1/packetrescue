<script setup lang="ts">
import { computed } from 'vue'
import { useGameStore } from '@/stores/game'
import UiIcon from '@/components/common/UiIcon.vue'
import { starterTip, theoryCards } from '@/utils/lessons'

const store = useGameStore()
const mission = computed(() => store.currentMission)
const session = computed(() => store.session)
const evaluation = computed(() => session.value?.lastEvaluation ?? null)
const theory = computed(() => (mission.value ? theoryCards(mission.value.curriculum.topics).slice(0, 2) : []))
const quickTip = computed(() => (mission.value ? starterTip(mission.value.curriculum.topics) : ''))

const kindLabels: Record<string, string> = {
  diagnostic: 'Diagnóstico',
  repair: 'Reparación',
  hint: 'Pista',
  undo: 'Deshacer',
}

</script>

<template>
  <div v-if="mission && session" class="space-y-4">
    <section>
      <h3 class="mb-1.5 flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-accent">
        <UiIcon name="ticket" :size="14" /> Ticket #{{ mission.id }}
      </h3>
      <p class="text-sm leading-relaxed text-slate-200">{{ mission.description }}</p>
    </section>

    <section class="rounded-xl border border-accent/30 bg-accent/5 p-3">
      <h3 class="mb-1.5 flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-accent">
        <UiIcon name="guide" :size="14" /> Teoría rápida
      </h3>
      <p class="text-xs leading-snug text-slate-300">
        <span class="font-semibold text-slate-100">Pista exprés:</span> {{ quickTip }}
      </p>
      <div v-for="card in theory" :key="card.title" class="mt-2.5 border-t border-line/40 pt-2.5">
        <p class="text-xs font-semibold text-slate-100">{{ card.title }}</p>
        <p class="mt-0.5 text-xs leading-relaxed text-slate-300">{{ card.text }}</p>
      </div>
    </section>

    <section class="border-t border-line/40 pt-3">
      <h3 class="mb-1.5 text-[11px] font-semibold uppercase tracking-wider text-slate-400">Síntomas comunicados</h3>
      <ul class="list-disc space-y-1 pl-5 text-sm text-slate-300">
        <li v-for="symptom in mission.symptoms" :key="symptom">{{ symptom }}</li>
      </ul>
    </section>

    <section class="border-t border-line/40 pt-3">
      <h3 class="mb-1.5 text-[11px] font-semibold uppercase tracking-wider text-slate-400">Condiciones de cierre</h3>
      <ul v-if="evaluation" class="space-y-2">
        <li v-for="(leaf, index) in evaluation.leaves" :key="index" class="flex gap-2 text-sm">
          <UiIcon
            :name="leaf.satisfied ? 'check' : 'cross'"
            :size="16"
            class="mt-0.5 shrink-0"
            :class="leaf.satisfied ? 'text-ok' : 'text-err'"
          />
          <div class="min-w-0">
            <p :class="leaf.satisfied ? 'text-slate-200' : 'text-slate-300'">{{ leaf.label }}</p>
            <p v-if="!leaf.satisfied && leaf.detail" class="mt-0.5 break-words text-xs text-slate-400">{{ leaf.detail }}</p>
          </div>
        </li>
      </ul>
      <ul v-else class="list-disc space-y-1 pl-5 text-sm text-slate-300">
        <li v-for="objective in mission.objectives" :key="objective">{{ objective }}</li>
      </ul>
      <p class="mt-2 text-xs leading-snug text-slate-400">
        La comprobación analiza el estado real de la red. No muestra la configuración correcta.
      </p>
    </section>

    <section class="border-t border-line/40 pt-3">
      <h3 class="mb-1.5 text-[11px] font-semibold uppercase tracking-wider text-slate-400">Historial de intervenciones</h3>
      <p v-if="session.history.length === 0" class="text-sm text-slate-400">Sin intervenciones todavía.</p>
      <ol v-else class="max-h-40 space-y-1 overflow-y-auto pr-1 text-xs text-slate-300">
        <li v-for="(entry, index) in session.history" :key="entry.id" class="flex gap-2">
          <span class="shrink-0 font-mono text-slate-500">{{ index + 1 }}.</span>
          <span class="shrink-0 font-semibold text-slate-400">{{ kindLabels[entry.kind] }}:</span>
          <span class="min-w-0 break-words">{{ entry.label }}</span>
        </li>
      </ol>
    </section>

    <p class="rounded-xl border border-line/50 bg-panel2/60 px-3 py-2.5 text-xs leading-snug text-slate-300">
      Cuando creas que la red funciona, pulsa <span class="font-semibold text-slate-100">«Verificar y cerrar ticket»</span>, fijo
      en la parte inferior de la pantalla.
    </p>
  </div>
</template>
