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
  <div v-if="result" class="safe-top mx-auto flex min-h-dvh w-full max-w-md flex-col px-4 pb-8 pt-6">
    <header class="mb-4 text-center">
      <p class="text-xs font-semibold uppercase tracking-[0.2em] text-ok">Ticket resuelto</p>
      <h1 class="mt-1 text-2xl font-black">¡Ticket resuelto!</h1>
      <p class="mt-1 text-sm text-slate-300">Ticket #{{ result.missionId }} · {{ result.title }}</p>
      <div class="mt-3 flex items-center justify-center gap-1" :aria-label="`${result.stars} de 3 estrellas`">
        <UiIcon
          v-for="i in 3"
          :key="i"
          :name="i <= result.stars ? 'star-filled' : 'star'"
          :size="34"
          :class="i <= result.stars ? 'text-warn' : 'text-slate-700'"
        />
      </div>
      <p v-if="result.newBest" class="mt-2 inline-block rounded-full bg-accent/15 px-3 py-1 text-xs font-semibold text-accent">
        ¡Nuevo mejor resultado!
      </p>
    </header>

    <section class="mb-4 grid grid-cols-3 gap-2 text-center" aria-label="Resumen de la misión">
      <div class="rounded-xl border border-slate-700/60 bg-panel p-3">
        <p class="font-mono text-xl font-bold text-slate-100">{{ result.moves }}</p>
        <p class="text-[10px] uppercase tracking-wider text-slate-400">Intervenciones</p>
      </div>
      <div class="rounded-xl border border-slate-700/60 bg-panel p-3">
        <p class="font-mono text-xl font-bold text-slate-100">{{ result.hintsUsed }}</p>
        <p class="text-[10px] uppercase tracking-wider text-slate-400">Pistas</p>
      </div>
      <div class="rounded-xl border border-slate-700/60 bg-panel p-3">
        <p class="font-mono text-xl font-bold text-accent">+{{ result.xpEarned }}</p>
        <p class="text-[10px] uppercase tracking-wider text-slate-400">XP</p>
      </div>
    </section>
    <p class="mb-4 text-center text-xs text-slate-400">
      Tiempo: {{ formatTime(result.elapsedSeconds) }} · XP total: {{ result.xpTotal }} · Rango: {{ store.rank.current.name }}
    </p>

    <section class="selectable space-y-3 rounded-xl border border-slate-700/60 bg-panel p-4 text-sm leading-relaxed">
      <div>
        <h2 class="mb-1 text-xs font-semibold uppercase tracking-wider text-accent">¿Qué estaba ocurriendo?</h2>
        <p class="text-slate-200">{{ result.debrief.cause }}</p>
      </div>
      <div>
        <h2 class="mb-1 text-xs font-semibold uppercase tracking-wider text-accent">¿Por qué fallaba?</h2>
        <p class="text-slate-200">{{ result.debrief.why }}</p>
      </div>
      <div>
        <h2 class="mb-1 text-xs font-semibold uppercase tracking-wider text-accent">¿Qué has aprendido?</h2>
        <p class="text-slate-200">{{ result.debrief.concept }}</p>
      </div>
      <div v-if="result.debrief.commonMistakes.length > 0">
        <h2 class="mb-1 text-xs font-semibold uppercase tracking-wider text-warn">Errores habituales</h2>
        <ul class="list-disc space-y-1 pl-5 text-slate-300">
          <li v-for="mistake in result.debrief.commonMistakes" :key="mistake">{{ mistake }}</li>
        </ul>
      </div>
    </section>

    <section v-if="result.repairs.length > 0" class="mt-3 rounded-xl border border-slate-700/60 bg-panel p-4">
      <h2 class="mb-1.5 text-xs font-semibold uppercase tracking-wider text-slate-400">Intervenciones realizadas</h2>
      <ol class="space-y-1 text-xs text-slate-300">
        <li v-for="(item, index) in result.repairs" :key="index" class="flex gap-2">
          <span class="shrink-0 text-slate-500">{{ index + 1 }}.</span>
          <span class="min-w-0 break-words">{{ item.message }}</span>
        </li>
      </ol>
    </section>

    <section class="mt-3 rounded-xl border border-slate-700/60 bg-panel p-4">
      <h2 class="mb-1.5 text-xs font-semibold uppercase tracking-wider text-slate-400">Objetivos comprobados</h2>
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
      class="mt-3 flex min-h-11 items-center justify-center gap-2 rounded-xl border border-srv/50 px-4 text-sm text-srv"
    >
      <UiIcon name="link" :size="16" /> Repasar el concepto en ApuntesRedes
    </a>

    <div class="mt-4 space-y-2.5">
      <button
        v-if="result.nextMissionId"
        type="button"
        class="min-h-12 w-full rounded-xl bg-accent px-4 py-3 text-base font-bold text-slate-900 active:opacity-80"
        @click="store.nextMission()"
      >
        Siguiente misión
      </button>
      <button
        type="button"
        class="min-h-12 w-full rounded-xl border border-slate-700 bg-panel px-4 py-3 text-sm font-semibold text-slate-100 active:border-accent"
        @click="store.retryMission()"
      >
        Repetir misión
      </button>
      <button
        type="button"
        class="min-h-11 w-full rounded-xl px-4 py-2 text-sm text-slate-400"
        @click="store.goCampaign()"
      >
        Volver a la campaña
      </button>
    </div>
  </div>

  <div v-else class="mx-auto flex min-h-dvh w-full max-w-md flex-col items-center justify-center gap-4 px-4 text-center">
    <p class="text-sm text-slate-300">No hay ningún resultado que mostrar.</p>
    <button type="button" class="min-h-11 rounded-xl bg-accent px-5 font-semibold text-slate-900" @click="store.goHome()">
      Volver al inicio
    </button>
  </div>
</template>
