# Auditoría Completa — DobackSoft V3

**Fecha:** 2026-04-05
**Método:** 6 agentes paralelos (TypeScript, Seguridad, Multi-tenant, Prisma/DB, Frontend, Docker/Infra)
**Herramienta:** Claude Code (Opus 4.6)

---

## 1. TypeScript & Compilación

| Métrica | Backend | Frontend |
|---------|---------|----------|
| Compilación | **FALLA** — 151 errores | **FALLA** — 5 errores (faltan `@types/*`) |
| `: any` | 153 en 39 archivos | 1 (limpio) |
| `@ts-ignore` | 30 en 12 archivos | 0 |
| `@ts-nocheck` | 1 (`reportController.ts`) | 0 |

**Hallazgo crítico:** `backend/src/controllers/ReportsController.ts` tiene un error estructural desde la línea ~1074 que genera los 151 errores. Bloquea el DoD (`tsc --noEmit`).

**`@ts-ignore` concentrados en:** `reportBuilder.ts`, `chartGenerator.ts`, `tileStaticMap.ts`, `mapbox.ts`, `tileComposer.ts`, `StabilityExportController.ts` (6), `keyCalculatorBackup.ts` (13).

---

## 2. Seguridad

| Severidad | Hallazgo | Ubicación |
|-----------|----------|-----------|
| **MEDIUM** | Password hardcoded `admin123` en archivo no-test del frontend | `frontend/src/test-auth.ts:12` |
| **MEDIUM** | API key + password débil hardcoded en script | `backend/src/scripts/create-dev-organization.ts:15-18` |
| **MEDIUM** | CSRF secret cae a `JWT_SECRET` (single point of failure) | `backend/src/middleware/csrf.ts:22` |
| **LOW** | CORS advierte pero no bloquea localhost origins en producción | `backend/src/config/env.ts:342` |
| **LOW** | `'unsafe-inline'` en CSP styleSrc | `backend/src/middleware/security.ts:11` |
| **LOW** | 35+ usos de `$queryRawUnsafe`/`$executeRawUnsafe` (parametrizados, pero patrón frágil) | Múltiples archivos |

**Positivo:**
- No hay `.env` comiteados en git
- `JWT_SECRET` se obtiene de env y lanza error si falta (`auth.ts:59-60`)
- Helmet bien configurado (HSTS, CSP, noSniff, X-XSS-Protection)
- Rate limiting completo y nunca deshabilitado (ni en dev)
- CSRF implementado con Double Submit Cookie (`csrf-csrf`)
- Zero `dangerouslySetInnerHTML` en frontend

---

## 3. Multi-Tenant

| Categoría | Estado |
|-----------|--------|
| `req.query/body.organizationId` en lógica de negocio | **PASS** — sin violaciones |
| Legacy `requireAuth` | **PASS** — totalmente migrado |
| Rutas sin `requireOrg` interno | **8 archivos** — mitigados por module wrappers |
| Queries Prisma sin `organizationId` | **5 instancias** de riesgo |

### Rutas sin `requireOrg` interno

| Archivo | Mitigación |
|---------|------------|
| `routes/event.ts` | Cubierto por `modules/events.routes.ts` |
| `routes/emergencyReports.ts` | Cubierto por `modules/reports.routes.ts` |
| `routes/emergencyDashboard.ts` | Cubierto por `modules/dashboard.routes.ts` |
| `routes/intelligentAlerts.ts` | Cubierto por `modules/operations.routes.ts` |
| `routes/smartProcessing.ts` | **SIN COBERTURA** — no montado en ningún module wrapper |
| `routes/independentUpload.ts` | Cubierto por `modules/upload.routes.ts` |
| `routes/upload-simple.ts` | Cubierto por `modules/upload.routes.ts` (deprecated) |
| `routes/systemStatus.ts` | Cubierto por `modules/system.routes.ts` |

### Queries Prisma sin filtro `organizationId`

| Archivo | Línea(s) | Riesgo |
|---------|----------|--------|
| `emergencyDashboard.ts` | 27 | **ALTO** — `getAllVehicles(forceRefresh)` sin orgId → fuga cross-org |
| `TelemetryController.ts` | 157 | Session por vehicleId sin org (check previo, patrón frágil) |
| `TelemetryController.ts` | 399-402 | Session por vehicleId sin org |
| `TelemetryController.ts` | 426-429 | Session por vehicleId sin org |
| `IngestionController.ts` | 277-282 | Sessions por vehicleIds (indirectamente safe) |

