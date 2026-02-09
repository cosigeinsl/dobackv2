# Análisis de la base de la aplicación — DobackSoft (StabilSafe V3)

**Fecha:** 2026-02-08  
**Objetivo:** Documentar la base de la aplicación (estructura, config, auth, rutas, menú, gaps) para referencia y futuros cambios.

**Revisión 100%:** Ver documento maestro [PROYECTO-REVISION-100.md](../00-GENERAL/PROYECTO-REVISION-100.md) — en el repo: `docs/00-GENERAL/PROYECTO-REVISION-100.md` (mapa completo de rutas backend/frontend, flujos, Manager vs Admin, gaps P0/P1/P2).

---

## 1. Estructura del proyecto

| Ámbito      | Ubicación        | Notas |
|------------|------------------|--------|
| Raíz       | `DobackSoft/`    | `iniciar.ps1`, AGENTS.md, prisma, docs |
| Backend    | `backend/`       | Express, TypeScript, Prisma client en `backend/node_modules/.prisma/client` |
| Frontend   | `frontend/`      | React 18, Vite, MUI, Tailwind |
| Schema BD | `prisma/schema.prisma` | PostgreSQL; generación desde raíz: `npx prisma generate --schema=prisma/schema.prisma` |
| Migraciones| `database/migrations/` (y Prisma) | Ver AGENTS.md para comandos |

**Inicio único:** `.\iniciar.ps1` (libera 9998/5174, limpia cachés, regenera Prisma, inicia backend + frontend, abre navegador). No arrancar backend/frontend a mano.

---

## 2. Configuración y puertos

| Elemento        | Valor |
|-----------------|--------|
| Backend         | Puerto **9998** |
| Frontend        | Puerto **5174** (Vite) |
| Health backend  | `GET /health` y `GET /api/health` |
| Swagger         | `http://localhost:9998/api-docs/` |
| API base URL    | Dev: `http://localhost:9998`; PROD: `''` (rutas relativas, proxy Apache2) |

**Frontend env:** `VITE_API_URL`, `VITE_API_TIMEOUT`; API lee desde `frontend/src/config/api.ts` (`getApiBaseUrl()`).

---

## 3. API y `config/api.ts`

- **Base:** `API_BASE_URL`, `API_TIMEOUT`, `API_CONFIG` (BASE_URL, TIMEOUTS, RETRY, HEADERS).
- **Bloques de endpoints** (todos con `${API_BASE_URL}/api/...`):
  - `DASHBOARD_ENDPOINTS` (metrics, vehicles, alarms, stats)
  - `STABILITY_ENDPOINTS`
  - `REPORTS_ENDPOINTS`
  - `DEVICE_ENDPOINTS`, `SPEED_ENDPOINTS`, `HOTSPOT_ENDPOINTS`, `SESSION_ENDPOINTS`
  - `AI_ENDPOINTS`, `GEOCODING_ENDPOINTS`, `FORMATION_REPORT_ENDPOINTS`
  - **`INGESTION_ENDPOINTS`** (summary, jobs, daily-summary(date), filewatcher, delete-vehicle-all-data, scan, process, force-rescan, fix-pending)
  - `MAINTENANCE_MODE_ENDPOINTS`
- **Helpers:** `createAuthHeaders(token)`, `createOrgHeaders(token, organizationId)`.
- **Cliente:** `frontend/src/services/api.ts` usa `API_CONFIG.BASE_URL`, envía token y `X-Organization-ID` (desde tokenStore), withCredentials, interceptores para refresh y 401.

**Regla:** No hardcodear URLs; usar siempre `config/api.ts`.

---

## 4. Auth y multi-tenant

### 4.1 Backend

- **Middleware:** `authenticate` (JWT/cookie) y **`requireOrg`** (asigna `req.orgId`). Orden: `router.use(authenticate); router.use(requireOrg);`.
- **`requireOrg`** (`backend/src/middleware/requireOrg.ts`):
  - Requiere usuario autenticado.
  - ADMIN: puede usar `req.query.organizationId` o `req.body.organizationId` para elegir org; si no se especifica, queda sin org (lista vacía, etc.).
  - MANAGER/USER: solo su `user.organizationId`; si piden otra org → 403.
  - Siempre asigna `req.orgId` (y `req.org`, `req.user.organizationId`) para uso en handlers.
- **Handlers:** deben usar **solo `req.orgId`**; no leer `organizationId` de query/body en lógica de negocio (salvo el override documentado en requireOrg).

### 4.2 Frontend

- **AuthContext:** estado de usuario, token, organización; inicialización desde localStorage + refresh-profile; login/logout vía authService y apiService.
- **tokenStore:** token y usuario (incl. `organizationId`); apiService inyecta `Authorization` y `X-Organization-ID` en requests.

### 4.3 Rutas que aún usan `requireAuth` o sin requireOrg (legacy)

- **Migradas a authenticate + requireOrg:** knowledge, settings, routeAnalysis, analytics, geofences.
- **Pendientes:** `zones.ts` (requireAuth + extractOrganizationId); rutas solo authenticate (telemetry, mapRoutes, sessionsUpload, automaticUpload, alertEscalation, pdfExport, wordExport, organizations, radar, etc.). Ver mapa completo en docs/00-GENERAL/PROYECTO-REVISION-100.md.

---

## 5. Rutas backend (resumen)

