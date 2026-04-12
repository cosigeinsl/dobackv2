# AUDIT-v12-FULL — Findings (Post-Judgment Day)

**Fecha:** 2026-04-12  
**Agentes:** T1-T8, S1-S3  
**Judgment Day:** Ejecutado — 3 FALSE POSITIVES eliminados, 5 severidades ajustadas  
**Baseline:** v11-FULL (2026-04-05, commit `91e684ae`)

---

## Resumen Post-Judgment Day

| Severidad | Pre-JD | Post-JD | Fixed Sprint 1 | **Open** |
|-----------|:------:|:------:|:------:|:------:|
| CRITICAL | 8 | 5 | 4 | **1** |
| HIGH | 14 | 10 | 0 | **10** |
| MEDIUM | 10 | 12 | 0 | **12** |
| LOW | 6 | 7 | 0 | **7** |
| FALSE POSITIVE | 0 | 3 | — | — |

---

## CRITICAL — 1 Open

### FINDING-OPS-1: Sin backup automático de BD
**Severity:** CRITICAL | **Domain:** operations | **Action:** FIX  
**Status:** OPEN  
**Files:** `scripts/backup/backup-bbdd-en-vps.sh`

**Qué está mal:** Script de backup es manual, sin cron, sin offsite. 34M mediciones sin protección contra fallo de disco.

**Impacto de negocio:** Pérdida total e irrecuperable de 6 meses de telemetría vehicular de Bomberos de Madrid.

**Solución:** Cron diario + pg_dump comprimido + copia a almacenamiento externo (S3, GCS, o segundo VPS).

**Verificación:** `crontab -l` en VPS muestra job de backup + verificar que el último dump tiene < 24h.

---

## CRITICAL — 4 Fixed (Sprint 1)

### FINDING-SEC-1: Puerto 9998 expuesto 0.0.0.0 ~~CRITICAL~~ → CLOSED
**Fix:** `docker-compose.yml` — `127.0.0.1:9998:9998`  
**Commit:** `0ec8af16`

### FINDING-SEC-2: Refresh token bypassa blocklist de logout ~~CRITICAL~~ → CLOSED
**Fix:** `AuthService.ts` — agregado `TokenBlocklistService.isUserBlocked` en `refreshToken()`  
**Commit:** `0ec8af16`

### FINDING-SEC-3: Path traversal en vehicleId ~~CRITICAL~~ → CLOSED
**Fix:** `vehicleDataController.ts` — regex validation + containment check `startsWith(UPLOADS_DIR)`  
**Commit:** `0ec8af16`

### FINDING-DATA-1: Doble normalización SI invierte severidad ~~CRITICAL~~ → CLOSED
**Fix:** `UnifiedMetricsService.ts` — eliminada re-escalación de valores < 0.2, solo clamp a [0,1]  
**Commit:** `0ec8af16`

---

## HIGH — 10 Open

### FINDING-SEC-4: SQL injection arquitectural en TelemetryService
**Severity:** HIGH (reducido desde CRITICAL por Judgment Day) | **Domain:** security | **Action:** REFACTOR  
**Files:** `services/TelemetryService.ts:21-22`

Hoy los callers usan parámetros posicionales, pero el contrato `whereClause: string` permite que cualquier caller futuro inyecte SQL. Riesgo arquitectural, no explotable hoy.

### FINDING-ARCH-1: 20+ async route handlers sin try/catch (Express 4)
**Severity:** HIGH | **Domain:** architecture | **Action:** REFACTOR  
**Files:** `routes/*.ts` (~803 handlers, Express 4 no atrapa async rejections)

### FINDING-ARCH-2: 10 god files (1,438-2,287 líneas)
**Severity:** HIGH | **Domain:** architecture | **Action:** DESIGN  
**Files:** speedAnalyzer.ts (2,287L), PDFExportService.ts (2,246L), FormacionReportService.ts (2,102L), EventDetectorWithGPS.ts (1,912L), ReportsController.ts (1,895L)

### FINDING-ARCH-3: 169 `as any` destruyen type safety
**Severity:** HIGH | **Domain:** architecture | **Action:** REFACTOR  
**Files:** Concentrado en test mocks (37 hits en un solo test file)

### FINDING-ARCH-4: 15 servicios huérfanos (dead code)
**Severity:** HIGH | **Domain:** architecture | **Action:** FIX  
**Files:** BackupRecoveryService.ts, DatabaseOptimizationService.ts, DocumentService.ts, emergencyDetector.ts, etc.

