# AUDIT v9.0-CLOSABLE — Hallazgos Consolidados (Full Audit v2)

**Fecha:** 2026-04-05
**Baseline:** 5c9ec836 (2026-04-03) → HEAD: 1346e3f4 (2026-04-05)
**Commits desde baseline:** 15
**Archivos modificados:** 34 (+6,974 / -422 lines)
**Agentes ejecutados:** T1-T7 + S1-S3 + Verify

---

## Resumen Ejecutivo

| Métrica | Valor |
|---------|-------|
| **Findings activos** | 46 |
| **CRITICAL** | 1 |
| **HIGH** | 13 |
| **MEDIUM** | 15 |
| **LOW** | 15 |
| **INFO** | 2 |
| **Score Técnico** | 4.8/10 |
| **Score Madurez** | 2.8/5 |
| **Score Auditabilidad** | 8/12 |

---

## Verificación del Closure Set (10 findings previos)

| Finding | Claimed | Verified | Test? |
|---------|---------|----------|-------|
| CRITICAL-01: IDOR NotificacionService | Fixed | **CLOSED-UNTESTED** | No |
| CRITICAL-03: N+1 KPI batch | Fixed | **CLOSED-UNTESTED** | No |
| HIGH-01: logout() blocklist | Fixed | **CLOSED-UNTESTED** | No |
| HIGH-02: VehicleState Redis | Fixed | **MITIGATED** (2 paths still in-memory) | No |
| HIGH-03: scanAndEnqueue lock | Fixed | **CLOSED-UNTESTED** | No |
| HIGH-07: Redis dev healthcheck | Fixed | **OPEN** (fix NOT applied) | N/A |
| HIGH-08: FleetMind shutdown | False finding | **CLOSED-UNTESTED** | No |
| HIGH-12: Math.random() → crypto | Partial | **MITIGATED** (2 real-ID uses remain) | No |
| HIGH-13: CAN decoder stub | Mitigated | **MITIGATED** | No |
| HIGH-14: ObservabilityController mock | Fixed | **CLOSED-UNTESTED** | No |

**INCIDENTAL:** `crearNotificacion` endpoint (NotificacionController.ts:10) pasa `req.body` directo sin inyectar `userId` de `req.user`.

**Alerta:** NINGÚN fix tiene test automatizado. Todo es code-review verified only.

---

## CRITICAL (1)

### T2-02: Controllers Bypass Service Layer — 273 Prisma Calls (RECURRING + EXPANDED)
**Domain:** architecture | **Action:** REFACTOR | **Block:** B2/B3/B4
**Files:** 20+ controllers en `backend/src/controllers/*.ts`

273 llamadas `prisma.*` directas en controllers (era ~145 en baseline — **+88% crecimiento**).
Worst offenders: ReportsController (33), StabilityController (29), AdminController (26), TelemetryV2Controller (21).

**Impacto:** Multi-tenant bypass potencial — aislamiento orgId disperso en 20+ archivos. Imposible unit-test. Schema changes requieren tocar 20+ controllers.
**Esfuerzo:** 8-12 días (incremental, empezar por top-5)

---

## HIGH (13)

### T1-1: SessionsAndRoutesView 3,313L — Refactor incompleto (RECURRING)
**Domain:** architecture | **Action:** REFACTOR | **Block:** B5
**Files:** `frontend/src/components/sessions/SessionsAndRoutesView.tsx`

El `*Refactored` sibling existe con sub-componentes extraídos, pero el original sigue activo en 6 consumers. El swap nunca se completó.
**Esfuerzo:** 3-5 días

### T1-3: strictNullChecks Revertido — TypeScript safety regresó (NEW)
**Domain:** architecture | **Action:** DESIGN | **Block:** B1
**Files:** `backend/tsconfig.json`

580 errores de tipo bloquearon CI → se revirtió strictNullChecks. El compilador ya no detecta null dereference en 888 archivos backend.
**Esfuerzo:** DESIGN decision — fix sprint de 580 errores

### T2-01: IngestionService Creció a 3,432L (RECURRING)
**Domain:** architecture | **Action:** REFACTOR | **Block:** B2
**Files:** `backend/src/services/IngestionService.ts` (3,432L), `UnifiedFileProcessorV2.ts` (2,711L)

Combinados: 6,143L en 2 archivos. Creció +16L desde baseline (era 3,416L).
**Esfuerzo:** 3-5 días

### T2-03: 4 KPI Implementations — No 3 (RECURRING + EXPANDED)
**Domain:** architecture | **Action:** CONSOLIDATE | **Block:** B2/B4
**Files:** calculateVehicleKPI.ts, AdvancedKPIService.ts, KPIsPrecomputedService.ts, AdvancedKPICalculationService.ts

4 servicios con métodos privados duplicados (`getZones`, `getSessions`, `getSessionData`). Total: 2,681L de lógica KPI duplicada.
**Esfuerzo:** 3-4 días

### T2-04: 0 Controllers Usan next(error) — 361 Inline 500s (RECURRING)
**Domain:** architecture | **Action:** REFACTOR | **Block:** B3
**Files:** Todos los controllers

