# 01 — Findings Index · Audit v15-KARPATHY

**HEAD:** `8c579120` | **Fecha:** 2026-04-17 | **Gate:** PASS (07-JUDGMENT-DAY.md)  
**Baseline previa:** v14-FULL (`3e7c6c73`)  
**Primer ciclo con Behavioral Audit Principles (contrato Karpathy) activos.**

---

## 0. Resumen Ejecutivo

| Métrica | Valor |
|---------|-------|
| Agentes activos | 12 (T1–T12) + 3 estratégicos (S1–S3) |
| Total findings | **68** (0 CRITICAL / 13 HIGH / 32 MEDIUM / 22 LOW) |
| HIGH confirmados por A0 | 13 CONFIRMED · 1 CONFIRMED-REDUCED (T6-05) · 0 FALSE POSITIVE |
| Delta vs v14 | 24 FIXED-VERIFIED · 10 RECURRING · ~45 NEW · 1 REGRESSED (T5-01) |
| Risk register | 16 activos · 1 RETRACTADO (RISK-13) · 3 nuevos (RISK-15/16/17) |
| Veredicto gate | **PASS** — todos los agentes superaron validación de contrato |

**Puntuación global del producto (S1):** 3.2/5  
**Score de auditabilidad (S2):** 5.0/10  
**Nivel de riesgo global (S3):** HIGH

---

## 1. Organización de Waves y Agentes

| Wave | Agente | Dominio | Archivo fuente |
|------|--------|---------|----------------|
| Wave 1 | T1 | System Reconstruction & Git Archaeology | [wave1-T1-system.md](wave1-T1-system.md) |
| Wave 1 | T2 | Architecture & Code Quality | [wave1-T2-architecture.md](wave1-T2-architecture.md) |
| Wave 1 | T3 | Security & Multi-tenant | [wave1-T3-security.md](wave1-T3-security.md) |
| Wave 2 | T4 | Pipeline & Data Integrity | [wave2-T4-pipeline.md](wave2-T4-pipeline.md) |
| Wave 2 | T5 | Testing & Ops | [wave2-T5-testing-ops.md](wave2-T5-testing-ops.md) |
| Wave 2 | T6 | Frontend | [wave2-T6-frontend.md](wave2-T6-frontend.md) |
| Wave 2 | T7 | AI & Integrations | [wave2-T7-ai.md](wave2-T7-ai.md) |
| Wave 2 | T8 | Training Module | [wave2-T8-training.md](wave2-T8-training.md) |
| Wave 2 | T12 | Documentation | [wave2-T12-docs.md](wave2-T12-docs.md) |
| Wave 3 | T9 | Functional Completeness | [wave3-T9-functional.md](wave3-T9-functional.md) |
| Wave 3 | T10 | Data Quality | [wave3-T10-data.md](wave3-T10-data.md) |
| Wave 3 | T11 | Product & E2E | [wave3-T11-product.md](wave3-T11-product.md) |
| Wave 4 | S1 | Product Maturity Assessment | [wave4-S1-maturity.md](wave4-S1-maturity.md) |
| Wave 4 | S2 | Auditability & Traceability | [wave4-S2-auditability.md](wave4-S2-auditability.md) |
| Wave 4 | S3 | Risk & Value Assessment | [wave4-S3-risk.md](wave4-S3-risk.md) |

---

## 2. Índice de Findings por Severidad

### 2.1 HIGH (13 confirmados + 1 reducido)

