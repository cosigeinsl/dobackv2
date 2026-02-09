# Contexto para agentes — API Express / Rutas / DTOs

Subagentes que toquen rutas backend, controladores, DTOs o respuestas HTTP deben seguir estas convenciones. Ver también `backend/AGENTS.md` y raíz `AGENTS.md`.

---

## Convenciones Express

- **Rutas:** montadas bajo `/api`. Subrutas por dominio (auth, dashboard, vehicles, stability, etc.) en `backend/src/routes/`. El app principal está en `config/server.ts`; `app.ts` en raíz de `src` puede usarse para middleware global y rutas adicionales según el punto de entrada.
- **Orden de middlewares por ruta:** CORS, body parser, rate limit, luego rutas. En rutas protegidas: `authenticate` → `requireOrg` → handler (y opcionalmente cache, etc.).

---

## Estructura de rutas

- Cada módulo (dashboard, vehicles, stability, …) puede tener su propio router; se montan en `routes/index.ts` (o equivalente). Usar `router.use(authenticate); router.use(requireOrg);` a nivel de router cuando todas las rutas del módulo requieran org.
- Handlers deben usar solo `req.orgId` para filtrar por organización. No leer `req.query.organizationId` en el handler.

---

## DTOs y respuestas

- Respuestas JSON consistentes: objeto con `success`, `data` o `error`/`message` según convención del proyecto. Errores con status code adecuado (400, 401, 403, 404, 500).
- No exponer stack traces ni detalles internos en producción; usar un formato de error unificado (p. ej. `sendError` o similar si existe en el proyecto).

---

## Status codes

- 200: éxito con cuerpo.
- 201: creado.
- 400: validación o parámetros incorrectos.
- 401: no autenticado.
- 403: no autorizado (rol/org).
- 404: recurso no encontrado.
- 429: rate limit.
- 503: servicio no disponible (p. ej. health unhealthy).

---

## Caching y rate limit

- Caching: si existe middleware de cache (p. ej. por path + org), aplicarlo después de `requireOrg` para que la clave incluya `req.orgId`. No cachear respuestas que dependan de query/body sin validar org.
- Rate limit: aplicado a `/api/auth` y a `/api` según configuración en `app.ts` / `server.ts`. No desactivar en producción sin documentar.
