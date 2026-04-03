# Closure Plan — Full Audit v1

**Ciclo:** FULL-v1 | **Fecha:** 2026-04-03

## Exit Criteria FULL-v1

```
[ ] 0 hallazgos CRITICAL con estado OPEN
[ ] ≤3 hallazgos HIGH con estado OPEN (cada uno con plan + fecha)
[ ] Todos los findings del Closure Set tienen estado final
[ ] Risk Register actualizado
[ ] Re-auditoría de cierre (Verify) ejecutada
```

---

## Sprint 1 — CERRAR AHORA (Semana 1)

Criterio: CRITICALs + HIGHs tipo FIX con mayor ratio impacto/esfuerzo.

| # | Finding | Sev | Action | Files | Esfuerzo | Deps |
|---|---------|-----|--------|-------|----------|------|
| 1 | T6-02: Hardcoded org UUID | CRITICAL | FIX | NewExecutiveKPIDashboardReal.tsx | 30min | Ninguna |
| 2 | T6-01: localStorage token key mismatch | CRITICAL | FIX | 6 frontend files | 1-2h | Ninguna |
| 3 | T3-02: Missing prisma import in requireOrg | HIGH | FIX | requireOrg.ts | 1min | Ninguna |
| 4 | T7-03: store:true → store:false en OpenAI | HIGH | FIX | OpenAIResponsesService.ts, FleetMindService.ts | 30min | Ninguna |
| 5 | T7-01: Rotate hardcoded TomTom API key | HIGH | FIX | test-tomtom-curl.ps1 | 30min | TomTom console access |
| 6 | T3-01: WS plaintext API key → hash lookup | HIGH | FIX | commandCenterWebSocket.ts | 15min | Ninguna |
| 7 | T3-05: refresh-token + authLimiter | LOW | FIX | auth.routes.ts | 2min | Ninguna |
| 8 | T3-04: Delete dead apiKeyMiddleware | LOW | FIX | auth.ts | 5min | Ninguna |
| 9 | T4-02: Add organizationId to KPI queries | HIGH | FIX | AdvancedKPIService.ts, SessionRepository.ts | 30min | Ninguna |
| 10 | T5-02: withMutex en performance alert cron | MEDIUM | FIX | cron/index.ts | 30min | Ninguna |
| 11 | T2-05: Delete local classifySeverityBySi | MEDIUM | FIX | stabilityEvents.ts | 30min | Ninguna |
| 12 | T6-03: Zustand store → apiService | HIGH | FIX | stabilityStore.ts | 1h | Ninguna |
| 13 | T4-05: GPS (0,0) write-time validation | HIGH | FIX | UnifiedFileProcessorV2.ts | 2h | Ninguna |
| 14 | T6-07: Delete 3 dead route guard files | MEDIUM | FIX | 3 ProtectedRoute/PrivateRoute files | 30min | Ninguna |
| 15 | T6-08: Remove outer ThemeProvider | MEDIUM | FIX | main.tsx | 30min | Ninguna |
| 16 | T6-10: Configure React Query defaults | LOW | FIX | main.tsx | 15min | Ninguna |
| 17 | T2-06: Delete UnifiedFileProcessor V1 | LOW | FIX | UnifiedFileProcessor.ts | 15min | Ninguna |
| 18 | T2-02: Delete eventDetector.ts (deprecated) | HIGH | FIX | eventDetector.ts, UnifiedFileProcessor.ts | 1h | #17 |

**Sprint 1 Total:** ~10-12h de trabajo efectivo
**Sprint 1 cierra:** 3 CRITICAL + 8 HIGH + 4 MEDIUM + 3 LOW = **18 findings**

---

## Sprint 2 — CERRAR DESPUÉS (Semanas 2-3)

