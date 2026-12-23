<script setup lang="ts">
import { computed, nextTick, ref, watch } from 'vue'
import { useGameStore } from '@/stores/game'
import { highlightLine, lineTone } from '@/utils/highlight'
import UiIcon from '@/components/common/UiIcon.vue'

const store = useGameStore()
const scroller = ref<HTMLElement | null>(null)

const node = computed(() => store.selectedNode)
const entries = computed(() => {
  const session = store.session
  if (!session) return []
  return session.consoleEntries.filter((e) => e.nodeId === session.selectedNodeId)
})

const kindLabel = computed(() => {
  const n = node.value
  if (!n) return ''
  if (n.kind === 'pc') return 'PC'
  if (n.kind === 'server') return 'Servidor'
  if (n.kind === 'switch') return 'Switch'
  return 'Router'
})

watch(
  () => entries.value.length,
  async () => {
    await nextTick()
    if (scroller.value) scroller.value.scrollTop = scroller.value.scrollHeight
  },
)
</script>

<template>
  <section class="overflow-hidden rounded-2xl border border-line/60 bg-[#060f18]">
    <header class="flex items-center justify-between gap-2 border-b border-line/50 bg-panel/90 px-3 py-2">
      <div class="flex min-w-0 items-center gap-2">
        <span class="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-accent/10 text-accent">
          <UiIcon v-if="node" :name="`device-${node.kind}`" :size="16" />
        </span>
        <div class="min-w-0">
          <p class="text-[10px] font-semibold uppercase tracking-wider text-slate-400">Inspector</p>
          <p class="truncate text-xs font-semibold text-slate-100">{{ node?.name }}</p>
        </div>
      </div>
      <span class="chip shrink-0 bg-panel2 text-slate-300">{{ kindLabel }}</span>
    </header>
    <div
      ref="scroller"
      class="selectable h-40 overflow-y-auto px-3 py-2.5 font-mono text-[11px] leading-relaxed"
      aria-live="polite"
      aria-label="Salida de consola del dispositivo seleccionado"
      tabindex="0"
    >
      <p v-if="entries.length === 0" class="text-slate-500">
        <span class="text-accent">$</span> Sin diagnósticos todavía. Elige una acción en «Diagnóstico» o lanza un ping.
      </p>
      <div v-for="entry in entries" :key="entry.id" class="mb-2.5">
        <template v-for="(line, i) in entry.text.split('\n')" :key="`${entry.id}-${i}`">
          <div :class="lineTone(line)" class="whitespace-pre-wrap break-words">
            <template v-for="(seg, j) in highlightLine(line)" :key="j"><span :class="seg.cls">{{ seg.text }}</span></template>
          </div>
        </template>
      </div>
    </div>
  </section>
</template>
