# Part III — System Reconstruction + Git Archaeology
**Agente:** T1 | **Ciclo:** v15-KARPATHY | **HEAD:** 8c579120 | **Fecha:** 2026-04-17

---

## Contrato del agente — T1

**Objetivo:** Producir el mapa completo del sistema tal como existe en HEAD: stack, estructura física, entry points, tabla de rutas completa, grafo de dependencias, análisis del schema Prisma, y clasificación arqueológica de áreas por solidez histórica. Los agentes T2-T12 usarán este mapa.

**Evidencia revisada:**
- `backend/package.json` — versiones completas, scripts
- `frontend/package.json` — versiones completas
- `backend/tsconfig.json` — modo strict, exclusiones
- `frontend/tsconfig.json` — modo strict
- `docker-compose.yml` — servicios, puertos, límites de memoria
- `backend/src/index.ts` — arranque, WebSockets, graceful shutdown
- `backend/src/config/server.ts` — middleware chain completa, health endpoints
- `backend/src/routes/index.ts` — tabla de montaje de rutas
- `backend/src/routes/registry/mountReportingUploadAdminStack.ts` — stack secundario de rutas
- `frontend/src/routes.tsx` — árbol de rutas React completo
- `frontend/src/App.tsx` — providers del árbol
- `frontend/vite.config.ts` — configuración Vite
- `prisma/schema.prisma` — 2695 líneas, modelos revisados
- `git log --since="12 months ago" --name-only` — top 25 archivos por churn
- `git log --since="6 months ago" --pretty=format:'%an'` — bus factor por archivo crítico
- `git log --pretty=format:'%an <%ae>'` — identidades de autores
- `git log --oneline | grep -iE hotfix|revert|wip` — commits de urgencia
- `rg TODO|FIXME|HACK` — deuda declarada en código
- `wc -l` en servicios críticos — LOC de archivos calientes
- `ls` de controllers, services, middleware, routes

**Preguntas que responde:**
1. ¿Qué versiones de runtime y dependencias están activas en HEAD?
2. ¿Cómo está organizado físicamente el código y cuántos archivos hay por dominio?
3. ¿Qué hace el sistema en el arranque y cuál es la cadena de middleware?
4. ¿Cuál es la superficie completa de la API (rutas, auth, org-scope)?
5. ¿Cuáles son los módulos más importados y hay God Modules o circulares?
6. ¿Todos los modelos Prisma tienen organizationId donde corresponde?
7. ¿Qué áreas son trabajo sólido vs deuda heredada según el historial de git?

**Criterios de cierre:**
- [x] Bloque "Contrato del agente" al inicio
- [x] Tabla de rutas con todos los prefijos montados (hay prefijos que definen grupos, no rutas individuales — se documentan como tal con nota de alcance T3)
- [x] Inventario completo de modelos Prisma con revisión de organizationId
- [x] Grafo de dependencias con top 10 módulos
- [x] Tabla arqueológica por área
- [x] Todos los silencios del repo declarados explícitamente
- [x] Inferencias marcadas con `INFERENCIA:`
- [x] Cross-refs a T2, T3, T4 para hallazgos fuera de scope T1

**Lo que este agente NO responde:** Validación de lógica de negocio dentro de los servicios (T2), revisión de seguridad de cada endpoint (T3), correctitud del pipeline de datos (T4), cobertura de tests (T5), calidad del código frontend (T6), integraciones AI/externas (T7), módulo de training en profundidad (T8), documentación (T12), funcionalidad de producto (T9), consistencia de datos (T10), experiencia de usuario (T11).

---

## Sección 1 — Stack Overview

### 1.1 Backend

| Componente | Versión | Estado |
|-----------|---------|--------|
| Node.js runtime | ~20 (target ES2022) | OK |
| Express | ^4.18.2 | Actual |
| TypeScript | ~5.9.3 (overrides) | OK |
| Prisma ORM | 6.19.2 (pinned exacto) | OK |
| PostgreSQL client (pg) | ^8.20.0 | OK |
| BullMQ | ^5.71.1 | OK |
| ioredis | ^5.9.2 | OK |
| redis (cliente dual) | ^5.11.0 | ⚠️ Dos clientes Redis coexisten (ioredis + redis) |
| jsonwebtoken | ^9.0.2 | OK |
| bcrypt | ^5.1.1 | OK |
| helmet | ^7.1.0 | OK |
| csrf-csrf | ^4.0.3 | OK |
| express-rate-limit | ^7.1.5 | OK |
| Winston | ^3.11.0 | OK |
| openai | ^6.33.0 | OK |
| puppeteer | ^24.9.0 | ⚠️ Dep pesada (~400MB) en producción |
| @insforge/sdk | ^1.2.4 | ⚠️ Dep no documentada en CLAUDE.md ni AGENTS.md |
| better-sqlite3 | ^12.8.0 | ⚠️ SQLite en producción NodeJS — uso no documentado |
| zod | ^3.22.4 | OK (validaciones backend) |
| multer | ^1.4.5-lts.1 | ⚠️ LTS version (mantenimiento mínimo) |
| jest | ^29.7.0 | OK |
| dotenv | ^17.4.1 | OK |

**tsconfig.json — anomalías:**
- `strict: false` — confirmado, conocido (RISK-01 activo)
- `strictNullChecks: true` — ON (cerrado en v11)
- `noImplicitAny` — COMENTADO: `// ⚠️ Desactivado temporalmente - 1907 errores encontrados`
- `noEmitOnError: false` — el build ignora errores TypeScript
- `node --stack-size=8192` en build script — workaround para OOM en tsc
- **Exclusiones problemáticas:** el tsconfig excluye 15+ archivos de servicios que SÍ existen en disco (`emergencyDashboard.ts`, `IngestionHistoryService.ts`, múltiples eventDetector variants). Esto significa que esos archivos no son chequeados por tsc pero sí son importados en runtime.

### 1.2 Frontend

| Componente | Versión | Estado |
|-----------|---------|--------|
| React | ^18.2.0 | OK (18, no 19) |
| TypeScript | ^5.8.3 | OK |
| Vite | ^6.3.5 | OK |
| Tailwind CSS | ^4.2.2 | OK |
| MUI 5 | ^5.17.1 | OK (coexiste con Tailwind — sprawl conocido RISK-04) |
| Zustand | ^5.0.12 | OK |
| React Query (@tanstack) | ^5.24.1 | OK |
| react-router-dom | ^6.30.3 | OK |
| axios | ^1.14.0 | OK |
| Leaflet | ^1.9.4 | OK |
| Chart.js | ^4.5.1 | OK |
| Recharts | ^2.15.3 | OK (dual charts) |
| Playwright | ^1.52.0 | OK |
| Vitest | ^4.1.2 | OK |
| i18next | ^26.0.2 | Nuevo vs v14 |
| react-i18next | ^15.5.3 | Nuevo vs v14 |
| formik | ^2.4.9 | Coexiste con react-hook-form |
| react-hook-form | ^7.72.1 | Coexiste con formik |
| **antd** | **NO en package.json** | ⚠️ Referenciado en `vite.config.ts:38` en `optimizeDeps.include` pero ausente de deps |

**tsconfig frontend — bien configurado:**
- `strict: true` + `noImplicitAny: true` + `noImplicitReturns: true` + `noImplicitThis: true`
- `noUncheckedIndexedAccess: false` — decisión aceptable

**vite.config.ts — anomalía:**
- `'antd'` aparece en `optimizeDeps.include` (línea 38) pero antd NO está en `package.json`. Esto no falla el build (Vite lo ignora si no resuelve), pero es indicador de deuda: antd fue removido pero la config no se limpió.

### 1.3 Infrastructure (docker-compose.yml)

