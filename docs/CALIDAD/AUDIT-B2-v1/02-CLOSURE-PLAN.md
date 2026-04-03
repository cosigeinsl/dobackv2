# Closure Plan — B2: Ingestion Pipeline

## Sprint 1 — CERRAR AHORA

| # | Finding | Severity | Action | Esfuerzo |
|---|---------|----------|--------|----------|
| 1 | B2-01: Multi-tenant leak duplicados | CRITICAL | FIX | 2-3h |
| 2 | B2-03: Borrado sin transaccion | HIGH | FIX | 2-3h |
| 3 | B2-04: NaN en DRS | MEDIUM | FIX | 3-4h |
| 4 | B2-05: Errores silenciados como 0 | MEDIUM | FIX | 2-3h |

## Sprint 2

| # | Finding | Severity | Action | Esfuerzo |
|---|---------|----------|--------|----------|
| 1 | B2-02: Session reads sin orgId | CRITICAL | REFACTOR | 4-6h |

B2-02 requiere actualizar todos los callers de `findSessionById()`, `findActiveSession()`, `getSessionStability()`.

## Exit Criteria B2-v1
```
[ ] 0 CRITICAL con estado OPEN
[ ] ≤3 HIGH con estado OPEN (con plan)
[ ] Todos los findings del Closure Set tienen estado final
```
