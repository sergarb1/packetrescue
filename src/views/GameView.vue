<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useGameStore } from '@/stores/game'
import { computeStars } from '@/engine/scoring/scoring'
import TopologyView from '@/components/topology/TopologyView.vue'
import InspectorPanel from '@/components/inspector/InspectorPanel.vue'
import DecisionPanel from '@/components/actions/DecisionPanel.vue'
import UiIcon from '@/components/common/UiIcon.vue'

const store = useGameStore()
const topology = ref<InstanceType<typeof TopologyView> | null>(null)
const speed = ref(1)
const showHints = ref(false)
const caption = ref<string | null>(null)
const captionTone = ref<'ok' | 'err' | 'info'>('info')

const mission = computed(() => store.currentMission)
const session = computed(() => store.session)
const hops = computed(() => session.value?.lastPing?.result.hops ?? [])
const playToken = computed(() => session.value?.pingToken ?? 0)

const potentialStars = computed(() => {
  if (!mission.value || !session.value) return 3
  return computeStars(mission.value.scoring, { moves: session.value.moves, hintsUsed: session.value.hintsUnlocked })
})

const hintsUnlocked = computed(() => session.value?.hintsUnlocked ?? 0)
const currentHints = computed(() => (mission.value ? mission.value.hints.slice(0, hintsUnlocked.value) : []))
const hintKindLabel = (index: number): string => (index === 0 ? 'Orientación' : index === 1 ? 'Concepto' : 'Intervención')

watch(playToken, () => {
  caption.value = 'Ejecutando prueba…'
  captionTone.value = 'info'
})

watch(
  () => session.value?.lastPing,
  (ping) => {
    if (!ping) caption.value = null
  },
)

function onHop(index: number): void {
  const ping = session.value?.lastPing
  if (!ping) return
  const hop = ping.result.hops[index]
  const event = hop?.eventIndex !== undefined ? ping.result.events[hop.eventIndex] : undefined
  if (event) {
    caption.value = event.message
    captionTone.value = event.severity === 'error' ? 'err' : event.severity === 'success' ? 'ok' : 'info'
  }
}

function onFinished(): void {
  const ping = session.value?.lastPing
  if (!ping) return
  const events = ping.result.events
  const last = [...events].reverse().find((e) => e.type === 'ping-success' || e.type === 'ping-failed') ?? events[events.length - 1]
  if (last) {
    caption.value = last.message
    captionTone.value = ping.result.success ? 'ok' : 'err'
  }
}
</script>

