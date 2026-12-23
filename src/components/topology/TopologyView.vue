<script setup lang="ts">
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import type { MissionLink, MissionNode } from '@/schemas/mission'
import { isHostNode, isRouterNode, isSwitchNode } from '@/schemas/mission'
import type { SimulationHop } from '@/engine/core/types'

const props = withDefaults(
  defineProps<{
    nodes: MissionNode[]
    links: MissionLink[]
    selectedId: string | null
    hops?: SimulationHop[]
    playToken?: number
    animate?: boolean
    speed?: number
  }>(),
  { hops: () => [], playToken: 0, animate: true, speed: 1 },
)

const emit = defineEmits<{
  (e: 'select', nodeId: string): void
  (e: 'hop', index: number): void
  (e: 'finished'): void
}>()

const nodeMap = computed(() => new Map(props.nodes.map((n) => [n.id, n])))
const anim = ref<{ index: number; progress: number } | null>(null)
let raf = 0
let runId = 0

function nodePos(id: string): { x: number; y: number } {
  const node = nodeMap.value.get(id)
  return node ? { x: node.x, y: node.y } : { x: 0, y: 0 }
}

function interfaceUp(nodeId: string, interfaceId: string): boolean {
  const node = nodeMap.value.get(nodeId)
  if (!node) return false
  if (isHostNode(node)) return node.interfaces.find((i) => i.id === interfaceId)?.adminUp ?? false
  if (isSwitchNode(node)) return node.ports.find((p) => p.id === interfaceId)?.adminUp ?? false
  if (isRouterNode(node)) return node.interfaces.find((i) => i.id === interfaceId)?.adminUp ?? false
  return false
}

function linkUp(link: MissionLink): boolean {
  return interfaceUp(link.a.nodeId, link.a.interfaceId) && interfaceUp(link.b.nodeId, link.b.interfaceId)
}

function kindLabel(node: MissionNode): string {
  if (node.kind === 'pc') return 'PC'
  if (node.kind === 'server') return 'Servidor'
  if (node.kind === 'switch') return 'Switch'
  return 'Router'
}

function nodeFill(node: MissionNode): string {
  if (node.kind === 'server') return '#3b2f63'
  if (node.kind === 'router' || node.kind === 'switch') return '#1e3a52'
  return '#243449'
}

const description = computed(
  () =>
    `Topología: ${props.nodes.map((n) => `${n.name} (${kindLabel(n)})`).join(', ')}. Enlaces: ${props.links.length}. Selecciona un dispositivo para inspeccionarlo.`,
)

function stopAnimation(): void {
  runId += 1
  cancelAnimationFrame(raf)
  anim.value = null
}

function startAnimation(): void {
  stopAnimation()
  const hops = props.hops
  if (hops.length === 0) {
    emit('finished')
    return
  }
  const reduceMotion =
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches
  if (!props.animate || props.playToken <= 0 || reduceMotion) {
    emit('hop', hops.length - 1)
    emit('finished')
    return
  }
  const myRun = runId
  const runHop = (index: number): void => {
    if (myRun !== runId) return
    if (index >= hops.length) {
      anim.value = null
      emit('finished')
      return
    }
    emit('hop', index)
    const hop = hops[index]
    const duration = Math.max(140, (hop.kind === 'arp-request' || hop.kind === 'arp-reply' ? 300 : 440) / Math.max(0.5, props.speed))
    const startTime = performance.now()
    const step = (now: number): void => {
      if (myRun !== runId) return
      const t = Math.min(1, (now - startTime) / duration)
      anim.value = { index, progress: t }
      if (t < 1) {
        raf = requestAnimationFrame(step)
      } else {
        runHop(index + 1)
      }
    }
    raf = requestAnimationFrame(step)
  }
  runHop(0)
}

watch(
  () => props.playToken,
  () => {
    startAnimation()
  },
)

onBeforeUnmount(() => stopAnimation())

const packet = computed(() => {
  if (!anim.value) return null
  const hop = props.hops[anim.value.index]
  if (!hop) return null
  const from = nodePos(hop.from)
  const to = nodePos(hop.to)
  const x = from.x + (to.x - from.x) * anim.value.progress
  const y = from.y + (to.y - from.y) * anim.value.progress
  let fill = '#38bdf8'
  if (!hop.ok) fill = '#ef4444'
  else if (hop.kind === 'arp-request' || hop.kind === 'arp-reply') fill = '#f59e0b'
  else if (hop.kind === 'icmp-reply' || hop.kind === 'dns-response') fill = '#22c55e'
  else if (hop.kind === 'dns-query') fill = '#a78bfa'
  return { x, y, fill }
})