| # | Finding | Sev | Action | Esfuerzo |
|---|---------|-----|--------|----------|
| 1 | T4-01: N+1 zone resolution → batch query | CRITICAL | FIX | 3-4h |
| 2 | T4-04: Session ingestion transactional | HIGH | FIX | 4-6h |
| 3 | T4-03: Batch INSERT segments | HIGH | FIX | 2h |
| 4 | T5-01: PLASMA tests blocking in CI | HIGH | FIX | 2-4h |
| 5 | T7-02: FleetMind models in Prisma schema | HIGH | FIX | 2-3h |
| 6 | T6-04: Consolidate API base URL | HIGH | REFACTOR | 2-3h |
| 7 | T1-01: Remove 7 duplicate route prefixes | HIGH | REFACTOR | 2-3h |
| 8 | T1-02: 12 PrismaClient → singleton | MEDIUM | REFACTOR | 1-2h |
| 9 | T4-06: NaN guard in velocidadPromedio | MEDIUM | FIX | 1h |
| 10 | T4-08: PostGIS zone check (replace bbox) | MEDIUM | FIX | 2h |
| 11 | T7-04: TOMTOM_API_KEY in Zod schema | MEDIUM | FIX | 30min |
| 12 | T7-06: /api/ai mock endpoints → 501 | MEDIUM | DESIGN | 2-3h |
| 13 | T2-03: Speed limit constants → single source | MEDIUM | REFACTOR | 2-4h |
| 14 | T2-04: Bounded caches or Redis | MEDIUM | FIX | 1-2h |
| 15 | T4-07: Unify speed limits (50 vs 80) | MEDIUM | DESIGN | 1h |
| 16 | T3-03: WS JWT in URL → ticket mechanism | MEDIUM | FIX | 2-4h |
| 17 | T1-04: ProcessingLog @relation | LOW | FIX | 30min |
| 18 | T5-04: Coverage threshold meaningful | LOW | REFACTOR | 1h |

**Sprint 2 Total:** ~35-45h

---

## Sprint 3+ (Backlog)

| # | Finding | Sev | Action | Esfuerzo |
|---|---------|-----|--------|----------|
| 1 | T6-06: FiltersContext → React Query | HIGH | REFACTOR | 1 day |
| 2 | T2-01: Route God files → services | HIGH | REFACTOR | 3-5 days |
| 3 | T6-05: God components extraction | HIGH | REFACTOR | 3-5 days/component |
| 4 | T6-09: Chart library consolidation | MEDIUM | REFACTOR | 1 day |
| 5 | T7-07: Valhalla parallel chunks | MEDIUM | FIX | 2-3h |
| 6 | T5-03: Redis failure → readiness probe | MEDIUM | DESIGN | 1-2 days |
| 7 | T7-05: Per-org AI usage tracking | MEDIUM | DESIGN | 1-2 days |

---

## ACCEPT → Risk Register

| Finding | Sev | Razón |
|---------|-----|-------|
| T1-03: QualityReport orphaned model | LOW | Zero runtime impact, cleanup only |
| T5-05: Manual backup strategy | LOW | Operational, not code — requires infra work |
| TypeScript strict:false (heredado) | MEDIUM | 898 files, migration of months |
| Test coverage 0% ingestion (heredado) | HIGH | Accepted with plan for incremental coverage |

---

## Priority Map — Sprint 1

```
Día 1 (3h):
  #1  T6-02  CRITICAL  30min  — tenant isolation fix
  #2  T6-01  CRITICAL  1-2h   — token key fix
  #3  T3-02  HIGH      1min   — prisma import
  #4  T7-03  HIGH      30min  — store:false OpenAI

Día 2 (3h):
  #5  T7-01  HIGH      30min  — rotate TomTom key
  #6  T3-01  HIGH      15min  — WS hash lookup
  #7  T3-05  LOW       2min   — authLimiter
  #8  T3-04  LOW       5min   — delete dead middleware
  #9  T4-02  HIGH      30min  — orgId in KPI queries
  #10 T5-02  MEDIUM    30min  — cron mutex
  #11 T2-05  MEDIUM    30min  — delete local severity fn

Día 3 (4h):
  #12 T6-03  HIGH      1h     — Zustand auth
  #13 T4-05  HIGH      2h     — GPS validation
  #14-18 LOWs          1h     — cleanup batch
```
