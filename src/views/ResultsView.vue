<script setup lang="ts">
import { computed } from 'vue'
import { useGameStore } from '@/stores/game'
import UiIcon from '@/components/common/UiIcon.vue'

const store = useGameStore()
const result = computed(() => store.result)

function formatTime(total: number): string {
  const minutes = Math.floor(total / 60)
  const seconds = total % 60
  return minutes > 0 ? `${minutes} min ${seconds.toString().padStart(2, '0')} s` : `${seconds} s`
}
</script>

<template>
  <div v-if="result" class="app-bg mx-auto flex min-h-dvh w-full max-w-md flex-col px-4 pb-8 pt-[calc(1.25rem+env(safe-area-inset-top))]">
    <header class="mb-4 text-center">
      <span class="chip border border-ok/30 bg-ok/10 text-green-300">
        <UiIcon name="check" :size="13" /> Ticket #{{ result.missionId }} resuelto
      </span>
      <span v-if="result.mode === 'exam'" class="chip ml-1 border border-warn/40 bg-warn/10 text-amber-200">Examen</span>
      <span v-else-if="result.mode === 'practice'" class="chip ml-1 border border-line/60 bg-panel2 text-slate-300">Práctica</span>
      <h1 class="mt-3 font-display text-3xl font-bold leading-none tracking-tight text-slate-50">¡Ticket resuelto!</h1>
      <p class="mt-2 text-sm text-slate-300">Ticket #{{ result.missionId }} · {{ result.title }}</p>
      <div class="mt-4 flex items-center justify-center gap-1.5" :aria-label="`${result.stars} de 3 estrellas`">
        <UiIcon
          v-for="i in 3"
          :key="i"
          :name="i <= result.stars ? 'star-filled' : 'star'"
          :size="38"
          :class="i <= result.stars ? 'text-warn drop-shadow-[0_0_10px_rgba(251,191,36,0.45)]' : 'text-slate-700'"
        />
      </div>
      <p v-if="result.newBest" class="mt-3 inline-block rounded-full bg-accent/15 px-3 py-1 text-xs font-semibold text-accent">
        ¡Nuevo mejor resultado!
      </p>
    </header>

    <section class="mb-3 grid grid-cols-3 gap-2 text-center" aria-label="Resumen de la misión">
      <div class="surface p-3">
        <p class="font-mono text-2xl font-bold leading-none text-slate-100">{{ result.moves }}</p>
        <p class="mt-1.5 text-[10px] uppercase tracking-wider text-slate-400">Intervenciones</p>
      </div>
      <div class="surface p-3">
        <p class="font-mono text-2xl font-bold leading-none text-slate-100">{{ result.hintsUsed }}</p>
        <p class="mt-1.5 text-[10px] uppercase tracking-wider text-slate-400">Pistas</p>
      </div>
      <div class="surface p-3">
        <p class="font-mono text-2xl font-bold leading-none text-accent">+{{ result.xpEarned }}</p>
        <p class="mt-1.5 text-[10px] uppercase tracking-wider text-slate-400">XP</p>
      </div>
    </section>
    <p class="mb-4 text-center text-xs leading-snug text-slate-400">
      Tiempo: {{ formatTime(result.elapsedSeconds) }} · XP total: {{ result.xpTotal }} · Rango:
      <span class="font-semibold text-slate-200">{{ store.rank.current.name }}</span>
    </p>

    <section class="surface selectable space-y-3.5 p-4 text-[15px] leading-relaxed">
      <div>
        <h2 class="mb-1 flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-accent">
          <UiIcon name="activity" :size="14" /> ¿Qué estaba ocurriendo?
        </h2>
        <p class="text-slate-200">{{ result.debrief.cause }}</p>
      </div>
      <div class="border-t border-line/40 pt-3">
        <h2 class="mb-1 text-[11px] font-semibold uppercase tracking-wider text-accent">¿Por qué fallaba?</h2>
        <p class="text-slate-200">{{ result.debrief.why }}</p>
      </div>
      <div class="border-t border-line/40 pt-3">
        <h2 class="mb-1 text-[11px] font-semibold uppercase tracking-wider text-accent">¿Qué has aprendido?</h2>
        <p class="text-slate-200">{{ result.debrief.concept }}</p>
      </div>
      <div v-if="result.debrief.commonMistakes.length > 0" class="border-t border-line/40 pt-3">
        <h2 class="mb-1 text-[11px] font-semibold uppercase tracking-wider text-warn">Errores habituales</h2>
        <ul class="list-disc space-y-1 pl-5 text-slate-300">
          <li v-for="mistake in result.debrief.commonMistakes" :key="mistake">{{ mistake }}</li>
        </ul>
      </div>
    </section>

    <section v-if="result.repairs.length > 0" class="surface mt-3 p-4">
      <h2 class="mb-2 text-[11px] font-semibold uppercase tracking-wider text-slate-400">Intervenciones realizadas</h2>
      <ol class="space-y-1.5 text-xs text-slate-300">
        <li v-for="(item, index) in result.repairs" :key="index" class="flex gap-2">
          <span class="shrink-0 font-mono text-slate-500">{{ index + 1 }}.</span>
          <span class="min-w-0 break-words">{{ item.message }}</span>
        </li>
      </ol>
    </section>

    <section class="surface mt-3 p-4">
      <h2 class="mb-2 text-[11px] font-semibold uppercase tracking-wider text-slate-400">Objetivos comprobados</h2>
      <ul class="space-y-1.5 text-xs">
        <li v-for="(leaf, index) in result.leaves" :key="index" class="flex items-start gap-2">
          <UiIcon name="check" :size="14" class="mt-0.5 shrink-0 text-ok" />
          <span class="text-slate-300">{{ leaf.label }}</span>
        </li>
      </ul>
    </section>

    <a
      v-if="result.apuntesUrl"
      :href="result.apuntesUrl"
      target="_blank"
      rel="noopener noreferrer"
      class="btn btn-ghost mt-3 w-full border-srv/40 text-srv"
    >
      <UiIcon name="link" :size="16" /> Repasar el concepto en ApuntesRedes
    </a>

    <div class="mt-4 space-y-2.5">
      <button
        v-if="result.nextMissionId || result.mode === 'exam'"
        type="button"
        class="btn btn-primary min-h-12 w-full py-3 text-base"
        @click="store.nextMission()"
      >
        {{ result.mode === 'exam' ? (result.nextMissionId ? 'Siguiente misión del examen' : 'Terminar examen') : 'Siguiente misión' }}
        <UiIcon name="chevron-right" :size="18" />
      </button>
      <button type="button" class="btn btn-ghost min-h-12 w-full" @click="store.retryMission()">
        <UiIcon name="replay" :size="16" /> Repetir misión
      </button>
      <button type="button" class="btn btn-quiet min-h-12 w-full" @click="store.goCampaign()">Volver a la campaña</button>
    </div>
  </div>

  <div v-else class="app-bg mx-auto flex min-h-dvh w-full max-w-md flex-col items-center justify-center gap-4 px-4 text-center">
    <p class="text-sm text-slate-300">No hay ningún resultado que mostrar.</p>
    <button type="button" class="btn btn-primary" @click="store.goHome()">Volver al inicio</button>
  </div>
</template>
