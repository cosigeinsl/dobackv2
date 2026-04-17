# AUDIT-v15-KARPATHY — Closure Plan

**Fecha:** 2026-04-17
**HEAD:** `8c579120`
**Responsable:** Antonio Hermoso González

---

## Contrato del Agente — A0 Synthesis

**Objetivo:** Consolidar duplicados confirmados por Judgment Day, trazar delta vs v14, clasificar todos los findings por 4 ejes, producir un plan ejecutable de 3 sprints con esfuerzo realista.

**Evidencia revisada:** 00-BASELINE.md, 07-JUDGMENT-DAY.md, wave1-T1..T3, wave2-T4..T8/T12, wave3-T9..T11, wave4-S1..S3, v14-FULL/02-CLOSURE-PLAN.md, v14-FULL/RISK-REGISTER.md

**Preguntas que responde:** ¿Qué se cierra esta semana? ¿Qué va en 30 días? ¿Qué va en 90 días? ¿Qué se acepta? ¿Qué queda en el Risk Register?

---

## Sección 0 — Consolidaciones Post Judgment Day

### FINDING-V15-MATHRANDOM (canónico)
**Fuente:** T2-09 + T4-02 + T10-NEW-03 (3 findings, mismo problema raíz)
**Descripción:** Datos generados con `Math.random()` en endpoints productivos del panel y reportes de emergencia.
**Archivos afectados:**
- `backend/src/controllers/PanelController.ts:57-59, 195, 462-466, 500-508, 543-553` — 3 endpoints panel activos
- `backend/src/services/emergencyReportsService.ts:136-155` — /api/reports/emergency (5 endpoints)
- `backend/src/services/DailySummaryUnifiedService.ts` — path adicional confirmado por T10
**Severity:** HIGH | **Domain:** data-integrity | **Action:** FIX | **Classification:** problema real
**Esfuerzo FIX mínimo:** 1h (retornar null/501) — FIX real (queries Prisma): 2-3 días
**Criterio:** `grep -rn "Math\.random()" backend/src/controllers/PanelController.ts backend/src/services/emergencyReportsService.ts` → 0 resultados

---

### T6-05 ObservabilityPage (reducido, canónico T9-02)
**T6-05 SpeedTab:** severidad reducida a LOW — dead code, no en producción (confirmado T9-05). FIX: borrar `ExecutiveKPIDashboard.tsx` + `SpeedTab.tsx`.
**T6-05 ObservabilityPage:** DUPLICATE-OF T9-02. Canónico es T9-02 (evidencia más completa, líneas 822-831 y 1105).

---

### FINDING-V15-PANEL-TRAINING (canónico)
**Fuente:** T8-01 + T10-NEW-04 (PanelService sin filtro TRAINING)
**Descripción:** `PanelService.getSessionsWithGps` y `getVehiclesWithSessions` no excluyen sesiones con `type = 'TRAINING'`. `DailySummaryUnifiedService` también afectado (T10-NEW-04).
**Archivos afectados:**
- `backend/src/services/PanelService.ts` — getSessionsWithGps, getVehiclesWithSessions
- `backend/src/services/DailySummaryUnifiedService.ts:107-119`
**Severity:** MEDIUM | **Domain:** data-integrity | **Action:** FIX | **Classification:** problema real
**Esfuerzo:** 30 min (añadir `type: { not: 'TRAINING' }` en 3 queries)
**Criterio:** `grep -n "type.*not.*TRAINING" backend/src/services/PanelService.ts backend/src/services/DailySummaryUnifiedService.ts` → ≥ 3 resultados

---

## Sección 1 — Sprint 1 (CERRAR AHORA — 1 semana, ~20h)

### Criterio de entrada Sprint 1
- Severity CRITICAL + HIGH tipo FIX
- HIGH multi-tenant / security / data-integrity
- MEDIUMs FIX ≤ 30 min sin dependencias (quick wins)

