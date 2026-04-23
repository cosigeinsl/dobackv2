# Revisión diaria de datos — 2026-04-23 (jueves, W17)

**Responsable:** Antonio Hermoso · **Organización:** CMadrid · **Hora de corte:** 08:50 h

## Estado por vehículo y tipo de dato

| Vehículo | Tipo | Último dato | Estado | Problema | Origen | Acción |
|----------|------|-------------|:------:|----------|--------|--------|
| 11.11 (DOBACK024) | Estabilidad | 26-mar 10:56 | Error | 29 días sin subir | Dispositivo | Pendiente reemplazo (autorización dirección). Informe detallado del 22-abr. |
| 11.11 | GPS | 25-mar 15:11 | Error | 29 días sin subir | Dispositivo | Misma caja. |
| 11.11 | Rotativo | 25-mar 15:11 | Error | 29 días sin subir | Dispositivo | Idem. |
| 11.11 | CAN | 22-abr 22:14 (cabecera) | Revisar | Archivo sube pero sin datos reales | Vehículo / bus CAN | Ver sección forense. |
| 11.30 (DOBACK027) | Estabilidad | 26-mar 10:56 | Error | 29 días sin subir | Dispositivo | Pendiente Cosigein. |
| 11.30 | GPS | 25-mar 12:35 | Error | 29 días sin subir | Dispositivo | Idem. |
| 11.30 | Rotativo | 25-mar 12:35 | Error | 29 días sin subir | Dispositivo | Idem. |
| 11.30 | CAN | 21-abr 16:46 (cabecera) | Revisar | Archivo sube pero sin datos reales | Vehículo / bus CAN | Ver sección forense. |
| 41.21 (DOBACK023) | Estabilidad | 26-mar 08:15 | Error | 29 días sin subir | Dispositivo | Idem. |
| 41.21 | GPS | 26-mar 08:13 | Error | 29 días sin subir | Dispositivo | Idem. |
| 41.21 | Rotativo | 26-mar 08:13 | Error | 29 días sin subir | Dispositivo | Idem. |
| 41.21 | CAN | 21-abr 10:48 | Error | 2 días sin subir | Dispositivo | Vigilar. |
| 41.11 (DOBACK028) | Estabilidad | 18-mar 13:11 | Error | 36 días sin subir | Dispositivo | Totalmente caído — pendiente Cosigein. |
| 41.11 | GPS / Rotativo / CAN | 18-mar 13:11–12 | Error | 36 días sin subir | Dispositivo | Idem. |

## Forense del día: los archivos CAN de ayer estaban vacíos

Ayer (22-abr) aparecieron 4 archivos CAN en el servidor (2 de 11.11 y 2 de
11.30) y se marcó como "recuperación parcial". Hoy, al revisar el contenido
de esos archivos, la situación es distinta a lo que parecía:

- `CAN_DOBACK024_RealTime.txt` (106 bytes): cabecera `Sesión:6` con fecha
  22/04/2026 22:14 seguida de `Esperando datos...` — el dispositivo abrió
  una sesión CAN pero **el bus CAN del vehículo no entregó ningún dato**.
- `CAN_DOBACK024_20251130.txt` (261 bytes): archivo con datos de noviembre
  2025 que el dispositivo había retenido sin poder subir hasta ayer. No es
  actividad nueva, es sincronización tardía.
- `CAN_DOBACK027_RealTime.txt` (106 bytes): cabecera de sesión fechada
  21/04/2026 16:46 + `Esperando datos...` — mismo patrón.
- `CAN_DOBACK027_20251207.txt` (348 bytes): archivo de diciembre 2025
  sincronizando tardíamente.

**Qué significa:** los dispositivos del 11.11 y el 11.30 **sí se están
conectando al FTP**, pero **el bus CAN del vehículo no está entregando
lecturas al dispositivo**. Eso explica por qué suben archivos pero **no se
generan sesiones nuevas** en la base de datos (0 sesiones creadas en las
últimas 24 h, confirmado por query directa).

**Causas probables** (las tres se compatibilizan con el síntoma):

1. Vehículo apagado o llave de contacto desactivada cuando el dispositivo
   inicia sesión — sin motor en marcha el bus CAN no emite.
2. Cableado del dispositivo al bus CAN del vehículo desconectado o
   defectuoso.
3. Alteración reciente del propio vehículo (reparación, cambio de módulo
   electrónico) que dejó el bus CAN sin el canal que el dispositivo
   monitoriza.

**Esto no es un problema del servidor ni del pipeline de datos** — es un
problema físico a nivel del vehículo. Se transmite la observación a
Cosigein para que se revise en sitio.

## Cambios verificables respecto al día de ayer (22-abr)

- 11.11: 0 archivos hoy (ayer 2 archivos CAN, hoy ninguno). El
  `RealTime.txt` de ayer seguía con "Esperando datos" — confirma que no
  hubo captura real.
- 11.30: 0 archivos hoy (ayer 2 archivos CAN, hoy ninguno). Mismo patrón.
- 41.21: 0 archivos hoy, mismo estado que ayer (último CAN fue 21-abr).
- 41.11: sin cambios (totalmente caído desde 18-mar).
- Sesiones creadas últimas 24 h: **0** (igual que ayer).
- Conteo de sesiones: idéntico a ayer — sin regresiones.

## Decisiones aprobadas hoy por dirección

Dirección ha autorizado las 4 decisiones del informe del 22-abr:

1. **Reemplazo del dispositivo del 11.11** — aprobado. Solicitud formal a
   Cosigein redactada en `../direccion/2026-04-23-solicitud-cosigein.pdf`.
2. **Regeneración del reporte organizacional** (histórico completo con
   corroboración GPS) — aprobada. PDF en
   `../cliente/2026-04-historico/` listo para envío con carta de
   acompañamiento.
3. **Metodología de corroboración GPS como estándar permanente** —
   aprobada. ADR-0018 pasa de "Propuesto" a "Aceptado".
4. **Comunicación al cliente con transparencia total** (explicando el
   fallo del dispositivo y la metodología nueva) — aprobada. Carta
   redactada en `../cliente/2026-04-historico/carta-cliente.pdf`
   pendiente de firma antes de envío.

## Acciones externas pendientes tras las aprobaciones

- **Enviar a Cosigein** la solicitud de reemplazo + diagnóstico +
  protocolo de verificación + revisión in-situ de cableado CAN.
- **Enviar al cliente** el PDF del histórico acompañado de la carta.
- Dispositivo 41.11: sigue caído 36 días — incluido en la solicitud a
  Cosigein.

## Infraestructura

- Servidor operativo: 2 GB de memoria asignados, 172 MB en uso (8 % del
  límite), 0 reinicios inesperados. Uptime 16 h 48 min tras arranque
  automático de ayer 14:59 (hora local).
- Base de datos y Redis saludables.
- Tabla `stability_event_corroboration`: se han detectado **54 eventos
  nuevos** del 11.11 insertados en las últimas 24 h (con fechas históricas
  — reprocesamiento de archivos existentes, no captura nueva). Para
  mantener los reportes consistentes, se ha re-ejecutado el recálculo de
  corroboración y la tabla ha pasado de 3.880 a **3.885 identificadores**
  (se aportaron 5 corroborados sobre los 54 nuevos). Los porcentajes por
  vehículo se mantienen prácticamente iguales (11.11 39,7 % → 39,5 %; el
  resto sin variación).
- Esta observación valida la necesidad del proceso automático de
  corroboración continua (pendiente, documentado en el ADR-0018 como
  mantenimiento futuro).
