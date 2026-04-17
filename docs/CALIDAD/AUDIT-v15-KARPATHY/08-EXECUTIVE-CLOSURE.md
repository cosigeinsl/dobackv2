# Executive Closure — Audit v15-KARPATHY

**Commit baseline:** `8c579120` | **Fecha:** 2026-04-17 | **Baseline previa:** v14-FULL (`3e7c6c73`)
**Primer ciclo con capa Karpathy activa** (Behavioral Audit Principles obligatorios).

---

## 1. Semáforo por áreas

| Área | Estado | Score | Resumen (1 línea) |
|------|--------|-------|-------------------|
| Seguridad & Multi-tenant | 🟡 ÁMBAR | 6.5/10 | Boundary sólido (0 violations handlers), pero IDOR en events-summary (GDPR real) y ADMIN null-orgId vector |
| Ingesta & Pipeline | 🟢 VERDE | 7.5/10 | CAN nativo + PostGIS sólidos; workaround Prisma 300s esconde root cause |
| Data Integrity (KPIs) | 🔴 ROJO | 2/5 | PanelController Math.random en producción (3 endpoints, 3 agentes lo confirman), EWMA divergencia 8-543%, TRAINING contamination parcial |
| Backend Architecture | 🟡 ÁMBAR | 6/10 | 27 god files (RISK-02), `PanelController` escupe mocks, `exportHeatmapPDF` devuelve texto con MIME PDF |
| Frontend & Product | 🟡 ÁMBAR | 6/10 | `handleSaveVehicle` roto silencioso, `ObservabilityPage` muestra mocks como métricas reales, 29 god components |
| AI & Integrations | 🟢 VERDE | 8/10 | T7-01/02/03 verificados CLOSED, CostGuard Redis activo, prompt injection guard OK |
| Testing & CI/CD | 🔴 ROJO | 4/10 | 16/19 E2E blind por selector MUI, upload/CAN sin tests, guardrails 132 violaciones NO bloquea CI |
| Operations / Infra | 🔴 ROJO | 5/10 | PostgreSQL sin `mem_limit` en VPS de 2GB (REGRESSED de v14 T5-01), sin post-deploy health check |
| Training Module | 🟢 VERDE | 8/10 | Auditability real (rulesSnapshot/inputSnapshot, lens versioning); módulo más sólido del repo |
| Admin Panel | 🟡 ÁMBAR | 6/10 | 10/15 módulos wired; edit vehículo roto, stats con zeros hardcoded |
| Documentation | 🟡 ÁMBAR | 6/10 | 16 ADRs + RUNBOOK sólidos, pero doc drift real (AGENTS.md miente sobre `:any`, README lista AntD fantasma) |

**Criterio:** 🟢 7-10 sólido / 🟡 4-6 gaps importantes / 🔴 0-3 riesgo crítico activo.

---

## 2. Top 10 fortalezas reales (proteger en Sprint 1)

1. **Auth + JWT httpOnly cookie** (`backend/src/middleware/auth.ts`, `backend/src/middleware/requireOrg.ts`) — único punto que lee `req.query.organizationId`. 0 violations de boundary detectadas por T3. H-SEC-6 CLOSED sigue verificado.
2. **Training module auditability** (`TrainingEvaluationRule` con `effectiveDate`/`expiryDate`, `SessionEvaluation` con `rulesSnapshot`/`inputSnapshot`, `LensVersioningService` append-only) — benchmark interno de cómo hacer rule versioning bien (T8, S2).
3. **FleetMind / OpenAI integration** (`CostGuard.ts` v2.0 Redis-persist, prompt injection guard, GPS coords excluded from vector store) — área limpia, diferenciador de valor percibido.
4. **Stability event pipeline + EventDetector** — T10 verificó que `stability events` de BD coinciden exactamente con el pipeline; no hay drift detectado.
5. **CAN native decoder** — decodificación propietaria Doback sin dependencias externas, pipeline de ingesta E2E funciona con 34.1M mediciones reales.
6. **Valhalla fallback chain** — timeout + fallback a límites estáticos documentados y funcionando.
7. **Runbook + GOTCHAS + 16 ADRs** (v13/v14 fixes) — mitigación real de bus factor 1, no performance. T12-01/02/03 CLOSED confirmados.
8. **orgId middleware como único punto de entrada** — disciplina arquitectónica mantenida durante 902 commits.
9. **Guardrails scanner AST** — aunque `continue-on-error`, la herramienta en sí es buena (T5-06). 132 candidatos legítimos vs 242 originales demuestra tuning serio.
10. **Closures v14 sólidas** — de 34 items del Closure Plan v14, 24 verificados FIXED en HEAD. Sprint 1 de v14 se ejecutó bien (Math.random avgResponseTime, TRAINING filters, speed convergence, Madrid TZ).

