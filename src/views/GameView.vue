<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useGameStore } from '@/stores/game'
import { computeStars } from '@/engine/scoring/scoring'
import { tipForFailure } from '@/utils/tips'
import { starterTip, theoryCards } from '@/utils/lessons'
import TopologyView from '@/components/topology/TopologyView.vue'
import InspectorPanel from '@/components/inspector/InspectorPanel.vue'
import DecisionPanel from '@/components/actions/DecisionPanel.vue'
import TricksPanel from '@/components/guides/TricksPanel.vue'
import UiIcon from '@/components/common/UiIcon.vue'

const store = useGameStore()
const topology = ref<InstanceType<typeof TopologyView> | null>(null)
const speed = ref(1)
const showHints = ref(false)
const hintTab = ref<'hints' | 'tricks' | 'theory'>('hints')
const caption = ref<string | null>(null)
const captionTone = ref<'ok' | 'err' | 'info'>('info')

const mission = computed(() => store.currentMission)
const session = computed(() => store.session)
const hops = computed(() => session.value?.lastPing?.result.hops ?? [])
const playToken = computed(() => session.value?.pingToken ?? 0)
const tip = computed(() => tipForFailure(session.value?.lastPing?.result.failure))
const theory = computed(() => (mission.value ? theoryCards(mission.value.curriculum.topics) : []))
const quickTip = computed(() => (mission.value ? starterTip(mission.value.curriculum.topics) : ''))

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

