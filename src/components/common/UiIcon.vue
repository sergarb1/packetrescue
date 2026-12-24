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
  | 'grid'
  | 'gear'
  | 'guide'
  | 'wrench'
  | 'activity'
  | 'ticket'
  | 'chevron-right'
  | 'spark'
  | 'sun'
  | 'moon'
  | 'download'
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
    <template v-else-if="name === 'grid'">
      <rect x="4" y="4" width="7" height="7" rx="1.6" />
      <rect x="13" y="4" width="7" height="7" rx="1.6" />
      <rect x="4" y="13" width="7" height="7" rx="1.6" />
      <rect x="13" y="13" width="7" height="7" rx="1.6" />
    </template>
    <template v-else-if="name === 'gear'">
      <circle cx="12" cy="12" r="3" />
      <path d="M12 2.5v3M12 18.5v3M2.5 12h3M18.5 12h3M5.3 5.3l2.1 2.1M16.6 16.6l2.1 2.1M18.7 5.3l-2.1 2.1M7.4 16.6l-2.1 2.1" />
    </template>
    <template v-else-if="name === 'guide'">
      <path d="M5 5.5A2.5 2.5 0 017.5 3H19v15H7.5A2.5 2.5 0 005 20.5z" />
      <path d="M5 20.5A2.5 2.5 0 017.5 18H19v3H7.5A2.5 2.5 0 015 20.5z" />
      <path d="M9 7.5h6M9 11h4" stroke-width="1.6" />
    </template>
    <template v-else-if="name === 'wrench'">
      <path d="M14.8 6.6a4 4 0 00-5.4 5.1L4.3 16.8a1.4 1.4 0 000 2l.9.9a1.4 1.4 0 002 0l5.1-5.1a4 4 0 005.1-5.4l-2.4 2.4-2.7-.6-.6-2.7z" />
    </template>
    <template v-else-if="name === 'activity'">
      <path d="M3 12h3.5L9 4.5l5 15 2.5-7.5H21" />
    </template>
    <template v-else-if="name === 'ticket'">
      <path d="M4 7a2 2 0 012-2h12a2 2 0 012 2v2.5a2.5 2.5 0 000 5V17a2 2 0 01-2 2H6a2 2 0 01-2-2v-2.5a2.5 2.5 0 000-5z" />
      <path d="M14.5 5v2M14.5 11v2M14.5 17v2" stroke-width="1.6" />
    </template>
    <template v-else-if="name === 'chevron-right'">
      <path d="M9 6l6 6-6 6" />
    </template>
    <template v-else-if="name === 'spark'">
      <path d="M11 3l1.7 4.4L17 9l-4.3 1.6L11 15l-1.7-4.4L5 9l4.3-1.6z" />
      <path d="M18 14.5l.8 2.1 2.2.9-2.2.9-.8 2.1-.8-2.1-2.2-.9 2.2-.9z" />
    </template>
    <template v-else-if="name === 'sun'">
      <circle cx="12" cy="12" r="4" />
      <path d="M12 2.5v2.5M12 19v2.5M2.5 12H5M19 12h2.5M5.3 5.3l1.8 1.8M16.9 16.9l1.8 1.8M18.7 5.3l-1.8 1.8M7.1 16.9l-1.8 1.8" />
    </template>
    <template v-else-if="name === 'moon'">
      <path d="M20 14.5A8 8 0 019.5 4a8 8 0 1010.5 10.5z" />
    </template>
    <template v-else-if="name === 'download'">
      <path d="M12 3v12M7 10l5 5 5-5M5 21h14" />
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
