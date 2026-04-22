# Revisión diaria de datos — 2026-04-22 (miércoles, W17)

**Responsable:** Antonio Hermoso · **Organización:** CMadrid · **Hora de corte:** 12:30 h

## Estado por vehículo y tipo de dato

| Vehículo | Tipo | Último dato | Estado | Problema | Origen | Acción |
|----------|------|-------------|:------:|----------|--------|--------|
| 11.11 (DOBACK024) | Estabilidad | 26-mar 10:56 | Error | 28 días sin subir | Dispositivo | Pendiente reemplazo (autorización dirección). Informe detallado entregado hoy. |
| 11.11 | GPS | 25-mar 15:11 | Error | 28 días sin subir | Dispositivo | Misma caja que estabilidad, reemplazar conjunta. |
| 11.11 | Rotativo | 25-mar 15:11 | Error | 28 días sin subir | Dispositivo | Idem. |
| 11.11 | CAN | **22-abr 12:56** | **OK** | — | Dispositivo | **Reactivado hoy** (ayer 0 archivos, hoy 2). |
| 11.30 (DOBACK027) | Estabilidad | 26-mar 10:56 | Error | 28 días sin subir | Dispositivo | Mismo patrón — pendiente respuesta Cosigein. |
| 11.30 | GPS | 25-mar 12:35 | Error | 28 días sin subir | Dispositivo | Idem. |
| 11.30 | Rotativo | 25-mar 12:35 | Error | 28 días sin subir | Dispositivo | Idem. |
| 11.30 | CAN | **22-abr 10:24** | **OK** | — | Dispositivo | **Reactivado hoy** (ayer 0 archivos, hoy 2). |
| 41.21 (DOBACK023) | Estabilidad | 26-mar 08:15 | Error | 28 días sin subir | Dispositivo | Idem. |
| 41.21 | GPS | 26-mar 08:13 | Error | 28 días sin subir | Dispositivo | Idem. |
| 41.21 | Rotativo | 26-mar 08:13 | Error | 28 días sin subir | Dispositivo | Idem. |
| 41.21 | CAN | 21-abr 10:48 | Revisar | 0 archivos hoy | Dispositivo | Ayer subía, hoy no — vigilar en el E1 de mañana. |
| 41.11 (DOBACK028) | Estabilidad | 18-mar 13:11 | Error | 35 días sin subir | Dispositivo | Totalmente caído desde 18-mar — pendiente Cosigein. |
| 41.11 | GPS / Rotativo / CAN | 18-mar 13:11–12 | Error | 35 días sin subir | Dispositivo | Idem — el dispositivo entero, no sólo un canal. |

## Cambios verificables respecto al día de ayer (21-abr)

- **Mejora confirmada**: el CAN vuelve a subir en 11.11 (2 archivos) y 11.30 (2 archivos). Ayer los 4 vehículos estaban a 0 archivos todo el día.
- **41.21** pasa de subir CAN ayer a 0 archivos hoy — no está claro si es intermitente o si empieza a caer. Lo marco para vigilar mañana.
- **41.11** continúa sin ningún cambio (sigue totalmente caído desde 18-mar).
- Sesiones creadas en las últimas 24 h: **0** (consistente con que sólo entran CAN y no están generando nuevas sesiones).
- Conteo de sesiones acumuladas: 41.21 77→**79** (+2), 11.11 871→**875** (+4), 11.30 389=**389**, 41.11 568=**568**. Sin regresiones como la pérdida de 151 sesiones del lunes pasado.

## Trabajo técnico adicional cerrado hoy

Se cierra el ciclo de investigación sobre el ratio anómalo del 11.11 (4.340 incidencias de estabilidad vs 83 del 41.21, reportado por el cliente):

- Se han probado **seis métodos técnicos** para recuperar el histórico sin inventar datos. Los cinco primeros fallaron por motivos distintos (todos documentados). El **sexto — corroboración GPS — funciona**: filtra los eventos dejando sólo los confirmados por doble evidencia (sensor + GPS en ventana de ±2 segundos).
- Aplicado a todo el periodo con datos (29-sep-2025 → 22-abr-2026), los 4 vehículos quedan en el mismo rango de corroboración: 31,9 % – 50,4 %. El 11.11 queda al 39,7 % (dentro del rango de los sanos). Los eventos graves del 11.11 están corroborados al 78 %, igual que el resto de la flota (78-83 %). La metodología aplica de forma homogénea a los 4 vehículos, no trata al 11.11 distinto.
- Hay dos documentos entregados a dirección hoy: (1) informe del dispositivo 11.11 con 4 decisiones requeridas; (2) reporte organizacional histórico para el cliente con la nueva metodología aplicada.

## Incidencias / acciones externas aún sin respuesta

- Dispositivo 11.11: pendiente autorización de dirección para reemplazo y pendiente Cosigein para diagnóstico hardware + protocolo de verificación inicial.
- Dispositivo 41.11: pendiente Cosigein (totalmente caído, 35 días).
- Dispositivos 11.30 y 41.21: pendiente Cosigein para entender por qué estabilidad/GPS/rotativo siguen silenciados desde el 25-26 de marzo mientras que el CAN va recuperándose parcialmente.
- Metodología de corroboración GPS: pendiente autorización de dirección para formalizarla como estándar permanente (decisión 3 del informe 11.11).

## Infraestructura

- Servidor operativo: 2 GB de memoria asignados, 169 MB en uso (8 % del límite), 0 reinicios inesperados. Tras el arranque automático de esta mañana (10:10 UTC) lleva funcionando 2 h 18 min sin incidencias.
- Base de datos y Redis saludables. Tabla nueva `stability_event_corroboration` creada con 3.880 identificadores (evidencia de los eventos corroborados sobre el rango completo de datos).
