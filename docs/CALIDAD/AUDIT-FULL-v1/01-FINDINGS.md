# Findings — Full Audit v1: B1-B7

**Ciclo:** FULL-v1 | **Commit:** `89bd2e66` | **Fecha:** 2026-04-03
**Agentes:** T1-T7 | **Rúbrica:** v9.0-CLOSABLE

## Resumen

| Severity | Count |
|----------|-------|
| CRITICAL | 3 |
| HIGH | 16 |
| MEDIUM | 18 |
| LOW | 9 |
| **TOTAL** | **46** |

| Bloque | CRITICAL | HIGH | MEDIUM | LOW | Total |
|--------|----------|------|--------|-----|-------|
| B1 (regresiones) | 0 | 2 | 0 | 0 | 2 |
| B2: Ingestion | 0 | 4 | 1 | 1 | 6 |
| B3: API Surface | 0 | 2 | 3 | 3 | 8 |
| B4: Data Layer | 1 | 2 | 5 | 0 | 8 |
| B5: Frontend | 2 | 4 | 3 | 1 | 10 |
| B6: AI & Integrations | 0 | 3 | 4 | 1 | 8 |
| B7: Ops & CI | 0 | 1 | 2 | 2 | 5 |
| Cross-block | 0 | 0 | 0 | 1 | 1 |

---

## CRITICAL (3)

### T4-01: N+1 Query per GPS Point in KPI Zone Resolution
**Severity:** CRITICAL | **Domain:** performance | **Action:** FIX
**Files:** `backend/src/services/AdvancedKPICalculationService.ts` (lines 314-351, 390-407)
**Block:** B4

`calculateVehicleStates()` executes one PostGIS `ST_Contains` query per GPS point. A typical 8h session at 1Hz = ~28,800 sequential DB round-trips. Same pattern in `OperationalKeyCalculator.ts:687`.

**Solution:** Single spatial join resolving all points in one query, return `Map<pointId, zone>`.
**Verification:** KPI calculation for one session executes ≤5 DB queries for zone resolution.
**Effort:** 3-4h

---

### T6-01: localStorage Token Key Mismatch — Auth 401 in Multiple Components
**Severity:** CRITICAL | **Domain:** architecture | **Action:** FIX
**Files:** `frontend/src/services/auth.ts:20`, `frontend/src/components/Dashboard/Dashboard.tsx:52`, `frontend/src/components/kpi/NewExecutiveKPIDashboardReal.tsx:179`, `frontend/src/pages/UnifiedReports.tsx:410,454`, `frontend/src/services/ai.service.ts:94`
**Block:** B5

`authService` writes JWT under key `'auth_token'`. Multiple components read `localStorage.getItem('token')` — a key that is NEVER written. Every such call returns `null`, producing `Authorization: Bearer null` → 401.

**Solution:** Replace all `getItem('token')` with `tokenStore.getToken()`.
**Verification:** `grep -r "getItem.*'token'" frontend/src` returns 0 results outside tokenStore.
**Effort:** 1-2h

---

### T6-02: Hardcoded Production Organization UUID in Component
**Severity:** CRITICAL | **Domain:** architecture | **Action:** FIX
**Files:** `frontend/src/components/kpi/NewExecutiveKPIDashboardReal.tsx:180`
**Block:** B5

Real production org UUID (`a5dfb0b4-c608-4a9e-b47b-d57a2e4d8c26`) hardcoded in fetch header. ALL users see Bomberos Madrid's KPI data regardless of their org. Combined with T6-01 (wrong token key), this component has two simultaneous bugs.

**Solution:** Replace with `user.organizationId` from auth context + use `apiService`.
**Verification:** Component renders correct data for non-Bomberos orgs.
**Effort:** 30min

---

## HIGH (16)

### T1-01: Route Module Split Creates 7 Duplicate URL Prefixes
**Severity:** HIGH | **Domain:** architecture | **Action:** REFACTOR
**Files:** `backend/src/routes/index.ts`, `routes/registry/mountReportingUploadAdminStack.ts`, `routes/modules/*.routes.ts`
**Block:** B3