| Finding ID | Agente | Descripción | Acción | Archivo fuente |
|-----------|--------|-------------|--------|----------------|
| **T2-01** | T2 | `ingestion.ts` — 49 queries Prisma directas en route handler | REFACTOR | [wave1-T2-architecture.md](wave1-T2-architecture.md) |
| **T2-04** | T2 | KPI cluster — 7 servicios / ~4000 LOC divergentes | REFACTOR | [wave1-T2-architecture.md](wave1-T2-architecture.md) |
| **T2-09** ★ | T2 | `PanelController.ts:462-466` — `Math.random()` en 3 endpoints productivos | FIX | [wave1-T2-architecture.md](wave1-T2-architecture.md) |
| **T2-12** | T2 | `exportHeatmapPDF` — `Buffer.from(pdfContent, 'utf8')` con `Content-Type: application/pdf` | FIX | [wave1-T2-architecture.md](wave1-T2-architecture.md) |
| **T3-01** | T3 | IDOR en `/api/sessions/events-summary` — sin filtro `organizationId` en rama `else` | FIX | [wave1-T3-security.md](wave1-T3-security.md) |
| **T4-01** | T4 | `AdvancedKPIService.getSessionsInRange/getAllSessions` — filtro `type: { not: 'TRAINING' }` ausente | FIX | [wave2-T4-pipeline.md](wave2-T4-pipeline.md) |
| **T4-02** | T4 | `emergencyReportsService.ts:136-155` — `Math.random()` data con HTTP 200 (comentario dice 501) | FIX | [wave2-T4-pipeline.md](wave2-T4-pipeline.md) |
| **T5-01** | T5 | `docker-compose.yml` — servicio `db` sin `mem_limit`; otros contenedores suman 2048 MB | FIX | [wave2-T5-testing-ops.md](wave2-T5-testing-ops.md) |
| **T5-02** | T5 | `upload-to-events.test.ts` en `describe.skip` — 0 tests activos en pipeline upload+CAN | FIX | [wave2-T5-testing-ops.md](wave2-T5-testing-ops.md) |
| **T6-03** | T6 | `SessionsAndRoutesView.tsx` — 3.275 LOC, 6 responsabilidades mezcladas | REFACTOR | [wave2-T6-frontend.md](wave2-T6-frontend.md) |
| **T6-05** *(reducido)* | T6 | SpeedTab dead code (ExecutiveKPIDashboard no importado) + ObservabilityPage mock (canónico: T9-02) | — | [wave2-T6-frontend.md](wave2-T6-frontend.md) |
| **T9-02** | T9 | `ObservabilityPage.tsx:822-831` — `mockSystemMetrics` como fallback (CPU/tests ficticios 2024) | FIX | [wave3-T9-functional.md](wave3-T9-functional.md) |
| **T10-NEW-03** *(dup. T2-09)* | T10 | `PanelController` `Math.random()` — verificación independiente de capa de datos | FIX | [wave3-T10-data.md](wave3-T10-data.md) |
| **T11-01** | T11 | Playwright `login()` usa `input[type="email"]`; MUI TextField renderiza `type="text"` → 16/19 tests fallan | FIX | [wave3-T11-product.md](wave3-T11-product.md) |

★ T2-09 es el canónico del par T2-09/T10-NEW-03 (DUPLICATE confirmado por A0).

### 2.2 Findings Consolidados por A0

| Consolidación | Findings incluidos | Canónico |
|--------------|-------------------|---------|
| **FINDING-V15-MATHRANDOM** | T2-09 + T4-02 + T10-NEW-03 | T2-09 |
| **FINDING-V15-PANEL-TRAINING** | T8-01 + T10-NEW-04 | fusión en Sprint 1 |
| ObservabilityPage mock | T6-05 (parte) + T9-02 | T9-02 |
| PanelService TRAINING | T8-01 + T10-NEW-04 | merge remediación |

### 2.3 MEDIUM (32 findings)

