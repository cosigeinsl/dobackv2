# Closure Report — B1: Auth & Multi-tenant

**Ciclo:** B1-v1 | **Fecha cierre:** 2026-04-03 | **Commit baseline:** `f8851f4b` | **Commit cierre:** `81bf3016`

## Exit Criteria

```
[x] 0 hallazgos CRITICAL con estado OPEN       — 0 CRITICAL encontrados, 0 abiertos
[x] ≤3 hallazgos HIGH con estado OPEN          — 2 HIGH encontrados, 0 abiertos (ambos CLOSED)
[x] Todos los findings del Closure Set Sprint 1 tienen estado final
[x] Risk Register actualizado
[x] Re-auditoria de cierre (Verify) ejecutada
[x] Ningun finding del Closure Set sin estado final
```

**RESULTADO: B1 Sprint 1 CERRADO.**

## Estado Final por Finding

| Finding | Severity | Action | Status | Evidencia |
|---------|----------|--------|--------|-----------|
| B1-01: API keys hasheadas | HIGH | FIX | **CLOSED-UNTESTED** | SHA-256 en DB (4/4 orgs), dual lookup, Node===PG hash verified |
| B1-02: Auth services duplicados | HIGH | REFACTOR | **CLOSED** | Archivos eliminados, 0 refs a `access_token` en localStorage |
| B1-03: ADMIN cross-org audit | MEDIUM | DESIGN | **Sprint 2** | Decision: Opcion C (GLOBAL_ADMIN), 20-30h |
| B1-04: Password min 6→8 | MEDIUM | FIX | **CLOSED** | Ambos endpoints validados, mensajes consistentes |
| B1-05: Dead OAuth URL code | LOW | FIX | **CLOSED** | Bloque eliminado, ref huerfana corregida en verify |

## Issues Encontrados en Verify

| Issue | Severity | Resolucion |
|-------|----------|-----------|
| Referencia huerfana a `oauthToken` en AuthContext.tsx:213 | LOW | Corregido en commit `81bf3016` |
| Dev endpoint `/create-test-organization` no usaba hash | LOW | Corregido en commit `81bf3016` |

## Verificacion contra DB Real

| Check | Resultado |
|-------|-----------|
| DB size | 25 GB |
| Orgs totales | 4 |
| Orgs con apiKeyHash | 4/4 (100%) |
| Hash Node === Hash PostgreSQL | Verificado (SHA-256 `2c6b27bf...` coincide) |
| Columnas creadas via SQL directo | apiKeyHash TEXT + UNIQUE INDEX, apiKeyPrefix TEXT |
| Prisma migrate status | Drift pre-existente (29 migraciones DB-only) — NO se uso `migrate dev` |

## Resumen Numerico

| Metrica | Valor |
|---------|-------|
| Findings totales | 5 |
| CLOSED | 3 |
| CLOSED-UNTESTED | 1 |
| Sprint 2 (pendiente) | 1 |
| OPEN | 0 |
| Commits de remediacion | 2 (`cb22b291`, `81bf3016`) |
| Archivos modificados | 10 |
| Archivos eliminados | 2 |
| Archivos creados | 1 |
| Lineas netas | -138 (679 added, 817 removed) |
