# AUDIT-v15-KARPATHY — Baseline

**Commit:** `8c579120` (fix(ingestion): increase Prisma transaction timeout for large sessions)
**Fecha:** 2026-04-17
**Auditoría:** v15-KARPATHY (Full, todos los bloques B1-B9)
**Baseline previa:** v14-FULL (commit `3e7c6c73`, 2026-04-16)
**Delta:** 26 commits entre v14 baseline y v15 HEAD
**Skill:** audit-dobacksoft v11.1 (capa Karpathy / Behavioral Audit Principles — **primera aplicación**)

---

## Por qué este ciclo se llama KARPATHY

Este ciclo es la **primera aplicación** de la capa Behavioral Audit Principles sobre la skill. Los 16 agentes reciben en su prompt:

1. Referencia obligatoria a `~/.claude/skills/audit-dobacksoft/agents/_shared/behavioral-contract.md`
2. Exigencia de abrir su output con el bloque **"Contrato del agente"** (Objetivo / Evidencia revisada / Preguntas que responde / Criterios de cierre / Lo que NO responde)
3. Prohibición explícita de rellenar silencios del repo — "si no lo dice, decilo"
4. Marcado obligatorio de inferencias con `INFERENCIA:`
5. Preferencia por `FIX` antes de `REFACTOR`/`DESIGN` (estos últimos requieren justificación)
6. Surgical scope — cross-refs en vez de desbordes de rol

Sin esos bloques, Judgment Day devuelve NEEDS-QUALITY automático.

---

## Contexto del ciclo

v14 ejecutó una auditoría full integral (12 técnicos + 3 estratégicos + A0) y dejó:

- **17 findings Sprint 1** planificados (1 CRITICAL + 10 HIGHs + 6 MEDIUMs)
- **13 findings Sprint 2** (muchos CLOSED durante 2026-04-16/17)
- **6 findings Sprint 3** (refactors largos)
- **16 findings → Risk Register** (accepted)

Entre v14 y v15 (26 commits) se cerraron findings importantes:

- **T5-02** integration tests en CI: CLOSED (Postgres + Redis services, uuid ESM shim, BullMQ helpers, puppeteer mock, --forceExit, --coverage=false integration, beforeEach cleanup, CI bloqueante)
- **T5-03** coverage thresholds ratchet: CLOSED (functions 45→46, lines 38→39)
- **T10-03** speed-check convergencia: CLOSED
- **T6-04 / T6-05** dead code: CLOSED (verificados ausentes)
- **T4-01** processPendingJobs per-org: CLOSED
- **T4-05** session dedup startTime: CLOSED
- **T5-04** WebSocket unsubscribers: CLOSED
- **T6-03** queryKeys factory: CLOSED
- **T7-03** CostGuard Redis persist: CLOSED
- **T9-03** pipeline monitoring menu: CLOSED
- **T10-05** ExecutiveDashboard Madrid TZ: CLOSED
- **T11-07** /data-consistency role guard: CLOSED
- **T5-06** guardrails scanner AST: PARTIAL (132 candidatos legítimos tras tuning)
- **DATA-08 / RISK-13**: RETRACTADO (error de análisis, identifiers correctos)

v15 RELANZA todos los agentes sobre HEAD actual. No hereda findings — los re-valida. Los ACCEPTED del Risk Register se excluyen del scope (RISK-01 a RISK-14, con RISK-13 retractado).

---

## Project Profile (heredado de v14 — T1 actualizará en Wave 1)

