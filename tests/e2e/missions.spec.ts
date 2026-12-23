import { expect, test, type Page } from '@playwright/test'

interface SeedOptions {
  completed: Record<string, { stars: number; bestMoves: number; bestXp: number; attempts: number; completedAt: string }>
}

async function seedProgress(page: Page, options: SeedOptions): Promise<void> {
  const save = {
    version: 1,
    progress: {
      completed: options.completed,
      xp: Object.values(options.completed).reduce((acc, p) => acc + p.bestXp, 0),
      lastMissionId: null,
      streak: 0,
      bestStreak: 0,
    },
    settings: { sound: false, haptics: false, animations: false },
  }
  await page.addInitScript((data) => {
    window.localStorage.setItem('packet-rescue:save', JSON.stringify(data))
  }, save)
}

const done = (xp: number) => ({ stars: 3, bestMoves: 1, bestXp: xp, attempts: 1, completedAt: '2026-12-23T10:00:00.000Z' })

test('ticket 102: máscara incorrecta se resuelve cambiando el prefijo a /25', async ({ page }) => {
  await seedProgress(page, { completed: { '101': done(120) } })
  await page.goto('./')
  await page.getByRole('button', { name: 'Continuar campaña' }).click()
  await expect(page.getByText('Ticket #102')).toBeVisible()

  // Ping por defecto al otro PC de la oficina: falla porque el gateway queda fuera de la subred
  await page.getByRole('button', { name: 'Lanzar ping' }).click()
  await expect(page.getByLabel('Salida de consola del dispositivo seleccionado')).toContainText('no pertenece a la subred local')

  await page.getByRole('tab', { name: 'Reparar' }).click()
  await page.getByRole('button', { name: /Cambiar máscara de subred/ }).click()
  const sheet = page.getByRole('dialog')
  await sheet.getByRole('button', { name: '/25', exact: true }).click()
  await sheet.getByRole('button', { name: 'Aplicar cambio' }).click()
  await expect(page.getByText('Mov. 1')).toBeVisible()
  await expect(page.getByText('Máscara de PC-Contabilidad (eth0) cambiada a /25.')).toBeVisible()

  await page.getByRole('tab', { name: 'Ticket' }).click()
  await page.getByRole('button', { name: 'Verificar y cerrar ticket' }).click()
  await expect(page.getByRole('heading', { name: '¡Ticket resuelto!' })).toBeVisible()
  await expect(page.getByText('Ticket #102 · Máscara incorrecta')).toBeVisible()
  await expect(page.getByText('+130')).toBeVisible()
})

test('ticket 103: VLAN equivocada se resuelve asignando Fa0/3 a la VLAN 20', async ({ page }) => {
  await seedProgress(page, { completed: { '101': done(120), '102': done(130) } })
  await page.goto('./')
  await page.getByRole('button', { name: 'Continuar campaña' }).click()
  await expect(page.getByText('Ticket #103')).toBeVisible()

  // PC-Ventas no llega ni a su puerta de enlace
  await page.getByRole('button', { name: 'PC-Ventas, PC', exact: true }).click()
  await page.getByLabel('Destino del ping').selectOption('192.168.30.10')
  await page.getByRole('button', { name: 'Lanzar ping' }).click()
  await expect(page.getByLabel('Salida de consola del dispositivo seleccionado')).toContainText('ARP sin respuesta')
  await page.screenshot({ path: 'test-results/verificacion-103-juego.png', fullPage: false })

  // Diagnóstico del switch: VLAN del puerto Fa0/3
  await page.getByRole('button', { name: 'SW-Oficina, Switch', exact: true }).click()
  await page.getByRole('button', { name: 'Ver VLANs' }).click()
  await expect(page.getByLabel('Salida de consola del dispositivo seleccionado')).toContainText('Fa0/3')

  await page.getByRole('tab', { name: 'Reparar' }).click()
  await page.getByRole('button', { name: 'Fa0/3', exact: true }).click()
  await page.getByRole('button', { name: /Asignar VLAN de acceso/ }).click()
  const sheet = page.getByRole('dialog')
  await sheet.getByRole('button', { name: /VLAN 20/ }).click()
  await sheet.getByRole('button', { name: 'Aplicar cambio' }).click()
  await expect(page.getByText('Mov. 1')).toBeVisible()
  await expect(page.getByText('Puerto Fa0/3 de SW-Oficina asignado a VLAN 20 en modo acceso.')).toBeVisible()

  await page.getByRole('tab', { name: 'Ticket' }).click()
  await page.getByRole('button', { name: 'Verificar y cerrar ticket' }).click()
  await expect(page.getByRole('heading', { name: '¡Ticket resuelto!' })).toBeVisible()
  await expect(page.getByText('Ticket #103 · VLAN equivocada')).toBeVisible()
  await expect(page.getByText('+140')).toBeVisible()
  await page.screenshot({ path: 'test-results/verificacion-103-resultados.png', fullPage: false })

  // Sin desbordamiento horizontal
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)
  expect(overflow).toBeLessThanOrEqual(1)
})