7 handlers reachable at 2 different URL prefixes simultaneously. For geofence routes, duplicates use DIFFERENT controller instances (one non-singleton PrismaClient).

**Solution:** Remove legacy direct mounts from index.ts.
**Verification:** No duplicate `router.use()` for affected prefixes.
**Effort:** 2-3h

---

### T2-01: Route Files Are God Files with Embedded Business Logic
**Severity:** HIGH | **Domain:** architecture | **Action:** REFACTOR
**Files:** `routes/speedAnalysis.ts` (1747L), `routes/hotspots.ts` (2871L), `routes/debug.ts` (2992L), `routes/ingestion.ts` (1543L)
**Block:** B2, B3

4 route files >1500L with domain functions, DB queries, clustering algorithms, and geocoding — all inline. 26 direct Prisma calls in `ingestion.ts` alone.

**Solution:** Extract to dedicated services.
**Effort:** 3-5 days

---

### T2-02: Legacy eventDetector.ts Still Called in Active Pipeline
**Severity:** HIGH | **Domain:** architecture | **Action:** FIX
**Files:** `backend/src/services/UnifiedFileProcessor.ts:116`, `backend/src/services/eventDetector.ts` (1937L)
**Block:** B2

Deprecated detector dynamically imported by V1 processor. V1 is dead code but the import creates a silent regression risk if accidentally re-activated.

**Solution:** Delete both `UnifiedFileProcessor.ts` (V1) and `eventDetector.ts`.
**Effort:** 1-2h

---

### T3-01: WebSocket Authentication Uses Plaintext API Key Lookup (B1 REGRESSION)
**Severity:** HIGH | **Domain:** security | **Action:** FIX
**Files:** `backend/src/websocket/commandCenterWebSocket.ts:203`
**Block:** B1

WS auth queries `organization.apiKey` (plaintext) instead of hash-based lookup from `apiKeyAuth.ts`. Direct regression of B1-01.

**Solution:** Use `hashApiKey()` + fallback, same as HTTP middleware.
**Effort:** 15min

---

### T3-02: Missing prisma Import in requireOrg — GLOBAL_ADMIN Audit Trail Broken
**Severity:** HIGH | **Domain:** security | **Action:** FIX
**Files:** `backend/src/middleware/requireOrg.ts:101`
**Block:** B3

`prisma.auditLog.create()` at line 101 throws `ReferenceError: prisma is not defined` at runtime. GLOBAL_ADMIN cross-org access proceeds but no audit record is written. B1-03 is effectively non-functional.

**Solution:** Add `import { prisma } from '../lib/prisma';`
**Effort:** 1 minute

---

### T4-02: Sessions Fetched Without organizationId in AdvancedKPIService
**Severity:** HIGH | **Domain:** multi-tenant | **Action:** FIX
**Files:** `backend/src/services/AdvancedKPIService.ts:301-310`, `backend/src/repositories/SessionRepository.ts:216-230`
**Block:** B4

`getAllSessions(vehicleId)` has no `organizationId` filter. Cross-tenant data leak if vehicleId is known.

**Solution:** Add `organizationId` to WHERE clause.
**Effort:** 30min

---

### T4-03: One Raw SQL INSERT per Operational Segment (Loop)
**Severity:** HIGH | **Domain:** performance | **Action:** FIX
**Files:** `backend/src/services/OperationalKeyCalculator.ts:724-740`
**Block:** B2

Each segment persisted with separate `$executeRaw INSERT` in a loop. 20 sessions × 40 segments = 800 sequential round-trips per fleet upload.

**Solution:** Batch INSERT via `unnest()` or `createMany`.
**Effort:** 2h

---