---

## 3. Top 10 riesgos reales (impacto × probabilidad)

| # | Finding | Impacto | Probabilidad |
|---|---------|---------|--------------|
| 1 | **T3-01 IDOR `/api/sessions/events-summary`** | GDPR/legal — otra org puede leer eventos de sesiones ajenas | Alta (endpoint público-autenticado) |
| 2 | **FINDING-V15-MATHRANDOM** (PanelController + emergency endpoints) | Datos inventados servidos a flotas de emergencia (clientes pagando) | Alta (endpoints montados ahora) |
| 3 | **T5-01 PostgreSQL sin `mem_limit`** en VPS 2GB | OOM del host durante turno crítico → caída total | Media-alta (ya probado en v14 con otros servicios) |
| 4 | **T2-12 `exportHeatmapPDF` MIME vs contenido** | Usuario descarga archivo corrupto creyendo PDF | Alta si alguien exporta |
| 5 | **T9-02 `ObservabilityPage` mocks fallback** | Admin toma decisiones con CPU/memoria ficticios | Alta (API lenta = fallback silencioso) |
| 6 | **T9-01 `handleSaveVehicle` llama `updateUser`** | Editar vehículo escribe en user silenciosamente | Alta (feature recientemente agregada) |
| 7 | **T10-NEW-01 EWMA velocidadPromedio divergencia 8-543%** | KPI falso en reportes operativos | Alta (todas las sesiones) |
| 8 | **S2-01 destructive admin actions sin AuditLog BD** | No hay forense si alguien borra datos de una org | Baja pero consecuencia catastrófica |
| 9 | **T5-02 Upload+CAN sin tests activos** | Regresiones silenciosas en ingestion (ya probado con timeout 300s) | Media |
| 10 | **T11-01 Playwright E2E blind 16/19** | Bug post-login no detectable hasta bug report de cliente | Alta (selector MUI) |

---

## 4. Preguntas abiertas que el repositorio no responde

El contrato Karpathy obliga a declarar silencios. Los agentes identificaron:

1. **¿`PanelController` está montado en rutas de producción del VPS?** Cross-validación T2/T4/T10 confirma código presente, pero verificar con `curl` al VPS.
2. **¿Cuántos usuarios `ADMIN` con `organizationId: null` existen en producción?** (T3 inferencia — vector requiere ADMIN malintencionado).
3. **¿EWMA es intencional en `velocidadPromedio` o es bug?** (T10-NEW-01). Si intencional → documentar; si bug → impacta 100% reports.
4. **¿TRAINING contamination en `AdvancedKPIService` afecta datos reales?** Local DB tiene 0 sesiones TRAINING; solo productivo puede confirmar.
5. **¿RISK-14 (local/VPS divergence post-reingesta) converge?** Reingesta en curso desde v14; estado actual no verificable sin acceso VPS.
6. **¿Timeout Prisma 300s esconde sesiones >200k measurements o es medida preventiva?** (T4-05 inferencia).
7. **¿`OpenAIResponsesService.chat()` tiene callers activos?** (T7 inferencia).
8. **¿`riskZoneAnalysisService` con Math.random está expuesto en ruta productiva?** (T4-07 inferencia).
9. **¿`GLOBAL_ADMIN` role tiene usuarios en prod?** (T6 no lo encontró en `allowedRoles`; vector latente).
10. **¿El módulo `Devices` tiene frontend activo?** T9 inferencia — backend-only.

---

## 5. Quick wins de 1 semana (Sprint 1 — ~17-22h)

Todos FIX ≤1h cada uno, cierran 18 findings:

| # | Finding | Esfuerzo | Resultado esperado |
|---|---------|----------|--------------------|
| 1 | T3-01 IDOR events-summary | 30 min | `WHERE session.organizationId = req.orgId` filter |
| 2 | FINDING-V15-MATHRANDOM (retirar endpoints o 501) | 2h | 4 endpoints dejan de devolver random |
| 3 | T5-01 PostgreSQL + Redis `mem_limit` | 15 min | docker-compose yml completo |
| 4 | T2-12 exportHeatmapPDF | 30 min | generar PDF real o retirar endpoint |
| 5 | T9-01 handleSaveVehicle → vehicleAPI.update | 15 min | edit de vehículos funciona |
| 6 | T9-02 ObservabilityPage sin fallback mocks | 1h | mostrar "—" en vez de mocks |
| 7 | T11-01 Login.tsx `type="email"` + TEST_ADMIN_PASSWORD | 15 min | 16 tests E2E desbloqueados |
| 8 | T6-05 SpeedTab dead code delete | 10 min | -200 LOC |
| 9 | S2-01 AuditLog destructive actions | 1h | BD trail en delete-all-data |
| 10 | S2-02 expose rulesSnapshot en controller | 30 min | audit trail endpoint completo |
| 11 | T4-01 TRAINING filter AdvancedKPIService | 30 min | 2 líneas `type != 'TRAINING'` |
| 12 | FINDING-V15-PANEL-TRAINING (PanelService + Daily) | 30 min | idem |
| 13 | T3-02 dual auth rate limiter | 1h | unificar limiter |
| 14-18 | MEDIUM FIX restantes (T2-05, T2-07, T4-03, T8-02, etc.) | 30-60 min c/u | cierre medios |

**Nota:** después de #7, la suite E2E corre y puede validar #1, #2, #5, #6 automáticamente.

---

## 6. Plan de 30 días (Sprint 2 — ~25-35h)

22 findings MEDIUM:

- Rate limiter conflicts consolidation
- Controller layer violations cleanup
- TSC-excluded files re-incorporados
- Deploy post-health check
- Guardrails ratchet (si no queda tiempo para audit manual de los 132)
- Integration tests skipeados (events, vehicles)
- S2-03/04/05 audit trail gaps
- T4-04 training merge transaction boundary
- T4-05 root cause Prisma 300s timeout (¿es cardinalidad real o N+1 oculto?)
- AdminAPI stats → real data
- T7-02 `store: true` → `false` en OpenAIResponsesService helpers
- T7-04 TomTom key fuera de URLs loggeadas
- T7-05 EmbeddingService no silent throws
- T12-04 API docs de top 20 endpoints (manual openapi.json coverage)
- `doc drift`: AGENTS.md `:any` count real (37 archivos / 140 ocurrencias), README sin AntD, CLAUDE.md sin `docs/04-auditorias/`

---

## 7. Plan de 90 días (Sprint 3 — ~25-35 días persona)

Refactors estructurales (con tests de regresión antes):

1. **T2-01 ingestion.ts → IngestionController + Service** (3-5d) — dep de guardrails clean
2. **T2-04 KPI cluster deprecation** (5-10d) — 7 servicios paralelos, migrate consumers
3. **T6-03 SessionsAndRoutesView split** (3-5d) — 3,275 LOC en uno; arquitectura container/presentational
4. **T5-06 guardrails manual audit 132 candidatos** (1-2d) — clasificar y bloquear scanner en CI
5. **T11-04 Nav consolidation 4→1** (2-3d)
6. **T11-05 MUI+Tailwind `!important` cleanup** (3-4d) — 687 `!important` restantes
7. **T12-04 API docs top 20 endpoints** (2-3d)
8. **Bundle frontend budget** si supera 5MB (RISK-04)

---

## 8. Qué NO tocar todavía

- **Dual route system (RISK-07)** — 104 flat routes + 17 consolidated modules. Funciona. Forzar migración ahora sin nuevo dev = riesgo sin beneficio.
- **CAN WebSocket stub (RISK-08)** — feature no vendida, solo file-based CAN funciona.
- **`formacion/` legacy frontend (RISK-05)** — paralelo al training nuevo, LOW, cleanup oportunista después de Sprint 2.
- **FleetMind / RAG** — área sólida, no tocar salvo feature request explícito.
- **`enhancedPDFExportService.ts` (4,556 LOC)** — god file top. Sin tests de regresión, no tocar hasta que T5-02 agregue coverage al path de export.
- **`PanelService` entero** — tocar solo los fixes de Sprint 1 (TRAINING filter + Math.random retire). Refactor completo va a Sprint 3 con arquitectura clara.
- **Schema Prisma 98 modelos** — sin migración pendiente (T8 confirmó 0 divergencias con DB).

---

## 9. Qué hay que rediseñar sí o sí + trabajo sólido vs deuda heredada

### 9.A. Rediseños obligatorios (no lo arregla un parche)

