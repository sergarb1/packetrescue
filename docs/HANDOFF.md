# Handoff · Estado del proyecto

Última actualización: 2027-01-01 · Versión 0.4.0 (fases 4–9 implementadas)

## Resumen

**Packet Rescue: Network Operations** es un simulador educativo de incidencias de red (Vue 3 + TS +
Vite + Tailwind 4 + Pinia + PWA). El alumno recibe un ticket, inspecciona una topología simulada,
lanza diagnósticos reales, aplica reparaciones y cierra el ticket cuando el motor confirma que la
red funciona de verdad. No hay respuestas hardcodeadas: las condiciones de victoria son predicados
declarativos en JSON.

- URL publicada: https://sergarb1.github.io/packetrescue/
- Repositorio: https://github.com/sergarb1/packetrescue (`main`, GitHub Pages con Actions)
- Licencia: GNU AGPL v3 (`AGPL-3.0-only`). Ver `LICENSE`.
- Stack: Vue 3.5, TypeScript strict, Vite 8, Tailwind 4, Pinia, Zod 4, vite-plugin-pwa, Vitest 5,
  Playwright (Chrome del sistema), ESLint 10.
- Sin backend, sin router (vista activa en Pinia), sin recursos remotos obligatorios.

## Estado actual (hecho)

### Motor (`src/engine`, sin Vue ni DOM)

- IPv4 real (CIDR, red/difusión, `/31`, `/32`, VLSM, puertas de enlace).
- Ethernet educativo: VLAN de acceso, trunks 802.1Q, aprendizaje MAC, inundación, ARP, router-on-a-stick.
- Rutas estáticas, ruta por defecto, prefijo más largo, TTL, bucles, ping de ida y vuelta, DNS (registros A).
- OSPF educativo (vecinos directos del mismo área, rutas `O`), NAT/PAT de salida con vuelta,
  ACL entrantes (`permit`/`deny`, `ip`/`icmp`) y HSRP (IP virtual, prioridad, router activo).
- Enlaces caídos (`link.down`), Wi-Fi por SSID (`host.wifiSsid` frente a `link.wireless.ssid`) y
  puertos de switch bloqueados por STP (`port.stpBlocked`).
- DHCP determinista: hosts con `dhcp: true` reciben la primera dirección libre del rango del
  servidor DHCP de su red local (`services.dhcp`). NTP: el cliente sincroniza con un servidor
  accesible que tenga `services.ntp.enabled`. Web: `fetchWeb` (`src/engine/services/web.ts`)
  resuelve el nombre por DNS, comprueba ping de ida y vuelta y exige `services.web.enabled` en el
  servidor; el diagnóstico `Probar web (HTTP)` del host ejecuta `curl` simulado.
- EtherChannel educativo: puertos de switch con `channelGroup`; si los dos extremos o los miembros
  del mismo par de switches no coinciden en el grupo, el port-channel se suspende entero y no
  reenvía tráfico. Stacking: enlaces `stack: true` solo activos si los dos switches tienen
  `stack.enabled`. Wi-Fi avanzado: `wifiSecurity` (abierta/WPA2/WPA3) y `wifiChannel` del host
  deben coincidir con la `wireless` del enlace. Cobertura e interferencia: `wifiPower` del cliente
  (`baja` 15 m, `media` 30 m, `alta` 50 m) frente a `wireless.distanceM`, y `wireless.noiseChannels`
  (redes vecinas): el enlace falla si algún canal vecino se solapa con el del punto de acceso
  (diferencia ≤ 4 en 2,4 GHz). Diagnósticos: `show etherchannel summary`, `show stack` y
  `show dot11` (canal, distancia y interferencia) en switches; `ip a` muestra seguridad, canal y
  potencia Wi-Fi.
- Reparaciones: `setIp`, `setPrefix`, `setGateway`, `setDns`, `setAdmin`, `setAccessVlan`, `setPortMode`,
  `setTrunkAllowed`, `setNativeVlan`, `addStaticRoute`, `removeStaticRoute`, `setOspf`, `setNat`, `setAcl`,
  `setHsrp`, `setLink`, `setWifi`, `setStp`, `setService` (dhcp/ntp/web), `setNtp`, `setWifiSecurity`,
  `setWifiChannel`, `setEtherChannel`, `setStack`, `setWifiPower`, `setApChannel`.
