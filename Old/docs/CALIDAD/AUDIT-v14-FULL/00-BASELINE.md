# AUDIT-v14-FULL — Baseline

**Commit:** `3e7c6c73` (fix(infra): BusyBox-compatible backup schedule + safety floor)
**Fecha:** 2026-04-16
**Auditoría:** v14-FULL
**Modo:** Full Audit (con baseline v13-INTEGRAL)
**Skill:** audit-dobacksoft v11.0-INTEGRAL (4 capas, 16 agentes, 4 ejes, Executive Closure)

---

## Contexto

Auditoría completa con ALL 12 agentes técnicos relanzados (T1-T12) + 3 estratégicos (S1-S3).
Baseline previa: v13-INTEGRAL (2026-04-16 earlier), score 5.9/10 heredado de v12.

**Diferencia vs v13:** v13 solo lanzó agentes nuevos (T9-T12) y heredó T2-T8 de v12.
v14 relanza TODOS los agentes sobre el código actual, incluyendo los fixes de v13.

---

## Stack Detectado (3e7c6c73)

| Componente | Versión |
|------------|---------|
| Node.js | v20 (producción Alpine), v25.8 (local) |
| Express | 4.18 |
| TypeScript | 5.8-5.9 |
| Prisma | 6.19 |
| PostgreSQL | 17 + PostGIS |
| Redis | 7 (ioredis 5.9) |
| React | 18.2 |
| Vite | 6.3 |
| Tailwind CSS | 4 |
| MUI | 5 |
| Zustand | 5 |
| React Query | 5 |
| BullMQ | 5.71 |
| OpenAI SDK | 6.33 |
| Valhalla | 3.5.1 |
| Playwright | 1.52 |
| Jest | 29 |

---

## Scale

| Métrica | Valor |
|---------|-------|
| Backend LOC | 265,889 |
| Frontend LOC | 192,138 |
| Prisma models | 98 (115 `model` declarations incl. views) |
| API route handlers | ~802 |
| Protected endpoints | ~794 |
| Public endpoints | ~8 |
| God files (>=1000 LOC) | 56 (27 backend + 29 frontend) |
| Test files | 144 (85 backend + 59 frontend) |
| TODO/FIXME (prod) | 107 |
| Contributors | 1 (902 commits, 3 email aliases) |
| Backend deps | 47 prod + 25 dev |
| Frontend deps | 57 prod + 15 dev |

---

## Agentes Ejecutados

### Wave 1 — Capa 1 Código (Foundation)
- T1: System Reconstruction + Git Archaeology
- T2: Backend Code & Architecture
- T3: Security & Multi-tenant

### Wave 2 — Capa 1 Código (Depth)
- T4: Data Pipeline & Integrity
- T5: Testing, CI & Operations
- T6: Frontend Architecture
- T7: AI & External Integrations
- T8: Training Module
- T12: Documentation & Maintainability

### Wave 3 — Capas 2+3+4
- T9: Functional Completeness (Capa 2 Integración)
- T10: Data Consistency (Capa 3 Datos)
- T11: Product Experience (Capa 4 Producto)

### Judgment Day — GATE
- Validó 2 CRITICALs + 17 HIGHs
- 0 false positives, 3 severity reductions

### Wave 4 — Estratégica
- S1+S2+S3: Product Maturity + Auditability + Risk & Value

---

## Risk Register Heredado (v13)

| ID | Severity | Dominio | Condición re-apertura |
|----|----------|---------|---|
| RISK-01 | MEDIUM | architecture | Si se adopta strict mode |
| RISK-02 | HIGH | architecture | Si god file necesita cambio → extract first |
| RISK-03 | MEDIUM | security (dead) | Si script Python importa alarm_processor |
| RISK-04 | LOW | architecture | Si bundle > 5MB |
| RISK-05 | LOW | architecture | Si /formacion duplica data |
| RISK-06 | HIGH | operations | Si se incorpora segundo developer |

---

## v13 Fixes Verificados en v14

| Fix v13 | Estado v14 |
|---------|-----------|
| T12-01: Runbook creado | **CLOSED** — RUNBOOK.md + RECUPERACION-INCIDENTES.md |
| T12-02: GOTCHAS.md | **CLOSED** — 7 gotchas documentados |
| T12-03: CLAUDE.md corregido | **CLOSED** — AntD/shadcn removidos |
| T10-01 v13: TRAINING filter 6 servicios | **CLOSED** — 8 servicios verificados |
| T11-02 v13: Heights responsive 8 archivos | **PARTIAL** — wrappers OK, map props aún hardcoded |
| H-SEC-6 v12: GLOBAL_ADMIN bypass | **CLOSED** — audit log + role guard |

---

*Baseline creada: 2026-04-16*
*Rúbrica: v11.0-INTEGRAL scoring (4 capas ponderadas)*
