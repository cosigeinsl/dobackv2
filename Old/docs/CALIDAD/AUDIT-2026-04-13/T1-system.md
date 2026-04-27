# T1 — System Reconstruction

**Auditoría:** audit-dobacksoft v11.0  
**Fecha:** 2026-04-13  
**Agente:** T1 — System Reconstruction  
**Scope:** Mapeo estructural completo (Stack, Routes, Dependencies, Schema)

---

## 1. Project Profile

### Stack Detectado

| Capa | Tecnología | Versión |
|------|------------|---------|
| **Runtime** | Node.js | 20.x |
| **Backend Framework** | Express | 4.18.2 |
| **Frontend Framework** | React | 18.2.0 |
| **Build Tool** | Vite | 6.3.5 |
| **Language** | TypeScript | 5.9.3 (backend), 5.8.3 (frontend) |
| **ORM** | Prisma | 6.19.2 |
| **Database** | PostgreSQL + PostGIS + pgvector | 17 |
| **Cache/Queue** | Redis + BullMQ | 7 (redis), 5.71.1 (bullmq) |
| **Auth** | JWT (httpOnly cookies + Bearer) + Passport | 9.0.2 |
| **Logging** | Winston | 3.11.0 |
| **Maps** | Leaflet + TomTom + Valhalla | — |
| **AI** | OpenAI SDK | 6.33.0 |
| **WebSocket** | ws | 8.20.0 |

### Entry Points

| Componente | Archivo Entry | Puerto |
|------------|---------------|--------|
| **Backend** | `backend/src/index.ts` → `backend/src/config/server.ts` | 9998 |
| **Frontend** | `frontend/src/main.tsx` (Vite) | 5174 |
| **DB** | PostgreSQL (docker) | 5434 (dev) |
| **Redis** | Redis (docker) | 6379 |
| **Valhalla** | Valhalla (docker, profile) | 8002 |

### Dependencias Clave del Backend

| Dependencia | Propósito |
|-------------|-----------|
| `@prisma/client` | ORM PostgreSQL |
| `bullmq` | Colas de trabajo (reportes, indexing) |
| `ioredis` | Cliente Redis |
| `jsonwebtoken` | Auth JWT |
| `passport` + `passport-google-oauth20` | OAuth (opcional) |
| `openai` | IA/FleetMind |
| `puppeteer` | Generación PDF (mapas) |
| `@turf/*` | Cálculos geoespaciales |
| `nodemailer` | Email notifications |
| `winston` | Logging estructurado |
| `ws` | WebSocket (4 endpoints: /ws, /ws/alerts, /ws/command-center, /ws/vehicle) |
| `multer` | Upload de archivos |
| `joi` + `zod` | Validación de input |

---

## 2. Route Table

### Rutas Consolidadas (Módulos)

