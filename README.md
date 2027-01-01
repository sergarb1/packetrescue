# Packet Rescue: Network Operations

Simulador educativo de resolución de incidencias en redes para Formación Profesional (ASIR).
El alumno recibe un ticket, inspecciona una topología real, ejecuta diagnósticos, modifica la
configuración y cierra el ticket cuando la red funciona de verdad.

**Estado actual: versión 0.4 jugable.** Incluye el motor de simulación de red, la interfaz
mobile-first con tema oscuro y tema luminoso (estética y sistema de temas inspirados en SQLab),
la PWA instalable y offline, **44 tickets** en 6 campañas. La campaña 1 incluye **100 (interfaz desactivada)**,
**101 (gateway incorrecto)**, **102 (máscara incorrecta)**, **103 (VLAN equivocada)**,
**104 (servidor DNS incorrecto)**, **105 (dirección IP duplicada)**, **106 (puerto del switch
desactivado)**, **107 (dirección de red en el PC)**, **108 (el servidor no responde)**,
**109 (ruta estática ausente)**, **110 (trunk sin VLAN permitida)**, **111 (ruta por defecto
ausente)**, **112 (enlace al router en modo acceso)**, **113 (subinterfaz del router
desactivada)**, **114 (DNS que no conoce el nombre)**, **115 (IP de otra subred)**, **116 (OSPF desactivado en
un router)**, **117 (sin NAT hacia Internet)**, **118 (ACL bloquea a invitados)**, **119 (HSRP
con IP virtual equivocada)**, **120 (cable de red desconectado)**, **121 (Wi-Fi conectado a la
red equivocada)**, **122 (puerto bloqueado por STP)**, **123 (el PC no recibe dirección DHCP)**,
**124 (reloj sin sincronizar por NTP)**, **125 (EtherChannel con extremos incompatibles)**,
**126 (switch de planta fuera de la pila)**, **127 (Wi-Fi con seguridad incompatible)**,
**128 (Wi-Fi en el canal equivocado)**, **129 (Wi-Fi sin cobertura por potencia baja)** y
**130 (Wi-Fi con interferencia del vecino)**. Las campañas 2–6 añaden switching avanzado (201–203),
routing avanzado (301–303), servicio web (401–402), servicios combinados (501–502) e incidencias
integradas (601–603). Incluye práctica procedural con semilla, modo docente (importar/exportar
misiones, examen determinista e informes) y logros/estadísticas. Todas las misiones están
disponibles desde el inicio (ver [Limitaciones conocidas](#limitaciones-conocidas)). El estado para retomar el trabajo está en
[docs/HANDOFF.md](docs/HANDOFF.md).

## Qué incluye esta versión

- Motor de simulación determinista, sin Vue ni DOM, ejecutable desde la interfaz, Vitest o Node.
- Direccionamiento IPv4 real (CIDR, red/difusión, `/31`, `/32`, VLSM, solapamientos, gateway).
- Ethernet educativo: puertos, VLAN de acceso, trunks 802.1Q, aprendizaje MAC, inundación,
  caché ARP, router-on-a-stick, rutas estáticas, ruta por defecto, prefijo más largo, TTL y bucles.
- OSPF educativo entre routers vecinos de la misma área, NAT/PAT de salida con traducción de
  vuelta, ACL entrantes (permit/deny) y HSRP con IP virtual y prioridad.
- Enlaces caídos a propósito, asociación Wi-Fi por SSID, seguridad (WPA2/WPA3/abierta), canal,
  cobertura (potencia del cliente frente a la distancia) e interferencia por redes vecinas en canales
  solapados, puertos de switch bloqueados por STP, EtherChannel (port-channel con detección de
  desajuste entre extremos) y stacking de switches.
- ICMP (ping de ida y vuelta), DNS educativo (registros A, servidor detenido, NXDOMAIN),
  DHCP con concesión determinista desde un pool, NTP con servicio de hora y servicio web (HTTP)
  con comprobación `curl` desde el host.
- Diagnósticos de solo lectura con salida tipo CLI (`ip a`, `ip route`, `arp -a`, `show vlan brief`,
  `show interfaces status`, `show mac address-table`, `show etherchannel summary`, `show stack`,
  `show dot11`, `show ip interface brief`, `show ip route`, `show arp`).
- Reparaciones mediante selectores táctiles (sin teclado, sin escribir IPs) y deshacer de un nivel.
- Condiciones de victoria declarativas (JSON) evaluadas contra la red simulada.
- Puntuación por proceso (intervenciones, pistas), XP, rangos y progreso persistente.
- Tres pistas escalonadas por ticket, trucos de diagnóstico según el fallo real del motor, guía
  rápida del técnico y enlace a ApuntesRedes.
- Aprendizaje durante el juego: **pista exprés** sin penalización, pestaña **Teoría** con tarjetas
  de concepto, **Teoría rápida** en el ticket y una **lección** corta tras cada reparación aplicada.
- Selector de misiones con filtros (todas, pendientes, completadas, básicas), progreso por campaña,
  estrellas y misión recomendada.
- Tema oscuro y tema luminoso (se cambia en Ajustes o con el botón de tema de Inicio) pensados para
  usar el móvil con poca luz o al aire libre, con el tema aplicado antes del primer pintado;
  la acción de cerrar ticket queda fija en la zona del pulgar.
- PWA instalable con botón «Instalar aplicación» (cuando el navegador lo permite), iconos 180/192/
  512 y maskable, y funcionamiento offline tras la primera carga; preparada para GitHub Pages en
  subdirectorio.

## Puesta en marcha

Requisitos: Node.js 20 o superior y npm.

```bash
npm install
npm run dev            # desarrollo
npm run build          # typecheck + build de producción (dist/)
npm run preview        # sirve dist/ en http://localhost:4173/packetrescue/
npm run test           # pruebas unitarias, de integración y de misiones (Vitest)
npm run test:watch     # Vitest en modo observación
npm run test:e2e       # Playwright con el Chrome del sistema (requiere build previo)
npm run lint           # ESLint
npm run typecheck      # vue-tsc --noEmit
npm run validate:missions           # valida los JSON de misiones
npm run check:missions-solutions    # comprueba fallo inicial + solución de referencia
npm run generate:icons              # regenera los iconos PNG de la PWA
```

## Despliegue en GitHub Pages

La aplicación se publica en `https://sergarb1.github.io/packetrescue/`. Todo está configurado
para un subdirectorio: `base: '/packetrescue/'` en `vite.config.ts`, iconos y manifest con rutas
relativas (`start_url: './'`, `scope: './'`) y navegación por estado (sin router), por lo que
recargar la página nunca produce un 404.

El workflow `.github/workflows/deploy.yml` instala, ejecuta `typecheck`, `lint`, pruebas,
validación de misiones, build y publica en Pages solo si todo pasa. En el repositorio hay que
activar **Settings → Pages → Source: GitHub Actions**.

## Funcionamiento offline

`vite-plugin-pwa` precachea la aplicación completa (HTML, JS, CSS, iconos y misiones) con Workbox.
Tras la primera carga, la aplicación funciona sin conexión y el progreso se guarda en
`localStorage`. No hay backend, ni registro, ni analítica externa, ni recursos remotos obligatorios.

## Arquitectura

```plaintext
src/
├── engine/        Motor puro (sin Vue): addressing, ethernet, routing, services, simulation,
│                  diagnostics, validation, scoring
├── schemas/       Esquemas Zod de misiones, reparaciones y condiciones de victoria
├── data/          Misiones JSON (una por archivo), campañas y catálogo curricular
├── stores/        Estado global Pinia (progreso, sesión de juego, vista activa)
├── services/      Persistencia, audio sintetizado, háptica
├── components/    Componentes Vue (common, topology, inspector, actions)
├── views/         Home, Campaign, Game, Results
└── utils/         Resaltado de consola y generación de opciones de reparación
tests/             unit/, integration/, missions/, e2e/
scripts/           validate-missions, check-mission-solutions, generate-icons
docs/              ARCHITECTURE, NETWORK_ENGINE, MISSION_AUTHORING, CURRICULUM, TEACHER_MODE, TESTING
```

Regla fundamental: el motor no importa Vue ni toca el DOM. La interfaz solo representa el estado
del motor y nunca decide si una operación de red funciona.

Más detalle en [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) y
[docs/NETWORK_ENGINE.md](docs/NETWORK_ENGINE.md).

## Crear misiones

Cada misión es un JSON independiente en `src/data/missions/<campaña>/`. Se registra en
`src/data/missions/index.ts` y se valida con `npm run validate:missions`. No se escribe lógica
de misión en el código: las condiciones de victoria son predicados declarativos que el motor
evalúa sobre la red simulada.

Guía completa: [docs/MISSION_AUTHORING.md](docs/MISSION_AUTHORING.md).

## Generación de variantes

El proyecto incluye un PRNG determinista con semilla (`src/engine/core/prng.ts`) y plantillas
procedurales en `src/engine/generator/variants.ts` (nueve: gateway, máscara, DNS, IP duplicada,
VLAN, trunk sin VLAN permitida, ruta estática ausente, DHCP y máscara incorrecta en el servidor).
La misma semilla produce siempre la misma variante; se juega desde «Práctica infinita» en Inicio
sin guardar progreso. Detalle en [docs/TEACHER_MODE.md](docs/TEACHER_MODE.md).

## Modo docente, examen y estadísticas

Implementado en «Modo docente» (`src/views/TeacherView.vue`): importar/exportar misiones JSON
validadas con Zod bajo demanda, examen determinista por semilla (sin pistas y sin guardar
progreso), informes de progreso en JSON/CSV, logros/estadísticas por campaña y tema en Inicio y
contadores de actividad (reparaciones, diagnósticos y pistas) guardados con el progreso.
Diseño y alcance en [docs/TEACHER_MODE.md](docs/TEACHER_MODE.md).

## Pruebas

- `tests/unit`: IPv4/CIDR/VLSM, puntuación, feedback, PRNG y validez de las nueve plantillas
  procedurales con varias semillas.
- `tests/integration`: ping en subred y entre subredes, gateway, máscara, VLAN, trunks,
  router-on-a-stick, ruta ausente/retorno/prefijo más largo, bucle TTL, DNS, IP duplicada,
  interfaz desactivada, OSPF, NAT/PAT, ACL, HSRP, enlace caído, Wi-Fi (SSID, seguridad, canal,
  cobertura e interferencia), STP, EtherChannel, stacking, DHCP, NTP y determinismo.
- `tests/missions`: validación de cada JSON, fallo inicial real, solución de referencia,
  reparaciones incorrectas que no deben ganar, reinicio y estructura de la misión.
- `tests/e2e`: flujo completo de los tickets 100, 102, 103, 107, 116, 120, 123, 125, 127, 129, 130, 203 y 401,
  además de logros, práctica infinita y modo docente/examen
  en viewport móvil, selector de misiones, panel de pistas, trucos y teoría, cambio y persistencia
  de tema claro/oscuro, reparación incorrecta que no cierra el ticket, persistencia tras recarga y
  funcionamiento offline.

Detalle en [docs/TESTING.md](docs/TESTING.md).

## Integración curricular

Los enlaces apuntan a unidades reales de [ApuntesRedes](https://sergarb1.github.io/ApuntesRedes/),
comprobadas al preparar el proyecto. Los resultados de aprendizaje y criterios de evaluación se
dejan vacíos a propósito hasta incorporar el currículo oficial. Ver [docs/CURRICULUM.md](docs/CURRICULUM.md).

## Estructura de aprendizaje y puntuación

- **3★**: ticket resuelto sin pistas y con pocas intervenciones.
- **2★**: resuelto con pistas o alguna intervención de más.
- **1★**: resuelto con muchas intervenciones o pistas. Nunca se bloquea el aprendizaje.
- Los diagnósticos y la navegación no penalizan; las reparaciones aplicadas cuentan como intervenciones.
- El XP solo se suma cuando se mejora el mejor resultado de esa misión.

## Limitaciones conocidas

- OSPF se modela entre routers vecinos directos del mismo área; NAT/PAT, ACL, Wi-Fi (SSID,
  seguridad, canal, cobertura por potencia y distancia e interferencia por canales solapados),
  STP, EtherChannel (grupo y suspensión del bundle), stacking (enlace de pila activo si ambos
  switches tienen stacking), DHCP (concesión sin temporizador de arrendamiento), NTP y servicio
  web usan un modelo educativo simplificado.
- Pendiente para próximas iteraciones: editor visual de misiones (hoy se importa JSON validado),
  resultados de aprendizaje y criterios de evaluación oficiales, indicadores por resultado de
  aprendizaje y evolución a partir del historial de acciones (hoy se guardan contadores de
  reparaciones, diagnósticos y pistas), más plantillas procedurales y soporte IPv6.
- La animación de paquetes ofrece velocidad ×1/×2, repetición y respeto a `prefers-reduced-motion`;
  no incluye pausa ni modo paso a paso.
- El DNS se simula a nivel educativo; el ping usa 1 paquete lógico por prueba.
- Las cachés ARP/MAC se reinician tras cada reparación (comportamiento deliberado y determinista).
- La detección de IP duplicada se hace en el dominio de difusión del origen del ping.
- La aplicación es completamente local: el código y los datos pueden inspeccionarse o modificarse
  en el dispositivo; no se promete seguridad antifraude.

## Licencia

[GNU Affero General Public License v3.0](https://www.gnu.org/licenses/agpl-3.0.html) (`AGPL-3.0-only`).
Ver [LICENSE](LICENSE). Si publicas o pones este juego a disposición de usuarios a través de una red,
debes ofrecerles el código fuente completo bajo la misma licencia.