function openHints(tab: 'hints' | 'tricks' | 'theory' = 'hints'): void {
  if (session.value?.mode === 'exam') return
  hintTab.value = tab
  showHints.value = true
}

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
  <div v-if="mission && session" class="app-bg no-select mx-auto flex min-h-dvh w-full max-w-3xl flex-col">
    <header class="safe-top sticky top-0 z-20 border-b border-line/50 bg-bg/90 backdrop-blur">
      <div class="flex items-center gap-1.5 px-2 py-2">
        <button
          type="button"
          class="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-line/50 bg-panel/60 text-slate-200 active:border-accent"
          aria-label="Volver a la campaña"
          @click="store.goCampaign()"
        >
          <UiIcon name="back" :size="22" />
        </button>
        <div class="min-w-0 flex-1">
          <p class="font-mono text-[11px] font-semibold leading-tight text-accent">
            Ticket #{{ mission.id }}<span v-if="session.mode === 'exam'" class="text-warn"> · Examen</span><span v-else-if="session.mode === 'practice'" class="text-warn"> · Práctica</span>
          </p>
          <h1 class="truncate text-base font-semibold leading-tight text-slate-50">{{ mission.title }}</h1>
        </div>
        <div class="flex shrink-0 items-center gap-1">
          <div class="surface-2 flex items-center gap-0.5 px-2 py-2" :aria-label="`Estrellas posibles: ${potentialStars} de 3`">
            <UiIcon
              v-for="i in 3"
              :key="i"
              :name="i <= potentialStars ? 'star-filled' : 'star'"
              :size="13"
              :class="i <= potentialStars ? 'text-warn' : 'text-slate-600'"
            />
          </div>
          <span
            class="surface-2 px-2 py-2 font-mono text-[11px] font-semibold text-slate-200"
            :aria-label="`Intervenciones realizadas: ${session.moves}`"
          >
            Mov. {{ session.moves }}
          </span>
          <button
            v-if="session.mode !== 'exam'"
            type="button"
            class="relative flex h-11 w-11 items-center justify-center rounded-xl border border-line/50 bg-panel/60 text-slate-200 active:border-accent"
            aria-label="Abrir pistas"
            @click="openHints('hints')"
          >
            <UiIcon name="hint" :size="20" />
            <span class="absolute right-0.5 top-0.5 rounded bg-accent/20 px-1 font-mono text-[9px] font-bold leading-tight text-accent">
              {{ hintsUnlocked }}/3
            </span>
          </button>
        </div>
      </div>
    </header>

    <main class="flex-1 space-y-3 px-3 pt-3" :class="session.moves > 0 ? 'pb-32' : 'pb-6'">
      <Transition name="fade">
        <div
          v-if="session.feedback"
          class="flex items-start gap-2 rounded-2xl border px-3 py-2 text-sm"
          :class="
            session.feedbackKind === 'warn'
              ? 'border-warn/40 bg-warn/10 text-amber-100'
              : 'border-accent/35 bg-accent/10 text-sky-100'
          "
          role="status"
        >
          <div class="min-w-0 flex-1">
            <p class="leading-snug">{{ session.feedback }}</p>
            <div v-if="session.feedbackLesson" class="lesson mt-2 text-slate-200">
              <span class="font-semibold text-accent">Lección:</span> {{ session.feedbackLesson }}
            </div>
          </div>
          <button
            type="button"
            class="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg text-slate-300"
            aria-label="Cerrar aviso"
            @click="store.dismissFeedback()"
          >
            <UiIcon name="close" :size="16" />
          </button>
        </div>
      </Transition>

      <section class="surface overflow-hidden" aria-label="Topología de la red">
        <div class="flex items-center justify-between gap-2 border-b border-line/40 px-3 py-2">
          <p class="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-slate-300">
            <span class="pulse-dot inline-block h-1.5 w-1.5 rounded-full bg-accent"></span>
            Topología
          </p>
          <div class="flex items-center gap-1">
            <button
              type="button"
              class="flex min-h-11 items-center gap-1 rounded-lg px-2.5 text-xs text-slate-300 hover:bg-panel2 active:bg-panel2 disabled:opacity-40"
              aria-label="Repetir la última prueba"
              :disabled="!session.lastPing"
              @click="topology?.replay()"
            >
              <UiIcon name="replay" :size="15" /> Repetir
            </button>
            <button
              type="button"
              class="min-h-11 min-w-11 rounded-lg border border-line/40 px-2.5 font-mono text-xs text-slate-300 hover:bg-panel2 active:bg-panel2"
              aria-label="Cambiar velocidad de animación"
              @click="speed = speed === 1 ? 2 : 1"
            >
              {{ speed }}×
            </button>
          </div>
        </div>

        <div class="grid-paper bg-bg2">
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
        </div>

        <p
          v-if="caption"
          class="mx-3 mb-3 mt-2 rounded-lg px-2.5 py-2 text-sm leading-snug"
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

      <div v-if="tip" class="flex items-start gap-2.5 rounded-2xl border border-warn/30 bg-warn/10 px-3 py-2.5">
        <span class="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-warn/15 text-warn">
          <UiIcon name="spark" :size="15" />
        </span>
        <div class="min-w-0">
          <p class="text-[10px] font-semibold uppercase tracking-wider text-warn">Truco</p>
          <p class="text-sm leading-snug text-amber-100">{{ tip }}</p>
        </div>
        <button
          type="button"
          class="ml-auto flex min-h-11 shrink-0 items-center rounded-lg px-3 text-xs font-semibold text-amber-200 hover:bg-warn/10"
          @click="openHints('tricks')"
        >
          Ver guía
        </button>
      </div>

      <InspectorPanel />
      <DecisionPanel />
    </main>

    <!-- Acción principal fija en la zona del pulgar: solo aparece tras la primera intervención. -->
    <Transition name="fade">
      <div v-if="session.moves > 0" class="fixed inset-x-0 bottom-0 z-30">
        <div class="mx-auto w-full max-w-3xl border-t border-line/50 bg-bg/95 px-3 pt-2.5 pb-safe backdrop-blur">
          <button
            type="button"
            class="btn w-full bg-ok py-3 text-base font-bold text-slate-950"
            @click="store.verifyAndClose()"
          >
            <UiIcon name="check" :size="18" />
            Verificar y cerrar ticket
          </button>
        </div>
      </div>
    </Transition>

    <Transition name="sheet">
      <div
        v-if="showHints"
        class="overlay fixed inset-0 z-40 flex items-end justify-center sm:items-center"
        role="dialog"
        aria-modal="true"
        aria-labelledby="hints-title"
        @click.self="showHints = false"
      >
        <div class="flex max-h-[86dvh] w-full max-w-md flex-col overflow-hidden rounded-t-2xl border border-line/70 bg-panel sm:rounded-2xl">
          <div class="mx-auto mt-2 h-1 w-10 rounded-full bg-line2 sm:hidden"></div>
          <header class="flex items-center justify-between gap-2 px-4 py-2">
            <div class="min-w-0">
              <h2 id="hints-title" class="font-display text-base font-semibold text-slate-50">Ayuda · Ticket #{{ mission.id }}</h2>
              <p class="text-sm text-slate-400">Pistas para orientarte y trucos de diagnóstico</p>
            </div>
            <button
              type="button"
              class="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-slate-300 hover:bg-panel2"
              aria-label="Cerrar pistas"
              @click="showHints = false"
            >
              <UiIcon name="close" :size="20" />
            </button>
          </header>

          <div class="mx-4 mb-3 grid grid-cols-3 gap-1 rounded-xl border border-line/50 bg-bg2/70 p-1" role="tablist" aria-label="Pistas, trucos y teoría">
            <button
              type="button"
              role="tab"
              :aria-selected="hintTab === 'hints'"
              class="flex min-h-11 items-center justify-center gap-1.5 rounded-lg text-sm font-semibold transition-colors"
              :class="hintTab === 'hints' ? 'bg-accent text-slate-950' : 'text-slate-300'"
              @click="hintTab = 'hints'"
            >
              <UiIcon name="hint" :size="16" /> Pistas
            </button>
            <button
              type="button"
              role="tab"
              :aria-selected="hintTab === 'tricks'"
              class="flex min-h-11 items-center justify-center gap-1.5 rounded-lg text-sm font-semibold transition-colors"
              :class="hintTab === 'tricks' ? 'bg-accent text-slate-950' : 'text-slate-300'"
              @click="hintTab = 'tricks'"
            >
              <UiIcon name="spark" :size="16" /> Trucos
            </button>
            <button
              type="button"
              role="tab"
              :aria-selected="hintTab === 'theory'"
              class="flex min-h-11 items-center justify-center gap-1.5 rounded-lg text-sm font-semibold transition-colors"
              :class="hintTab === 'theory' ? 'bg-accent text-slate-950' : 'text-slate-300'"
              @click="hintTab = 'theory'"
            >
              <UiIcon name="guide" :size="16" /> Teoría
            </button>
          </div>

          <div class="min-h-0 flex-1 overflow-y-auto px-4 pb-5">
            <template v-if="hintTab === 'hints'">
              <ol v-if="currentHints.length > 0" class="space-y-2.5">
                <li v-for="(hint, index) in currentHints" :key="index" class="surface-2 p-3 text-[15px] leading-relaxed">
                  <p class="mb-1.5 flex items-center gap-2 text-[10px] font-semibold uppercase tracking-wider text-accent">
                    <span class="flex h-5 w-5 items-center justify-center rounded-md bg-accent/15 font-mono text-[10px] text-accent">
                      {{ index + 1 }}
                    </span>
                    {{ hintKindLabel(index) }}
                  </p>
                  <p class="text-slate-100">{{ hint }}</p>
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
              <p v-else class="surface-2 p-3 text-sm leading-snug text-slate-400">
                Tienes tres niveles de pista: orientación (dónde mirar), concepto (por qué ocurre) e intervención (qué
                revisar). Pide la primera cuando la necesites.
              </p>

              <button
                v-if="hintsUnlocked < 3"
                type="button"
                class="btn btn-primary mt-4 min-h-12 w-full"
                @click="store.unlockHint()"
              >
                <UiIcon name="hint" :size="16" />
                Mostrar pista {{ hintsUnlocked + 1 }} de 3
              </button>
              <p v-if="hintsUnlocked < 3" class="mt-2 text-sm leading-snug text-slate-400">
                Consultar pistas reduce las estrellas posibles: con alguna pista se puede obtener como máximo 2★.
              </p>
              <p v-else class="mt-2 text-sm text-slate-400">Ya has visto todas las pistas de este ticket.</p>
            </template>
            <TricksPanel v-else-if="hintTab === 'tricks'" />
            <div v-else class="space-y-3">
              <div class="rounded-xl border border-accent/35 bg-accent/10 p-3">
                <p class="mb-1 flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wider text-accent">
                  <UiIcon name="spark" :size="13" /> Pista exprés (no resta estrellas)
                </p>
                <p class="text-sm leading-relaxed text-slate-200">{{ quickTip }}</p>
              </div>
              <article v-for="card in theory" :key="card.title" class="surface-2 p-3">
                <h3 class="mb-1 flex items-center gap-1.5 text-sm font-semibold text-slate-100">
                  <UiIcon name="guide" :size="15" class="text-accent" /> {{ card.title }}
                </h3>
                <p class="text-sm leading-relaxed text-slate-300">{{ card.text }}</p>
              </article>
              <p class="text-xs leading-snug text-slate-400">
                Al aplicar cada reparación verás una lección corta que explica la idea de red que has practicado.
              </p>
            </div>
          </div>
        </div>
      </div>
    </Transition>
  </div>
</template>