### FINDING-DATA-2: SpeedLimitCorrectionService altera límites válidos
**Severity:** HIGH | **Domain:** data-integrity | **Action:** FIX  
**Files:** `services/SpeedLimitCorrectionService.ts:26-48`  
60 km/h → 50, 110 km/h → 120, 40 km/h → 50. Sin bypass para datos OSM de alta confianza.

### FINDING-DATA-3: 295/308 POST/PUT sin validación de body (Zod/Joi)
**Severity:** HIGH | **Domain:** security | **Action:** REFACTOR  
**Files:** `routes/*.ts`, `controllers/*.ts` — solo 13 de 308 mutation endpoints usan `validateBody`

### FINDING-SEC-5: GLOBAL_ADMIN sin org → req.orgId=undefined → queries sin scope
**Severity:** HIGH | **Domain:** multi-tenant | **Action:** FIX  
**Status:** PARTIALLY FIXED — ahora honra x-organization-id, pero sigue permitiendo undefined para listing endpoints  
**Files:** `middleware/requireOrg.ts:68-80`

### FINDING-TRAIN-1: Training sessions contaminan KPIs de flota
**Severity:** HIGH (reducido desde CRITICAL — FIXED)  
**Status:** CLOSED  
**Fix:** `AdvancedKPICalculationService.ts:230` — `type: { not: 'TRAINING' }`  
**Commit:** `98aecda2`

### FINDING-OPS-2: Prisma schema — 180 relations, 0 onDelete explícitos
**Severity:** HIGH | **Domain:** data-integrity | **Action:** REFACTOR  
**Files:** `prisma/schema.prisma` — defaults to RESTRICT, orphaned records on delete

---

## MEDIUM — 12 Open

| # | ID | Domain | Hallazgo |
|---|-----|--------|----------|
| 1 | M-DATA-1 | data-integrity | Timestamp interpolation drift en parser (marker perdido = error ilimitado) |
| 2 | M-DATA-2 | data-integrity | Temporal Correlator puede asignar mismo GPS a dos sesiones |
| 3 | M-DATA-3 | architecture | Dos detectores de eventos activos (StabilityEventService + EventDetectorWithGPS) |
| 4 | M-DATA-4 | operations | Sin monitoring de completitud/anomalías del pipeline |
| 5 | M-PERF-1 | performance | N+1 queries en IngestionProcessor (3× findFirst por archivo) |
| 6 | M-ARCH-1 | architecture | Error handler no atrapa Prisma errors ni unhandledRejection |
| 7 | M-TEST-1 | operations | 12.7% test coverage en services |
| 8 | M-OPS-1 | operations | SSL renovación manual sin monitoreo |
| 9 | M-OPS-2 | operations | Sin APM/error tracking (no Sentry, no Datadog) |
| 10 | M-OPS-3 | operations | Tests integración + PLASMA deshabilitados en CI |
| 11 | M-SEC-1 | security | CSRF exempt list incluye /api/auth/ completo (logout sin CSRF) |
| 12 | M-TRAIN-1 | data-integrity | 3 FKs Session→TrainingUser sin onDelete → constraint errors |

---

## LOW — 7 Open

| # | Domain | Hallazgo |
|---|--------|----------|
| 1 | architecture | auditTrailController (training) implementado pero sin ruta registrada |
| 2 | architecture | WebfleetDriverResolver lanza throw incondicional |
| 3 | architecture | Legacy /formacion coexiste con training nuevo (paralelo) |
| 4 | performance | Nominatim reverse-geocoding sin circuit breaker en reports |
| 5 | architecture | Chromium + Python + pandas en imagen backend (attack surface) |
| 6 | operations | Node.js 20 actions deprecated en GitHub Actions (junio 2026) |
| 7 | data-integrity | Speed violations orgId — FK chain enforce pero no explicit filter |

---

## FALSE POSITIVES (eliminados por Judgment Day)

| Original | Veredicto | Razón |
|----------|-----------|-------|
| geofences.ts "sin auth" | FALSE POSITIVE | `router.use(authenticate)` en línea 32 del mismo archivo |
| upload-simple.ts "sin auth" | FALSE POSITIVE | Parent `upload.routes.ts` tiene `router.use(authenticate)` en línea 23 |
| .env secrets en repo | FALSE POSITIVE | `.env` no trackeado en git (`git ls-files .env` = vacío) |

---

*Findings validados por Judgment Day: 2026-04-12*  
*3 FALSE POSITIVES eliminados, 5 severidades ajustadas*