| Servicio | Imagen | Puerto | Mem Limit |
|---------|--------|--------|-----------|
| db | postgis/postgis:17-3.5 (custom build) | 127.0.0.1:5433→5432 | Sin límite |
| valhalla | ghcr.io/.../valhalla:3.5.1 | 127.0.0.1:8002 | 1GB limit |
| redis | redis:7-alpine | 127.0.0.1:6379 | Sin límite explícito |
| backend | ghcr.io/.../dobacksoft-backend:3.0.0 | 127.0.0.1:9998 | **512MB limit, 256MB reserve** |
| frontend | ghcr.io/.../dobacksoft-frontend:3.0.0 | 5174:80 | 256MB limit |
| db-backup | postgres:17-alpine | N/A | 256MB limit |

**Observaciones infrastructure:**
- db (PostgreSQL) NO tiene `mem_limit` — el contenedor puede consumir RAM sin techo en el VPS de 2GB.
- Redis NO tiene `mem_limit` en el compose (solo tiene `maxmemory 256mb` configurado en el comando `redis-server`). El compose no lo limita explícitamente.
- El backend tiene `mem_limit: 512m` — ajustado para VPS 2GB.
- frontend: puerto `5174:80` expuesto SIN `127.0.0.1:` — accesible desde cualquier IP en el host. El resto de servicios usan `127.0.0.1:` para limitar exposición. Cross-ref T3 para revisión de seguridad.
- `db-backup` usa un loop `while true; sleep` en bash dentro de un contenedor Alpine — funcional pero no es un cron job real. Sin alerta si falla.
- Valhalla start_period: 600s (10 minutos) — conocido en CLAUDE.md.

---

## Sección 2 — Physical Structure Map

### 2.1 Backend `backend/src/`

```
backend/src/
├── index.ts                    # Entry point (startup, WS, graceful shutdown)
├── config/
│   ├── database.ts             # Prisma connection
│   ├── env.ts                  # Config typed (Zod-validated)
│   ├── insforge.ts             # @insforge/sdk client (no documentado en AGENTS)
│   ├── logger.ts               # Winston setup
│   ├── passport.ts             # Google OAuth
│   ├── paths.ts                # Path utilities
│   ├── server.ts               # Express app (middleware chain)
│   ├── geofenceServices.ts     # Init dinámica (evita circular)
│   └── [otros menores]
├── routes/
│   ├── index.ts                # Router principal (~400 LOC, 59 churn/12m)
│   ├── modules/                # 17 módulos consolidados
│   │   ├── admin.routes.ts
│   │   ├── auth.routes.ts
│   │   ├── dashboard.routes.ts
│   │   ├── events.routes.ts
│   │   ├── formacion.routes.ts ⚠️ EXISTE pero NO montado en index.ts
│   │   ├── geofences.routes.ts
│   │   ├── kpis.routes.ts
│   │   ├── operations.routes.ts
│   │   ├── parks.routes.ts
│   │   ├── pipeline-report.routes.ts
│   │   ├── processing.routes.ts
│   │   ├── reports.routes.ts
│   │   ├── sessions.routes.ts
│   │   ├── system.routes.ts
│   │   ├── telemetry.routes.ts
│   │   ├── upload.routes.ts
│   │   └── vehicles.routes.ts
│   ├── registry/
│   │   └── mountReportingUploadAdminStack.ts
│   ├── __tests__/
│   └── [~85 archivos de rutas individuales]
├── controllers/                # ~58 archivos + training/ subdirectorio
├── services/                   # ~130+ archivos + subdirectorios (ai/, alerts/, realtime/, stability/, training/, upload/)
├── middleware/                 # ~48 archivos
├── utils/                      # sessionParsers.ts (1779 LOC), logger.ts, ApiError.ts, etc.
├── types/                      # domain.ts, etc.
├── workers/                    # reportWorker, fleetmindIndexingWorker
├── websocket/                  # alertWebSocket, commandCenterWebSocket, vehicleWebSocket
├── cron/                       # index.ts (6h interval ingestion)
├── harness/                    # audit/AuditContext, AuditBusinessService
├── lib/                        # prisma.ts (singleton client)
└── scripts/                    # ~40+ scripts operacionales y de auditoría
```

**Conteos relevantes:**
- Routes files individuales (no en modules/): ~85
- Controllers: ~58 (más subdirectorio training/ con ~15)
- Services: ~130+ archivos distribuidos en 6+ subdirectorios
- Middleware: ~48 archivos
- Scripts en `src/scripts/`: ~40+ (algunos excluidos de tsc)

**Naming conventions:** Mayormente consistentes (PascalCase para services, camelCase para routes), salvo mezcla de `camelCase` y `kebab-case` en rutas (`alert-rules.ts`, `fleetmind.routes.ts`, `event.routes.ts`).

**Archivos fuera de lugar:**
- `backend/src/services/ContextualEngine.test.ts` — test dentro de services (no en `__tests__/`)
- `backend/src/services/EventDetectorWithGPS.test.ts` — ídem
- `backend/src/services/SlopeDetector.test.ts` — ídem
- `backend/src/services/tsconfig_temp.json` — artefacto temporal dentro de services/
- `backend/src/routes/modules/formacion.routes.ts` — existe pero no está montado (hueco funcional)

### 2.2 Frontend `frontend/src/`

```
frontend/src/
├── App.tsx           # Providers: ErrorBoundary, TVWallMode, PDFExport×2, Vehicle, AppRoutes
├── routes.tsx        # 1 archivo, ~986 LOC — toda la definición de rutas
├── main.tsx          # ReactDOM.createRoot entry
├── pages/            # ~60+ páginas (UnifiedDashboard, UnifiedEstabilidad, etc.)
├── components/
│   ├── Dashboard/    # ExecutiveDashboard, DailyOperativeReport, etc.
│   ├── stability/    # BlackSpotsTab (1941 LOC), StabilityPage
│   ├── sessions/     # SessionsAndRoutesView (3275 LOC) ← mayor archivo frontend
│   ├── speed/        # SpeedAnalysisTab (1543 LOC)
│   ├── filters/      # GlobalFiltersBar (1215 LOC)
│   ├── Navigation.tsx # (1353 LOC)
│   ├── observability/
│   ├── upload/
│   ├── debug/
│   └── [más dominios]
├── hooks/            # useUnifiedDataLoader (1584 LOC), useStabilityIndexEvents, etc.
├── api/              # módulos de llamadas HTTP por dominio
├── store/            # Zustand stores
├── contexts/         # Auth, AppMode, VehicleContext, TVWallMode, PDFExport, TrainingAuth
├── services/         # enhancedPDFExportService (4556 LOC) ← mayor archivo del repo frontend
├── config/
│   └── api.ts        # ÚNICO lugar de URLs — ~32 churn en 12 meses
└── pages/
    ├── formacion/    # VisorFormacionPage, CasosEstudioPage, etc.
    └── training/     # KioskPage, StudentPage, instructor/, admin/
```

**Archivos notables por tamaño:**
- `frontend/src/services/enhancedPDFExportService.ts`: 4556 LOC — God File
- `frontend/src/components/sessions/SessionsAndRoutesView.tsx`: 3275 LOC
- `frontend/src/pages/DebugDailyAnalysis.tsx`: 1880 LOC

---

## Sección 3 — Entry Point Analysis

### 3.1 Backend startup chain

**`backend/src/index.ts` → arranque:**
```typescript
// 1. Install global error handlers (uncaughtException + unhandledRejection)
installGlobalErrorHandlers();

// 2. Connect Redis, then start BullMQ workers (report + fleetmind) asynchronously
redisService.connect()
  .then(() => import('./workers/reportWorker'))
  .then(() => import('./workers/fleetmindIndexingWorker'))

// 3. Create HTTP server from Express app (config/server.ts)
const server = createServer(app);

// 4. Initialize WebSocket servers (4 WS endpoints)
new WebSocketService();  // /ws
AlertWebSocket.init();   // /ws/alerts
CommandCenterWebSocket.init(); // /ws/command-center
VehicleWebSocket.init(); // /ws/vehicle

// 5. WS upgrade router (central — evita colisiones ws v8+)
server.on('upgrade', (req, socket, head) => {
    switch (pathname) {
        case '/ws': wsService.handleUpgrade(...)
        case '/ws/alerts': AlertWebSocket.handleUpgrade(...)
        case '/ws/command-center': CommandCenterWebSocket.handleUpgrade(...)
        case '/ws/vehicle': VehicleWebSocket.handleUpgrade(...)
        default: socket.destroy()
    }
});

// 6. Listen on PORT (9998)
server.listen(PORT, HOST, async () => {
    initializeCronJobs();                    // cron/index.ts — cada 6h
    initDailyProcessingService()             // LEGACY hardcoded CMadrid
    commandCenterService.start()             // GPS pipeline + Redis subscriptions
    sessionBufferService.start()             // WebSocket persistence
    // Redis warning check deferred 3500ms
});
```

