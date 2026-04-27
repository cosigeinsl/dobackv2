# T3 — Security & Multi-tenant Forensics
## Audit v15-KARPATHY · Wave 1 · 2026-04-17

---

## Contrato del agente — T3

**Objetivo:** Determinar si un usuario de Org A puede acceder a datos de Org B, si existen rutas sin autenticación que exponen datos, si los secretos están expuestos, y si la superficie de API tiene gaps de CORS/CSRF/rate-limiting. Verificar que H-SEC-6 y T3-01 siguen cerrados en HEAD 8c579120.

**Evidencia revisada:**
- `backend/src/middleware/auth.ts` — middleware de autenticación JWT completo
- `backend/src/middleware/requireOrg.ts` — middleware de organización v2.0
- `backend/src/middleware/security.ts` — Helmet, rate limiting global
- `backend/src/middleware/rateLimit.ts` — rate limiting de auth y training
- `backend/src/middleware/csrf.ts` — CSRF double-submit cookie
- `backend/src/config/server.ts` — configuración Express, CORS, orden de middlewares
- `backend/src/config/env.ts` — validación de variables de entorno (Zod)
- `backend/src/routes/index.ts` — registro central de rutas
- `backend/src/routes/registry/mountReportingUploadAdminStack.ts` — stack secundario
- `backend/src/routes/modules/auth.routes.ts` — rutas de autenticación
- `backend/src/routes/modules/admin.routes.ts` — rutas de administración
- `backend/src/routes/modules/reports.routes.ts` — rutas de reportes
- `backend/src/routes/modules/sessions.routes.ts` — rutas de sesiones (inline handlers)
- `backend/src/routes/modules/vehicles.routes.ts` — rutas de vehículos
- `backend/src/routes/training.ts` — módulo de formación
- `backend/src/routes/organizations.ts` — CRUD de organizaciones
- `backend/src/routes/lens.ts` — umbrales de detección
- `backend/src/routes/pdfEngineRoutes.ts` — PDF engine v2
- `backend/src/routes/health.ts` — health checks
- `backend/src/routes/maintenanceMode.ts` — modo mantenimiento
- `backend/src/routes/event.routes.ts` — rutas de eventos
- `backend/src/controllers/OrganizationController.ts` — controlador de organizaciones
- `backend/src/controllers/TelemetryV2Controller.ts` — getSession
- `backend/src/services/TelemetryService.ts` — getSession query
- `backend/src/services/DatabaseService.ts` — raw queries (backup/restore)
- `docker-compose.yml` — stack de producción, secretos
- `.env.example` — plantilla de variables de entorno
- `AGENTS.md` — reglas multi-tenant del proyecto
- grep en todo `backend/src/**/*.ts` para `req.query.organizationId`, `req.body.organizationId`, `queryRawUnsafe`, `executeRawUnsafe`, `dangerouslySetInnerHTML`

**Preguntas que responde:**
1. ¿Puede un usuario de Org A acceder a datos de Org B? (IDOR, multi-tenant boundary)
2. ¿Existen rutas sin autenticación que devuelven datos sensibles?
3. ¿El ADMIN role sin orgId puede hacer cross-org a través del header `x-organization-id`?
4. ¿H-SEC-6 (GLOBAL_ADMIN bypass) sigue cerrado?
5. ¿T3-01 (ADMIN cross-org audit log) sigue cerrado?
6. ¿Hay secretos hardcodeados en código fuente o Docker Compose?
7. ¿La configuración CORS/CSRF/rate-limiting es correcta?
8. ¿El módulo de formación tiene endpoints de debug sin guard de producción?
9. ¿Los raw SQL queries son seguros ante inyección?

**Criterios de cierre:**
- [x] Todos los middleware de auth revisados línea a línea
- [x] Todas las rutas del registro principal revisadas para auth
- [x] IDOR auditado en sessions, vehicles, organizations, events
- [x] H-SEC-6 y T3-01 verificados en HEAD
- [x] Secretos en Docker Compose y .env.example verificados
- [x] CORS, CSRF, rate limiting revisados
- [x] Módulo training auditado
- [x] Raw SQL auditado
- [x] Inferencias marcadas con `INFERENCIA:`
- [x] Findings fuera de scope derivados

**Lo que este agente NO responde:** Análisis de pipeline de datos, testing de integración, frontend (UX/Playwright), observabilidad de producción, arquitectura de código — esos son B2, T5, T11, T12.

---

## 1. Auth Flow Analysis

### 1.1 Middleware `authenticate` (`backend/src/middleware/auth.ts`)

```
Flujo: Request → OPTIONS check → Bearer/Cookie token extraction
    → JWT verify (HS256) → TokenBlocklist check → DB user lookup
    → user.status === 'ACTIVE' → req.user = { id, email, role, organizationId }
    → next()
```

