<script setup lang="ts">
import UiIcon from '@/components/common/UiIcon.vue'

const steps = [
  {
    n: 1,
    title: '¿Hay enlace?',
    text: 'Comprueba que la interfaz del equipo y el puerto del switch están activos. Un puerto desactivado no reenvía tráfico.',
  },
  {
    n: 2,
    title: '¿La IP encaja?',
    text: 'IP, máscara y puerta de enlace deben ser coherentes con la subred. Y no puede haber dos equipos con la misma IP.',
  },
  {
    n: 3,
    title: '¿Llega a su puerta de enlace?',
    text: 'Si el ping al router falla, el problema está en la red local: enlace, VLAN del puerto, máscara o puerta de enlace.',
  },
  {
    n: 4,
    title: '¿Conoce el router el camino?',
    text: 'Un ping fallido en otra subred puede deberse a una ruta ausente, una ruta mal apuntada o falta de ruta de retorno.',
  },
  {
    n: 5,
    title: '¿Y el DNS?',
    text: 'Si la IP responde pero el nombre no, el problema está en la resolución de nombres: servidor DNS configurado o registro.',
  },
]

const skills = [
  { icon: 'activity' as const, title: 'Diagnóstico', text: 'Ver configuración, rutas, VLANs o ARP. No cuenta como intervención.' },
  { icon: 'play' as const, title: 'Ping', text: 'Prueba de ida y vuelta. Si falla, la topología muestra dónde se detiene el paquete.' },
  { icon: 'wrench' as const, title: 'Reparar', text: 'Cada cambio aplicado es una intervención. Puedes deshacer la última.' },
  { icon: 'hint' as const, title: 'Pistas', text: 'Tres pistas por ticket. Usar cualquier pista limita el resultado a 2★.' },
]
</script>

<template>
  <div class="space-y-5">
    <section>
      <h3 class="font-display text-sm font-semibold tracking-wide text-slate-100">Método en 5 pasos</h3>
      <p class="mt-1 text-xs leading-snug text-slate-400">Ve de la capa más baja a la más alta. En cuanto un paso falle, ya sabes dónde mirar.</p>
      <ol class="mt-3 space-y-2">
        <li v-for="step in steps" :key="step.n" class="surface-2 flex gap-3 p-3">
          <span class="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-accent/15 font-mono text-xs font-bold text-accent">
            {{ step.n }}
          </span>
          <div class="min-w-0">
            <p class="text-sm font-semibold text-slate-100">{{ step.title }}</p>
            <p class="mt-0.5 text-xs leading-snug text-slate-400">{{ step.text }}</p>
          </div>
        </li>
      </ol>
    </section>

    <section>
      <h3 class="font-display text-sm font-semibold tracking-wide text-slate-100">Habilidades del técnico</h3>
      <ul class="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2">
        <li v-for="skill in skills" :key="skill.title" class="surface-2 flex items-start gap-2.5 p-3">
          <span class="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-panel text-accent">
            <UiIcon :name="skill.icon" :size="15" />
          </span>
          <div class="min-w-0">
            <p class="text-sm font-semibold text-slate-100">{{ skill.title }}</p>
            <p class="mt-0.5 text-xs leading-snug text-slate-400">{{ skill.text }}</p>
          </div>
        </li>
      </ul>
    </section>
  </div>
</template>