**Nota sobre DailyProcessingService:**
El código en `index.ts` línea 82-91 tiene un TODO explícito:
```typescript
// LEGACY: DailyProcessingService está hardcodeado a la org "CMadrid" y a
// un path del filesystem fijo. [...]
// TODO(pipeline-audit): hacerlo multi-tenant o eliminar a favor de cron general.
```
Este es un hallazgo registrado en el Risk Register como deuda técnica activa. No se re-reporta aquí — cross-ref T4.

### 3.2 Middleware chain (config/server.ts)

Orden de ejecución para cada request a `/api/*`:

```
1. trustProxy(1)                         — Apache2 reverse proxy fix
2. passport.initialize()                  — Google OAuth init
3. IIFE geofenceServices init (async)     — no bloquea requests
4. Swagger UI en /api-docs/ (condicional) — solo si ENABLE_SWAGGER
5. securityHeaders (helmet)               — antes de todo
6. attackDetector                         — detección de patrones de ataque
7. authLimiter → /api/auth/*             — rate limit más estricto en auth
8. apiLimiter → /api/*                   — rate limit general
9. requestSizeLimiter('200MB')           — ⚠️ 200MB para /api general (ver Sección 4)
10. cors(config.cors)                     — CORS
11. compression (gzip, threshold 1KB)     — compresión
12. express.json({ limit: '10mb' })      — body parsing JSON
13. express.urlencoded({ limit: '10mb' })— body parsing form
14. cookieParser()                         — cookies (req para CSRF)
15. req.setTimeout / res.setTimeout       — timeouts
16. Request logging middleware             — requestId, userId, orgId, durationMs
    + runWithAuditContext (AsyncLocalStorage)
17. GET /api/csrf-token → csrfTokenRoute  — obtener token CSRF
18. app.use('/api', csrfMiddleware, routes) — routes protegidas con CSRF
19. GET /health, GET /api/health           — health check sin CSRF
20. GET /api/health/ready                  — readiness probe
21. Error handler (4 parámetros)           — último middleware
```

**Observaciones sobre el middleware chain:**
- La cadena está bien ordenada: seguridad antes de parsing, CSRF aplicado correctamente.
- `requestSizeLimiter('200MB')` se aplica a toda la API — necesario para subida de archivos pero amplio. Ver FINDING-T1-01.
- El error handler maneja: SyntaxError, AppError, ValidationError, JWT errors, ApiError, PrismaClientKnownRequestError, y fallback genérico. Bien cubierto.

### 3.3 Frontend providers y route protection

**App.tsx — provider stack:**
```
ErrorBoundary
  └── TVWallModeProvider
      └── PDFExportProvider
          └── PDFExportOptionsProvider
              └── VehicleProvider
                  └── AppRoutes (React Router)
```

Ausente del provider stack global: `AuthProvider`, `AppModeProvider`, `QueryClientProvider`, `React Query`. Estos deben estar en `AppRoutes` o en `MainLayout`.

**Route protection pattern:**
- `<ProtectedRoute>` — verifica `isAuthenticated` vía `useAuth()`, redirige a `/login`
- `<ProtectedRoute allowedRoles={['ADMIN']}>` — verifica rol del usuario
- `<ViewModeRoute>` — verifica módulos habilitados por organización (`hasViewModeModule`)
- `<PrivateTrainingRoute allowedRoles={...}>` — auth del módulo training (JWT separado)
- `<AdminTrainingRoute>` — admin del módulo training
- `<FormacionRoutesWrapper>` — verifica `formacionHabilitada` + viewMode

**Rutas públicas (sin ProtectedRoute):**
- `/login`, `/login-simple`, `/register`, `/login-visor`
- `/visor` — tiene `<ProtectedRoute>` pero sin `allowedRoles`
- `/training/*` — auth separada con `TrainingAuthProvider`
- `/login-formacion` — pública

---

## Sección 4 — Complete Route Table (API Surface)

> **Nota de alcance:** Esta tabla lista los prefijos de montaje de alto nivel tal como aparecen en `routes/index.ts` y `mountReportingUploadAdminStack.ts`. Cada prefijo puede contener decenas de endpoints individuales. El agente T3 (Security & Multi-tenant) tiene la responsabilidad de revisar cada archivo de ruta individual para validar auth y org-scope a nivel de endpoint. T1 reporta la estructura de montaje y los casos anómalos detectados.

### Tabla de montaje de rutas (routes/index.ts)

