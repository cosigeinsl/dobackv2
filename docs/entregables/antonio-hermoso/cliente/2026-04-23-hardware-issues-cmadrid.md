# Dispositivos DobackSoft con fallos de hardware — CMadrid (23/04/2026)

Comunicación operativa para pasar al responsable de mantenimiento de la flota
CMadrid. Tres dispositivos fueron identificados con anomalías reproducibles
que impiden (o impidieron) la generación de sesiones analizables.

La evidencia está verificada contra:
- Tabla `IngestionJob` en producción (`dobacksoft-vps`)
- Archivos crudos TXT en `/home/doback/datosDoback/CMadrid/{vehículo}/`
- Tabla `Session` (última sesión real grabada por cada dispositivo)

## Resumen ejecutivo

| Dispositivo | Síntoma | Inicio estimado | Acción sugerida |
|---|---|---|---|
| **DOBACK027** | Sensor estabilidad no graba | ~29/03/2026 | Revisar sensor IMU; reemplazar dispositivo |
| **DOBACK028** | Dejó de transmitir completamente | 16/03/2026 | Revisar conectividad + alimentación; inspección in-situ |
| **DOBACK026** | Nunca ha producido sesiones válidas | Desde instalación (~17/02/2026) | Revisar instalación GPS; probablemente antena o fix satelital |

Ninguno de los tres fallos es un problema de software. El pipeline de ingesta
procesa correctamente los archivos que recibe; lo que falta son datos válidos
en los archivos que los dispositivos emiten.

## Evidencia detallada

### DOBACK027 — sensor de estabilidad averiado

Desde el **29/03/2026** el dispositivo sigue subiendo archivos pero el
archivo `ESTABILIDAD_DOBACK027_*.txt` llega con tamaños anómalos
(entre 166 y 830 bytes, cuando lo normal son 10-25 MB):

```
ESTABILIDAD_DOBACK027_20260329.txt:   498 bytes   ← roto
ESTABILIDAD_DOBACK027_20260330.txt:   664 bytes
ESTABILIDAD_DOBACK027_20260331.txt:   498 bytes
...
ESTABILIDAD_DOBACK027_20260421.txt:   498 bytes   (último registrado)
```

Para comparación, el archivo del 08/11/2025 del mismo dispositivo tenía
**5.176.067 bytes**.

El archivo GPS sí viene con tamaño normal (100-600 KB) y contiene datos
válidos, así que el GPS funciona. El sensor IMU (acelerómetro/giroscopio)
o su lectura/escritura a TXT está fallando.

Última sesión válida procesada: **2026-04-01 14:02** (según `Session.startTime`).

### DOBACK028 — dispositivo sin transmisión

Desde el **16/03/2026** no llegan archivos nuevos al servidor. El FileWatcher
no detecta entradas en `/home/doback/datosDoback/CMadrid/doback028/` con
fecha posterior.

Última sesión válida procesada: **2026-03-16 09:31**.

El dispositivo registra 568 sesiones históricas en BD, así que funcionó
correctamente durante ~5 meses. Candidatos: fallo de alimentación,
conectividad, o dispositivo desinstalado sin aviso.

### DOBACK026 — GPS no funcional desde instalación

Registrado en sistema el 17/02/2026. Ha subido archivos puntuales (ej.
`ESTABILIDAD_DOBACK026_20250926.txt` pesa 7,6 MB), pero **nunca generó
una sesión válida**: 0 filas en `Session` para este vehículo.

Al re-procesar manualmente su archivo del 26/09/2025, el pipeline
correlaciona 9 sesiones candidatas pero **todas se rechazan con
`"Sin archivo GPS"`** — el archivo GPS está vacío o sin datos satelitales.

Candidatos: antena GPS suelta o mal conectada, receptor defectuoso, o
dispositivo con firmware que no graba GPS.

## Qué NO hay que hacer

- No es necesario resetear datos en BD — el panel "Resumen Diario" fue
  corregido hoy (commit `2a72d2e8`) y el backlog de 389 jobs históricos
  ya fue mapeado y clasificado.
- No es un problema de red ni de espacio en disco del VPS.
- El resto de la flota (DOBACK000, DOBACK024, 11.11, 11.30, etc.) está
  funcionando con normalidad.

## Cómo verificar cuando se reemplacen/reparen

Tras la intervención, el dispositivo debería:

1. Aparecer en el panel "Ingesta Automática" con archivos procesados
   (status COMPLETED)
2. Generar sesiones en `Session` con `startTime` del día posterior
   a la reparación
3. Tener KPIs diarios nuevos en `VehicleKPI` con la misma fecha

Para el operador interno, basta con consultar el panel tras 24 h de
operación y verificar que el vehículo ya no aparece en "Vehículos con
Problemas".