### T4-04: Partial Session State — Measurements Outside Transaction
**Severity:** HIGH | **Domain:** data-integrity | **Action:** FIX
**Files:** `backend/src/services/upload/UnifiedFileProcessorV2.ts:1706-1766`
**Block:** B2

Session created in tx, but GPS/stability/rotativo measurements inserted OUTSIDE tx. Failure mid-insert leaves partial data with `ERROR` status but no cleanup or resume mechanism.

**Solution:** Create with `status=PROCESSING`, set `ACTIVE` only after all inserts succeed. Track `lastBatchOffset` for idempotent resume.
**Effort:** 4-6h

---

### T4-05: GPS Fallback Stores (0,0) Coordinates as Real Measurements
**Severity:** HIGH | **Domain:** data-integrity | **Action:** FIX
**Files:** `backend/src/services/upload/UnifiedFileProcessorV2.ts:1461-1483`
**Block:** B2

When no GPS and no prior position, falls back to `{latitude:0, longitude:0}`. These are stored as real `GpsMeasurement` records with no flag to distinguish from real data.

**Solution:** Reject sessions with no recoverable position OR store with `confidence=-1` sentinel.
**Effort:** 2h

---

### T5-01: PLASMA Integration Tests Non-Blocking in CI
**Severity:** HIGH | **Domain:** operations | **Action:** FIX
**Files:** `.github/workflows/ci.yml:161`
**Block:** B7

`continue-on-error: true` on the job that validates the stability pipeline against a real PostGIS DB. A broken stability analysis reaches production undetected.

**Solution:** Remove `continue-on-error: true`, fix underlying PostGIS compatibility.
**Effort:** 2-4h

---

### T6-03: Zustand Stores Make Unauthenticated API Calls
**Severity:** HIGH | **Domain:** architecture | **Action:** FIX
**Files:** `frontend/src/store/stabilityStore.ts:38-70`
**Block:** B5

Direct `fetch()` with no `Authorization` header. All calls 401.

**Solution:** Replace with `apiService.get()`/`apiService.post()`.
**Effort:** 1h

---

### T6-04: 4 Duplicate API Base URL Implementations
**Severity:** HIGH | **Domain:** architecture | **Action:** REFACTOR
**Files:** `config/api.ts`, `config/env.ts`, `config/constants.ts`, `config.ts`
**Block:** B5

4 separate `getApiBaseUrl()` with different behavior. `config/env.ts` appends `/api`, others don't.

**Solution:** Delete duplicates, keep `config/api.ts` as SSOT.
**Effort:** 2-3h

---

### T6-05: God Components (1000-3400 Lines)
**Severity:** HIGH | **Domain:** architecture | **Action:** REFACTOR
**Files:** `SessionsAndRoutesView.tsx` (3439L), `IngestionDashboard.tsx` (2743L), `BlackSpotsTab.tsx` (1943L), `Perfil.tsx` (1534L), `Navigation.tsx` (1341L), `GlobalFiltersBar.tsx` (1217L)
**Block:** B5

6 components mixing data fetching, presentation, business logic. `SessionsAndRoutesView` has 40+ imports.

**Solution:** Extract by responsibility, 300L budget per component.
**Effort:** 3-5 days per component

---

### T6-06: FiltersContext Reimplements React Query Cache
**Severity:** HIGH | **Domain:** architecture | **Action:** REFACTOR
**Files:** `frontend/src/contexts/FiltersContext.tsx` (647L)
**Block:** B5

Module-level `Map` cache, manual cooldown timers, 9 `useState` + 3 `useRef` guards. Reimplements what React Query does natively.

**Solution:** Extract to `useQuery` hooks, retain Context for UI filter state only.
**Effort:** 1 day

---

### T7-01: Hardcoded TomTom API Key in Repo
**Severity:** HIGH | **Domain:** security | **Action:** FIX
**Files:** `scripts/checks/test-tomtom-curl.ps1:8`
**Block:** B6

Real API key `u8wN3BM4AMzDGGC76lLF14vHblDP37HG` committed to version control.