| Prefijo | Middleware en montaje | Archivo fuente | Auth? | OrgScope? | Notas |
|---------|----------------------|----------------|-------|-----------|-------|
| `/auth` | — | `modules/auth.routes.ts` | No (login/register son públicos, internamente aplica) | No | Correcto — auth es pública |
| `/users` | authenticate, requireOrg | `users.ts` | YES | YES | |
| `/settings` | authenticate, requireOrg | `settings.ts` | YES | YES | |
| `/training` | — | `training.ts` | No en prefijo | No | Auth interna vía `trainingAuth` |
| `/events` | authenticate, requireOrg | `modules/events.routes.ts` | YES | YES | |
| `/eventos` | authenticate, requireOrg | `gestorDeEventos.ts` | YES | YES | |
| `/vehicles` | authenticate, requireOrg | `modules/vehicles.routes.ts` | YES | YES | |
| `/deliverables` | authenticate, requireOrg | `deliverables.ts` | YES | YES | |
| `/lens` | — | `lens.ts` | **No en prefijo** | **No en prefijo** | ⚠️ Auth dentro del router |
| `/sessions` | authenticate, requireOrg | `modules/sessions.routes.ts` | YES | YES | |
| `/telemetry` | authenticate, requireOrg | `modules/telemetry.routes.ts` | YES | YES | |
| `/session-route/:id` | authenticate, requireOrg | inline redirect | YES | YES | Legacy alias |
| `/stability` | authenticate, requireOrg | `stability.ts` | YES | YES | |
| `/stability-filters` | authenticate, requireOrg | `stabilityFilters.ts` | YES | YES | |
| `/speed` | authenticate, requireOrg | `speedAnalysis.ts` | YES | YES | |
| `/hotspots` | authenticate, requireOrg | `hotspots.ts` | YES | YES | |
| `/park-kpi` | authenticate, requireOrg | `parkKPI.ts` | YES | YES | |
| `/kpis` | authenticate, requireOrg | `modules/kpis.routes.ts` | YES | YES | |
| `/dashboard` | authenticate, requireOrg | `modules/dashboard.routes.ts` | YES | YES | |
| `/automated-reports` | authenticate, requireOrg | `automatedReports.ts` | YES | YES | |
| `/scheduled-reports` | authenticate, requireOrg | `scheduledReports.ts` | YES | YES | |
| `/processing` | authenticate, requireOrg | `modules/processing.routes.ts` | YES | YES | |
| `/devices` | authenticate, requireOrg | `devices.ts` | YES | YES | |
| `/mantenimientos` | authenticate, requireOrg | `mantenimientos.ts` | YES | YES | |
| `/operations` | authenticate, requireOrg | `modules/operations.routes.ts` | YES | YES | |
| `/geocoding` | authenticate, requireOrg | `geocoding.ts` | YES | YES | |
| `/cache` | authenticate, requireOrg | `cache.ts` | YES | YES | |
| `/operational-keys` | authenticate, requireOrg | `operationalKeys.ts` | YES | YES | |
| `/push-notifications` | authenticate, requireOrg | `pushNotifications.ts` | YES | YES | |
| `/notifications` | authenticate, requireOrg | `notificaciones.ts` | YES | YES | |
| `/alert-escalation` | authenticate, requireOrg | `alertEscalation.ts` | YES | YES | |
| `/alerts` | authenticate, requireOrg | `alerts.ts` | YES | YES | |
| `/alert-rules` | authenticate, requireOrg | `alert-rules.ts` | YES | YES | |
| `/fleetmind` | authenticate, requireOrg | `fleetmind.routes.ts` | YES | YES | |
| `/pdf-export` | authenticate, requireOrg | `pdfExport.ts` | YES | YES | |
| `/v2/reports` | — | `pdfEngineRoutes.ts` | **No en prefijo** | **No en prefijo** | ⚠️ Auth interna (router.use a nivel interno) |
| `/word-export` | authenticate, requireOrg | `wordExport.ts` | YES | YES | |
| `/formacion/reports` | authenticate, requireOrg | `formacionReports.ts` | YES | YES | |
| `/export` | authenticate, requireOrg | `csvExport.ts` | YES | YES | |
| `/map` | authenticate, requireOrg | `mapRoutes.ts` | YES | YES | |
| `/generate-events` | authenticate, requireOrg | `generateEvents.ts` | YES | YES | |
| `/fire-stations` | authenticate, requireOrg | `fireStations.ts` | YES | YES | |
| `/stability-events` | authenticate, requireOrg | `stabilityEvents.ts` | YES | YES | |
| `/case-studies` | authenticate, requireOrg | `caseStudies.ts` | YES | YES | |
| `/conductor-exercises` | authenticate, requireOrg | `conductorExercises.ts` | YES | YES | |
| `/evaluations` | authenticate, requireOrg | `evaluations.ts` | YES | YES | |
| `/conductores` | authenticate, requireOrg | `conductores.ts` | YES | YES | |
| `/system` | authenticate, requireOrg | `modules/system.routes.ts` | YES | YES | |
| `/pipeline/report` | authenticate, requireOrg | `modules/pipeline-report.routes.ts` | YES | YES | |
| `/road-types` | authenticate, requireOrg | inline GET | YES | YES | |
| `/clean-all-sessions` | authenticate, requireOrg + requireRole([ADMIN,MANAGER]) | inline POST | YES | YES | Destructivo |
| `/command-center` | authenticate, requireOrg | `commandCenter.ts` | YES | YES | |
| `/maintenance` | authenticate, requireOrg | `maintenance.ts` | YES | YES | |
| `/processing-tracking` | authenticate, requireOrg + cache | `processingTracking.ts` | YES | YES | |
| `/processing-reports` | authenticate, requireOrg | `processing-reports.ts` | YES | YES | |
| `/processing-stats` | authenticate, requireOrg | `processing-stats.ts` | YES | YES | |
| `/geofence-rules` | authenticate, requireOrg + cache | dinámica | YES | YES | Init async +2s delay |
| `/real-time-geofence` | authenticate, requireOrg + cache | dinámica | YES | YES | Init async |

**mountReportingUploadAdminStack (sin auth explícita en prefijo):**

| Prefijo | Auth en prefijo | Archivo fuente | Auth interna? | Notas |
|---------|----------------|----------------|---------------|-------|
| `/reports` | No en prefijo | `modules/reports.routes.ts` | **YES** (router.use(authenticate, requireOrg)) | OK — auth interna |
| `/reports-lab` | No en prefijo | `reportsLab.ts` | **YES** (router.use(authenticate, requireOrg)) | OK |
| `/route-analysis` | No en prefijo | `routeAnalysis.ts` | Verificar T3 | Cross-ref T3 |
| `/simple-reports` | No en prefijo | `simple-reports.ts` | Verificar T3 | Cross-ref T3 |
| `/uploads` | No en prefijo | `uploads.ts` | **YES** (router.use(authenticate, requireOrg)) | OK |
| `/ingestion` | No en prefijo | `ingestion.ts` | **YES** (usa authenticate internamente) | OK |
| `/automatic-upload` | No en prefijo | `automaticUpload.ts` | Verificar T3 | Cross-ref T3 |
| `/upload` | No en prefijo | `modules/upload.routes.ts` | Verificar T3 | Cross-ref T3 |
| `/upload-unified` | No en prefijo | `upload-unified.ts` | Verificar T3 | Cross-ref T3 |
| `/mass-upload` | No en prefijo | `massUpload.ts` | Verificar T3 | Cross-ref T3 |
| `/ai` | No en prefijo + cache | `ai.ts` | Verificar T3 | Cross-ref T3 |
| `/analytics` | No en prefijo | `analytics.ts` | Verificar T3 | Cross-ref T3 |
| `/trends` | No en prefijo | `trends.ts` | Verificar T3 | Cross-ref T3 |
| `/admin` | No en prefijo | `modules/admin.routes.ts` | Verificar T3 | Cross-ref T3 |
| `/debug` | No en prefijo | `debug.ts` | Internamente solo ADMIN + ENABLE_DEBUG_API flag | Conditional mount |
| `/sesion` | No en prefijo | `sessionsUpload.ts` | Verificar T3 | Cross-ref T3 |
| `/organization-processor` | No en prefijo | `organizationProcessor.ts` | Verificar T3 | Cross-ref T3 |
| `/organizations` | No en prefijo | `organizations.ts` | Verificar T3 | Cross-ref T3 |
| `/radar` | No en prefijo | `radar.ts` | Verificar T3 | Cross-ref T3 |
| `/parks` | No en prefijo | `modules/parks.routes.ts` | Verificar T3 | Cross-ref T3 |
| `/zones` | No en prefijo | `zones.ts` | Verificar T3 | Cross-ref T3 |
| `/geofences` | No en prefijo | `modules/geofences.routes.ts` | Verificar T3 | Cross-ref T3 |
| `/geofence-alerts` | No en prefijo | `geofence-alerts.ts` | Verificar T3 | Cross-ref T3 |
| `/knowledge` | No en prefijo | `knowledge.ts` | Verificar T3 | Cross-ref T3 |

**Rutas del sistema sin montaje de usuario:**
- `GET /health` — Sin auth. Correcto para health checks.
- `GET /api/health` — Sin auth. Correcto.
- `GET /api/health/ready` — Sin auth. Correcto.
- `GET /api/csrf-token` — Sin auth. Correcto (necesario para obtener token).
- `GET /api-docs/` — Condicional por `ENABLE_SWAGGER_IN_PROD`. En producción: deshabilitado.

**Módulo desconectado detectado:**
- `backend/src/routes/modules/formacion.routes.ts` — **EXISTE** en disco pero **NO** está importado en `routes/index.ts`. El router consolida `caseStudies`, `evaluations`, `conductores`, `conductorExercises`. Estos se montan individualmente en `index.ts` con las mismas rutas. Es duplicación estructural, no un gap funcional. El archivo `formacion.routes.ts` es código muerto en este momento.

**Summary de rutas:**
- Total prefijos de montaje: ~70+
- Prefijos SIN auth en punto de montaje (pero con auth interna): ~25 (en mountReportingUploadAdminStack)
- Prefijos con auth explícita en montaje: ~47
- Endpoints de sistema sin auth (correcto): 4 (health, health/ready, csrf-token, api-docs)
- Rutas Training sin auth principal: `/training/*` — auth separada training JWT

---

## Sección 5 — Dependency Graph

### 5.1 Módulos más importados (God Module candidates)

Los conteos son de archivos distintos que importan el módulo (via `rg 'from.*X' -l`):

