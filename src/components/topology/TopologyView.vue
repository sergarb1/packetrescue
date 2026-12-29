<script setup lang="ts">
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import type { MissionLink, MissionNode } from '@/schemas/mission-types'
import { isHostNode, isRouterNode, isSwitchNode } from '@/schemas/mission-types'
import type { SimulationHop } from '@/engine/core/types'
import { wifiInterferingChannels, wifiPowerRangeM } from '@/engine/ethernet/l2'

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

function portStpBlocked(nodeId: string, interfaceId: string): boolean {
  const node = nodeMap.value.get(nodeId)
  if (!node || !isSwitchNode(node)) return false
  return node.ports.find((p) => p.id === interfaceId)?.stpBlocked ?? false
}

function wifiMatches(link: MissionLink): boolean {
  if (!link.wireless) return true
  if (wifiInterferingChannels(link).length > 0) return false
  for (const end of [link.a, link.b]) {
    const node = nodeMap.value.get(end.nodeId)
    if (node && isHostNode(node)) {
      const iface = node.interfaces.find((i) => i.id === end.interfaceId)
      if (!iface || iface.wifiSsid !== link.wireless.ssid) return false
      if (link.wireless.security !== undefined && (iface.wifiSecurity ?? 'abierta') !== link.wireless.security) return false
      if (link.wireless.channel !== undefined && iface.wifiChannel !== undefined && iface.wifiChannel !== link.wireless.channel) {
        return false
      }
      if (link.wireless.distanceM !== undefined && link.wireless.distanceM > wifiPowerRangeM(iface.wifiPower)) {
        return false
      }
    }
  }
  return true
}

function stackMatches(link: MissionLink): boolean {
  if (!link.stack) return true
  for (const end of [link.a, link.b]) {
    const node = nodeMap.value.get(end.nodeId)
    if (!node || !isSwitchNode(node) || node.stack?.enabled !== true) return false
  }
  return true
}

/** Enlaces cuyo port-channel está suspendido por grupos EtherChannel incompatibles. */
const suspendedChannelLinks = computed(() => {
  const bundles = new Map<string, { linkId: string; a?: number; b?: number }[]>()
  for (const link of props.links) {
    const a = nodeMap.value.get(link.a.nodeId)
    const b = nodeMap.value.get(link.b.nodeId)
    if (!a || !b || !isSwitchNode(a) || !isSwitchNode(b)) continue
    const aGroup = a.ports.find((p) => p.id === link.a.interfaceId)?.channelGroup
    const bGroup = b.ports.find((p) => p.id === link.b.interfaceId)?.channelGroup
    if (aGroup === undefined && bGroup === undefined) continue
    const key = [link.a.nodeId, link.b.nodeId].sort().join('|')
    const list = bundles.get(key) ?? []
    list.push({ linkId: link.id, a: aGroup, b: bGroup })
    bundles.set(key, list)
  }
  const out = new Set<string>()
  for (const entries of bundles.values()) {
    let group: number | undefined
    let bad = false
    for (const entry of entries) {
      if (entry.a === undefined || entry.b === undefined || entry.a !== entry.b) {
        bad = true
        break
      }
      if (group === undefined) group = entry.a
      else if (group !== entry.a) {
        bad = true
        break
      }
    }
    if (bad) for (const entry of entries) out.add(entry.linkId)
  }
  return out
})

function linkUp(link: MissionLink): boolean {
  if (link.down || !wifiMatches(link) || !stackMatches(link) || suspendedChannelLinks.value.has(link.id)) return false
  return (
    interfaceUp(link.a.nodeId, link.a.interfaceId) &&
    interfaceUp(link.b.nodeId, link.b.interfaceId) &&
    !portStpBlocked(link.a.nodeId, link.a.interfaceId) &&
    !portStpBlocked(link.b.nodeId, link.b.interfaceId)
  )
}

function kindLabel(node: MissionNode): string {
  if (node.kind === 'pc') return 'PC'
  if (node.kind === 'server') return 'Servidor'
  if (node.kind === 'switch') return 'Switch'
  return 'Router'
}

/** Indicador LED del dispositivo: ámbar si alguna interfaz o puerto está desactivado. */
function nodeHasDownInterface(node: MissionNode): boolean {
  if (isHostNode(node)) return node.interfaces.some((i) => !i.adminUp)
  if (isSwitchNode(node)) return node.ports.some((p) => !p.adminUp || p.stpBlocked)
  if (isRouterNode(node)) {
    return node.interfaces.some((i) => !i.adminUp || i.subinterfaces.some((s) => !s.adminUp))
  }
  return false
}