- Diagnósticos CLI de solo lectura, condiciones de victoria declarativas, puntuación (estrellas/XP/rangos).
- Validación completa de misiones con `validateMission`.

### Misiones (`src/data/missions/`) — 44 tickets en 6 campañas

| ID | Título | Fallo | Reparación de referencia |
| --- | --- | --- | --- |
| 100 | Interfaz desactivada | `adminUp: false` en la interfaz del PC | `setAdmin` |
| 101 | Gateway incorrecto | Gateway fuera de la subred local | `setGateway` |
| 102 | Máscara incorrecta | `/26` en una LAN `/25` | `setPrefix` |
| 103 | VLAN equivocada | Puerto de acceso en VLAN 1 en vez de VLAN 20 | `setAccessVlan` |
| 104 | Servidor DNS incorrecto | DNS apunta a una IP sin servidor | `setDns` |
| 105 | Dirección IP duplicada | Dos PC con la misma IP | `setIp` |
| 106 | Puerto del switch desactivado | Puerto Fa0/3 en `adminUp: false` | `setAdmin` |
| 107 | Dirección de red en el PC | IP 192.168.10.0/24 (dirección de red) | `setIp` |
| 108 | El servidor no responde | Interfaz eth0 del servidor en `adminUp: false` | `setAdmin` |
| 109 | Ruta estática ausente | R-OFICINA sin ruta a 192.168.20.0/24 | `addStaticRoute` |
| 110 | Trunk sin VLAN permitida | Trunk Fa0/24 solo permite VLAN 10 | `setTrunkAllowed` |
| 111 | Ruta por defecto ausente | R-OFICINA sin ruta 0.0.0.0/0 hacia R-ISP | `addStaticRoute` |
| 112 | Enlace al router en modo acceso | Fa0/24 en modo acceso en vez de trunk | `setPortMode` |
| 113 | Subinterfaz del router desactivada | G0/0.20 en `adminUp: false` | `setAdmin` |
| 114 | DNS que no conoce el nombre | El cliente pregunta a un DNS activo sin el registro | `setDns` |
| 115 | IP de otra subred | IP 192.168.20.10/24 en la LAN 192.168.10.0/24 | `setIp` |
| 116 | OSPF desactivado en un router | R-DATACENTER sin OSPF: no forma vecindad | `setOspf` |
| 117 | Sin NAT hacia Internet | R-EDGE sin NAT/PAT: la respuesta privada no vuelve | `setNat` |
| 118 | ACL bloquea a invitados | ACL entrante en G0/0 deniega VLAN 30 al servidor | `setAcl` |
| 119 | HSRP con IP virtual equivocada | R-RESPALDO con IP virtual .254 en vez de .1 | `setHsrp` |
| 120 | Cable de red desconectado | Enlace PC-Contabilidad ↔ switch con `down: true` | `setLink` |
| 121 | Wi-Fi conectado a la red equivocada | PC-Móvil con SSID «Invitados» en vez de «Oficina-WiFi» | `setWifi` |
| 122 | Puerto bloqueado por STP | Fa0/24 de SW-Planta en `stpBlocked: true` | `setStp` |
| 123 | El PC no recibe dirección DHCP | Servicio DHCP de SRV-Intranet detenido (`services.dhcp.enabled: false`) | `setService` |
| 124 | Reloj sin sincronizar por NTP | PC-Recepción apunta al servidor NTP 192.168.10.99, que no existe | `setNtp` |
| 125 | EtherChannel con extremos incompatibles | Fa0/24 de SW-Core en grupo 2 en vez de 1: Po1 suspendido | `setEtherChannel` |
| 126 | Switch de planta fuera de la pila (stacking) | SW-Planta con `stack.enabled: false`: enlace de stack inactivo | `setStack` |
| 127 | Wi-Fi con seguridad incompatible (WPA3) | PC-Móvil con WPA2 en una red WPA3 | `setWifiSecurity` |
| 128 | Wi-Fi en el canal equivocado | PC-Móvil fijado al canal 11 y el AP emite en el canal 6 | `setWifiChannel` |
| 129 | Wi-Fi sin cobertura por potencia baja | PC-Móvil con potencia baja (15 m) a 38 m del AP | `setWifiPower` |
| 130 | Wi-Fi con interferencia del vecino | AP en canal 6 con red vecina en canal 6 | `setApChannel` |
| 201 | EtherChannel con un miembro sin grupo | Fa0/23 de SW-Acceso sin `channelGroup` | `setEtherChannel` |
| 202 | Trunk sin la VLAN de Ventas | Trunk Fa0/24 de SW-Acceso solo permite VLAN 10 | `setTrunkAllowed` |
| 203 | VLAN nativa incoherente en el trunk | Trunk con VLAN nativa 99 en un extremo y 1 en el otro | `setNativeVlan` |
| 301 | Falta la ruta de retorno | R-DATACENTER sin ruta hacia 10.10.1.0/24 | `addStaticRoute` |
| 302 | Siguiente salto inalcanzable | Ruta de R-SEDE apunta a 10.20.1.99 | `removeStaticRoute` + `addStaticRoute` |
| 303 | Vecinos OSPF en áreas distintas | R-SEDE área 0 y R-DATACENTER área 1 | `setOspf` |
| 401 | Servicio web detenido | `services.web.enabled: false` en SRV-Web | `setService` (web) |
| 402 | Interfaz del servidor web desactivada | eth0 de SRV-Web en `adminUp: false` | `setAdmin` |
| 501 | DHCP detenido y DNS incorrecto | DHCP detenido + DNS 192.168.10.11 en PC-Contabilidad | `setService` + `setDns` |
| 502 | NTP incorrecto y web detenida | NTP 192.168.10.50 en el PC + web detenida | `setNtp` + `setService` |
| 601 | VLAN equivocada y web detenida | Fa0/2 en VLAN 10 + web detenida | `setAccessVlan` + `setService` |
| 602 | Sin ruta y DNS incorrecto | R-SEDE sin ruta + DNS 10.30.1.99 en el PC | `addStaticRoute` + `setDns` |
| 603 | Wi-Fi con seguridad distinta y DNS incorrecto | WPA2 en red WPA3 + DNS 192.168.10.11 | `setWifiSecurity` + `setDns` |

