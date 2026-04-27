# AUDIT-v10-FULL — Closure Plan

**Fecha:** 2026-04-05
**Auditoría:** v10.0-FULL
**Target:** 0 CRITICALs, ≤3 HIGHs

---

## Priorización

### Sprint 1 (Cerrar Ahora)

| # | Finding ID | Severity | Domain | Action | Files | Esfuerzo | Dependencias |
|---|-----------|----------|--------|--------|-------|----------|---------------|
| 1 | CRITICAL-02 | CRITICAL | data-integrity | REFACTOR | UnifiedFileProcessorV2.ts | 8-12h | Ninguna |
| 2 | HIGH-07 | HIGH | security | FIX | secureId.ts (reemplazar Math.random) | 4-6h | Ninguna |
| 3 | HIGH-09 | HIGH | data-integrity | FIX | ObservabilityController.ts | 4-6h | Ninguna |

### Sprint 2 (Cerrar Después)

| # | Finding ID | Severity | Domain | Action | Files | Esfuerzo |
|---|-----------|----------|--------|--------|-------|----------|
| 4 | CRITICAL-04 | CRITICAL | architecture | REFACTOR | SessionsAndRoutesView.tsx, IngestionDashboard.tsx | 40-60h |
| 5 | HIGH-08 | HIGH | architecture | REFACTOR | 57 controllers | 8-12 días |
| 6 | HIGH-05 | HIGH | architecture | REFACTOR | KPI services | 3-5 días |
| 7 | HIGH-06 | HIGH | security | DESIGN | JWT storage | 2-3 días |

### ACCEPT (Riesgo Documentado)

| # | Finding ID | Severity | Domain | Razón |
|---|-----------|----------|--------|-------|
| 1 | HIGH-04 | HIGH | multi-tenant | Raw queries con defense-in-depth existente |
| 2 | HIGH-10 | HIGH | data-integrity | CAN decoder stub documentado, no bloquea |
| 3 | MEDIUM-N | LOW | architecture | God files >500L no críticos (solo refactor) |

---

## Exit Criteria Checklist

| Criterio | Estado | Notas |
|----------|--------|-------|
| 0 CRITICALs open | 🔲 4 pendientes | CRITICAL-02, CRITICAL-04, CRITICAL-05, CRITICAL-06 |
| ≤3 HIGHs open | 🔲 6 pendientes | HIGH-05,06,07,08,09,11 |
| Closure Set verificado | ⬜ Por hacer | Requiere Verify mode |
| Risk Register actualizado | ⬜ Por hacer | Documentar ACCEPTs |

---

## Métricas Sprint 1

| Métrica | Target | Actual |
|---------|--------|--------|
| CRITICALs cerrados | 1 | 0 |
| HIGHs cerrados | 2 | 0 |
| Esfuerzo total | ~16-24h | 0h |

---

*Closure Plan creado: 2026-04-05*
*Ejecutar modo Verify después de remediación*