| # | Finding ID | Sev | Domain | Action | Class. | Block | Archivo principal | Esfuerzo | Deps |
|---|-----------|-----|--------|--------|--------|-------|-------------------|----------|------|
| 1 | **T3-01** | HIGH | multi-tenant | FIX | problema real | B1 | `sessions.routes.ts:513-514` | 30 min | — |
| 2 | **FINDING-V15-MATHRANDOM** | HIGH | data-integrity | FIX | problema real | B3/B4 | PanelController + emergencyReportsService | 1-2h (mínimo: 501/null) | — |
| 3 | **T5-01** | HIGH | operations | FIX | problema real | B7 | `docker-compose.yml` | 15 min + 24h monitor | — |
| 4 | **T2-12** | HIGH | data-integrity | FIX | problema real | B3 | `StabilityController.ts:933-966` | 30 min (501) / 3-4h (PDF real) | — |
| 5 | **T9-02** | HIGH | data-integrity | FIX | problema real | B5 | `ObservabilityPage.tsx:822-831, 1105` | 1h | — |
| 6 | **T11-01** | HIGH | operations | FIX | problema real | B5 | `Login.tsx:200-222` | 1-2h | — |
| 7 | **T5-02** | HIGH | data-integrity | FIX | problema real | B7 | `upload-to-events.test.ts` | 4-8h | — |
| 8 | **T4-01** | HIGH | data-integrity | FIX | problema real | B4 | `AdvancedKPIService.ts:278-303` | 30 min | — |
| 9 | **S2-01** | HIGH | audit | FIX | problema real | B9 | `admin.ts` delete-all-data handlers | 1-2h | — |
| 10 | **S2-02** | MEDIUM | audit | FIX | problema real | B9 | `auditTrailController.ts` eventSnapshots | 30 min | — |
| 11 | **T9-01** | MEDIUM | architecture | FIX | problema real | B9 | `UnifiedAdmin.tsx:342-356` | 2h | — |
| 12 | **FINDING-V15-PANEL-TRAINING** | MEDIUM | data-integrity | FIX | problema real | B4/B8 | PanelService + DailySummaryUnifiedService | 30 min | — |
| 13 | **T6-05 SpeedTab** | LOW | architecture | FIX | mejora deseable | B5 | ExecutiveKPIDashboard.tsx + SpeedTab.tsx | 10 min | — |
| 14 | **T2-05** | MEDIUM | data-integrity | FIX | mejora deseable | B4 | `pdfEngine/data/MetricsCalculator.ts` | 30 min | — |
| 15 | **T2-07** | MEDIUM | security | FIX | problema real | B2 | `ingestion.ts` ~11 catch blocks | 2-3h | — |
| 16 | **T4-03** | MEDIUM | performance | FIX | mejora deseable | B2 | `IngestionService.ts:122-138` | 15 min | — |
| 17 | **T3-02** | MEDIUM | multi-tenant | FIX | problema real | B1 | `requireOrg.ts:70` | 15 min | — |
| 18 | **T8-02** | LOW | security | FIX | mejora deseable | B8 | `env.ts:577-579` | 15 min | — |

**Sprint 1 total:** 18 findings | Esfuerzo estimado: ~17-22h

**Impacto al cerrar Sprint 1:**
- 0 endpoints con Math.random() sirviendo datos al cliente
- IDOR multi-tenant cerrado
- PostgreSQL bajo mem_limit en VPS
- Login.tsx con type="email" → E2E Playwright desbloqueado
- Upload/CAN pipeline tiene test activo
- Audit log en acciones destructivas

---

## Sección 2 — Sprint 2 (CERRAR DESPUÉS — 30 días, ~30h)

