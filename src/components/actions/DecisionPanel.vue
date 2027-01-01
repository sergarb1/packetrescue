<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useGameStore } from '@/stores/game'
import { getDiagnosticOptions } from '@/engine/diagnostics/diagnostics'
import { hostUnit } from '@/engine/core/state'
import { isHostNode, isSwitchNode, type Repair } from '@/schemas/mission-types'
import { buildRepairOptions } from '@/utils/repairOptions'
import type { SheetConfig } from '@/components/actions/repair-types'
import RepairSheet from '@/components/actions/RepairSheet.vue'
import TicketPanel from '@/components/actions/TicketPanel.vue'
import UiIcon from '@/components/common/UiIcon.vue'

const store = useGameStore()
const tab = ref<'ticket' | 'diag' | 'repair'>('ticket')
const sheet = ref<SheetConfig | null>(null)
const portId = ref<string | null>(null)
const pingTarget = ref('')

const node = computed(() => store.selectedNode)
const state = computed(() => store.session?.state ?? null)
const diagnosticOptions = computed(() => (node.value ? getDiagnosticOptions(node.value, state.value ?? undefined) : []))
const switchPorts = computed(() => (node.value && isSwitchNode(node.value) ? node.value.ports : []))
const repairOptions = computed(() =>
  node.value && state.value ? buildRepairOptions(state.value, node.value, portId.value) : [],
)

const pingTargets = computed<{ value: string; label: string }[]>(() => {
  const st = state.value
  const current = node.value
  if (!st || !current || !isHostNode(current)) return []
  const list: { value: string; label: string }[] = []
  const seen = new Set<string>()
  const add = (value: string, label: string) => {
    if (seen.has(value)) return
    seen.add(value)
    list.push({ value, label })
  }
  for (const n of st.nodes) {
    if (isHostNode(n) && n.id !== current.id) {
      const ip = hostUnit(st, n.id)?.ip ?? n.interfaces[0].ip
      if (ip !== '0.0.0.0') add(ip, `${n.name} · ${ip}`)
    }
    if (n.kind === 'server') {
      for (const record of n.services?.dns?.records ?? []) {
        add(record.name, `${record.name} (nombre DNS)`)
      }
    }
    if (n.kind === 'router') {
      for (const iface of n.interfaces) {
        if (iface.ip) add(iface.ip, `${n.name} ${iface.name} · ${iface.ip}`)
        for (const sub of iface.subinterfaces) {
          add(sub.ip, `${n.name} ${sub.name} · ${sub.ip}`)
        }
      }
    }
  }
  return list
})

watch(
  () => node.value?.id,
  () => {
    portId.value = null
    sheet.value = null
    if (!pingTargets.value.some((t) => t.value === pingTarget.value)) {
      pingTarget.value = pingTargets.value[0]?.value ?? ''
    }
  },
  { immediate: true },
)

watch(
  pingTargets,
  (list) => {
    if (!list.some((t) => t.value === pingTarget.value)) {
      pingTarget.value = list[0]?.value ?? ''
    }
  },
  { immediate: true },
)

function runPing(): void {
  if (pingTarget.value) store.runPingAction(pingTarget.value)
}

function applySheet(repair: Repair): void {
  const outcome = store.applyRepairAction(repair)
  sheet.value = null
  if (!outcome.ok && store.session) {
    store.session.feedback = outcome.message
    store.session.feedbackKind = 'warn'
  }
}
</script>

