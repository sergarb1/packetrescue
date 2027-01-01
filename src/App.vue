<script setup lang="ts">
import { defineAsyncComponent, onMounted } from 'vue'
import { useGameStore } from '@/stores/game'
import { initInstall } from '@/composables/useInstall'
import HomeView from '@/views/HomeView.vue'

// Las vistas que no son la pantalla inicial se cargan bajo demanda.
const CampaignView = defineAsyncComponent(() => import('@/views/CampaignView.vue'))
const GameView = defineAsyncComponent(() => import('@/views/GameView.vue'))
const ResultsView = defineAsyncComponent(() => import('@/views/ResultsView.vue'))
const TeacherView = defineAsyncComponent(() => import('@/views/TeacherView.vue'))

const store = useGameStore()

onMounted(() => {
  store.init()
  initInstall()
})
</script>

<template>
  <div class="min-h-dvh bg-bg text-slate-100 transition-colors">
    <HomeView v-if="store.view === 'home'" />
    <CampaignView v-else-if="store.view === 'campaign'" />
    <GameView v-else-if="store.view === 'game'" />
    <ResultsView v-else-if="store.view === 'results'" />
    <TeacherView v-else-if="store.view === 'teacher'" />
  </div>
</template>