function nodeFill(node: MissionNode): string {
  if (node.kind === 'server') return 'var(--topo-sv-fill)'
  if (node.kind === 'switch') return 'var(--topo-sw-fill)'
  if (node.kind === 'router') return 'var(--topo-rt-fill)'
  return 'var(--topo-pc-fill)'
}

function nodeStroke(node: MissionNode): string {
  if (node.kind === 'server') return 'var(--topo-sv-stroke)'
  if (node.kind === 'switch') return 'var(--topo-sw-stroke)'
  if (node.kind === 'router') return 'var(--topo-rt-stroke)'
  return 'var(--topo-pc-stroke)'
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
  let fill = 'var(--color-accent)'
  if (!hop.ok) fill = 'var(--color-err)'
  else if (hop.kind === 'arp-request' || hop.kind === 'arp-reply') fill = 'var(--color-warn)'
  else if (hop.kind === 'icmp-reply' || hop.kind === 'dns-response' || hop.kind === 'ntp-response') fill = 'var(--color-ok)'
  else if (hop.kind === 'dns-query' || hop.kind === 'ntp-request') fill = 'var(--color-srv)'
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

      <defs>
        <radialGradient id="topo-glow" cx="50%" cy="0%" r="95%">
          <stop offset="0%" :style="{ stopColor: 'var(--color-accent)' }" stop-opacity="0.14" />
          <stop offset="100%" :style="{ stopColor: 'var(--color-accent)' }" stop-opacity="0" />
        </radialGradient>
      </defs>

      <rect width="360" height="262" fill="url(#topo-glow)" />

      <g>
        <line
          v-for="link in links"
          :key="`halo-${link.id}`"
          :x1="nodePos(link.a.nodeId).x"
          :y1="nodePos(link.a.nodeId).y"
          :x2="nodePos(link.b.nodeId).x"
          :y2="nodePos(link.b.nodeId).y"
          :style="{ stroke: linkUp(link) ? 'var(--color-accent)' : 'transparent' }"
          stroke-width="9"
          stroke-opacity="0.07"
          stroke-linecap="round"
        />
        <line
          v-for="link in links"
          :key="link.id"
          :x1="nodePos(link.a.nodeId).x"
          :y1="nodePos(link.a.nodeId).y"
          :x2="nodePos(link.b.nodeId).x"
          :y2="nodePos(link.b.nodeId).y"
          :style="{ stroke: linkUp(link) ? 'var(--topo-link)' : 'var(--topo-link-down)' }"
          :stroke-width="linkUp(link) ? 2.4 : 2"
          :stroke-dasharray="linkUp(link) ? undefined : '5 5'"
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
        <circle cx="0" cy="0" r="28" fill="transparent" />
        <circle v-if="activeNodes.has(node.id)" cx="0" cy="0" r="24" :style="{ fill: 'var(--topo-glow)' }" opacity="0.14" />
        <circle
          v-if="selectedId === node.id"
          cx="0"
          cy="0"
          r="25.5"
          fill="none"
          :style="{ stroke: 'var(--topo-glow)' }"
          stroke-width="1.2"
          stroke-dasharray="3 4"
          opacity="0.65"
        />
        <circle
          cx="0"
          cy="0"
          r="17"
          :style="{ fill: nodeFill(node), stroke: nodeStroke(node) }"
          :stroke-width="selectedId === node.id ? 2.2 : 1.4"
          :stroke-opacity="selectedId === node.id ? 1 : 0.75"
        />
        <g :style="{ stroke: 'var(--topo-icon)' }" stroke-width="1.6" fill="none" stroke-linecap="round" stroke-linejoin="round" pointer-events="none">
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
        <circle
          cx="12.5"
          cy="-12.5"
          r="3.4"
          :fill="nodeHasDownInterface(node) ? 'var(--color-warn)' : 'var(--color-ok)'"
          :style="{ stroke: 'var(--topo-led-ring)' }"
          stroke-width="1.4"
          pointer-events="none"
        />
        <text
          x="0"
          y="36"
          text-anchor="middle"
          font-size="10.5"
          font-weight="600"
          stroke-width="3"
          paint-order="stroke"
          style="pointer-events: none; fill: var(--topo-label); stroke: var(--topo-label-halo)"
        >
          {{ node.name }}
        </text>
      </g>

      <g v-if="packet" :transform="`translate(${packet.x},${packet.y})`" pointer-events="none">
        <circle r="10" :fill="packet.fill" opacity="0.22" />
        <circle r="4.6" :fill="packet.fill" :stroke="'var(--topo-led-ring)'" stroke-width="1" />
        <circle r="1.7" fill="#ffffff" />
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
