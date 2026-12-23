# AGENTS.md — Reglas para agentes de programación

Este archivo resume las reglas que debe respetar cualquier agente que trabaje en Packet Rescue.
Antes de tocar código, lee este archivo, `README.md` y los documentos de `docs/`.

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

- Actualiza la documentación cuando cambies arquitectura, esquema de misión o comportamiento del motor.
- Informa de lo que se ha comprobado y de lo que no se ha podido comprobar. No afirmes que algo
  funciona si no se ha ejecutado.

## 3. Misiones

- Una misión = un archivo JSON en `src/data/missions/<campaña>/`. Regístrala en
  `src/data/missions/index.ts`.
- Toda misión debe: fallar en el estado inicial, tener 3 pistas, solución de referencia que
  resuelva de verdad, `debrief` completo, URL real de ApuntesRedes (o cadena vacía) y pruebas
  automáticas en `tests/missions`.
- Añade en `tests/missions/missions.test.ts` los pings iniciales esperados y al menos una
  reparación incorrecta que no debe resolver la misión.
- No inventes URLs de ApuntesRedes ni resultados de aprendizaje oficiales. Si no hay URL
  verificada, deja `resources.apuntesUrl` vacío y anótalo.

## 4. Interfaz

- Mobile-first (≈ 360 × 800 CSS), interacción táctil sin teclado obligatorio, áreas táctiles ≥ 44 px.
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

## 6. Fases pendientes (4–9)

Fase 4: conmutación y routing avanzado (campañas 2 y 3). Fase 5: servicios (DHCP, web; campañas 4 y 5).
Fase 6: incidencias integradas (campaña 6). Fase 7: generador procedural de variantes.
Fase 8: herramientas docentes (editor, examen, evaluación, informes). Fase 9: pulido, accesibilidad,
estadísticas por RA, PWA y despliegue. Los diseños previstos están en `docs/`.
