# Contexto para agentes — Auth / Tenant / Seguridad

Subagentes que toquen autenticación, JWT, roles, organización o endpoints públicos deben seguir estas reglas. Ver también `backend/AGENTS.md` y raíz `AGENTS.md`.

---

## Auth y JWT

- **Middleware estándar:** `authenticate` (valida JWT, cookie o Bearer, carga `req.user`) y `requireOrg` (asigna `req.orgId`). Orden: siempre `authenticate` antes de `requireOrg`.
- **No usar** el legacy `requireAuth` en rutas nuevas; migrar rutas que aún lo usan a `authenticate` + `requireOrg`. Archivos que aún usan `requireAuth`: `knowledge.ts`, `settings.ts`, `routeAnalysis.ts`, `analytics.ts`.
- **JWT:** cookies httpOnly para web; Bearer para clientes que envíen header. Refresh token: endpoint documentado (p. ej. `POST /api/auth/refresh-token`).

---

## Reglas de orgId

- **En handlers:** usar **solo** `req.orgId`. No leer `req.query.organizationId` ni `req.body.organizationId` en lógica de negocio.
- **Override ADMIN:** el único lugar que puede leer `organizationId` de query/body es el middleware `requireOrg`. Para usuarios ADMIN, si se envía `organizationId` en query o body, el middleware asigna ese valor a `req.orgId`; para MANAGER se ignora y se usa la organización del usuario.
- **Fuente única:** no usar `req.user.organizationId` en handlers para filtrar datos; usar `req.orgId` (ya validado y posiblemente overridden para ADMIN).

---

## Endpoints públicos (sin auth)

Permitidos sin autenticación:

- `POST /api/auth/login`
- `POST /api/auth/register`
- `POST /api/auth/refresh-token` (o el path real de refresh)
- `GET /health`
- `GET /api/health`

Todo lo demás bajo `/api` debe estar protegido con `authenticate` (y `requireOrg` donde aplique).

---

## Patrones de seguridad

- Rate limiting en `/api/auth` (login y register comparten límite; 429 tras umbral).
- No devolver mensajes que revelen si un email existe o no en login/register; mensajes genéricos para errores de credenciales.
- Cookies JWT: httpOnly, SameSite, Secure en producción.

---

## Verificación con curl

- Health (público): `curl -s -o Nul -w "%{http_code}" http://localhost:9998/health` → 200 (o 503 si unhealthy).
- Login: `curl -X POST http://localhost:9998/api/auth/login -H "Content-Type: application/json" -d "{\"email\":\"...\",\"password\":\"...\"}"` → 200 con token o cookie.
- Ruta protegida sin token: debe devolver 401.
- Ruta protegida con token pero sin `X-Organization-ID` (si el backend lo exige): según implementación; en este proyecto `requireOrg` obtiene la org del usuario o del token, no obligatoriamente del header.