| # | Finding ID | Sev | Domain | Action | Class. | Esfuerzo |
|---|-----------|-----|--------|--------|--------|----------|
| 19 | T3-03 (rate limit auth) | MEDIUM | security | FIX | mejora deseable | 20 min |
| 20 | T2-02 (ObservabilityController Prisma directo) | MEDIUM | architecture | FIX | mejora deseable | 4-6h |
| 21 | T2-03 (ReportsController Puppeteer) | MEDIUM | architecture | FIX | mejora deseable | 2-3h |
| 22 | T2-11 (TSC-excluidos en disco) | MEDIUM | architecture | FIX | mejora deseable | 3h |
| 23 | T4-04 (training merge GPS fuera de tx) | MEDIUM | data-integrity | FIX | problema real | 1-2h |
| 24 | T5-03 (events + vehicles tests skipeados) | MEDIUM | data-integrity | FIX | problema real | 1 día |
| 25 | T5-04 (guardrails ratchet) | MEDIUM | multi-tenant | FIX | problema real | 4h |
| 26 | T5-06 (deploy sin health check) | MEDIUM | operations | FIX | problema real | 1h |
| 27 | T6-01 (AuthContext double-refresh) | MEDIUM | architecture | FIX | mejora deseable | 2-4h |
| 28 | T6-04 (URL base duplicada) | MEDIUM | architecture | FIX | mejora deseable | 30 min |
| 29 | T6-06 (organizationId como query param) | MEDIUM | multi-tenant | FIX | problema real | 30 min |
| 30 | T6-07 (GLOBAL_ADMIN en allowedRoles) | MEDIUM | security | FIX | mejora deseable | 30 min |
| 31 | T9-03 (AdminAPI.getAdminStats stub) | MEDIUM | data-integrity | FIX | problema real | 2-4h |
| 32 | S2-03 (override inputSnapshot vacío) | MEDIUM | audit | FIX | problema real | 1-2h |
| 33 | S2-04 (auditMiddleware en 14 módulos) | MEDIUM | audit | FIX | mejora deseable | 2h |
| 34 | S2-05 (KPIs sin sessionIds) | MEDIUM | audit | FIX | mejora deseable | 1-2d |
| 35 | T4-05 (300s tx root cause) | MEDIUM | performance | DESIGN | mejora deseable | 1-2d |
| 36 | T10-NEW-01 (EWMA vs aritmético velocidadPromedio) | MEDIUM | data-integrity | FIX | mejora deseable | 30 min (doc) / 2h (fix) |
| 37 | T4-06 (getStoredKPIs organizationId mutable) | LOW | multi-tenant | FIX | mejora deseable | 30 min |
| 38 | T9-06 (vehicleStats siempre 0/0) | LOW | architecture | FIX | problema real | 30 min |
| 39 | T2-06 (7 `:any` en producción) | LOW | architecture | FIX | mejora deseable | 2-3h |
| 40 | T10-NEW-02 (SPEED_EXCESS_NO_EVIDENCE) | LOW | data-integrity | FIX | mejora deseable | 15-30 min |
| 41 | T8-01 (PanelService TRAINING — duplicado en S1 como PANEL-TRAINING) | — | — | — | — | incluido en S1 |
| 42 | T9-04 (AdminAPI stubs) | MEDIUM | architecture | ACCEPT | mejora deseable | → Risk Register |
| 43 | T4-07 (riskZoneAnalysis Math.random) | LOW | data-integrity | FIX | problema real | 30 min (prod guard) |
| 44 | T2-08 (empty catch blocks) | LOW | architecture | FIX | problema real | 15 min |
| 45 | T2-10 (performAnalysisOld dead code) | LOW | architecture | FIX | detalle cosmético | 5 min |
| 46 | T2-13 (emails hardcoded) | LOW | architecture | FIX | detalle cosmético | 5 min |
| 47 | T9-05 (SpeedTab + ExecutiveKPIDashboard) | LOW | architecture | FIX | mejora deseable | 30 min (incluido en S1) |
| 48 | T6-08 (/debug/daily sin rol) | LOW | security | FIX | mejora deseable | 30 min |
| 49 | T5-05 (pre-commit hook siempre exit 0) | LOW | operations | FIX | mejora deseable | 30 min (cuando TS deuda baje) |
| 50 | T5-07 (coverage thresholds bajos) | LOW | operations | ACCEPT | mejora deseable | → ratchet orgánico |
| 51 | T2-05 (haversine duplicado) | incluido S1 | — | — | — | — |

**Sprint 2 total:** ~22 findings activos | Esfuerzo estimado: ~25-35h

---

## Sección 3 — Sprint 3 (90 días — refactors estructurales)

| # | Finding ID | Sev | Action | Descripción | Esfuerzo |
|---|-----------|-----|--------|-------------|----------|
| S3-1 | T2-01 | HIGH | REFACTOR | ingestion.ts 49 queries → IngestionQueryService | 3-5 días |
| S3-2 | T2-04 | HIGH | REFACTOR | KPI cluster 7 servicios / 4000 LOC → unificar bajo KPIEngine | 5-7 días |
| S3-3 | T6-02 (T6-03 en v15) | HIGH | REFACTOR | SessionsAndRoutesView 3.275 LOC → decomposición | 3-5 días |
| S3-4 | T5-06 guardrails | MEDIUM | FIX | Audit manual 132 candidatos orgId AST + activar scanner bloqueante | 1-2 días |
| S3-5 | T11-04 | MEDIUM | REFACTOR | Nav component consolidación (3 estructuras → 1) | 2-3 días |
| S3-6 | T11-05 | MEDIUM | REFACTOR | MUI+Tailwind coexistencia limpia | 3-4 días |
| S3-7 | T12-04 | MEDIUM | DESIGN | API docs top 20 endpoints | 2-3 días |
| S3-8 | S2-05 | MEDIUM | FIX | AdvancedVehicleKPI + sessionIds + algorithmVersion (si no cerrado en S2) | 1-2 días |

**Sprint 3 total:** 8 items | Esfuerzo estimado: ~25-35 días persona

---

## Sección 4 — ACCEPT → Risk Register

| Finding | Sev | Razón |
|---------|-----|-------|
| T9-04 (AdminAPI 5 stubs) | MEDIUM | Deuda declarada explícitamente. Backend no expone esos endpoints. Bajo impacto actual. |
| T5-07 (coverage thresholds bajos) | LOW | Ratchet progresivo activo. Cierra orgánicamente con T5-02/T5-03 y activación de tests. |
| T5-05 (pre-commit exit 0) | LOW | CI ya tiene el gate real (tsc bloqueante). Feedback tardío pero no riesgo de producción. |