Express error middleware existe pero es inalcanzable — ningún controller llama `next(error)`. 361 `res.status(500)` manuales duplicados.
**Esfuerzo:** 1-2 días (codemod con asyncHandler)

### T3-01: scheduledReports Missing requireOrg (NEW)
**Domain:** multi-tenant | **Action:** FIX | **Block:** B1
**Files:** `backend/src/routes/scheduledReports.ts`

`authenticate` presente pero `requireOrg` AUSENTE. `req.orgId` nunca se setea → scheduled reports pueden cruzar fronteras de tenant.
**Esfuerzo:** 5 minutos — 1 línea

### T4-01: N+1 Notification Fan-out (NEW)
**Domain:** performance | **Action:** FIX | **Block:** B4
**Files:** `NotificacionService.ts:138-149`, `PerformanceAlertService.ts:287-298`

`prisma.notification.create()` dentro de un `for...of` loop. 50 users = 50 sequential INSERTs. Fix: `createMany`.
**Esfuerzo:** 1 hora

### T4-04: Orphan Sessions — Partial Measurements on ERROR (RECURRING)
**Domain:** data-integrity | **Action:** HARDEN | **Block:** B2
**Files:** `backend/src/services/upload/UnifiedFileProcessorV2.ts:1540-1812`

Transacción cubre sesión + primer batch GPS. Resto FUERA de transacción. En ERROR: mediciones parciales persisten como huérfanas sin cleanup.
**Esfuerzo:** 2 horas + migration

### T5-1: Test Coverage 22% — 53 Tests para 241 Services (RECURRING)
**Domain:** testing | **Action:** FIX | **Block:** B7

Paths críticos sin test: IngestionService, KPI services, ImprovedStabilityCalculator, SessionDeleteService. Todos los fixes del Closure Set son CLOSED-UNTESTED.
**Esfuerzo:** HIGH (ongoing)

### T6-01: God Components Frontend Activos (RECURRING)
**Domain:** architecture | **Action:** REFACTOR | **Block:** B5
**Files:** enhancedPDFExportService.ts (4,556L), SessionsAndRoutesView (3,313L), 26 archivos >1,000L

**Esfuerzo:** 3-5 días (frontend crítico)

### T6-03: Dual API Config + Raw fetch() Bypass (NEW)
**Domain:** architecture | **Action:** CONSOLIDATE | **Block:** B5
**Files:** `frontend/src/config/api.ts`, `frontend/src/config/constants.ts`

Dos sources of truth para BASE_URL. 5 archivos usan `fetch()` directo sin axios interceptors — sin auth token injection, sin retry, sin 401-refresh.
**Esfuerzo:** 1 día

### T6-04: JWT en localStorage — 2 Token Abstractions Paralelas (RECURRING)
**Domain:** security | **Action:** MITIGATE | **Block:** B5
**Files:** `tokenStore.ts`, `services/auth.ts`, + 3 archivos con acceso directo

Main + Training tokens en localStorage. `tokenStore` y `authService` manejan tokens independientemente. 3 archivos leen `localStorage.getItem('auth_token')` directo.
**Esfuerzo:** 2 días (consolidación) / 2 semanas (httpOnly migration)

### T7-01: TomTom API Key Expuesta en Frontend Bundle (NEW)
**Domain:** security | **Action:** FIX | **Block:** B6
**Files:** `frontend/src/config/api.ts:455` + 10 componentes con `api.tomtom.com` directo

`VITE_TOMTOM_API_KEY` baked en el bundle. Visible en DevTools. El proxy backend existe pero el frontend no lo usa.
Previous audit HIGH-10 la marcó "server-side only" — **INCORRECTO**.
**Esfuerzo:** 1-2 días (rewire 10 componentes al proxy)

---

## MEDIUM (15)

| ID | Finding | Domain | Action | Block | Delta |
|----|---------|--------|--------|-------|-------|
| T1-2 | IngestionDashboard.tsx dead file (2,743L) | architecture | DELETE | B5 | RECURRING |
| T1-4 | debug.ts route 2,999L | architecture | REFACTOR | B3 | NEW |
| T3-02 | Telemetry raw INSERT sin organizationId | multi-tenant | FIX | B1 | NEW |
| T3-04 | JWT localStorage (Training module) | security | DESIGN | B3 | RECURRING |
| T3-06 | Input validation ausente en mayoría de rutas | security | REMEDIATE | B3 | NEW |
| T4-02 | N+1 GeofenceEvent fan-out | performance | FIX | B2 | NEW |
| T4-03 | N+1 AlertService vehicle loop | performance | FIX | B4 | NEW |
| T4-06 | KPI bounding-box fallback incorrecto | data-integrity | FIX | B4 | NEW |
| T4-09 | DatabaseService backup sin LIMIT | data-integrity | FIX | B4 | NEW |
| T5-2 | Backend test gate ambiguo | operations | CLARIFY | B7 | NEW |
| T5-3 | PLASMA tests silently ignored | operations | MONITOR | B7 | RECURRING |
| T5-4 | Redis dev healthcheck ausente | operations | FIX | B7 | RECURRING |
| T6-05 | State fragmentation (9 Contexts + 4 Zustand) | architecture | RATIONALIZE | B5 | NEW |
| T6-07 | Hook god files (useUnifiedDataLoader 1,584L) | architecture | REFACTOR | B5 | NEW |
| T7-02 | No prompt injection protection FleetMind | security | MITIGATE | B6 | NEW |
| T7-04 | FleetMind LLM call sin timeout | performance | FIX | B6 | NEW |