**Solution:** Rotate key immediately, replace with env var, add gitleaks hook.
**Effort:** 30min

---

### T7-02: FleetMind DB Models Missing from Prisma Schema
**Severity:** HIGH | **Domain:** architecture | **Action:** FIX
**Files:** `backend/src/services/fleetmind/ConversationService.ts:6`, migration SQL
**Block:** B6

`const db = prisma as any` — FleetMind tables exist in DB but not in `schema.prisma`. Zero type safety.

**Solution:** Add `FleetMindConversation`, `FleetMindMessage` models, remove `as any`.
**Effort:** 2-3h

---

### T7-03: `store: true` Sends Fleet Data to OpenAI Retention
**Severity:** HIGH | **Domain:** security | **Action:** DESIGN
**Files:** `backend/src/services/OpenAIResponsesService.ts` (8 locations), `FleetMindService.ts:79`
**Block:** B6

All OpenAI calls use `store: true` (30-day retention). Vehicle telemetry, stability events, KPIs sent to OpenAI. GDPR Art. 28 issue for EU clients.

**Solution:** `store: false` default for all non-conversational calls. Enable ZDR.
**Effort:** 30min code + legal review for DPA

---

## MEDIUM (18)

### T1-02: 12 Non-Singleton PrismaClient Instantiations
**Severity:** MEDIUM | **Domain:** architecture | **Action:** REFACTOR
**Files:** 12 route/service files with `new PrismaClient()`
**Block:** B2

Up to 120 extra idle DB connections. Bypass `AuditedPrismaClient` wrapper.
**Effort:** 1-2h

### T2-03: Speed Violation Constants Duplicated Between Route and Service
**Severity:** MEDIUM | **Domain:** architecture | **Action:** REFACTOR
**Files:** `routes/speedAnalysis.ts:74-91`, `config/speedLimits.ts`
**Block:** B3
**Effort:** 2-4h

### T2-04: Module-Level In-Process Caches — No Size Bound
**Severity:** MEDIUM | **Domain:** architecture | **Action:** FIX
**Files:** `routes/speedAnalysis.ts:197-247`, `routes/debug.ts:68`
**Block:** B3
**Effort:** XS-S

### T2-05: classifySeverityBySi Reimplemented Locally, Diverges
**Severity:** MEDIUM | **Domain:** architecture | **Action:** FIX
**Files:** `routes/stabilityEvents.ts:48-60`, `utils/severity.ts:120-155`
**Block:** B3, B4
**Effort:** 30min

### T3-03: WebSocket JWT Token Exposed in URL Query Parameter
**Severity:** MEDIUM | **Domain:** security | **Action:** FIX
**Files:** `websocket/commandCenterWebSocket.ts:223-225`
**Block:** B3
**Effort:** 30min-4h

### T4-06: velocidadPromedio NaN on Empty Session
**Severity:** MEDIUM | **Domain:** data-integrity | **Action:** FIX
**Files:** `AdvancedKPIService.ts:514-515`, `AdvancedKPICalculationService.ts:505-506`
**Block:** B4
**Effort:** 1h

### T4-07: Speed Limit Hardcoded Differently (50 vs 80 km/h)
**Severity:** MEDIUM | **Domain:** data-integrity | **Action:** DESIGN
**Files:** `AdvancedKPIService.ts:353-356`, `AdvancedKPICalculationService.ts:429-436`
**Block:** B4
**Effort:** 1h

### T4-08: Bounding-Box Zone Check Instead of PostGIS
**Severity:** MEDIUM | **Domain:** data-integrity | **Action:** FIX
**Files:** `AdvancedKPIService.ts:676-697`
**Block:** B4
**Effort:** 2h

### T5-02: Performance Alert Cron Lacks Overlap Guard
**Severity:** MEDIUM | **Domain:** operations | **Action:** FIX
**Files:** `cron/index.ts:238-248`
**Block:** B7
**Effort:** 30min