```yaml
project_profile:
  name: DobackSoft V3
  type: SaaS multi-tenant — telemetría vehicular para flotas de emergencia
  production_status: ACTIVE (VPS srv844849.hstgr.cloud, 2GB RAM)
  stack:
    backend: Node.js 20 + Express 4.18 + TypeScript 5.8-5.9
    frontend: React 18.2 + Vite 6.3 + TypeScript 5.8 + Tailwind 4
    database: PostgreSQL 17 + PostGIS
    orm: Prisma 6.19
    auth: JWT + Passport (Google OAuth)
    queue: BullMQ 5.71 + Redis 7 (ioredis 5.9)
    state: Zustand 5 + React Query 5 + Context
    ui_libs: MUI 5 (coexiste con Tailwind 4 — sprawl conocido, AntD/shadcn ya removidos en v13)
    maps: Leaflet + Valhalla 3.5.1 + TomTom SDK
    ai: OpenAI SDK 6.33
    testing: Jest 29 (backend) + Playwright 1.52 (E2E)
  structure:
    backend_src: backend/src
    frontend_src: frontend/src
    routes_dir: backend/src/routes
    services_dir: backend/src/services
    prisma_schema: prisma/schema.prisma
  scale_v14:
    backend_loc: 265_889
    frontend_loc: 192_138
    prisma_models: 98
    api_route_handlers: ~802
    protected_endpoints: ~794
    god_files_1000loc: 56
    test_files: 144
    todo_fixme_prod: 107
    contributors: 1 (902 commits)
  multi_tenant: yes  # organizationId + middleware requireOrg
  production_infra:
    vps: srv844849.hstgr.cloud
    ssh_alias: dobacksoft-vps
    ram_limit_gb: 2
  ports:
    backend: 9998
    frontend: 5174
  audit_mode: full
  blocks_in_scope: [B1, B2, B3, B4, B5, B6, B7, B8, B9]  # todos
  risk_register_loaded: yes  # 13 riesgos activos, RISK-13 retractado
  baseline_commit: 3e7c6c73  # v14
  head_commit: 8c579120
  delta_commits: 26
  playwright_available: yes  # stack levantado, 3 viewports ejecutables
  stack_status:
    backend_9998: 200 OK
    frontend_5174: 200 OK
    postgres: healthy
    redis: healthy
    valhalla: up
```

---

## Risk Register Heredado (14 riesgos — 13 activos)

| ID | Sev | Domain | Estado | Condición re-apertura |
|----|-----|--------|--------|------------------------|
| RISK-01 | MEDIUM | architecture | Active | Si se adopta strict mode completo |
| RISK-02 | HIGH | architecture | Active (56 god files) | Si god file necesita cambio significativo |
| RISK-03 | MEDIUM | security (dead) | Active | Si script Python importa alarm_processor |
| RISK-04 | LOW | architecture | Active | Si bundle > 5MB |
| RISK-05 | LOW | architecture | Active | Si /formacion duplica data |
| RISK-06 | HIGH | operations | Active | Si se incorpora segundo developer |
| RISK-07 | MEDIUM | architecture | Active | Si nuevo dev se confunde con dual routes |
| RISK-08 | MEDIUM | architecture | Active | Si CAN live-streaming se vende |
| RISK-09 | LOW | operations | Active | Antes de refactorear god components |
| RISK-10 | LOW | operations | Active | Si reports críticos fallan silently |
| RISK-11 | MEDIUM | architecture | Active | INFERENCIA — needs runtime investigation |
| RISK-12 | MEDIUM | data-integrity | Active | Training merge path |
| RISK-13 | — | — | **RETRACTADO** | Error de análisis (2026-04-17) |
| RISK-14 | HIGH | data-integrity | Active | Reingesta en curso, VPS/local sync |

---

## Agentes a ejecutar (v15)

### Wave 1 — Foundation Code (paralelo)
- T1: System Reconstruction + Git Archaeology
- T2: Backend Code & Architecture
- T3: Security & Multi-tenant

### Wave 2 — Depth Code (paralelo, post-Wave 1)
- T4: Data Pipeline & Integrity
- T5: Testing, CI & Operations
- T6: Frontend Architecture
- T7: AI & External Integrations
- T8: Training Module
- T12: Documentation & Maintainability

### Wave 3 — Integración + Datos + Producto (paralelo, post-Wave 2)
- T9: Functional Completeness (Capa 2)
- T10: Data Consistency (Capa 3)
- T11: Product Experience (Capa 4 — Playwright 3 viewports: mobile 375 / laptop 1440 / desktop 1920)

### Judgment Day — Gate (bloqueante)
- Validación CRITICAL/HIGH, contract Karpathy, inferencias marcadas, scope

### Wave 4 — Estratégica (paralelo, post-Judgment Day)
- S1: Product Maturity
- S2: Auditability & Traceability
- S3: Risk & Value Assessment

---

## Exit Criteria v15

- [ ] 0 CRITICAL con estado OPEN
- [ ] ≤3 HIGH con estado OPEN (cada uno con plan + fecha)
- [ ] Todos los findings tienen 4 ejes (Severity × Domain × Action × Classification)
- [ ] Todas las inferencias marcadas con `INFERENCIA:`
- [ ] Todo agente abrió su output con el bloque "Contrato del agente"
- [ ] Silencios del repo declarados explícitamente
- [ ] Risk Register actualizado con NEW/RETIRED
- [ ] Los 9 entregables ejecutivos producidos
- [ ] Judgment Day: 0 false positives pasaron a publicación
- [ ] Delta Report vs v14 producido

---

*Baseline v15-KARPATHY — 2026-04-17 — Primera aplicación del contrato Karpathy*
