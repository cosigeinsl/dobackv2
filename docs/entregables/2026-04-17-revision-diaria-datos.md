# Revisión diaria de datos por vehículo — 2026-04-17

**Organización:** CMadrid | **Entorno:** Producción + Local | **Estado:** REINGESTA EN CURSO

## Resumen

| Vehículo | Subida | Estabilidad | GPS | Rotativo | CAN | Estado |
|----------|:------:|:-----------:|:---:|:--------:|:---:|:------:|
| 11.11 (DOBACK024) | 188 arch. | Reingiriendo | Reingiriendo | OK | 143 arch. | REINGESTA |
| 41.11 (DOBACK027) | 187 arch. | Reingiriendo | Reingiriendo | OK | — | REINGESTA |
| 11.30 (DOBACK023) | 62 arch. | Reingiriendo | Reingiriendo | OK | — | REINGESTA |
| 41.21 (DOBACK028) | 155 arch. | 14 sesiones VPS | Reingiriendo | OK | 127 arch. | REINGESTA |
| 41.30 | — | — | — | — | — | Sin actividad |
| 11.21 | — | — | — | — | — | Sin actividad |

## Incidencias y acciones

| # | Incidencia | Acción | Estado |
|---|-----------|--------|--------|
| 1 | OOM en ingesta VPS (512 MB) | Docker memory 512→4GB, Node heap 3GB | RESUELTO |
| 2 | Redis lock bloquea ingesta | Script con force-clear integrado | RESUELTO |
| 3 | 129 archivos con permisos FTP 600 | chmod o+r ejecutado | RESUELTO |
| 4 | 52 archivos huérfanos en datos_doback | Consolidados a datosDoback/doback025 | RESUELTO |
| 5 | Reingesta VPS y Local | 1,782 jobs VPS + Local en paralelo | EN CURSO |
| 6 | Post-procesamiento pendiente | Esperar fin de ingesta | PENDIENTE |
| 7 | Revertir docker memory a 2GB | Después de ingesta completada | PENDIENTE |