1. **KPI cluster (T2-04)** — 7 servicios paralelos (`AdvancedKPIService`, `KPIsRepository`, `DashboardService`, `DailySummaryUnifiedService`, `PanelService`, `WebfleetReportDataService`, `operationalKeys`) calculan KPIs similares con fórmulas distintas. EWMA vs aritmética vs "algo más" en cada uno. **Decisión arquitectónica pendiente:** source-of-truth único o abrazar divergencia documentada.
2. **`PanelController` endpoints con Math.random()** — no es un bug reparable por línea; todo el controller está construido sobre assumption de que datos provisionales son aceptables. Rediseñar o retirar.
3. **Testing strategy para ingestion** — T5-02 (upload + CAN 0 tests) no se arregla con un test; requiere diseñar fixtures de archivos raw reales + golden outputs + policy de qué PRs bloquean.
4. **Navigation + admin panel consolidation (T11-04)** — 4 componentes de navegación con overlapping responsibilities. Rediseño UI antes de agregar más módulos.
5. **MUI + Tailwind coexistence (T11-05 + 687 `!important`)** — no hay ADR que lo justifique (T12 lo flaggeó). Decidir: a) migrar a Tailwind puro, b) aislar MUI en wrapper, c) documentar la convivencia con reglas.

### 9.B. Trabajo sólido (preservar)

Evidencia de T1 Git Archaeology + code review cruzado:

- **`middleware/requireOrg.ts`** — un único archivo, disciplina mantenida 902 commits.
- **`StabilityProcessor` + `EventDetector`** — core del producto, pipeline estable, KPIs reproducibles.
- **`CostGuard.ts` v2.0** (refactor v14) — Redis persistence, TTL, clean interface.
- **Training rule engine** (`TrainingEvaluationRule` + `SessionEvaluation` + `LensVersioningService`) — patrón a replicar en otros dominios.
- **Valhalla integration + fallback** — timeout + static speeds, no silent fails.
- **16 ADRs + RUNBOOK + GOTCHAS** — mitigación real de bus factor, no teatro.
- **Guardrails scanner TS AST** (v14 refactor) — 242→132 candidatos via AST tuning. Buena base aunque falte `blocking: true` en CI.
- **Audit remediation flow (v9→v14)** — la skill misma evolucionó con disciplina; 24 de 34 v14 items FIXED-VERIFIED al HEAD actual.

### 9.C. Deuda heredada / parche histórico

- **`PanelController` + `emergencyReportsService` con Math.random** — patrón de "provisional data" sin TODO claro. Commits de distintas fechas apuntan a que fue placeholder que se olvidó. Candidato #1 a rediseño Sprint 3.
- **`SessionsAndRoutesView.tsx` 3,275 LOC** — múltiples responsabilidades acumuladas; git blame concentrado en un mismo archivo durante meses.
- **`enhancedPDFExportService.ts` 4,556 LOC** — parche sobre parche; sin tests, no tocar hasta coverage.
- **`ingestion.ts` en `routes/`** — controller + service mezclados (T2-01 desde v12); refactor diferido por 3 ciclos consecutivos.
- **Deprecated KPI layers (`@deprecated` tags presentes, consumer migration pendiente)** — marcada como PARTIAL en v14 Sprint 2.

### 9.D. Responsabilidad de terceros

No aplica — **1 contributor (902 commits, 3 email aliases del mismo autor)**. Todo el código es de Antonio Hermoso. Bus factor = 1 confirmado (RISK-06).

---

## Exit criteria v15 — alcanzables en 1 semana

- [ ] 0 endpoints de producción con `Math.random()` (retirar o 501)
- [ ] T3-01 IDOR cerrado + test multi-org
- [ ] PostgreSQL `mem_limit` aplicado + redeploy verificado
- [ ] `Login.tsx` + `TEST_ADMIN_PASSWORD` → 19/19 tests E2E corren
- [ ] `ObservabilityPage` sin fallback mocks
- [ ] AuditLog BD en destructive admin actions
- [ ] `handleSaveVehicle` calls `vehicleAPI.update`
- [ ] `exportHeatmapPDF` devuelve PDF real o retorna 501
- [ ] TRAINING filter en `AdvancedKPIService` + `PanelService` + `DailySummaryUnifiedService`
- [ ] ≤3 HIGH abiertos con plan y fecha
- [ ] Risk Register actualizado (17 items, 16 activos + 1 retractado)

---

*Executive Closure v15-KARPATHY — 2026-04-17 — primera aplicación del contrato Karpathy sobre auditoría DobackSoft*
*Próximo paso: `audit/v15-karpathy-remediation` branch → Sprint 1 fixes*