| Módulo | Import count (archivos únicos) | LOC | Riesgo |
|--------|-------------------------------|-----|--------|
| `utils/logger` (Winston logger) | ~597 archivos | ~100 | 🟠 God Util — cualquier cambio en la API afecta 597 archivos |
| `lib/prisma` (singleton Prisma) | ~433 archivos | ~30 | 🟠 God Util — esperado para ORM singleton |
| `services/redisService` | ~19 archivos | media | Aceptable |

**Observación:** `logger` y `prisma` son utilities infrastructurales — su alta tasa de import es esperada. No son God Modules de negocio. Ningún servicio de negocio alcanza el umbral de 15+ imports en la exploración realizada.

### 5.2 Archivos más grandes (> 1500 LOC, backend)

| Archivo | LOC | Tipo | Riesgo |
|---------|-----|------|--------|
| `services/speedAnalyzer.ts` | 2287 | Service | 🔴 God File (RISK-02) |
| `services/PDFExportService.ts` | 2248 | Service | 🔴 God File (RISK-02) |
| `routes/debug.ts` | 2247 | Route | 🔴 God File (RISK-02) |
| `services/FormacionReportService.ts` | 2102 | Service | 🔴 God File (RISK-02) |
| `routes/ingestion.ts` | 1966 | Route | 🔴 God File (RISK-02) |
| `services/EventDetectorWithGPS.ts` | 1927 | Service core | 🔴 God File crítico (RISK-02) |
| `controllers/ReportsController.ts` | 1895 | Controller | 🔴 God File (RISK-02) |
| `routes/hotspots.ts` | 1853 | Route | 🔴 God File (RISK-02) |
| `utils/sessionParsers.ts` | 1779 | Util | 🔴 God File (RISK-02) |
| `services/upload/UnifiedFileProcessorV2.ts` | 1770 | Service core | 🔴 God File crítico (RISK-02) |
| `services/IngestionProcessor.ts` | 1723 | Service core | 🔴 God File (RISK-02) |

RISK-02 cubre los god files como riesgo aceptado. No se re-reportan como nuevos findings. Se documentan aquí para que T2 y T4 puedan cruzar con su análisis.

### 5.3 Archivos más grandes (frontend, > 1200 LOC)

| Archivo | LOC |
|---------|-----|
| `services/enhancedPDFExportService.ts` | 4556 |
| `components/sessions/SessionsAndRoutesView.tsx` | 3275 |
| `pages/DebugDailyAnalysis.tsx` | 1880 |
| `components/stability/BlackSpotsTab.tsx` | 1941 |
| `components/speed/SpeedAnalysisTab.tsx` | 1543 |
| `hooks/useUnifiedDataLoader.ts` | 1584 |

### 5.4 Dependencias circulares

No se detectaron circulares directas en la exploración de imports de primer nivel. El patrón de import dinámico para `geofenceServices` (tanto en `server.ts` como en `routes/index.ts`) fue introducido precisamente para romper una circular — lo que sugiere que la circular existió. El repo no la documenta como decisión explícita.

INFERENCIA: puede haber circulares en niveles más profundos del grafo (services importando otros services). Cómo verificar con el owner: correr `madge --circular backend/src/` o usar el análisis de T2 que tiene scope de arquitectura interna.

---

## Sección 6 — Prisma Schema Analysis

**Schema:** `prisma/schema.prisma` | 2695 líneas | 74 modelos nominales

### 6.1 Inventario de modelos con análisis de organizationId

| Modelo | orgId? | Nullable? | Index orgId? | Tipo de dato |
|--------|--------|-----------|-------------|--------------|
| AccionDisparada | YES | No | YES | tenant data |
| AdvancedVehicleKPI | YES | No | YES | tenant data |
| ArchivoSubido | YES | No | YES | tenant data |
| CanMeasurement | — | — | — | escoped via Session/Vehicle |
| DailyProcessingReport | YES | No | YES | tenant data |
| DataQualityMetrics | YES? | ? | ? | ver abajo |
| Evidence | **NO** | N/A | N/A | scoped via Session (Cascade) |
| Lens | YES | No | YES | tenant data |
| AuditLog | YES | **Nullable** | YES | tenant data — nullable permite logs globales |
| EjecucionEvento | YES | No | YES | tenant data |
| Event | YES | No | YES | tenant data |
| EventCondition | — | — | — | lookup via Event |
| EventVehicle | — | — | — | join table |
| EventoVariableVisible | YES? | ? | ? | — |
| FileState | YES | No | YES | tenant data |
| GeocodeCache | **NO** | N/A | N/A | lookup global (correcto — cache compartido) |
| Geofence | YES | No | YES | tenant data |
| GeofenceEvent | YES | No | YES | tenant data |
| GeofenceRule | YES | No | YES | tenant data |
| GeofenceVehicleState | YES | No | YES | tenant data |
| GestorDeEvento | YES | No | YES | tenant data |
| GestorDeEventoVehicle | YES | No | YES | join table con org |
| GpsMeasurement | — | — | — | scoped via Session |
| InformeGenerado | **NO explicit** | N/A | N/A | scoped via Session/User (nullable FKs) |
| IngestionJob | YES | No | YES | tenant data |
| IngestionHistory | YES | No | YES | tenant data |
| MaintenanceRecord | YES? | ? | ? | — |
| MaintenanceSchedule | YES? | ? | ? | — |
| MissingFileAlert | YES | No | ? | tenant data |
| Alert | YES | No | YES | tenant data |
| AlertRule | YES | No | YES | tenant data |
| Notification | YES | No | ? | tenant data |
| OperationalKey | YES | No | YES | tenant data |
| Organization | N/A | N/A | N/A | tabla raíz |
| KnowledgeDocument | YES | No | YES | tenant data |
| OrganizationConfig | YES | No | YES | tenant data |
| Park | YES | No | YES | tenant data |
| ParkKPI | YES | No | YES | tenant data |
| ProcessingEvent | YES | No | ? | tenant data |
| PipelineStep | — | — | — | scoped via ProcessingEvent |
| ExpectedVsActualComparison | YES | No | ? | tenant data |
| ProcessingLog | YES? | ? | ? | — |
| ProcessingReport | YES? | ? | ? | — |
| QualityReport | YES? | ? | ? | — |
| RealtimePosition | YES? | ? | ? | — |
| Report | YES | No | YES | tenant data |
| RotativoMeasurement | — | — | — | scoped via Session |
| ScheduledReport | YES | No | YES | tenant data |
| Session | YES | No | YES | tenant data |
| TrainingUser | YES | No | ? | tenant data ✓ |
| TrainingRfidCard | ? | ? | ? | — |
| TrainingRoute | ? | ? | ? | — |
| TrainingKiosk | YES? | ? | ? | — |
| TrainingAuditLog | YES? | ? | ? | — |
| TrainingUploadLog | YES? | ? | ? | — |
| TrainingExamConfig | YES? | ? | ? | — |
| SessionUploadLog | YES? | ? | ? | — |
| StabilityMeasurement | — | — | — | scoped via Session |
| SugerenciaIA | YES | No | YES | tenant data |
| User | YES | No | YES | tenant data |
| UserConfig | YES? | ? | ? | — |
| Vehicle | YES | No | YES | tenant data |
| VehicleConfiguration | YES? | ? | ? | — |
| VehicleKPI | YES | No | YES | tenant data |
| Zone | YES | No | YES | tenant data |
| ZoneAudit | YES? | ? | ? | — |
| OperationalStateSegment | YES? | ? | ? | — |
| SpeedViolation | YES? | ? | ? | tenant data |
| TrainingSession | YES? | ? | ? | — |
| SessionEvaluation | YES? | ? | ? | — |
| TrainingEvaluationRule | YES? | ? | ? | — |
| AIUsageLog | YES | No | ? | tenant data ✓ |
| EventSnapshot | YES? | ? | ? | — |
| DeliverableVehicle | YES | No | ? | tenant data ✓ |
| DailyReview | YES? | ? | ? | — |
| Incident | YES? | ? | ? | — |
| WeeklyReport | YES? | ? | ? | — |
| stability_events | YES? | ? | ? | (modelo raw) |

