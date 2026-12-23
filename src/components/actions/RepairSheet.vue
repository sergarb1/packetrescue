<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import type { Repair } from '@/schemas/mission'
import type { SheetConfig } from '@/components/actions/repair-types'
import UiIcon from '@/components/common/UiIcon.vue'

const props = defineProps<{ sheet: SheetConfig | null }>()
const emit = defineEmits<{ (e: 'close'): void; (e: 'apply', repair: Repair): void }>()

const choice = ref<string | number | number[] | null>(null)

watch(
  () => props.sheet,
  (sheet) => {
    if (!sheet) {
      choice.value = null
      return
    }
    if (sheet.kind === 'confirm') {
      choice.value = null
    } else if (sheet.kind === 'allowed') {
      choice.value = [...sheet.current]
    } else {
      choice.value = null
    }
  },
  { immediate: true },
)

function isChoice(value: string | number): boolean {
  return choice.value === value
}

function toggleAllowed(vlanId: number): void {
  const current = Array.isArray(choice.value) ? choice.value : []
  choice.value = current.includes(vlanId) ? current.filter((v) => v !== vlanId) : [...current, vlanId]
}

function allowedSelected(vlanId: number): boolean {
  return Array.isArray(choice.value) && choice.value.includes(vlanId)
}

const canConfirm = computed(() => {
  const sheet = props.sheet
  if (!sheet) return false
  if (sheet.kind === 'confirm') return true
  if (choice.value === null) return false
  if (sheet.kind === 'ip') return typeof choice.value === 'string' && choice.value !== sheet.current
  if (sheet.kind === 'prefix') return typeof choice.value === 'number' && choice.value !== sheet.current
  if (sheet.kind === 'vlan') return typeof choice.value === 'number' && choice.value !== sheet.current
  if (sheet.kind === 'allowed') {
    const a = Array.isArray(choice.value) ? [...choice.value].sort((x, y) => x - y) : []
    const b = [...sheet.current].sort((x, y) => x - y)
    return JSON.stringify(a) !== JSON.stringify(b)
  }
  return typeof choice.value === 'number'
})

function confirm(): void {
  const sheet = props.sheet
  if (!sheet || !canConfirm.value) return
  let repair: Repair | null = null
  switch (sheet.kind) {
    case 'ip':
      if (typeof choice.value === 'string') repair = sheet.make(choice.value)
      break
    case 'prefix':
      if (typeof choice.value === 'number') repair = sheet.make(choice.value)
      break
    case 'vlan':
      if (typeof choice.value === 'number') repair = sheet.make(choice.value)
      break
    case 'allowed':
      if (Array.isArray(choice.value)) repair = sheet.make(choice.value)
      break
    case 'route':
      if (typeof choice.value === 'number') {
        const c = sheet.candidates[choice.value]
        if (c) repair = sheet.make({ network: c.network, prefix: c.prefix, nextHop: c.nextHop })
      }
      break
    case 'confirm':
      repair = sheet.make()
      break
  }
  if (repair) emit('apply', repair)
}

const titleId = 'repair-sheet-title'
</script>

