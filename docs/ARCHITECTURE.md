# Arquitectura

## Capas

1. **Motor (`src/engine`)**: TypeScript puro, sin Vue ni DOM. Contiene el modelo de red, la
   simulación, los diagnósticos, las reparaciones, las condiciones de victoria y la puntuación.
2. **Esquemas (`src/schemas`)**: Zod. Define misión, nodos, enlaces, reparaciones y condiciones
   de victoria. El tipo `Mission` se deduce del esquema.
3. **Datos (`src/data`)**: misiones JSON independientes, campañas (orden y metadatos), catálogo
   curricular con URLs reales de ApuntesRedes.
4. **Estado (`src/stores/game.ts`)**: Pinia. Guarda el guardado persistente (progreso y ajustes),
   la sesión de juego (estado de red, selección, movimientos, historial, pistas) y la vista activa.
5. **Servicios (`src/services`)**: persistencia en `localStorage` validada con Zod, audio
   sintetizado con Web Audio API, háptica con `navigator.vibrate`.
6. **Interfaz (`src/components`, `src/views`)**: Vue 3 con Composition API y Tailwind CSS 4.

## Flujo de una sesión

```plaintext
Home/Campaign ──▶ startMission(id)
                    │  crea NetworkState (clon JSON de nodos y enlaces, cachés vacías)
                    ▼
               GameView
                 ├─ TopologyView (SVG): selecciona nodo; anima los hops del último ping
                 ├─ InspectorPanel: salida de consola del nodo seleccionado (solo lectura)
                 └─ DecisionPanel
                       ├─ Diagnóstico: runDiagnostic() o ping() del motor → entrada de consola
                       ├─ Reparar: RepairSheet (selector táctil) → applyRepair() → estado + historial
                       └─ Ticket: objetivos, historial, verifyAndClose()
                                         │
                       evaluateWinConditions(estado fresco) ──▶ ¿cumple?
                              no → feedback con objetivos pendientes
                              sí → estrellas, XP, guardado, ResultsView
```

## Decisiones técnicas

- **Sin vue-router**: solo hay cuatro vistas y no hay URLs que compartir; una vista activa en
  Pinia evita problemas de recarga en GitHub Pages y reduce dependencias. Si en el futuro se
  necesitan enlaces profundos, se añadirá el router.
- **Clonado JSON en el motor (`cloneData`)**: los estados pueden llegar envueltos en proxies
  reactivos de Pinia/Vue, que `structuredClone` no acepta. Los datos de misión son JSON puros,
  así que el clon por JSON es seguro y determinista.
- **Cachés de simulación** (`runtime.arp`, `runtime.macTables`) viven en el estado de red y se
  vacían tras cada reparación. Así cada prueba es reproducible y el diagnóstico refleja el estado
  actual sin arrastrar entradas obsoletas.
- **Determinismo**: los eventos usan un contador lógico (no `Date.now()`), las MAC se derivan de
  la posición de nodo e interfaz, y el PRNG de semilla está en `src/engine/core/prng.ts`.
- **Tailwind 4** con el plugin de Vite y variables `@theme` para la paleta del juego.
- **PWA**: `vite-plugin-pwa` en modo `generateSW` con `registerType: 'autoUpdate'`, registro
  manual en `src/main.ts` y `injectRegister: null` para evitar doble registro.
- **Base `/packetrescue/`**: rutas relativas en el manifest (`start_url: './'`, `scope: './'`),
  assets con `./` en `index.html`. Vite reescribe las rutas de los módulos.
- **Ayuda al jugador**: `src/utils/tips.ts` traduce el `reasonCode` real de un ping fallido a un
  truco genérico de diagnóstico; `src/components/guides/TricksPanel.vue` muestra el método en 5
  pasos y las habilidades del técnico (se reutiliza en Inicio y en el modal de ayuda del juego).

## Persistencia

Clave `packet-rescue:save`, validada con Zod. Contiene versión, progreso (misiones completadas
con estrellas, mejores movimientos, mejor XP, intentos y fecha; XP total; racha; última misión) y
ajustes (sonido, vibración, animaciones). Si el dato es inválido o no existe, se vuelve al estado
inicial. El home permite exportar e importar el progreso como JSON y restablecerlo con confirmación.

## Despliegue

Workflow `.github/workflows/deploy.yml`: `npm ci`, `typecheck`, `lint`, `test`,
`validate:missions`, `check:missions-solutions`, `build` y publicación con `actions/deploy-pages`.
El despliegue solo ocurre si todo lo anterior pasa.
