# AUDIT-v14-FULL — Findings

**Fecha:** 2026-04-16 | **Commit:** `3e7c6c73` | **Skill:** v11.0-INTEGRAL
**Judgment Day:** PASSED (0 false positives, 3 severity reductions)
**Total:** 1 CRITICAL, 15 HIGH, 32 MEDIUM, 22 LOW = **70 findings**

---

## CRITICAL (1)

### FINDING-T5-01: Docker mem_limits total 7GB en VPS de 2GB
**Severity:** CRITICAL | **Domain:** operations | **Action:** FIX | **Classification:** problema real
**Files:** `docker-compose.yml` (lines 35-36, 62, 116, 125, 175)
**Block:** B7

Valhalla `mem_limit: 4g` + backend `2g` + frontend `512m` + Redis `256m` + db-backup `256m` = ~7GB.
VPS tiene 2GB RAM. Docker mata procesos cuando exceden mem_limit. Root cause de OOM events en producción.

**Fix:** Reducir: Valhalla 1g, backend 512m, frontend 256m. Total < 2GB.
**Effort:** 30min (config change, zero code)

---

## HIGH (15)

### FINDING-T10-01: KPIsRepository.fetchSessions sin filtro TRAINING
**Severity:** HIGH (JD reduced from CRITICAL) | **Domain:** data-integrity | **Action:** FIX | **Classification:** problema real
**Files:** `backend/src/repositories/KPIsRepository.ts:86-114`
**Block:** B4

`fetchSessions()` — repositorio central de KPIs — no filtra `type: { not: 'TRAINING' }`.
Training sessions contaminan TODOS los KPIs del dashboard.

**Fix:** Add `type: { not: 'TRAINING' }` to where clause. 2 líneas.
**Effort:** 15min

### FINDING-T2-01: Fat routes con lógica de negocio
**Severity:** HIGH | **Domain:** architecture | **Action:** REFACTOR | **Classification:** problema real
**Files:** `routes/ingestion.ts` (1995), `routes/hotspots.ts` (1853), `routes/speedAnalysis.ts` (1754), `routes/debug.ts` (2247)
**Block:** B3

Business logic, Prisma queries, domain types, y caching definidos dentro de archivos de rutas.
**Effort:** 3-5 días

### FINDING-T2-02: Auth guard copy-paste 10× en ingestion.ts
**Severity:** HIGH | **Domain:** security | **Action:** FIX | **Classification:** problema real
**Files:** `backend/src/routes/ingestion.ts` (10 locations)
**Block:** B3

SUPER_USER_EMAILS check duplicado verbatim en 10 handlers. Cambio en lógica de auth = 10 edits.
**Fix:** Extraer a middleware `requireAdminOrAllowedManager`.
**Effort:** 1-2h

### FINDING-T4-01: processPendingJobs sin filtro orgId
**Severity:** HIGH | **Domain:** performance | **Action:** FIX | **Classification:** problema real
**Files:** `backend/src/services/IngestionProcessor.ts:151-161`
**Block:** B2

Carga TODOS los jobs PENDING de TODAS las orgs en memoria. Sin aislamiento por org.
**Effort:** 1-2h

### FINDING-T4-02: forceRescan deleteMany sin Redis lock
**Severity:** HIGH | **Domain:** data-integrity | **Action:** FIX | **Classification:** problema real
**Files:** `backend/src/services/IngestionService.ts:186-254`
**Block:** B2

`forceRescan` ejecuta `deleteMany` sin adquirir `SCAN_LOCK_KEY`. Race condition con `scanAndEnqueue`.
**Effort:** 30min

### FINDING-T4-03: kpiCalculator legacy sin filtro TRAINING
**Severity:** HIGH | **Domain:** data-integrity | **Action:** FIX | **Classification:** problema real
**Files:** `backend/src/services/kpiCalculator.ts:547-613`
**Block:** B4

`calcularKPIsCompletos` (usado por PDFExportController) no filtra TRAINING. PDFs al cliente incluyen datos de training.
**Effort:** 15min