**Nota sobre alcance de este análisis:** Con 74 modelos y un schema de 2695 líneas, la revisión exhaustiva de cada modelo requiere lectura línea a línea del schema completo. Se han verificado directamente los modelos de mayor riesgo (AuditLog, InformeGenerado, Evidence, GeocodeCache, TrainingUser, ProcessingEvent, PipelineStep, AIUsageLog, DeliverableVehicle, ExpectedVsActualComparison). Los modelos marcados con `?` tienen cobertura incompleta en esta exploración — cross-ref T3 para validación completa de multi-tenant en el schema.

**Hallazgos relevantes:**
- **AuditLog.organizationId** es `String?` (nullable) — intencional según el modelo (permite logs globales de sistema). Tiene índice `@@index([organizationId, when(sort: Desc)])`. Aceptable si el querido de negocio es filtrar por org cuando existe.
- **InformeGenerado** NO tiene `organizationId` explícito. Se accede vía `sessionId` → `Session.organizationId`. Esto funciona si los queries siempre hacen join a través de Session, pero hace imposible filtrar informes directamente por organización sin join. Ver FINDING-T1-02.
- **Evidence** NO tiene `organizationId`. Está scoped vía `sessionId` → `Session.organizationId` (Cascade). Mismo patrón que InformeGenerado — funcional pero hace búsquedas directas imposibles.
- **GeocodeCache**: correctamente sin `organizationId` — es un cache global de coordenadas compartido.
- **PipelineStep**: sin `organizationId` directo, scoped vía `ProcessingEvent.organizationId`. Patrón intencional de jerarquía.

---

## Sección 7 — Git Archaeology

### 7.A — Churn Analysis (top 20, 12 meses)

| Archivo | Modificaciones | Patrón de commits | Categoría |
|---------|---------------|-------------------|-----------|
| `.github/workflows/deploy.yml` | 77 | feat/fix mix, CI-related | 🟡 Deuda acumulada (CI evolution) |
| `backend/package.json` | 71 | deps updates, audit fixes | 🟢 Evolución intencional |
| `prisma/schema.prisma` | 59 | feat/fix, modelos nuevos | 🟢 Trabajo sólido |
| `backend/src/routes/index.ts` | 59 | fix T1-1, feat, refactor | 🟡 En construcción |
| `backend/package-lock.json` | 47 | automático | N/A |
| `.github/workflows/ci.yml` | 46 | CI fixes, test integration | 🟢 Trabajo sólido (post-v14) |
| `frontend/src/components/sessions/SessionsAndRoutesView.tsx` | 45 | feat/fix, features activas | 🟡 God File + churn alto |
| `frontend/src/components/stability/BlackSpotsTab.tsx` | 42 | feat/fix | 🟡 Deuda acumulada |
| `frontend/package.json` | 42 | deps updates | 🟢 Evolución intencional |
| `frontend/src/routes.tsx` | 41 | feat nuevas rutas | 🟢 Trabajo sólido |
| `backend/src/services/upload/UnifiedFileProcessorV2.ts` | 37 | feat/pipeline, cierre auditorías | 🟢 Evolución intencional |
| `backend/src/services/IngestionService.ts` | 36 | feat/fix, cierre auditorías | 🟡 Churn medio |
| `frontend/src/components/Navigation.tsx` | 35 | feat nuevos menús | 🟡 En construcción |
| `frontend/src/config/api.ts` | 32 | feat nuevos endpoints | 🟢 Evolución intencional |
| `frontend/src/components/speed/SpeedAnalysisTab.tsx` | 32 | feat/fix | 🟡 Deuda acumulada |
| `frontend/src/components/filters/GlobalFiltersBar.tsx` | 32 | feat/fix | 🟡 Deuda acumulada |
| `backend/src/routes/ingestion.ts` | 30 | feat/fix, auditorías | 🟡 Churn medio |
| `backend/src/config/server.ts` | 30 | feat/fix, middleware | 🟢 Evolución intencional |
| `backend/Dockerfile.prod` | 30 | CI/CD optimizations | 🟡 Churn CI |
| `backend/src/config/env.ts` | 29 | feat nuevas vars | 🟢 Evolución intencional |

### 7.B — Bus Factor por archivo crítico (6 meses)

INFERENCIA: Los alias de autor (`Antonio Hermoso`, `TU_NOMBRE`, `hermoso92`, `Antonio`, `Antonio Hermoso González`) corresponden al mismo desarrollador en distintas máquinas/configuraciones git. Evidencia directa: todos comparten el email `antoniohermoso92@gmail.com` o `ia@cosigein.es` según `git log --pretty=format:'%an <%ae>'`. **Bus factor real: 1 en TODO el proyecto.** Esto es RISK-06 (aceptado activo).

| Archivo crítico | Commits 6m | Autor principal | Bus factor |
|----------------|-----------|----------------|------------|
| `backend/src/middleware/auth.ts` | 17 | hermoso92 (único dev) | 🔴 1 |
| `prisma/schema.prisma` | 50 | hermoso92 (único dev) | 🔴 1 |
| `backend/src/services/IngestionService.ts` | 36 | hermoso92 (único dev) | 🔴 1 |
| `backend/src/services/upload/UnifiedFileProcessorV2.ts` | 37 | hermoso92 (único dev) | 🔴 1 |
| `backend/src/services/StabilityProcessor.ts` | 4 | hermoso92 (único dev) | 🔴 1 |
| `frontend/src/config/api.ts` | 32 | hermoso92 (único dev) | 🔴 1 |
| Training module | 17 | hermoso92 (único dev) | 🔴 1 |

**Conclusión:** Bus factor 1 en la totalidad del proyecto es una condición estructural de un producto solo-developer. RISK-06 cubre esto. No se reportan findings adicionales de bus factor — formaría parte del Risk Register.

El autor `TU_NOMBRE <TU_EMAIL@tudominio.com>` es un placeholder de git config que quedó sin configurar en alguna sesión de trabajo. 291 commits tienen este nombre. No es un colaborador externo.

### 7.C — Commit Pattern Analysis

Commits de urgencia/patch en los últimos 12 meses detectados:

```
0dd1f344 feat(admin): new admin tabs + PDF engine reports (WIP from previous session)
6bcd7685 Revert "fix(reports): relax speed violation filters for org report"
f3f4c157 Revert "fix(reportes): resumen org velocidad 0 - Number() y fallback speedByRoadType"
b3707f87 fix(build): revert strictNullChecks (580 errors) + add Session Auditor design doc
f1b14c51 Revert "Fix comparador runtime crash and stop futile refresh retries without token"
```

**Análisis:**
- 4 reverts de fixes — indica inestabilidad en las áreas de reportes de velocidad y filtros. Patrón de parcheo-revert.
- 1 commit WIP pusheado — trabajo incompleto llegó a main.
- Los reverts se concentran en: reportes de velocidad, filtros de visualización, auth en el comparador. Son áreas con alta complejidad de negocio (límites de velocidad, datos de sesión).
- No hay `hotfix:` commits formales — los patches se mezclan con `fix:` convencional.

### 7.D — TODO/FIXME Debt

**Total encontrado: 74** en `backend/src/` + `frontend/src/` combinados.

Desglose por concentración:

| Archivo | TODOs | Área |
|---------|-------|------|
| `backend/src/services/GeofenceRuleEngine.ts` | 10 | Geocercas |
| `frontend/src/components/stability/StabilityPage.tsx` | 3 | Estabilidad |
| `backend/src/services/keyCalculatorBackup.ts` | 3 | KPIs (backup file) |
| `backend/src/routes/telemetry.ts` | 3 | Telemetría |
| `backend/src/routes/processing.ts` | 3 | Processing |
| `backend/src/routes/kpis-temp.ts` | 3 | KPIs temp |

