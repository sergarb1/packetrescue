import { expect, test } from '@playwright/test'

test('ticket 101: diagnosticar, reparar, cerrar y conservar el progreso', async ({ page }) => {
  await page.goto('./')
  await expect(page.getByRole('heading', { name: 'PACKET RESCUE' })).toBeVisible()
  await expect(page.getByText('0/3 misiones')).toBeVisible()

  await page.getByRole('button', { name: 'Comenzar campaña' }).click()
  await expect(page.getByText('Ticket #101')).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Gateway incorrecto' })).toBeVisible()

  // PC-Recepción viene seleccionado por defecto: lanzar ping al servidor
  await page.getByLabel('Destino del ping').selectOption('192.168.20.10')
  await page.getByRole('button', { name: 'Lanzar ping' }).click()
  await expect(page.getByLabel('Salida de consola del dispositivo seleccionado')).toContainText('ARP sin respuesta')
  await expect(page.getByText('Mov. 0')).toBeVisible()

  // Sin desbordamiento horizontal en viewport móvil
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)
  expect(overflow).toBeLessThanOrEqual(1)

  // Reparar: cambiar la puerta de enlace por la del router
  await page.getByRole('tab', { name: 'Reparar' }).click()
  await page.getByRole('button', { name: /Cambiar puerta de enlace/ }).click()
  const sheet = page.getByRole('dialog')
  await expect(sheet).toBeVisible()
  await sheet.getByRole('button', { name: '192.168.10.1', exact: true }).click()
  await sheet.getByRole('button', { name: 'Aplicar cambio' }).click()
  await expect(page.getByText('Mov. 1')).toBeVisible()
  await expect(page.getByText('Puerta de enlace de PC-Recepción (eth0) cambiada a 192.168.10.1.')).toBeVisible()

  // Comprobar el ping corregido desde el inspector
  await page.getByRole('tab', { name: 'Diagnóstico' }).click()
  await page.getByRole('button', { name: 'Lanzar ping' }).click()
  await expect(page.getByLabel('Salida de consola del dispositivo seleccionado')).toContainText('Respuesta de 192.168.20.10')

  // Verificar y cerrar el ticket
  await page.getByRole('tab', { name: 'Ticket' }).click()
  await page.getByRole('button', { name: 'Verificar y cerrar ticket' }).click()
  await expect(page.getByRole('heading', { name: '¡Ticket resuelto!' })).toBeVisible()
  await expect(page.getByText('Ticket #101 · Gateway incorrecto')).toBeVisible()
  await expect(page.getByText('+120')).toBeVisible()
  await expect(page.getByRole('button', { name: 'Siguiente misión' })).toBeVisible()

  // El progreso sobrevive a una recarga
  await page.reload()
  await expect(page.getByRole('heading', { name: 'PACKET RESCUE' })).toBeVisible()
  await expect(page.getByText('1/3 misiones')).toBeVisible()
  await expect(page.getByRole('button', { name: 'Continuar campaña' })).toBeVisible()
})

test('ticket 101: una reparación incorrecta no cierra el ticket', async ({ page }) => {
  await page.goto('./')
  await page.getByRole('button', { name: 'Comenzar campaña' }).click()
  await page.getByRole('tab', { name: 'Reparar' }).click()
  await page.getByRole('button', { name: /Cambiar puerta de enlace/ }).click()
  const sheet = page.getByRole('dialog')
  await sheet.getByRole('button', { name: '192.168.10.254', exact: true }).click()
  // Mismo valor actual: el botón de aplicar permanece deshabilitado
  await expect(sheet.getByRole('button', { name: 'Aplicar cambio' })).toBeDisabled()
  await sheet.getByRole('button', { name: 'Cancelar' }).click()

  // Elegir una dirección de otra subred no resuelve la misión
  await page.getByRole('button', { name: /Cambiar puerta de enlace/ }).click()
  const sheet2 = page.getByRole('dialog')
  await sheet2.getByRole('button', { name: '192.168.20.1', exact: true }).click()
  await sheet2.getByRole('button', { name: 'Aplicar cambio' }).click()
  await page.getByRole('tab', { name: 'Ticket' }).click()
  await page.getByRole('button', { name: 'Verificar y cerrar ticket' }).click()
  await expect(page.getByText('Todavía no se cumplen todos los objetivos')).toBeVisible()
  await expect(page.getByRole('heading', { name: '¡Ticket resuelto!' })).toHaveCount(0)
})

test('la aplicación funciona offline tras la primera carga (PWA)', async ({ page, context }) => {
  await page.goto('./')
  await page.evaluate(async () => {
    if ('serviceWorker' in navigator) await navigator.serviceWorker.ready
  })
  // Esperar a que el Service Worker controle la página
  await page.waitForFunction(() => !!navigator.serviceWorker.controller, undefined, { timeout: 20_000 })
  await context.setOffline(true)
  await page.reload()
  await expect(page.getByRole('heading', { name: 'PACKET RESCUE' })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Comenzar campaña' })).toBeVisible()
  await context.setOffline(false)
})
