# AGENTS.md — Reglas para agentes de programación

Este archivo resume las reglas que debe respetar cualquier agente que trabaje en Packet Rescue.
Antes de tocar código, lee este archivo, `README.md`, `docs/HANDOFF.md` y los documentos de `docs/`.

## 1. Arquitectura

- **El motor (`src/engine`) no puede depender de Vue, Pinia ni del DOM.** Debe poder ejecutarse
  desde la interfaz, desde Vitest, desde Node (`tsx`) y en el futuro desde un editor o generador.
- La interfaz representa el estado del motor; **nunca** decide si una operación de red funciona.
- Las misiones son datos JSON validados con Zod en desarrollo (`validateMission`); el runtime del
  navegador usa tipos y guardas sin Zod de `src/schemas/mission-types.ts` para no cargar Zod en el bundle. No se implementan condiciones del tipo
  `if (missionId === "101")` ni respuestas correctas asociadas a botones.
- Las condiciones de victoria son predicados declarativos (`icmpReachable`, `dnsResolves`,
  `interfaceUp`, `addressWithinSubnet`, `noDuplicateAddresses`, `all`, `any`, `not`) que evalúa el motor.
- No se ejecuta código procedente de JSON. No se usa `eval` ni `new Function`.
- Nada de `any` para sortear tipos. TypeScript está en modo `strict` con `noUnusedLocals`.
- Los «trucos» contextuales (`src/utils/tips.ts`) se derivan del `reasonCode` real del motor y son
  genéricos: nunca contienen la solución concreta de una misión.

## 2. Reglas de trabajo

- Inspecciona el repositorio antes de programar. No sobrescribas código funcional sin justificación.
- No añadas dependencias sin necesidad justificada. Stack permitido: Vue 3, Vite, Pinia,
  Tailwind, Zod, vite-plugin-pwa, Vitest, Playwright, ESLint.
- No dupliques lógica de red en componentes Vue. Si falta una capacidad del motor, se añade al
  motor con pruebas; el autor de misiones no modifica el motor para que una misión concreta funcione.
- No desactives ni debilites pruebas para que pasen. No ocultes errores de compilación.
- No uses `Math.random()` para nada que deba ser reproducible: usa `src/engine/core/prng.ts`.
- Mantén el proyecto ejecutable tras cada cambio. Tras cada fase ejecuta:

```bash
npm run typecheck
npm run lint
npm run test
npm run validate:missions
npm run check:missions-solutions
npm run build
```

- Si el cambio toca interfaz o misiones, ejecuta también `npm run test:e2e` (necesita `build` previo)
  y revisa las capturas de `test-results/`.
- Skills de diseño instaladas con `npx skills add` (fuera de git y fuera de las dependencias):
  `frontend-design` (anthropics/skills), `ui-craft` (educlopez/ui-craft) y `uxuiprinciples/agent-skills`
  (`interface-auditor`, `uxui-evaluator`, `vibe-coding-advisor`, `ai-interface-reviewer`).
  Úsalas como guía de revisión (táctil ≥ 44 px, contraste, jerarquía, sin desbordamiento horizontal);
  `.agents/`, `.claude/` y `skills-lock.json` están en `.gitignore` y no se commitean.
- Actualiza la documentación cuando cambies arquitectura, interfaz, esquema de misión o estado del
  proyecto (`docs/HANDOFF.md` al cerrar una tanda de trabajo).
- Informa de lo que se ha comprobado y de lo que no se ha podido comprobar. No afirmes que algo
  funciona si no se ha ejecutado.

## 3. Misiones

- Una misión = un archivo JSON en `src/data/missions/<campaña>/`. Regístrala en
  `src/data/missions/index.ts` y en `src/data/campaigns/campaigns.ts`.
- Toda misión debe: fallar en el estado inicial, tener 3 pistas, solución de referencia que
  resuelva de verdad, `debrief` completo, URL real de ApuntesRedes (o cadena vacía) y pruebas
  automáticas en `tests/missions`.
- Añade en `tests/missions/missions.test.ts` los pings iniciales esperados y al menos una
  reparación incorrecta que no debe resolver la misión.
- No inventes URLs de ApuntesRedes ni resultados de aprendizaje oficiales. Si no hay URL
  verificada, deja `resources.apuntesUrl` vacío y anótalo.
- Misiones actuales (campaña 1, orden de juego): **100** interfaz desactivada, **101** gateway
  incorrecto, **102** máscara incorrecta, **103** VLAN equivocada, **104** servidor DNS incorrecto,
  **105** IP duplicada, **106** puerto del switch desactivado, **107** dirección de red en el PC,
  **108** el servidor no responde, **109** ruta estática ausente, **110** trunk sin VLAN permitida,
  **111** ruta por defecto ausente, **112** enlace al router en modo acceso, **113** subinterfaz del
  router desactivada, **114** DNS que no conoce el nombre, **115** IP de otra subred,
  **116** OSPF desactivado, **117** sin NAT hacia Internet, **118** ACL bloquea a invitados,
  **119** HSRP con IP virtual equivocada, **120** cable de red desconectado, **121** Wi-Fi conectado
  a la red equivocada, **122** puerto bloqueado por STP, **123** el PC no recibe dirección DHCP,
  **124** reloj sin sincronizar por NTP, **125** EtherChannel con extremos incompatibles,
  **126** switch de planta fuera de la pila (stacking), **127** Wi-Fi con seguridad incompatible,
  **128** Wi-Fi en el canal equivocado, **129** Wi-Fi sin cobertura por potencia baja y
  **130** Wi-Fi con interferencia del vecino.
