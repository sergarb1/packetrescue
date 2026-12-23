# Integración curricular

## Fuente

Los apuntes de referencia son [ApuntesRedes](https://sergarb1.github.io/ApuntesRedes/)
(repositorio `sergarb1/ApuntesRedes`). Sus URLs se comprobaron directamente el 2026-12-23:

| Unidad | URL | Uso en Packet Rescue |
| --- | --- | --- |
| 04 · Direccionamiento IP y subnetting | https://sergarb1.github.io/ApuntesRedes/04-direccionamiento-ip | Tickets 101, 102, 104 y 105 |
| 05 · Switching y redes VLAN | https://sergarb1.github.io/ApuntesRedes/05-switching | Tickets 100, 103 y 106 |
| 06 · Trunking y enrutamiento inter-VLAN | https://sergarb1.github.io/ApuntesRedes/06-trunking-inter-vlan | Campañas 2–3 (planificado) |
| 07 · Servicios de red: DHCP, DNS y NTP | https://sergarb1.github.io/ApuntesRedes/07-servicios-red | DNS actual (ticket 104); DHCP (fase 5) |
| 08 · Enrutamiento estático | https://sergarb1.github.io/ApuntesRedes/08-enrutamiento-estatico | Campaña 3 (planificado) |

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
3. Cuando existan estadísticas por resultado de aprendizaje (fase 9), calcularlas a partir de las
   evidencias de las misiones y no de haber completado una misión sin más.

Los enlaces de apuntes son opcionales: si una unidad no tiene URL verificada, deja la cadena vacía.
