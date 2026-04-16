# AUDIT-v14-FULL — Closure Plan

**Fecha:** 2026-04-16

---

## Sprint 1 — CERRAR AHORA (1 semana, ~16h)

| # | Finding | Sev | Action | Esfuerzo | Deps |
|---|---------|-----|--------|----------|------|
| 1 | T5-01: Docker mem_limits → fit 2GB VPS | CRITICAL | FIX | 30min | Ninguna |
| 2 | T10-01: KPIsRepository TRAINING filter | HIGH | FIX | 15min | Ninguna |
| 3 | T4-03: kpiCalculator TRAINING filter | HIGH | FIX | 15min | Ninguna |
| 4 | T10-02: operationalKeys TRAINING filter | HIGH | FIX | 15min | Ninguna |
| 5 | T10-04: DashboardService TRAINING + direct orgId | HIGH | FIX | 30min | Ninguna |
| 6 | T4-02: forceRescan Redis lock | HIGH | FIX | 30min | Ninguna |
| 7 | T9-01: UnifiedAdmin fake delete → real API | HIGH | FIX | 1h | Ninguna |
| 8 | T2-02: Auth guard middleware extraction | HIGH | FIX | 1-2h | Ninguna |
| 9 | T6-01: AuthContext triple refresh fix | HIGH | FIX | 2-4h | Ninguna |
| 10 | T11-01: EventsSummaryTab h-[500px] responsive | HIGH | FIX | 15min | Ninguna |
| 11 | T4-04: UnifiedMetricsService TRAINING | MEDIUM | FIX | 15min | Ninguna |
| 12 | T10-06: WebfleetReportDataService TRAINING | MEDIUM | FIX | 15min | Ninguna |
| 13 | T10-07: avgResponseTime Math.random → null | MEDIUM | FIX | 15min | Ninguna |
| 14 | T3-01: ADMIN cross-org audit log | MEDIUM | FIX | 30min | Ninguna |
| 15 | T7-01: Block prompt injection (return 400) | MEDIUM | FIX | 30min | Ninguna |
| 16 | T7-02: Exclude GPS coords from OpenAI store | MEDIUM | FIX | 30min | Ninguna |
| 17 | T11-06: Delete confirmation dialogs | MEDIUM | FIX | 2h | Ninguna |

**Total Sprint 1: ~12h trabajo efectivo**
**Impacto: cierra 1 CRITICAL + 10 HIGHs + 6 MEDIUMs = 17 findings**

---

## Sprint 2 — CERRAR DESPUÉS (30 días, ~40h)

| # | Finding | Sev | Action | Esfuerzo |
|---|---------|-----|--------|----------|
| 18 | T4-01: processPendingJobs per-org processing | HIGH | FIX | CLOSED — IngestionService.ts L636 + IngestionProcessor.ts L152 |
| 19 | T5-02: Fix integration tests in CI | HIGH | FIX | CLOSED 2026-04-17 — Postgres + Redis services, uuid ESM shim, BullMQ close helpers, puppeteer mock, --forceExit, --coverage=false integration, beforeEach cleanup flaky test. CI bloqueante. |
| 20 | T5-03: Raise coverage thresholds | HIGH | FIX | CLOSED — ratchet bump functions 45→46, lines 38→39 |
| 21 | T10-03: Speed-check dual path convergence | HIGH | DESIGN | CLOSED 2026-04-16 |
| 22 | T2-04: Deprecated KPI layers migration | MEDIUM | REFACTOR | PARTIAL — @deprecated tags present, consumer migration pending |
| 23 | T4-05: Session dedup createdAt → startTime | MEDIUM | FIX | CLOSED — IngestionProcessor.ts L483 |
| 24 | T5-04: WebSocket unsubscribers cleanup | MEDIUM | FIX | CLOSED — commandCenterWebSocket.ts L127,569 per-client unsubscribers |
| 25 | T6-03: React Query keys standardization | MEDIUM | FIX | CLOSED — frontend/src/constants/queryKeys.ts factory |
| 26 | T6-04: Delete NotificationContext dead code | MEDIUM | FIX | CLOSED — verified not present in codebase 2026-04-16 |
| 27 | T6-05: Delete FirmwareLabPage dead code | MEDIUM | FIX | CLOSED — verified not present in codebase 2026-04-16 |
| 28 | T7-03: CostGuard persist in Redis | MEDIUM | FIX | CLOSED — CostGuard.ts L9 |
| 29 | T9-03: Pipeline monitoring → admin menu | MEDIUM | FIX | CLOSED — Navigation.tsx L685 |
| 30 | T10-05: ExecutiveDashboard Madrid timezone | MEDIUM | FIX | CLOSED — ExecutiveDashboardService.ts L53 |
| 31 | T11-07: /data-consistency role guard | MEDIUM | FIX | CLOSED — frontend/src/routes.tsx L606 allowedRoles ADMIN |