### FINDING-T5-02: Integration tests skip silencioso en CI
**Severity:** HIGH | **Domain:** operations | **Action:** FIX | **Classification:** problema real
**Files:** `.github/workflows/ci.yml:157-161, 186`
**Block:** B7

`continue-on-error: true` en integration tests. `plasma-tests` deshabilitado con `if: false`.
Zero integration tests corren en CI.
**Effort:** 1 día (fix PostgreSQL Docker service)

### FINDING-T5-03: Coverage thresholds al 15%/30%
**Severity:** HIGH | **Domain:** operations | **Action:** FIX | **Classification:** problema real
**Files:** `backend/jest.config.js:47-49`
**Block:** B7

85% de branches pueden estar sin test y CI pasa verde. Sin valor como quality gate.
**Fix:** Subir a 40% branches, 60% lines mínimo.
**Effort:** 30min (config) + días (coverage real)

### FINDING-T6-01: AuthContext 3× concurrent refresh-profile
**Severity:** HIGH | **Domain:** architecture | **Action:** FIX | **Classification:** problema real
**Files:** `frontend/src/contexts/AuthContext.tsx:99-198`
**Block:** B5

Dos bloques `if (token)` al mismo nivel disparan en paralelo. Triple request + race condition.
**Effort:** 2-4h

### FINDING-T6-02: SessionsAndRoutesView.tsx 3,313 LOC
**Severity:** HIGH | **Domain:** architecture | **Action:** REFACTOR | **Classification:** mejora deseable
**Files:** `frontend/src/components/sessions/SessionsAndRoutesView.tsx`
**Block:** B5

God component mezclando data fetching + business logic + presentation.
**Effort:** 3-5 días

### FINDING-T10-02: operationalKeys sin filtro TRAINING
**Severity:** HIGH | **Domain:** data-integrity | **Action:** FIX | **Classification:** problema real
**Files:** `backend/src/routes/operationalKeys.ts:64-82`
**Block:** B4

Claves operacionales (Clave 2, Clave 5) incluyen sesiones TRAINING. Dashboard de claves contaminado.
**Effort:** 15min

### FINDING-T10-03: Dual speed-check paths diverge — CLOSED 2026-04-16
**Severity:** HIGH | **Domain:** data-integrity | **Action:** DESIGN | **Classification:** problema real
**Files:** `backend/src/services/AdvancedKPICalculationService.ts` → `backend/src/services/speedExceededPolicy.ts`
**Block:** B4

**Decisión de producto:** la velocidad solo se audita FUERA del recinto. Dentro de
parque / taller / zona_sensible aplica la operativa interna de la flota, no la
normativa de tráfico → el KPI calculator ya no genera violación en esas zonas.

**Fix aplicado:**
- Extraída política a `speedExceededPolicy.ts` (pura, testeable)
- `parque`, `taller`, `zona_sensible` → `isSpeedExceededForZone` = false siempre
- `fuera` → mantiene fallback 80 km/h. Los límites reales (DGT camiones por tipo
  de vía) los calcula speedAnalyzer con Valhalla/OSM y llegan al KPI vía
  `speedViolations` persistidas (camino único de convergencia)
- Tests: `backend/src/services/__tests__/speedExceededPolicy.test.ts` (10/10 pass)

**Verificación en prod (2026-04-16):** 1 zona `taller`, 0 `SENSITIVE`, 0 `PARK` en
`Zone` → el 99% de puntos caen en `fuera` y se auditarán con speedAnalyzer.

**Pendiente (tracking aparte, no es T10-03):**
- KPIs `tiempoExcediendoVelocidadEnParque` / `*EnTaller` / `*EnZonaSensible` se
  mantienen en el shape de salida devolviendo 0 para no romper consumidores.
  Borrarlos del schema requiere coordinar con dashboards.
- `zona_sensible` como concepto no existe en prod ni en UI. Cleanup del mapping
  SENSITIVE→zona_sensible queda en backlog (low-priority).

