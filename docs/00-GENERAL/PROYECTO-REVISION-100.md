# Revisión 100% del proyecto DobackSoft (StabilSafe V3)

**Ubicación en el repo:** `docs/00-GENERAL/PROYECTO-REVISION-100.md` (desde la raíz del proyecto DobackSoft).

**Fecha:** 2026-02-08  
**Objetivo:** Documento maestro de entendimiento del proyecto tras auditoría sistemática (backend, frontend, BBDD, flujos, roles, gaps).

---

## 1. Resumen ejecutivo

| Elemento | Descripción |
|----------|-------------|
| **Qué es** | Plataforma multi-tenant de análisis de estabilidad y telemetría vehicular (CAN/GPS): flota por organización, ingesta y procesamiento de archivos, KPIs operativos, geofences, reportes y exportación PDF. |
| **Stack** | Backend: Node.js, Express, TypeScript, Prisma, PostgreSQL. Frontend: React 18, Vite, MUI, Tailwind. |
| **Puertos** | Backend 9998, Frontend 5174 (fijos). |
| **Inicio** | Único método: `.\iniciar.ps1` (libera puertos, limpia cachés, regenera Prisma, inicia backend + frontend, abre navegador). |
| **Auth** | JWT (cookie httpOnly + Bearer), Passport (Google OAuth opcional). Roles: ADMIN, MANAGER, OPERATOR, VIEWER. |
| **Multi-tenant** | `requireOrg` asigna `req.orgId`; handlers usan solo `req.orgId`. ADMIN puede override por query/body en middleware. |

---

## 2. Mapa de rutas backend

Prefijo bajo `/api`. Todas las rutas están montadas en `backend/src/routes/index.ts`. **auth** es público (login, register, refresh); el resto requiere autenticación salvo indicación.

