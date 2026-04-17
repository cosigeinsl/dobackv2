# AUDIT-v15-KARPATHY — Delta Report vs v14-FULL

**Fecha:** 2026-04-17
**HEAD:** `8c579120`
**Baseline prev:** v14-FULL (`3e7c6c73`, 2026-04-16)
**Delta commits:** 26

---

## Metodología

Cada finding v15 se compara con v14 por área + file path + tipo de problema (no por ID exacto).
- **NEW** — no existía en v14
- **RECURRING** — existía y sigue sin resolver (continúa en Sprint activo)
- **FIXED-VERIFIED** — existía en v14, verificado CLOSED en HEAD v15
- **REGRESSED** — fue marcado cerrado o aceptado en v14 pero re-emerge en v15

---

## 1. Findings FIXED-VERIFIED en v15 (re-verificados desde HEAD)

Estos items estaban en Sprint 1/2 de v14 y se confirman CLOSED en `8c579120`:

| ID v14 | Descripción | Verificado por |
|--------|-------------|----------------|
| T4-01 (v14) | processPendingJobs per-org filter | T4 v15: `IngestionProcessor.ts:152-168` — filtro confirmado |
| T4-05 (v14) | Session dedup startTime | T4 v15: `ProcessorDataPersistence.ts:415-446` — dedup confirmado |
| T10-01/02 | TRAINING filters en KPIsCalculatorService, kpiCalculator | T10 v15: 8 ocurrencias confirmadas |
| T10-04 | DashboardService TRAINING filter + direct orgId | T10 v15: 5 ocurrencias DashboardService confirmadas |
| T10-06 | WebfleetReportDataService TRAINING filter | T10 v15: 3 ocurrencias confirmadas |
| T10-07 | avgResponseTime Math.random → null | T10 v15: `ExecutiveDashboardService.ts:207-209` confirmado |
| T10-05 | ExecutiveDashboard Madrid TZ | T10 v15: `getMadridDayBounds` confirmado |
| T6-03 (v14) | queryKeys factory | T2/T6 v15: `frontend/src/constants/queryKeys.ts` confirmado |
| T6-04 (v14) | NotificationContext dead code | T1/T6 v15: no presente en codebase |
| T6-05 (v14) | FirmwareLabPage dead code | T1/T6 v15: no presente en codebase |
| T7-03 (v14) | CostGuard persist in Redis | T7 v15: `CostGuard.ts:9` confirmado |
| T9-03 (v14) | Pipeline monitoring → admin menu | T9 v15: `Navigation.tsx:686` confirmado |
| T5-04 (v14) | WebSocket unsubscribers | T5 v15: `commandCenterWebSocket.ts:127,569` confirmado |
| T11-01 (v14) | EventsSummaryTab h-500 responsive | T11 v15: `h-[300px] lg:h-[500px]` confirmado |
| T11-06 (v14) | Delete confirmation dialogs | T11 v15: `window.confirm()` en handleDeleteUser/Vehicle confirmado |
| T11-07 (v14) | /data-consistency role guard | T11 v15: `routes.tsx:606-612` con `allowedRoles=['ADMIN']` confirmado |
| T9-01 (v14) | UnifiedAdmin fake delete → real API | T9 v15: `AdminAPI.deleteUser/Vehicle()` real confirmado |
| H-SEC-6 | GLOBAL_ADMIN bypass | T3 v15: `requireOrg.ts:138-184` confirmado |
| T3-01 (v14) | ADMIN cross-org audit log | T3 v15: `requireOrg.ts:74-91, 144-167` confirmado |
| T5-02 (v14) | Integration tests in CI | T5 v15: CI bloqueante confirmado, tests activos |
| T5-03 (v14) | Coverage thresholds bump | T5 v15: `jest.config.js` functions 46, lines 39 |
| T10-03 (v14) | Speed-check convergencia | T10 v15: fuera de scope confirmado CLOSED |
| T8 schema (v14) | 6 onDelete mismatches Training | T8 v15: 0 divergencias en HEAD — corregidas en migraciones |
| DATA-08 (v14) | Archivos raw no ingeridos | RISK-13: RETRACTADO — error de análisis |

**Total FIXED-VERIFIED: 24 items**

---

## 2. Findings RECURRING (v14 Sprint 2/3 PARTIAL o OPEN en v15)

