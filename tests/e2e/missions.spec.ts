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
  await seedProgress(page, { completed: { '100': done(60), '101': done(120) } })
  await page.goto('./')
  await page.getByRole('button', { name: 'Continuar campaña' }).click()
  await expect(page.getByRole('heading', { name: 'Ticket #102' })).toBeVisible()

  // Ping por defecto al otro PC de la oficina: falla porque el gateway queda fuera de la subred
  await page.getByRole('tab', { name: 'Diagnóstico' }).click()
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
  await seedProgress(page, { completed: { '100': done(60), '101': done(120), '102': done(130) } })
  await page.goto('./')
  await page.getByRole('button', { name: 'Continuar campaña' }).click()
  await expect(page.getByRole('heading', { name: 'Ticket #103' })).toBeVisible()

  // PC-Ventas no llega ni a su puerta de enlace
  await page.getByRole('button', { name: 'PC-Ventas, PC', exact: true }).click()
  await page.getByRole('tab', { name: 'Diagnóstico' }).click()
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

test('selector de misiones y capturas de verificación visual', async ({ page }) => {
  await seedProgress(page, { completed: { '100': done(60), '101': done(120), '102': done(130) } })
  await page.goto('./')
  await expect(page.getByText('3/44 misiones')).toBeVisible()
  await page.screenshot({ path: 'test-results/verificacion-inicio.png', fullPage: false })

  await page.getByRole('button', { name: 'Elegir misión' }).click()
  await expect(page.getByRole('heading', { name: 'Elige tu misión' })).toBeVisible()
  await page.screenshot({ path: 'test-results/verificacion-misiones.png', fullPage: true })

  // Filtro de misiones completadas
  await page.getByRole('button', { name: /Completadas/ }).click()
  await expect(page.getByRole('button', { name: /Abrir ticket 101: Gateway incorrecto/ })).toBeVisible()
  await expect(page.getByRole('button', { name: /Abrir ticket 104/ })).toHaveCount(0)

  // Volver a todas y abrir el ticket 100 para capturar la partida
  await page.getByRole('button', { name: /Todas/ }).click()
  await page.getByRole('button', { name: 'Abrir ticket 100: Interfaz desactivada' }).click()
  await expect(page.getByRole('heading', { name: 'Ticket #100' })).toBeVisible()
  await page.screenshot({ path: 'test-results/verificacion-juego-100.png', fullPage: true })

  // Abrir pistas y trucos
  await page.getByRole('button', { name: 'Abrir pistas' }).click()
  const dialog = page.getByRole('dialog')
  await expect(dialog.getByRole('heading', { name: /Ayuda · Ticket #100/ })).toBeVisible()
  await dialog.getByRole('button', { name: 'Mostrar pista 1 de 3' }).click()
  await expect(dialog.getByText('Orientación')).toBeVisible()
  await page.screenshot({ path: 'test-results/verificacion-pistas.png', fullPage: false })
  await dialog.getByRole('tab', { name: 'Trucos' }).click()
  await expect(dialog.getByText('Método en 5 pasos')).toBeVisible()
  await page.screenshot({ path: 'test-results/verificacion-trucos.png', fullPage: false })
  await dialog.getByRole('tab', { name: 'Teoría' }).click()
  await expect(dialog.getByText('Pista exprés (no resta estrellas)')).toBeVisible()
  await expect(dialog.getByText('Interfaz de red')).toBeVisible()
  await page.screenshot({ path: 'test-results/verificacion-teoria.png', fullPage: false })

  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)
  expect(overflow).toBeLessThanOrEqual(1)
})

test('ticket 107: dirección de red en el PC se resuelve cambiando la IP', async ({ page }) => {
  const completed: Record<string, ReturnType<typeof done>> = {}
  for (const id of ['100', '101', '102', '103', '104', '105', '106']) completed[id] = done(100)
  await seedProgress(page, { completed })
  await page.goto('./')
  await page.getByRole('button', { name: 'Continuar campaña' }).click()
  await expect(page.getByRole('heading', { name: 'Ticket #107' })).toBeVisible()

  await page.getByRole('tab', { name: 'Diagnóstico' }).click()
  await page.getByLabel('Destino del ping').selectOption('192.168.10.10')
  await page.getByRole('button', { name: 'Lanzar ping' }).click()
  await expect(page.getByLabel('Salida de consola del dispositivo seleccionado')).toContainText('no es una dirección de host válida')

  await page.getByRole('tab', { name: 'Reparar' }).click()
  await page.getByRole('button', { name: /Cambiar dirección IP/ }).click()
  const sheet = page.getByRole('dialog')
  await sheet.getByRole('button', { name: '192.168.10.20', exact: true }).click()
  await sheet.getByRole('button', { name: 'Aplicar cambio' }).click()
  await expect(page.getByText('Mov. 1')).toBeVisible()
  await expect(page.getByText('Lección:', { exact: false })).toBeVisible()

  await page.getByRole('tab', { name: 'Ticket' }).click()
  await expect(page.getByText('Teoría rápida')).toBeVisible()
  await page.getByRole('button', { name: 'Verificar y cerrar ticket' }).click()
  await expect(page.getByRole('heading', { name: '¡Ticket resuelto!' })).toBeVisible()
  await expect(page.getByText('Ticket #107 · Dirección de red en el PC')).toBeVisible()
})

test('inicio: la instalación es opcional y las misiones se eligen con un toque', async ({ page }) => {
  await seedProgress(page, { completed: { '100': done(60), '101': done(120) } })
  await page.goto('./')

  // Tarjeta de instalación discreta: deja claro que se puede jugar sin instalar
  const installButton = page.getByRole('button', { name: /Instalar aplicación/ })
  await expect(installButton).toBeVisible()
  await expect(installButton).toContainText('Opcional: puedes jugar sin instalar')
  await installButton.click()
  const dialog = page.getByRole('dialog')
  await expect(dialog.getByRole('heading', { name: 'Instalar Packet Rescue' })).toBeVisible()
  await expect(dialog.getByText('Puedes jugar sin instalar.')).toBeVisible()
  await page.screenshot({ path: 'test-results/verificacion-instalar.png', fullPage: false })
  await dialog.getByRole('button', { name: 'Cerrar instalación' }).click()
  await expect(dialog).toHaveCount(0)

  // Elección rápida de misión desde el inicio: todos los tickets están disponibles sin completar los anteriores
  await expect(page.getByRole('button', { name: /Ir al ticket 102/ })).toBeEnabled()
  await expect(page.getByRole('button', { name: /Ir al ticket 105/ })).toBeEnabled()
  await expect(page.getByText('Bloqueado', { exact: true })).toHaveCount(0)
  await page.getByRole('button', { name: /Ir al ticket 102/ }).click()
  await expect(page.getByRole('heading', { name: 'Ticket #102' })).toBeVisible()

  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)
  expect(overflow).toBeLessThanOrEqual(1)
})

test('ticket 116: OSPF desactivado se resuelve activándolo en R-DATACENTER', async ({ page }) => {
  await page.goto('./')
  await page.getByRole('button', { name: /Ir al ticket 116: OSPF desactivado en un router/ }).click()
  await expect(page.getByRole('heading', { name: 'Ticket #116' })).toBeVisible()

  await page.getByRole('button', { name: 'R-DATACENTER, Router', exact: true }).click()
  await page.getByRole('tab', { name: 'Diagnóstico' }).click()
  await page.getByRole('button', { name: 'Ver OSPF' }).click()
  await expect(page.getByLabel('Salida de consola del dispositivo seleccionado')).toContainText('OSPF: desactivado')

  await page.getByRole('tab', { name: 'Reparar' }).click()
  await page.getByRole('button', { name: /Activar OSPF en R-DATACENTER/ }).click()
  const sheet = page.getByRole('dialog')
  await sheet.getByRole('button', { name: 'Aplicar cambio' }).click()
  await expect(page.getByText('Mov. 1')).toBeVisible()
  await expect(page.getByText('OSPF activado en R-DATACENTER (área 0).')).toBeVisible()

  await page.getByRole('button', { name: 'Verificar y cerrar ticket' }).click()
  await expect(page.getByRole('heading', { name: '¡Ticket resuelto!' })).toBeVisible()
  await expect(page.getByText('Ticket #116 · OSPF desactivado en un router')).toBeVisible()
  await page.screenshot({ path: 'test-results/verificacion-116-resultados.png', fullPage: false })
})

test('ticket 120: cable desconectado se resuelve revisando el enlace', async ({ page }) => {
  await page.goto('./')
  await page.getByRole('button', { name: /Ir al ticket 120: Cable de red desconectado/ }).click()
  await expect(page.getByRole('heading', { name: 'Ticket #120' })).toBeVisible()

  await page.getByRole('button', { name: /^PC-Contabilidad, PC/ }).click()
  await page.getByRole('tab', { name: 'Reparar' }).click()
  await page.getByRole('button', { name: /Revisar cable hacia SW-Oficina/ }).click()
  const sheet = page.getByRole('dialog')
  await sheet.getByRole('button', { name: 'Aplicar cambio' }).click()
  await expect(page.getByText('Cable entre PC-Contabilidad y SW-Oficina reconectado.')).toBeVisible()

  await page.getByRole('button', { name: 'Verificar y cerrar ticket' }).click()
  await expect(page.getByRole('heading', { name: '¡Ticket resuelto!' })).toBeVisible()
  await expect(page.getByText('Ticket #120 · Cable de red desconectado')).toBeVisible()
})

test('ticket 123: servicio DHCP detenido se resuelve activándolo en el servidor', async ({ page }) => {
  await page.goto('./')
  await page.getByRole('button', { name: /Ir al ticket 123: El PC no recibe dirección DHCP/ }).click()
  await expect(page.getByRole('heading', { name: 'Ticket #123' })).toBeVisible()

  // El PC no tiene IP: el diagnóstico lo muestra
  await page.getByRole('tab', { name: 'Diagnóstico' }).click()
  await page.getByRole('button', { name: 'Ver configuración IP' }).click()
  const consoleArea = page.getByLabel('Salida de consola del dispositivo seleccionado')
  await expect(consoleArea).toContainText('modo DHCP')
  await expect(consoleArea).toContainText('sin dirección')

  // En el servidor, el servicio DHCP está detenido
  await page.getByRole('button', { name: 'SRV-Intranet, Servidor', exact: true }).click()
  await page.getByRole('button', { name: 'Ver servicios' }).click()
  await expect(consoleArea).toContainText('dhcp: detenido')

  await page.getByRole('tab', { name: 'Reparar' }).click()
  await page.getByRole('button', { name: /Activar servicio DHCP/ }).click()
  const sheet = page.getByRole('dialog')
  await sheet.getByRole('button', { name: 'Aplicar cambio' }).click()
  await expect(page.getByText('Servicio DHCP activado en SRV-Intranet.')).toBeVisible()

  await page.getByRole('button', { name: 'Verificar y cerrar ticket' }).click()
  await expect(page.getByRole('heading', { name: '¡Ticket resuelto!' })).toBeVisible()
  await expect(page.getByText('Ticket #123 · El PC no recibe dirección DHCP')).toBeVisible()
})

test('ticket 125: EtherChannel incompatible se resuelve igualando el grupo de Fa0/24', async ({ page }) => {
  await page.goto('./')
  await page.getByRole('button', { name: /Ir al ticket 125: EtherChannel con extremos incompatibles/ }).click()
  await expect(page.getByRole('heading', { name: 'Ticket #125' })).toBeVisible()

  await page.getByRole('button', { name: 'SW-Core, Switch', exact: true }).click()
  await page.getByRole('tab', { name: 'Diagnóstico' }).click()
  await page.getByRole('button', { name: 'Ver EtherChannel' }).click()
  const consoleArea = page.getByLabel('Salida de consola del dispositivo seleccionado')
  await expect(consoleArea).toContainText('Po1 (L2)')
  await expect(consoleArea).toContainText('suspended')

  await page.getByRole('tab', { name: 'Reparar' }).click()
  await page.getByRole('button', { name: 'Fa0/24', exact: true }).click()
  await page.getByRole('button', { name: /Cambiar grupo EtherChannel/ }).click()
  const sheet = page.getByRole('dialog')
  await sheet.getByRole('button', { name: 'Grupo 1 (Po1)' }).click()
  await sheet.getByRole('button', { name: 'Aplicar cambio' }).click()
  await expect(page.getByText('Puerto Fa0/24 de SW-Core asignado al grupo EtherChannel 1.')).toBeVisible()

  await page.getByRole('button', { name: 'Verificar y cerrar ticket' }).click()
  await expect(page.getByRole('heading', { name: '¡Ticket resuelto!' })).toBeVisible()
  await expect(page.getByText('Ticket #125 · EtherChannel con extremos incompatibles')).toBeVisible()
})

test('ticket 127: seguridad Wi-Fi incompatible se resuelve cambiando a WPA3', async ({ page }) => {
  await page.goto('./')
  await page.getByRole('button', { name: /Ir al ticket 127: Wi-Fi con seguridad incompatible/ }).click()
  await expect(page.getByRole('heading', { name: 'Ticket #127' })).toBeVisible()

  await page.getByRole('tab', { name: 'Reparar' }).click()
  await page.getByRole('button', { name: /Cambiar seguridad Wi-Fi/ }).click()
  const sheet = page.getByRole('dialog')
  await sheet.getByRole('button', { name: 'WPA3', exact: true }).click()
  await sheet.getByRole('button', { name: 'Aplicar cambio' }).click()
  await expect(page.getByText('Seguridad Wi-Fi de PC-Móvil (wlan0) cambiada a WPA3.')).toBeVisible()

  await page.getByRole('button', { name: 'Verificar y cerrar ticket' }).click()
  await expect(page.getByRole('heading', { name: '¡Ticket resuelto!' })).toBeVisible()
  await expect(page.getByText('Ticket #127 · Wi-Fi con seguridad incompatible (WPA3)')).toBeVisible()
})

test('ticket 129: Wi-Fi sin cobertura se resuelve subiendo la potencia del cliente', async ({ page }) => {
  await page.goto('./')
  await page.getByRole('button', { name: /Ir al ticket 129: Wi-Fi sin cobertura por potencia baja/ }).click()
  await expect(page.getByRole('heading', { name: 'Ticket #129' })).toBeVisible()

  // El cliente ya está seleccionado y está en el SSID, seguridad y canal correctos, pero con potencia baja
  await page.getByRole('tab', { name: 'Diagnóstico' }).click()
  await page.getByRole('button', { name: 'Ver configuración IP' }).click()
  const consoleArea = page.getByLabel('Salida de consola del dispositivo seleccionado')
  await expect(consoleArea).toContainText('potencia baja (15 m)')

  // El punto de acceso confirma que el cliente está a 38 m
  await page.getByRole('button', { name: 'SW-Oficina, Switch', exact: true }).click()
  await page.getByRole('button', { name: 'Ver Wi-Fi' }).click()
  await expect(consoleArea).toContainText('distancia al cliente: 38 m')

  await page.getByRole('button', { name: /^PC-Móvil, PC/ }).click()
  await page.getByRole('tab', { name: 'Reparar' }).click()
  await page.getByRole('button', { name: /Cambiar potencia Wi-Fi/ }).click()
  const sheet = page.getByRole('dialog')
  await sheet.getByRole('button', { name: 'Alta (50 m)' }).click()
  await sheet.getByRole('button', { name: 'Aplicar cambio' }).click()
  await expect(page.getByText('Potencia Wi-Fi de PC-Móvil (wlan0) cambiada a alta (50 m).')).toBeVisible()
  await expect(sheet).toBeHidden()

  // El diagnóstico confirma la nueva potencia del cliente
  await page.getByRole('tab', { name: 'Diagnóstico' }).click()
  await page.getByRole('button', { name: 'Ver configuración IP' }).click()
  await expect(consoleArea).toContainText('potencia alta (50 m)')
  await page.screenshot({ path: 'test-results/verificacion-129-juego.png', fullPage: false })

  await page.getByRole('button', { name: 'Verificar y cerrar ticket' }).click()
  await expect(page.getByRole('heading', { name: '¡Ticket resuelto!' })).toBeVisible()
  await expect(page.getByText('Ticket #129 · Wi-Fi sin cobertura por potencia baja')).toBeVisible()
})

test('ticket 130: la interferencia Wi-Fi se resuelve cambiando el canal del punto de acceso', async ({ page }) => {
  await page.goto('./')
  await page.getByRole('button', { name: /Ir al ticket 130: Wi-Fi con interferencia del vecino/ }).click()
  await expect(page.getByRole('heading', { name: 'Ticket #130' })).toBeVisible()

  await page.getByRole('button', { name: 'SW-Oficina, Switch', exact: true }).click()
  await page.getByRole('tab', { name: 'Diagnóstico' }).click()
  await page.getByRole('button', { name: 'Ver Wi-Fi' }).click()
  const consoleArea = page.getByLabel('Salida de consola del dispositivo seleccionado')
  await expect(consoleArea).toContainText('interferencia')
  await expect(consoleArea).toContainText('red vecina en canal 6')

  await page.getByRole('tab', { name: 'Reparar' }).click()
  await page.getByRole('button', { name: 'Fa0/1', exact: true }).click()
  await page.getByRole('button', { name: /Cambiar canal del punto de acceso/ }).click()
  const sheet = page.getByRole('dialog')
  await sheet.getByRole('button', { name: 'Canal 11', exact: true }).click()
  await sheet.getByRole('button', { name: 'Aplicar cambio' }).click()
  await expect(page.getByText('Canal del punto de acceso en Fa0/1 de SW-Oficina cambiado al canal 11.')).toBeVisible()
  await expect(sheet).toBeHidden()

  // El punto de acceso emite ahora en el canal 11 y ya no hay interferencia
  await page.getByRole('tab', { name: 'Diagnóstico' }).click()
  await page.getByRole('button', { name: 'Ver Wi-Fi' }).click()
  await expect(consoleArea).toContainText('canal 11')
  await page.screenshot({ path: 'test-results/verificacion-130-juego.png', fullPage: false })

  await page.getByRole('button', { name: 'Verificar y cerrar ticket' }).click()
  await expect(page.getByRole('heading', { name: '¡Ticket resuelto!' })).toBeVisible()
  await expect(page.getByText('Ticket #130 · Wi-Fi con interferencia del vecino')).toBeVisible()
})

test('tema claro y oscuro: se cambia desde Inicio y se recuerda', async ({ page }) => {
  await page.goto('./')
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark')

  await page.getByRole('button', { name: 'Cambiar a tema claro' }).click()
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light')
  await page.screenshot({ path: 'test-results/verificacion-inicio-claro.png', fullPage: false })

  // El selector de Ajustes refleja el tema activo y el tema sobrevive a una recarga
  await page.getByRole('button', { name: 'Ajustes' }).click()
  await expect(page.getByRole('radio', { name: /Claro/ })).toHaveAttribute('aria-checked', 'true')
  await page.reload()
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light')
  await page.getByRole('button', { name: 'Comenzar campaña' }).click()
  await expect(page.getByRole('heading', { name: 'Ticket #100' })).toBeVisible()
  await page.screenshot({ path: 'test-results/verificacion-juego-100-claro.png', fullPage: true })

  // Volver al tema oscuro desde Inicio
  await page.getByRole('button', { name: 'Volver a la campaña' }).click()
  await page.getByRole('button', { name: 'Volver al inicio' }).click()
  await page.getByRole('button', { name: 'Cambiar a tema oscuro' }).click()
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark')
})