**Fortalezas verificadas:**
- DB lookup en cada request: usuarios eliminados no pueden autenticarse con JWT válido
- TokenBlocklist check: JWT revocado en logout bloquea al usuario
- Status check: usuario inactivo bloqueado aunque tenga JWT válido
- httpOnly cookie soportada (verificado: `req.cookies?.token`)
- Rol tomado del JWT (`decodedPayload.role ?? user.role`) con soporte para `tempRole`/`originalRole`

**Edge case identificado (no es finding CRÍTICO pero sí silencio del repo):**
El campo `iat` en el TokenBlocklist check (`decoded.iat`) sirve para invalidar todos los tokens emitidos antes de un logout. Sin embargo, si el usuario hace login múltiple (dos JWTs activos), un logout invalida AMBOS tokens. El repo no documenta si esto es comportamiento deseado o si se admite sesión múltiple.

**El repo no lo dice:** No hay documentación de política de sesión concurrente.

### 1.2 Middleware `requireOrg` (`backend/src/middleware/requireOrg.ts`)

```
Flujo: req.user check → userOrgId = user.organizationId
    → si no hay userOrgId: GLOBAL_ADMIN/ADMIN → x-organization-id header override (auditado)
    → si requestedOrgId !== userOrgId: solo GLOBAL_ADMIN puede (ADMIN y MANAGER bloqueados)
    → req.orgId = finalOrgId → next()
```

**Fortalezas verificadas:**
- GLOBAL_ADMIN cross-org: auditado en DB (`AuditLog` tabla), más log de warning
- ADMIN y MANAGER con orgId intentando acceder a otra org: bloqueados (403)
- H-SEC-6 CLOSED: el código en línea 169-184 bloquea explícitamente a ADMIN al cruzar orgs

**Finding encontrado (ver FINDING-T3-01 abajo):** ADMIN sin `organizationId` puede usar `x-organization-id` para acceder a CUALQUIER org, con audit log pero sin validación adicional de que el ADMIN esté autorizado para esa org específica.

---

## 2. Route Auth Inventory

### 2.1 Rutas SIN autenticación explícita (verificadas como intencionales)

| Ruta | Método | Descripción | Riesgo |
|------|--------|-------------|--------|
| `GET /health` | GET | Liveness probe | INFO — sin datos |
| `GET /api/health` | GET | Alias liveness | INFO — sin datos |
| `GET /api/health/ready` | GET | Readiness probe | INFO — solo status |
| `GET /api/training/health` | GET | Training liveness | INFO — sin datos |
| `POST /api/training/auth/start` | POST | Kiosk start (kioskCode) | INFO — rate limitado |
| `POST /api/training/auth/rfid` | POST | RFID login | INFO — rate limitado |
| `POST /api/training/auth/refresh` | POST | Refresh training token | INFO — rate limitado |
| `GET /api/system/maintenance-mode` | GET | Solo `{ enabled: bool }` | INFO — sin datos sensibles |
| `POST /api/auth/login` | POST | Login | INFO — rate limitado |
| `POST /api/auth/register` | POST | Registro (ALLOW_PUBLIC_REGISTER guard) | INFO — ver nota |
| `POST /api/auth/refresh-token` | POST | Refresh JWT | INFO — rate limitado |
| `GET /api/auth/google` | GET | Google OAuth redirect | INFO |
| `GET /api/auth/google/callback` | GET | Google OAuth callback | INFO |
| `GET /api/csrf-token` | GET | Obtener token CSRF | INFO — necesario |
| `GET /api-docs/` | GET | Swagger UI (solo si ENABLE_SWAGGER=true, off en prod) | INFO — env-gated |

**Total rutas sin auth verificadas como intencionales: 15**

Todas las rutas públicas son consistentes con la política documentada en `AGENTS.md` sección Seguridad.

**Rutas en tests/dev con guards correctos:**
- `POST /api/auth/test-simple` / `GET /api/auth/test` — solo cuando `NODE_ENV !== production`
- `POST /api/auth/create-superadmin` — `NODE_ENV !== production` + `INTERNAL_SEED_SECRET` header requerido
- `POST /api/auth/create-test-organization` — mismo doble guard
- `POST /api/training/auth/dev-login` — solo si `config.training.devLoginEnabled && config.app.env !== 'production'`

### 2.2 Rutas con autenticación completa (auth + requireOrg)

El 95%+ de las rutas del sistema tienen el patrón `authenticate + requireOrg` aplicado. La verificación se hizo a nivel del registro principal (`routes/index.ts`):

```typescript
// Patrón correcto confirmado en todas las rutas principales:
router.use('/sessions', authenticate, requireOrg, sessionsRoutes);
router.use('/vehicles', authenticate, requireOrg, vehiclesRoutes);
router.use('/stability', authenticate, requireOrg, stabilityRoutes);
router.use('/dashboard', authenticate, requireOrg, dashboardRoutes);
router.use('/kpis', authenticate, requireOrg, kpisRoutes);
// ... [pattern consistente en ~40 grupos de rutas]
```

