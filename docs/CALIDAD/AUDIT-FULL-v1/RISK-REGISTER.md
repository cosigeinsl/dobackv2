# Risk Register — Full Audit v1

**Ciclo:** FULL-v1 | **Fecha:** 2026-04-03

## Riesgos Aceptados

### RISK-1: TypeScript strict:false (898 archivos backend)
**Severity original:** MEDIUM
**Domain:** architecture
**Razón de aceptación:** Migración de meses, ~1151 `:any` en 215 archivos. Los paths críticos (auth, KPI calculators, stability) YA son type-safe (0 `:any`).
**Condiciones de re-apertura:** Si se introduce un bug de tipo en un path crítico que `strict:true` habría atrapado.
**Mitigación parcial:** ESLint `@typescript-eslint/no-explicit-any` como warn. Paths críticos verificados clean.
**Owner:** Antonio
**Fecha:** 2026-04-03

### RISK-2: Test coverage 0% en ingestion pipeline
**Severity original:** HIGH
**Domain:** operations
**Razón de aceptación:** Pipeline estable en producción. Playwright E2E cubre happy path. Jest integration tests (PLASMA) cubren stability calculations.
**Condiciones de re-apertura:** Si un bug de ingestion llega a producción que unit tests habrían atrapado.
**Mitigación parcial:** PLASMA integration tests contra DB real. `SessionProcessingReport` persiste métricas de cada ingestion.
**Owner:** Antonio
**Fecha:** 2026-04-03

### RISK-3: QualityReport orphaned Prisma model
**Severity original:** LOW
**Domain:** architecture
**Razón de aceptación:** Zero runtime impact. Table exists but no reads/writes.
**Condiciones de re-apertura:** Si se decide implementar quality reporting feature.
**Mitigación parcial:** Ninguna necesaria.
**Owner:** Antonio
**Fecha:** 2026-04-03

### RISK-4: Database backup strategy manual
**Severity original:** LOW
**Domain:** operations
**Razón de aceptación:** Scripts existen y funcionan. Automatización requiere infra work (crontab en VPS, S3 bucket).
**Condiciones de re-apertura:** Si el sistema escala a más de 5 organizaciones o si hay un incidente de pérdida de datos.
**Mitigación parcial:** Scripts en `scripts/backup/`. Backups manuales recientes en repo root.
**Owner:** Antonio
**Fecha:** 2026-04-03

## Historial

| Fecha | Acción | Finding | Detalle |
|-------|--------|---------|---------|
| 2026-04-03 | Heredado | B1 Risk Register | TypeScript strict:false, God Objects, CI gates, test coverage, ProtectedRoute duplicados |
| 2026-04-03 | Creado | FULL-v1 | Risk Register inicializado para ciclo Full Audit v1 |
| 2026-04-03 | Cerrado | God Objects (IngestionService, ReportsController) | Reclasificado como T2-01 (route god files) — diferente scope |
| 2026-04-03 | Cerrado | CI gates decorativos | Parcialmente resuelto: backend tests SÍ bloquean. T5-01 abierto para PLASMA. |
| 2026-04-03 | Cerrado | ProtectedRoute duplicados | Cubierto por T6-07. En Sprint 1. |
