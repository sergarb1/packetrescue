# Integración curricular

## Fuente

Los apuntes de referencia son [ApuntesRedes](https://sergarb1.github.io/ApuntesRedes/)
(repositorio `sergarb1/ApuntesRedes`). Sus URLs se comprobaron directamente el 2026-12-29:

| Unidad | URL | Uso en Packet Rescue |
| --- | --- | --- |
| 01 · Introducción a las redes | https://sergarb1.github.io/ApuntesRedes/01-introduccion | Método de diagnóstico en todas las misiones |
| 02 · Medios y cableado | https://sergarb1.github.io/ApuntesRedes/02-medios-y-cableado | Ticket 120 (enlace caído) |
| 03 · Capa de enlace y trama Ethernet | https://sergarb1.github.io/ApuntesRedes/03-capa-de-enlace | ARP y tramas en el motor; sin ticket propio |
| 04 · Direccionamiento IP y subnetting | https://sergarb1.github.io/ApuntesRedes/04-direccionamiento-ip | Tickets 101, 102, 104, 105, 107 y 115 |
| 05 · Switching y redes VLAN | https://sergarb1.github.io/ApuntesRedes/05-switching | Tickets 100, 103, 106 y 108 |
| 06 · Trunking y enrutamiento inter-VLAN | https://sergarb1.github.io/ApuntesRedes/06-trunking-inter-vlan | Tickets 110, 112 y 113 |
| 07 · Servicios de red: DHCP, DNS y NTP | https://sergarb1.github.io/ApuntesRedes/07-servicios-red | DNS en tickets 104 y 114; DHCP en 123; NTP en 124 |
| 08 · Enrutamiento estático | https://sergarb1.github.io/ApuntesRedes/08-enrutamiento-estatico | Tickets 109 y 111 |
| 09 · Enrutamiento dinámico con OSPF | https://sergarb1.github.io/ApuntesRedes/09-ospf | Ticket 116 (OSPF entre dos routers) |
| 10 · NAT y PAT | https://sergarb1.github.io/ApuntesRedes/10-nat-pat | Ticket 117 (NAT/PAT de salida) |
| 11 · ACL y seguridad básica | https://sergarb1.github.io/ApuntesRedes/11-acl-seguridad | Ticket 118 (ACL entrante) |
| 12 · Redes inalámbricas | https://sergarb1.github.io/ApuntesRedes/12-redes-inalambricas | Tickets 121 (SSID equivocado), 127 (seguridad WPA2/WPA3), 128 (canal Wi-Fi), 129 (cobertura y potencia) y 130 (interferencia) |
| 13 · Alta disponibilidad y redundancia | https://sergarb1.github.io/ApuntesRedes/13-alta-disponibilidad | Tickets 119 (HSRP), 122 (puerto STP bloqueado), 125 (EtherChannel) y 126 (stacking) |

## Catálogo desacoplado

`src/data/curriculum/catalog.json` contiene:

- `source`: nombre, URL, fecha de inspección y nota.
- `units[]`: unidades reales con su URL y temas.
- `competencies[]`: competencia, módulo (marcado como borrador), unidades, temas, URL de apuntes,
  misiones relacionadas y listas vacías de `learningOutcomes` y `evaluationCriteria`.

Las misiones referencian `curriculum.topics`, `curriculum.unitIds` y `resources.apuntesUrl`. No se
inventan resultados de aprendizaje ni criterios de evaluación oficiales: las listas se rellenarán
cuando se incorpore el currículo del módulo correspondiente (por ejemplo, RA del módulo de Redes
Locales de ASIR).

## Cómo añadir el currículo oficial

1. Incorpora los RA y criterios reales en `catalog.json` y en las misiones (`learningOutcomes`).
2. Mantén las URLs de apuntes en un único lugar por unidad.
3. Las estadísticas actuales por tema/campaña (`src/utils/progress.ts`) usan las misiones
   completadas y su catálogo; para calcularlas por resultado de aprendizaje habrá que usar las
   evidencias de las misiones y no solo haberlas completado.

Los enlaces de apuntes son opcionales: si una unidad no tiene URL verificada, deja la cadena vacía.
