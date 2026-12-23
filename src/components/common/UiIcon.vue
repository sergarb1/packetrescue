<script setup lang="ts">
export type IconName =
  | 'back'
  | 'star'
  | 'star-filled'
  | 'lock'
  | 'check'
  | 'cross'
  | 'hint'
  | 'close'
  | 'offline'
  | 'online'
  | 'play'
  | 'replay'
  | 'undo'
  | 'link'
  | 'device-pc'
  | 'device-switch'
  | 'device-router'
  | 'device-server'

withDefaults(defineProps<{ name: IconName; size?: number }>(), { size: 20 })
</script>

<template>
  <svg
    :width="size"
    :height="size"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    stroke-width="2"
    stroke-linecap="round"
    stroke-linejoin="round"
    aria-hidden="true"
    focusable="false"
  >
    <template v-if="name === 'back'">
      <path d="M15 18l-6-6 6-6" />
    </template>
    <template v-else-if="name === 'star' || name === 'star-filled'">
      <path
        :fill="name === 'star-filled' ? 'currentColor' : 'none'"
        d="M12 3.5l2.6 5.3 5.9.9-4.3 4.1 1 5.8L12 16.9l-5.2 2.7 1-5.8L3.5 9.7l5.9-.9z"
      />
    </template>
    <template v-else-if="name === 'lock'">
      <rect x="5" y="11" width="14" height="9" rx="2" />
      <path d="M8 11V8a4 4 0 018 0v3" />
    </template>
    <template v-else-if="name === 'check'">
      <path d="M5 12.5l4.5 4.5L19 7" />
    </template>
    <template v-else-if="name === 'cross'">
      <path d="M6 6l12 12M18 6L6 18" />
    </template>
    <template v-else-if="name === 'hint'">
      <path d="M9 18h6M10 21h4M12 3a6 6 0 00-3.5 10.9c.6.5 1 1.2 1 2.1h5c0-.9.4-1.6 1-2.1A6 6 0 0012 3z" />
    </template>
    <template v-else-if="name === 'close'">
      <path d="M6 6l12 12M18 6L6 18" />
    </template>
    <template v-else-if="name === 'offline'">
      <path d="M3 3l18 18M8 16.5a5 5 0 016.5-1M5 13a9 9 0 013-2M2 9.5a14 14 0 014-2.8M12 20h.01" />
    </template>
    <template v-else-if="name === 'online'">
      <path d="M8 16.5a5 5 0 018 0M5 13a9 9 0 0114 0M2 9.5a14 14 0 0120 0M12 20h.01" />
    </template>
    <template v-else-if="name === 'play'">
      <path d="M7 4l12 8-12 8z" fill="currentColor" />
    </template>
    <template v-else-if="name === 'replay'">
      <path d="M4 12a8 8 0 108-8H8M8 1L5 4l3 3" />
    </template>
    <template v-else-if="name === 'undo'">
      <path d="M9 14L4 9l5-5M4 9h10a6 6 0 010 12h-3" />
    </template>
    <template v-else-if="name === 'link'">
      <path d="M10 14a4 4 0 005.7 0l3-3a4 4 0 00-5.7-5.7l-1 1M14 10a4 4 0 00-5.7 0l-3 3a4 4 0 005.7 5.7l1-1" />
    </template>
    <template v-else-if="name === 'device-pc'">
      <rect x="3" y="4" width="18" height="12" rx="1.5" />
      <path d="M8 20h8M12 16v4" />
    </template>
    <template v-else-if="name === 'device-switch'">
      <rect x="2" y="8" width="20" height="8" rx="1.5" />
      <path d="M6 12h5M15 12h3" />
    </template>
    <template v-else-if="name === 'device-router'">
      <rect x="3" y="13" width="18" height="7" rx="1.5" />
      <path d="M7 13V8M7 8l-2 2M7 8l2 2M12 13V6M12 6l-2 2M12 6l2 2M17 13V8M17 8l-2 2M17 8l2 2" />
    </template>
    <template v-else-if="name === 'device-server'">
      <rect x="4" y="3" width="16" height="7" rx="1.5" />
      <rect x="4" y="14" width="16" height="7" rx="1.5" />
      <path d="M8 6.5h.01M8 17.5h.01" />
    </template>
  </svg>
</template>