<template>
  <div v-if="mission && session" class="no-select mx-auto flex min-h-dvh w-full max-w-3xl flex-col">
    <header class="safe-top sticky top-0 z-20 border-b border-slate-800 bg-bg/95 backdrop-blur">
      <div class="flex items-center gap-2 px-2 py-2">
        <button
          type="button"
          class="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg text-slate-300 hover:bg-panel"
          aria-label="Volver a la campaña"
          @click="store.goCampaign()"
        >
          <UiIcon name="back" :size="22" />
        </button>
        <div class="min-w-0 flex-1">
          <p class="text-[11px] font-semibold uppercase tracking-wider text-accent">Ticket #{{ mission.id }}</p>
          <h1 class="truncate text-sm font-semibold">{{ mission.title }}</h1>
        </div>
        <div class="flex shrink-0 items-center gap-1.5">
          <div class="flex items-center gap-0.5" :aria-label="`Estrellas posibles: ${potentialStars} de 3`">
            <UiIcon
              v-for="i in 3"
              :key="i"
              :name="i <= potentialStars ? 'star-filled' : 'star'"
              :size="14"
              :class="i <= potentialStars ? 'text-warn' : 'text-slate-600'"
            />
          </div>
          <span class="rounded-md bg-panel px-2 py-1 font-mono text-[11px] text-slate-300" :aria-label="`Intervenciones realizadas: ${session.moves}`">
            Mov. {{ session.moves }}
          </span>
          <button
            type="button"
            class="relative flex h-11 w-11 items-center justify-center rounded-lg text-slate-300 hover:bg-panel"
            aria-label="Abrir pistas"
            @click="showHints = true"
          >
            <UiIcon name="hint" :size="20" />
            <span class="absolute right-1 top-1 rounded bg-panel2 px-1 font-mono text-[9px] text-slate-300">{{ hintsUnlocked }}/3</span>
          </button>
        </div>
      </div>
    </header>

    <main class="flex-1 space-y-3 px-3 pb-4 pt-3">
      <Transition name="fade">
        <div
          v-if="session.feedback"
          class="flex items-start gap-2 rounded-xl border px-3 py-2 text-sm"
          :class="
            session.feedbackKind === 'warn'
              ? 'border-warn/50 bg-warn/10 text-amber-100'
              : 'border-accent/40 bg-accent/10 text-sky-100'
          "
          role="status"
        >
          <p class="min-w-0 flex-1 leading-snug">{{ session.feedback }}</p>
          <button
            type="button"
            class="flex h-8 w-8 shrink-0 items-center justify-center rounded-md text-slate-300"
            aria-label="Cerrar aviso"
            @click="store.dismissFeedback()"
          >
            <UiIcon name="close" :size="16" />
          </button>
        </div>
      </Transition>

      <section class="rounded-xl border border-slate-700/60 bg-panel p-2" aria-label="Topología de la red">
        <div class="mb-1 flex items-center justify-between px-1">
          <p class="text-[10px] font-semibold uppercase tracking-wider text-slate-400">Topología</p>
          <div class="flex items-center gap-1">
            <button
              type="button"
              class="flex min-h-9 items-center gap-1 rounded-md px-2 text-[11px] text-slate-300 hover:bg-panel2 disabled:opacity-40"
              aria-label="Repetir la última prueba"
              :disabled="!session.lastPing"
              @click="topology?.replay()"
            >
              <UiIcon name="replay" :size="14" /> Repetir
            </button>
            <button
              type="button"
              class="min-h-9 rounded-md px-2 font-mono text-[11px] text-slate-300 hover:bg-panel2"
              aria-label="Cambiar velocidad de animación"
              @click="speed = speed === 1 ? 2 : 1"
            >
              {{ speed }}×
            </button>
          </div>
        </div>
        <TopologyView
          ref="topology"
          :nodes="session.state.nodes"
          :links="session.state.links"
          :selected-id="session.selectedNodeId"
          :hops="hops"
          :play-token="playToken"
          :animate="store.save.settings.animations"
          :speed="speed"
          @select="store.selectNode"
          @hop="onHop"
          @finished="onFinished"
        />
        <p
          v-if="caption"
          class="mt-1 rounded-md px-2 py-1.5 text-xs leading-snug"
          :class="
            captionTone === 'ok'
              ? 'bg-ok/10 text-green-200'
              : captionTone === 'err'
                ? 'bg-err/10 text-red-200'
                : 'bg-panel2 text-slate-200'
          "
          role="status"
          aria-live="polite"
        >
          {{ caption }}
        </p>
      </section>

      <InspectorPanel />
      <DecisionPanel />
    </main>

    <div
      v-if="showHints"
      class="fixed inset-0 z-40 flex items-end justify-center bg-black/65 sm:items-center"
      role="dialog"
      aria-modal="true"
      aria-labelledby="hints-title"
      @click.self="showHints = false"
    >
      <div class="max-h-[82dvh] w-full max-w-md overflow-y-auto rounded-t-2xl border border-slate-700 bg-panel p-4 sm:rounded-2xl">
        <header class="mb-3 flex items-center justify-between">
          <h2 id="hints-title" class="text-base font-semibold">Pistas · Ticket #{{ mission.id }}</h2>
          <button
            type="button"
            class="flex h-11 w-11 items-center justify-center rounded-lg text-slate-300 hover:bg-panel2"
            aria-label="Cerrar pistas"
            @click="showHints = false"
          >
            <UiIcon name="close" :size="20" />
          </button>
        </header>

        <ol class="space-y-3">
          <li
            v-for="(hint, index) in currentHints"
            :key="index"
            class="rounded-lg border border-slate-700 bg-panel2 p-3 text-sm leading-relaxed"
          >
            <p class="mb-1 text-[10px] font-semibold uppercase tracking-wider text-accent">
              Pista {{ index + 1 }} · {{ hintKindLabel(index) }}
            </p>
            <p>{{ hint }}</p>
            <a
              v-if="index === 2 && mission.resources.apuntesUrl"
              :href="mission.resources.apuntesUrl"
              target="_blank"
              rel="noopener noreferrer"
              class="mt-2 inline-flex min-h-10 items-center gap-1.5 rounded-lg border border-srv/50 px-3 text-xs text-srv"
            >
              <UiIcon name="link" :size="14" /> Consultar ApuntesRedes
            </a>
          </li>
        </ol>

        <button
          v-if="hintsUnlocked < 3"
          type="button"
          class="mt-4 min-h-11 w-full rounded-lg bg-accent px-4 text-sm font-semibold text-slate-900 active:opacity-80"
          @click="store.unlockHint()"
        >
          Mostrar pista {{ hintsUnlocked + 1 }} de 3
        </button>
        <p v-if="hintsUnlocked < 3" class="mt-2 text-xs text-slate-400">
          Consultar pistas reduce las estrellas posibles: con alguna pista se puede obtener como máximo 2★.
        </p>
        <p v-else class="mt-2 text-xs text-slate-400">Ya has visto todas las pistas de este ticket.</p>
      </div>
    </div>
  </div>
</template>