---

## Sección 5 — Exit Criteria v15

```
✅ 0 CRITICAL con estado OPEN
✅ 0 endpoints productivos retornando Math.random() (FINDING-V15-MATHRANDOM cerrado)
✅ T3-01 IDOR cerrado — test multi-org confirma 0 leak
✅ T5-01 PostgreSQL mem_limit en docker-compose.yml
✅ T11-01 Login.tsx type="email" → Playwright login pasa en 3 viewports
✅ T9-02 ObservabilityPage sin mock data como fallback
✅ S2-01 AuditLog en delete-all-data / delete-vehicle-data
✅ ≤3 HIGH con estado OPEN (cada uno con plan + fecha)
✅ Risk Register actualizado con NEW/RETIRED items
✅ Delta Report vs v14 producido (04-DELTA-REPORT.md)
✅ Todos los findings tienen 4 ejes (Severity × Domain × Action × Classification)
✅ Todas las inferencias marcadas con INFERENCIA: en wave files
✅ Todo agente abrió su output con el bloque "Contrato del agente" — verificado en 07-JUDGMENT-DAY.md
```

---

## Sección 6 — Priority Map Sprint 1 (tabla ejecutiva)

| Prioridad | Finding | Archivo | Esfuerzo | Cómo verificar |
|-----------|---------|---------|----------|----------------|
| 1 | T3-01 IDOR events-summary | `sessions.routes.ts:513` | 30 min | Test cross-org sessionId → `{ clusters: [] }` |
| 2 | T5-01 PostgreSQL mem_limit | `docker-compose.yml` | 15 min | `grep mem_limit docker-compose.yml` → 6 servicios |
| 3 | FINDING-V15-MATHRANDOM (panel) | `PanelController.ts:462` | 1h mínimo | `grep Math.random PanelController.ts` → 0 |
| 4 | FINDING-V15-MATHRANDOM (emergency) | `emergencyReportsService.ts:136` | 30 min | POST /emergency/daily-summary → 501 |
| 5 | T2-12 PDF corrupto | `StabilityController.ts:961` | 30 min (501) | `curl /heatmap/export \| head -c 4` → `%PDF` o 501 |
| 6 | T9-02 ObservabilityPage mock | `ObservabilityPage.tsx:822` | 1h | CPU field muestra `—` cuando API retorna null |
| 7 | T4-01 AdvancedKPIService TRAINING | `AdvancedKPIService.ts:278` | 30 min | `grep type.*not.*TRAINING AdvancedKPIService.ts` → 2 |
| 8 | T11-01 Login.tsx type email | `Login.tsx:200` | 1h | Playwright login PASS en 3 viewports |
| 9 | S2-01 AuditLog destructivos | `admin.ts` delete handlers | 1-2h | DELETE all-data → `SELECT COUNT(*) FROM "AuditLog"` sube |
| 10 | T9-01 updateVehicle | `UnifiedAdmin.tsx:342` | 2h | Network tab muestra PUT /api/vehicles/:id |
| 11 | T5-02 upload-to-events test | `upload-to-events.test.ts` | 4-8h | `npx jest upload-to-events` → PASS |
| 12 | FINDING-V15-PANEL-TRAINING | `PanelService.ts:8-12` | 30 min | `grep type.*not.*TRAINING PanelService.ts` → ≥2 |
| 13 | T3-02 ADMIN cross-org | `requireOrg.ts:70` | 15 min | ADMIN sin org + header → 403 |
| 14 | T2-07 error.message leak | `ingestion.ts` catch blocks | 2h | `grep error.message ingestion.ts` → 0 |
| 15 | T6-05 SpeedTab dead code | ExecutiveKPIDashboard.tsx | 10 min | `grep SpeedTab frontend/src` → 0 |
| 16 | T2-05 haversine duplicada | `MetricsCalculator.ts:19` | 30 min | `grep function haversineMeters MetricsCalculator.ts` → 0 |
| 17 | T4-03 N+1 scanAndEnqueue | `IngestionService.ts:122` | 15 min | `grep findUnique.*org IngestionService.ts` → 0 en loop |
| 18 | T8-02 PIN plaintext | `env.ts:577` | 15 min | Arranque con PIN sin bcrypt → process.exit(1) |

---

## Sección 7 — Estimación de Esfuerzo Total

| Sprint | Items | Esfuerzo estimado |
|--------|-------|-------------------|
| Sprint 1 (1 semana) | 18 | 17-22h |
| Sprint 2 (30 días) | ~22 | 25-35h |
| Sprint 3 (90 días) | 8 refactors | 25-35 días persona |
| ACCEPT | 3 | → Risk Register |

---

*Closure Plan v15-KARPATHY — A0 Synthesis — 2026-04-17*
