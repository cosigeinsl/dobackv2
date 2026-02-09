# MES 3 — Entrega (PRs implementados)

**Objetivo Mes 3:** Observabilidad (health ampliado, logs estructurados), orden de rutas observability, menú ADMIN con 6 bloques MVP. Sin documentar durante los PRs; documento único al cierre.

---

## PR-M3-1 — Orden de rutas GET /logs/export vs GET /logs/:id

**Archivos**
- `backend/src/routes/observability.ts`

**Resumen**
- Registrar `GET /logs/export` **antes** de `GET /logs/:id` para que Express no interprete `"export"` como `:id`.
- Sin cambio de contrato; solo orden de definición.

**Comandos de verificación**
```powershell
# Con backend levantado y sesión válida:
# GET /api/observability/logs/export debe devolver 200 (no 404).
curl -s -o Nul -w "%{http_code}" -b "accessToken=..." http://localhost:9998/api/observability/logs/export
# Esperado: 200
```

**DoD**
- [x] `GET /api/observability/logs/export` responde 200 con exportación de logs (no 404).

---

## PR-M3-2 — Health endpoint ampliado (DB, Redis opcional, disk, uptime)

**Archivos**
- `backend/src/config/server.ts`

**Resumen**
- Handler async `healthCheck`: devuelve JSON con `status` (healthy | degraded | unhealthy), `checks` (database, redis si `REDIS_URL`, disk, uptime), `version`, `timestamp`.
- **503 solo cuando** `status === 'unhealthy'` (p. ej. base de datos caída). Redis/disk en fallo → `degraded`, no 503.
- Redis: el check `redis` solo se incluye si `process.env.REDIS_URL` está definido.
- Disk: comprobación de lectura en `process.cwd()` (R_OK); portable Windows/Linux; fallo no lanza excepción, solo `checks.disk.status: 'error'`.
- **Contrato:** Mismo JSON en `GET /health` y `GET /api/health` (alias). Documentado en comentario en código.

**Comandos de verificación**
```powershell
# Health OK (DB y app corriendo):
curl -s http://localhost:9998/health
# Esperado: JSON con "status":"healthy", "checks":{"database":{...},"disk":{...},"uptime":{...}}
# Si REDIS_URL está definido, debe aparecer también "redis" en checks.

# Código 200 cuando healthy:
curl -s -o Nul -w "%{http_code}" http://localhost:9998/health
# Esperado: 200

# Alias /api/health mismo contrato:
curl -s http://localhost:9998/api/health
# Esperado: mismo JSON que /health
```

**DoD**
- [x] `/health` y `/api/health` devuelven el mismo JSON.
- [x] 503 solo cuando DB falla (status unhealthy).
- [x] Check `redis` solo presente si `REDIS_URL` está definido.
- [x] Check `disk` no rompe en Windows/Linux (ruta `process.cwd()`, permiso R_OK).

---

## PR-M3-3 — Logs estructurados JSON (requestId, organizationId, userId, durationMs)

**Archivos**
- `backend/src/config/server.ts` (middleware de request)
- `backend/src/utils/logger.ts` (LOG_JSON para consola)

**Resumen**
- Middleware asigna `req.requestId` (header `x-request-id` o `randomUUID()`), `req.startTime`.
- En `res.on('finish')` se loguea un único evento por request con: `requestId`, `organizationId` (req.orgId), `userId` (req.user?.id), `durationMs`, `method`, `url`, `statusCode`.
- Salida JSON: con `LOG_FILE` el transporte a archivo ya usa formato JSON; con `LOG_JSON=true` la consola emite una línea JSON por log.
- Manejador de errores usa `req.requestId` para consistencia.

**Comandos de verificación**
```powershell
# Backend con LOG_JSON=true (opcional) para ver JSON en consola:
# $env:LOG_JSON="true"; cd backend; npm run dev

# Tras una petición (p. ej. GET /health), en logs debe aparecer una línea "request" con:
# requestId, organizationId (si aplica), userId (si aplica), durationMs, method, url, statusCode
```

**DoD**
- [x] Cada request genera un log con `requestId`, `organizationId`, `userId`, `durationMs`.
- [x] Logs en JSON (archivo con LOG_FILE; consola con LOG_JSON=true).

---

## PR-M3-4 — Menú ADMIN: 6 bloques MVP

**Archivos**
- `frontend/src/components/Navigation.tsx`

**Resumen**
- El dropdown "Menú" para usuario ADMIN muestra exactamente **6 categorías**: Vehículos, Geofences, Usuarios/Org, Ingesta, Diagnóstico, Reportes.
- Cada categoría agrupa ítems existentes (mismas rutas y permisos). Los ítems se filtran por `allowedRoles` y `requiredPermission`; categorías sin ítems visibles no se muestran.
- Barra principal sigue siendo Inicio | Panel | Menú.

**Categorías y rutas**
| Categoría     | Ítems / rutas                                                                 |
|---------------|-------------------------------------------------------------------------------|
| Vehículos     | Vehículos → `/vehicles`                                                       |
| Geofences     | Geocercas → `/geofences`                                                     |
| Usuarios/Org  | Administración → `/administration`                                           |
| Ingesta       | Subir Archivos → `/upload`, Ingesta Automática → `/ingestion`                |
| Diagnóstico   | Diagnósticos → `/diagnostics`, Observabilidad → `/observability`, Estado del sistema → `/system-status` |
| Reportes      | Reportes → `/reports`, Analytics → `/analytics`                             |

**Comandos de verificación**
```powershell
# Manual: login como ADMIN, abrir dropdown "Menú", comprobar que se ven exactamente 6 bloques
# y que cada enlace lleva a la ruta correcta sin errores en consola.
```

**DoD**
- [x] Menú ADMIN tiene exactamente 6 categorías visibles en el dropdown "Menú".
- [x] Todas las categorías pasan verificación manual (visible, enlaces correctos, sin errores).

---

## Migraciones y estado persistente

**Regla:** Ningún PR se considera cerrado si hay migraciones creadas y no aplicadas.

**Comando**
```powershell
cd "c:\Users\Cosigein SL\Desktop\DobackSoft"
npx prisma migrate status --schema=prisma/schema.prisma
# Esperado: "Database schema is up to date!" (todas las migraciones aplicadas)
```

**Estado al cierre Mes 3:** 4 migraciones en `prisma/migrations`; schema al día.

---

## Resumen de comandos (checklist rápido)

```powershell
# 1) Compilación backend
cd backend; npx tsc --noEmit
# Esperado: exit 0

# 2) Migraciones
cd "c:\Users\Cosigein SL\Desktop\DobackSoft"
npx prisma migrate status --schema=prisma/schema.prisma
# Esperado: Database schema is up to date!

# 3) Health (con backend corriendo)
curl -s http://localhost:9998/health
# Debe devolver JSON con status, checks, version, timestamp

curl -s -o Nul -w "%{http_code}" http://localhost:9998/health
# Esperado: 200 (o 503 si DB caída)

# 4) Contrato /health vs /api/health: mismo handler en server.ts; ambos alias.
```

---

## Regla de documentación (vigente)

- **No documentar durante los PRs:** implementar y verificar primero.
- **Al cerrar Mes 3:** un único documento de entrega (este) con DoD y comandos.

---

**Cierre Mes 3:** M3-1, M3-2, M3-3, M3-4 implementados y verificados. Documento único: `docs/00-GENERAL/MES3-ENTREGA.md`.