| Prefijo | Archivo rutas | Middlewares | Usa req.orgId |
|---------|----------------|-------------|----------------|
| /auth | auth.ts | (público: login, register, refresh); authenticate en verify, profile, logout, etc. | No (no requireOrg) |
| /users | users.ts | authenticate, requireOrg | Sí |
| /settings | settings.ts | authenticate, requireOrg | Sí |
| /events | events.ts | authenticate | Sí (req.orgId en handler) |
| /eventos | gestorDeEventos.ts | authenticate | Ver archivo |
| /mantenimientos | mantenimientos.ts | authenticate | Ver archivo |
| /stability | stability.ts | authenticate, requireOrg | Sí |
| /stability-filters | stabilityFilters.ts | authenticate, requireOrg | Sí |
| /speed | speedAnalysis.ts | authenticate, requireOrg (por ruta) | Sí |
| /hotspots | hotspots.ts | authenticate, requireOrg (por ruta) | Sí |
| /diagnostics | diagnostics.ts | (sin middleware global en archivo) | Ver archivo |
| /devices | devices.ts | authenticate, requireOrg | Sí |
| /dashboard | dashboard.ts | authenticate, requireOrg | Sí |
| /executive-dashboard | executiveDashboard.ts | Ver archivo | Ver archivo |
| /automated-reports | automatedReports.ts | Ver archivo | Ver archivo |
| /vehicles | vehicles.ts | authenticate, requireOrg | Sí |
| /telemetry | telemetry.ts | authenticate | Sí (req.orgId en handler; sin requireOrg) |
| /telemetry-v2 | telemetry-v2.ts | authenticate, requireOrg | Sí |
| /sessions, /sessions/* | index.ts (inline) | authenticate, requireOrg | Sí |
| /panel | panel.ts | Ver archivo | Ver archivo |
| /reports | reports.ts | authenticate, requireOrg | Sí |
| /route-analysis | routeAnalysis.ts | authenticate, requireOrg | Sí |
| /simple-reports | simpleReports.ts | Ver archivo | Ver archivo |
| /uploads | uploads.ts | Ver archivo | Ver archivo |
| /ingestion | ingestion.ts | authenticate, requireOrg | Sí |
| /automatic-upload | automaticUpload.ts | authenticate | Ver archivo (org) |
| /upload | upload.ts | authenticate, validateOrganization | Sí (validateOrganization = requireOrg) |
| /upload-unified | upload-unified.ts | authenticate, requireOrg | Sí |
| /ai | ai.ts | unifiedCacheMiddleware, (auth en archivo) | Ver archivo |
| /analytics | analytics.ts | authenticate, requireOrg | Sí |
| /trends | trends.ts | authenticate, requireOrg | Sí |
| /admin | admin.ts | authenticate; requireRole(ADMIN) o adminOrManager (requireOrg+role) | Sí |
| /debug | debug.ts | authenticate, requireOrg | Sí |
| /observability | observability.ts | authenticate, requireOrg | Sí |
| /sesion | sessionsUpload.ts | authenticate | Ver archivo |
| /organization-processor | organizationProcessor.ts | Ver archivo | Ver archivo |
| /organizations | organizations.ts | authenticate | No requireOrg (ADMIN lista orgs) |
| /radar | radar.ts | authenticate | Ver archivo |
| /parks | parks.ts | authenticate, requireOrg | Sí |
| /zones | zones.ts | requireAuth, extractOrganizationId | Legacy requireAuth |
| /reprocess | reprocess.ts | Ver archivo | Ver archivo |
| /geofences | geofences.ts | authenticate, requireOrg | Sí |
| /geofence-alerts | geofence-alerts.ts | Ver archivo | Ver archivo |
| /knowledge | knowledge.ts | authenticate, requireOrg | Sí |
| /geocoding | geocoding.ts | Ver archivo | Ver archivo |
| /park-kpi | parkKPI.ts | Ver archivo | Ver archivo |
| /kpis | kpiRoutes.ts + kpisOperationalRoutes | authenticate, requireOrg | Sí |
| /kpis-calculation | kpiCalculation.ts | unifiedCacheMiddleware, (auth en archivo) | Ver archivo |
| /kpis-temp | kpisTemp.ts | Ver archivo | Ver archivo |
| /cache | cache.ts | Ver archivo | Ver archivo |
| /operational-keys | operationalKeys.ts | authenticate, requireOrg (por ruta) | Sí |
| /maintenance | maintenance.ts | authenticate, requireOrg | Sí |
| /operations | operations.ts | authenticate, requireOrg | Sí |
| /push-notifications | pushNotifications.ts | Ver archivo | Ver archivo |
| /notifications | notificaciones.ts | authenticate, requireOrg (en index) | Sí |
| /alert-escalation | alertEscalation.ts | authenticate | Ver archivo |
| /pdf-export | pdfExport.ts | authenticate, organizationMiddleware | Ver archivo |
| /word-export | wordExport.ts | authenticate | Ver archivo |
| /formacion/reports | formacionReports.ts | authenticate, requireOrg | Sí |
| /export | csvExport.ts | Ver archivo | Ver archivo |
| /map | mapRoutes.ts | authenticate (por ruta) | Ver archivo |
| /generate-events | generateEvents.ts | Ver archivo | Ver archivo |
| /fire-stations | fireStations.ts | authenticate, requireOrg | Sí |
| /stability-events | stabilityEvents.ts | authenticate, requireOrg | Sí |
| /alerts | alerts.ts | Ver archivo | Ver archivo |
| /alert-rules | alertRules.ts | authenticate, requireOrg | Sí |
| /scheduled-reports | scheduledReports.ts | Ver archivo | Ver archivo |
| /processing | processingTracking.ts | unifiedCacheMiddleware, (auth en archivo) | Ver archivo |
| /processing-reports | processingReports.ts | Ver archivo | Ver archivo |
| /processing-stats | processing-stats.ts | authenticate (por ruta) | Ver archivo |
| /geofence-rules, /real-time-geofence | (geofenceServices) | authenticate, requireOrg (en index) | Sí |
| /system/maintenance-mode | maintenanceMode.ts | GET público; PUT admin | Ver archivo |
| /system | systemStatus.ts | Ver archivo | Ver archivo |
| /case-studies | caseStudies.ts | authenticate, requireOrg | Sí |
| /student-exercises | studentExercises.ts | authenticate | Ver archivo |
| /evaluations | evaluations.ts | authenticate | Ver archivo |
| /students | students.ts | Ver archivo | Ver archivo |

**Rutas sin requireOrg (candidatas a revisión):** auth (intencional), telemetry (usa req.orgId pero no requireOrg), mapRoutes (solo authenticate), organizations (ADMIN lista orgs), radar, automaticUpload, sessionsUpload, alertEscalation, pdfExport (tiene organizationMiddleware), wordExport, zones (requireAuth + extractOrganizationId legacy), y otros marcados "Ver archivo".

---

## 3. Mapa de rutas frontend

Rutas definidas en `frontend/src/routes.tsx`. Todas las rutas bajo `MainLayout` que llevan `ProtectedRoute` requieren usuario autenticado. **ProtectedRoute** no declara `allowedRoles` en su interfaz; las rutas que pasan `allowedRoles={['ADMIN']}` no aplican ese filtro en el componente (el control de rol es solo vía menú en `Navigation.tsx`).

| Path | Componente | allowedRoles en ruta | En menú (Navigation) |
|------|------------|----------------------|----------------------|
| /login, /login-simple, /login-visor, /register | Login, Register | — | No (público) |
| /visor | VisorPage | — | No |
| / | Redirect dashboard o login | — | No |
| /inicio | DirectoryPage | — | Sí (ADMIN) |
| /dashboard, /dashboard/panel, /dashboard/estados-tiempos, /dashboard/puntos-negros, /dashboard/velocidad, /dashboard/sesiones, /dashboard/visor-operativo, /dashboard/tendencias | UnifiedDashboard | — | Sí (por rol según tab) |
| /vehicles | UnifiedVehicles | — | Sí (ADMIN) |
| /telemetry | UnifiedTelemetria | — | Sí (ADMIN) |
| /ai | UnifiedAI | — | Sí (ADMIN) |
| /admin | UnifiedAdmin | — | Sí (ADMIN) |
| /ingestion | IngestionDashboard | — | Sí (ADMIN, MANAGER) |
| /debug/daily, /data-consistency | DebugDailyAnalysis, DataConsistencyChecker | — | No |
| /administration | ManagerAdministration | allowedRoles=['ADMIN'] | Sí (ADMIN) |
| /observability | ObservabilityPage | allowedRoles=['ADMIN'] | Sí (ADMIN) |
| /diagnostics | SystemDiagnostics | — | Sí (ADMIN) |
| /stability | UnifiedEstabilidad | — | Sí (ADMIN) |
| /reports | ReportesUnificadosPage | — | Sí (ADMIN) |
| /settings, /profile, /perfil | Settings, Perfil | — | Sí (perfil: todos) |
| /notificaciones | NotificacionesPage | — | Sí |
| /upload, /upload-session, /upload-single | UploadPage, UploadData, SingleSessionUpload | — | Sí (upload: ADMIN) |
| /geofences | GeofencesManager | — | Sí (ADMIN) |
| /analytics | Analytics | — | Sí (ADMIN) |
| /knowledge-base | KnowledgeBase | — | Sí (ADMIN) |
| /system-status | SystemStatusPage | — | Sí (ADMIN) |
| /events | Events | — | Sí (ADMIN) |
| /operations | UnifiedOperations | — | Sí (ADMIN) |
| /alerts | AlertsManager | — | Sí (ADMIN) |
| /maintenance | MaintenanceManager | — | Sí (ADMIN) |
| /route-analysis | RouteAnalysis | — | Sí (ADMIN) |
| /formacion/* | VisorFormacionPage, CasosEstudioPage, etc. | — | Sí (ADMIN) |
| /login-formacion | LoginFormacion | — | No (público formación) |
| * (404) | Redirect dashboard o login | — | No |

Menú: definido en `Navigation.tsx` (`navCategories`). Filtrado por `user.role`, `requiredPermission` y `HIDE_MENU_PATHS`. MANAGER (o usuario demo no-ADMIN) ve menú reducido (`dashboardTabs`); ADMIN ve menú completo.

---

## 4. Modelos Prisma principales y uso

Schema en `prisma/schema.prisma`. Más de 70 modelos. Entidades núcleo:

| Modelo | Uso principal |
|--------|----------------|
| Organization | Multi-tenant; User, Vehicle, Session, Geofence, etc. referencian organizationId. |
| User | Auth; role (ADMIN, MANAGER, etc.), organizationId. |
| Vehicle | Flota por organización; Session, AdvancedVehicleKPI, etc. |
| Session | Sesión de conducción; GpsMeasurement, StabilityMeasurement, stability_events, CanMeasurement, etc. |
| GpsMeasurement | Puntos GPS por sesión. |
| StabilityMeasurement | Datos estabilidad por sesión. |
| stability_events | Eventos de estabilidad (severidad, tipo). |
| IngestionJob | Cola de ingesta automática (fileWatcher, scan, process). |
| Geofence, GeofenceRule, GeofenceEvent | Geocercas y eventos entrada/salida. |
| Park, Zone | Parques y zonas operativas. |
| Alert, AlertRule, Notification | Alertas y notificaciones. |
| Report, ScheduledReport | Reportes y reportes programados. |
| KnowledgeDocument | Base de conocimiento (PDF por org). |
| UserConfig | Preferencias usuario (settings). |

Servicios que escriben/leen núcleo: IngestionService (IngestionJob, Session, Vehicle, GpsMeasurement, StabilityMeasurement, stability_events vía UnifiedFileProcessorV2); TelemetryV2Controller (Session, GpsMeasurement, stability_events); DashboardService (Session, Vehicle, KPIs); GeofenceService (Geofence, GeofenceEvent); AuthService (User); VehicleDataDeletionService (borrado por vehículo).

---

## 5. Flujo de login

1. Usuario abre app → `AuthProvider` (AuthContext) inicializa.
2. Lee `auth_token`, `refresh_token`, `auth_user` de localStorage (authService/tokenStore).
3. Si hay token y usuario con role → setState isAuthenticated true, apiService.setAuthToken(token), y en segundo plano `POST /api/auth/refresh-profile` para actualizar organizationId y datos.
4. Si no hay usuario autenticado → redirect a `/login`.
5. Login: formulario llama `POST /api/auth/login` (credenciales). Backend devuelve token y datos usuario (incl. organizationId); frontend guarda en localStorage y tokenStore, setState isAuthenticated, navigate a `/dashboard`.
6. Peticiones API: apiService (axios) usa baseURL de config/api.ts; interceptor añade `Authorization: Bearer <token>` y `X-Organization-ID: <organizationId>` desde tokenStore.getCurrentUser().
7. Backend: ruta protegida → middleware `authenticate` (valida JWT, carga req.user) → `requireOrg` (asigna req.orgId desde user.organizationId o, solo ADMIN, desde query/body). Handlers usan req.orgId.

```mermaid
sequenceDiagram
  participant User
  participant AuthContext
  participant tokenStore
  participant apiService
  participant Backend
  User->>AuthContext: Abre app
  AuthContext->>tokenStore: getToken, getCurrentUser
  tokenStore-->>AuthContext: token, user (organizationId)
  AuthContext->>apiService: setAuthToken(token)
  AuthContext->>apiService: POST /api/auth/refresh-profile
  apiService->>Backend: Bearer + X-Organization-ID
  Backend->>Backend: authenticate, requireOrg
  Backend-->>apiService: profile
  apiService-->>AuthContext: actualiza user
  AuthContext-->>User: isAuthenticated true / redirect login
```

---

## 6. Flujo de subida y procesamiento

**Puntos de entrada:**

- **Upload manual (UI):** `/upload` → UploadPage; puede usar `POST /api/upload-unified/unified` (recomendado) o rutas legacy en `/api/upload`. upload-unified: authenticate + requireOrg; body con archivos y organizationId implícito en req.orgId.
- **Ingesta automática:** `/ingestion` → IngestionDashboard. Endpoints: `GET /api/ingestion/summary`, `GET /api/ingestion/jobs`, `POST /api/ingestion/scan`, `POST /api/ingestion/process`, filewatcher start/stop, etc. Todo con authenticate + requireOrg. IngestionService usa carpeta configurada (getIngestionDataFolder), FileWatcherService, y UnifiedFileProcessorV2 para procesar.
- **Sesiones:** `/api/sesion` (sessionsUpload) para subida de sesiones; authenticate.

**Procesamiento:**

- UnifiedFileProcessorV2: parsea archivos (GPS, estabilidad, rotativo, CAN), crea o asocia Vehicle, crea Session, inserta GpsMeasurement, StabilityMeasurement, stability_events, etc. Todo filtrado por organizationId (req.orgId).
- IngestionService: scan crea IngestionJob por archivo detectado; process consume jobs y llama al processor; resultados (sessionIds, errores) se devuelven al cliente.

**Flujo resumido:** Archivo → upload/unified o ingestion (scan → jobs → process) → UnifiedFileProcessorV2 → Prisma (Vehicle, Session, GpsMeasurement, StabilityMeasurement, stability_events, etc.) → datos visibles en dashboard, telemetría, estabilidad.

```mermaid
flowchart LR
  subgraph entrada [Entrada]
    A1[UploadPage]
    A2[IngestionDashboard]
  end
  subgraph api [API]
    B1["/api/upload-unified/unified"]
    B2["/api/ingestion/scan"]
    B3["/api/ingestion/process"]
  end
  subgraph proc [Procesamiento]
    C1[UnifiedFileProcessorV2]
    C2[IngestionService]
  end
  subgraph bd [Prisma]
    D1[Session]
    D2[GpsMeasurement]
    D3[StabilityMeasurement]
    D4[stability_events]
  end
  A1 --> B1
  A2 --> B2 --> B3
  B1 --> C1
  B2 --> C2
  B3 --> C2
  C2 --> C1
  C1 --> D1
  C1 --> D2
  C1 --> D3
  C1 --> D4
```

---

## 7. Manager vs Admin

| Área | ADMIN | MANAGER |
|------|--------|---------|
| Menú | Completo (Inicio, Panel, Análisis, IA, Geofences, Datos, Operaciones, Reportes, Formación, Sistema, Mi Cuenta). | Reducido: pestañas del dashboard (KPIs, Puntos Negros, Velocidad, Sesiones, Tendencias), Ingesta automática, Perfil. No ve: Estabilidad, Telemetría, Vehículos, Copiloto IA, Geocercas, Subir archivos (según permisos), Operaciones, Alertas, Mantenimiento, Eventos, Análisis rutas, Reportes, Analytics, Formación, Administración, Config sistema, Observabilidad, Base conocimiento, Diagnósticos, Estado sistema. |
| Rutas frontend | Acceso a todas las rutas; si escribe URL directamente llega al componente (ProtectedRoute solo exige autenticación). | Mismo; el recorte es solo de menú. Rutas con allowedRoles en código no aplican bloqueo en ProtectedRoute actual. |
| Datos backend | req.orgId puede ser override por query/body (requireOrg); puede ver cualquier organización. | req.orgId = user.organizationId siempre; no puede pedir otra org (403). |
| Pantallas clave | /administration (ManagerAdministration: parques, vehículos, geocercas, zonas, usuarios MANAGER, notificaciones), /admin (UnifiedAdmin: usuarios y organizaciones reales), /observability, /ingestion, /dashboard (todas las pestañas). | /dashboard (pestañas permitidas), /ingestion, /profile. |

**Gap:** ProtectedRoute no aplica `allowedRoles`; un MANAGER que conozca la URL podría acceder a /administration o /observability. La restricción es solo de visibilidad de ítems en el menú. Recomendación: extender ProtectedRoute para que rechace o redirija cuando la ruta exija un rol y el usuario no lo tenga.

---

## 8. Gaps y recomendaciones

### P0 (crítico)

| Gap | Ubicación | Recomendación |
|-----|-----------|----------------|
| ProtectedRoute no aplica allowedRoles | frontend/src/components/ProtectedRoute.tsx | Añadir prop `allowedRoles?: UserRole[]` y, si la ruta tiene allowedRoles y el usuario no está en la lista, redirigir a /dashboard o 403. |
| Rutas backend sin requireOrg que filtran por org | Varias (telemetry, events, mapRoutes, automaticUpload, sessionsUpload, etc.) | Revisar cada una: si el handler usa organizationId, añadir requireOrg para consistencia y seguridad. |

### P1 (importante)

| Gap | Ubicación | Recomendación |
|-----|-----------|----------------|
| zones.ts usa requireAuth + extractOrganizationId | backend/src/routes/zones.ts | Migrar a authenticate + requireOrg y usar req.orgId en handlers. |
| organizations.ts sin requireOrg | backend/src/routes/organizations.ts | Intencional para ADMIN; documentar y asegurar que handlers que listan/modifican orgs comprueben rol ADMIN. |
| index.ts /sessions/ranking usa user?.organizationId \|\| orgId | backend/src/routes/index.ts ~línea 240 | Usar solo req.orgId. |
| Referencias a config/api o logger | Varios archivos | Grep periódico: asegurar que no queden URLs hardcodeadas ni console.log en producto. |

### P2 (mejora)

| Gap | Ubicación | Recomendación |
|-----|-----------|----------------|
| Documentación de rutas "Ver archivo" | Este doc | Completar tabla backend con middleware exacto de cada archivo de rutas que queda por revisar (diagnostics, executiveDashboard, automatedReports, panel, simple-reports, uploads, ai, etc.). |
| Endpoint mock /executive-dashboard | backend/src/routes/index.ts (comentado) | Ya deshabilitado; si se rehabilita, mover a /api/dev/mock/executive-dashboard con authenticate + requireOrg. |
| AGENTS.md tabla "Auth: authenticate + requireOrg" | AGENTS.md | Actualizar estado: knowledge, settings, routeAnalysis, analytics, geofences ya migrados; quedarían zones y otras rutas sin requireOrg. |

---

## 9. Referencias

- [AGENTS.md](../../AGENTS.md) (raíz)
- [frontend/AGENTS.md](../../frontend/AGENTS.md)
- [docs/plans/2026-02-08-analisis-base-aplicacion.md](../plans/2026-02-08-analisis-base-aplicacion.md)
- [docs/agents/](../agents/) (apiagents, authagents, dbagents, pipelineagents, uiagents)