| Finding ID | Agente | Descripción | Archivo fuente |
|-----------|--------|-------------|----------------|
| T2-02 | T2 | ObservabilityController + ProcessingTrackingController con acceso directo a Prisma | [wave1-T2-architecture.md](wave1-T2-architecture.md) |
| T2-03 | T2 | ReportsController instancia Puppeteer directamente | [wave1-T2-architecture.md](wave1-T2-architecture.md) |
| T2-05 | T2 | 4 implementaciones de haversine (MetricsCalculator diverge) | [wave1-T2-architecture.md](wave1-T2-architecture.md) |
| T2-07 | T2 | `error.message` expuesto en respuestas HTTP (~11 catch blocks en ingestion.ts) | [wave1-T2-architecture.md](wave1-T2-architecture.md) |
| T2-11 | T2 | 8 archivos TSC-excluidos (3940 LOC) en disco sin uso | [wave1-T2-architecture.md](wave1-T2-architecture.md) |
| T3-02 | T3 | ADMIN sin orgId accede a cualquier org via `x-organization-id` header | [wave1-T3-security.md](wave1-T3-security.md) |
| T3-03 | T3 | Dos rate limiters conflictivos (10000/min efectivo en dev) | [wave1-T3-security.md](wave1-T3-security.md) |
| T4-03 | T4 | N+1 en `scanAndEnqueue` | [wave2-T4-pipeline.md](wave2-T4-pipeline.md) |
| T4-04 | T4 | Training merge GPS inserta fuera de transacción | [wave2-T4-pipeline.md](wave2-T4-pipeline.md) |
| T4-05 | T4 | Timeout 300s esconde N+1 como root cause → DESIGN | [wave2-T4-pipeline.md](wave2-T4-pipeline.md) |
| T5-03 | T5 | `events.integration.test.ts` + `vehicles.integration.test.ts` en skip | [wave2-T5-testing-ops.md](wave2-T5-testing-ops.md) |
| T5-04 | T5 | Guardrails scanner `continue-on-error: true` (132 violaciones críticas orgId) | [wave2-T5-testing-ops.md](wave2-T5-testing-ops.md) |
| T5-06 | T5 | Deploy sin post-deploy health check | [wave2-T5-testing-ops.md](wave2-T5-testing-ops.md) |
| T6-01 | T6 | AuthContext double-refresh en inicialización | [wave2-T6-frontend.md](wave2-T6-frontend.md) |
| T6-02 | T6 | `useOptimizedDataFetching` reimplementa React Query (caché global no se limpia en logout) | [wave2-T6-frontend.md](wave2-T6-frontend.md) |
| T6-06 | T6 | `VelocityMapWithDGTFilters` envía `organizationId` como query param con UUID hardcodeado | [wave2-T6-frontend.md](wave2-T6-frontend.md) |
| T6-07 | T6 | `GLOBAL_ADMIN` no incluido en `allowedRoles` de route guards | [wave2-T6-frontend.md](wave2-T6-frontend.md) |
| T7-01 | T7 | `/api/ai/*` endpoints sin rate limiter | [wave2-T7-ai.md](wave2-T7-ai.md) |
| T7-02 | T7 | `OpenAIResponsesService.chat()` usa `store: true` incondicionalmente | [wave2-T7-ai.md](wave2-T7-ai.md) |
| T7-04 | T7 | TomTom API key expuesta en URLs loggeadas | [wave2-T7-ai.md](wave2-T7-ai.md) |
| T7-05 | T7 | `EmbeddingService` falla silenciosamente en 401/403 (sin flag para BullMQ) | [wave2-T7-ai.md](wave2-T7-ai.md) |
| T9-01 | T9 | `handleSaveVehicle` llama `AdminAPI.updateUser()` en lugar de `updateVehicle()` | [wave3-T9-functional.md](wave3-T9-functional.md) |
| T9-03 | T9 | `AdminAPI.getAdminStats()` retorna zeros hardcodeados | [wave3-T9-functional.md](wave3-T9-functional.md) |
| T10-NEW-01 | T10 | `velocidadPromedio` usa EWMA en lugar de media aritmética (divergencia hasta 542%) | [wave3-T10-data.md](wave3-T10-data.md) |
| T10-NEW-04 | T10 | `DailySummaryUnifiedService` + `PanelService` sin filtro TRAINING | [wave3-T10-data.md](wave3-T10-data.md) |
| T12-01 | T12 | AGENTS.md declara `:any` "~1 archivo" vs realidad 37 archivos / 140 ocurrencias | [wave2-T12-docs.md](wave2-T12-docs.md) |
| T12-02 | T12 | README.md lista "Ant Design 5" (removido en v13) y dice 92 modelos (actual: 98) | [wave2-T12-docs.md](wave2-T12-docs.md) |
| T12-03 | T12 | CLAUDE.md/AGENTS.md/README.md no enlazan RUNBOOK, GOTCHAS, ADRs; `docs/04-auditorias/` no existe | [wave2-T12-docs.md](wave2-T12-docs.md) |
| T12-04 | T12 | `IngestionProcessor.ts` 1723 LOC, 0.46% comentarios | [wave2-T12-docs.md](wave2-T12-docs.md) |
| T12-05 | T12 | OpenAPI 11% cobertura funcional (88/802 endpoints con body schemas) | [wave2-T12-docs.md](wave2-T12-docs.md) |
| S2-01 | S2 | `delete-all-data` / `delete-vehicle-data` sin entrada en AuditLog BD | [wave4-S2-auditability.md](wave4-S2-auditability.md) |
| S2-04 | S2 | `auditMiddleware` ausente en 14 módulos de rutas (sessions, reports, kpis, events, geofences) | [wave4-S2-auditability.md](wave4-S2-auditability.md) |

