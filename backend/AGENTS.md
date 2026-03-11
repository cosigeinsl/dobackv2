# Backend — AGENTS.md

Instrucciones para agentes que trabajan en el backend de DobackSoft (StabilSafe V3). Ver también raíz `AGENTS.md` y `docs/agents/apiagents.md`, `docs/agents/authagents.md`, `docs/agents/dbagents.md`.

---

## Stack

- **Runtime:** Node.js
- **Framework:** Express
- **ORM/DB:** Prisma, PostgreSQL
- **Auth:** JWT (cookie httpOnly + Bearer), Passport (Google OAuth opcional)
- **Logging:** Winston (`utils/logger`); no `console.log` en código de producto.
- **Excepciones:** Scripts CLI que requieren salida directa a stdout (ej. `_fix-broken-migration.js`, herramientas de corrección puntual) pueden usar `console.log`; el propio `utils/logger` usa `console` como fallback cuando no hay transport configurado.

---

## Comandos

| Comando | Descripción |
|---------|-------------|
| `npm install` | Instalar dependencias |
| `npm run build` | Compilar TypeScript (`tsc`) |
| `npm run dev` | Arrancar en desarrollo (ts-node/ts-node-dev) |
| `npm test` | Tests (Jest) |
| `npm run prisma:generate` | Generar cliente Prisma (`--schema=../prisma/schema.prisma`) |
| `npm run prisma:migrate` | Migraciones en dev (`prisma migrate dev`) |
| `npm run prisma:studio` | Abrir Prisma Studio |

No hay script `lint` estándar en package.json; si se añade, usarlo antes de commit.

---

## Middlewares obligatorios en rutas protegidas

- **`authenticate`** (`middleware/auth.ts`): valida JWT (cookie o Bearer), carga usuario en `req.user`. Debe ir primero.
- **`requireOrg`** (`middleware/requireOrg.ts`): requiere usuario autenticado, asigna `req.orgId` (desde usuario o, solo ADMIN, desde query/body). Debe ir después de `authenticate`.

Orden típico: `router.use(authenticate); router.use(requireOrg);` o por ruta: `router.get('/path', authenticate, requireOrg, handler)`.

---

## Logging M3-3

En `config/server.ts` (app principal del backend) está el middleware de request:

- **requestId:** generado o tomado de `x-request-id`.
- **orgId:** `req.orgId` (poblado por `requireOrg`).
- **userId:** `req.user?.id` (poblado por `authenticate`).
- **durationMs:** medido en `res.on('finish')`.

Se emite un log estructurado por request (JSON si `LOG_JSON=true` o salida a archivo). No duplicar en handlers salvo logs de negocio con `logger` (niveles: info, warn, error, debug).

---

## Health (M3-2)

- **Rutas:** `GET /health` y `GET /api/health` (mismo handler).
- **Contrato:** JSON con `status` (`healthy` | `degraded` | `unhealthy`), `checks` (database, redis si REDIS_URL, disk, uptime), `version`, `timestamp`. Código 503 solo si `status === 'unhealthy'` (p. ej. BD caída).

Definido en `config/server.ts`; no añadir lógica de health en `app.ts` que contradiga este contrato.

---

## Prohibiciones

- **No "magic fallbacks":** no asignar valores por defecto arbitrarios (p. ej. organización "default") cuando falle la validación; devolver 401/403 con mensaje claro.
- **No usar `req.query.organizationId` (ni `req.body.organizationId`) en handlers** para filtrar datos. Usar solo **`req.orgId`** (el middleware `requireOrg` es el único que puede leer query/body para override ADMIN y asignar `req.orgId`).
