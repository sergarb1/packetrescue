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
  <section class="overflow-hidden rounded-xl border border-slate-700/60 bg-[#0b1220]">
    <header class="flex items-center justify-between border-b border-slate-700/60 bg-panel px-3 py-1.5">
      <div class="flex min-w-0 items-center gap-2">
        <UiIcon v-if="node" :name="`device-${node.kind}`" :size="16" class="shrink-0 text-accent" />
        <span class="text-xs text-slate-400">Inspector</span>
        <span class="truncate text-xs font-semibold">{{ node?.name }}</span>
      </div>
      <span class="shrink-0 text-[10px] uppercase tracking-wider text-slate-500">{{ kindLabel }}</span>
    </header>
    <div
      ref="scroller"
      class="selectable h-36 overflow-y-auto px-3 py-2 font-mono text-[11px] leading-relaxed"
      aria-live="polite"
      aria-label="Salida de consola del dispositivo seleccionado"
      tabindex="0"
    >
      <p v-if="entries.length === 0" class="text-slate-500">
        $ Sin diagnósticos todavía. Elige una acción en «Diagnóstico» o lanza un ping.
      </p>
      <div v-for="entry in entries" :key="entry.id" class="mb-2">
        <template v-for="(line, i) in entry.text.split('\n')" :key="`${entry.id}-${i}`">
          <div :class="lineTone(line)" class="whitespace-pre-wrap break-words">
            <template v-for="(seg, j) in highlightLine(line)" :key="j"><span :class="seg.cls">{{ seg.text }}</span></template>
          </div>
        </template>
      </div>
    </div>
  </section>
</template>
