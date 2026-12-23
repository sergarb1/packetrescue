<script setup lang="ts">
import { onMounted } from 'vue'
import { useGameStore } from '@/stores/game'
import HomeView from '@/views/HomeView.vue'
import CampaignView from '@/views/CampaignView.vue'
import GameView from '@/views/GameView.vue'
import ResultsView from '@/views/ResultsView.vue'

const store = useGameStore()

onMounted(() => {
  store.init()
})
</script>

<template>
  <div class="min-h-dvh bg-bg text-slate-100 transition-colors">
    <HomeView v-if="store.view === 'home'" />
    <CampaignView v-else-if="store.view === 'campaign'" />
    <GameView v-else-if="store.view === 'game'" />
    <ResultsView v-else-if="store.view === 'results'" />
  </div>
</template>