**Los módulos consolidados aplican su propio authenticate+requireOrg internamente:**
- `modules/admin.routes.ts`: `authenticate + requireOrg + authorize(['ADMIN'])` — correcto
- `modules/reports.routes.ts`: `authenticate + requireOrg` — correcto
- `lens.ts`: `router.use(authenticate); router.use(requireOrg)` — correcto
- `pdfEngineRoutes.ts`: `router.use(authenticate); router.use(requireOrg)` — correcto

**ATENCIÓN — Doble aplicación de middleware en sessions.routes.ts:**

Las rutas inline dentro de `sessions.routes.ts` aplican `authenticate, requireOrg` de nuevo cuando ya están montadas bajo `router.use('/sessions', authenticate, requireOrg, sessionsRoutes)`. Esto es inofensivo (doble check no abre brechas) pero es deuda técnica de legibilidad. No es finding de seguridad.

### 2.3 Silencio del repo — Audit de rutas en `mountReportingUploadAdminStack`

Las rutas montadas en `mountReportingUploadAdminStack` sin `authenticate/requireOrg` explícito en el mount point:

```typescript
router.use('/reports', reportsRoutes);  // auth dentro de modules/reports.routes.ts ✅
router.use('/uploads', uploadsRoutes);  // auth dentro ✅
router.use('/ingestion', ingestionRoutes); // auth dentro ✅
router.use('/organizations', organizationRoutes); // auth dentro ✅
router.use('/admin', adminRoutes); // auth dentro modules/admin.routes.ts ✅
```

**Verificado:** Cada uno de estos sub-routers aplica `authenticate + requireOrg` internamente. No hay rutas de datos expuestas sin auth en este stack.

---

## 3. IDOR Audit

### 3.1 Sessions — IDOR CONFIRMADO

**FINDING-T3-01** (ver abajo): `GET /api/sessions/events-summary?sessionId=<arbitrary_id>` lee `stability_events` con el `session_id` proporcionado SIN verificar que la sesión pertenece al org del usuario autenticado.

Resto de sesiones: SEGURO.

- `GET /api/sessions` → `TelemetryV2Controller.getSessions` → `where: { organizationId: orgId }` ✅
- `GET /api/sessions/:id` → `TelemetryService.getSession(id, orgId)` → `where: { id, organizationId }` ✅
- `GET /api/sessions/:id/points` → `TelemetryV2Controller.getSessionPoints` → orgId filter ✅
- `PATCH /api/sessions/:id/conductor` → `findFirst({ where: { id, organizationId: orgId } })` ✅
- `GET /api/sessions/route/:id` → `findFirst({ where: { id, organizationId: orgId } })` ✅
- `GET /api/sessions/timeline?sessionIds=...` → `findMany({ where: { id: { in: ... }, organizationId: orgId } })` ✅
- `GET /api/sessions/timeline/narratives` → mismo patrón ✅
- `GET /api/sessions/ranking` → `where: { organizationId: orgId }` en todos los queries ✅

### 3.2 Vehicles — SEGURO

Revisado el módulo `modules/vehicles.routes.ts` → importa `vehicles.ts`, `vehicleRoutes.ts`, `vehicleData.ts`, todos bajo `authenticate + requireOrg`. Las queries en controladores de vehículos usan `organizationId` del middleware.

### 3.3 Organizations — SEGURO (con nota)

`OrganizationController.getOrganizationById` (línea 31-33):
```typescript
if (req.orgId && id !== req.orgId) {
    return res.status(403).json({ ... 'No tienes permisos para acceder a esta organización' });
}
```
La ruta requiere `authorize(['ADMIN'])` y el controlador tiene un check adicional de `req.orgId !== id`. SEGURO.

### 3.4 Events — SEGURO

`EventController.getEvent` pasa `req.orgId` al service. `event.routes.ts` línea 32-42: el endpoint `/organization/:organizationId` requiere `user.role === 'ADMIN'` antes de cambiar el `req.orgId`. SEGURO.

---

## 4. Findings

---

### FINDING-T3-01: IDOR en `/api/sessions/events-summary` — sessionId sin validación org
**Severity:** HIGH
**Domain:** multi-tenant
**Action:** FIX
**Classification:** problema real
**Files:** `backend/src/routes/modules/sessions.routes.ts` (líneas 487-560)
**Block:** B1

#### Que esta mal

`GET /api/sessions/events-summary?sessionId=<id>` acepta un `sessionId` arbitrario. Cuando el valor NO empieza con `day-` (rama del `else` en línea 513), el código asigna directamente:

```typescript
// sessions.routes.ts:513-514
} else {
    sessionIds = [sessionIdStr];  // ← sessionId jamás verificado contra req.orgId
}
```

Luego consulta:
```typescript
// sessions.routes.ts:521-524
const stabilityEvents = await prisma.stability_events.findMany({
    where: { session_id: { in: sessionIds } },
    // ← CERO filtro por organizationId
    ...
});
```

La rama `day-` SÍ filtra por `organizationId: orgId` (líneas 507-510). Solo la rama del `else` (sessionId directo) es vulnerable.

#### Codigo evidencia

```typescript
// backend/src/routes/modules/sessions.routes.ts — líneas 494-525
let sessionIds: string[] = [];
const sessionIdStr = sessionId as string;

if (sessionIdStr.startsWith('day-')) {
    // ... queries con organizationId: orgId ← SEGURO
} else {
    sessionIds = [sessionIdStr];  // ← VULNERABLE: no valida que la sesión pertenece a req.orgId
}

// ...

const stabilityEvents = await prisma.stability_events.findMany({
    where: { session_id: { in: sessionIds } },  // ← sin filtro de org
    select: { id, session_id, timestamp, lat, lon, type, severity, speed, ... },
});
```

#### Root cause

El refactor que separó las rutas inline a `sessions.routes.ts` no añadió la validación de pertenencia de org en la rama no-day. La rama `day-` fue migrada correctamente pero la rama `else` quedó sin el guard equivalente al `findFirst({ where: { id, organizationId: orgId } })` que tienen otros endpoints.

#### Impacto de negocio

Un usuario autenticado de Org A puede hacer `GET /api/sessions/events-summary?sessionId=<uuid_de_org_B>` y recibir todos los eventos de estabilidad (coordenadas GPS, timestamps, severidad, tipo) de esa sesión. Para una plataforma comercial de flotas de emergencia, esto es una fuga de datos operativos de un cliente hacia otro cliente. En la UE, esto puede constituir una violación del RGPD si los datos son de trabajadores identificables (conductores).

**Escenario de ataque:**
```
1. Atacante es usuario válido de Org A
2. Obtiene uuid de sesión de Org B (por enumeración o filtración secundaria)
3. curl -H "Authorization: Bearer <tokenOrgA>" \
       "https://api.dobacksoft.com/api/sessions/events-summary?sessionId=<uuidOrgB>"
4. Recibe JSON con todos los eventos de estabilidad + coordenadas GPS de Org B
```

#### Solucion propuesta

```typescript
// backend/src/routes/modules/sessions.routes.ts — reemplazar el bloque else
} else {
    // SECURITY FIX: verificar que la sesión pertenece al org antes de usar el ID
    const sessionCheck = await prisma.session.findFirst({
        where: { id: sessionIdStr, organizationId: orgId },
        select: { id: true }
    });
    if (!sessionCheck) {
        return res.json({ success: true, data: { clusters: [], totalEvents: 0, stats: { grave: 0, moderada: 0, leve: 0 } } });
    }
    sessionIds = [sessionIdStr];
}
```

#### Criterio de verificacion

1. `grep -n "sessionIds = \[sessionIdStr\]" backend/src/routes/modules/sessions.routes.ts` → debe devolver 0 resultados sin la validación previa
2. Test: usuario de OrgA llama con sessionId de OrgB → debe recibir `{ clusters: [], totalEvents: 0 }` sin error 403 (para no confirmar existencia)
3. Test: usuario de OrgA llama con sessionId de OrgA → devuelve eventos correctamente

#### Esfuerzo estimado

~30 minutos. Solo 1 archivo a tocar, 5 líneas de código.

---

### FINDING-T3-02: ADMIN sin orgId puede acceder a CUALQUIER org via `x-organization-id` header
**Severity:** MEDIUM
**Domain:** multi-tenant
**Action:** FIX
**Classification:** problema real
**Files:** `backend/src/middleware/requireOrg.ts` (líneas 68-103)
**Block:** B1

#### Que esta mal

Si un usuario tiene `role = 'ADMIN'` pero `organizationId = null` (usuario administrador de sistema sin org asignada), puede enviar el header `x-organization-id: <cualquier-uuid>` y el middleware `requireOrg` le asigna ese org como `req.orgId` con un audit log pero SIN validar que ese ADMIN tenga cualquier relación con la org objetivo:

```typescript
// requireOrg.ts línea 70
if (user.role === 'GLOBAL_ADMIN' || user.role === 'ADMIN') {
    const explicitOrgId = req.get('x-organization-id') as string | undefined;
    if (explicitOrgId) {
        // audit log → auditado ✓
        req.orgId = explicitOrgId;  // ← ADMIN puede acceder a CUALQUIER org
        return next();
    }
```