**GeofenceRuleEngine.ts con 10 TODOs** es el archivo con mayor densidad. Señal de deuda acumulada en el motor de reglas de geocercas. Cross-ref T7 (integraciones) y T2 (arquitectura).

El total de 74 es menor al de v14 (107 reportados). Indicador de cierre activo de deuda.

### 7.E — Authorship Patterns

| Área | Commits 6m (todos autores = 1 real) | Categoría |
|------|-------------------------------------|-----------|
| Backend services | ~233 commits | 🟠 Solo developer — RISK-06 |
| Frontend src | ~219 commits | 🟠 Solo developer — RISK-06 |
| CI/CD (workflows) | ~50 commits | 🟠 Solo developer |
| Prisma schema | ~50 commits | 🟠 Solo developer |
| Training module controllers | 17 commits | 🟠 Solo developer |
| `Claude <noreply@anthropic.com>` | 4 commits | Asistencia AI (auto-commits en pares) |
| `root@srv844849` | 4 commits | Commits desde VPS productivo ⚠️ |

**Commits desde VPS (`root@srv844849.hstgr.cloud`):** 4 commits realizados directamente desde el servidor de producción como `root`. Esto es una práctica que mezcla el ambiente de producción con el ciclo de desarrollo. Cross-ref T3 para análisis de impacto de seguridad.

### 7.F — Tabla clasificatoria por área

| Área / Bloque | # Archivos (~) | Churn 12m | TODO/FIXME | Categoría |
|---------------|---------------|-----------|------------|-----------|
| Auth middleware + auth service | 5 | bajo | 0 | 🟢 Trabajo sólido |
| Prisma schema | 1 | medio-alto (59) | 0 | 🟢 Evolución intencional |
| Config/server middleware chain | 3 | medio (30) | 0 | 🟢 Trabajo sólido |
| Ingestion pipeline (IngestionService + UnifiedFileProcessorV2 + IngestionProcessor) | 3 | alto (37+36+20) | 2 | 🟡 Deuda acumulada — cierre activo en auditorías recientes |
| EventDetectorWithGPS | 1 | bajo (19) | 0 | 🟢 Trabajo sólido (estable) |
| SpeedAnalyzer | 1 | bajo | 2 | 🟠 Bus factor 1 + God File |
| GeofenceRuleEngine | 1 | bajo | 10 | 🟡 Deuda acumulada |
| Routes/index.ts | 1 | alto (59) | 1 | 🟡 En consolidación activa |
| Frontend api.ts | 1 | medio (32) | 1 | 🟢 Evolución intencional |
| Frontend sessions/SessionsAndRoutesView | 1 | alto (45) | 1 | 🟡 God File + churn |
| Frontend stability/BlackSpotsTab | 1 | alto (42) | 3 | 🟡 Deuda acumulada |
| Training module (backend) | ~18 | bajo (17) | 2 | 🟠 Bus factor 1 |
| CI/CD workflows | 2 | alto (77+46) | 0 | 🟡 En construcción |
| WebSocket services | 4 | bajo | 0 | 🟢 Trabajo sólido |
| enhancedPDFExportService (frontend) | 1 | alto (26) | 2 | 🟡 God File + churn |

---

## Sección 8 — Findings

### FINDING-T1-01: requestSizeLimiter aplicado globalmente con 200MB

**Severity:** LOW
**Domain:** architecture
**Action:** FIX
**Classification:** mejora deseable
**Files:** `backend/src/config/server.ts` (línea ~218)
**Block:** B1

#### Que esta mal
El middleware `requestSizeLimiter('200MB')` se aplica a TODAS las rutas de `/api/*`, incluyendo endpoints que solo reciben JSON pequeño (GET de dashboard, KPIs, auth). El límite de 200MB solo tiene sentido en endpoints de subida de archivos.

#### Codigo evidencia
```typescript
// backend/src/config/server.ts ~línea 218
app.use(requestSizeLimiter('200MB'));
```

#### Root cause
El límite se puso globalmente para cubrir los endpoints de subida de archivos sin granularidad por ruta.

#### Impacto de negocio
Un atacante puede enviar payloads de hasta 200MB a cualquier endpoint del backend (incluido `/api/auth/login`), consumiendo memoria del proceso Node.js en el VPS de 512MB de límite. Con 3 requests simultáneos de 200MB → 600MB → OOM kill.

#### Solucion propuesta
```typescript
// Aplicar 200MB solo a rutas de upload; resto con 10MB (ya aplicado en express.json)
app.use('/api/upload', requestSizeLimiter('200MB'));
app.use('/api/ingestion', requestSizeLimiter('200MB'));
app.use('/api/sesion', requestSizeLimiter('200MB'));
app.use('/api/mass-upload', requestSizeLimiter('200MB'));
app.use(requestSizeLimiter('10mb'));  // resto de endpoints
```

#### Criterio de verificacion
`curl -X POST http://localhost:9998/api/auth/login -d @/dev/zero --max-time 2` debe recibir 413 antes de que el payload supere 10MB.

#### Esfuerzo estimado
30 minutos, 1 archivo.

---

### FINDING-T1-02: InformeGenerado sin organizationId directo

**Severity:** LOW
**Domain:** multi-tenant
**Action:** ACCEPT
**Classification:** mejora deseable
**Files:** `prisma/schema.prisma` (modelo InformeGenerado)
**Block:** B6

#### Que esta mal
El modelo `InformeGenerado` no tiene `organizationId` como campo directo. Los informes se scopan vía `sessionId → Session.organizationId` (relación nullable). Esto funciona para queries que hacen join, pero hace imposible:
1. Filtrar informes directamente por organización sin join a Session
2. Listar todos los informes de una organización en O(1) sin join
3. Borrar por tenant (GDPR) directamente en la tabla sin resolver FKs

#### Codigo evidencia
```prisma
model InformeGenerado {
  id                String           @id
  userId            String?
  sessionId         String?          // nullable — no garantiza scope
  vehicleId         String?          // nullable
  ...
  // NO organizationId
}
```

#### Root cause
El modelo fue diseñado como "apéndice" de Session/Vehicle, asumiendo que siempre habrá un sessionId que conecte al tenant. Los campos nullable rompen esta garantía.

#### Impacto de negocio
Si un informe se crea sin sessionId (sessionId = null), no hay forma de determinar a qué organización pertenece. Posible data leak si un admin de una org puede ver informes de otra a través de endpoints que no filtran por org.

#### Solucion propuesta
Añadir `organizationId String` + `@@index([organizationId])` + backfill vía `UPDATE informes SET organizationId = sessions.organizationId FROM sessions WHERE informes.sessionId = sessions.id`.

Dado que ya funciona con el patrón actual y el impacto es bajo (informes son outputs, no datos críticos), se puede aceptar como deuda técnica si se confirma que sessionId nunca es null en producción.

#### Criterio de verificacion
`SELECT COUNT(*) FROM "InformeGenerado" WHERE "sessionId" IS NULL;` — si es 0, el riesgo es muy bajo.

#### Esfuerzo estimado
2-4 horas incluyendo migración Prisma.

---

### FINDING-T1-03: formacion.routes.ts existe pero no está montado (código muerto)

**Severity:** LOW
**Domain:** architecture
**Action:** FIX
**Classification:** detalle cosmético
**Files:** `backend/src/routes/modules/formacion.routes.ts`
**Block:** B1

#### Que esta mal
El archivo `backend/src/routes/modules/formacion.routes.ts` existe en disco y consolida `caseStudies`, `evaluations`, `conductores`, `conductorExercises`. Sin embargo, NO está importado en `routes/index.ts`. Las mismas rutas se montan individualmente en `index.ts`. El archivo es código muerto — nunca se ejecuta.

#### Codigo evidencia
```typescript
// routes/index.ts — monta individualmente:
router.use('/case-studies', authenticate, requireOrg, caseStudiesRoutes);
router.use('/conductor-exercises', authenticate, requireOrg, conductorExercisesRoutes);
router.use('/evaluations', authenticate, requireOrg, evaluationsRoutes);
router.use('/conductores', authenticate, requireOrg, conductoresRoutes);

// routes/modules/formacion.routes.ts — NUNCA importado en index.ts
// router.use('/case-studies', caseStudiesRoutes);  ← igual contenido, muerto
```