- **Públicas (sin auth):** `POST /api/auth/login`, register, refresh-token; `GET /health`, `GET /api/health`.
- **Montaje:** En `backend/src/config/server.ts` se importa `routes` desde `../routes` y se monta en la app. En `backend/src/routes/index.ts` se montan todos los sub-routers bajo `/api` (auth, users, dashboard, vehicles, telemetry-v2, sessions, ingestion, etc.).
- **Ingesta:** Ruta explícita en `app.ts`: `POST /api/ingestion/delete-vehicle-all-data` (authenticate, requireOrg). Resto en `ingestion.ts` con authenticate + requireOrg.
- **Duplicado:** En `index.ts` existe también `router.post('/ingestion/delete-vehicle-all-data', ...)`. La ruta en `app.ts` se registra antes que el router de index; conviene tener una sola fuente (p. ej. solo en ingestion routes).
- **Rutas con `authenticate` + `requireOrg`:** dashboard, ingestion, telemetry-v2, upload-unified, processing, operations, alert-rules, kpis, reports, devices, parks, vehicles, hotspots, stabilityFilters, stabilityEvents, observability, maintenance, users, caseStudies, etc.
- **Rutas solo `authenticate`:** mapRoutes, telemetry, events, radar, processing-stats, upload (upload usa validateOrganization), sessionsUpload, responseTime, wordExport, userProfile, pdfExport; geofenceRules solo authenticate.

---

## 6. Gaps en backend (organizationId / requireAuth)

| Archivo / Ubicación | Problema |
|---------------------|----------|
| `routes/index.ts` ~líneas 2918–2939 | Endpoint mock deprecado que usa `req.query.organizationId` sin validación (documentado como DEPRECATED). |
| `EventoController.ts` | `organizationId = req.orgId \|\| req.body.organizationId` — preferible usar solo `req.orgId` y, si hace falta override ADMIN, que sea en middleware. |
| `event.routes.ts` | Asigna `req.query.organizationId = req.params.organizationId` — parámetro en path; validar que sea coherente con requireOrg si se usa. |
| `knowledge.ts`, `settings.ts`, `routeAnalysis.ts`, `analytics.ts`, `geofences.ts` | Uso de `requireAuth` en lugar de `authenticate` + `requireOrg`. |

---

## 7. Frontend: rutas y menú

- **Router:** `frontend/src/routes.tsx` (AppRoutes). Rutas públicas: login, register, login-visor, etc. Rutas protegidas bajo MainLayout con `ProtectedRoute`.
- **Menú principal:** Definido en `frontend/src/components/Navigation.tsx` (categorías y `adminMenuMvpCategories`). Rutas ocultas: `HIDE_MENU_PATHS = ['/admin', '/ai', '/alerts', '/maintenance', '/reports']`.
- **Rutas clave:** `/dashboard`, `/dashboard/puntos-negros`, `/dashboard/velocidad`, `/dashboard/sesiones`, `/dashboard/estados-tiempos`, `/stability`, `/telemetry`, `/ai`, `/geofences`, `/upload`, `/ingestion`, `/operations`, `/reports`, `/observability`, `/administration`, `/admin`, `/knowledge-base`, `/profile`, `/formacion/*`.
- **Ingesta:** `/ingestion` → `IngestionDashboard` (usa `INGESTION_ENDPOINTS` desde config/api.ts). `DailyIngestionSummary` no está montada; componente deprecado (resumen diario en IngestionDashboard).

---

## 8. Base de datos (Prisma)

- **Schema:** `prisma/schema.prisma` (PostgreSQL). Modelos principales: Organization, User, Vehicle, Session, eventos de estabilidad, CAN, geocercas, etc.
- **Cliente:** Generado en `backend/node_modules/.prisma/client`. Comandos desde raíz: `npx prisma generate --schema=prisma/schema.prisma`; migraciones: `npx prisma migrate status`, aplicar con `backend` script según AGENTS.md.
- **Multi-tenant:** Tablas con `organizationId`; filtrado en queries por `req.orgId`.

---

## 9. Flujo core (AGENTS.md)

Subida → Procesamiento → Visualización → Comparación → Exportación PDF.  
Módulos fijos: Panel, Estabilidad, Telemetría, IA, Geofences, Operaciones, Reportes, Admin, Base Conocimiento, Mi Cuenta.

---

## 10. Checklist de verificación (cambio/PR)

- [ ] ¿Usa `config/api.ts` (no URLs hardcodeadas)?
- [ ] ¿Usa `logger` (no `console.log`)?
- [ ] ¿Incluye filtro por organización (`req.orgId` / organizationId en requests)?
- [ ] ¿Rutas protegidas con `authenticate` + `requireOrg`?
- [ ] ¿Handlers usan solo `req.orgId`?
- [ ] ¿Módulo en menú oficial V3?
- [ ] ¿Compatible con `iniciar.ps1` (puertos 9998/5174)?
- [ ] `tsc` sin errores; sin secretos en repo; health 200; migraciones ok.

---

## 11. Resumen ejecutivo

| Área           | Estado   | Acción recomendada |
|----------------|----------|---------------------|
| Inicio        | OK       | Mantener `iniciar.ps1` como único método. |
| Config API    | OK       | INGESTION_ENDPOINTS y resto centralizados; seguir añadiendo aquí nuevos endpoints. |
| Auth backend   | Parcial  | Migrar knowledge, settings, routeAnalysis, analytics, geofences a `authenticate` + `requireOrg`. |
| Handlers org  | Parcial  | Eliminar o acotar uso de `req.query.organizationId` / `req.body.organizationId` (salvo requireOrg); EventoController usar solo `req.orgId` si es posible. |
| Ruta ingesta  | Duplicada| Unificar `POST /api/ingestion/delete-vehicle-all-data` en un solo sitio (p. ej. solo en ingestion routes). |
| Frontend menú | OK       | Navigation.tsx + HIDE_MENU_PATHS; DailyIngestionSummary deprecado y sin ruta. |

Este documento sirve como base de la aplicación para revisar consistencia y priorizar tareas de alineación con AGENTS.md y reglas del proyecto.
