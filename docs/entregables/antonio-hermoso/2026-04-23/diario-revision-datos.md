# Revisión diaria de datos — 2026-04-23 (jueves, W17)

**Responsable:** Antonio Hermoso · **Organización:** CMadrid · **Hora de corte:** 14:40 h (actualización tras corte inicial 08:50 h)

## Estado por vehículo y tipo de dato

| Vehículo | Tipo | Último dato (servidor) | Estado | Problema | Origen | Acción |
|----------|------|------------------------|:------:|----------|--------|--------|
| 11.11 (DOBACK024) | Estabilidad | 26-mar 10:56 (fichero) · sesiones con fecha 21-22 abr generadas hoy | Revisar | Fichero de estabilidad no se actualiza, pero sí se crean sesiones recientes con eventos | Dispositivo | Vigilar — ver nota al final de la tabla. |
| 11.11 | GPS | 25-mar 15:11 | Error | 29 días sin subir | Dispositivo | Pendiente reemplazo (autorización de dirección recibida). |
| 11.11 | Rotativo | 25-mar 15:11 | Error | 29 días sin subir | Dispositivo | Misma caja. |
| 11.11 | CAN | 23-abr 11:23 | OK | — | Dispositivo | 1 archivo CAN hoy; sigue llegando. |
| 11.30 (DOBACK027) | Estabilidad | 26-mar 10:56 | Error | 29 días sin subir | Dispositivo | Pendiente Cosigein. |
| 11.30 | GPS | 25-mar 12:35 | Error | 29 días sin subir | Dispositivo | Idem. |
| 11.30 | Rotativo | 25-mar 12:35 | Error | 29 días sin subir | Dispositivo | Idem. |
| 11.30 | CAN | 23-abr 10:13 | Revisar | 2 archivos hoy pero con cabecera vacía y sincronización tardía de dic-2025 | Vehículo / bus CAN | Ver sección forense. |
| 41.21 (DOBACK023) | Estabilidad | 26-mar 08:15 | Error | 29 días sin subir | Dispositivo | Pendiente Cosigein. |
| 41.21 | GPS | 26-mar 08:13 | Error | 29 días sin subir | Dispositivo | Idem. |
| 41.21 | Rotativo | 26-mar 08:13 | Error | 29 días sin subir | Dispositivo | Idem. |
| 41.21 | CAN | 23-abr 11:04 | OK | — | Dispositivo | Tras 2 días sin subir (último 21-abr) vuelve a llegar CAN hoy (2 archivos). |
| 41.11 (DOBACK028) | Todos | 18-mar 13:11 | Error | 36 días sin subir nada | Dispositivo | Totalmente caído — pendiente Cosigein. Las 2 sesiones nuevas creadas hoy son archivos de 30-sep-2025 sincronizando tarde, no es actividad nueva. |
| DOBACK000 (interno) | Estabilidad / GPS / Rotativo | 22-abr 10:37 | OK | — | Dispositivo interno | 1 archivo de cada tipo subido ayer. 3 sesiones creadas esta semana. |

**Nota sobre el 11.11:** el fichero de estabilidad en el servidor no se actualiza
desde el 26 de marzo, pero el pipeline ha generado en las últimas 24 h **9
sesiones nuevas con fechas del 21 y 22 de abril**, de las cuales 6 contienen
eventos reales (38, 20, 16, 15, 14 y 7 eventos). Lo compatible con la evidencia
es que el dispositivo está entregando datos por otra vía (el CAN sigue llegando)
y el pipeline los convierte en sesiones. El canal "estabilidad" como fichero
sigue silencioso, pero el vehículo en conjunto está generando información
procesable — es un matiz que cambia el diagnóstico del 11.11: no es un silencio
total, es un silencio del canal estabilidad-fichero con captura parcial por
otros medios.

## Subidas al servidor — resumen del día

- **5 archivos subidos hoy entre los 5 dispositivos** (cifra real a las 14:40 h).
  - 41.21: 2 archivos CAN (11:04).
  - 11.11: 1 archivo CAN (11:23).
  - 11.30: 2 archivos CAN (10:11 y 10:13).
  - 41.11 y dispositivo interno (DOBACK000): 0 archivos hoy.
- **Cambio respecto al E1 de esta mañana (08:50):** en el corte matinal no había
  archivos subidos; entre las 10:00 h y las 11:30 h los 3 dispositivos con CAN
  parcial han subido material.

## Sesiones creadas en las últimas 24 h