<template>
  <div
    v-if="sheet"
    class="fixed inset-0 z-40 flex items-end justify-center bg-black/65 sm:items-center"
    role="dialog"
    aria-modal="true"
    :aria-labelledby="titleId"
    @click.self="emit('close')"
  >
    <div class="flex max-h-[82dvh] w-full max-w-md flex-col rounded-t-2xl border border-slate-700 bg-panel sm:rounded-2xl">
      <header class="flex items-start justify-between gap-3 border-b border-slate-700/70 px-4 py-3">
        <div class="min-w-0">
          <h2 :id="titleId" class="text-base font-semibold">{{ sheet.title }}</h2>
          <p v-if="sheet.kind !== 'confirm' && sheet.subtitle" class="text-xs text-slate-400">{{ sheet.subtitle }}</p>
        </div>
        <button
          type="button"
          class="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg text-slate-300 hover:bg-slate-700/60"
          aria-label="Cerrar"
          @click="emit('close')"
        >
          <UiIcon name="close" :size="20" />
        </button>
      </header>

      <div class="min-h-0 flex-1 overflow-y-auto px-4 py-3">
        <template v-if="sheet.kind === 'confirm'">
          <p class="text-sm leading-relaxed text-slate-200">{{ sheet.message }}</p>
        </template>

        <template v-else-if="sheet.kind === 'ip'">
          <p class="mb-2 text-xs text-slate-400">Selecciona una dirección:</p>
          <div class="grid grid-cols-2 gap-2">
            <button
              v-for="value in sheet.candidates"
              :key="value"
              type="button"
              class="flex min-h-11 items-center justify-between gap-1 rounded-lg border px-3 py-2 font-mono text-sm"
              :class="
                isChoice(value)
                  ? 'border-accent bg-accent/15 text-accent'
                  : 'border-slate-700 bg-panel2 text-slate-200'
              "
              :aria-pressed="isChoice(value)"
              @click="choice = value"
            >
              <span>{{ value }}</span>
              <span v-if="value === sheet.current" class="text-[10px] text-slate-400" aria-hidden="true">actual</span>
            </button>
          </div>
        </template>

        <template v-else-if="sheet.kind === 'prefix'">
          <p class="mb-2 text-xs text-slate-400">Selecciona la máscara (prefijo CIDR):</p>
          <div class="flex flex-wrap gap-2">
            <button
              v-for="value in sheet.candidates"
              :key="value"
              type="button"
              class="flex min-h-11 min-w-16 items-center justify-center gap-1 rounded-lg border px-3 font-mono text-sm"
              :class="
                isChoice(value)
                  ? 'border-accent bg-accent/15 text-accent'
                  : 'border-slate-700 bg-panel2 text-slate-200'
              "
              :aria-pressed="isChoice(value)"
              @click="choice = value"
            >
              /{{ value }}
              <span v-if="value === sheet.current" class="text-[10px] text-slate-400" aria-hidden="true">actual</span>
            </button>
          </div>
        </template>

        <template v-else-if="sheet.kind === 'vlan'">
          <p class="mb-2 text-xs text-slate-400">Selecciona la VLAN:</p>
          <div class="flex flex-wrap gap-2">
            <button
              v-for="vlan in sheet.candidates"
              :key="vlan.id"
              type="button"
              class="flex min-h-11 items-center gap-1 rounded-lg border px-3 text-sm"
              :class="
                isChoice(vlan.id)
                  ? 'border-accent bg-accent/15 text-accent'
                  : 'border-slate-700 bg-panel2 text-slate-200'
              "
              :aria-pressed="isChoice(vlan.id)"
              @click="choice = vlan.id"
            >
              <span class="font-mono">VLAN {{ vlan.id }}</span>
              <span class="text-xs text-slate-400">{{ vlan.name }}</span>
            </button>
          </div>
        </template>

        <template v-else-if="sheet.kind === 'allowed'">
          <p class="mb-2 text-xs text-slate-400">Marca las VLANs permitidas en el trunk:</p>
          <div class="flex flex-wrap gap-2">
            <button
              v-for="vlan in sheet.candidates"
              :key="vlan.id"
              type="button"
              class="flex min-h-11 items-center gap-1 rounded-lg border px-3 text-sm"
              :class="
                allowedSelected(vlan.id)
                  ? 'border-accent bg-accent/15 text-accent'
                  : 'border-slate-700 bg-panel2 text-slate-200'
              "
              :aria-pressed="allowedSelected(vlan.id)"
              @click="toggleAllowed(vlan.id)"
            >
              <UiIcon v-if="allowedSelected(vlan.id)" name="check" :size="14" />
              <span class="font-mono">VLAN {{ vlan.id }}</span>
              <span class="text-xs text-slate-400">{{ vlan.name }}</span>
            </button>
          </div>
        </template>

        <template v-else-if="sheet.kind === 'route'">
          <p class="mb-2 text-xs text-slate-400">Selecciona la ruta a añadir:</p>
          <div class="flex flex-col gap-2">
            <button
              v-for="(candidate, index) in sheet.candidates"
              :key="candidate.label"
              type="button"
              class="min-h-11 rounded-lg border px-3 py-2 text-left font-mono text-sm"
              :class="
                isChoice(index)
                  ? 'border-accent bg-accent/15 text-accent'
                  : 'border-slate-700 bg-panel2 text-slate-200'
              "
              :aria-pressed="isChoice(index)"
              @click="choice = index"
            >
              {{ candidate.label }}
            </button>
          </div>
        </template>
      </div>

      <footer class="flex gap-2 border-t border-slate-700/70 px-4 py-3 pb-safe">
        <button
          type="button"
          class="min-h-11 flex-1 rounded-lg border border-slate-600 px-4 text-sm text-slate-200"
          @click="emit('close')"
        >
          Cancelar
        </button>
        <button
          type="button"
          class="min-h-11 flex-1 rounded-lg px-4 text-sm font-semibold"
          :class="canConfirm ? (sheet.kind === 'confirm' && sheet.danger ? 'bg-err text-white' : 'bg-accent text-slate-900') : 'cursor-not-allowed bg-slate-700 text-slate-400'"
          :disabled="!canConfirm"
          @click="confirm"
        >
          {{ sheet.kind === 'confirm' && sheet.danger ? 'Confirmar' : 'Aplicar cambio' }}
        </button>
      </footer>
    </div>
  </div>
</template>