| Prefix | Módulo | Auth | Descripción |
|--------|--------|------|-------------|
| `/api/auth` | `modules/auth.routes` | Público | Login, registro, refresh token |
| `/api/users` | `users` | `authenticate + requireOrg` | CRUD usuarios |
| `/api/settings` | `settings` | `authenticate + requireOrg` | Config usuario |
| `/api/training` | `training` | Mixto | Módulo training (público + protegido) |
| `/api/events` | `modules/events.routes` | `authenticate + requireOrg` | Eventos del sistema |
| `/api/eventos` | `gestorDeEventos` | `authenticate + requireOrg` | Gestor de eventos custom |
| `/api/vehicles` | `modules/vehicles.routes` | `authenticate + requireOrg` | CRUD vehículos |
| `/api/deliverables` | `deliverables` | `authenticate + requireOrg` | Control diario/semanal |
| `/api/lens` | `lens` | Sin auth | Umbrales de detección (versionado) |
| `/api/sessions` | `modules/sessions.routes` | `authenticate + requireOrg` | Sesiones vehiculo |
| `/api/telemetry` | `modules/telemetry.routes` | `authenticate + requireOrg` | Telemetría GPS/CAN |
| `/api/stability` | `stability` | `authenticate + requireOrg` | Datos de estabilidad |
| `/api/stability-filters` | `stabilityFilters` | `authenticate + requireOrg` | Filtros de estabilidad |
| `/api/speed` | `speedAnalysis` | `authenticate + requireOrg` | Análisis de velocidad |
| `/api/hotspots` | `hotspots` | `authenticate + requireOrg` | Puntos negros |
| `/api/park-kpi` | `parkKPI` | `authenticate + requireOrg` | KPIs por parque |
| `/api/kpis` | `modules/kpis.routes` | `authenticate + requireOrg` | KPIs consolidados |
| `/api/dashboard` | `modules/dashboard.routes` | `authenticate + requireOrg` | Dashboard y panel |
| `/api/automated-reports` | `automatedReports` | `authenticate + requireOrg` | Reportes automáticos |
| `/api/scheduled-reports` | `scheduledReports` | `authenticate + requireOrg` | Reportes programados |
| `/api/processing` | `modules/processing.routes` | `authenticate + requireOrg` | Estado procesamiento |
| `/api/devices` | `devices` | `authenticate + requireOrg` | Dispositivos |
| `/api/mantenimientos` | `mantenimientos` | `authenticate + requireOrg` | Mantenimientos |
| `/api/operations` | `modules/operations.routes` | `authenticate + requireOrg` | Operaciones |
| `/api/geocoding` | `geocoding` | `authenticate + requireOrg` | Geocodificación |
| `/api/cache` | `cache` | `authenticate + requireOrg` | Gestión de caché |
| `/api/operational-keys` | `operationalKeys` | `authenticate + requireOrg` | Claves operacionales |
| `/api/push-notifications` | `pushNotifications` | `authenticate + requireOrg` | Push notifications |
| `/api/notifications` | `notificaciones` | `authenticate + requireOrg` | Notificaciones in-app |
| `/api/alert-escalation` | `alertEscalation` | `authenticate + requireOrg` | Escalamiento alertas |
| `/api/alerts` | `alerts` | `authenticate + requireOrg` | Sistema de alertas |
| `/api/alert-rules` | `alert-rules` | `authenticate + requireOrg` | Reglas de alerta |
| `/api/fleetmind` | `fleetmind.routes` | `authenticate + requireOrg` | RAG Copilot (AI) |
| `/api/pdf-export` | `pdfExport` | `authenticate + requireOrg` | Exportación PDF |
| `/api/v2/reports` | `pdfEngineRoutes` | Sin auth | PDF Engine v2 |
| `/api/word-export` | `wordExport` | `authenticate + requireOrg` | Exportación Word |
| `/api/formacion/reports` | `formacionReports` | `authenticate + requireOrg` | Reportes formación |
| `/api/export` | `csvExport` | `authenticate + requireOrg` | Exportación CSV |
| `/api/map` | `mapRoutes` | `authenticate + requireOrg` | Datos de mapas |
| `/api/generate-events` | `generateEvents` | `authenticate + requireOrg` | Generación de eventos |
| `/api/fire-stations` | `fireStations` | `authenticate + requireOrg` | Parques bomberos |
| `/api/stability-events` | `stabilityEvents` | `authenticate + requireOrg` | Eventos de estabilidad |
| `/api/case-studies` | `caseStudies` | `authenticate + requireOrg` | Casos de estudio |
| `/api/conductor-exercises` | `conductorExercises` | `authenticate + requireOrg` | Ejercicios conductores |
| `/api/evaluations` | `evaluations` | `authenticate + requireOrg` | Evaluaciones |
| `/api/conductores` | `conductores` | `authenticate + requireOrg` | Conductores |
| `/api/system` | `modules/system.routes` | `authenticate + requireOrg` | Sistema y observabilidad |
| `/api/pipeline/report` | `modules/pipeline-report.routes` | `authenticate + requireOrg` | Auditoría de pipeline |
| `/api/command-center` | `commandCenter` | `authenticate + requireOrg` | Command Center (live ops) |
| `/api/maintenance` | `maintenance` | `authenticate + requireOrg` | CRUD mantenimiento |
| `/api/processing-tracking` | `processingTracking` | `authenticate + requireOrg` | Tracking procesamiento |
| `/api/processing-reports` | `processing-reports` | `authenticate + requireOrg` | Reportes de procesamiento |
| `/api/processing-stats` | `processing-stats` | `authenticate + requireOrg` | Estadísticas procesamiento |
| `/api/road-types` | Inline handler | `authenticate + requireOrg` | Tipos de vía (lookup) |
| `/api/clean-all-sessions` | Inline handler | `authenticate + requireOrg + role` | Limpieza masiva (ADMIN/MANAGER) |