- Desbloqueo (`store.isUnlocked`): todas las misiones están disponibles desde el inicio. El chip
  «Siguiente» sigue marcando la primera pendiente, pero no bloquea ninguna. No rompas partidas guardadas.
- Los candidatos táctiles de reparación se generan en `src/engine/diagnostics/candidates.ts`; si
  una misión necesita opciones plausibles nuevas, amplía el generador de forma genérica.

## 4. Interfaz

- Mobile-first (≈ 360 × 800 CSS), interacción táctil sin teclado obligatorio, áreas táctiles ≥ 44 px
  (`min-h-11`/`min-h-12`/`min-h-14`), `select` a 16 px para evitar el zoom de iOS y acciones
  principales en la zona del pulgar (botón fijo «Verificar y cerrar ticket» abajo en el juego).
- Dos temas: **oscuro** (por defecto) y **luminoso**. Se elige en Ajustes y se guarda en
  `save.settings.theme`; `applyTheme` (`src/services/theme/theme.ts`) pone `data-theme="dark|light"`
  en `<html>` y actualiza `theme-color`. La paleta vive en `src/assets/styles/main.css`: `@theme`
  (oscuro) y `:root[data-theme="light"]` (claro, incluida la rampa `slate` invertida para texto y
  bordes). Los SVG y fondos usan variables (`--topo-*`, `--surface-*`, `--overlay`) con `style`,
  nunca colores hex fijos en componentes. Clases: `.surface`, `.surface-2`, `.console-bg`, `.overlay`,
  `.btn`, `.btn-primary`, `.btn-ghost`, `.btn-quiet`, `.btn-danger`, `.chip`, `.stub`, `.app-bg`,
  `.grid-paper`, `.lesson`. La paleta y los gradientes siguen la estética de SQLab
  (`github.com/sergarb1/sqlab`). Usa estas clases y tokens antes de inventar estilos nuevos y comprueba ambos temas.
- Tokens de color: `bg`, `bg2`, `panel`, `panel2`, `line`, `line2`, `accent`, `accent2`, `ok`, `err`,
  `warn`, `srv`, `console`; fuentes `font-sans`, `font-display` y `font-mono`.
- Las pestañas del juego van en este orden: Ticket (por defecto), Diagnóstico y Reparar. En móvil
  apilan icono sobre texto (fila en `sm:`), el
  selector de ping y su botón se apilan a ancho completo, y la cabecera del juego cabe a 360 px.
  No añadas botones decorativos ni áreas táctiles menores de 44 px.
- Vistas: `HomeView` (inicio, guía rápida, ajustes y cambio rápido de tema), `CampaignView`
  (selector de misiones con filtros), `GameView` (topología, inspector, acciones, modal de
  pistas/trucos y botón fijo de cierre) y `ResultsView`.
- Componentes compartidos: `TricksPanel.vue` (método en 5 pasos y habilidades) se usa en Inicio y
  en el modal de ayuda del juego; `tipForFailure` (`src/utils/tips.ts`) alimenta la tarjeta «Truco»;
  `src/utils/lessons.ts` aporta la lección tras cada reparación (`lessonForRepair`), las tarjetas de
  teoría (`theoryCards`), la «Pista exprés» (`starterTip`) y la pestaña Teoría del modal de ayuda.
- Instalación PWA: `src/composables/useInstall.ts` captura `beforeinstallprompt` y expone el botón
  «Instalar aplicación» de Inicio. El tema guardado se aplica antes de pintar con un script en
  `index.html` (misma idea que SQLab). Iconos: 180, 192, 512 y maskable 512 (`npm run generate:icons`).
- Iconos disponibles en `UiIcon.vue` (`IconName`): añade el icono ahí antes de usarlo.
- Accesibilidad: `aria-label`, foco visible, texto alternativo de la topología, estados con icono
  y texto (no solo color), respeto a `prefers-reduced-motion` y escalado de texto.
- Textos en español de España, centralizados en los componentes/JSON para facilitar traducciones.
- No debe haber botones decorativos sin acción ni pantallas vacías.
- No leas archivos fuera del proyecto.

## 5. Pruebas

- Cambios en el motor → añade o amplía pruebas unitarias/de integración en `tests/`.
- Cambios en una misión → pasa `validate:missions`, `check:missions-solutions` y `npm run test`.
- Cambios de interfaz → comprueba al menos el flujo con `npm run test:e2e` (usa Chrome instalado)
  o indica claramente que no se ha podido comprobar visualmente.
- Los tests E2E dependen de textos visibles concretos. Si cambias etiquetas, actualiza
  `tests/e2e/smoke.spec.ts` y `tests/e2e/missions.spec.ts`.

## 6. Licencia

- El proyecto se distribuye bajo **GNU Affero General Public License v3.0** (`AGPL-3.0-only`), ver
  `LICENSE`. Mantén el texto de la licencia y el aviso en README/package.json.
- Si se publica una versión modificada como servicio en red, debe ofrecerse el código fuente bajo AGPL v3.

## 7. Fases 4–9 (implementadas)

Fases 4–6: campañas 2–6 (switching y routing avanzado, servicio web, servicios combinados e
incidencias integradas). Fase 7: generador procedural en `src/engine/generator/variants.ts`
(práctica infinita). Fase 8: modo docente con importar/exportar misiones, examen determinista e
informes. Fase 9: logros y estadísticas por campaña y tema. El estado detallado y los siguientes
pasos están en `docs/HANDOFF.md` y `docs/TEACHER_MODE.md`.