| ID v15 | Hereda de v14 | Estado v14 | Estado v15 |
|--------|---------------|------------|------------|
| T2-01 | T2-01 v14 | Sprint 3 OPEN | RECURRING — 49 queries Prisma en ingestion.ts sin cambios |
| T2-04 | T2-04 v14 | Sprint 2/3 PARTIAL | RECURRING — KPI cluster 7 servicios, `kpis-temp.ts` sin borrar |
| T4-01 v15 | T4-01 diff. en v14¹ | — | RECURRING — `AdvancedKPIService` range/alltime path sin filtro TRAINING |
| T4-02 | T10-07 v14 (partial) | Sprint 1 parcial | RECURRING — `emergencyReportsService` Math.random activo (v14 cerraba otro Math.random) |
| T2-09 → FINDING-V15-MATHRANDOM | v14 no auditó PanelController | — | NEW (ver nota en bloque 3) |
| T5-06 | T5-06 v14 | Sprint 3 PARTIAL | RECURRING — guardrails scanner sigue informativo (continue-on-error) |
| T6-02 | T6-02 v14 | Sprint 3 OPEN | RECURRING — SessionsAndRoutesView 3.275 LOC sin refactor |
| T11-04 | T11-04 v14 | Sprint 3 OPEN | RECURRING — Nav component consolidación pendiente |
| T11-05 | T11-05 v14 | Sprint 3 OPEN | RECURRING — MUI+Tailwind !important cleanup pendiente |
| T12-04 | T12-04 v14 | Sprint 3 OPEN | RECURRING — API docs top 20 endpoints pendiente |
| T5-01 v15 | T5-01 v14 (PARTIAL) | Sprint 1 PARTIAL | REGRESSED (ver bloque 4) |

¹ T4-01 v14 era `processPendingJobs` (CLOSED). T4-01 v15 es `AdvancedKPIService` (distinto path, mismo dominio) — es un nuevo finding en el mismo dominio.

**Total RECURRING: 10 items**

---

## 3. Findings NEW en v15 (no cubiertos por v14)

| ID v15 | Dominio | Severidad | Descripción |
|--------|---------|-----------|-------------|
| FINDING-V15-MATHRANDOM | data-integrity | HIGH | Consolidado: T2-09 + T4-02 + T10-NEW-03 — Math.random en panel, emergency reports, DailySummary |
| T3-01 v15 | multi-tenant | HIGH | IDOR en `/api/sessions/events-summary` — sessionId sin validación de org |
| T3-02 | multi-tenant | MEDIUM | ADMIN sin orgId puede acceder a CUALQUIER org via x-organization-id header |
| T3-03 | security | MEDIUM | Dos rate limiters de auth en conflicto (10000/min en dev effectivo) |
| T2-02 | architecture | MEDIUM | ObservabilityController + ProcessingTrackingController acceden a Prisma directamente |
| T2-03 | architecture | MEDIUM | ReportsController instancia Puppeteer directamente |
| T2-05 | data-integrity | MEDIUM | 4 implementaciones haversine independientes — MetricsCalculator diverge |
| T2-07 | security | MEDIUM | error.message interno expuesto en HTTP responses (ingestion.ts) |
| T2-11 | architecture | MEDIUM | 8 archivos TSC-excluidos en disco (3940 LOC) + reprocess.ts sin typecheck |
| T2-12 | data-integrity | HIGH | exportHeatmapPDF retorna texto plano como application/pdf |
| T4-03 | performance | MEDIUM | N+1 en scanAndEnqueue (findMany + loop findUnique por org) |
| T4-04 | data-integrity | MEDIUM | Training merge GPS fuera de transacción |
| T4-05 | performance | MEDIUM | 300s transaction oculta root cause (N inserts secuenciales) |
| T4-06 | multi-tenant | LOW | getStoredKPIs con organizationId mutable (estado implícito) |
| T4-07 | data-integrity | LOW | riskZoneAnalysisService Math.random (inferencia — no confirmado montado) |
| FINDING-V15-PANEL-TRAINING | data-integrity | MEDIUM | PanelService sin filtro TRAINING (T8-01 + T10-NEW-04 consolidados) |
| T5-02 v15 | data-integrity | HIGH | Upload+CAN pipeline 0 tests activos (describe.skip) |
| T5-03 v15 | data-integrity | MEDIUM | events + vehicles integration tests skipeados |
| T5-04 v15 | multi-tenant | MEDIUM | Guardrails scanner sin ratchet — 132 violations no bloquean CI |
| T5-05 | operations | LOW | Pre-commit hook no bloquea (exit 0 siempre) |
| T5-06 v15 | operations | MEDIUM | Deploy sin post-deploy health check |
| T6-01 | architecture | MEDIUM | AuthContext double-refresh en inicialización |
| T6-04 v15 | architecture | MEDIUM | URL base API duplicada en dos archivos config |
| T6-06 | multi-tenant | MEDIUM | VelocityMapWithDGTFilters envía organizationId como query param |
| T6-07 | security | MEDIUM | GLOBAL_ADMIN no incluido en allowedRoles de rutas admin |
| T6-08 | security | LOW | /debug/daily sin restricción de rol |
| T9-01 v15 | architecture | MEDIUM | handleSaveVehicle llama updateUser en vez de updateVehicle |
| T9-02 | data-integrity | HIGH | ObservabilityPage mock data (CPU/memoria/testSuites) como fallback |
| T9-03 v15 | data-integrity | MEDIUM | AdminAPI.getAdminStats() stub con zeros — panel admin siempre "GOOD" |
| T9-04 | architecture | MEDIUM | 5 stubs AdminAPI (ACCEPT) |
| T9-05 | architecture | LOW | SpeedTab mock data dead code en ExecutiveKPIDashboard |
| T9-06 | architecture | LOW | Vehículo stats siempre 0/0 en dashboard admin |
| T10-NEW-01 | data-integrity | MEDIUM | KPI velocidadPromedio diverge del raw GPS (EWMA vs aritmético) |
| T10-NEW-02 | data-integrity | LOW | SPEED_EXCESS_NO_EVIDENCE excluido del KPI excesosVelocidad |
| T11-01 v15 | operations | HIGH | Login.tsx sin type="email" — 16/19 Playwright tests fallan |
| T2-06 | architecture | LOW | 7 `: any` en producción (mejora desde ~9 v14) |
| T2-08 | architecture | LOW | 2 empty catch blocks — comentar intencionalidad |
| T2-10 | architecture | LOW | performAnalysisOld 90 LOC dead code en AIController |
| T2-13 | architecture | LOW | AutomatedReports con emails hardcoded |
| T8-02 | security | LOW | TRAINING_ADMIN_PIN plaintext no bloquea arranque |
| S2-01 | audit | HIGH | Acciones destructivas (delete-all-data) sin AuditLog |
| S2-02 | audit | MEDIUM | eventSnapshots: [] en audit trail aunque modelo tiene datos |
| S2-03 | audit | MEDIUM | Overrides manuales con inputSnapshot vacío — pierde evidencia |
| S2-04 | audit | MEDIUM | auditMiddleware ausente en 14 módulos (sesiones, reportes, KPIs) |
| S2-05 | audit | MEDIUM | KPIs en AdvancedVehicleKPI sin sessionIds — no reconstructibles |

