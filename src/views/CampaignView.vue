<script setup lang="ts">
import { computed } from 'vue'
import { useGameStore } from '@/stores/game'
import { campaigns } from '@/data/campaigns/campaigns'
import { getMission } from '@/data/missions'
import UiIcon from '@/components/common/UiIcon.vue'

const store = useGameStore()

interface CardData {
  id: string
  title: string
  topics: string[]
  difficulty: number
  minutes: number
  unlocked: boolean
  stars: number
  completed: boolean
}

const sections = computed(() =>
  campaigns.map((campaign) => {
    const cards: CardData[] = []
    for (const id of campaign.missionIds) {
      const mission = getMission(id)
      if (!mission) continue
      const progress = store.save.progress.completed[id]
      cards.push({
        id,
        title: mission.title,
        topics: mission.curriculum.topics,
        difficulty: mission.difficulty,
        minutes: mission.estimatedMinutes,
        unlocked: store.isUnlocked(id),
        stars: progress?.stars ?? 0,
        completed: !!progress,
      })
    }
    return {
      id: campaign.id,
      title: campaign.title,
      sector: campaign.sector,
      description: campaign.description,
      cards,
      completed: cards.filter((c) => c.completed).length,
      total: cards.length,
    }
  }),
)

function openMission(id: string): void {
  if (store.isUnlocked(id)) store.startMission(id)
}
</script>

<template>
  <div class="safe-top mx-auto flex min-h-dvh w-full max-w-md flex-col px-4 pb-6 pt-3">
    <header class="mb-4 flex items-center gap-2">
      <button
        type="button"
        class="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg text-slate-300 hover:bg-panel"
        aria-label="Volver al inicio"
        @click="store.goHome()"
      >
        <UiIcon name="back" :size="22" />
      </button>
      <div class="min-w-0 flex-1">
        <h1 class="text-lg font-bold">Campaña</h1>
        <p class="text-xs text-slate-400">Resuelve incidencias y recupera la red de la empresa</p>
      </div>
      <div class="shrink-0 text-right text-xs text-slate-400">
        <p class="font-mono text-accent">{{ store.completedCount }}/{{ store.maxStars / 3 }} misiones</p>
        <p class="font-mono text-warn">{{ store.totalStars }}/{{ store.maxStars }} ★</p>
      </div>
    </header>

    <div class="space-y-5">
      <section v-for="section in sections" :key="section.id" :aria-label="section.title">
        <div class="mb-2 rounded-xl border border-slate-700/60 bg-panel p-3">
          <div class="flex items-start justify-between gap-2">
            <div class="min-w-0">
              <p class="text-[10px] font-semibold uppercase tracking-wider text-accent">Sector · {{ section.sector }}</p>
              <h2 class="text-base font-bold">{{ section.title }}</h2>
              <p class="mt-1 text-xs leading-snug text-slate-400">{{ section.description }}</p>
            </div>
            <span class="shrink-0 rounded-full bg-panel2 px-2 py-1 font-mono text-[11px] text-slate-300">
              {{ section.completed }}/{{ section.total }}
            </span>
          </div>
        </div>

        <ul class="space-y-2">
          <li v-for="card in section.cards" :key="card.id">
            <button
              type="button"
              class="w-full rounded-xl border p-3 text-left transition-colors"
              :class="
                card.unlocked
                  ? 'border-slate-700 bg-panel active:border-accent'
                  : 'border-slate-800 bg-panel/40 opacity-70'
              "
              :disabled="!card.unlocked"
              :aria-label="card.unlocked ? `Abrir ticket ${card.id}: ${card.title}` : `Ticket ${card.id} bloqueado: ${card.title}`"
              @click="openMission(card.id)"
            >
              <div class="flex items-center gap-2">
                <span class="rounded-md bg-panel2 px-1.5 py-0.5 font-mono text-[11px] text-accent">#{{ card.id }}</span>
                <span class="min-w-0 flex-1 text-sm font-semibold" :class="card.unlocked ? 'text-slate-100' : 'text-slate-400'">
                  {{ card.title }}
                </span>
                <span v-if="card.unlocked" class="flex shrink-0 items-center gap-0.5" :aria-label="`${card.stars} de 3 estrellas`">
                  <UiIcon
                    v-for="i in 3"
                    :key="i"
                    :name="i <= card.stars ? 'star-filled' : 'star'"
                    :size="14"
                    :class="i <= card.stars ? 'text-warn' : 'text-slate-600'"
                  />
                </span>
                <UiIcon v-else name="lock" :size="16" class="shrink-0 text-slate-500" />
              </div>

              <p class="mt-1.5 text-[11px] leading-snug text-slate-400">{{ card.topics.join(' · ') }}</p>

              <div class="mt-2 flex items-center justify-between text-[11px] text-slate-400">
                <span class="flex items-center gap-0.5" :aria-label="`Dificultad ${card.difficulty} de 5`">
                  <span
                    v-for="d in 5"
                    :key="d"
                    class="inline-block h-1.5 w-3 rounded-sm"
                    :class="d <= card.difficulty ? 'bg-accent' : 'bg-slate-700'"
                  ></span>
                </span>
                <span>≈ {{ card.minutes }} min</span>
              </div>

              <p v-if="!card.unlocked" class="mt-2 text-[11px] text-slate-500">
                Completa la misión anterior para desbloquear este ticket.
              </p>
            </button>
          </li>
        </ul>
      </section>
    </div>
  </div>
</template>