### Rutas montadas por mountReportingUploadAdminStack

| Prefix | Módulo | Auth | Descripción |
|--------|--------|------|-------------|
| `/api/reports` | `modules/reports.routes` | `authenticate + requireOrg` | Reportes principales |
| `/api/reports-lab` | `reportsLab` | `authenticate + requireOrg` | Laboratorio de reportes |
| `/api/route-analysis` | `routeAnalysis` | `authenticate + requireOrg` | Análisis de rutas |
| `/api/simple-reports` | `simple-reports` | `authenticate + requireOrg` | Reportes simples |
| `/api/uploads` | `uploads` | `authenticate + requireOrg` | Sistema de uploads |
| `/api/ingestion` | `ingestion` | `authenticate + requireOrg` | Pipeline de ingesta |
| `/api/automatic-upload` | `automaticUpload` | `authenticate + requireOrg` | Subida automática |
| `/api/upload` | `modules/upload.routes` | `authenticate + requireOrg` | Upload endpoints |
| `/api/upload-unified` | `upload-unified` | `authenticate + requireOrg` | Upload unificado |
| `/api/mass-upload` | `massUpload` | `authenticate + requireOrg` | Carga masiva |
| `/api/ai` | `ai` | `authenticate + requireOrg + cache` | IA/FleetMind |
| `/api/analytics` | `analytics` | `authenticate + requireOrg` | Analítica |
| `/api/trends` | `trends` | `authenticate + requireOrg` | Tendencias |
| `/api/admin` | `modules/admin.routes` | `authenticate + requireOrg` | Administración |
| `/api/debug` | `debug` | `authenticate + requireOrg` | Debug (condicional) |
| `/api/sesion` | `sessionsUpload` | `authenticate + requireOrg` | Upload sesiones (legacy) |
| `/api/organization-processor` | `organizationProcessor` | `authenticate + requireOrg` | Procesador org |
| `/api/organizations` | `organizations` | `authenticate + requireOrg` | CRUD organizaciones |
| `/api/radar` | `radar` | `authenticate + requireOrg` | Radar (geofences) |
| `/api/parks` | `modules/parks.routes` | `authenticate + requireOrg` | CRUD parques |
| `/api/zones` | `zones` | `authenticate + requireOrg` | CRUD zonas |
| `/api/geofences` | `modules/geofences.routes` | `authenticate + requireOrg` | CRUD geofences |
| `/api/geofence-alerts` | `geofence-alerts` | `authenticate + requireOrg` | Alertas de geofences |
| `/api/knowledge` | `knowledge` | `authenticate + requireOrg` | Base de conocimiento |

### Rutas dinámicas (condicionales)

| Prefix | Módulo | Condición | Descripción |
|--------|--------|-----------|-------------|
| `/api/geofence-rules` | `geofenceRulesRouter` | `NODE_ENV !== 'test'` | Reglas de geofences |
| `/api/real-time-geofence` | `realTimeGeofenceRouter` | `NODE_ENV !== 'test'` | Geofences en tiempo real |

### WebSocket Endpoints