### 2.4 LOW (22 findings)

| Finding ID | Agente | Descripción | Archivo fuente |
|-----------|--------|-------------|----------------|
| T2-06 | T2 | 7 `:any` en producción (7 ocurrencias) | [wave1-T2-architecture.md](wave1-T2-architecture.md) |
| T2-08 | T2 | 2 empty catch blocks | [wave1-T2-architecture.md](wave1-T2-architecture.md) |
| T2-10 | T2 | `performAnalysisOld` dead code en AIController | [wave1-T2-architecture.md](wave1-T2-architecture.md) |
| T2-13 | T2 | AutomatedReports con emails hardcodeados | [wave1-T2-architecture.md](wave1-T2-architecture.md) |
| T4-06 | T4 | `getStoredKPIs` usa `organizationId` mutable de instancia | [wave2-T4-pipeline.md](wave2-T4-pipeline.md) |
| T4-07 | T4 | `riskZoneAnalysisService` con `Math.random()` — INFERENCIA: montaje no confirmado | [wave2-T4-pipeline.md](wave2-T4-pipeline.md) |
| T5-05 | T5 | Pre-commit hook siempre exit 0 | [wave2-T5-testing-ops.md](wave2-T5-testing-ops.md) |
| T5-07 | T5 | Coverage thresholds bajos (branches 19%) → ACCEPT | [wave2-T5-testing-ops.md](wave2-T5-testing-ops.md) |
| T6-04 | T6 | Dos archivos duplican API base URL (`config.ts` + `config/env.ts`) | [wave2-T6-frontend.md](wave2-T6-frontend.md) |
| T6-08 | T6 | `/debug/daily` sin restricción de rol | [wave2-T6-frontend.md](wave2-T6-frontend.md) |
| T7-03 | T7 | TomTom API key leída via `process.env` directamente (bypasa config) | [wave2-T7-ai.md](wave2-T7-ai.md) |
| T8-01 | T8 | `PanelService.getSessionsWithGps/getVehiclesWithSessions` sin filtro TRAINING | [wave2-T8-training.md](wave2-T8-training.md) |
| T8-02 | T8 | `TRAINING_ADMIN_PIN` en plaintext no bloquea arranque en producción | [wave2-T8-training.md](wave2-T8-training.md) |
| T9-04 | T9 | 5 stubs en AdminAPI (Feature Flags, API Keys, Security Settings) → ACCEPT | [wave3-T9-functional.md](wave3-T9-functional.md) |
| T9-05 | T9 | `SpeedTab` / `ExecutiveKPIDashboard` dead code (no importado en árbol de rutas activo) | [wave3-T9-functional.md](wave3-T9-functional.md) |
| T9-06 | T9 | `vehicleStats` siempre 0/0 en admin dashboard | [wave3-T9-functional.md](wave3-T9-functional.md) |
| T10-NEW-02 | T10 | `SPEED_EXCESS_NO_EVIDENCE` no contabilizado en `excesosVelocidad` | [wave3-T10-data.md](wave3-T10-data.md) |
| T12-06 | T12 | Schema Prisma — 39 comentarios para 98 modelos, sin ERD conceptual | [wave2-T12-docs.md](wave2-T12-docs.md) |
| T12-07 | T12 | ADRs faltantes para Zustand vs Redux y coexistencia MUI+Tailwind | [wave2-T12-docs.md](wave2-T12-docs.md) |
| S2-02 | S2 | `auditTrailController` devuelve `eventSnapshots: []` aunque modelo existe | [wave4-S2-auditability.md](wave4-S2-auditability.md) |
| S2-03 | S2 | Overrides manuales persisten `inputSnapshot: {}` — pierde evidencia cuantitativa | [wave4-S2-auditability.md](wave4-S2-auditability.md) |
| S2-05 | S2 | `AdvancedVehicleKPI` sin referencia a sessionIds ni `algorithmVersion` | [wave4-S2-auditability.md](wave4-S2-auditability.md) |