**Total NEW: ~45 items** (incluyendo consolidados y ACCEPT)

---

## 4. Findings REGRESSED en v15

| ID v15 | Hereda de v14 | Estado v14 | Regresión |
|--------|---------------|------------|-----------|
| T5-01 v15 (PostgreSQL mem_limit) | T5-01 v14 | Sprint 1: PARTIAL (T5-01 original cerraba backend/frontend/db-backup/valhalla mem_limits) | v14 cerró los contenedores de aplicación pero omitió el servicio `db` (PostgreSQL). El finding reabre como REGRESSED porque el scope del cierre era "todos los mem_limits del VPS" y el DB quedó sin límite. |

**Total REGRESSED: 1 item**

---

## 5. Resumen del Delta

| Categoría | Cantidad |
|-----------|----------|
| FIXED-VERIFIED (24 cierres de v14 confirmados) | 24 |
| RECURRING (v14 Sprint 2/3 aún activos) | 10 |
| NEW (no cubiertos en v14) | ~45 |
| REGRESSED (PARTIAL de v14 que reabre) | 1 |

**Conclusión:** v15 confirma que el sprint de remediación entre v14 y v15 (26 commits) cerró efectivamente los items de Sprint 1 de v14 (con la excepción de T5-01 PostgreSQL). Los 10 items RECURRING son todos del Sprint 2/3 de v14 (refactors de largo plazo). Los ~45 NEW items reflejan la mayor profundidad de la auditoría v15 con la capa Karpathy + 4 nuevas capas de agentes (S1/S2/S3/T10 con queries directas a BD).

---

## 6. Notas sobre IDs duplicados entre ciclos

Los IDs T3-01, T4-01, T5-01, T5-02, T5-06, T6-03, T6-05, T9-01, T9-02, T9-03, T11-01 aparecen tanto en v14 como en v15 pero con significados distintos o parcialmente solapados:

- **T3-01 v14** = audit log cross-org (CLOSED) ≠ **T3-01 v15** = IDOR events-summary (NEW)
- **T4-01 v14** = processPendingJobs (CLOSED) ≠ **T4-01 v15** = AdvancedKPIService TRAINING (RECURRING en dominio, NEW en archivo)
- **T5-01 v14** = todos los mem_limits (PARTIAL) → **T5-01 v15** = PostgreSQL mem_limit gap (REGRESSED)
- **T5-02 v14** = CI integration tests (CLOSED) ≠ **T5-02 v15** = upload-to-events test skipeado (NEW)
- **T9-01 v14** = delete real (CLOSED) ≠ **T9-01 v15** = handleSaveVehicle updateUser error (NEW)
- **T11-01 v14** = EventsSummaryTab h-500 (CLOSED) ≠ **T11-01 v15** = Login.tsx type="email" (NEW)

El reuso de IDs entre ciclos es una limitación del esquema de numeración. En v15 se usan como referencias a los ciclos propios de cada agente.

---

*Delta Report v15-KARPATHY vs v14-FULL — 2026-04-17*
