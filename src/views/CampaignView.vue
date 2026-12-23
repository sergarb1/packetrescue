<script setup lang="ts">
import { computed, ref } from 'vue'
import { useGameStore } from '@/stores/game'
import { campaigns, missionOrder } from '@/data/campaigns/campaigns'
import { getMission } from '@/data/missions'
import UiIcon from '@/components/common/UiIcon.vue'

const store = useGameStore()

type FilterId = 'all' | 'pending' | 'done' | 'basic'

interface CardData {
  id: string
  title: string
  topics: string[]
  difficulty: number
  minutes: number
  unlocked: boolean
  stars: number
  completed: boolean
  next: boolean
}

const filter = ref<FilterId>('all')

const allCards = computed<CardData[]>(() => {
  const cards: CardData[] = []
  for (const id of missionOrder) {
    const mission = getMission(id)
    if (!mission) continue
    const progress = store.save.progress.completed[id]
    const unlocked = store.isUnlocked(id)
    const completed = !!progress
    cards.push({
      id,
      title: mission.title,
      topics: mission.curriculum.topics,
      difficulty: mission.difficulty,
      minutes: mission.estimatedMinutes,
      unlocked,
      stars: progress?.stars ?? 0,
      completed,
      next: unlocked && !completed && id === store.nextIncompleteMissionId,
    })
  }
  return cards
})

const counts = computed(() => ({
  all: allCards.value.length,
  pending: allCards.value.filter((c) => !c.completed).length,
  done: allCards.value.filter((c) => c.completed).length,
  basic: allCards.value.filter((c) => c.difficulty <= 1).length,
}))

const filters = computed<{ id: FilterId; label: string; count: number }[]>(() => [
  { id: 'all', label: 'Todas', count: counts.value.all },
  { id: 'pending', label: 'Pendientes', count: counts.value.pending },
  { id: 'done', label: 'Completadas', count: counts.value.done },
  { id: 'basic', label: 'Básicas', count: counts.value.basic },
])

function matchesFilter(card: CardData): boolean {
  if (filter.value === 'pending') return !card.completed
  if (filter.value === 'done') return card.completed
  if (filter.value === 'basic') return card.difficulty <= 1
  return true
}

const sections = computed(() =>
  campaigns
    .map((campaign) => {
      const cards = allCards.value.filter((c) => campaign.missionIds.includes(c.id) && matchesFilter(c))
      const all = allCards.value.filter((c) => campaign.missionIds.includes(c.id))
      const completed = all.filter((c) => c.completed).length
      return {
        id: campaign.id,
        title: campaign.title,
        sector: campaign.sector,
        description: campaign.description,
        cards,
        completed,
        total: all.length,
        percent: all.length > 0 ? Math.round((completed / all.length) * 100) : 0,
      }
    })
    .filter((section) => section.cards.length > 0),
)

function openMission(id: string): void {
  if (store.isUnlocked(id)) store.startMission(id)
}
</script>

