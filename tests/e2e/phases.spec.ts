import { expect, test } from '@playwright/test'

test('ticket 401: el servicio web detenido se activa y la web responde', async ({ page }) => {
  await page.goto('./')
  await page.getByRole('button', { name: /Ir al ticket 401: El portal web no responde/ }).click()
  await expect(page.getByRole('heading', { name: 'Ticket #401' })).toBeVisible()

  await page.getByRole('button', { name: 'SRV-Web, Servidor', exact: true }).click()
  await page.getByRole('tab', { name: 'Reparar' }).click()
  await page.getByRole('button', { name: /Activar servicio web/ }).click()
  const sheet = page.getByRole('dialog')
  await sheet.getByRole('button', { name: 'Aplicar cambio' }).click()
  await expect(page.getByText('Servicio web activado en SRV-Web.')).toBeVisible()
  await expect(sheet).toBeHidden()

  await page.getByRole('button', { name: /^PC-Publicidad, PC/ }).click()
  await page.getByRole('tab', { name: 'Diagnóstico' }).click()
  await page.getByRole('button', { name: 'Probar web (HTTP)' }).click()
  const consoleArea = page.getByLabel('Salida de consola del dispositivo seleccionado')
  await expect(consoleArea).toContainText('HTTP/1.1 200 OK')

  await page.getByRole('button', { name: 'Verificar y cerrar ticket' }).click()
  await expect(page.getByRole('heading', { name: '¡Ticket resuelto!' })).toBeVisible()
  await expect(page.getByText('Ticket #401 · El portal web no responde: servicio detenido')).toBeVisible()
})

test('ticket 203: la VLAN nativa del trunk se iguala con la del otro extremo', async ({ page }) => {
  await page.goto('./')
  await page.getByRole('button', { name: /Ir al ticket 203: VLAN nativa incoherente en el trunk/ }).click()
  await expect(page.getByRole('heading', { name: 'Ticket #203' })).toBeVisible()

  await page.getByRole('button', { name: 'SW-Core, Switch', exact: true }).click()
  await page.getByRole('tab', { name: 'Reparar' }).click()
  await page.getByRole('button', { name: 'Fa0/24', exact: true }).click()
  await page.getByRole('button', { name: /Cambiar VLAN nativa del trunk/ }).click()
  const sheet = page.getByRole('dialog')
  await sheet.getByRole('button', { name: 'VLAN 1 · DEFAULT' }).click()
  await sheet.getByRole('button', { name: 'Aplicar cambio' }).click()
  await expect(page.getByText('VLAN nativa de Fa0/24 de SW-Core cambiada a VLAN 1.')).toBeVisible()
  await expect(sheet).toBeHidden()

  await page.getByRole('button', { name: 'Verificar y cerrar ticket' }).click()
  await expect(page.getByRole('heading', { name: '¡Ticket resuelto!' })).toBeVisible()
  await expect(page.getByText('Ticket #203 · VLAN nativa incoherente en el trunk')).toBeVisible()
})

test('inicio: logros y práctica infinita generan un ticket de práctica', async ({ page }) => {
  await page.goto('./')
  await page.getByRole('button', { name: /^Logros/ }).click()
  const dialog = page.getByRole('dialog')
  await expect(dialog.getByRole('heading', { name: 'Logros y progreso' })).toBeVisible()
  await expect(dialog.getByText('Primer ticket resuelto')).toBeVisible()
  await dialog.getByRole('button', { name: 'Cerrar logros' }).click()
  await expect(dialog).toBeHidden()

  await page.getByRole('button', { name: 'Práctica infinita' }).click()
  const practice = page.getByRole('dialog')
  await practice.getByLabel('Semilla de práctica').fill('7')
  await practice.getByRole('button', { name: 'Empezar práctica' }).click()
  await expect(page.getByRole('heading', { name: 'Ticket #900' })).toBeVisible()
  await expect(page.getByText('variante', { exact: false }).first()).toBeVisible()
  await expect(page.getByText('· Práctica')).toBeVisible()
})

test('modo docente: examen determinista sin pistas', async ({ page }) => {
  await page.goto('./')
  await page.getByRole('button', { name: 'Modo docente' }).click()
  await expect(page.getByRole('heading', { name: 'Modo docente' })).toBeVisible()

  await page.getByLabel('Semilla del examen').fill('prueba-e2e')
  await page.getByLabel('Número de misiones del examen').selectOption('3')
  const preview = page.getByText(/Misiones: /)
  await expect(preview).toBeVisible()
  const firstPreview = await preview.textContent()
  await page.reload()
  await page.getByRole('button', { name: 'Modo docente' }).click()
  await page.getByLabel('Semilla del examen').fill('prueba-e2e')
  await page.getByLabel('Número de misiones del examen').selectOption('3')
  await expect(preview).toHaveText(firstPreview ?? '')

  await page.getByRole('button', { name: 'Comenzar examen' }).click()
  await expect(page.getByRole('heading', { name: /Ticket #\d+/ })).toBeVisible()
  await expect(page.getByText('· Examen')).toBeVisible()
  await expect(page.getByRole('button', { name: 'Abrir pistas' })).toHaveCount(0)

  await page.getByRole('button', { name: 'Volver a la campaña' }).click()
  await expect(page.getByRole('heading', { name: 'Elige tu misión' })).toBeVisible()
})