---

## Sprint 3 — 90 días (refactors)

| # | Finding | Sev | Action | Esfuerzo |
|---|---------|-----|--------|----------|
| 32 | T2-01: ingestion.ts → IngestionController + Service | HIGH | REFACTOR | 3-5 días |
| 33 | T6-02: SessionsAndRoutesView split | HIGH | REFACTOR | 3-5 días |
| 34 | T11-04: Nav component consolidation (4→1) | MEDIUM | REFACTOR | 2-3 días |
| 35 | T11-05: MUI+Tailwind !important cleanup | MEDIUM | REFACTOR | 3-4 días |
| 36 | T5-06: Guardrails enforcement (CRITICAL rules) | MEDIUM | FIX | PARTIAL — type-check blocks. Console.* 0/5 CLOSED. Scanner orgId reescrito con TS AST + tuning iterativo 2026-04-17: ORG_LESS_TABLES expandido (46 modelos del schema verificados), update/delete by `id` exemption, org-helper call detection (orgWhere/withOrgId), nested org pattern (Vehicle→organizationId). Reducido de 170 regex falsos positivos → 132 candidatos AST legítimos (-22%). Scan step sigue informativo hasta audit manual de los 132 (1-2d). |
| 37 | T12-04: API docs top 20 endpoints | MEDIUM | DESIGN | 2-3 días |

---

## ACCEPT → Risk Register

| Finding | Sev | Razón |
|---------|-----|-------|
| T1-S01: Dual route system | MEDIUM | Transitional state, converging naturally |
| T1-S03: CAN WebSocket stub | MEDIUM | Not advertised feature |
| T1-S04: 107 TODO/FIXME | LOW | Expected at this scale |
| T6-06: Zustand/Query duplication | MEDIUM | INFERENCIA, needs investigation |
| T6-07: 687 !important | LOW | Symptom of T11-05, fixes with it |
| T6-08: Redundant sub-routes | LOW | Cosmetic, no runtime impact |
| T4-06: Out-of-transaction measurements | MEDIUM | Training merge path only |
| T4-07: Restore column validation | LOW | ADMIN-only, low exposure |
| T5-07: Zero E2E Playwright tests | LOW | Track in backlog |
| T5-08: BullMQ no DLQ | LOW | Track in backlog |
| T7-04-06: AI minor issues | LOW | Track in backlog |
| T8-02: PanelController TRAINING | LOW | Legacy controller, low traffic |
| T9-02: UnifiedReports mock (dead code) | MEDIUM | Not routed, cleanup in Sprint 2 |
| T9-05-06: Admin minor gaps | LOW | Cosmetic |
| T10-08-09: Boundary + GPS year filter | LOW | Edge cases |
| T11-08-10: Empty states, map resize, defaults | LOW | UX polish |
| T12-05-08: Doc minor gaps | LOW | Track in backlog |

---

## Exit Criteria v14

```
✅ 0 CRITICAL open (target: close T5-01)
✅ ≤3 HIGH open with documented plan
✅ Risk Register updated
✅ Executive Closure produced (9 sections)
✅ Verify executed post-Sprint 1
```

---

*Closure Plan v14 — 2026-04-16*
