# AUDIT v9.0-CLOSABLE — Closure Plan

**Fecha:** 2026-04-05
**Basado en:** Full Audit v2 (46 findings activos)

---

## Sprint 1 — CERRAR AHORA (Impacto/Esfuerzo máximo)

| # | Finding | Severity | Action | Effort | Dependencies |
|---|---------|----------|--------|--------|-------------|
| 1 | **T3-01** scheduledReports missing requireOrg | HIGH | FIX | 5 min | Ninguna |
| 2 | **T7-01** TomTom API key en frontend bundle | HIGH | FIX | 1-2 días | Rotar key después |
| 3 | **T4-01** N+1 notification fan-out | HIGH | FIX | 1 hora | Ninguna |
| 4 | **T4-08** saveVehicleKPI race condition (upsert) | LOW | FIX | 30 min | Ninguna |
| 5 | **T4-02** N+1 GeofenceEvent fan-out | MEDIUM | FIX | 30 min | Ninguna |
| 6 | **T5-4** Redis dev healthcheck | MEDIUM | FIX | 5 min | Ninguna |
| 7 | **T5-5** Metric cleanup cron timezone + mutex | LOW | FIX | 5 min | Ninguna |
| 8 | **T5-6** Alert crons (×6) sin mutex | LOW | FIX | 15 min | Ninguna |
| 9 | **T7-04** FleetMind LLM timeout | MEDIUM | FIX | 2 horas | Ninguna |
| 10 | **T2-04** asyncHandler wrapper (361 inline 500s) | HIGH | REFACTOR | 1-2 días | Ninguna |
| 11 | **T1-2/T6-02** Delete IngestionDashboard.tsx dead file | MEDIUM | DELETE | 30 min | Verificar 0 imports |
| 12 | **T3-07** Remove deprecated checkOrganization | LOW | CLEANUP | 30 min | Verificar 0 usages |

**Effort total Sprint 1: ~5-6 días**
**Impact: Cierra 1 HIGH multi-tenant, 1 HIGH security, elimina N+1s, agrega timeout LLM**

---

## Sprint 2 — CERRAR DESPUÉS (Importante, no urgente)

| # | Finding | Severity | Action | Effort | Dependencies |
|---|---------|----------|--------|--------|-------------|
| 13 | **T4-04** Orphan session cleanup + guard | HIGH | HARDEN | 2h + migration | Ninguna |
| 14 | **T6-03** Consolidar API config + raw fetch() | HIGH | CONSOLIDATE | 1 día | Ninguna |
| 15 | **T6-04** JWT token abstraction consolidation | HIGH | MITIGATE | 2 días | Ninguna |
| 16 | **T7-02** Prompt injection protection FleetMind | MEDIUM | MITIGATE | 4 horas | Ninguna |
| 17 | **T4-03** N+1 AlertService vehicle loop | MEDIUM | FIX | 3 horas | Ninguna |
| 18 | **T4-06** KPI bounding-box fallback | MEDIUM | FIX | 4 horas | Ninguna |
| 19 | **T4-09** DatabaseService backup LIMIT | MEDIUM | FIX | 30 min | Ninguna |
| 20 | **T3-02** Telemetry INSERT sin orgId | MEDIUM | FIX | 30 min + schema check | Confirmar schema |
| 21 | **T3-06** Input validation (top-5 routes) | MEDIUM | REMEDIATE | 2 días | Elegir Zod/Joi |
| 22 | **T5-8** stopAllCronJobs stub | LOW | FIX | 30 min | Ninguna |
| 23 | **T5-7** Container memory limits | LOW | FIX | 30 min | Conocer sizing VPS |
| 24 | **T7-06** EmbeddingService graceful fallback | LOW | FIX | 1 hora | Ninguna |

**Effort total Sprint 2: ~8-10 días**

---

## ACEPTAR → Risk Register