### FINDING-T10-04: DashboardService TRAINING leak + Vehicle join
**Severity:** HIGH | **Domain:** data-integrity | **Action:** FIX | **Classification:** problema real
**Files:** `backend/src/services/DashboardService.ts:42-51, 325, 421`
**Block:** B4

Session count vía `Vehicle.organizationId` (join) en vez de `session.organizationId` directa. Sin TRAINING filter.
**Effort:** 30min

### FINDING-T9-01: UnifiedAdmin.handleDeleteVehicle es FAKE
**Severity:** HIGH | **Domain:** data-integrity | **Action:** FIX | **Classification:** problema real
**Files:** `frontend/src/pages/UnifiedAdmin.tsx:313-322`
**Block:** B9

`setTimeout(500)` simula borrado. El vehículo NO se elimina de la BD. Admin cree que borró.
**Fix:** Reemplazar con `AdminAPI.deleteVehicle()` (ya existe).
**Effort:** 1h

### FINDING-T11-01: EventsSummaryTab h-[500px] sin responsive
**Severity:** HIGH | **Domain:** architecture | **Action:** FIX | **Classification:** problema real
**Files:** `frontend/src/components/sessions/EventsSummaryTab.tsx:343`
**Block:** B5

Mapa ocupa 64% del viewport en 768px. Missed by v13 fix. Otros tabs ya usan `h-[300px] lg:h-[500px]`.
**Effort:** 15min

---

## MEDIUM (32)

| # | Finding | Domain | Action | Block |
|---|---------|--------|--------|-------|
| T1-S01 | Dual route system transicional (104 flat + 17 modules) | architecture | REFACTOR | B3 |
| T1-S02 | Geofence lazy-load 2s hardcoded delay | architecture | FIX | B3 |
| T1-S03 | CAN WebSocket stub sin implementar | architecture | DESIGN | B3 |
| T2-03 | N+1 sequential upsert IngestionProcessor | performance | FIX | B2 |
| T2-04 | 3 deprecated KPI layers aún activos (1200 LOC) | architecture | REFACTOR | B4 |
| T3-01 | ADMIN sin orgId cross-org sin audit trail (JD↓) | multi-tenant | FIX | B1 |
| T4-04 | UnifiedMetricsService sin filtro TRAINING | data-integrity | FIX | B4 |
| T4-05 | Session dedup usa createdAt no startTime | data-integrity | FIX | B2 |
| T4-06 | Measurements fuera de transaction (merge path) | data-integrity | Investigate | B2 |
| T5-04 | WebSocket unsubscribers memory leak | performance | FIX | B7 |
| T5-05 | Backup sin failure alerting | operations | FIX | B7 |
| T5-06 | Guardrails nunca bloquea CI | operations | FIX | B7 |
| T6-03 | React Query keys inconsistentes → cache invalidation rota | architecture | FIX | B5 |
| T6-04 | NotificationContext dead code (3 sistemas notif) | architecture | FIX | B5 |
| T6-05 | FirmwareLabPage 1,699 LOC dead code | architecture | FIX | B5 |
| T6-06 | Zustand duplica fetch de React Query (INFERENCIA) | architecture | Investigate | B5 |
| T7-01 | Prompt injection detectada no bloqueada | security | FIX | B6 |
| T7-02 | GPS coords enviadas a OpenAI store (GDPR) | security | FIX | B6 |
| T7-03 | CostGuard in-memory resetea en restart | operations | FIX | B6 |
| T8-01 | kpiCalculator sin TRAINING (= T4-03) | data-integrity | FIX | B8 |
| T9-02 | UnifiedReports mock history (JD↓ de HIGH) | architecture | FIX | B9 |
| T9-03 | Pipeline monitoring sin menú nav | operations | FIX | B9 |
| T9-04 | FirmwareLabPage fallback a mock data | data-integrity | FIX | B9 |
| T10-05 | Day boundaries server-local time, no Madrid TZ | data-integrity | FIX | B4 |
| T10-06 | WebfleetReportDataService sin TRAINING + mixed boundary | data-integrity | FIX | B4 |
| T10-07 | avgResponseTime = Math.random() en producción | data-integrity | FIX | B4 |
| T11-03 | PDF canvases 800-1200px offscreen permanentes | performance | FIX | B5 |
| T11-04 | 4 nav components, Layout.tsx con menú reducido | architecture | REFACTOR | B9 |
| T11-05 | MUI+Tailwind 687 !important | architecture | REFACTOR | B5 |
| T11-06 | Delete sin confirmation (vehicles, zones, parks) | security | FIX | B5 |
| T11-07 | 8 URL-only routes, /data-consistency sin role guard | security | FIX | B9 |
| T12-04 | OpenAPI skeleton sin body schemas (801 endpoints) | auditability | DESIGN | B7 |

