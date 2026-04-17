# Revisión diaria de datos por vehículo — 2026-04-16

**Organización:** CMadrid | **Periodo:** 01/10/2025 – 01/03/2026 | **Entorno:** Producción

## Resumen

| Vehículo | Subida | Tamaño | Estabilidad | Eventos | GPS | Rotativo | CAN | Estado |
|----------|:------:|:------:|:-----------:|:-------:|:---:|:--------:|:---:|:------:|
| 11.11 | OK | 188 arch. | 5,282 ev | 187/172 fechas | 55% cob. | OK | 143 arch. | REVISAR |
| 41.11 | OK | — | 191 ev | 187/139 fechas | — | — | — | ERROR |
| 11.30 | OK | — | 570 ev | 62/133 fechas | — | — | — | REVISAR |
| 41.21 | OK | — | 48 ev | 155/27 fechas | — | — | — | ERROR |
| 41.30 | — | — | 0 | Sin actividad | — | — | — | — |
| 11.21 | — | — | 0 | Sin sesiones | — | — | — | — |

**Columna Eventos:** fechas en archivos raw / fechas con sesión en BD. Diferencia = días NO ingiridos.

## Incidencias y acciones

| # | Vehículo | Incidencia | Acción |
|---|----------|-----------|--------|
| 1 | 41.21 | 130/155 días sin ingerir (84%) | Reingesta completa pendiente |
| 2 | 41.11 | 59/187 días sin ingerir (32%) | Reingesta completa pendiente |
| 3 | 11.30 | 20 fechas raw sin sesión; BD tiene más días que archivos (investigar) | Reingesta + investigar origen |
| 4 | 11.11 | 15/187 días sin ingerir (8%). Eventos regenerados hoy: 436→5,282 | Reingerir 15 días faltantes |
| 5 | Todos | Violaciones velocidad con límite 0 km/h aparecían en PDF | CERRADO — filtro deployado |
| 6 | Todos | Tipos evento truncados/ilegibles en PDF | CERRADO — humanización deployada |
| 7 | Infra | Local y VPS con 0 sesiones en común (BDs independientes) | Requiere rsync + reingesta |
