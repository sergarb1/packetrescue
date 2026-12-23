# Modo profesor, examen y evaluación

**Estado: no implementado en esta fase (fases 4–9).** Esta página describe el diseño previsto para
que las siguientes iteraciones mantengan la misma arquitectura.

## Principios

- Todo funciona en local, sin backend ni cuentas.
- El alumnado puede importar un paquete de evaluación en su dispositivo y realizarlo offline.
- No se promete seguridad antifraude: el código y los datos pueden inspeccionarse o modificarse en
  el dispositivo.
- El modo profesor no modifica el motor: usa las mismas misiones JSON, el mismo validador y las
  mismas condiciones de victoria.

## Piezas previstas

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
- Plantillas procedurales (gateway incorrecto, máscara, IP duplicada, VLAN, trunk incompleto, ruta
  ausente, ruta de retorno, DNS, pool DHCP, VLSM) usando el PRNG con semilla ya incluido.
- Cada variante se valida con el motor antes de mostrarse; la misma semilla produce la misma misión.

### Estadísticas e informes
- Indicadores de diagnóstico, comprensión, eficiencia, calidad de reparación y autonomía a partir
  del historial de acciones, no solo del resultado.
- Evolución por resultado de aprendizaje y errores frecuentes.

Cuando se implemente, actualizar este documento y el README con el estado real.