<template>
  <section class="space-y-3">
    <div class="grid grid-cols-3 gap-1 rounded-2xl border border-line/60 bg-panel/70 p-1" role="tablist" aria-label="Acciones del técnico">
      <button
        type="button"
        role="tab"
        :aria-selected="tab === 'ticket'"
        class="flex min-h-16 flex-col items-center justify-center gap-0.5 rounded-xl px-1 text-xs font-semibold transition-colors sm:min-h-11 sm:flex-row sm:gap-1.5 sm:px-2 sm:text-sm"
        :class="tab === 'ticket' ? 'bg-accent text-slate-950' : 'text-slate-300 hover:bg-panel2'"
        @click="tab = 'ticket'"
      >
        <UiIcon name="ticket" :size="16" />
        Ticket
      </button>
      <button
        type="button"
        role="tab"
        :aria-selected="tab === 'diag'"
        class="flex min-h-16 flex-col items-center justify-center gap-0.5 rounded-xl px-1 text-xs font-semibold transition-colors sm:min-h-11 sm:flex-row sm:gap-1.5 sm:px-2 sm:text-sm"
        :class="tab === 'diag' ? 'bg-accent text-slate-950' : 'text-slate-300 hover:bg-panel2'"
        @click="tab = 'diag'"
      >
        <UiIcon name="activity" :size="16" />
        Diagnóstico
      </button>
      <button
        type="button"
        role="tab"
        :aria-selected="tab === 'repair'"
        class="flex min-h-16 flex-col items-center justify-center gap-0.5 rounded-xl px-1 text-xs font-semibold transition-colors sm:min-h-11 sm:flex-row sm:gap-1.5 sm:px-2 sm:text-sm"
        :class="tab === 'repair' ? 'bg-accent text-slate-950' : 'text-slate-300 hover:bg-panel2'"
        @click="tab = 'repair'"
      >
        <UiIcon name="wrench" :size="16" />
        Reparar
      </button>
    </div>

    <div v-if="tab === 'ticket'" role="tabpanel" aria-label="Ticket" class="surface p-3.5">
      <TicketPanel />
    </div>

    <div v-else-if="tab === 'diag'" role="tabpanel" aria-label="Diagnóstico" class="surface space-y-4 p-3.5">
      <div>
        <p class="mb-2 text-sm text-slate-400">
          Diagnóstico de <span class="font-semibold text-slate-100">{{ node?.name }}</span>
        </p>
        <div class="grid grid-cols-2 gap-2">
          <button
            v-for="option in diagnosticOptions"
            :key="option.id"
            type="button"
            class="surface-2 min-h-12 rounded-xl px-3 py-2 text-left text-sm font-medium text-slate-100 transition-colors hover:border-accent/60 active:border-accent"
            @click="store.runDiagnosticAction(option.id)"
          >
            {{ option.label }}
          </button>
        </div>
      </div>

      <div v-if="node && isHostNode(node) && pingTargets.length > 0" class="border-t border-line/40 pt-3.5">
        <label for="ping-target" class="mb-2 block text-sm text-slate-400">Prueba de conectividad (ping)</label>
        <div class="flex flex-col gap-2 sm:flex-row">
          <select
            id="ping-target"
            v-model="pingTarget"
            aria-label="Destino del ping"
            class="min-h-12 w-full min-w-0 rounded-xl border border-line bg-panel2 px-3 text-base text-slate-100 sm:flex-1"
          >
            <option v-for="target in pingTargets" :key="target.value" :value="target.value">{{ target.label }}</option>
          </select>
          <button type="button" class="btn btn-primary min-h-12 w-full shrink-0 px-4 sm:w-auto" @click="runPing">
            <UiIcon name="play" :size="15" />
            Lanzar ping
          </button>
        </div>
        <p class="mt-2 text-xs leading-snug text-slate-400">
          El ping solo tiene éxito si el paquete llega al destino y la respuesta puede volver. Si falla, arriba verás un
          truco para seguir investigando.
        </p>
      </div>
      <p v-else-if="node && !isHostNode(node)" class="border-t border-line/40 pt-3 text-sm leading-snug text-slate-400">
        El ping se lanza desde equipos cliente (PC o servidor). Selecciona uno en la topología para probar la conectividad
        de extremo a extremo.
      </p>
    </div>

    <div v-else-if="tab === 'repair'" role="tabpanel" aria-label="Reparar" class="surface space-y-3 p-3.5">
      <div v-if="node && isSwitchNode(node)">
        <p class="mb-2 text-sm text-slate-400">Puerto del switch</p>
        <div class="flex flex-wrap gap-1.5">
          <button
            v-for="port in switchPorts"
            :key="port.id"
            type="button"
            class="min-h-12 rounded-xl border px-3.5 font-mono text-sm font-semibold transition-colors"
            :class="
              (portId ?? switchPorts[0]?.id) === port.id
                ? 'border-accent bg-accent/15 text-accent'
                : 'border-line bg-panel2 text-slate-300'
            "
            :aria-pressed="(portId ?? switchPorts[0]?.id) === port.id"
            @click="portId = port.id"
          >
            {{ port.name }}
            <span
              class="ml-1 inline-block h-1.5 w-1.5 rounded-full align-middle"
              :class="port.adminUp ? 'bg-ok' : 'bg-warn'"
              aria-hidden="true"
            ></span>
          </button>
        </div>
      </div>

      <div class="space-y-2">
        <button
          v-for="option in repairOptions"
          :key="option.key"
          type="button"
          class="surface-2 flex min-h-14 w-full items-center justify-between gap-2 rounded-xl px-3.5 py-2.5 text-left transition-colors hover:border-accent/60 active:border-accent"
          @click="sheet = option.sheet"
        >
          <span class="min-w-0">
            <span class="block text-[15px] font-medium text-slate-100">{{ option.label }}</span>
            <span v-if="option.hint" class="block font-mono text-xs text-slate-400">{{ option.hint }}</span>
          </span>
          <UiIcon name="chevron-right" :size="16" class="shrink-0 text-slate-500" />
        </button>
      </div>

      <button
        v-if="store.session?.canUndo"
        type="button"
        class="btn btn-ghost min-h-12 w-full"
        @click="store.undoRepair()"
      >
        <UiIcon name="undo" :size="16" /> Deshacer la última intervención
      </button>
      <p class="text-xs leading-snug text-slate-400">
        Cada cambio aplicado cuenta como una intervención. Puedes cancelar antes de aplicar o deshacer la última.
      </p>
    </div>

    <RepairSheet :sheet="sheet" @close="sheet = null" @apply="applySheet" />
  </section>
</template>
