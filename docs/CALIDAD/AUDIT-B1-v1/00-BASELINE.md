# Baseline — B1: Auth & Multi-tenant

## Audit Metadata

| Campo | Valor |
|-------|-------|
| **Ciclo** | B1-v1 |
| **Bloque** | B1: Auth & Multi-tenant |
| **Commit baseline** | `f8851f4b` (main) |
| **Fecha** | 2026-04-03 |
| **Método** | audit-dobacksoft v9.0-CLOSABLE |
| **Modo** | Discovery |

## Scope

**EN SCOPE (62 archivos, ~8,500 líneas):**

### Backend (30 archivos)

**Middleware (12):**
- `backend/src/middleware/auth.ts` (306L) — JWT gen/validation, bcrypt
- `backend/src/middleware/requireOrg.ts` (172L) — Multi-tenant isolation
- `backend/src/middleware/csrf.ts` (111L) — CSRF protection
- `backend/src/middleware/apiKeyAuth.ts` (197L) — API Key auth
- `backend/src/middleware/authorization.ts` (367L) — RBAC
- `backend/src/middleware/permissions.ts` (137L) — Permission helpers
- `backend/src/middleware/organizationMiddleware.ts` (44L) — Legacy org validation
- `backend/src/middleware/organizationAccess.ts` (80L) — Org access validation
- `backend/src/middleware/validateOrganization.ts` (40L) — Legacy org validation
- `backend/src/middleware/session.ts` (179L) — Session mgmt
- `backend/src/middleware/security.ts` (162L) — Helmet, rate limit
- `backend/src/middleware/trainingAuth.ts` (121L) — Training auth

**Config (1):**
- `backend/src/config/passport.ts` (128L) — Google OAuth

**Controllers (6):**
- `backend/src/controllers/AuthController.ts` (385L) — Primary auth
- `backend/src/controllers/auth.ts` (202L) — Legacy auth
- `backend/src/controllers/UserController.ts` (475L) — User CRUD
- `backend/src/controllers/OrganizationController.ts` (396L) — Org mgmt
- `backend/src/controllers/SessionController.ts` (208L) — Sessions
- `backend/src/controllers/training/authController.ts` (282L) — Training auth

**Routes (1):**
- `backend/src/routes/modules/auth.routes.ts` (597L) — Auth routing

**Services (4):**
- `backend/src/services/auth.ts` (261L) — Auth business logic
- `backend/src/services/UsuarioService.ts` (76L) — User service
- `backend/src/services/OrganizationService.ts` (169L) — Org service
- `backend/src/services/SessionService.ts` (41L) — Session service

**Types (2):**
- `backend/src/types/auth.ts` (233L) — Auth types
- `backend/src/types/permissions.ts` (225L) — Permission types

### Frontend (32 archivos)

**Contexts (2):**
- `frontend/src/contexts/AuthContext.tsx` (489L) — Main auth provider
- `frontend/src/contexts/TrainingAuthContext.tsx` (377L) — Training auth

**Hooks (2):**
- `frontend/src/hooks/useAuth.ts` (184L) — Auth hook
- `frontend/src/hooks/usePermissions.ts` (177L) — Permissions hook

**Components (10):**
- `frontend/src/components/auth/Login.tsx` (105L)
- `frontend/src/components/auth/Register.tsx` (134L)
- `frontend/src/components/auth/ProtectedRoute.tsx` (66L)
- `frontend/src/components/auth/PrivateRoute.tsx` (16L)
- `frontend/src/components/ProtectedRoute.tsx` (42L)
- `frontend/src/components/Login.tsx` (102L)
- `frontend/src/components/PermissionGuard.tsx` (247L)
- `frontend/src/components/AdminTrainingRoute.tsx` (32L)
- `frontend/src/components/Layout/AuthLayout.tsx` (18L)
- `frontend/src/components/AuthDebug.tsx` (50L)

**Services (5):**
- `frontend/src/services/auth.ts` (388L) — Main auth service
- `frontend/src/services/authService.ts` (173L) — Legacy auth service
- `frontend/src/services/tokenStore.ts` (48L) — Token storage
- `frontend/src/services/csrfToken.ts` (52L) — CSRF token
- `frontend/src/services/userService.ts` (86L) — User API

**API (1):**
- `frontend/src/api/auth.ts` (104L) — Auth API client

**Types (2):**
- `frontend/src/types/auth.ts` (91L) — Auth types
- `frontend/src/types/user.ts` (72L) — User types

## FUERA de scope

- Ingestion pipeline (B2)
- Controllers no-auth (B3)
- Prisma schema completo (B4)
- Frontend pages/components no-auth (B5)
- AI/Integrations (B6)
- Docker/CI (B7)

## Versiones del entorno

| Componente | Versión |
|-----------|---------|
| Node.js | 20.x |
| TypeScript | 5.8 |
| Prisma | 6 |
| Express | 4 |
| jsonwebtoken | ^9 |
| bcrypt | ^5 |
| passport-google-oauth20 | ^2 |

## Rúbrica congelada

La rúbrica de scoring para este ciclo está definida en la skill v9.0-CLOSABLE y NO cambia hasta que el ciclo cierre.
