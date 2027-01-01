# Creación de misiones

## Dónde vive una misión

```plaintext
src/data/missions/
└── campaign-01/
    ├── 100-interface-down.json
    ├── 101-gateway.json
    ├── 102-mask.json
    ├── 103-vlan.json
    ├── 104-dns.json
    ├── 105-ip-duplicate.json
    └── 106-switch-port-down.json
```

Cada misión es un JSON independiente. Al crear una nueva, impórtala en `src/data/missions/index.ts`
y añádela a la campaña correspondiente en `src/data/campaigns/campaigns.ts`.

## Campos obligatorios

| Campo | Descripción |
| --- | --- |
| `schemaVersion` | `1` |
| `id` | 3 dígitos (`"104"`) |
| `version` | Versión de la misión |
| `title`, `sector`, `campaign` | Metadatos visibles |
| `difficulty` (1–5), `estimatedMinutes` | Dificultad y duración orientativa |
| `description`, `context` | Texto del ticket y contexto empresarial |
| `symptoms[]`, `objectives[]` | Síntomas comunicados y objetivos (sin revelar configuración) |
| `curriculum` | `topics[]`, `unitIds[]`, `learningOutcomes[]` |
| `resources.apuntesUrl` | URL real de ApuntesRedes o `""` |
| `hints` | Exactamente 3: orientación, concepto, intervención |
| `nodes[]`, `links[]` | Topología y configuración inicial (posiciones `x`,`y` en un lienzo 360×262) |
| `winConditions` | Árbol declarativo de predicados |
| `scoring` | `threeStarsMaxMoves`, `twoStarsMaxMoves`, `hintPenalty`, `xpBase` |
| `referenceSolution` | Lista de reparaciones que resuelven la misión |
| `debrief` | `cause`, `why`, `concept`, `commonMistakes[]` |
| `seed` | Opcional, para variantes reproducibles |

## Nodos

- `pc` / `server`: `interfaces[0]` con `ip`, `prefix`, `gateway`, `dns?`, `adminUp`.
  `server.services.dns = { enabled, records: [{ name, type: "A", ip }] }`, `web = { enabled }`.
- `switch`: `vlans: [{ id, name }]`, `ports: [{ id, name, adminUp, mode: "access"|"trunk",
  accessVlan, allowedVlans, nativeVlan? }]`.
- `router`: `interfaces: [{ id, name, adminUp, ip|null, prefix|null, subinterfaces: [...] }]`,
  `staticRoutes: [{ id, network, prefix, nextHop }]`.
  Para router-on-a-stick: `ip: null, prefix: null` y subinterfaces con `vlanId`, `ip`, `prefix`.

## Reparaciones (`referenceSolution` y acciones permitidas)

`setIp`, `setPrefix`, `setGateway`, `setDns`, `setAdmin`, `setAccessVlan`, `setPortMode`,
`setTrunkAllowed`, `addStaticRoute`, `removeStaticRoute`, `setOspf`, `setNat`, `setAcl`, `setHsrp`,
`setLink`, `setWifi`, `setStp`, `setService`, `setNtp`, `setWifiSecurity`, `setWifiChannel`,
`setEtherChannel`, `setStack`, `setWifiPower` y `setApChannel`. La interfaz de «Reparar» genera las
opciones táctiles automáticamente a partir del estado; no hay campo de texto.

## Condiciones de victoria

```json
{
  "type": "all",
  "conditions": [
    { "type": "icmpReachable", "source": "pc1", "target": "server1" },
    { "type": "dnsResolves", "client": "pc1", "name": "gestion.local", "expectedIp": "192.168.20.10" },
    { "type": "icmpReachable", "source": "pc2", "target": "server1" }
  ]
}
```

- `icmpReachable(source, target)`: `target` puede ser un nodo (se usa su primera IP), una IP o un nombre.
- `dnsResolves(client, name, expectedIp?)`.
- `ntpSynced(client)` y `webReachable(client, target)` (target puede ser nombre o IP; usa DNS,
  conectividad y servicio web activo).
- `interfaceUp(nodeId, interfaceId)`, `addressWithinSubnet(nodeId, interfaceId)`, `noDuplicateAddresses`.
- `all`, `any`, `not` para combinar.

Incluye siempre condiciones que **conserven** lo que ya funcionaba: así se evitan soluciones que
rompen otros departamentos o equipos.

## Buenas prácticas

1. El fallo debe ser real y reproducirse con el motor: `npm run validate:missions` falla si la
   misión ya está resuelta inicialmente.
2. La solución de referencia debe resolver todas las condiciones.
3. Añade en `tests/missions/missions.test.ts` el ping inicial esperado y reparaciones incorrectas
   que no deben ganar la misión.
4. Tres pistas: la primera orienta dónde mirar, la segunda aporta el concepto y la tercera señala
   qué configuración revisar. La tercera muestra el botón «Consultar ApuntesRedes».
5. No escribas la respuesta en `objectives` ni en `symptoms`: describe síntomas observables.
6. Si una misión necesita una capacidad que el motor no tiene, añádela al motor con pruebas
   (y documenta la limitación si queda fuera de alcance).

## Probar una misión

```bash
npm run validate:missions
npm run check:missions-solutions
npm run test
npm run dev   # y juega desde la interfaz
```

El diálogo del ticket y la explicación final deben ser coherentes con lo que el motor calcula.
