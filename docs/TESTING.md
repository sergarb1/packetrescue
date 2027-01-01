# Pruebas

## Comandos

```bash
npm run test                       # Vitest: unitarias + integración + misiones
npm run test:watch                 # modo observación
npm run test:e2e                   # Playwright con el Chrome del sistema (requiere npm run build)
npm run typecheck                  # vue-tsc --noEmit (TS strict)
npm run lint                       # ESLint (TS + Vue)
npm run validate:missions          # esquema + referencias + estado inicial + solución de referencia
npm run check:missions-solutions   # detalle del fallo inicial y de la solución de cada misión
```

## Pruebas unitarias (`tests/unit`)

- `ipv4.test.ts`: conversiones IPv4/entero sin signo, máscara/CIDR, red/difusión/hosts, `/31` y
  `/32`, subredes, solapamientos, validación de gateway, VLSM.
- `scoring.test.ts`: estrellas, XP, rangos, reglas de feedback, PRNG con semilla.
- `variants.test.ts`: las nueve plantillas procedurales generan misiones válidas para varias
  semillas, la misma semilla produce la misma misión y las semillas distintas cambian el
  direccionamiento.

## Pruebas de integración (`tests/integration`)

Construyen topologías con los constructores de `fixtures.ts` y usan el motor real:

- Ping en la misma subred y entre subredes; cachés ARP/MAC; determinismo.
- Gateway incorrecto (`arpNoReply`), máscara incorrecta (`gatewayOutsideSubnet`), sin gateway,
  interfaz desactivada (host y router), IP duplicada.
- VLAN incorrecta, trunk sin una VLAN, trunk configurado como acceso, router-on-a-stick.
- Ruta ausente, falta de ruta de retorno (`replyPathFailed` con `cause: noRoute`), siguiente salto
  incorrecto, prefijo más largo frente a ruta por defecto, bucle de encaminamiento con TTL.
- DNS: resolución correcta, DNS incorrecto (IP funciona, nombre no), servicio detenido, NXDOMAIN.
- Evaluación de condiciones de victoria con objetivos cumplidos y pendientes.

## Pruebas de misiones (`tests/missions`)

Para cada JSON de `src/data/missions`:

1. Validación completa con `validateMission`.
2. Tres pistas y debrief completo; URL de apuntes coherente con ApuntesRedes.
3. No resuelta inicialmente y el ping inicial falla con el código esperado.
4. La solución de referencia resuelve todas las condiciones.
5. Reparaciones incorrectas conocidas no producen victorias falsas.
6. Reiniciar devuelve la misión al estado inicial.
7. Todos los nodos están enlazados.

Además se prueba que el validador detecta nodos inexistentes, interfaces inexistentes, misiones ya
resueltas inicialmente, soluciones de referencia rotas e IPs mal formadas.

## Pruebas E2E (`tests/e2e`)

Playwright usa `channel: 'chrome'` (Chrome instalado en el sistema; no descarga navegadores) y
arranca `vite preview` en `http://localhost:4173/packetrescue/` con viewport Pixel 5.

- `smoke.spec.ts`: resolver el ticket 100 (ping fallido con interfaz desactivada → activar interfaz →
  ping correcto → cerrar → estrellas y recarga con progreso), tarjeta de truco tras el fallo,
  reparación incorrecta que no cierra el ticket y carga offline con Service Worker activo.
- `missions.spec.ts`: resolver desde la interfaz los tickets 102, 103, 107, 116, 120, 123, 125,
  127, 129 y 130; selector de misiones con filtros, instalación opcional, modal de pistas, trucos y
  teoría, cambio y persistencia del tema claro/oscuro, sin desbordamiento horizontal.
- `phases.spec.ts`: tickets 401 (servicio web) y 203 (VLAN nativa), logros, práctica infinita y
  modo docente con examen determinista sin pistas. Guarda
  capturas de verificación en `test-results/` (inicio, misiones, juego 100, pistas, trucos, teoría,
  instalación, tickets 103, 116, 129 y 130 y tema claro).

Las capturas y resultados de Playwright no se versionan (`test-results/`, `playwright-report/`).

## Cómo ampliar

- Nueva capacidad del motor → prueba en `tests/integration/engine.test.ts` (o archivo nuevo).
- Nueva misión → entrada en `initialFailingPings` (o `initialNtpFailures`/`initialWebFailures`) y
  `wrongRepairs` de `tests/missions/missions.test.ts`.
- Nuevo flujo de interfaz → prueba en `tests/e2e/` con selectores accesibles (rol + nombre).