const activeNodes = computed(() => {
  const set = new Set<string>()
  if (anim.value) {
    const hop = props.hops[anim.value.index]
    if (hop) {
      set.add(hop.from)
      set.add(hop.to)
    }
  }
  return set
})

function selectNode(nodeId: string): void {
  emit('select', nodeId)
}

defineExpose({ replay: startAnimation })
</script>

<template>
  <div class="relative">
    <svg viewBox="0 0 360 262" class="block h-auto w-full select-none" role="img" :aria-label="description">
      <title>Topología de la red</title>

      <g>
        <line
          v-for="link in links"
          :key="link.id"
          :x1="nodePos(link.a.nodeId).x"
          :y1="nodePos(link.a.nodeId).y"
          :x2="nodePos(link.b.nodeId).x"
          :y2="nodePos(link.b.nodeId).y"
          :stroke="linkUp(link) ? '#475569' : '#b91c1c'"
          stroke-width="2"
          :stroke-dasharray="linkUp(link) ? undefined : '4 4'"
          stroke-linecap="round"
        />
      </g>

      <g
        v-for="node in nodes"
        :key="node.id"
        :transform="`translate(${node.x},${node.y})`"
        class="cursor-pointer outline-none"
        role="button"
        tabindex="0"
        :aria-label="`${node.name}, ${kindLabel(node)}${selectedId === node.id ? ', seleccionado' : ''}`"
        :aria-pressed="selectedId === node.id"
        @click="selectNode(node.id)"
        @keydown.enter.prevent="selectNode(node.id)"
        @keydown.space.prevent="selectNode(node.id)"
      >
        <circle cx="0" cy="0" r="24" fill="transparent" />
        <circle v-if="selectedId === node.id" cx="0" cy="0" r="21" fill="none" stroke="#38bdf8" stroke-width="2" />
        <circle v-if="activeNodes.has(node.id)" cx="0" cy="0" r="19" fill="#38bdf8" opacity="0.2" />
        <circle
          cx="0"
          cy="0"
          r="16"
          :fill="nodeFill(node)"
          stroke="#38bdf8"
          stroke-width="1.5"
          :stroke-opacity="selectedId === node.id ? 1 : 0.45"
        />
        <g stroke="#e2e8f0" stroke-width="1.6" fill="none" stroke-linecap="round" stroke-linejoin="round" pointer-events="none">
          <template v-if="node.kind === 'pc'">
            <rect x="-7" y="-7" width="14" height="10" rx="1.5" />
            <path d="M-3 7h6M0 3v4" />
          </template>
          <template v-else-if="node.kind === 'server'">
            <rect x="-7" y="-8" width="14" height="6" rx="1.2" />
            <rect x="-7" y="1" width="14" height="6" rx="1.2" />
            <path d="M-4 -5h.01M-4 4h.01" stroke-width="2.2" />
          </template>
          <template v-else-if="node.kind === 'switch'">
            <rect x="-8" y="-6" width="16" height="12" rx="1.5" />
            <path d="M-5 -2h6M-1 -3.5L1 -2l-2 1.5M5 2h-6M1 3.5L-1 2l2-1.5" stroke-width="1.2" />
          </template>
          <template v-else>
            <rect x="-8" y="0" width="16" height="8" rx="1.5" />
            <path
              d="M-5 0V-7M-5 -7l-1.8 1.8M-5 -7l1.8 1.8M0 0V-5M0 -5l-1.8 1.8M0 -5l1.8 1.8M5 0V-7M5 -7l-1.8 1.8M5 -7l1.8 1.8"
              stroke-width="1.1"
            />
          </template>
        </g>
        <text x="0" y="33" text-anchor="middle" font-size="9.5" fill="#cbd5e1" style="pointer-events: none">{{ node.name }}</text>
      </g>

      <g v-if="packet" :transform="`translate(${packet.x},${packet.y})`" pointer-events="none">
        <circle r="8" :fill="packet.fill" opacity="0.25" />
        <circle r="4" :fill="packet.fill" />
        <circle r="1.6" fill="#ffffff" />
      </g>
    </svg>

    <ul class="sr-only">
      <li v-for="node in nodes" :key="`alt-${node.id}`">{{ node.name }}, {{ kindLabel(node) }}</li>
      <li v-for="link in links" :key="`alt-${link.id}`">
        Enlace {{ link.id }}: {{ nodeMap.get(link.a.nodeId)?.name }} {{ link.a.interfaceId }} con
        {{ nodeMap.get(link.b.nodeId)?.name }} {{ link.b.interfaceId }}, {{ linkUp(link) ? 'activo' : 'caído' }}
      </li>
    </ul>
  </div>
</template>
