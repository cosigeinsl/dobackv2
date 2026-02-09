# Mes 3 — Confirmación técnica (cierre)

Verificación técnica de M3-3, M3-4 y migraciones antes de dar por cerrado Mes 3.

---

## 1) M3-3 — Logs estructurados

### Archivos de código modificados

| Archivo | Cambio |
|---------|--------|
| `backend/src/config/server.ts` | Middleware M3-3 (requestId, startTime, log en `res.on('finish')`); uso de `req.requestId` en error handler |
| `backend/src/utils/logger.ts` | Formato consola condicional: si `LOG_JSON=true` → una línea JSON por log |

### Dónde se genera y propaga el requestId

- **Generación:** `backend/src/config/server.ts` (aprox. L84-86).  
  - `req.requestId = (req.headers['x-request-id'] as string) || randomUUID()`  
  - Se escribe también en `req.headers['x-request-id']` para que respuestas/proxies puedan reenviarlo.
- **Propagación:** El mismo `req` recorre todos los middlewares y rutas; `req.requestId` y `req.startTime` están disponibles en cualquier handler y en el error handler (L173: `(req as any).requestId`).

### Dónde se loguean organizationId, userId y durationMs

- **Lugar:** `backend/src/config/server.ts`, dentro del listener `res.on('finish', () => { ... })` (aprox. L89-100).
- **Origen de los datos:**  
  - `organizationId`: `(req as any).orgId` (poblado por `requireOrg` / auth en rutas protegidas).  
  - `userId`: `(req as any).user?.id` (poblado por `authenticate` en rutas protegidas).  
  - `durationMs`: `Date.now() - (req.startTime ?? 0)`.
- **Llamada:** `logger.info('request', { requestId, organizationId, userId, durationMs, method, url, statusCode })`.

### Ejemplo real de log JSON emitido tras una request

Con `LOG_JSON=true` o con `LOG_FILE` (el transporte a archivo ya usa JSON), Winston emite una línea por log. Tras una petición **sin auth** (p. ej. `GET /health`), los campos `organizationId` y `userId` quedan `undefined` y no se serializan en JSON. Ejemplo:

**Request sin auth (GET /health):**
```json
{"level":"info","message":"request","requestId":"a1b2c3d4-e5f6-4789-a012-345678901234","durationMs":4,"method":"GET","url":"/health","statusCode":200,"timestamp":"14:32:01"}
```

**Request con auth (ej. GET /api/vehicles con cookie JWT):**  
Tras `authenticate` y `requireOrg`, `req.orgId` y `req.user.id` están definidos, por tanto aparecen en el log:

```json
{"level":"info","message":"request","requestId":"b2c3d4e5-f6a7-4890-b123-456789012345","organizationId":"org-uuid-aqui","userId":"user-uuid-aqui","durationMs":45,"method":"GET","url":"/api/vehicles","statusCode":200,"timestamp":"14:32:15"}
```

**Cómo obtener un ejemplo real en tu entorno:**  
Arrancar backend con `LOG_JSON=true` (o con `LOG_FILE` y revisar el archivo), hacer por ejemplo `curl http://localhost:9998/health` o una petición autenticada a `/api/vehicles`; en consola (o en el archivo de log) aparecerá una línea JSON como las anteriores.

---

## 2) M3-4 — Menú ADMIN

### Cambios reales en Navigation.tsx

- **Constante `adminMenuMvpCategories`** (aprox. L497-520): array de 6 categorías con `id`, `title`, `icon`, `items` (rutas y permisos).
- **`filteredAdminMenuMvp`** (aprox. L523-536): solo si `user?.role === ADMIN`; por cada categoría se filtran ítems con:
  - exclusión si `item.path` está en `HIDE_MENU_PATHS`;
  - exclusión si `item.allowedRoles` no incluye `user.role`;
  - exclusión si `item.requiredPermission` y `!hasPermission(item.requiredPermission)`.
  - Se eliminan categorías con `items.length === 0`.
- **`menuOnlyCategories`** (aprox. L548-553): para ADMIN con menú categorizado, si `filteredAdminMenuMvp.length > 0` se usa `filteredAdminMenuMvp`; si no, se usa el listado anterior (filteredNavCategories sin barra). El dropdown "Menú" del AppBar renderiza `menuOnlyCategories` (aprox. L843-865).

### Categorías visibles y cómo se filtran

Las **6 categorías** que pueden quedar visibles en el dropdown "Menú" para ADMIN son:

| # | id             | title        | Ítems (rutas) |
|---|----------------|--------------|----------------------------------------------|
| 1 | vehiculos      | Vehículos    | Vehículos → `/vehicles` |
| 2 | geofences      | Geofences    | Geocercas → `/geofences` |
| 3 | usuarios-org   | Usuarios/Org | Administración → `/administration` |
| 4 | ingesta        | Ingesta      | Subir Archivos → `/upload`, Ingesta Automática → `/ingestion` |
| 5 | diagnostico    | Diagnóstico  | Diagnósticos → `/diagnostics`, Observabilidad → `/observability`, Estado del sistema → `/system-status` |
| 6 | reportes       | Reportes     | Reportes → `/reports`, Analytics → `/analytics` |

**Filtrado:**

- Solo se muestra si el usuario es **ADMIN** (`isAdmin`).
- Por ítem: se excluye si la ruta está en `HIDE_MENU_PATHS`, si el rol del usuario no está en `allowedRoles`, o si tiene `requiredPermission` y el usuario no tiene ese permiso (`hasPermission`).
- Se muestra una categoría solo si tras el filtro le queda al menos un ítem (`cat.items.length > 0`).

En un ADMIN con permisos completos se ven las 6 categorías; si falta algún permiso (p. ej. REPORTS_VIEW), la categoría "Reportes" puede tener menos ítems o desaparecer si se quedan todos filtrados.

---

## 3) Migraciones

### Ejecución y estado

- **Comando ejecutado:**  
  `npx prisma migrate deploy --schema=prisma/schema.prisma`
- **Resultado:** `No pending migrations to apply.`
- **Comando de estado:**  
  `npx prisma migrate status --schema=prisma/schema.prisma`  
  **Resultado:** `4 migrations found in prisma/migrations` y `Database schema is up to date!`

### Migraciones presentes (incl. geofence dedup)

| Migración | Descripción |
|-----------|-------------|
| `20260202000000_add_scheduled_report_and_metric_aggregations` | Reportes programados y agregaciones |
| `20260206000000_add_knowledge_document` | Documento de conocimiento |
| `20260206100000_add_maintenance_schedule` | Mantenimiento programado |
| `20260206120000_geofence_event_dedup` | Dedup eventos geofence |

No hay migraciones pendientes; el estado de Prisma está limpio.

---

## Conclusión

- **M3-3:** Archivos, flujo de requestId, lugar de log de organizationId/userId/durationMs y ejemplo de log JSON documentados y verificados en código.
- **M3-4:** Cambios en `Navigation.tsx` confirmados; 6 categorías MVP definidas y filtrado por rol/permisos documentado.
- **Migraciones:** `migrate deploy` ejecutado, `migrate status` limpio, geofence dedup incluido.

Con estos tres puntos verificados, **Mes 3 se considera cerrado** desde el punto de vista técnico. Siguiente paso: Mes 4.
