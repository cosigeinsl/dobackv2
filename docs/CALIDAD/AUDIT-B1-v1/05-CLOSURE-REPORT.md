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

**RESULTADO: B1 CERRADO — Sprint 1 + Sprint 2 completados. Todos los exit criteria cumplidos.**

## Estado Final por Finding

| Finding | Severity | Action | Status | Evidencia |
|---------|----------|--------|--------|-----------|
| B1-01: API keys hasheadas | HIGH | FIX | **CLOSED-UNTESTED** | SHA-256 en DB (4/4 orgs), dual lookup, Node===PG hash verified |
| B1-02: Auth services duplicados | HIGH | REFACTOR | **CLOSED** | Archivos eliminados, 0 refs a `access_token` en localStorage |
| B1-03: ADMIN cross-org audit | MEDIUM | DESIGN | **CLOSED-UNTESTED** | GLOBAL_ADMIN role, AuditLog en DB, cross-org blocked for ADMIN |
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
| Commits de remediacion | 3 (`cb22b291`, `81bf3016`, `89e1f136`) |
| Archivos modificados | 15 |
| Archivos eliminados | 2 |
| Archivos creados | 1 |
| Sprint 2 (B1-03) | GLOBAL_ADMIN role + AuditLog: 9 files, 54 added, 29 removed |

## Sprint 2: B1-03 GLOBAL_ADMIN + AuditLog

| Cambio | Archivo |
|--------|---------|
| GLOBAL_ADMIN en enum Prisma | `prisma/schema.prisma` |
| GLOBAL_ADMIN en DB | `ALTER TYPE UserRole ADD VALUE` ejecutado |
| Cross-org solo GLOBAL_ADMIN + AuditLog | `backend/src/middleware/requireOrg.ts` |
| GLOBAL_ADMIN hereda permisos ADMIN | `backend/src/middleware/authorization.ts` |
| requireAdmin acepta GLOBAL_ADMIN | `backend/src/middleware/auth.ts` |
| Enum backend | `backend/src/types/domain.ts` |
| Permission map backend | `backend/src/types/permissions.ts` |
| Enum frontend | `frontend/src/types/auth.ts` |
| Permission map frontend | `frontend/src/types/permissions.ts` |
| isAdmin() reconoce GLOBAL_ADMIN | `frontend/src/contexts/AuthContext.tsx` |

**Verificado:** DB enum actualizado, AuditLog insert testeado, 0 errores TS en archivos modificados.