| Path | Servicio | Descripción |
|------|----------|-------------|
| `/ws` | `WebSocketService` | WebSocket base |
| `/ws/alerts` | `AlertWebSocket` | Alertas en tiempo real |
| `/ws/command-center` | `CommandCenterWebSocket` | Command Center |
| `/ws/vehicle` | `VehicleWebSocket` | Posiciones vehiculos |

### Health Endpoints

| Path | Descripción |
|------|-------------|
| `GET /health` | Health check (status, checks, version) |
| `GET /api/health` | Health check (mismo handler) |

---

## 3. Dependency Graph

### Servicios Principales y Dependencias

```
backend/src/index.ts
├── config/server.ts (Express app)
│   ├── middleware/auth.ts (JWT validation)
│   ├── middleware/requireOrg.ts (multi-tenant)
│   ├── middleware/security.ts (rate limiting, CORS)
│   ├── middleware/csrf.ts (CSRF protection)
│   ├── config/passport.ts (Google OAuth)
│   ├── config/geofenceServices.ts (geofence engine)
│   └── routes/index.ts (route registry)
│       ├── routes/modules/*.routes.ts (consolidated modules)
│       ├── routes/registry/mountReportingUploadAdminStack.ts
│       └── routes/*.ts (individual routes)
├── cron/index.ts (cron jobs)
│   ├── IngestionService
│   ├── DailyProcessingService
│   └── KPIRecalculationService
├── services/redisService.ts (Redis connection)
│   ├── workers/reportWorker.ts (BullMQ)
│   └── workers/fleetmindIndexingWorker.ts (BullMQ)
├── services/WebSocketService.ts
│   ├── websocket/alertWebSocket.ts
│   ├── websocket/commandCenterWebSocket.ts
│   └── websocket/vehicleWebSocket.ts
├── services/CommandCenterService.ts (GPS pipeline)
├── services/realtime/SessionBufferService.ts
└── services/RedisPubSubService.ts
```

### Servicios de Dominio (Backend)

| Servicio | Propósito | Dependencias clave |
|----------|-----------|-------------------|
| `IngestionService` | Pipeline de ingesta de archivos | Prisma, Redis, FileProcessor |
| `StabilityProcessor` | Procesamiento de datos de estabilidad | Prisma, KPIEngine |
| `KPICacheService` | Caché de KPIs calculados | Redis |
| `CommandCenterService` | Live ops + GPS pipeline | Redis PubSub, WebSocket |
| `SessionDeleteService` | Borrado en cascada de sesiones | Prisma, KPICacheService |
| `PuppeteerMapService` | Generación de mapas PDF | Puppeteer |
| `UnifiedFileProcessorV2` | Procesador de archivos unificado | Prisma, parsers |
| `GeofenceService` | Motor de geofences | PostGIS, Redis |
| `SpeedAnalysisService` | Análisis de velocidad | Prisma, Valhalla, TomTom |

### Frontend — Dependencias Clave

| Dependencia | Propósito |
|-------------|-----------|
| `react-router-dom` | Routing |
| `@tanstack/react-query` | Data fetching/caching |
| `zustand` | Estado client-side (stores: alertStore, stabilityStore, telemetryStore) |
| `@mui/material` + `@emotion` | UI components |
| `tailwindcss` | Utility-first styling |
| `leaflet` + `react-leaflet` | Mapas |
| `@tomtom-international/web-sdk-maps` | TomTom maps |
| `chart.js` + `recharts` | Gráficos |
| `jspdf` + `jspdf-autotable` | PDF client-side |
| `i18next` | Internacionalización |

### Configuración API Frontend

Centralizada en `frontend/src/config/api.ts`:
- `API_BASE_URL`: derivada de `VITE_API_URL` o rutas relativas en producción
- `WS_BASE_URL`: derivada de protocolo actual (ws/wss)
- Timeouts configurables: REQUEST (30s), AUTH (10s), UPLOAD (5min), REPORT_PDF (15min)
- Helper functions: `createAuthHeaders()`, `createOrgHeaders()`, `createTrainingAuthHeaders()`