Cada una tiene 3 pistas, debrief, solución de referencia, pings iniciales y reparaciones incorrectas
probadas en `tests/missions/missions.test.ts`.

### Interfaz (`src/views`, `src/components`)

- Rediseño visual «sala de operaciones»: tema tinta azul, acento teal, tipografía display
  (Bahnschrift/DIN/Roboto Condensed), rejilla de plano en la topología, LEDs de estado por
  dispositivo, animación de paquetes, toasts y hojas táctiles.
- Mobile-first (~360×800): objetivos táctiles ≥ 44 px, sin teclado obligatorio, sin desbordamiento.
- **Inicio**: rango, estrellas, XP, racha, progreso, botones Continuar / Elegir misión / Guía rápida /
  Ajustes / cambio rápido de tema (claro u oscuro) / Logros / Práctica infinita / Modo docente, tarjeta
  de instalación discreta y rejilla
  «Elige misión» con los 44 tickets para entrar en un toque (estrellas, «Siguiente» o «Abrir»).
  En el pie de Inicio, «ApuntesRedes» enlaza a https://sergarb1.github.io/ApuntesRedes/.
- **Temas y estética**: oscuro (por defecto) y luminoso, con paleta y gradientes tomados de
  SQLab (`github.com/sergarb1/sqlab`): tinta `#070b14`, acento `#3ee9c4`, violeta `#8b9dff`, claro
  `#f2f5fb`. El tema se guarda en `settings.theme`, se aplica antes de pintar con un script en
  `index.html` y con `applyTheme` (`src/services/theme/theme.ts`). Los tokens viven en
  `src/assets/styles/main.css` (`@theme` + `:root[data-theme="light"]`); los SVG usan variables
  `--topo-*`.