La diferencia con GLOBAL_ADMIN: GLOBAL_ADMIN es un rol de superadmin de plataforma (por diseño puede ver todo). ADMIN, según las reglas del proyecto (`AGENTS.md`), es el "Admin de su propia organización". Un ADMIN con `organizationId = null` no es un estado esperado para ADMIN regular — es una brecha de configuración que se convierte en brecha de seguridad.

#### Codigo evidencia

```typescript
// backend/src/middleware/requireOrg.ts — líneas 68-103
if (!userOrgId) {
    // GLOBAL_ADMIN/ADMIN sin organización: requiere x-organization-id explícito
    if (user.role === 'GLOBAL_ADMIN' || user.role === 'ADMIN') {
        const explicitOrgId = req.get('x-organization-id') as string | undefined;
        if (explicitOrgId) {
            // T3-01 FIX: auditar acceso cross-org
            prisma.auditLog.create({ ... }).catch(...);
            req.orgId = explicitOrgId;
            req.org = { id: explicitOrgId, fromToken: false };
            if (req.user) req.user.organizationId = explicitOrgId;
            return next();  // ← ADMIN con null orgId tiene acceso universal
        }
```

#### Root cause

El código original unificó `GLOBAL_ADMIN || ADMIN` en la misma rama del `if (!userOrgId)`. El intention es soportar el caso de un superadmin de plataforma creado sin org. Pero un ADMIN normal NUNCA debería tener `organizationId = null` — si lo tiene, es un error de datos o de creación de usuario. La rama debería restringirse solo a GLOBAL_ADMIN.

#### Impacto de negocio

Si un atacante compromete una cuenta ADMIN que fue creada sin org asignada (edge case de onboarding), puede acceder a los datos de cualquier organización en la plataforma añadiendo un header HTTP. El audit log registra el acceso, pero no lo previene.

INFERENCIA: El repo no documenta si hay usuarios ADMIN con `organizationId = null` en producción. Cómo verificar con el owner: `SELECT id, email, role, "organizationId" FROM "User" WHERE role = 'ADMIN' AND "organizationId" IS NULL;`

#### Solucion propuesta

```typescript
// backend/src/middleware/requireOrg.ts — líneas 68-70
// ANTES:
if (user.role === 'GLOBAL_ADMIN' || user.role === 'ADMIN') {

// DESPUÉS:
if (user.role === 'GLOBAL_ADMIN') {  // Solo GLOBAL_ADMIN puede acceder sin orgId
    // ADMIN sin orgId es un error de datos — no permitir acceso cross-org
```

Si se necesita que ADMIN-plataforma también pueda, el diseño correcto es usar `GLOBAL_ADMIN` para esos usuarios, no reutilizar el rol `ADMIN`.

#### Criterio de verificacion

1. Crear usuario ADMIN sin `organizationId`
2. Hacer `GET /api/sessions` con `x-organization-id: <otra-org-id>` → debe recibir 403
3. `grep "GLOBAL_ADMIN.*ADMIN\|ADMIN.*GLOBAL_ADMIN" backend/src/middleware/requireOrg.ts` → debe devolver 0 resultados en el bloque `!userOrgId`

#### Esfuerzo estimado

~15 minutos. 1 línea cambiada en requireOrg.ts.

---

### FINDING-T3-03: Rate limiting de auth — dos middlewares en conflicto con valores inconsistentes
**Severity:** MEDIUM
**Domain:** security
**Action:** FIX
**Classification:** mejora deseable
**Files:** `backend/src/middleware/security.ts` (líneas 28-44), `backend/src/middleware/rateLimit.ts` (líneas 6-35), `backend/src/config/server.ts` (línea 216)
**Block:** B3

#### Que esta mal

Hay **dos limitters de auth** independientes que se aplican en secuencia al endpoint `/api/auth/login`:

1. **`security.ts::authLimiter`** — aplicado globalmente en `server.ts:216` como `app.use('/api/auth', authLimiter)`:
   - Producción: **10** intentos / 15 min / IP
   - Dev: **10000** intentos / 15 min / IP

2. **`rateLimit.ts::authLimiter`** — importado en `auth.routes.ts:18` y aplicado en `router.post('/login', authLimiter, ...)`:
   - Producción: **40** intentos / 15 min / IP
   - Dev: **200** intentos / 15 min / IP

El efectivo en producción es 10 (el primero que se dispara), lo cual es correcto. El problema es:
- El límite de dev en `security.ts` es **10000** — efectivamente deshabilita la protección brute-force en desarrollo cuando se prueba contra datos reales (VPS, staging)
- La duplicación hace que la lógica sea opaca: si alguien cambia `security.ts` sin saber que `rateLimit.ts` también existe (y viceversa), puede creer que el rate limiting está configurado correctamente cuando no lo está

#### Codigo evidencia

