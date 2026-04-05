# AUDIT-v11-FULL — Closure Plan

**Fecha:** 2026-04-05
**Auditoría:** v11.0-FULL
**Target:** 0 CRITICALs, ≤3 HIGHs

---

## Exit Criteria Checklist

| Criterio | Target | Actual |
|----------|--------|--------|
| 0 CRITICALs open | 0 | 2 |
| ≤3 HIGHs open | ≤3 | 6 |

---

## Priorización

### Sprint 1 (Cerrar Ahora)

| # | Finding ID | Severity | Domain | Action | Files | Esfuerzo |
|---|-----------|----------|--------|--------|-------|----------|
| 1 | CRITICAL-02 | CRITICAL | data-integrity | REFACTOR | UnifiedFileProcessorV2.ts | 8-12h |
| 2 | HIGH-07 | HIGH | security | FIX | Reemplazar Math.random | 4-6h |

### Sprint 2 (Cerrar Después)

| # | Finding ID | Severity | Domain | Action | Files | Esfuerzo |
|---|-----------|----------|--------|--------|-------|----------|
| 3 | CRITICAL-04 | CRITICAL | architecture | REFACTOR | SessionsAndRoutesView.tsx, IngestionDashboard.tsx | 40-60h |
| 4 | HIGH-06 | HIGH | security | DESIGN | JWT cookies httpOnly | 2-3 días |
| 5 | HIGH-05 | HIGH | architecture | REFACTOR | KPI services | 3-5 días |
| 6 | HIGH-08 | HIGH | architecture | REFACTOR | 57 controllers | 8-12 días |

### ACCEPT (Riesgo Documentado)

| # | Finding ID | Severity | Domain | Razón |
|---|-----------|----------|--------|-------|
| 1 | HIGH-10 | HIGH | data-integrity | CAN decoder stub documentado, no bloquea |
| 2 | HIGH-N | HIGH | multi-tenant | Raw queries con defense-in-depth existente |

---

## Timeline Sugerido

| Sprint | Foco | Findings | Estimación |
|--------|------|----------|------------|
| Sprint 1 (semana 1-2) | Transacción atómica + Math.random | CRITICAL-02, HIGH-07 | 12-18h |
| Sprint 2 (semana 3-6) | God Files Frontend | CRITICAL-04 | 40-60h |
| Sprint 3 (semana 7-10) | JWT + KPIs + Controllers | HIGH-05,06,08 | 13-20 días |

---

## Métricas Target

| Métrica | Target Final |
|---------|--------------|
| CRITICALs | 0 |
| HIGHs | ≤3 |
| Cerrados/Verificados | 8 |

---

*Closure Plan creado: 2026-04-05*
*Ejecutar modo Verify después de remediación*