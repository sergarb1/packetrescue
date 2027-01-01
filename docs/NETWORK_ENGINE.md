# Motor de simulación de red

El motor está en `src/engine` y no importa Vue, Pinia ni APIs del DOM. Se ejecuta igual desde la
interfaz, desde Vitest y desde Node.

## Modelo

- `NetworkState`: `nodes`, `links` y `runtime` (cachés ARP y tablas MAC).
- Nodos: `pc`, `server` (hosts con interfaz `eth0` y gateway/DNS), `switch` (VLANs y puertos de
  acceso/trunk) y `router` (interfaces físicas o con subinterfaces 802.1Q y rutas estáticas).
- Unidades L3 (`L3Unit`): interfaz de host, interfaz física de router o subinterfaz. Llevan IP,
  prefijo, MAC determinista, estado administrativo y etiqueta VLAN de salida (`vlanTag`).
- `server` puede alojar servicios: `dns` (activado/desactivado y registros A), `web`
  (activado/desactivado, `src/engine/services/web.ts`), `dhcp` (pool determinista) y `ntp`
  (servicio de hora). `fetchWeb(estado, cliente, destino)` resuelve nombres por DNS, comprueba
  conectividad de ida y vuelta y exige un servidor con servicio web activo en esa IP.
- Puertos de switch con `channelGroup` (EtherChannel) y switch con `stack: { enabled, member }`
  (stacking). Hosts Wi-Fi con `wifiSsid`, `wifiSecurity` (`abierta`/`WPA2`/`WPA3`), `wifiChannel` y
  `wifiPower` (`baja` 15 m, `media` 30 m, `alta` 50 m; por defecto `alta`).

## Direccionamiento IPv4 (`addressing/ipv4.ts`)

Conversiones IPv4 ↔ entero sin signo, máscara ↔ prefijo CIDR, red, difusión, primer/último host,
total y hosts utilizables, pertenencia a subred, solapamientos, validación de gateway, `/31`
(RFC 3021) y `/32` como casos especiales, `allocateVlsm` y `prefixForHosts`.

## Capa 2 (`ethernet/l2.ts`)

`deliverFrame(estado, origen, trama)` recorre la topología en anchura desde el extremo emisor:

- **Enlaces**: un enlace con `down: true` no transporta tramas. Un enlace con `wireless` solo
  funciona si el host conectado tiene el mismo `wifiSsid`, la misma seguridad (`wifiSecurity` frente
  a `wireless.security`, por defecto `abierta`) y, si el host fija `wifiChannel`, el mismo canal
  que `wireless.channel`. Cobertura: si `wireless.distanceM` supera el alcance de `wifiPower` del
  cliente, el enlace no funciona. Interferencia: si algún canal de `wireless.noiseChannels` se solapa
  con `wireless.channel` (diferencia ≤ 4; en 2,4 GHz 1, 6 y 11 no se solapan), el enlace no funciona
  (`wifiInterferingChannels`). Un enlace `stack: true` solo funciona si los dos switches tienen
  `stack.enabled`. Los enlaces entre switches con `channelGroup` forman un bundle EtherChannel: si
  algún miembro no tiene el mismo grupo en los dos extremos, o los miembros del mismo par de
  switches no comparten grupo, el port-channel se suspende entero (`suspendedEtherChannelLinkIds`).
- **Switch**: exige puerto activo y no bloqueado por STP (`stpBlocked`); en acceso la trama debe llegar sin etiqueta y se asigna la
  VLAN del puerto (debe existir); en trunk se usa la etiqueta recibida (o la VLAN nativa) y la
  VLAN debe estar permitida y existir. Aprende la MAC origen por VLAN/puerto. Si la MAC destino
  está aprendida en otro puerto, solo reenvía allí; si está en el mismo, filtra; si no se conoce
  (o es difusión), inunda todos los puertos menos el de entrada. Cada puerto de salida aplica
  acceso (sin etiqueta, misma VLAN) o trunk (con etiqueta si no es nativa y está permitida).
- **Router**: una trama etiquetada solo se entrega si la interfaz tiene subinterfaces y hay una
  subinterfaz activa con esa VLAN; una trama sin etiqueta se entrega a la interfaz física (con IP
  propia y sin subinterfaces) o se descarta.
- **Host**: solo acepta tramas sin etiqueta y con la interfaz activa.
- Se evitan bucles con un conjunto de visitas `(nodo, interfaz, etiqueta)`.

## ARP (`ethernet/arp.ts`)

`resolveArp` usa la caché ARP de la unidad emisora; si no hay entrada (o es obsoleta), emite una
petición en difusión (flooding real por la topología), espera respuesta del equipo con esa IP en
el mismo dominio de difusión y guarda la MAC. La respuesta es unicast. Genera eventos y hops
`arp-request`/`arp-reply` para la animación. Si nadie responde: `arpNoReply`.

## Enrutamiento (`routing/routing.ts`)