- **13 sesiones nuevas en la base de datos** (consulta directa a producción).
  - 11.11: 9 sesiones nuevas con fechas del 21 y 22 de abril (6 con eventos
    reales, 3 sin eventos). Es el vehículo con más actividad generada hoy.
  - 41.21: 1 sesión nueva (fecha 21-abr).
  - 41.11: 2 sesiones nuevas pero con fechas del **30 de septiembre de 2025** —
    es el dispositivo entregando material antiguo que tenía retenido, no
    actividad nueva.
  - DOBACK000 (interno): 1 sesión nueva.
- Conteo total por vehículo tras la actualización:
  - 11.11: **884 sesiones** (era 875 ayer → +9).
  - 41.21: **80 sesiones** (era 79 → +1).
  - 11.30: **389 sesiones** (sin cambios).
  - 41.11: **570 sesiones** (era 568 → +2 por sincronización tardía).

## Forense del día: qué contienen los archivos CAN de hoy

Los 5 archivos CAN subidos hoy mantienen el mismo patrón observado ayer:

- **Ficheros `*_RealTime.txt` de ~106 bytes** (11.30, 41.21): cabecera de sesión
  abierta seguida de "Esperando datos...". El dispositivo sí se conecta al
  servidor, pero **el bus CAN del vehículo no entrega lecturas** cuando la
  sesión se abre.
- **Ficheros con fecha en el nombre** (`20251130`, `20251201`, `20251207`): es
  material antiguo que el dispositivo había guardado localmente y está
  sincronizando tarde. No es actividad nueva.
- El único archivo que aporta información aprovechable es el del 11.11: el
  fichero físico tiene fecha antigua, pero el pipeline sí genera sesiones y
  eventos recientes a partir del tráfico que entrega el dispositivo.

**Diferencia respecto a los otros tres vehículos:** el 11.11 es el único donde la
base de datos refleja actividad reciente. Los otros tres (11.30, 41.21, 41.11)
tienen el mismo perfil de ayer: el dispositivo se conecta pero no entrega datos
de sensor aprovechables.

## Cambios verificables respecto al día de ayer (22-abr)

- **Mejora:** 41.21 recupera el CAN hoy (2 archivos) tras 2 días sin subir.
- **Mejora parcial:** 11.11 genera 9 sesiones nuevas con datos recientes y 6 de
  ellas con eventos reales — confirma que el vehículo sí está operando.
- **Sin cambio:** 11.30 sigue igual; 41.11 sigue totalmente caído.
- Conteos: sin regresiones ni pérdidas.
- Total de eventos de estabilidad en la base (todos los vehículos CMadrid):
  **10.092** (8.288 del 11.11, 1.076 del 11.30, 473 del 41.11, 115 del 41.21, 20
  del dispositivo interno).

## Decisiones y acciones aprobadas por dirección

Dirección ha autorizado las 4 decisiones del informe del 22-abr:

1. **Reemplazo del dispositivo del 11.11** — aprobado. Solicitud formal a
   Cosigein redactada.
2. **Regeneración del reporte organizacional** (histórico completo con
   corroboración GPS) — aprobada. PDF listo para envío.
3. **Metodología de corroboración GPS como estándar permanente** — aprobada.
   Pasa a vigente.
4. **Comunicación al cliente con transparencia total** — aprobada. Carta
   pendiente de firma antes del envío.

## Acciones externas pendientes

- **Enviar a Cosigein** la solicitud de reemplazo + diagnóstico + protocolo de
  verificación + revisión in-situ de cableado CAN.
- **Enviar al cliente** el PDF del histórico acompañado de la carta (pendiente
  firma).
- Dispositivo 41.11: sigue caído 36 días — incluido en la solicitud a Cosigein.
- Dispositivo 41.21: vigilar si el CAN se mantiene de forma continua o vuelve a
  parar en los próximos 2 días.

## Infraestructura

- Servidor operativo: 2 GB de memoria asignados, 186 MB en uso (9 % del límite),
  0 reinicios inesperados. Uptime desde las 07:50 h de esta mañana (6 h 50 min
  sin incidencias).
- Base de datos y servicio auxiliar de cola saludables.
- Tabla de corroboración GPS: **3.885 identificadores** (sin variación respecto
  a ayer — no se ha re-ejecutado el proceso de corroboración hoy por no haber
  datos nuevos suficientes que lo justifiquen).
- Eventos totales por vehículo (para seguimiento del reporte al cliente):
  11.11 8.288 · 11.30 1.076 · 41.11 473 · 41.21 115 · DOBACK000 20.