| # | Finding | Severity | Razón de aceptación | Condiciones de re-apertura |
|---|---------|----------|--------------------|-----------------------------|
| A1 | **T2-02** Controllers bypass service layer (273) | CRITICAL | Refactor de 8-12 días, requiere diseño previo. No viable en sprint corto. | Cuando se inicie refactor de repository layer |
| A2 | **T1-1/T6-01** God files frontend (SessionsAndRoutesView 3,313L, enhancedPDFExportService 4,556L) | HIGH | Refactor requiere 3-5 días + testing manual extensivo. Riesgo de regresión alto. | Cuando se asigne sprint dedicado a frontend |
| A3 | **T2-01** IngestionService 3,432L + UnifiedFileProcessor 2,711L | HIGH | 6,143L combinados, refactor de meses. Riesgo controlado si no se agrega lógica. | Si alguno supera 4,000L o se necesita test de ingestion |
| A4 | **T2-03** 4 KPI implementations | HIGH | Consolidación requiere 3-4 días + validación numérica exhaustiva. | Cuando se detecte divergencia KPI entre endpoints |
| A5 | **T1-3** strictNullChecks revertido | HIGH | 580 errores de tipo. Sprint dedicado de ~1 semana. | Antes de onboarding de nuevo developer |
| A6 | **T5-1** Test coverage 22% | HIGH | Incrementar coverage es un esfuerzo continuo de semanas. | Cada sprint: +2 tests en paths críticos |
| A7 | **T6-04** JWT httpOnly migration | HIGH | Cambio arquitectónico backend + frontend. 2 semanas. | Si se detecta XSS o audit externo lo requiere |
| A8 | **T6-05** State management fragmentation | MEDIUM | 9 Contexts + 4 Zustand. Rationalización no urgente. | Si onboarding de dev frontend |
| A9 | **T6-07** Hook god files | MEDIUM | Refactor de hooks, sin impacto de seguridad. | Si se necesita modificar useUnifiedDataLoader |
| A10 | **T1-4** debug.ts 2,999L | MEDIUM | Route file grande, pero auth delegada al mount stack. | Si se necesita modificar debug endpoints |
| A11 | **T5-2** Backend test gate ambiguo | MEDIUM | Requiere branch protection config, no solo código. | Cuando se establezca PR-required workflow |
| A12 | **T5-3** PLASMA tests silently ignored | MEDIUM | PostGIS 17-3 issue en Ubuntu Noble. | Cuando CI runner soporte PostGIS 17-3 |

---

## Exit Criteria para Este Ciclo

```
✅ 0 hallazgos CRITICAL con estado OPEN
   → T2-02 va al Risk Register (ACCEPTED con plan documentado)

✅ ≤3 hallazgos HIGH con estado OPEN (cada uno con plan + fecha)
   → Sprint 1 cierra: T3-01, T7-01, T4-01, T2-04
   → Sprint 2 cierra: T4-04, T6-03, T6-04
   → Remaining HIGHs (T1-1, T2-01, T2-03, T1-3, T5-1, T6-01) → Risk Register

✅ Todos los findings del Closure Set tienen estado final asignado
✅ Risk Register actualizado con los ACCEPTED
✅ Re-auditoría de cierre (Verify) ejecutada después de Sprint 1
```

---

## Priority Map — Sprint 1

```
DÍA 1 (Quick Wins — 2 horas):
  T3-01 → requireOrg en scheduledReports (5 min)
  T5-4  → Redis dev healthcheck (5 min)
  T5-5  → Cron timezone + mutex (5 min)
  T5-6  → Alert crons mutex (15 min)
  T4-08 → Upsert KPI (30 min)
  T4-01 → createMany notifications (1 hora)
  T3-07 → Remove deprecated checkOrganization (30 min)

DÍA 2 (Security):
  T7-01 → TomTom proxy rewrite (día completo, 10 componentes)

DÍA 3 (Reliability):
  T7-04 → LLM timeout AbortController (2 horas)
  T4-02 → GeofenceEvent createMany (30 min)
  T1-2  → Delete dead IngestionDashboard.tsx (30 min)

DÍAS 4-5 (Error Handling):
  T2-04 → asyncHandler wrapper + migrate controllers
```

---

*Generado: 2026-04-05 — audit-dobacksoft v9.0-CLOSABLE*
