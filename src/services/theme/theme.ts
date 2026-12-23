import type { Settings } from '@/services/persistence/storage'

export type ThemeName = Settings['theme']

/** Aplica el tema al documento y actualiza el color de la barra del navegador. */
export function applyTheme(theme: ThemeName): void {
  if (typeof document === 'undefined') return
  const root = document.documentElement
  root.dataset.theme = theme
  root.style.colorScheme = theme
  const meta = document.querySelector('meta[name="theme-color"]')
  if (meta) meta.setAttribute('content', theme === 'light' ? '#eef3f9' : '#07131f')
}