### T5-03: Redis Failure → Silent Degradation, Health Returns 200
**Severity:** MEDIUM | **Domain:** operations | **Action:** DESIGN
**Files:** `config/server.ts:295-306`
**Block:** B7
**Effort:** 1-2 days

### T6-07: 4 Route Guard Files, 3 Dead
**Severity:** MEDIUM | **Domain:** architecture | **Action:** FIX
**Files:** 4 ProtectedRoute/PrivateRoute files
**Block:** B5
**Effort:** 30min

### T6-08: Dual ThemeProvider Stack
**Severity:** MEDIUM | **Domain:** architecture | **Action:** REFACTOR
**Files:** `main.tsx:89,100-104`
**Block:** B5
**Effort:** 30min

### T6-09: Chart Library Sprawl (3 libs, 1 dominant)
**Severity:** MEDIUM | **Domain:** architecture | **Action:** REFACTOR
**Files:** `EstadosYTiemposTab.tsx`, `AdvancedTimeseriesChart.tsx`
**Block:** B5
**Effort:** 1 day

### T7-04: TOMTOM_API_KEY Not in Zod Env Schema
**Severity:** MEDIUM | **Domain:** architecture | **Action:** FIX
**Files:** `config/env.ts`, `TomTomSpeedLimitService.ts:14`
**Block:** B6
**Effort:** 30min

### T7-05: No Per-Org AI Usage Tracking or Spend Limiting
**Severity:** MEDIUM | **Domain:** architecture | **Action:** DESIGN
**Files:** `OpenAIResponsesService.ts`, `FleetMindService.ts`
**Block:** B6
**Effort:** 1-2 days

### T7-06: /api/ai Endpoints Serve Mock Data as Real AI
**Severity:** MEDIUM | **Domain:** architecture | **Action:** DESIGN
**Files:** `AIController.ts:82-224`
**Block:** B6
**Effort:** 2-3h

### T7-07: Valhalla Chunks Sequential — No Global Timeout
**Severity:** MEDIUM | **Domain:** performance | **Action:** FIX
**Files:** `MapMatchingService.ts:210-217`
**Block:** B6
**Effort:** 2-3h

### T7-08: MIN_SIMILARITY_FOR_LLM Constant Never Used (FleetMind dead code)
**Severity:** MEDIUM | **Domain:** architecture | **Action:** FIX *(reclasificado de LOW)*
**Files:** `FleetMindService.ts:8`
**Block:** B6
**Effort:** 30min

---

## LOW (9)

### T1-03: QualityReport Orphaned Prisma Model
**Files:** `prisma/schema.prisma` | **Block:** B4 | **Effort:** 30min

### T1-04: ProcessingLog Missing @relation
**Files:** `prisma/schema.prisma` | **Block:** B4 | **Effort:** 30min

### T2-06: UnifiedFileProcessor.ts (V1) Dead Code
**Files:** `services/UnifiedFileProcessor.ts` (567L) | **Block:** B2 | **Effort:** 15min

### T3-04: Dead apiKeyMiddleware with Plaintext Lookup
**Files:** `middleware/auth.ts:218-239` | **Block:** B3 | **Effort:** 5min

### T3-05: refresh-token Missing authLimiter
**Files:** `routes/modules/auth.routes.ts:356` | **Block:** B3 | **Effort:** 2min

### T5-04: Coverage Threshold at 20% Is Meaningless
**Files:** `backend/jest.config.js:47-49` | **Block:** B7 | **Effort:** 1h

### T5-05: Database Backup Strategy Is Manual
**Files:** `scripts/backup/` | **Block:** B7 | **Effort:** half day

### T6-10: React Query Client Has No Default Configuration
**Files:** `frontend/src/main.tsx:76` | **Block:** B5 | **Effort:** 15min

### T7-08: MIN_SIMILARITY_FOR_LLM Dead Code
**Files:** `FleetMindService.ts:8` | **Block:** B6 | **Effort:** 30min
