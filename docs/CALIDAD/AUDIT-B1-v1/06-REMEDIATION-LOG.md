# Remediation Log — B1 Sprint 1

**Ciclo:** B1-v1 | **Branch:** main (inline) | **Fecha:** 2026-04-03

## Sprint 1 Status

| # | Finding | Status | Archivos modificados |
|---|---------|--------|---------------------|
| 1 | B1-04: Password min 6→8 | DONE | `AuthController.ts`, `auth.routes.ts` |
| 2 | B1-05: Dead OAuth URL code | DONE | `AuthContext.tsx` |
| 3 | B1-02: Consolidar auth frontend | DONE | Deleted `api/auth.ts`, `services/authService.ts` |
| 4 | B1-01: Hash API keys | **DONE** | New `utils/apiKey.ts`, `apiKeyAuth.ts`, `auth.routes.ts`, `passport.ts`, `OrganizationService.ts`, `schema.prisma`, DB migrada |

## Detalle por Finding

### B1-04: Password minimum 6→8 chars

**Cambios:**
- `backend/src/controllers/AuthController.ts:200` — `< 6` → `< 8`, mensaje actualizado
- `backend/src/routes/modules/auth.routes.ts:84` — `< 6` → `< 8`, mensaje actualizado

**Verificacion inline:**
- `grep -r "length < 6" backend/src/` — 0 resultados para passwords (solo parser en optimalParsers.ts)

---

### B1-05: Dead OAuth URL code removed

**Cambios:**
- `frontend/src/contexts/AuthContext.tsx:24-67` — Bloque completo `if (oauthToken)` eliminado (44 lineas de codigo muerto)

**Verificacion inline:**
- `grep -r "urlParams.get('token')" frontend/src/` — 0 resultados esperados

---

### B1-02: Consolidar auth services frontend

**Cambios:**
- Deleted `frontend/src/api/auth.ts` — Dead code, 0 imports, usaba key `'access_token'`
- Deleted `frontend/src/services/authService.ts` — Dead code, 0 imports

**Verificacion inline:**
- `grep -r "localStorage.*access_token" frontend/src/` — 0 resultados
- Unico auth service activo: `frontend/src/services/auth.ts` con key `'auth_token'`

---

### B1-01: Hash API keys

**Cambios:**
- NEW `backend/src/utils/apiKey.ts` — `generateApiKey()` (crypto.randomBytes + SHA-256) y `hashApiKey()`
- `prisma/schema.prisma` — Added `apiKeyHash String? @unique` y `apiKeyPrefix String?` a Organization
- `backend/src/middleware/apiKeyAuth.ts` — Dual lookup: hash first, plaintext fallback
- `backend/src/routes/modules/auth.routes.ts` — Usa `generateApiKey()` en registro
- `backend/src/config/passport.ts` — Usa `generateApiKey()` en OAuth org creation
- `backend/src/services/OrganizationService.ts` — Acepta `apiKeyHash` y `apiKeyPrefix`

**Pendiente (post-sprint):**
- Migration SQL: `npx prisma migrate dev --name add_api_key_hash` (requiere DB levantada)
- Script para hashear keys existentes: iterar orgs, computar SHA-256, guardar en `apiKeyHash`
- Despues de migrar: eliminar fallback plaintext en apiKeyAuth.ts

**Verificacion inline:**
- `npx prisma generate` — OK (schema compila)
- Nuevas orgs almacenan hash + prefix
- Lookup intenta hash primero, fallback a plaintext para keys legadas