### Infraestructura (Docker Compose)

| Servicio | Imagen | Puerto | Dependencias |
|----------|--------|--------|--------------|
| `db` | Custom (PostgreSQL + PostGIS + pgvector) | 5434 (dev) | — |
| `redis` | redis:7-alpine | 6379 | — |
| `valhalla` | docker-valhalla/valhalla:3.5.1 | 8002 | Profile: valhalla |
| `backend` | Custom Node.js | 9998 | db, redis |
| `frontend` | Custom (Vite build) | 5174 | — |
| `db-backup` | postgres:17-alpine | — | db |

---

## 4. Schema Overview

### Modelos Centrales (Core Domain)

```
Organization (1) ──┬── Vehicle (N)
                   ├── User (N)
                   ├── Park (N) ─── Zone (N)
                   ├── Session (N)
                   ├── Geofence (N)
                   ├── Alert (N)
                   ├── AlertRule (N)
                   ├── Event (N)
                   ├── GestorDeEvento (N)
                   ├── IngestionJob (N)
                   ├── Report (N)
                   ├── ScheduledReport (N)
                   └── TrainingUser (N)
```

### Modelo Central: Session

```
Session (1) ──┬── Vehicle (N:1)
              ├── Organization (N:1)
              ├── User (N:1, nullable)
              ├── Park (N:1, nullable)
              ├── Zone (N:1, nullable)
              ├── GpsMeasurement (1:N)
              ├── StabilityMeasurement (1:N)
              ├── RotativoMeasurement (1:N)
              ├── CanMeasurement (1:N)
              ├── Evidence (1:N)
              ├── EjecucionEvento (1:N)
              ├── OperationalKey (1:N)
              ├── ProcessingLog (1:N)
              ├── DataQualityMetrics (1:1)
              ├── speed_violations (1:N)
              ├── stability_events (1:N)
              └── case_studies (1:N)
```

### Modelo Central: Vehicle

```
Vehicle (1) ──┬── Organization (N:1)
              ├── Park (N:1, nullable)
              ├── User (N:1, nullable)
              ├── Session (1:N)
              ├── VehicleConfiguration (1:1)
              ├── VehicleKPI (1:N)
              ├── AdvancedVehicleKPI (1:N)
              ├── IngestionJob (1:N)
              ├── ProcessingEvent (1:N)
              ├── MaintenanceRecord (1:N)
              ├── GeofenceEvent (1:N)
              └── TrainingKiosk (1:N)
```

### Modelo Central: Organization

```
Organization (1) ──┬── OrganizationConfig (1:1)
                   ├── User (1:N)
                   ├── Vehicle (1:N)
                   ├── Park (1:N)
                   ├── Session (1:N)
                   ├── Geofence (1:N)
                   ├── Alert (1:N)
                   ├── IngestionJob (1:N)
                   ├── TrainingUser (1:N)
                   ├── TrainingRoute (1:N)
                   ├── TrainingKiosk (1:N)
                   └── KnowledgeDocument (1:N)
```

### Módulo Training (Sub-sistema independiente)

```
TrainingUser (1) ──┬── Organization (N:1)
                   ├── TrainingRfidCard (1:N)
                   ├── Session (as student, 1:N)
                   ├── TrainingAuditLog (1:N)
                   └── TrainingUploadLog (1:N)

TrainingRoute (1) ──┬── Organization (N:1)
                    ├── Vehicle (N:1, nullable)
                    ├── Session (1:N)
                    ├── TrainingExamConfig (1:N)
                    └── TrainingEvaluationRule (1:N)

TrainingSession (1:1) ──┬── Session (1:1, FK sessionId)
                        ├── TrainingUser (as student)
                        ├── TrainingRoute
                        ├── Organization
                        └── SessionEvaluation (1:N)
```

### Modelo Central: GestorDeEvento (Event Manager)

