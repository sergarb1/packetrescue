# Modo profesor, examen y evaluación

**Estado: implementado en la vista «Modo docente» (`src/views/TeacherView.vue`).** Esta página describe el diseño para
que las siguientes iteraciones mantengan la misma arquitectura.

## Principios

- Todo funciona en local, sin backend ni cuentas.
- El alumnado puede importar un paquete de evaluación en su dispositivo y realizarlo offline.
- No se promete seguridad antifraude: el código y los datos pueden inspeccionarse o modificarse en
  el dispositivo.
- El modo profesor no modifica el motor: usa las mismas misiones JSON, el mismo validador y las
  mismas condiciones de victoria.

## Piezas implementadas (versión actual)

- **Importar/exportar misiones**: pegar JSON o elegir archivo en «Modo docente». La validación
  (`validateMission` con Zod) se carga de forma diferida para no incluir Zod en el bundle inicial.
  Las misiones válidas se guardan en `localStorage` (`packet-rescue:custom-missions`) y se pueden
  jugar o eliminar. La exportación descarga todas las misiones (integradas y personalizadas).
- **Examen determinista**: semilla + número de misiones + campaña; el orden se baraja con
  `shuffle(createPrng(normalizeSeed(seed)))`. Durante el examen las pistas están desactivadas y no
  se guarda progreso; se encadenan las misiones y se exporta la configuración en JSON o CSV.
- **Informe de progreso**: exportación del progreso guardado en JSON o CSV.
- **Generador de variantes**: nueve plantillas procedurales (gateway, máscara, DNS, IP duplicada,
  VLAN, trunk sin VLAN permitida, ruta estática ausente, DHCP y máscara incorrecta en el servidor)
  con direccionamiento variable; cada variante se valida en tests con `validateMission`.
- **Logros y estadísticas**: evaluación determinista a partir del progreso guardado (logros por
  tickets, estrellas, racha y campañas), estadísticas por campaña y tema y contadores de actividad
  (reparaciones aplicadas, diagnósticos lanzados y pistas consultadas) en el guardado.

## Piezas previstas para iteraciones futuras

### Editor de misiones
- Crear y duplicar misiones; editar metadatos, campaña, dificultad, pistas, debrief y apuntes.
- Añadir dispositivos, enlaces, puertos, VLAN, direcciones y acciones permitidas.
- Definir condiciones de victoria con selectores (nunca escribir código).
- Validación en vivo con `validateMission`: IDs duplicados, enlaces o interfaces inexistentes,
  IP/máscara mal formadas, VLAN inexistentes, condiciones no soportadas, pistas insuficientes,
  misión resuelta inicialmente, solución de referencia que no funciona.
- Botón «Probar misión»: abre la misión en el mismo motor sin exportarla.

### Importación y exportación
- Exportar/importar misión JSON, campaña y paquete de misiones.
- Validar con Zod antes de aceptar el archivo; mostrar errores legibles; nunca ejecutar código.

### Modo examen
- Configuración del profesor: número de misiones, temas, dificultad, semilla, duración opcional,
  pistas permitidas, diagnósticos disponibles, orden y criterios de puntuación.
- Ocultar solución, registrar intervenciones y autoguardar para recuperar sesiones interrumpidas.
- Informe final con identificador de sesión, semillas, criterios y puntuación desglosada;
  exportación en JSON y CSV.

### Constructor de evaluaciones
- Paquete JSON portable: misiones o plantillas con semillas, ponderaciones, resultados de
  aprendizaje y reglas de evaluación.

### Generador de variantes
- Añadir plantillas procedurales para ruta de retorno, pool DHCP agotado y VLSM entre subredes.
- Cada variante se valida con el motor antes de mostrarse; la misma semilla produce la misma misión.

### Estadísticas e informes
- Indicadores de diagnóstico, comprensión, eficiencia, calidad de reparación y autonomía a partir
  del historial de acciones, no solo del resultado (hoy hay contadores de actividad en `save.stats`).
- Evolución por resultado de aprendizaje y errores frecuentes.

Al ampliar estas piezas, actualizar este documento, el README y `docs/HANDOFF.md`.