---

## 3. Sprint 1 — Findings a Cerrar en 1 Semana (~17-22h)

| # | Finding(s) | Esfuerzo | Exit criterion |
|---|-----------|---------|----------------|
| 1 | **T3-01** IDOR events-summary | 30 min | `WHERE session.organizationId = req.orgId` filter + test multi-org |
| 2 | **FINDING-V15-MATHRANDOM** (T2-09 + T4-02 + T10-NEW-03) | 2h | 0 `Math.random()` en controllers/ y emergencyReportsService.ts |
| 3 | **T5-01** PostgreSQL `mem_limit` | 15 min | `grep mem_limit docker-compose.yml` devuelve 6 líneas |
| 4 | **T2-12** `exportHeatmapPDF` | 30 min | PDF real o 501 limpio |
| 5 | **T9-01** `handleSaveVehicle` → `vehicleAPI.update` | 15 min | Editar vehículo persiste correctamente |
| 6 | **T9-02** ObservabilityPage sin mock fallback | 1h | `mockSystemMetrics` y `mockTestSuites` eliminados de la lógica de fallback |
| 7 | **T11-01** `Login.tsx` `type="email"` | 15 min | `npx playwright test` ≥ 15 PASS |
| 8 | **T9-05** SpeedTab dead code delete | 10 min | -200 LOC |
| 9 | **S2-01** AuditLog en acciones destructivas | 1h | `SELECT` en AuditLog tras `delete-all-data` devuelve entrada |
| 10 | **S2-02** Exponer eventSnapshots en auditTrailController | 30 min | Endpoint audit trail devuelve snapshots reales |
| 11 | **T4-01** TRAINING filter AdvancedKPIService | 30 min | 2 líneas `type != 'TRAINING'` en getSessionsInRange / getAllSessions |
| 12 | **FINDING-V15-PANEL-TRAINING** (T8-01 + T10-NEW-04) | 30 min | PanelService + DailySummaryUnifiedService filtran TRAINING |
| 13 | **T3-02** dual auth rate limiter | 1h | Rate limiter unificado |
| 14-18 | MEDIUM FIX restantes (T2-05, T2-07, T4-03, T8-02, etc.) | 30-60 min c/u | Cierre de medios |

**Nota:** Después del ítem 7, la suite E2E corre y puede validar #1, #2, #5, #6 automáticamente.

---

## 4. Cross-Referencias del Judgment Day

