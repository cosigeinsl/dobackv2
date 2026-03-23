# RADIOGRAFIA REAL DEL SISTEMA -- DobackSoft (StabilSafe V3)

**Fecha:** 6 de febrero de 2026  
**Objetivo:** Medir la realidad del sistema sin autoengano. Hechos, tablas, evidencias, lineas de codigo.

> **Nota 2026-03-23:** Varios hallazgos de seguridad y tablas de endpoints en este documento reflejan **cortes anteriores** (p. ej. rutas bajo `upload.ts`). Tras la **retirada del monolito `/api/upload/*`** y el traslado del batch a **`/api/admin/*`**, contrastar siempre con `backend/src/routes/index.ts` y un grep actual. Una **re-auditoría** de `processing.ts` / auth sigue siendo recomendable en un sprint dedicado.

---

## INDICE

1. [Inventario real de rutas frontend por rol](#1-inventario-real-de-rutas-frontend-por-rol)
2. [Inventario real de endpoints backend](#2-inventario-real-de-endpoints-backend)
3. [Truth table: OK / Parcial / Roto](#3-truth-table-ok--parcial--roto)
4. [Auditoria multi-tenant](#4-auditoria-multi-tenant)
5. [Auditoria RBAC/permisos](#5-auditoria-rbacpermisos)
6. [Pipeline de datos](#6-pipeline-de-datos)
7. [Top 20 errores](#7-top-20-errores)
8. [MVP ADMIN realista 4-6 semanas](#8-mvp-admin-realista-4-6-semanas)

---

## 1. Inventario real de rutas frontend por rol

### Rutas publicas (sin auth)

| Ruta | Componente | Nota |
|------|-----------|------|
| `/login` | Login | Auth |
| `/login-simple` | Login | Alias |
| `/login-visor` | Login | Redirige a /visor |
| `/register` | Register | Registro |
| `/login-formacion` | LoginFormacion | Auth formacion |

### Rutas MANAGER (8 + 2 opcionales)

| Ruta | Componente | Endpoints API | Estado |
|------|-----------|--------------|--------|
| `/dashboard` | UnifiedDashboard | `/api/kpis/summary`, `/api/telemetry-v2/*`, `/api/stability/*` | OK |
| `/dashboard/puntos-negros` | BlackSpotsTab | `/api/stability/events/heatmap`, export | OK |
| `/dashboard/velocidad` | SpeedAnalysisTab | `/api/kpis/speeding` | OK |
| `/dashboard/sesiones` | SessionsSimpleView | `/api/telemetry-v2/sessions`, daily-summary | Parcial |
| `/formacion/visor` | VisorFormacionPage | sessions, timeline, GPS | OK |
| `/formacion/casos` | CasosEstudioPage | `/api/case-studies` | Parcial |
| `/formacion/comparador` | ComparisonPage | `/api/stability/session/:id/data` | OK |
| `/formacion/subida-manual` | SubidaManualPage | `/api/vehicles`, `/api/mass-upload/upload-multiple` | OK |
| `/ingestion` (opcional) | IngestionDashboard | `/api/ingestion/*` | OK |
| `/profile` | Perfil | `/api/auth/profile`, activity, sessions | Parcial |

### Rutas ADMIN (todas las de MANAGER + estas)

| Ruta | Componente | Categoria menu | Estado |
|------|-----------|---------------|--------|
| `/inicio` | DirectoryPage | Inicio | OK |
| `/dashboard/estados-tiempos` | UnifiedDashboard | Panel | OK |
| `/dashboard/visor-operativo` | UnifiedDashboard | Panel | OK |
| `/stability` | UnifiedEstabilidad | Analisis | Parcial |
| `/telemetry` | UnifiedTelemetria | Analisis | Parcial |
| `/vehicles` | UnifiedVehicles | Analisis | OK |
| `/ai` | UnifiedAI | IA | Parcial |
| `/geofences` | GeofencesManager | Geofences | OK |
| `/upload` | UploadPage | Datos | OK |
| `/operations` | UnifiedOperations | Operaciones | OK (wrapper) |
| `/alerts` | AlertsManager | Operaciones | Parcial |
| `/maintenance` | MaintenanceManager | Operaciones | **ROTO** |
| `/events` | Events | Operaciones | OK |
| `/route-analysis` | RouteAnalysis | Operaciones | Parcial |
| `/reports` | ReportesUnificadosPage | Reportes | **ROTO** |
| `/analytics` | Analytics | Reportes | Parcial |
| `/formacion/evaluacion` | EvaluacionPage | Formacion | OK |
| `/formacion/estudiantes` | EstudiantesPage | Formacion | OK |
| `/administration` | ManagerAdministration | Sistema | OK |
| `/admin` | UnifiedAdmin | Sistema | OK |
| `/observability` | ObservabilityPage | Sistema | Parcial |
| `/knowledge-base` | KnowledgeBase | Sistema | Parcial |
| `/diagnostics` | SystemDiagnostics | Sistema | OK |
| `/system-status` | SystemStatusPage | Sistema | OK |
| `/settings` | Settings | No en menu | OK |
| `/gestion-flota` | ManagementDashboard | **No en menu** | Legacy |

**Total rutas protegidas:** ~40. **En menu MANAGER:** 8. **En menu ADMIN:** ~30 por categorias.

---

## 2. Inventario real de endpoints backend

**Total aproximado:** 150+ endpoints unicos.

### Resumen por grupo

| Grupo | Cantidad | Auth | requireOrg | Estado |
|-------|---------|------|-----------|--------|
| Auth (`/api/auth`) | 18 | Mixto | No | **6 sin auth (CRITICO)** |
| Dashboard (`/api/dashboard`) | 5 | Si | Si | OK |
| Vehicles (`/api/vehicles`) | 5 | Si | Si | OK |
| Telemetry V2 (`/api/telemetry-v2`) | 17 | Si | Si | OK |
| Ingestion (`/api/ingestion`) | 14 | Si | Si | OK |
| Reports (`/api/reports`) | 5 | Si | Si | OK |
| KPIs (`/api/kpis`) | 10 | Si | Si | OK |
| Stability (`/api/stability`) | 16 | Si | Si | OK |
| Speed (`/api/speed`) | 5 | Si | Si | OK |
| Hotspots (`/api/hotspots`) | 3 | Si | Si | OK |
| Geofences (`/api/geofences`) | 11 | Si (requireAuth) | Si | OK |
| Parks (`/api/parks`) | 5 | Si | Si | OK |
| Sessions (`/api/sessions`) | 9 | Si | Si | OK |
| Users (`/api/users`) | 16 | Si (authorize ADMIN) | **No** | Ver audit |
| Processing (`/api/processing`) | 8 | **NINGUNO** | **No** | **CRITICO** |
| Upload (`/api/upload`) | 5+ | Mixto | Mixto | **3 sin auth** |
| Settings, Analytics, Knowledge, Route-analysis | 6 | Si | Si | OK |

### Endpoints criticos sin proteccion

| Endpoint | Riesgo |
|----------|--------|
| `POST /api/auth/create-superadmin` | CRITICO: crea admins sin auth |
| `POST /api/auth/create-test-organization` | CRITICO: crea orgs sin auth |
| `GET /api/processing/stats` | CRITICO: expone stats sin auth |
| `GET /api/processing/sessions` | CRITICO: expone sesiones sin auth |
| `POST /api/processing/reset` | CRITICO: borra datos sin auth |
| `POST /api/processing/start` | CRITICO: inicia procesamiento sin auth |
| ~~`GET /api/upload/files`~~ / ~~`GET /api/upload/analyze-cmadrid`~~ | **Histórico:** rutas del router `upload.ts` **eliminadas (2026-03)**; ya no deben existir en código actual. |

---

## 3. Truth table: OK / Parcial / Roto

### Criterios de evaluacion

Una pantalla "funciona" solo si cumple las 5 pruebas:

1. **Carga sin errores** -- UI + API cargan sin 500s ni crasheos
2. **Filtros globales** -- org/fecha/vehiculo/parque afectan correctamente
3. **Datos reales** -- no mocks, no arrays vacios por fallo
4. **Multi-tenant** -- no fuga de org, no endpoints abiertos
5. **Export/acciones** -- PDF, guardar caso, etc. funcionan si aplica

### Resultado por pantalla

#### MANAGER (8 pantallas)

| Pantalla | Carga | Filtros | Datos | Tenant | Export | **FINAL** |
|----------|-------|---------|-------|--------|--------|-----------|
| Dashboard KPIs | OK | OK | OK | OK | OK | **OK** |
| Puntos Negros | OK | OK | OK | OK | OK | **OK** |
| Velocidad | OK | OK | OK | OK | OK | **OK** |
| Sesiones | OK | OK | OK | OK | Parcial | **Parcial** |
| Visor Formacion | OK | OK | OK | OK | OK | **OK** |
| Casos estudio | OK | Parcial | OK | OK | OK | **Parcial** |
| Comparador | OK | N/A | OK | OK | OK | **OK** |
| Subida manual | OK | N/A | OK | OK | OK | **OK** |

**MANAGER: 6 OK, 2 Parcial, 0 Roto.**

#### ADMIN (19 pantallas clave)

| Pantalla | Carga | Filtros | Datos | Tenant | Export | **FINAL** | Evidencia |
|----------|-------|---------|-------|--------|--------|-----------|-----------|
| Estabilidad | OK | Parcial | OK | OK | OK | **Parcial** | No usa useGlobalFilters |
| Telemetria | OK | Parcial | OK | OK | OK | **Parcial** | No usa useGlobalFilters |
| Vehiculos | OK | N/A | OK | OK | OK | **OK** | CRUD completo |
| IA | OK | N/A | Parcial | OK | Parcial | **Parcial** | Metricas hardcoded, Math.random() en confidenceScore |
| Geofences | OK | OK | OK | OK | OK | **OK** | CRUD completo |
| Operaciones | OK | N/A | OK | OK | N/A | **OK** | Wrapper de tabs |
| Alertas | OK | Parcial | Parcial | OK | **Roto** | **Parcial** | Reglas=mock, acciones=setTimeout |
| Mantenimiento | OK | N/A | **Roto** | OK | Parcial | **ROTO** | 3 arrays mock hardcoded |
| Eventos | OK | OK | OK | OK | OK | **OK** | |
| Analisis rutas | OK | Parcial | OK | OK | OK | **Parcial** | No pasa filtros |
| Reportes | OK | N/A | **Roto** | OK | Parcial | **ROTO** | mockReports, mockAutomatedTemplates |
| Analytics | OK | Parcial | OK | OK | N/A | **Parcial** | Sin filtros fecha/vehiculo |
| Administracion | OK | N/A | OK | OK | OK | **OK** | CRUD parques y usuarios |
| Ingesta | OK | OK | OK | OK | OK | **OK** | |
| Knowledge Base | OK | Parcial | OK | OK | OK | **Parcial** | Solo filtro categoria |
| Observabilidad | OK | N/A | Parcial | OK | OK | **Parcial** | 5 mock fallbacks silenciosos |
| Diagnosticos | OK | N/A | OK | N/A | N/A | **OK** | Herramienta debug |
| Estado sistema | OK | N/A | OK | OK | N/A | **OK** | |
| Perfil | OK | N/A | Parcial | OK | OK | **Parcial** | Mock fallbacks en actividad y stats |

### Resumen global

| Estado | MANAGER | ADMIN | Total |
|--------|---------|-------|-------|
| **OK** | 6 | 9 | **15** |
| **Parcial** | 2 | 8 | **10** |
| **Roto** | 0 | 2 | **2** |

**Las 2 pantallas ROTAS son Mantenimiento y Reportes (ambas solo ADMIN).**

---

## 4. Auditoria multi-tenant

### Nota general positiva

El interceptor axios anade `X-Organization-ID` automaticamente a toda request. Los endpoints con `requireOrg` middleware filtran por `req.orgId`. **El 90% del sistema filtra correctamente.**

### Hallazgos CRITICOS (fuga de datos potencial)

| Archivo | Query | Tabla | Riesgo |
|---------|-------|-------|--------|
| `routes/processing.ts` L:14 | `prisma.session.count()` | Session | **CRITICO**: sin orgId, expone todas las sesiones |
| `routes/processing.ts` L:24 | `prisma.session.findFirst()` | Session | **CRITICO**: accede a cualquier sesion |
| `routes/processing.ts` L:54 | `prisma.session.findMany()` | Session | **CRITICO**: expone todas las sesiones |
| `routes/processing.ts` L:187-192 | `deleteMany()` multiples tablas | Multiples | **CRITICO**: borra datos de todas las orgs |
| `routes/processing.ts` L:231 | `session.groupBy()` | Session | **CRITICO**: agrupa todas las sesiones |
| ~~`routes/upload.ts`~~ | — | — | **2026-03:** `upload.ts` eliminado; batch en `uploadOps.ts` bajo `/api/admin/*` con auth + rol. |

### Hallazgos ALTOS (proteccion indirecta)

| Archivo | Query | Tabla | Riesgo |
|---------|-------|-------|--------|
| `routes/index.ts` L:329 | `gpsMeasurement.findMany()` | GPS | ALTO: filtra solo por sessionId |
| `routes/index.ts` L:354 | `stability_events.findMany()` | Events | ALTO: filtra solo por sessionId |
| `routes/index.ts` L:1261 | `session.findMany()` | Session | ALTO: filtra por sessionIds array |
| `routes/dashboard.ts` L:32,46 | `vehicleKPI.findMany/First()` | VehicleKPI | ALTO: tabla sin campo orgId directo |

### Estadisticas

- **CRITICO:** 7 queries (todas en `processing.ts` que ademas no tiene auth)
- **ALTO:** 6 queries
- **BAJO:** 5 queries (proteccion indirecta via sessionId validado)
- **Total:** 18 queries que necesitan revision

---

## 5. Auditoria RBAC/permisos

### Endpoints sin auth (18 total)

| Endpoint | Metodo | Riesgo | Archivo |
|----------|--------|--------|---------|
| `/api/auth/create-superadmin` | POST | **CRITICO** | auth.ts |
| `/api/auth/create-test-organization` | POST | **CRITICO** | auth.ts |
| `/api/processing/stats` | GET | **CRITICO** | processing.ts |
| `/api/processing/sessions` | GET | **CRITICO** | processing.ts |
| `/api/processing/start` | POST | **CRITICO** | processing.ts |
| `/api/processing/reset` | POST | **CRITICO** | processing.ts |
| `/api/processing/logs` | GET | ALTO | processing.ts |
| `/api/processing/stop` | POST | ALTO | processing.ts |
| `/api/processing/report/:type` | GET | ALTO | processing.ts |
| `/api/processing/validate-sessions` | GET | ALTO | processing.ts |
| ~~`/api/upload/analyze-cmadrid`~~ | GET | — | **Eliminado** con `upload.ts` (2026-03) |
| ~~`/api/upload/files`~~ | GET | — | **Eliminado** con `upload.ts` (2026-03) |
| ~~`/api/upload/recent-sessions`~~ | GET | — | **Eliminado** con `upload.ts` (2026-03) |
| `/api/auth/test-simple` | GET | BAJO | auth.ts |
| `/api/auth/test` | GET | BAJO | auth.ts |
| `/api/telemetry-v2/test` | GET | BAJO | telemetry-v2.ts |
| `/api/auth/register` | POST | BAJO | auth.ts (intencional) |
| `/health` | GET | BAJO | app.ts (intencional) |

### Endpoints con auth pero sin requireOrg

| Endpoint | Riesgo |
|----------|--------|
| `POST /api/clean-all-sessions` | **CRITICO**: borra sesiones, solo tiene authenticate |
| `GET /api/executive-dashboard` | ALTO: datos sin filtro org |
| `POST /api/admin/delete-all-data` | ALTO: usa req.user.organizationId (no requireOrg) |
| Todos los de `/api/users/*` | MEDIO: authorize(['ADMIN']) pero sin requireOrg |

### Resumen

- **6 endpoints CRITICOS** sin auth que pueden crear admins, borrar datos o exponer sesiones
- **8 endpoints ALTOS** sin auth que exponen archivos, logs o datos
- **5+ grupos de rutas** con auth pero sin requireOrg

---

## 6. Pipeline de datos

### Flujo completo

```
Archivo .txt (ESTABILIDAD/GPS/ROTATIVO/CAN)
    |
    v
POST /api/upload-unified/unified (o /api/mass-upload/upload-multiple)
    |
    v
UnifiedFileProcessorV2.procesarArchivos()
    |-- Agrupa archivos por vehiculo + fecha
    |-- Parsea cada tipo (GPS, Estabilidad, Rotativo, CAN)
    |-- Interpola GPS faltante
    |-- Crea Session en BD
    |-- Inserta mediciones en batches de 1000:
    |     GpsMeasurement, StabilityMeasurement, RotativoMeasurement, CanMeasurement
    |-- Crea DataQualityMetrics
    |
    v
UploadPostProcessor.process() [automatico]
    |
    |-- generateOperationalSegments()
    |     -> operational_state_segments (claves 0,1,2,3,5)
    |
    |-- EventDetectorWithGPS.detectarYGuardarEventos()
    |     -> stability_events (GRAVE/MODERADA/LEVE)
    |     -> Dedup por SHA1 hash (dedupeKey)
    |
    |-- speedAnalyzer.detectarExcesosSesion()
    |     -> speed_violations (limites DGT/TomTom)
    |
    |-- GeofenceDetectorService
    |     -> GeofenceEvent (entrada/salida)
    |
    |-- Calcula Session.matcheddistance (Haversine)
    |
    |-- Invalida cache de KPIs
    |
    v
KPI (bajo demanda via GET /api/kpis/summary)
    |-- KPITimelineService -> operational_state_segments
    |-- KPIActivityService -> Session + GPS
    |-- KPIStabilityService -> stability_events
    |-- KPIQualityService -> DataQualityMetrics
    |
    v
JSON summary -> Frontend Dashboard
```

### Tablas clave

| Tipo | Tablas |
|------|--------|
| **Datos crudos** | GpsMeasurement, StabilityMeasurement, RotativoMeasurement, CanMeasurement |
| **Derivados** | Session, operational_state_segments, stability_events, speed_violations, GeofenceEvent |
| **Agregados** | AdvancedVehicleKPI, daily_kpi, ParkKPI |
| **Metadata** | ArchivoSubido, DataQualityMetrics, IngestionJob, ProcessingLog |

### Puntos fragiles

1. **Sin transacciones explicitas** -- commits parciales posibles
2. **Sin locking** -- procesamiento concurrente de la misma sesion
3. **Recovery limitado** -- errores de post-proceso se loguean pero no se reintentan
4. **KPIs on-demand** -- lento para rangos grandes (no precomputados)
5. **Memoria** -- event detection carga todas las mediciones en memoria
6. **N+1 en speed violations** -- queries PostGIS individuales por violacion

---

## 7. Top 20 errores

### BLOCKING (impiden funcionalidad)

| # | Error | Archivo | Impacto | Fix |
|---|-------|---------|---------|-----|
| 1 | Props JSX huerfanas (singleVehicle, hideEndDate, hidePDFButton) | `DailyOperativeReportTab.tsx` L:830-833 | Frontend no compila con tsc --noEmit | Borrar las 4 lineas huerfanas | 
| 2 | Import duplicado de deleteAllVehicleData | `routes/index.ts` L:32 y L:83 | Backend no compila | Borrar una de las dos lineas |
| 3 | Metodo duplicado getOrCreateVehicle con firma diferente | `IngestionService.ts` L:311 y L:2089 | Backend no compila + params invertidos | Borrar L:2089, usar firma L:311 |
| 4 | Propiedad .name no existe en return type de getOrCreateVehicle | `IngestionService.ts` L:1383 | vehicleName siempre undefined | Ampliar return type a incluir name |

### DATA INTEGRITY (corrupcion o fuga)

| # | Error | Archivo | Impacto | Fix |
|---|-------|---------|---------|-----|
| 5 | 18 fetch() a 127.0.0.1:7242 debug | `SessionsAndRoutesView.tsx`, `staticMapService.ts` | Leak de datos internos + latencia en prod | Borrar o wrap en if(DEV) |
| 6 | localhost:7777 hardcoded en reportes | `WebfleetReportGenerator.tsx` L:203 | Reports download siempre falla en prod | Usar API_BASE_URL |
| 7 | Prisma onDelete:SetNull en campo required | `schema.prisma` L:1443 | Delete de instructor falla con constraint violation | Hacer campo optional o cambiar a Restrict |
| 8 | create-demo-organization mezcla parkId con Organization.connect | `create-demo-organization.ts` L:128 | Script de seed falla | Usar sintaxis consistente |
| 9 | Fallback silencioso a localhost:9998 | `config/api.ts`, `constants.ts`, `env.ts`, `websocket.ts` | En prod sin VITE_API_URL, todo falla silenciosamente | Throw error en vez de fallback |

### UX (visible al usuario)

| # | Error | Archivo | Impacto | Fix |
|---|-------|---------|---------|-----|
| 10 | stabilityPercentage hardcoded a 0 | `DailyOperativeReportTab.tsx` L:283 | Siempre muestra 0% estabilidad | Calcular desde eventos reales |
| 11 | Promedios falsos en informe diario | `DailyOperativeReportTab.tsx` L:304-318 | avgDistance=total, avgSpeed=10% del real | Dividir por denominadores correctos |
| 12 | Botones export sin implementar | `ExportButtons.tsx` L:32-38 | Botones que no hacen nada | Implementar o ocultar |
| 13 | averageTimeOutside hardcoded a 2.5 | `useDashboardParks.ts` L:55 | Dato inventado en dashboard parques | Calcular desde datos reales |

### TECHNICAL DEBT

| # | Error | Archivo | Impacto | Fix |
|---|-------|---------|---------|-----|
| 14 | 1,041 `as any` en el codebase | Multiples (top: useUnifiedDataLoader 31) | Type safety anulada | Refactoring gradual |
| 15 | 2,821 `: any` type annotations | Multiples (top: hotspots.ts 53, index.ts 51) | Contratos sin tipado | Refactoring gradual |
| 16 | Vulnerabilidad xlsx (prototype pollution) | frontend/node_modules | Archivos Excel maliciosos | Migrar a exceljs |
| 17 | 4 vulnerabilidades jspdf (high) | frontend/node_modules | PDFs weaponizables | npm audit fix |
| 18 | 21 vulnerabilidades fast-xml-parser+tar | backend/node_modules | AWS SDK y file extraction | npm audit fix |
| 19 | 20x .catch(()=>{}) silenciando errores | SessionsAndRoutesView, staticMapService | Zero diagnostico cuando falla | Loguear errores |
| 20 | 5 WebSocket TODO stubs | admin.ts, ai.ts, observability.ts, stability.ts | Real-time no implementado | Feature gap, no bug |

### Quick wins (fix en <1 hora)

1. Borrar props huerfanas en DailyOperativeReportTab (5 min)
2. Borrar import duplicado en routes/index.ts (1 min)
3. Borrar metodo duplicado en IngestionService.ts (15 min)
4. Borrar 18 debug fetch (10 min)
5. Fix localhost:7777 en WebfleetReportGenerator (2 min)
6. npm audit fix en frontend y backend (5 min)

---

## 8. MVP ADMIN realista 4-6 semanas

### Principio

No "40 menus". ADMIN se reduce a **6 bloques que importan** y funcionan de verdad. Todo lo demas se oculta hasta que sea real.

### Semana 1-2: Cerrar agujeros criticos

**Objetivo:** que nada este roto ni sea inseguro.

| Tarea | Esfuerzo | Impacto |
|-------|---------|---------|
| Proteger processing.ts (auth + orgId en TODOS los endpoints) | 2h | Cierra 7 fugas criticas |
| Proteger create-superadmin y create-test-organization | 30min | Cierra 2 fugas criticas |
| Proteger upload/files, upload/analyze-cmadrid, upload/recent-sessions | 1h | Cierra 3 fugas |
| Fix 4 errores blocking (TS compilation: #1,#2,#3,#4) | 30min | Frontend y backend compilan |
| Borrar 18 debug fetch + fix localhost:7777 | 15min | Sin leak en prod |
| npm audit fix en ambos | 5min | Vulnerabilidades parcheadas |
| Anadir requireOrg a clean-all-sessions, executive-dashboard, admin/* | 1h | Multi-tenant completo |

**Entregable:** 0 endpoints sin auth, 0 queries sin orgId en rutas criticas, compilacion limpia.

### Semana 2-3: Mantenimiento y Reportes (las 2 pantallas ROTAS)

**Objetivo:** que las 2 pantallas ROTAS pasen a Parcial o OK.

| Tarea | Esfuerzo | Impacto |
|-------|---------|---------|
| MaintenanceManager: crear endpoints CRUD `/api/maintenance/tasks` | 3 dias | Datos reales en vez de mock |
| MaintenanceManager: reemplazar mockMaintenanceTasks, mockSchedules, mockStats | 1 dia | Sin datos inventados |
| ReportesUnificadosPage: conectar historial a `/api/reports` real | 2 dias | mockReports eliminado |
| ReportesUnificadosPage: conectar plantillas a `/api/automated-reports/templates` real | 1 dia | mockAutomatedTemplates eliminado |
| AlertsManager: crear endpoints CRUD para reglas de alerta | 2 dias | Reglas reales en BD |
| AlertsManager: reemplazar setTimeout por API calls en acciones | 1 dia | Acciones funcionales |

**Entregable:** 0 pantallas ROTAS. Mantenimiento, Reportes y Alertas funcionales.

### Semana 3-4: Menu ADMIN simplificado

**Objetivo:** ADMIN muestra solo lo que funciona.

**Los 6 bloques del MVP ADMIN:**

| Bloque | Pantallas incluidas | Estado actual | Trabajo necesario |
|--------|-------------------|--------------|-------------------|
| 1. **Vehiculos** | `/vehicles` | OK | Ninguno |
| 2. **Geofences** | `/geofences` | OK | Ninguno |
| 3. **Usuarios/Org** | `/administration` | OK | Ninguno |
| 4. **Ingesta** | `/ingestion`, `/upload` | OK | Ninguno |
| 5. **Diagnostico** | `/system-status`, `/diagnostics` | OK | Ninguno |
| 6. **Reportes** | `/reports` | Parcial->OK (tras semana 2-3) | Tras fix de mocks |

**Pantallas a OCULTAR del menu (no eliminar, solo hidden):**

| Pantalla | Razon |
|----------|-------|
| IA (`/ai`) | Metricas hardcoded, Math.random(), tab fake |
| Observabilidad (`/observability`) | 5 mock fallbacks silenciosos |
| Analytics (`/analytics`) | Sin filtros, valor limitado |
| Route Analysis (`/route-analysis`) | Sin filtros, endpoints parciales |
| Knowledge Base (`/knowledge-base`) | Funcional pero no MVP |
| Directorio (`/inicio`) | Catalogo estatico, no aporta |
| Estabilidad separada (`/stability`) | Ya esta en dashboard |
| Telemetria separada (`/telemetry`) | Ya esta en dashboard |

**Accion:** en `Navigation.tsx`, comentar las categorias/items que no son MVP. Dejar accesible por URL directa para desarrollo.

**Entregable:** Menu ADMIN de 6 bloques, limpio, todo funcional.

### Semana 4-5: Limpiar "Parciales"

**Objetivo:** las pantallas Parcial pasan a OK donde sea razonable.

| Pantalla | Problema | Fix |
|----------|---------|-----|
| Sesiones (MANAGER) | Export limitado vs ADMIN | Unificar vista, dar export a MANAGER |
| Casos estudio | No usa filtros globales | Integrar useGlobalFilters para fecha |
| Perfil | Mock fallbacks en actividad/stats | Conectar a APIs reales o mostrar "sin datos" |
| AI | Metricas fake | Si se oculto, no urgente. Si se muestra: quitar metricas falsas |
| Observability | Mock fallbacks | Si se oculto, no urgente. Si se muestra: mostrar "sin datos" en vez de mock |

**Entregable:** MANAGER 8/8 OK. ADMIN MVP 6/6 OK.

### Semana 5-6: Demo dataset + Definition of Done

**Objetivo:** reproducibilidad y checklist.

| Tarea | Esfuerzo |
|-------|---------|
| Crear seed script con datos realistas (10 vehiculos, 30 sesiones, eventos, velocidad) | 3 dias |
| Definir "Definition of Done" por pantalla (las 5 pruebas) | 1 dia |
| Pasar checklist por cada pantalla MVP | 2 dias |
| Documentar: que funciona, que esta oculto, que falta | 1 dia |

**Entregable final del MVP:**

- MANAGER: 8 pantallas, todas OK, con demo estable
- ADMIN: 6 bloques, todos OK, con demo estable
- 0 endpoints sin auth
- 0 pantallas con datos mock
- 0 errores TS blocking
- Checklist por pantalla con evidencias
- Demo reproducible desde seed

---

## Resumen ejecutivo

### Lo bueno

- **MANAGER funciona bien:** 6/8 OK, 2 Parcial (menores).
- **Multi-tenant generalmente OK:** interceptor automatico en 90% de requests.
- **Pipeline de datos solido:** ingesta -> sesiones -> eventos -> KPIs funciona.
- **150+ endpoints reales:** la mayoria con auth y orgId.

### Lo malo

- **2 pantallas ADMIN completamente rotas** (Mantenimiento, Reportes).
- **6 endpoints CRITICOS sin auth** (processing.ts, create-superadmin).
- **7 queries CRITICAS sin orgId** (processing.ts).
- **4 errores que impiden compilacion TypeScript.**
- **18 debug fetch a localhost en codigo de produccion.**

### Lo urgente

1. Proteger `processing.ts` y endpoints de auth (dia 1).
2. Fix 4 errores TS blocking (dia 1).
3. Borrar debug fetch y localhost hardcoded (dia 1).
4. Arreglar Mantenimiento y Reportes (semana 2-3).
5. Simplificar menu ADMIN (semana 3-4).

### Numeros clave

| Metrica | Valor |
|---------|-------|
| Rutas frontend totales | ~40 |
| Endpoints backend totales | ~150 |
| Pantallas OK | 15 |
| Pantallas Parcial | 10 |
| Pantallas Roto | 2 |
| Endpoints sin auth (criticos) | 6 |
| Queries sin orgId (criticos) | 7 |
| Errores TS blocking | 4 |
| `as any` en codebase | 1,041 |
| `: any` en codebase | 2,821 |
| Vulnerabilidades npm (high) | 25 |
