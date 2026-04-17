# Informe semanal de actividad y estado — W16

**Semana:** 15–17 abril 2026 | **Responsable:** Antonio Hermoso

## Trabajo realizado

- Auditoría v14 Sprint 1+2: 30/70 findings cerrados, 12,792 líneas dead code borradas (PR #195)
- Auditoría forense PDF CMadrid: 7 hallazgos, 6 cerrados, 3 deploys a producción
- Análisis inicial de pérdida de datos RETRACTADO — mapeo de identifiers correcto (41.21→DOBACK023, 62 fechas raw), reingesta completa lanzada para baseline limpia
- Reingesta desde 0 en VPS (1,782 jobs) y Local en paralelo
- dobackhums.com actualizada: Flask + gunicorn + SSL (formación, manuales, chat IA)
- Panel admin arreglado: Dialogs crear/editar usuario/vehículo + ruta protegida
- Página pruebas HUMS interactiva creada (/test-checklist, 11 secciones)
- Training module auditado (43 endpoints, pendientes: Weetfleet, live tracking, certificados)
- 8 tarjetas Trello actualizadas con estado real verificado contra código
- docs/fundamentos/ creada como estándar interno (35 archivos, ADRs, checklist)
- 25+ commits, CI/deploy pipeline funcional

## Incidencias

| Incidencia | Sev | Estado |
|-----------|-----|--------|
| Análisis inicial pérdida datos 41.21 — RETRACTADO (mapeo identifier correcto; reingesta lanzada para baseline limpia) | RETRACTADO | CERRADO |
| OOM en ingesta VPS (container 512 MB) | HIGH | RESUELTO (4 GB temp) |
| BDs local/VPS divergentes (0 sesiones en común) | HIGH | EN CIERRE (reingesta) |
| Dialogs admin rotos (crear/editar usuario) | MEDIUM | RESUELTO |
| Falsos positivos velocidad en PDF | CRITICAL | CERRADO (deployed) |

## Plan de trabajo (W17)

- Completar reingesta + post-procesamiento + verificación cruzada VPS↔Local
- Generar PDF final con 100% datos y validar
- Automatizar entregables (cron + Trello API)
- Implementar health check diario de datos (alertar si archivos raw > sesiones BD)
- Reunión Training: definir prioridades (Weetfleet, certificados, live tracking)