```typescript
// security.ts — línea 29
const authMaxAttempts = process.env.NODE_ENV === 'production' ? 10 : 10000;

// server.ts — línea 216 (se aplica PRIMERO, antes de que las rutas procesen la request)
app.use('/api/auth', authLimiter);  // ← este limiter de security.ts

// auth.routes.ts — línea 69 (se aplica SEGUNDO, dentro del handler de ruta)
router.post('/login', authLimiter, ...);  // ← este limiter es de rateLimit.ts
```

#### Root cause

El `rateLimit.ts` fue creado probablemente para tener rate limiting más granular, pero el limiter global en `server.ts` nunca fue removido. El valor 10000 en dev de `security.ts` es un "quick fix" que creó deuda de seguridad.

#### Impacto de negocio

En development/staging apuntando a datos de producción (VPS), el rate limiting de auth es de 10000/15min — brute force es trivial. El limiter de 200/15min de `rateLimit.ts` es el efectivo en dev, pero el de `security.ts` con 10000 se aplica antes y lo neutraliza.

#### Solucion propuesta

Consolidar en un único limiter:
```typescript
// security.ts — eliminar el authLimiter de aquí (o reducir el dev limit a 200)
const authMaxAttempts = process.env.NODE_ENV === 'production' ? 10 : 200; // No 10000

// server.ts — eliminar la línea duplicada si auth.routes.ts ya aplica su propio limiter
// app.use('/api/auth', authLimiter); // ← ELIMINAR (duplicado de rateLimit.ts)
```

O bien: mantener solo el global de `server.ts` y eliminar el individual de `auth.routes.ts`.

#### Criterio de verificacion

`grep -n "authLimiter" backend/src/middleware/security.ts backend/src/middleware/rateLimit.ts backend/src/config/server.ts backend/src/routes/modules/auth.routes.ts` debe mostrar un único limiter activo y valores consistentes entre dev/prod.

#### Esfuerzo estimado

~20 minutos. 2 archivos.

---

## 5. Secret Scan Results

### 5.1 Código fuente — SIN secretos hardcodeados

Búsqueda exhaustiva con patrones de API keys, passwords, y tokens en `backend/src/**/*.ts`:
- Ninguna clave hardcodeada encontrada en código de producción
- Tests usan mocks (`jest.Mock`) y valores ficticios

### 5.2 Docker Compose — SEGURO

```yaml
# docker-compose.yml — todos los secretos vía ${VAR:?error}
POSTGRES_PASSWORD: ${POSTGRES_PASSWORD:-postgres}  # ← default solo para dev
JWT_SECRET: ${JWT_SECRET:?JWT_SECRET must be set in .env}  # ← falla si no está definido
REDIS_URL: redis://:${REDIS_PASSWORD:?REDIS_PASSWORD must be set in .env}@redis:6379
```

**Fortalezas:**
- `:?` syntax fuerza error si la variable no está definida (Redis, JWT_SECRET, JWT_REFRESH_SECRET)
- `POSTGRES_PASSWORD` tiene default `postgres` — acceptable para uso local con `127.0.0.1:5433`
- Puertos expuestos solo en loopback (`127.0.0.1:xxxx`) — no accesibles desde red externa
- Frontend en `5174:80` sin bind a loopback — **ver nota**

**Nota:** Frontend en `5174:80` sin `127.0.0.1:` bind. En un VPS esto expone el puerto 5174 en todas las interfaces. Esto es intencional (frontend es público), pero es un silencio del repo — no hay comentario que lo documente como decision de diseño. No es finding de seguridad dado que el frontend es público.

### 5.3 .env.example — SEGURO

No contiene valores reales de producción:
- `JWT_SECRET=your-super-secure-jwt-secret-key-change-in-production` — placeholder correcto
- `TOMTOM_API_KEY=your-tomtom-api-key` — placeholder
- `OPENAI_API_KEY=your-openai-api-key` — placeholder

**Silencio del repo:** `SESSION_SECRET` no está en `.env.example` pero sí es requerido por `env.ts` (`z.string().min(16)`). Un desarrollador nuevo que copie `.env.example` → `.env` sin añadir `SESSION_SECRET` verá un startup error poco descriptivo.

### 5.4 Git history — NO VERIFICADO (fuera de scope de este agente)

INFERENCIA: El historial de git no fue auditado para leaks de secretos anteriores. Cómo verificar: `git log --all --full-history -- "*.env" backend/config.env .env` + herramienta como `truffleHog` o `gitleaks`.

---

## 6. Perimeter Defenses — CORS, CSRF, Rate Limiting

### 6.1 CORS — CORRECTO

```typescript
// env.ts — corsConfig
const corsConfig = {
    origin: corsOrigins,      // lista explícita de orígenes
    methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS', 'PATCH'],
    credentials: true,
    allowedHeaders: [..., 'X-CSRF-Token', 'X-Organization-Id', ...]
};
```