| Par | Tipo | Resolución |
|-----|------|-----------|
| T2-09 ↔ T10-NEW-03 | EXACT DUPLICATE | Canónico: T2-09. T10-NEW-03 aporta verificación independiente de capa de datos. |
| T6-05 (ObservabilityPage) ↔ T9-02 | PARTIAL OVERLAP | Canónico: T9-02 (evidencia más completa con line 1105). T6-05 reducido a MEDIUM. |
| T6-05 (SpeedTab) ↔ T9-05 | CONFIRMED FALSE PATH | SpeedTab es dead code. Riesgo demotado a LOW. |
| T8-01 ↔ T10-NEW-04 | PARTIAL OVERLAP | PanelService: fix compartido. DailySummaryUnifiedService: exclusivo T10-NEW-04. |
| T4-01 ↔ T10-NEW-04 | DISTINCT | Servicios distintos (AdvancedKPIService vs DailySummary+PanelService). Ambos deben corregirse. |

---

## 5. Delta vs v14

Ver detalle completo en [04-DELTA-REPORT.md](04-DELTA-REPORT.md).

| Categoría | Count |
|-----------|-------|
| FIXED-VERIFIED (cerrados en HEAD) | 24 |
| RECURRING (refactors pendientes de v14) | 10 |
| NEW (nuevos en v15) | ~45 |
| REGRESSED | 1 — T5-01 PostgreSQL mem_limit (v14 cerró servicios parcialmente, `db` sin límite) |

---

## 6. Risk Register — Estado v15

Ver detalle completo en [RISK-REGISTER.md](RISK-REGISTER.md).

| ID | Sev | Estado | Novedad |
|----|-----|--------|---------|
| RISK-01 | MEDIUM | Active | strictNullChecks ON, noImplicitAny pendiente |
| RISK-02 | HIGH | Active | 56 god files estimados; top: enhancedPDFExportService 4556 LOC |
| RISK-06 | HIGH | Active | Bus factor 1 (902 commits, 3 aliases del mismo autor) |
| RISK-09 | LOW | Active (pendiente T11-01) | Condición de cierre: T11-01 + ≥15 Playwright PASS |
| RISK-12 | MEDIUM | Active (pendiente T4-04) | GPS merge training fuera de transacción |
| RISK-14 | HIGH | Active | VPS/local divergen; reingesta en curso |
| **RISK-15** | MEDIUM | **NEW** | AdminAPI stubs (Feature Flags, API Keys, Security Settings) |
| **RISK-16** | LOW | **NEW** | Coverage thresholds bajos — ratchet en progreso |
| **RISK-17** | LOW | **NEW** | Pre-commit hook decorativo (siempre exit 0) |
| RISK-13 | — | **RETRACTADO** | Error de análisis en 2026-04-17 |

---

## 7. Documentación Complementaria del Ciclo

| Documento | Propósito |
|-----------|-----------|
| [00-BASELINE.md](00-BASELINE.md) | Contexto del ciclo, stack, conteo de archivos, delta v14→v15 |
| [02-CLOSURE-PLAN.md](02-CLOSURE-PLAN.md) | Plan detallado Sprint 1/2/3 con owners y effort por finding |
| [03-STRATEGIC-DIAGNOSIS.md](03-STRATEGIC-DIAGNOSIS.md) | Madurez de producto (S1) + Auditabilidad (S2) + Riesgo y valor (S3) |
| [04-DELTA-REPORT.md](04-DELTA-REPORT.md) | Diff completo fixed/recurring/new/regressed vs v14 |
| [06-PRODUCT-AUDIT.md](06-PRODUCT-AUDIT.md) | Funcionalidad (T9) + Calidad de datos (T10) + Producto y E2E (T11) |
| [07-JUDGMENT-DAY.md](07-JUDGMENT-DAY.md) | Veredicto adversarial gate A0 — PASS |
| [08-EXECUTIVE-CLOSURE.md](08-EXECUTIVE-CLOSURE.md) | Semáforo por áreas, top 10 fortalezas, exit criteria v15 |
| [RISK-REGISTER.md](RISK-REGISTER.md) | 17 riesgos (16 activos + 1 retractado) |

---

*Documento producido por: A0 Document Assembly · v15-KARPATHY · 2026-04-17*
