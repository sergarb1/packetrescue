import { defineConfig, devices } from '@playwright/test'

/**
 * Pruebas de extremo a extremo con el Chrome instalado en el sistema (channel: 'chrome').
 * No requieren descargar navegadores de Playwright.
 */
export default defineConfig({
  testDir: './tests/e2e',
  timeout: 60_000,
  fullyParallel: false,
  retries: 0,
  reporter: [['list']],
  use: {
    baseURL: 'http://localhost:4173/packetrescue/',
    ...devices['Pixel 5'],
    channel: 'chrome',
    screenshot: 'only-on-failure',
  },
  webServer: {
    command: 'npm run preview -- --port 4173 --strictPort',
    url: 'http://localhost:4173/packetrescue/',
    reuseExistingServer: true,
    timeout: 90_000,
  },
})