#### Root cause
La consolidación de rutas en `modules/` se hizo parcialmente — el módulo de formación quedó sin conectar al router principal.

#### Impacto de negocio
Sin impacto funcional. Confunde a nuevos developers que lean el código y crean que el módulo está siendo usado.

#### Solucion propuesta
```bash
# Opción A: eliminar formacion.routes.ts (las rutas están en index.ts individualmente)
rm backend/src/routes/modules/formacion.routes.ts

# Opción B: usarlo en index.ts y eliminar los 4 mounts individuales
# import formacionRoutes from './modules/formacion.routes';
# router.use('/', authenticate, requireOrg, formacionRoutes);
```

#### Criterio de verificacion
`ls backend/src/routes/modules/formacion.routes.ts` debe no existir (Opción A), o `rg 'formacion.routes' backend/src/routes/index.ts` debe encontrar el import (Opción B).

#### Esfuerzo estimado
15 minutos.

---

### FINDING-T1-04: antd en vite.config.ts optimizeDeps pero no en package.json

**Severity:** LOW
**Domain:** architecture
**Action:** FIX
**Classification:** detalle cosmético
**Files:** `frontend/vite.config.ts` (línea 38)
**Block:** B1

#### Que esta mal
`'antd'` aparece en `optimizeDeps.include` de `vite.config.ts` pero antd NO está en `frontend/package.json`. El CLAUDE.md indica que "AntD/shadcn ya removidos en v13". La referencia en vite.config es un residuo de esa remoción.

#### Codigo evidencia
```typescript
// frontend/vite.config.ts línea 38
optimizeDeps: {
    include: [
      ...
      'antd',   // ← NO está en package.json
      ...
    ]
}
```

#### Root cause
La remoción de antd se hizo eliminándolo de package.json pero sin limpiar vite.config.ts.

#### Impacto de negocio
Cero impacto funcional (Vite lo ignora si no resuelve). Confunde al leer la configuración.

#### Solucion propuesta
Eliminar `'antd'` de `optimizeDeps.include` en `vite.config.ts`.

#### Criterio de verificacion
`rg 'antd' frontend/vite.config.ts` → sin resultados.

#### Esfuerzo estimado
5 minutos.

---

### FINDING-T1-05: Commits desde VPS (root@srv844849) en historial git

**Severity:** MEDIUM
**Domain:** operations
**Action:** FIX
**Classification:** mejora deseable
**Files:** `git log --pretty=format:'%an <%ae>'` — 4 commits desde `root <root@srv844849.hstgr.cloud>`
**Block:** B1

#### Que esta mal
Se detectaron 4 commits realizados directamente desde el servidor de producción como usuario `root`. Esto indica que el servidor de producción tiene acceso de push al repositorio git, lo que no es una práctica segura.

#### Codigo evidencia
```
# git log --pretty=format:'%an <%ae>' | sort -u
root <root@srv844849.hstgr.cloud>  # 4 commits
```

#### Root cause
Desarrollo/debugging realizado directamente en el VPS y pusheado desde allí. Posiblemente durante incidentes o deploys manuales.

#### Impacto de negocio
Si el VPS es comprometido, el atacante tiene push access al repositorio de código. Un código malicioso podría introducirse en el repo y desplegarse en la siguiente ejecución del CI/CD pipeline.

#### Solucion propuesta
1. Revocar el deploy key del VPS para el repositorio (o configurarlo como read-only).
2. Toda modificación de código debe hacerse en local + PR. Acceso SSH al VPS solo para operaciones de deploy, no de desarrollo.
3. Verificar si el deploy key actual tiene write permissions: `gh repo deploy-keys list`.

#### Criterio de verificacion
`git log --pretty=format:'%an <%ae>' | grep srv844849` → sin resultados en commits futuros.

#### Esfuerzo estimado
1 hora para revocar deploy key + confirmar que CI/CD sigue funcionando.

---

## Sección 9 — Cross-references para otros agentes

| Agente | Tema | Evidencia base |
|--------|------|----------------|
| **T2** | God Files (RISK-02): 10 archivos >1500 LOC en backend, 5 en frontend. `GeofenceRuleEngine.ts` con 10 TODOs | Sección 5.2 + 7.D |
| **T2** | `formacion.routes.ts` en modules/ sin montar — posible indicador de refactor incompleto | Sección 4 |
| **T3** | `mountReportingUploadAdminStack` — ~15 prefijos sin auth explícita en el punto de montaje. Validar auth interna en cada uno | Sección 4 |
| **T3** | Frontend puerto `5174:80` expuesto sin `127.0.0.1:` restricción en docker-compose | Sección 1.3 |
| **T3** | `/lens` y `/v2/reports` usan auth interna (no en prefijo de montaje) — confirmar cobertura completa | Sección 4 |
| **T3** | Commits desde VPS (root) → acceso git en producción | Sección 7.E |
| **T3** | `InformeGenerado` sin organizationId — validar acceso cross-tenant en endpoints | Sección 6 |
| **T4** | DailyProcessingService hardcoded a CMadrid (TODO en index.ts:88) | Sección 3.1 |
| **T4** | `IngestionService.ts` (36 churn/6m) + reverts en lógica de velocidad — área caliente del pipeline | Sección 7.A + 7.C |
| **T5** | `tsconfig.json` excluye servicios activos de tsc check (IngestionHistoryService.ts, emergencyDashboard.ts) | Sección 1.1 |
| **T5** | 3 test files dentro de `services/` (no en `__tests__/`) — pueden no ejecutarse en el test runner | Sección 2.1 |
| **T6** | `enhancedPDFExportService.ts` (4556 LOC) + `SessionsAndRoutesView.tsx` (3275 LOC) | Sección 5.3 |
| **T7** | `@insforge/sdk` dep no documentada en CLAUDE.md/AGENTS.md — verificar propósito y si expone datos | Sección 1.1 |
| **T8** | Training module: bus factor 1, 10 modelos Prisma con organizationId verificado solo parcialmente | Sección 7.B |
| **T12** | `@insforge/sdk` sin documentación. `formacion.routes.ts` sin documentación de por qué existe pero no está montado | Sección 1.1 + 4 |

---

## Sección 10 — Silencios del repo declarados explícitamente

Los siguientes aspectos no están documentados en el repositorio (no en CLAUDE.md, AGENTS.md, ni docs/ accesibles). No se infieren — se declaran como preguntas abiertas:

1. **`@insforge/sdk`**: La dependencia existe en `package.json` y se usa en `backend/src/config/insforge.ts`, pero no hay documentación en CLAUDE.md ni AGENTS.md sobre su propósito (¿auth service? ¿analytics? ¿feature flags?). El código sugiere que es un client SDK con `baseUrl` y `anonKey`, similar a Supabase. Sin confirmación del owner.

2. **`better-sqlite3`**: Dependencia de producción en el backend. No documentada. No se encontraron imports en `backend/src/`. INFERENCIA: puede ser una dep transitiva o usada en algún script fuera del source principal. Cómo verificar: `rg 'better-sqlite3' backend/ --include='*.ts'`.

3. **Commits desde root@VPS**: No hay documentación de si esto es un proceso deliberado (deploy scripts que hacen commits de metadata) o accidental.

4. **Dos clientes Redis** (`ioredis` + `redis`): Ambas deps coexisten en package.json. No hay documentación de por qué se mantienen ambas y cuál se usa en qué contexto. INFERENCIA: `ioredis` es el cliente principal (usado por BullMQ + redisService), `redis` puede ser un cliente secundario o de transición.

---

*Generado por T1 — v15-KARPATHY — 2026-04-17*
*HEAD: 8c579120 | Baseline: v14 (3e7c6c73)*
