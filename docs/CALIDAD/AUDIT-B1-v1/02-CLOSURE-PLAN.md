# Closure Plan — B1: Auth & Multi-tenant

**Ciclo:** B1-v1 | **Commit:** `f8851f4b` | **Fecha:** 2026-04-03

## Resumen de Findings

| ID | Titulo | Severity | Domain | Action | Esfuerzo |
|----|--------|----------|--------|--------|----------|
| B1-01 | API Keys plaintext en DB | HIGH | security | FIX | 8-12h |
| B1-02 | Auth services duplicados (localStorage keys) | HIGH | security | REFACTOR | 4-6h |
| B1-03 | ADMIN cross-org sin audit trail DB | MEDIUM | multi-tenant | DESIGN | 8-30h |
| B1-04 | Password minimum 6 chars | MEDIUM | security | FIX | 2h |
| B1-05 | Codigo muerto OAuth token en URL | LOW | security | FIX | 0.5h |

---

## Sprint 1 — CERRAR AHORA

Criteria: HIGH tipo FIX/REFACTOR + todos los FIX independientes.

| # | Finding | Severity | Action | Esfuerzo | Dependencias |
|---|---------|----------|--------|----------|-------------|
| 1 | B1-04: Password minimum 6→8 chars | MEDIUM | FIX | 2h | Ninguna |
| 2 | B1-05: Eliminar codigo muerto OAuth URL | LOW | FIX | 0.5h | Ninguna |
| 3 | B1-02: Consolidar auth services frontend | HIGH | REFACTOR | 4-6h | Ninguna |
| 4 | B1-01: Hashear API keys en DB | HIGH | FIX | 8-12h | Ninguna |

**Total Sprint 1:** 4 findings, ~15-20h de trabajo
**Branch:** `fix/audit-b1-sprint1`

### Orden de ejecucion

1. **B1-04 + B1-05 primero** — Son FIX triviales, se cierran rapido, reducen el backlog visible
2. **B1-02 despues** — REFACTOR de frontend auth, no toca backend, testeable independientemente
3. **B1-01 ultimo** — FIX mas complejo (migracion DB + cambio de lookup), pero sin dependencias

---

## Sprint 2 — CERRAR DESPUES

| # | Finding | Severity | Action | Esfuerzo | Bloqueo |
|---|---------|----------|--------|----------|---------|
| 1 | B1-03: ADMIN cross-org audit trail | MEDIUM | DESIGN | 8-30h | Requiere decision de Antonio sobre Option A/B/C |

**Decision tomada (2026-04-03): Opcion C — Enterprise.**

Separar GLOBAL_ADMIN de ORG_ADMIN + approval workflow + AuditLog completo.

Incluye:
- Nuevo rol GLOBAL_ADMIN en schema Prisma (el unico que puede cross-org)
- ORG_ADMIN: admin de su org, sin acceso cross-org
- Tabla AuditLog para registrar todo cross-org access
- Approval workflow para acceso cross-org (token temporal)
- Esfuerzo estimado: 20-30h

---

## Risk Register

No hay findings tipo ACCEPT en este bloque. Todos son cerrables.

Ver `RISK-REGISTER.md` para riesgos aceptados de otros bloques que NO se auditan aqui.

---

## Exit Criteria — B1-v1

```
[ ] 0 hallazgos CRITICAL con estado OPEN       ← Ya cumplido (0 CRITICAL encontrados)
[ ] ≤3 hallazgos HIGH con estado OPEN           ← Requiere cerrar B1-01 y B1-02
[ ] Todos los findings del Closure Set Sprint 1 tienen estado final
[ ] Risk Register actualizado
[ ] Re-auditoria de cierre (Verify) ejecutada
```

**Para cerrar B1-v1 necesitamos:**
1. Sprint 1 ejecutado (4 findings)
2. Verify mode confirma cierre de Sprint 1
3. Decision sobre B1-03 tomada (Sprint 2 o ACCEPT)

---

## Como se hara Verify

Despues de Sprint 1, ejecutar modo **Verify** de la skill v9.0-CLOSABLE:

1. Input: Lista de finding IDs del Closure Set → `[B1-01, B1-02, B1-04, B1-05]`
2. Para cada finding:
   - Leer codigo en los archivos afectados (mismo path:linea del finding original)
   - Verificar: cambio el codigo? → aborda el root cause? → introdujo regresiones? → hay test?
3. Asignar estado final: CLOSED / CLOSED-UNTESTED / MITIGATED / OPEN
4. Generar `05-CLOSURE-REPORT.md`

**Verify NO re-explora el repo. Solo verifica los 4 findings del Sprint 1.**
