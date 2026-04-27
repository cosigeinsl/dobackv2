# AUDIT-v13-INTEGRAL — Closure Plan

**Fecha:** 2026-04-16

---

## Sprint 1 — CERRAR AHORA (1 semana)

| # | Finding | Sev | Action | Esfuerzo | Deps |
|---|---------|-----|--------|----------|------|
| 1 | T12-01: Crear runbook producción | CRITICAL | FIX | 4h | Ninguna |
| 2 | T10-01: Propagar filtro training a 8 servicios | HIGH | FIX | 3h | Grep + verify |
| 3 | T11-02: Heights hardcoded → responsive | HIGH | FIX | 4h | Test en 1366x768 |
| 4 | T9-01: Actualizar CLAUDE.md (UI stack erróneo) | MEDIUM | FIX | 30min | Ninguna |
| 5 | T12-02: Documentar gotcha vehículo 11.11 | MEDIUM | FIX | 1h | Ninguna |

**Total Sprint 1: ~12.5h**

## Sprint 2+ — CERRAR DESPUÉS (30 días)

| # | Finding | Sev | Action | Esfuerzo |
|---|---------|-----|--------|----------|
| 6 | T9-02: Consolidar 5 → 2 nav components | MEDIUM | DESIGN | 2-3 días |
| 7 | T11-01: Resolver sx+className (15 files) | MEDIUM | REFACTOR | 3-4 días |
| 8 | T10-02: Verify eventCount consistency | MEDIUM | FIX | 1 día (queries BD) |
| 9 | T12-04: API docs top 20 endpoints | MEDIUM | DESIGN | 2-3 días |
| 10 | T9-03: Consolidar feature flags | LOW | REFACTOR | 1 día |
| 11 | T11-03: Limpiar !important CSS | MEDIUM | REFACTOR | 2-3 días |

## ACCEPT → Risk Register

| # | Finding | Sev | Razón |
|---|---------|-----|-------|
| — | T1-01: Bus factor 1 | HIGH | Sole builder — no se resuelve con código. Documentación + runbook mitigan. |
| — | T12-05: Schema 39 comments para 99 modelos | LOW | Esfuerzo alto vs beneficio bajo ahora |

## Exit Criteria v13

```
✅ 0 CRITICAL open (target: cerrar T12-01)
✅ ≤3 HIGH open (target: cerrar T10-01 + T11-02; aceptar T1-01)
✅ Risk Register actualizado
✅ Executive Closure producido (9 secciones) ✅
✅ Verify ejecutado post-Sprint 1
```