`lookupRoute` construye la tabla efectiva (redes conectadas por interfaces activas + rutas
estáticas + ruta por defecto) y elige el **prefijo más largo** (las conectadas ganan empates). Si
la mejor ruta es estática y su siguiente salto no pertenece a ninguna red conectada activa:
`unreachable-next-hop`. Si no hay ruta: `no-route`.

## Traza de un paquete (`simulation/trace.ts`)

`tracePacket` envía un paquete L3 salto a salto:

1. En el host origen comprueba la IP de host, decide si el destino es local o usa la puerta de
   enlace y valida que el gateway sea una IP de host válida de su subred
   (`gatewayOutsideSubnet`, `gatewayInvalid`, `noGateway`).
2. Resuelve ARP del siguiente salto.
3. Entrega en host destino o en interfaz de router.
4. En cada router: descuenta TTL (empieza en 64), detecta bucles por router repetido
   (`routingLoop`), aplica `lookupRoute` y reenvía.
5. Cada paso registra eventos (tipo, origen, destino, interfaz, mensaje, severidad, protocolo,
   metadatos) y hops por enlace para animar.

## Ping (`simulation/ping.ts`)

`ping(estado, origen, destino)`:

- Exige host origen, interfaz activa y ausencia de IP duplicada en su dominio de difusión
  (`duplicateIp`, detectada con una difusión real).
- Si el destino no es una IP, lo resuelve por DNS (`resolveName`).
- Traza la petición (ida) y, solo si llega, la respuesta (vuelta). El éxito exige **ida y vuelta**.
  Si falla la vuelta: `replyPathFailed` con la causa original en `failure.cause`.

Devuelve `{ success, events, hops, path, failure, caches, protocols }`.

## DNS (`services/dns.ts`)

1. ¿El cliente tiene DNS configurado? (`dnsNotConfigured`).
2. ¿El servidor DNS responde ida y vuelta? (`dnsUnreachable`).
3. ¿Hay servicio DNS activo en esa dirección? (`dnsServiceDown`).
4. ¿Existe el registro A? (`dnsNameNotFound`).

Un ping por IP puede funcionar mientras uno por nombre falla: es el caso típico del ticket de DNS.

## Reparaciones (`core/repairs.ts`)

Tipos soportados: `setIp`, `setPrefix`, `setGateway`, `setDns`, `setAdmin`, `setAccessVlan`,
`setPortMode`, `setTrunkAllowed`, `addStaticRoute`, `removeStaticRoute`, `setOspf`, `setNat`,
`setAcl`, `setHsrp`, `setLink`, `setWifi`, `setStp`, `setService` (activar o detener DHCP/NTP en un
servidor), `setNtp` (servidor NTP de un host), `setWifiSecurity`, `setWifiChannel`,
`setEtherChannel`, `setStack`, `setWifiPower` y `setApChannel` (cambia el canal del punto de acceso
en el enlace inalámbrico del puerto). Validan el dispositivo y la interfaz, aplican el cambio y
reinician las cachés. Devuelven `{ ok, message }` con texto en español para el historial.

## Condiciones de victoria (`validation/winConditions.ts`)

Predicados: `icmpReachable`, `dnsResolves`, `ntpSynced`, `interfaceUp`, `addressWithinSubnet`,
`noDuplicateAddresses`, y combinadores `all`, `any`, `not`. Se evalúan sobre un estado con cachés
vacías. `evaluateWinConditions` devuelve también el estado de cada hoja para mostrar al alumno qué
objetivos faltan (con un detalle técnico) sin revelar la configuración correcta.

## Validación de misiones (`validation/validateMission.ts`)

Comprueba esquema Zod, IDs únicos, referencias de enlaces y condiciones, coherencia de puertos e
interfaces, URLs de apuntes, y con el motor: que la misión no esté resuelta inicialmente y que la
solución de referencia la resuelva de verdad.

## Limitaciones actuales

- DHCP es educativo y determinista: un host con `dhcp: true` recibe la primera dirección libre
  del rango (`services.dhcp`) de un servidor DHCP alcanzable en su misma red local; no hay
  temporizador de arrendamiento ni renovación. NTP comprueba que el cliente apunta a un servidor
  accesible con el servicio activo. HTTP y archivos siguen sin simulación.
- No hay IPv6 ni congestión/latencia. Wi-Fi es educativo: comprueba SSID, seguridad
  (abierta/WPA2/WPA3), canal fijado en el host, cobertura (potencia del cliente frente a
  `distanceM`) e interferencia por canales solapados (`noiseChannels`); no hay negociación de WPA
  real ni atenuación por paredes. EtherChannel solo valida el grupo de los puertos de los
  dos extremos (sin LACP/PAgP real); stacking es un enlace de pila que exige stacking activo en
  ambos switches.
- Wi-Fi y STP son modelos educativos simplificados: STP se representa con puertos en estado
  blocking/forwarding, sin cálculo de bucles ni convergencia.
- La IP duplicada se detecta en el dominio de difusión del origen del ping.
- El ping simula un intercambio lógico (no 4 paquetes reales).
