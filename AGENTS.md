# AGENTS.md — Reglas para agentes de programación

Este archivo resume las reglas que debe respetar cualquier agente que trabaje en Packet Rescue.
Antes de tocar código, lee este archivo, `README.md`, `docs/HANDOFF.md` y los documentos de `docs/`.

## 1. Arquitectura

- **El motor (`src/engine`) no puede depender de Vue, Pinia ni del DOM.** Debe poder ejecutarse
  desde la interfaz, desde Vitest, desde Node (`tsx`) y en el futuro desde un editor o generador.
- La interfaz representa el estado del motor; **nunca** decide si una operación de red funciona.
- Las misiones son datos JSON validados con Zod. No se implementan condiciones del tipo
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
- Si usas skills de diseño o agentes (por ejemplo `frontend-design`), instálalas aparte y no las
  conviertas en dependencia del proyecto: `.agents/`, `.claude/` y `skills-lock.json` están en `.gitignore`.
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
  **105** IP duplicada, **106** puerto del switch desactivado.
- Desbloqueo (`store.isUnlocked`): la primera misión siempre está disponible; las completadas se
  pueden repetir; las demás se desbloquean al completar la anterior. No rompas partidas guardadas.
- Los candidatos táctiles de reparación se generan en `src/engine/diagnostics/candidates.ts`; si
  una misión necesita opciones plausibles nuevas, amplía el generador de forma genérica.

## 4. Interfaz

- Mobile-first (≈ 360 × 800 CSS), interacción táctil sin teclado obligatorio, áreas táctiles ≥ 44 px.
- Tema visual en `src/assets/styles/main.css` (`@theme`): colores `bg`, `bg2`, `panel`, `panel2`,
  `line`, `line2`, `accent`, `accent2`, `ok`, `err`, `warn`, `srv`; fuentes `font-sans`,
  `font-display` y `font-mono`; clases `.surface`, `.surface-2`, `.btn`, `.btn-primary`,
  `.btn-ghost`, `.btn-quiet`, `.btn-danger`, `.chip`, `.stub`, `.app-bg`, `.grid-paper`.
  Usa estas clases y tokens antes de inventar estilos nuevos.
- Vistas: `HomeView` (inicio y guía rápida), `CampaignView` (selector de misiones con filtros),
  `GameView` (topología, inspector, acciones, modal de pistas/trucos) y `ResultsView`.
- Componentes compartidos: `TricksPanel.vue` (método en 5 pasos y habilidades) se usa en Inicio y
  en el modal de ayuda del juego; `tipForFailure` (`src/utils/tips.ts`) alimenta la tarjeta «Truco».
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

## 7. Fases pendientes (4–9)

Fase 4: conmutación y routing avanzado (campañas 2 y 3). Fase 5: servicios (DHCP, web; campañas 4 y 5).
Fase 6: incidencias integradas (campaña 6). Fase 7: generador procedural de variantes.
Fase 8: herramientas docentes (editor, examen, evaluación, informes). Fase 9: pulido, accesibilidad,
estadísticas por RA, PWA y despliegue. Los diseños previstos y el estado detallado están en `docs/`
y en `docs/HANDOFF.md`.