<template>
  <div class="app-bg mx-auto flex min-h-dvh w-full max-w-md flex-col px-4 pb-8 pt-[calc(0.75rem+env(safe-area-inset-top))]">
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
        <h1 class="font-display text-xl font-bold leading-tight text-slate-50">Elige tu misión</h1>
      </div>
      <div class="surface-2 shrink-0 px-2.5 py-1.5 text-right">
        <p class="font-mono text-[11px] leading-tight text-accent">{{ store.completedCount }}/{{ missionOrder.length }} misiones</p>
        <p class="font-mono text-[11px] leading-tight text-warn">{{ store.totalStars }}/{{ store.maxStars }} ★</p>
      </div>
    </header>

    <div class="mb-5 flex flex-wrap gap-2" role="group" aria-label="Filtrar misiones">
      <button
        v-for="item in filters"
        :key="item.id"
        type="button"
        class="chip min-h-11 px-4 text-sm transition-colors"
        :class="filter === item.id ? 'bg-accent text-slate-950' : 'surface-2 text-slate-300'"
        :aria-pressed="filter === item.id"
        @click="filter = item.id"
      >
        {{ item.label }}
        <span class="font-mono text-[10px] opacity-70">{{ item.count }}</span>
      </button>
    </div>

    <div v-if="sections.length === 0" class="surface flex flex-col items-center gap-3 p-6 text-center">
      <p class="text-sm text-slate-300">No hay misiones que coincidan con este filtro.</p>
      <button type="button" class="btn btn-ghost" @click="filter = 'all'">Ver todas las misiones</button>
    </div>

    <div class="space-y-6">
      <section v-for="section in sections" :key="section.id" :aria-label="section.title">
        <div class="mb-3">
          <div class="flex items-start justify-between gap-3">
            <div class="min-w-0">
              <p class="text-[10px] font-semibold uppercase tracking-wider text-accent">Sector · {{ section.sector }}</p>
              <h2 class="font-display text-lg font-bold leading-tight text-slate-50">{{ section.title }}</h2>
              <p class="mt-1 text-xs leading-snug text-slate-400">{{ section.description }}</p>
            </div>
            <span class="chip shrink-0 bg-panel2 text-slate-200">{{ section.completed }}/{{ section.total }}</span>
          </div>
          <div class="mt-2.5 h-1.5 overflow-hidden rounded-full bg-panel2">
            <div class="h-full rounded-full bg-accent transition-[width] duration-500" :style="{ width: section.percent + '%' }"></div>
          </div>
        </div>

        <ul class="space-y-2.5">
          <li v-for="card in section.cards" :key="card.id">
            <button
              type="button"
              class="relative flex w-full items-stretch gap-3 rounded-2xl border p-3 text-left transition-colors"
              :class="
                card.unlocked
                  ? card.next
                    ? 'border-accent/60 bg-panel/90 shadow-[0_0_30px_-16px_rgba(52,217,195,0.8)] active:border-accent'
                    : 'border-line/60 bg-panel/80 active:border-accent'
                  : 'border-line/35 bg-panel/35 opacity-70'
              "
              :disabled="!card.unlocked"
              :aria-label="card.unlocked ? `Abrir ticket ${card.id}: ${card.title}` : `Ticket ${card.id} bloqueado: ${card.title}`"
              @click="openMission(card.id)"
            >
              <span class="stub" :class="card.completed ? 'border-ok/40' : ''">
                <span class="font-display text-lg font-bold leading-none" :class="card.completed ? 'text-ok' : 'text-accent'">
                  {{ card.id }}
                </span>
                <span class="text-[9px] font-semibold uppercase tracking-wide text-slate-400">ticket</span>
              </span>

              <span class="min-w-0 flex-1">
                <span class="flex items-start justify-between gap-2">
                  <span class="min-w-0 text-base font-semibold leading-snug" :class="card.unlocked ? 'text-slate-50' : 'text-slate-400'">
                    {{ card.title }}
                  </span>
                  <span v-if="card.unlocked" class="mt-0.5 flex shrink-0 items-center gap-0.5" :aria-label="`${card.stars} de 3 estrellas`">
                    <UiIcon
                      v-for="i in 3"
                      :key="i"
                      :name="i <= card.stars ? 'star-filled' : 'star'"
                      :size="13"
                      :class="i <= card.stars ? 'text-warn' : 'text-slate-600'"
                    />
                  </span>
                  <UiIcon v-else name="lock" :size="15" class="mt-0.5 shrink-0 text-slate-500" />
                </span>

                <span class="mt-1 block text-xs leading-snug text-slate-400">{{ card.topics.slice(0, 3).join(' · ') }}</span>

                <span class="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-400">
                  <span class="flex items-center gap-0.5" :aria-label="`Dificultad ${card.difficulty} de 5`">
                    <span
                      v-for="d in 5"
                      :key="d"
                      class="inline-block h-1.5 w-3 rounded-full"
                      :class="d <= card.difficulty ? (card.difficulty <= 1 ? 'bg-ok' : 'bg-accent') : 'bg-slate-700'"
                    ></span>
                  </span>
                  <span>≈ {{ card.minutes }} min</span>
                  <span v-if="card.next" class="chip bg-accent/15 text-accent">Siguiente</span>
                  <span v-else-if="card.completed" class="chip bg-ok/15 text-green-300">Completada</span>
                  <span v-else-if="!card.unlocked" class="text-slate-500">Completa la anterior</span>
                </span>
              </span>

              <UiIcon v-if="card.unlocked" name="chevron-right" :size="16" class="mt-1 shrink-0 text-slate-500" />
            </button>
          </li>
        </ul>
      </section>
    </div>
  </div>
</template>