---

## 4. Prisma / Base de Datos

### 4.1 Relaciones sin `onDelete` (42 relaciones)

Prisma defaultea a `Restrict`, lo que causa errores runtime al intentar borrar entidades padre. Modelos afectados incluyen: `AdvancedVehicleKPI`, `ArchivoSubido`, `Evidence`, `EjecucionEvento`, `Event`, `Geofence`, `GeofenceEvent`, `GpsMeasurement`, `InformeGenerado`, `IngestionJob`, `LogAuditoria`, `MaintenanceRecord`, `Notification`, `OrganizationConfig`, `Park`, `ParkKPI`, `RealtimePosition`, `Report`, `RotativoMeasurement`, `Session`, `SessionUploadLog`, `StabilityMeasurement`, `SugerenciaIA`, `UserConfig`, `Vehicle`, `VehicleConfiguration`, `VehicleKPI`, `Zone`, `ZoneAudit`, `daily_kpi`, `SpeedViolation`, `stability_events`.

### 4.2 Índices faltantes

| Modelo | Campo FK | Impacto |
|--------|----------|---------|
| `Vehicle` | `organizationId` (standalone) | **ALTO** — solo tiene composite `[identifier, organizationId]` |
| `conductor_exercises` | `conductor_id` | Medio |
| `AIUsageLog` | `userId` | Bajo |
| `EventSnapshot` | `lensId`, `triggeredBy` | Bajo |

### 4.3 Modelos sin `organizationId` (multi-tenant gap)

`CanMeasurement`, `LogAuditoria`, `MaintenanceRecord`, `MaintenanceSchedule`, `Notification`, `ParkKPI`, `QualityReport`, `RealtimePosition`, `VehicleConfiguration`, `VehicleKPI`, `ZoneAudit`, `conductor_badges`, `conductor_progress`, `SessionEvaluation`.

**Prioridad máxima:** `VehicleKPI` y `RealtimePosition` — tablas de alta frecuencia que siempre necesitan scoping por org.

### 4.4 Patrones N+1 (12+ instancias)

| Archivo | Línea | Patrón |
|---------|-------|--------|
| `AlertService.ts` | 114-115 | `prisma.vehicle.findMany()` por org en loop |
| `AlertService.ts` | 392-394 | `prisma.notification.findFirst()` por manager en loop |
| `AlertService.ts` | 733-734 | `prisma.notification.create()` por manager en loop |
| `FormacionReportService.ts` | 266-267 | `prisma.session.findFirst()` por sessionId en loop |
| `RealTimeGPSServiceV2.ts` | 203-207 | `prisma.vehicle.findMany()` por org en loop |
| `IngestionService.ts` | 143-146 | `prisma.organization.findUnique()` por org en loop |
| `IngestionService.ts` | 450-451 | `prisma.ingestionJob.findUnique()` por org en loop |
| `IngestionService.ts` | 1994-1997 | `prisma.$queryRaw` por session en loop |
| `IngestionService.ts` | 2547-2550 | `prisma.$queryRaw` por session en loop |
| `TemporalCorrelationService.ts` | 65-67 | 3x `prisma.*.count()` por sesión en loop |
| `OverspeedProcessorService.ts` | 149-150 | `prisma.$queryRaw` por radio en loop |
| `PredictiveAlertEngine.ts` | 88-90 | `prisma.vehicle.findUnique()` por pattern en loop |

### 4.5 Raw SQL

- **75+ llamadas** `$queryRaw`/`$executeRaw` en total
- **20+ llamadas** `$queryRawUnsafe`/`$executeRawUnsafe` — concentradas en `DatabaseOptimizationService`, `DatabaseService`, `LocalSpeedLimitService`, `fleetmind/IndexingService`, `fleetmind/RetrievalService`, `TelemetryV2Controller`, `speedAnalyzer`
- Raw SQL justificado para PostGIS, vectores y aggregations complejas

### 4.6 Schema drift