---

## LOW (22)

| # | Finding | Domain | Block |
|---|---------|--------|-------|
| T2-05 | error.message exposed en 500 responses (ADMIN) | security | B3 |
| T4-07 | $queryRawUnsafe restore sin column validation | security | B4 |
| T5-07 | Zero Playwright E2E tests | operations | B7 |
| T5-08 | BullMQ sin Dead Letter Queue | operations | B7 |
| T6-07 | 687 !important CSS specificity fights | architecture | B5 |
| T6-08 | ~35 sub-routes redundantes inflan routes.tsx | architecture | B5 |
| T7-04 | analyzeStability bypasses CostGuard scoping | operations | B6 |
| T7-05 | TomTom lee process.env directo | architecture | B6 |
| T7-06 | Sin abstraction layer servicios externos | architecture | B6 |
| T8-02 | PanelController sin filtro TRAINING | data-integrity | B8 |
| T9-05 | GeofencesManager hardcodea API paths | architecture | B9 |
| T9-06 | Organizations vehicleCount/userCount siempre 0 | data-integrity | B9 |
| T10-08 | stabilityEvents lte vs lt boundary | data-integrity | B4 |
| T10-09 | GPS 1-year window zeroes historical KPIs (INFERENCIA) | data-integrity | B4 |
| T11-08 | Empty states inconsistentes | architecture | B5 |
| T11-09 | Legacy map resize no handled | architecture | B5 |
| T11-10 | Map props default 500px (JD↓ de HIGH) | architecture | B5 |
| T12-05 | Schema 46 comments / 115 modelos | auditability | B7 |
| T12-06 | docs/README.md index stale | auditability | B7 |
| T12-07 | Model count discrepancy (98 vs 115) | auditability | B7 |
| T12-08 | Sin monitoring/alerting documentado | operations | B7 |
| T1-S04 | 107 TODO/FIXME en código de producción | architecture | All |

---

## TRAINING Filter Gap Summary

v13 arregló 8 servicios. v14 encontró **7 servicios MÁS** sin filtro:

| Servicio | Severidad | Sprint |
|----------|-----------|--------|
| KPIsRepository.fetchSessions | HIGH | Sprint 1 |
| operationalKeys.ts (3 handlers) | HIGH | Sprint 1 |
| kpiCalculator.ts (PDFs) | HIGH | Sprint 1 |
| DashboardService.ts (4 queries) | HIGH | Sprint 1 |
| UnifiedMetricsService.ts | MEDIUM | Sprint 1 |
| WebfleetReportDataService.ts | MEDIUM | Sprint 1 |
| PanelController.ts | LOW | Sprint 2 |

---

## Cross-Validation Notes

- T4-03 y T8-01 son el MISMO finding (kpiCalculator TRAINING). Contado una vez.
- T6-05 y T9-04 refieren al mismo archivo (FirmwareLabPage). Contado una vez como T6-05.
- T10-07 (Math.random) es independent de T10-05 (timezone). Ambos en ExecutiveDashboardService.

---

*70 findings post-Judgment Day. 0 false positives. Rúbrica v11.0-INTEGRAL.*