---

## LOW (15)

| ID | Finding | Domain | Block | Delta |
|----|---------|--------|-------|-------|
| T2-05 | `:any` reducido a ~154 (era ~1,151) | type-safety | B2-B4 | FIXED (parcial) |
| T3-03 | KPIsRepository indirect isolation | multi-tenant | B1 | RECURRING |
| T3-05 | CORS localhost risk via env | security | B3 | NEW |
| T3-07 | checkOrganization deprecated still exported | security | B1 | NEW |
| T4-05 | listarUsuarios sin orgId (admin) | multi-tenant | B4 | RECURRING |
| T4-08 | saveVehicleKPI race condition | data-integrity | B4 | NEW |
| T5-5 | Metric cleanup cron sin timezone + mutex | operations | B7 | NEW |
| T5-6 | Alert verification crons (×6) sin mutex | operations | B7 | NEW |
| T5-7 | Backend/frontend containers sin memory limits | operations | B7 | NEW |
| T5-8 | stopAllCronJobs() es stub | operations | B7 | NEW |
| T6-02 | Dead IngestionDashboard.tsx (2,743L) | architecture | B5 | RECURRING |
| T6-06 | MUI sprawl (337 files) + possible dead antd | architecture | B5 | NEW |
| T7-03 | CostGuard daily budget es soft-limit | operations | B6 | NEW |
| T7-05 | web_search + code_interpreter sin scope | security | B6 | NEW |
| T7-06 | EmbeddingService throws uncaught on missing key | operations | B6 | NEW |
| T7-07 | Valhalla per-chunk no retry | operations | B6 | NEW |

---

## INFO (2)

| ID | Finding | Notes |
|----|---------|-------|
| T4-07 | Raw/Calculated separation correcta | CONFIRMED — arquitectura CQRS correcta |
| T7-08 | AIUsageLog sin cost column | Optional improvement |

---

## Scores

### Score Técnico (0-10)

| Área | Peso | Score | Weighted |
|------|------|-------|----------|
| Security | 3 | 5.5 | 16.5 |
| Architecture | 2 | 3.5 | 7.0 |
| Data Pipeline | 2 | 5.0 | 10.0 |
| Backend Code | 1 | 5.0 | 5.0 |
| Frontend | 1 | 4.0 | 4.0 |
| Testing/CI | 1 | 3.0 | 3.0 |
| Operations | 1 | 5.5 | 5.5 |
| AI/Integrations | 1 | 4.0 | 4.0 |
| **Total** | **12** | | **55.0 / 12 = 4.6** |

### Score Madurez Producto (S1): **2.8/5**

| Subsistema | Score |
|------------|-------|
| Dashboard | 3.0 |
| Ingesta/Upload | 2.5 |
| Eventos Estabilidad | 3.5 |
| KPIs | 2.0 |
| Geocercas | 3.0 |
| Alertas | 2.5 |
| Reportes/PDF | 2.5 |
| AI/FleetMind | 2.5 |
| Command Center | 3.0 |
| Análisis Velocidad | 3.5 |
| Lens/Umbrales | 3.0 |
| Training | 3.5 |
| Admin/Usuarios | 2.5 |

### Score Auditabilidad (S2): **8/12**

| Dimensión | Score |
|-----------|-------|
| Event Reconstruction | 2/2 |
| Raw/Calculated Separation | 2/2 |
| Rule Versioning | 1/2 |
| E2E Traceability | 1/2 |
| Config Audit Log | 1/2 |
| AI Explainability | 1/2 |

---

## Lo Que Está Bien (Mejoras desde v1)

- IDOR en NotificacionService cerrado (CRITICAL-01)
- N+1 KPI batched con Promise.allSettled (CRITICAL-03)
- Logout → Redis blocklist → middleware check completo (HIGH-01)
- Redis distributed lock en scanAndEnqueue (HIGH-03)
- `:any` reducido de ~1,151 a ~154 en prod
- IngestionDashboard switcheado a versión refactorizada (757L)
- ProfileTab extraído de Perfil.tsx (1,534 → 1,368L)
- Graceful shutdown correcto (3 WS + BullMQ + HTTP)
- Health checks 3-tier funcionando
- Console.log debt resuelto en frontend
- CI gate bloqueante para deploy
- CSRF + Helmet + Rate limit en endpoints sensibles
- Event Reconstruction y Raw/Calculated separation excelentes (2/2)

---

*Generado: 2026-04-05 — Full Audit v2 con audit-dobacksoft v9.0-CLOSABLE*