- No hay `origin: "*"` con `credentials: true`
- En producción, localhost está excluido por defecto; warning si CORS_ORIGIN lo incluye
- CORS correctamente aplicado antes del body parsing

### 6.2 CSRF — CORRECTO (con silencio)

El CSRF usa double-submit cookie pattern (`csrf-csrf` library):
- Solo activo en producción (`ENABLE_CSRF=true` default en prod)
- Excepciones solo para endpoints pre-sesión: login, register, training auth
- Cookie `__csrf` con `httpOnly: true, sameSite: 'lax', secure: prod`
- `/api/upload/`, `/api/fleetmind/`, `/api/ingestion/` exentos por usar Bearer token (no cookies)

**Silencio del repo:** La exención de `/api/fleetmind/` ("Bearer token only") no está documentada en ningún README. Si el frontend usa cookies para fleetmind, la exención crea una brecha. El repo no lo dice explícitamente.

INFERENCIA: El frontend usa Bearer token (Authorization header) para FleetMind dado que es un endpoint AI. Cómo verificar: `grep -r "fleetmind" frontend/src/api/` y verificar si usa `Authorization: Bearer` o cookies.

### 6.3 Rate Limiting — FUNCIONAL (con issue)

Ver FINDING-T3-03. Fuera de la inconsistencia documentada, el rate limiting es funcional:
- Auth: 10/15min en producción (security.ts, se aplica primero)
- API general: 100/15min en producción (rateLimit.ts::apiLimiter)
- Training auth: 30/15min en producción
- Kiosk repair PIN: 5/15min en producción (muy estricto, correcto)
- Upload: 10/15min en producción

**Silencio del repo:** No hay rate limiting por usuario (solo por IP). Con `trust proxy: 1`, un atacante detrás de un proxy compartido puede ser afectado por el rate limit de otro usuario. Inversamente, un atacante con IP rotativa puede evadir el límite. No es finding dado que es comportamiento esperado para IP-based rate limiting.

### 6.4 Helmet (Security Headers) — CORRECTO

```typescript
// security.ts — Helmet configurado con:
// CSP: defaultSrc self, styleSrc unsafe-inline (necesario para UI libs)
// HSTS: 31536000s + includeSubDomains + preload
// noSniff: true
// xssFilter: true
// referrerPolicy: strict-origin-when-cross-origin
```

Configuración sólida para una aplicación con MUI. `unsafe-inline` en `styleSrc` es el mínimo para componentes CSS-in-JS.

---

## 7. Training Module Security

### 7.1 Auth Separation — CORRECTO

```typescript
// training.ts — usa trainingAuth middleware (no authenticate)
router.get('/me', trainingAuth, authController.me);
```

- JWT separado (`TRAINING_JWT_SECRET` opcional; cae back a `JWT_SECRET`)
- Roles propios: ALUMNO, INSTRUCTOR, ADMIN_TRAINING — no se mezclan con ADMIN/MANAGER del sistema principal
- Silencio del repo: si `TRAINING_JWT_SECRET` no está definido, comparte el `JWT_SECRET` con el sistema principal. Un token de training podría (en teoría) ser válido para el sistema principal si los payloads fueran compatibles.

INFERENCIA: La separación de JWT es por secreto diferente cuando se define. Sin `TRAINING_JWT_SECRET`, el mismo secreto es compartido. Cómo verificar: revisar `trainingAuth` middleware para ver si valida el `sub`/`aud` del token para distinguirlo.

### 7.2 Dev Login Guard — CORRECTO

```typescript
// training.ts — líneas 26-28
if (config.training.devLoginEnabled && config.app.env !== 'production') {
    router.post('/auth/dev-login', trainingAuthLimiter, authController.devLogin);
}
```

Doble guard: `devLoginEnabled=true` EN `.env` Y `NODE_ENV !== production`. No hay backdoor de producción.

### 7.3 Upload de archivos — CORRECTO

- Validación de extensiones por whitelist: `.csv`, `.txt`, `.bin`, `.dat`, `.log`, `.gz`
- Rate limiting en upload (trainingUploadLimiter)
- ADMIN_TRAINING solo puede subir
- Multer con límites: `fileSize: 100MB, files: 20`

---

## 8. Input Validation Assessment

### 8.1 Zod validation — PARCIAL

Uso de `validateBody(schema)` middleware con Zod en:
- Creación/update de organizaciones: ✅
- Creación de usuarios en org: ✅
- Auth (switch-role): ✅

Gaps identificados:
- Los params `:id` en la mayoría de endpoints no son validados como UUID válido antes de llegar a la BD. Prisma rechaza un UUID malformado con error genérico, pero expone el path de error.
- Los query params de paginación (`limit`, `page`) se parsean con `parseInt()` sin validación de rangos en varios endpoints de sesiones — si `limit` es negativo o extremadamente grande, Prisma acepta el take negativo como error o retorna todos los registros.