- **Instalación PWA (opcional)**: tarjeta «Instalar aplicación» en Inicio que abre un diálogo con
  «Instalar ahora» si el navegador lanza `beforeinstallprompt` (`src/composables/useInstall.ts`) o
  instrucciones para iPhone/iPad y Android/ordenador; siempre indica que se puede jugar sin instalar.
  La tarjeta se oculta si la app ya está instalada. Iconos 180 (apple-touch), 192, 512 y maskable
  512; manifest con `id`, `display_override` y `orientation: any`.
- **Aprendizaje durante el juego**: cada reparación aplicada muestra una **Lección** corta
  (`lessonForRepair` en `src/utils/lessons.ts`); el modal de ayuda tiene pestaña **Teoría** con
  tarjetas por tema y una **Pista exprés** sin penalización; el ticket incluye «Teoría rápida».
- **Usabilidad móvil**: áreas táctiles ≥ 44 px en todos los controles (incluidos Repetir, velocidad,
  cerrar aviso, Ver guía, puertos y hojas de reparación), pestañas con icono sobre texto a 360 px,
  selector de ping y botón a ancho completo, `select` a 16 px, y acción principal «Verificar y cerrar
  ticket» fija en la parte inferior tras la primera intervención (zona del pulgar).
- **Selector de misiones**: filtros Todas / Pendientes / Completadas / Básicas, progreso de campaña,
  tarjetas con estrellas, dificultad, duración y chip «Siguiente». Todas las misiones están abiertas.
- **Juego**: topología interactiva, inspector tipo terminal, pestañas Ticket (por defecto) / Diagnóstico / Reparar,
  banner de feedback, **truco contextual** tras un ping fallido (derivado del `reasonCode` real),
  modal **Ayuda** con pestañas Pistas (3 niveles) y Trucos (método en 5 pasos + habilidades).
- **Resultados**: estrellas, estadísticas, debrief, intervenciones, objetivos comprobados, enlace a apuntes.
- **Guía rápida** accesible también desde Inicio (`TricksPanel.vue`).
- Skills de diseño instaladas con `npx skills add` para el rediseño y la revisión de usabilidad:
  `frontend-design` (anthropics/skills), `ui-craft` (educlopez/ui-craft, de la lista de Kimi) y
  `uxuiprinciples/agent-skills` (`interface-auditor`, `uxui-evaluator`, `vibe-coding-advisor`,
  `ai-interface-reviewer`; también de la lista de Kimi). Están ignoradas en git (`.agents/`, `.claude/`,
  `skills-lock.json`) y no son dependencia del proyecto.

### Rendimiento y carga

- `App.vue` carga Inicio de forma síncrona y Campaña, Juego, Resultados y Modo docente con
  `defineAsyncComponent` (chunks separados).
- Zod no está en el bundle inicial: sus esquemas solo los usan `validateMission` (importado
  dinámicamente en Modo docente), `scripts/` y los tests. El código de la app importa tipos y guardas desde
  `src/schemas/mission-types.ts` (sin dependencias) y el guardado se valida a mano en
  `src/services/persistence/storage.ts` (`parseSaveData`).
- Las misiones se validan en tiempo de desarrollo con `npm run validate:missions` y se importan
  como JSON ya validado (`src/data/missions/index.ts`).
- Bundle aproximado (v0.4.0, con 44 misiones y lecciones): JS inicial 438.6 KB (107.2 KB gzip),
  GameView 63.6 KB (17.9 KB gzip), CSS 40.4 KB; precache PWA de 20 entradas (698.3 KiB).

### Desbloqueo de misiones

`isUnlocked(id)`: devuelve `true` para cualquier misión registrada. Todas las misiones están
abiertas desde el inicio; el alumno elige el ticket que quiera practicar. El chip «Siguiente»
señala la primera misión pendiente sin bloquear el resto.

## Comandos

```bash
npm install
npm run dev            # desarrollo
npm run build          # typecheck + build (dist/)
npm run preview        # sirve dist/ en http://localhost:4173/packetrescue/
npm run test           # Vitest (unit + integration + missions)
npm run test:e2e       # Playwright con Chrome del sistema (requiere build previo)
npm run lint
npm run typecheck
npm run validate:missions
npm run check:missions-solutions
npm run generate:icons
```

