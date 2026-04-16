# AUDIT-v14-FULL — Strategic Diagnosis

**Fecha:** 2026-04-16

---

## S1 — Product Maturity (3.1/5)

| Subsistema | Score | Estado |
|------------|:-----:|--------|
| Dashboard | 3 | TRAINING leak en DashboardService |
| Ingestion/Upload | 3 | Funcional pero ingestion.ts monolito + forceRescan sin lock |
| Stability Events | 4 | EventDetectorWithGPS clean. Lens versioning real |
| KPIs | 2 | TRAINING contamination central. Dual speed-check diverge |
| Geofences | 4 | PostGIS backed. Sin findings |
| Alerts | 3 | AlertService funcional. Sin test coverage confirmada |
| Reports/PDF | 2 | kpiCalculator sin TRAINING → PDFs con datos incorrectos |
| AI/FleetMind | 4 | CostGuard + AIUsageLog. Prompt injection no bloqueada |
| Command Center | 4 | WebSocket + Redis. Merged 2026-03-29. Sin findings |
| Speed Analysis | 3 | Dual path divergence (static vs OSM). Untested split |
| Lens/Thresholds | 4 | LensVersioningService con lensId en 51 refs. Real |
| Training | 4 | Auth separada clean. 2 filtros TRAINING legacy faltantes |
| Admin/Users | 2 | handleDeleteVehicle FAKE. 8 URL-only routes |

---

## S2 — Auditability & Traceability (8/12, 67%)

| Dimensión | Score | Evidencia |
|-----------|:-----:|-----------|
| Event reconstruction | 1/2 | EventSnapshotService existe pero KPIs contaminados |
| Raw/calculated separation | 2/2 | Session (raw) separado de KPI tables (calculated) |
| Rule versioning | 2/2 | LensVersioningService + lensId stored on events |
| E2E traceability | 1/2 | Upload → KPI chain completa pero output incorrecto |
| Configuration audit log | 1/2 | AuditService parcial. ADMIN cross-org sin trail |
| AI explainability | 1/2 | Cost tracking sí. Per-inference explanation no |

---

## S3 — Risk & Value

### Riesgo Estructural
- ingestion.ts (1,995 LOC) es el mayor riesgo de mantenimiento backend
- 56 god files crean blast radius alto en cualquier cambio
- Dual route system (104 flat + 17 modules) confunde onboarding

### Riesgo Funcional — **CRÍTICO**
- TRAINING data en KPIs de producción (7+ servicios)
- UnifiedAdmin fake delete silently deceives admins
- Math.random() served as real KPI metric
- Dual speed-check produces different numbers for same route

### Riesgo de Auditoría
- Integration tests skip silencioso → regresiones llegan a prod
- ADMIN cross-org sin audit trail (governance gap)
- Coverage 15%/30% = CI verde no significa nada

### Value Unlock (Top 3)
1. **TRAINING filter centralizado** — 2h de trabajo → restaura data integrity para todos los clientes
2. **Docker mem_limits** — 30min → elimina OOM events de producción
3. **Admin fake delete → real API** — 1h → restaura confianza en el panel admin

### 30-Day Focus
1. TRAINING filters (7 servicios, ~10 LOC cada uno)
2. Docker mem_limits
3. Admin fake delete
4. ADMIN cross-org audit log

### 90-Day Plan
- Mes 1: Sprint 1-2 (cierra 31 findings)
- Mes 2: ingestion.ts refactor + SessionsAndRoutesView split
- Mes 3: API docs + guardrails enforcement + coverage 60% en paths críticos
- Target: Score 7.5/10

---

*Strategic Diagnosis v14-FULL — 2026-04-16*