- 41 archivos de migración. Última: `20260405000000_vehicle_kpi_unique_vehicleid_date`
- `prisma migrate status` no ejecuta por config rota en `prisma.config.ts`

---

## 5. Frontend

| Severidad | Hallazgo | Ubicación |
|-----------|----------|-----------|
| **HIGH** | WebSocket URL hardcoded a `localhost:8080` | `frontend/src/services/telemetryService.ts:17` |
| **MEDIUM** | ~50+ IconButton sin `aria-label` | `Navigation.tsx`, `Sidebar.tsx` y otros |
| **MEDIUM** | `console.error` en producción (3 instancias) | `AdminOperationsPanel.tsx` |
| **LOW** | 4 librerías de iconos (MUI, Heroicons, Lucide, react-icons) | Bundle bloat |
| **LOW** | 2 librerías de formularios (react-hook-form + Formik) | 4 archivos con Formik |
| **LOW** | Posible memory leak: setTimeout/setInterval sin cleanup | `LoginFormacion.tsx` |

**Positivo:**
- ErrorBoundary global + domain-specific (DashboardErrorBoundary, EventDetailsErrorBoundary)
- Zustand bien scoped (4 stores: alert, commandCenter, stability, telemetry)
- Zero Redux — migración completa
- React Context apropiado (Auth, Theme, Filters, etc.)
- `ScreenReaderAnnouncer` implementado en componentes clave

---

## 6. Docker & Infraestructura

| Severidad | Hallazgo | Ubicación |
|-----------|----------|-----------|
| **HIGH** | `JWT_SECRET`/`JWT_REFRESH_SECRET` sin guard `?` en compose | `docker-compose.yml` |
| **HIGH** | `npx tsc \|\| true` ignora errores de compilación | `backend/Dockerfile.prod`, `Dockerfile.dev` |
| **MEDIUM** | Backend/frontend en `0.0.0.0` (debería ser `127.0.0.1` tras reverse proxy) | `docker-compose.yml` |
| **MEDIUM** | Frontend Dockerfile corre como root (nginx) | `frontend/Dockerfile.prod` |
| **MEDIUM** | Credenciales PostgreSQL default `postgres:postgres` | `docker-compose.yml` |
| **LOW** | Sin resource limits en db y redis | `docker-compose.yml` |
| **LOW** | Root Dockerfile legacy (Node 18, puerto 3000, root) | `Dockerfile` raíz |
| **LOW** | Python 3.8 EOL en config Dockerfile | `config/Dockerfile` |
| **LOW** | Sin `frontend/.dockerignore` | Build context puede incluir archivos innecesarios |

**Positivo:**
- Health checks en todos los servicios de producción
- CI/CD bien estructurado (CI gate antes de deploy, concurrency control)
- Backend Dockerfiles usan multi-stage build, non-root user, `dumb-init`
- `.dockerignore` raíz completo
- Puertos correctos: backend=9998, frontend=5174

---

## Resumen Ejecutivo — Top 10 Prioridades

| # | Severidad | Issue | Impacto |
|---|-----------|-------|---------|
| 1 | **CRITICAL** | `ReportsController.ts` roto (~línea 1074) → 151 errores tsc | Bloquea DoD y compilación |
| 2 | **CRITICAL** | 42 relaciones Prisma sin `onDelete` | Fallos runtime al borrar entidades |
| 3 | **HIGH** | `emergencyDashboard.ts` devuelve vehículos cross-org | Fuga de datos multi-tenant |
| 4 | **HIGH** | JWT secrets sin guard en docker-compose.yml | Backend puede arrancar inseguro |
| 5 | **HIGH** | `tsc \|\| true` en Dockerfiles ignora errores | Imágenes con código roto en producción |
| 6 | **HIGH** | 12+ patrones N+1 en servicios backend | Degradación de rendimiento |
| 7 | **HIGH** | WebSocket hardcoded a `localhost:8080` en frontend | Telemetría rota en producción |
| 8 | **MEDIUM** | 8 rutas sin `requireOrg` interno (defensa en profundidad) | Riesgo si se remontan independientemente |
| 9 | **MEDIUM** | 14 modelos sin `organizationId` directo | Queries ineficientes + riesgo de fuga |
| 10 | **MEDIUM** | Frontend Dockerfile corre como root | Superficie de ataque innecesaria |