Antes de cerrar cualquier cambio, ejecutar: `typecheck`, `lint`, `test`, `validate:missions`,
`check:missions-solutions`, `build` (y `test:e2e` si toca interfaz o misiones).

## Verificación recomendada tras cambios de interfaz

```bash
npm run build
npm run test:e2e
```

Las capturas quedan en `test-results/` (ignorado por git): `verificacion-inicio.png`,
`verificacion-instalar.png`,
`verificacion-misiones.png`, `verificacion-juego-100.png`, `verificacion-pistas.png`,
`verificacion-trucos.png`, `verificacion-teoria.png`, `verificacion-103-juego.png`,
`verificacion-103-resultados.png`, `verificacion-inicio-claro.png`,
`verificacion-juego-100-claro.png`, `verificacion-116-resultados.png`,
`verificacion-129-juego.png` y `verificacion-130-juego.png`.

## Tema claro: qué revisar

Si añades un componente, comprueba que se lee en ambos temas: usa tokens (`bg-panel`, `text-slate-*`,
`text-accent`, `surface`, `overlay`, `console-bg`) y variables CSS para SVG (`var(--topo-*)`,
`var(--color-*)`). Evita hex fijos en componentes y clases de color que no tengan equivalente en
`:root[data-theme="light"]`.

## Fases 4–9 (implementadas en esta iteración)

- **Fase 4**: campañas 2 (201–203, switching avanzado) y 3 (301–303, routing avanzado); nueva reparación
  `setNativeVlan` y opción «Cambiar área OSPF».
- **Fase 5**: servicio web (`fetchWeb`, `webReachable`, `setService` web, diagnóstico `curl`), campañas
  4 (401–402) y 5 (501–502).
- **Fase 6**: campaña 6 de incidencias integradas (601–603).
- **Fase 7**: generador procedural en `src/engine/generator/variants.ts` con 9 plantillas (gateway,
  máscara, DNS, IP duplicada, VLAN, trunk, ruta ausente, DHCP y máscara del servidor) y 4 semillas
  probadas en `tests/unit/variants.test.ts`; «Práctica infinita» en Inicio (sin guardar progreso).
- **Fase 8**: «Modo docente» (`src/views/TeacherView.vue`): importar/exportar misiones, examen
  determinista sin pistas, informe JSON/CSV. Misiones propias en `localStorage`.
- **Fase 9**: logros y estadísticas por campaña y tema en Inicio (`src/utils/progress.ts`), con
  contadores de actividad (reparaciones, diagnósticos y pistas) en `save.stats`; pistas
  desactivadas en examen; E2E nuevos en `tests/e2e/phases.spec.ts`.

## Pendiente / próximos pasos

1. Editor visual de misiones (hoy se importa JSON validado).
2. Ampliar `docs/CURRICULUM.md` con RA y criterios reales (no inventar).
3. Indicadores por resultado de aprendizaje y evolución a partir del historial de acciones
   (hoy hay contadores de reparaciones, diagnósticos y pistas en `save.stats`).
4. Más plantillas procedurales (ruta de retorno, pool DHCP agotado, VLSM entre subredes).
5. Soporte IPv6 (fuera del alcance actual).

## Riesgos y notas

- No usar `structuredClone` sobre estado reactivo de Pinia: usar `cloneData` (`src/engine/core/state.ts`).
- Las cachés ARP/MAC se vacían tras cada reparación (determinismo).
- Los textos de los tests E2E dependen de etiquetas visibles concretas («Ticket #100», «Aplicar cambio»,
  «Verificar y cerrar ticket», etc.). Si se renombran, actualizar `tests/e2e`.
- `save.stats` es opcional al leer guardados antiguos: `parseSaveData` lo normaliza a ceros si falta.
- La animación de paquetes admite ×1/×2, repetición y `prefers-reduced-motion`; no hay pausa/paso a paso.
- En GitHub Actions aparece un aviso de deprecación de Node 20 en algunas actions; no rompe el
  despliegue, pero conviene actualizar versiones de actions en `deploy.yml` cuando se pueda.