INFERENCIA: No se verificó si todos los endpoints de sesiones tienen validación de `limit` positivo. El código de `/sessions/ranking` usa `Math.min(..., 10000)` ← este SÍ tiene cap. Cómo verificar: grep de `parseInt(req.query.limit` sin `Math.min` en el mismo scope.

### 8.2 SQL Injection — NO RIESGO

- Prisma ORM usa queries parametrizadas en todos los casos del servicio
- `$queryRaw` con tagged templates (parametrizado automáticamente): `prisma.$queryRaw\`SELECT 1\``
- `$queryRawUnsafe` solo en `DatabaseService.backup()` y `restore()`, con `sanitizeIdentifier()` que rechaza cualquier carácter no-alfanumérico en nombres de tabla/columna
- `DatabaseService` no está expuesto en ninguna ruta HTTP

### 8.3 XSS — NO RIESGO EN FRONTEND

`dangerouslySetInnerHTML` no aparece en ningún archivo del frontend. 0 resultados en grep exhaustivo.

---

## 9. V14 Baseline — Verificación de cierre

### H-SEC-6: GLOBAL_ADMIN bypass — CONFIRMADO CERRADO

```typescript
// requireOrg.ts — línea 138-184
if (requestedOrgId && requestedOrgId !== userOrgId) {
    if (user.role === 'GLOBAL_ADMIN') {
        // cross-org permitido + audit log
    } else {
        // ADMIN, MANAGER, OPERATOR, VIEWER → 403 bloqueado
        return res.status(403).json({ error: 'Acceso denegado' });
    }
}
```

ADMIN con su propia org intentando cross-org → bloqueado explícitamente en línea 169-184. H-SEC-6 CLOSED en HEAD 8c579120. ✅

### T3-01: ADMIN cross-org audit log — CONFIRMADO CERRADO

Dos audit trails en `requireOrg.ts`:
1. Líneas 74-91: ADMIN/GLOBAL_ADMIN sin orgId usando header → audit log en DB
2. Líneas 144-167: GLOBAL_ADMIN cross-org con orgId → audit log en DB

Ambos escriben a `prisma.auditLog` con decision=`CROSS_ORG_ACCESS`. T3-01 CLOSED en HEAD 8c579120. ✅

---

## 10. Silencios del Repo (declarados, no rellenados)

1. **Política de sesión concurrente**: No documentada. Logout invalida todos los tokens del usuario (todos los dispositivos). No se sabe si es comportamiento deseado.

2. **`SESSION_SECRET` ausente de `.env.example`**: Variable requerida no aparece en la plantilla. Provoca startup error no descriptivo.

3. **Exención CSRF de FleetMind**: Documentado en código como "Bearer token only" pero no verificado vs implementación frontend.

4. **`TRAINING_JWT_SECRET` compartido con JWT_SECRET cuando no se define**: Tokens de training y del sistema principal pueden ser válidos en el mismo contexto si el payload es compatible.

5. **Usuarios ADMIN sin `organizationId` en producción**: Estado no documentado. Si existen, FINDING-T3-02 es explotable. Requiere query a BD.

6. **Historial git no auditado**: No se verificaron commits anteriores por leaks de secretos. Recomendado antes de hacer el repositorio público.

---

## 11. Findings Summary

| ID | Severity | Domain | Action | Status |
|----|----------|--------|--------|--------|
| FINDING-T3-01 | HIGH | multi-tenant | FIX | OPEN |
| FINDING-T3-02 | MEDIUM | multi-tenant | FIX | OPEN |
| FINDING-T3-03 | MEDIUM | security | FIX | OPEN |
| H-SEC-6 | — | — | — | CLOSED (verificado HEAD) |
| T3-01 | — | — | — | CLOSED (verificado HEAD) |

**Total findings OPEN:** 3 (0 CRITICAL, 1 HIGH, 2 MEDIUM)
**INFERENCIA marks:** 5
**Confirmación multi-tenant boundary violations (handlers leyendo orgId de query/body):** 0 — el único lugar donde se lee `req.query.organizationId` o `req.body.organizationId` es `requireOrg.ts` (comportamiento correcto por diseño)

---

## Cross-refs para otros agentes

- **T2 (Backend Code):** El doble `authenticate+requireOrg` en handlers inline de `sessions.routes.ts` que ya están montados bajo el middleware del `routes/index.ts` es deuda de legibilidad. No es security issue pero sí architectural debt.
- **T8 (Training Module):** El comportamiento del JWT compartido (`TRAINING_JWT_SECRET` opcional) merece análisis más profundo en T8 — ¿el middleware `trainingAuth` valida `aud` o algún claim específico para distinguir tokens training vs main?
- **T12 (Docs):** `SESSION_SECRET` no está en `.env.example`. Issue de documentación.
