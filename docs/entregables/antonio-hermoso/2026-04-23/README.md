# Entregables — Antonio Hermoso · 2026-04-23

Paquete conforme a la **Norma de Trabajo y Entregables** del proyecto DobackSoft V3.

## Entregables del paquete

Entregables en formato **PDF** (forma oficial para envío y firma) y **Markdown**
(fuente editable). El PDF se genera desde el MD con
`scripts/entregables/md-to-pdf.mjs` y debe acompañar a todo paquete a partir de
esta fecha.

| Formato oficial | Fuente editable | Corresponde a | Plazo norma |
|-----------------|-----------------|---------------|-------------|
| [`diario-revision-datos.pdf`](diario-revision-datos.pdf) | `diario-revision-datos.md` | **E1** — Revisión diaria por vehículo | Antes de 13:00 h · actualizado a 14:40 h |
| [`informe-semanal-W17.pdf`](informe-semanal-W17.pdf) | `informe-semanal-W17.md` | **E2** — Informe semanal W17 | Normalmente viernes; adelantado este ciclo |
| [`historico-consolidado.pdf`](historico-consolidado.pdf) | `historico-consolidado.md` | **Histórico** (fuera de norma) — 7 meses CMadrid | Bajo petición |

## Gestión según norma (§3)

- [x] Organizado y accesible — ruta del trabajador.
- [x] Registrado y actualizado en Trello — comentarios posteados en **Entregables Diarios (E1)** y **Entregables Semanales (E2)**.
- [N/A] Carpeta compartida externa — confirmado con dirección: no existe Drive/Dropbox; el repositorio es la fuente de verdad única.

## Evidencia recopilada hoy

Dos cortes, con datos distintos:

- **Corte 08:50 (inicial).** Backend saludable, 2 GB de memoria. 0 archivos
  subidos en toda la mañana por los 4 vehículos. Sesiones acumuladas idénticas
  a ayer. Diagnóstico: los archivos CAN aparentes de ayer (22-abr) eran
  cabeceras vacías + ficheros retenidos de nov/dic 2025 — no hubo captura real.
- **Corte 14:40 (actualizado).** **5 archivos CAN subidos entre las 10:00 y las
  11:30**: 41.21 (2), 11.11 (1), 11.30 (2). **13 sesiones nuevas en la base de
  datos en las últimas 24 h**: 9 del 11.11 con fechas 21-22 abril (6 con
  eventos reales), 1 del 41.21, 2 del 41.11 con fechas del 30-sep-2025
  (sincronización tardía, no actividad nueva), 1 del dispositivo interno.
- Eventos de estabilidad acumulados (todos los vehículos CMadrid): 10.044.
- Confirmadas por GPS: 3.902 (39 %).

Consultas directas en el servidor: `ssh dobacksoft-vps` + `docker exec
dobacksoft-db` contra tablas `Vehicle`, `Session`, `stability_events`,
`stability_event_corroboration`, `AdvancedVehicleKPI`.

## Cambios verificables respecto al día de ayer (22-abr)

- **Mejora:** 41.21 recupera el CAN hoy (tras 2 días sin subir).
- **Mejora parcial:** 11.11 genera 9 sesiones nuevas con datos recientes y
  eventos reales — el vehículo está operando aunque el fichero de estabilidad
  no se actualice.
- **Sin cambio:** 11.30 sigue igual en los canales reales; 41.11 sigue
  totalmente caído (36 días).
- Los 4 archivos CAN de ayer eran cabecera vacía + sincronización tardía, tal
  como se diagnosticó esta mañana.

## Decisiones aprobadas hoy por dirección (informadas ayer)

1. Reemplazo del dispositivo 11.11 — aprobado.
2. Regeneración del reporte organizacional al cliente con la metodología nueva — aprobada.
3. Metodología de confirmación GPS como estándar permanente — aprobada (ADR-0018 aceptado).
4. Comunicación al cliente con transparencia total — aprobada (carta pendiente firma).

## Otros entregables referenciados (no son de norma §2)

- [`../direccion/`](../direccion/) — informes entregados a dirección durante la semana.
- [`../cliente/2026-04-historico/CMadrid-Historico-Sep2025-Abr2026.pdf`](../cliente/2026-04-historico/CMadrid-Historico-Sep2025-Abr2026.pdf) — reporte histórico cliente (7 meses) con confirmación GPS. Pendiente firma para envío.
- [`../cliente/2026-03/CMadrid-Marzo-2026.pdf`](../cliente/2026-03/CMadrid-Marzo-2026.pdf) — reporte mensual marzo 2026.