```
GestorDeEvento (1) ──┬── Organization (N:1)
                     ├── User (createdBy, N:1)
                     ├── EventCondition (1:N)
                     ├── EventoVariableVisible (1:N)
                     ├── EjecucionEvento (1:N)
                     └── GestorDeEventoVehicle (N:M via join)
```

### Data Pipeline Models

```
IngestionJob (1) ──┬── Organization (N:1)
                   ├── Vehicle (N:1, nullable)
                   ├── ArchivoSubido (1:N)
                   └── ProcessingEvent (1:N)

ProcessingEvent (1) ──┬── Organization (N:1)
                      ├── Vehicle (N:1)
                      ├── IngestionJob (N:1, nullable)
                      ├── PipelineStep (1:N)
                      └── ProcessingLog (1:1 por Session)

ArchivoSubido (1) ──┬── Session (N:1, nullable)
                    ├── Vehicle (N:1, nullable)
                    └── IngestionJob (N:1, nullable)
```

### KPI Models

```
AdvancedVehicleKPI (1) ──┬── Vehicle (N:1)
                         ├── Organization (N:1)
                         └── unique: [vehicleId, date]

daily_kpi (1) ──┬── Vehicle (N:1)
                └── Organization (N:1)

VehicleKPI (1) ──┬── Vehicle (N:1)
                 └── unique: [vehicleId, date]

ParkKPI (1) ──┬── Park (N:1)
              └── unique: [parkId, date]
```

### Enums Principales

| Enum | Valores |
|------|---------|
| `UserRole` | GLOBAL_ADMIN, ADMIN, MANAGER, OPERATOR, VIEWER |
| `VehicleType` | TRUCK, VAN, CAR, BUS, MOTORCYCLE, OTHER, ESCALA, BRP, FORESTAL, FIRE_TRUCK |
| `VehicleStatus` | ACTIVE, MAINTENANCE, INACTIVE, REPAIR |
| `SessionStatus` | ACTIVE, COMPLETED, CANCELLED, ERROR, PAUSED |
| `SessionType` | ROUTINE, MAINTENANCE, EMERGENCY, TEST, TRAINING |
| `TrainingStatus` | RUNNING, FINISHED, PROCESSED, ERROR, INVALIDATED, UNASSIGNED |
| `ProcessingFileType` | CAN, ESTABILIDAD, GPS, ROTATIVO |
| `ProcessingStatus` | STARTED, PROCESSING, COMPLETED, FAILED, SKIPPED |
| `EventType` | STABILITY, CAN, COMBINED, GPS, SYSTEM, MAINTENANCE, CUSTOM |
| `GeofenceType` | POLYGON, CIRCLE, RECTANGLE |
| `ReportType` | STABILITY, CAN_GPS, AI, EVENT, COMPARATIVE, TRENDS, MAINTENANCE |

### Relaciones Multi-tenant

Todas las entidades de dominio tienen FK a `Organization`. El middleware `requireOrg` asigna `req.orgId` que se usa como filtro en handlers. La tabla `Organization` es el root del aislamiento multi-tenant.

**Regla crítica:** `Organization.id` → `organizationId` FK en 40+ tablas. Cascading delete desde Organization.

---

## Notas de Reconocimiento

- **Entry point:** `backend/src/index.ts` → `config/server.ts` → `routes/index.ts`
- **Route registry:** `mountReportingUploadAdminStack` consolida ~25 rutas adicionales
- **Auth pattern:** `authenticate` + `requireOrg` (NO `requireAuth` legacy)
- **Training module:** Auth separada con `TrainingUser`, JWT propio, rutas `/api/training/*`
- **WebSocket:** 4 endpoints independentes con upgrade centralizado en `index.ts`
- **Schema size:** ~2700 líneas, 80+ modelos, 20+ enums
- **Workers BullMQ:** `reportWorker` y `fleetmindIndexingWorker` (inician tras Redis connect)

---

*Documento generado por T1 — System Reconstruction. Solo mapeo estructural, sin findings.*
