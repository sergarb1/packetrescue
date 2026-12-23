<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useGameStore } from '@/stores/game'
import { getDiagnosticOptions } from '@/engine/diagnostics/diagnostics'
import { isHostNode, isSwitchNode, type Repair } from '@/schemas/mission'
import { buildRepairOptions } from '@/utils/repairOptions'
import type { SheetConfig } from '@/components/actions/repair-types'
import RepairSheet from '@/components/actions/RepairSheet.vue'
import TicketPanel from '@/components/actions/TicketPanel.vue'
import UiIcon from '@/components/common/UiIcon.vue'

const store = useGameStore()
const tab = ref<'diag' | 'repair' | 'ticket'>('diag')
const sheet = ref<SheetConfig | null>(null)
const portId = ref<string | null>(null)
const pingTarget = ref('')

const node = computed(() => store.selectedNode)
const state = computed(() => store.session?.state ?? null)
const diagnosticOptions = computed(() => (node.value ? getDiagnosticOptions(node.value) : []))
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
      add(n.interfaces[0].ip, `${n.name} · ${n.interfaces[0].ip}`)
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
    <div class="flex gap-1.5" role="tablist" aria-label="Acciones del técnico">
      <button
        type="button"
        role="tab"
        :aria-selected="tab === 'diag'"
        class="min-h-11 flex-1 rounded-lg px-2 text-sm font-semibold"
        :class="tab === 'diag' ? 'bg-accent text-slate-900' : 'bg-panel2 text-slate-300'"
        @click="tab = 'diag'"
      >
        Diagnóstico
      </button>
      <button
        type="button"
        role="tab"
        :aria-selected="tab === 'repair'"
        class="min-h-11 flex-1 rounded-lg px-2 text-sm font-semibold"
        :class="tab === 'repair' ? 'bg-accent text-slate-900' : 'bg-panel2 text-slate-300'"
        @click="tab = 'repair'"
      >
        Reparar
      </button>
      <button
        type="button"
        role="tab"
        :aria-selected="tab === 'ticket'"
        class="min-h-11 flex-1 rounded-lg px-2 text-sm font-semibold"
        :class="tab === 'ticket' ? 'bg-accent text-slate-900' : 'bg-panel2 text-slate-300'"
        @click="tab = 'ticket'"
      >
        Ticket
      </button>
    </div>

    <div
      v-if="tab === 'diag'"
      role="tabpanel"
      aria-label="Diagnóstico"
      class="space-y-4 rounded-xl border border-slate-700/60 bg-panel p-3"
    >
      <div>
        <p class="mb-2 text-xs text-slate-400">
          Diagnóstico de <span class="font-semibold text-slate-200">{{ node?.name }}</span>
        </p>
        <div class="grid grid-cols-2 gap-2">
          <button
            v-for="option in diagnosticOptions"
            :key="option.id"
            type="button"
            class="min-h-11 rounded-lg border border-slate-700 bg-panel2 px-3 py-2 text-left text-sm text-slate-200 active:border-accent"
            @click="store.runDiagnosticAction(option.id)"
          >
            {{ option.label }}
          </button>
        </div>
      </div>

      <div v-if="node && isHostNode(node) && pingTargets.length > 0">
        <label for="ping-target" class="mb-2 block text-xs text-slate-400">Prueba de conectividad (ping)</label>
        <div class="flex gap-2">
          <select
            id="ping-target"
            v-model="pingTarget"
            aria-label="Destino del ping"
            class="min-h-11 min-w-0 flex-1 rounded-lg border border-slate-700 bg-panel2 px-2 text-sm text-slate-100"
          >
            <option v-for="target in pingTargets" :key="target.value" :value="target.value">{{ target.label }}</option>
          </select>
          <button
            type="button"
            class="min-h-11 shrink-0 rounded-lg bg-accent px-4 text-sm font-semibold text-slate-900 active:opacity-80"
            @click="runPing"
          >
            Lanzar ping
          </button>
        </div>
        <p class="mt-2 text-xs text-slate-400">
          El ping solo tiene éxito si el paquete llega al destino y la respuesta puede volver.
        </p>
      </div>
      <p v-else-if="node && !isHostNode(node)" class="text-xs text-slate-400">
        El ping se lanza desde equipos cliente (PC o servidor). Selecciona uno en la topología.
      </p>
    </div>

    <div
      v-else-if="tab === 'repair'"
      role="tabpanel"
      aria-label="Reparar"
      class="space-y-3 rounded-xl border border-slate-700/60 bg-panel p-3"
    >
      <div v-if="node && isSwitchNode(node)">
        <p class="mb-2 text-xs text-slate-400">Puerto del switch</p>
        <div class="flex flex-wrap gap-1.5">
          <button
            v-for="port in switchPorts"
            :key="port.id"
            type="button"
            class="min-h-10 rounded-lg border px-2.5 font-mono text-xs"
            :class="
              (portId ?? switchPorts[0]?.id) === port.id
                ? 'border-accent bg-accent/15 text-accent'
                : 'border-slate-700 bg-panel2 text-slate-300'
            "
            :aria-pressed="(portId ?? switchPorts[0]?.id) === port.id"
            @click="portId = port.id"
          >
            {{ port.name }}
          </button>
        </div>
      </div>

      <div class="space-y-2">
        <button
          v-for="option in repairOptions"
          :key="option.key"
          type="button"
          class="min-h-11 w-full rounded-lg border border-slate-700 bg-panel2 px-3 py-2 text-left active:border-accent"
          @click="sheet = option.sheet"
        >
          <span class="block text-sm text-slate-100">{{ option.label }}</span>
          <span v-if="option.hint" class="block font-mono text-[11px] text-slate-400">{{ option.hint }}</span>
        </button>
      </div>

      <button
        v-if="store.session?.canUndo"
        type="button"
        class="flex min-h-11 w-full items-center justify-center gap-2 rounded-lg border border-slate-600 px-3 text-sm text-slate-200"
        @click="store.undoRepair()"
      >
        <UiIcon name="undo" :size="16" /> Deshacer la última intervención
      </button>
      <p class="text-xs text-slate-400">
        Cada cambio aplicado cuenta como una intervención. Puedes cancelar antes de aplicar.
      </p>
    </div>

    <div
      v-else
      role="tabpanel"
      aria-label="Ticket"
      class="rounded-xl border border-slate-700/60 bg-panel p-3"
    >
      <TicketPanel />
    </div>

    <RepairSheet :sheet="sheet" @close="sheet = null" @apply="applySheet" />
  </section>
</template>
