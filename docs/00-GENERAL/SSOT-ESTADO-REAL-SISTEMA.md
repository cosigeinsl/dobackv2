# SINGLE SOURCE OF TRUTH — DobackSoft (StabilSafe V3)
## Estado Factual del Sistema — Febrero 2026

> **Reglas de este documento:**
> - Basado exclusivamente en codigo existente.
> - Si algo no esta claro: `DESCONOCIDO`.
> - Si algo existe pero esta incompleto: `PARCIAL`.
> - Si algo esta visible en UI pero no conectado a backend real: `FAKE/MOCK`.
> - Diferencia siempre: existe en codigo / existe pero no usable / usable en produccion.

---

# 1. BACKEND — Inventario Real

## 1.1 Endpoints HTTP — Tabla Completa por Router

### Totales

| Metrica | Valor |
|---------|-------|
| Total endpoints | **134** |
| OK (auth + orgId) | **120** |
| PARCIAL (auth sin orgId en query, o auth alternativo) | **5** |
| PELIGROSO (sin auth) | **9** |

---

### `app.ts` (rutas directas)

| Metodo | Path | Middleware | Tablas Prisma | Estado |
|--------|------|-----------|---------------|--------|
| GET | `/health` | ninguno | ninguna | **OK** (health-check, no expone datos) |
| POST | `/api/ingestion/delete-vehicle-all-data` | `authenticate`, `requireOrg` | Vehicle, Session, measurements | **OK** |

---

### `processing.ts` — Prefijo: `/api/processing` — SIN AUTH

| Metodo | Path | Middleware | Tablas Prisma | Estado |
|--------|------|-----------|---------------|--------|
| GET | `/api/processing/stats` | **ninguno** | Session, IngestionJob | **PELIGROSO** |
| GET | `/api/processing/sessions` | **ninguno** | Session | **PELIGROSO** |
| GET | `/api/processing/logs` | **ninguno** | ProcessingLog | **PELIGROSO** |
| POST | `/api/processing/start` | **ninguno** | IngestionJob | **PELIGROSO** |
| POST | `/api/processing/stop` | **ninguno** | IngestionJob | **PELIGROSO** |
| POST | `/api/processing/reset` | **ninguno** | Session, *Measurement (deleteMany) | **PELIGROSO — DESTRUCTIVO** |
| GET | `/api/processing/report/:type` | **ninguno** | ProcessingReport | **PELIGROSO** |
| GET | `/api/processing/validate-sessions` | **ninguno** | Session | **PELIGROSO** |

> **CRITICO:** `/api/processing/reset` ejecuta `deleteMany()` sin auth ni filtro de organizacion. Puede borrar TODOS los datos del sistema.

---

### `auth.ts` — Prefijo: `/api/auth`

| Metodo | Path | Middleware | Tablas Prisma | Estado |
|--------|------|-----------|---------------|--------|
| POST | `/api/auth/login` | ninguno (publico) | User | **OK** (publico por diseno) |
| POST | `/api/auth/register` | ninguno (publico) | User, Organization | **OK** (publico por diseno) |
| POST | `/api/auth/refresh-token` | ninguno | User | **OK** (usa refresh_token) |
| POST | `/api/auth/refresh-profile` | `authenticate` | User | **OK** |
| GET | `/api/auth/me` | `authenticate` | User | **OK** |
| POST | `/api/auth/create-superadmin` | **ninguno** | User | **PELIGROSO** |
| POST | `/api/auth/create-test-organization` | **ninguno** | User, Organization, Vehicle, Session | **PELIGROSO** |

> **CRITICO:** `create-superadmin` crea usuario admin (`superadmin@dobacksoft.com` / `superadmin123`) sin autenticacion. `create-test-organization` crea org completa sin auth.

---

### `dashboard.ts` — Prefijo: `/api/dashboard` — Router-level: `authenticate`, `requireOrg`

| Metodo | Path | Middleware | Tablas Prisma | Estado |
|--------|------|-----------|---------------|--------|
| GET | `/api/dashboard/metrics/vehicles-ids` | router-level | VehicleKPI (sin filtro orgId) | **PARCIAL** — DEPRECATED |
| GET | `/api/dashboard/metrics/vehicles/:vehicleId` | router-level | VehicleKPI (sin filtro orgId) | **PARCIAL** — DEPRECATED |
| GET | `/api/dashboard/stats` | router-level | Session, Vehicle, stability_events | **OK** |
| GET | `/api/dashboard/vehicles` | router-level | Vehicle, Session | **OK** |
| GET | `/api/dashboard/sessions` | router-level | Session | **OK** |
| GET | `/api/dashboard/alarms` | router-level | stability_events | **OK** |

---

### `devices.ts` — Prefijo: `/api/devices` — Router-level: `authenticate`, `requireOrg`

| Metodo | Path | Middleware | Tablas Prisma | Estado |
|--------|------|-----------|---------------|--------|
| GET | `/api/devices/status` | router-level | Vehicle | **OK** |
| GET | `/api/devices/status/:vehicleId` | router-level | Vehicle | **OK** |

---

### `fireStations.ts` — Prefijo: `/api/fire-stations` — Router-level: `authenticate`, `requireOrg`

| Metodo | Path | Middleware | Tablas Prisma | Estado |
|--------|------|-----------|---------------|--------|
| GET | `/api/fire-stations` | router-level | Park (type=FIRE_STATION) | **OK** |
| GET | `/api/fire-stations/:id` | router-level | Park | **OK** |

---

### `hotspots.ts` — Prefijo: `/api/hotspots` — Per-route auth

| Metodo | Path | Middleware | Tablas Prisma | Estado |
|--------|------|-----------|---------------|--------|
| GET | `/api/hotspots/critical-points` | `authenticate`, `requireOrg`, cache | stability_events, GpsMeasurement | **OK** |
| GET | `/api/hotspots/ranking` | `authenticate`, `requireOrg`, cache | stability_events | **OK** |
| GET | `/api/hotspots/summary` | `authenticate`, `requireOrg`, cache | stability_events | **OK** |

---

### `ingestion.ts` — Prefijo: `/api/ingestion` — Router-level: `authenticate`, `requireOrg`

| Metodo | Path | Middleware | Tablas Prisma | Estado |
|--------|------|-----------|---------------|--------|
| GET | `/api/ingestion/summary` | router-level | IngestionJob | **OK** |
| GET | `/api/ingestion/jobs` | router-level | IngestionJob | **OK** |
| POST | `/api/ingestion/scan` | router-level + role | IngestionJob | **OK** |
| POST | `/api/ingestion/process` | router-level + role | Session, measurements | **OK** |
| POST | `/api/ingestion/force-rescan` | router-level + role | IngestionJob | **OK** |
| DELETE | `/api/ingestion/cleanup-can` | router-level | CanMeasurement | **OK** |
| POST | `/api/ingestion/fix-pending` | router-level + role | IngestionJob | **OK** |
| POST | `/api/ingestion/delete-vehicle-all-data` | router-level + role | Vehicle, Session | **OK** |
| GET | `/api/ingestion/dashboard/summary` | router-level | IngestionJob | **OK** |
| GET | `/api/ingestion/dashboard/status` | router-level | IngestionJob | **OK** |
| POST | `/api/ingestion/filewatcher/start` | router-level + role | — | **OK** |
| POST | `/api/ingestion/filewatcher/stop` | router-level + role | — | **OK** |
| GET | `/api/ingestion/filewatcher/status` | router-level | — | **OK** |
| GET | `/api/ingestion/daily-summary` | router-level | IngestionJob | **OK** |

---

### `kpiRoutes.ts` — Prefijo: `/api/kpis` — Router-level: `authenticate`, `requireOrg`

| Metodo | Path | Middleware | Tablas Prisma | Estado |
|--------|------|-----------|---------------|--------|
| GET | `/api/kpis/dashboard` | router-level | daily_kpi, Session, Vehicle | **OK** |
| POST | `/api/kpis/dashboard/compare` | router-level | daily_kpi | **OK** |
| GET | `/api/kpis/heatmap` | router-level | stability_events | **OK** |
| GET | `/api/kpis/speeding` | router-level | SpeedViolation | **OK** |

---

### `kpis.ts` — Prefijo: `/api/kpis` — Per-route auth

| Metodo | Path | Middleware | Tablas Prisma | Estado |
|--------|------|-----------|---------------|--------|
| GET | `/api/kpis/test` | `authenticate`, `requireOrg` | — | **OK** |
| GET | `/api/kpis/summary` | `authenticate`, `requireOrg` | daily_kpi, Session | **OK** |
| GET | `/api/kpis/states` | `authenticate`, `requireOrg` | OperationalStateSegment | **OK** |
| GET | `/api/kpis/ingestion-summary` | `authenticate`, `requireOrg` | IngestionJob | **OK** |
| GET | `/api/kpis/geofences-report` | `authenticate`, `requireOrg` | GeofenceEvent | **OK** |
| GET | `/api/kpis/activity` | `authenticate`, `requireOrg` | Session | **OK** |
| GET | `/api/kpis/stability` | `authenticate`, `requireOrg` | stability_events | **OK** |

---

### `observability.ts` — Prefijo: `/api/observability` — Router-level: `authenticate`, `requireOrg`

25 endpoints, todos **OK**. Incluye: logs, metrics, health, errors, alerts, tests, stats, cache, settings, session delete.

> **Bug de orden de rutas:** `GET /logs/export` registrado DESPUES de `GET /logs/:id`. Express captura `/logs/export` como `id="export"`.

---

### `operationalKeys.ts` — Prefijo: `/api/operational-keys` — Per-route auth

| Metodo | Path | Middleware | Tablas Prisma | Estado |
|--------|------|-----------|---------------|--------|
| GET | `/api/operational-keys/estados-summary` | `authenticate`, `requireOrg`, cache | OperationalStateSegment | **OK** |
| GET | `/api/operational-keys/summary` | `authenticate`, `requireOrg` | OperationalStateSegment | **OK** |
| GET | `/api/operational-keys/timeline` | `authenticate`, `requireOrg` | OperationalStateSegment | **OK** |
| GET | `/api/operational-keys/:sessionId` | `authenticate`, `requireOrg` | OperationalStateSegment | **OK** |

---

### `parks.ts` — Prefijo: `/api/parks` — Router-level: `authenticate`, `requireOrg`

5 endpoints CRUD, todos **OK** con filtro organizationId.

---

### `reports.ts` — Prefijo: `/api/reports` — Router-level: `authenticate`, `requireOrg`

5 endpoints (list, generate, download, delete, stats), todos **OK**.

---

### `speedAnalysis.ts` — Prefijo: `/api/speed` — Per-route auth

5 endpoints (violations, summary, statistics, critical-zones, clear-cache), todos **OK**.

---

### `telemetry-v2.ts` — Prefijo: `/api/telemetry-v2` — Router-level: `authenticate`, `requireOrg`

20 endpoints (sessions, points, route, events, geofences CRUD, export csv/pdf, TomTom tiles), todos **OK**.

---

### `upload-unified.ts` — Prefijo: `/api/upload-unified`

| Metodo | Path | Middleware | Tablas Prisma | Estado |
|--------|------|-----------|---------------|--------|
| POST | `/api/upload-unified/unified` | `requireAuth`, `extractOrganizationId`, multer | Session, measurements | **PARCIAL** — usa middleware alternativo |
| GET | `/api/upload-unified/unified/quality/:sessionId` | `requireAuth`, `extractOrganizationId` | DataQualityMetrics | **PARCIAL** — no valida que session pertenezca a org |

> **RIESGO:** `requireAuth` (diferente de `authenticate`) usa `JWT_SECRET || 'secret'` como fallback y NO consulta la BD. Si `JWT_SECRET` no esta definido, todos los tokens se firman con `'secret'`.

---

### `upload.ts` — Prefijo: `/api/upload` — Router-level: `authenticate`, `validateOrganization`

Todos protegidos. **OK**.

---

### `caseStudies.ts` — Prefijo: `/api/case-studies` — Router-level: `authenticate`, `requireOrg`

7 endpoints (CRUD + stats + favorite), todos **OK**. Delete requiere ADMIN.

---

### `index.ts` — Rutas inline en `/api`

| Metodo | Path | Middleware | Tablas Prisma | Estado |
|--------|------|-----------|---------------|--------|
| GET | `/api/sessions` | `authenticate`, `requireOrg`, cache | Session | **OK** |
| GET | `/api/sessions/ranking` | `authenticate`, `requireOrg` | Session | **OK** |
| GET | `/api/sessions/summary-by-session` | `authenticate`, `requireOrg`, cache | Session | **OK** |
| GET | `/api/sessions/timeline` | `authenticate`, `requireOrg` | Session | **OK** |
| GET | `/api/sessions/timeline/narratives` | `authenticate`, `requireOrg` | Session | **OK** |
| GET | `/api/sessions/daily-report` | `authenticate`, `requireOrg` | Session, measurements | **OK** |
| GET | `/api/sessions/events-summary` | `authenticate`, `requireOrg` | stability_events | **OK** |
| GET | `/api/sessions/:id` | `authenticate`, `requireOrg` | Session | **OK** |
| GET | `/api/sessions/:id/points` | `authenticate`, `requireOrg` | measurements | **OK** |
| GET | `/api/session-route/:id` | `authenticate`, `requireOrg` | GpsMeasurement | **OK** |
| GET | `/api/road-types` | `authenticate`, `requireOrg` | — (estatico) | **OK** |
| POST | `/api/clean-all-sessions` | `authenticate` (sin `requireOrg`) | Session | **PARCIAL** |

---

## 1.2 Marcadores Explicitos

### Endpoints SIN auth (9):

| # | Path | Riesgo |
|---|------|--------|
| 1 | `POST /api/processing/reset` | **CRITICO** — borra datos de todas las orgs |
| 2 | `GET /api/processing/stats` | ALTO — expone datos cross-org |
| 3 | `GET /api/processing/sessions` | ALTO — expone sesiones cross-org |
| 4 | `GET /api/processing/logs` | ALTO — expone logs cross-org |
| 5 | `POST /api/processing/start` | ALTO — arranca procesamiento sin auth |
| 6 | `POST /api/processing/stop` | ALTO — para procesamiento sin auth |
| 7 | `GET /api/processing/report/:type` | MEDIO — expone reportes cross-org |
| 8 | `POST /api/auth/create-superadmin` | **CRITICO** — crea admin sin auth |
| 9 | `POST /api/auth/create-test-organization` | **CRITICO** — crea org completa sin auth |

### Endpoints SIN filtro organizationId en query:

| # | Path | Detalle |
|---|------|---------|
| 1 | `GET /api/dashboard/metrics/vehicles-ids` | DEPRECATED — VehicleKPI sin orgId |
| 2 | `GET /api/dashboard/metrics/vehicles/:vehicleId` | DEPRECATED — VehicleKPI sin orgId |
| 3 | `GET /api/upload-unified/unified/quality/:sessionId` | Session lookup sin verificar org |

### Endpoints destructivos:

| # | Path | Accion | Auth |
|---|------|--------|------|
| 1 | `POST /api/processing/reset` | deleteMany(measurements, sessions) | **SIN AUTH** |
| 2 | `POST /api/clean-all-sessions` | Delete sessions by org | auth (sin requireOrg) |
| 3 | `POST /api/ingestion/delete-vehicle-all-data` | Delete all vehicle data | auth + requireOrg + role |
| 4 | `DELETE /api/ingestion/cleanup-can` | Delete CAN measurements | auth + requireOrg |

### Endpoints solo validos para dev/demo:

| # | Path | Razon |
|---|------|-------|
| 1 | `POST /api/auth/create-superadmin` | Crea superadmin con credenciales fijas |
| 2 | `POST /api/auth/create-test-organization` | Crea org de test completa |
| 3 | `GET /api/processing/validate-sessions` | Debug de sesiones |
| 4 | Todo `/api/processing/*` | Sin auth, solo para desarrollo |

---

# 2. BASE DE DATOS (Prisma)

## 2.1 Modelos — Tabla Completa

### Modelos CORE (15) — Usados frecuentemente en flujos principales

| Modelo | Proposito Real | Relaciones Clave | Usado En |
|--------|---------------|-------------------|----------|
| **User** | Usuarios del sistema | → Organization, → Session | Auth, middleware, todo |
| **Organization** | Multi-tenant | → User[], → Vehicle[], → Session[] | Todo |
| **Vehicle** | Vehiculos de flota | → Organization, → Session[], → measurements | Ingestion, KPI, dashboard |
| **Session** | Sesion de telemetria | → Vehicle, → measurements, → events | Pipeline completo |
| **GpsMeasurement** | Datos GPS brutos | → Session | Ingestion, mapas, postproceso |
| **StabilityMeasurement** | Datos estabilidad brutos | → Session | Ingestion, deteccion eventos |
| **CanMeasurement** | Datos CAN brutos | → Session | Ingestion, telemetria |
| **RotativoMeasurement** | Datos rotativo brutos | → Session | Ingestion, postproceso |
| **stability_events** | Eventos detectados (frenada, giro, etc) | → Session | KPIs, hotspots, dashboard |
| **daily_kpi** | KPIs diarios calculados | → Vehicle, → Organization | Dashboard ejecutivo, tendencias |
| **AdvancedVehicleKPI** | KPIs avanzados por vehiculo | → Vehicle | Dashboard KPIs |
| **IngestionJob** | Jobs de ingesta de archivos | → Organization | Pipeline ingestion |
| **Report** | Reportes generados | → Organization | Reportes |
| **SpeedViolation** | Violaciones de velocidad | → Session | Analisis velocidad |
| **Geofence** | Zonas geofence | → Organization | Geofences |

### Modelos AUXILIARES (35) — Usados pero secundarios

| Modelo | Proposito Real | Usado |
|--------|---------------|-------|
| ArchivoSubido | Tracking archivos subidos | Si |
| Alert | Alertas generadas | Si |
| AlertRule | Reglas de alerta | Si |
| application_logs | Logs de aplicacion | Si (observability) |
| AuditLog | Log de auditoria (PLASMA) | Si |
| case_studies | Casos de estudio formacion | Si |
| DailyProcessingReport | Reportes procesamiento diario | Si |
| DataQualityMetrics | Metricas calidad datos | Si |
| error_events | Eventos de error | Si |
| evaluations | Evaluaciones formacion | Si |
| Evidence | Evidencias (PLASMA) | Si |
| Event | Eventos genericos | Si |
| FileState | Estado archivos procesados | Si |
| GeocodeCache | Cache geocodificacion | Si |
| GeofenceEvent | Eventos de geofence | Si |
| GeofenceRule | Reglas geofence | Si |
| GeofenceVehicleState | Estado vehiculo en geofence | Si |
| geofence_usage_logs | Logs uso geofence | Si |
| KnowledgeDocument | Docs base conocimiento | Si |
| Lens | Configuracion lentes (PLASMA) | Si |
| metric_aggregations | Agregaciones metricas | Si |
| metrics | Metricas raw | Si |
| OperationalKey | Claves operacionales | Si |
| OperationalStateSegment | Segmentos estado operacional | Si |
| OrganizationConfig | Config por organizacion | Si |
| Park | Parques/estaciones | Si |
| performance_alerts | Alertas rendimiento | Si |
| ProcessingEvent | Eventos procesamiento | Si |
| ProcessingLog | Log procesamiento | Si |
| processing_log | Log procesamiento (duplicado) | Si |
| ProcessingReport | Reportes procesamiento | Si |
| ScheduledReport | Reportes programados | Si |
| SessionProcessingReport | Reporte proc. por sesion | Si |
| SessionUploadLog | Log subidas por sesion | Si |
| speed_limits_cache | Cache limites velocidad | Si |
| speed_limits_config | Config limites velocidad | Si |
| student_badges | Insignias estudiantes | Si |
| student_exercises | Ejercicios estudiantes | Si |
| student_progress | Progreso estudiantes | Si |
| students | Estudiantes formacion | Si |
| UserConfig | Config por usuario | Si |
| VehicleConfiguration | Config por vehiculo | Si |
| VehicleKPI | KPIs vehiculo (legacy) | Si |
| web_vitals | Metricas web vitals | Si |
| Zone | Zonas geograficas | Si |

### Modelos MUERTOS (20) — Definidos pero sin referencia en codigo

| Modelo | Proposito Aparente | Estado |
|--------|-------------------|--------|
| AccionDisparada | Acciones disparadas por eventos | **MUERTO** |
| EventCondition | Condiciones de eventos | **MUERTO** |
| EventVehicle | Relacion evento-vehiculo | **MUERTO** |
| EventoVariableVisible | Variables visibles de eventos | **MUERTO** |
| EjecucionEvento | Ejecuciones de eventos | **MUERTO** |
| GestorDeEvento | Gestor de eventos | **MUERTO** |
| GestorDeEventoVehicle | Relacion gestor-vehiculo | **MUERTO** |
| InformeGenerado | Informes generados | **MUERTO** |
| LogAuditoria | Log de auditoria (duplicado) | **MUERTO** |
| MaintenanceRecord | Registros mantenimiento | **MUERTO** |
| MissingFileAlert | Alertas archivo faltante | **MUERTO** |
| Notification | Notificaciones | **MUERTO** |
| ParkKPI | KPIs por parque | **MUERTO** |
| QualityReport | Reportes calidad | **MUERTO** |
| RealtimePosition | Posiciones tiempo real | **MUERTO** |
| SugerenciaIA | Sugerencias IA | **MUERTO** |
| ZoneAudit | Auditoria de zonas | **MUERTO** |
| spatial_ref_sys | Tabla sistema PostGIS | **MUERTO** (sistema) |
| debug_overspeed | Debug velocidad (@@ignore) | **MUERTO** |

### Incoherencias detectadas en schema (corregidas feb 2026)

| Modelo | Campo | Problema | Estado |
|--------|-------|---------|--------|
| **evaluations** | `instructor_id` | `onDelete: SetNull` en campo `String` (required) — no puede ser null | **CORREGIDO** — `onDelete: Restrict` |
| **GeofenceEvent** | `sessionId` ausente | BD tenia columna, schema no | **CORREGIDO** — `sessionId String?` + FK Session |
| **ArchivoSubido, AuditLog, EjecucionEvento, InformeGenerado, SessionUploadLog, SugerenciaIA** | FK a Session sin onDelete | Bloqueaba borrado de sesiones | **CORREGIDO** — `onDelete: Cascade` |
| **evaluations** | multiples FK | `onDelete: Cascade` + `onDelete: SetNull` en misma tabla — inconsistente | PENDIENTE |
| **GestorDeEvento** | `organizationId` | `onDelete: Cascade` (plan auditoría) | CORREGIDO |
| **student_exercises** | `reviewed_by` → User | `onDelete: SetNull` — permite borrar usuarios que revisaron | **CORREGIDO** feb 2026 |
| **User** | `organizationId` → Organization | `onDelete: SetNull` — permite borrar org sin fallar | **CORREGIDO** feb 2026 |
| **ProcessingLog** vs **processing_log** | — | Dos modelos con mismo proposito y nombres similares | PENDIENTE |
| **VehicleKPI** vs **AdvancedVehicleKPI** vs **daily_kpi** | — | Tres modelos de KPI — solapamiento funcional | PENDIENTE |

---

# 3. PIPELINE DE INGESTA

## Diagrama paso a paso

```
ENTRADA (2 vias)
    │
    ├── Via 1: Auto-ingestion (IngestionService.scanAndEnqueue)
    │   - Escanea carpetas de organizaciones en disco
    │   - Parsea nombres de archivo (vehicleId, fecha, tipo)
    │   - Calcula hash de archivos
    │   - Crea jobs PENDING en IngestionJob
    │   ❌ Sin transacciones
    │   ✅ Idempotencia: fileHash + orgId (unique constraint)
    │   ❌ Sin locking
    │
    ├── Via 2: Upload manual (upload/upload-unified)
    │   - Archivos via multipart form
    │   - Validacion de foreign keys (user, org existen)
    │   - Delega a UnifiedFileProcessorV2
    │
    ▼
PASO 1: Procesamiento de Jobs Pendientes
    IngestionService.processPendingJobs()
    │
    │   - Obtiene TODOS los jobs pendientes
    │   - Agrupa por org + vehicleId + fecha
    │   - Requiere 3 archivos: GPS + ESTABILIDAD + ROTATIVO
    │   - Verifica si sesion ya existe
    │   - Marca jobs como PROCESSING
    │   ❌ Sin transacciones
    │   ✅ Idempotencia: check sesion existente
    │   ❌ Sin locking (race condition si dos scans concurrentes)
    │   ⚠️ Jobs en PROCESSING quedan atrapados si server cae
    │
    ▼
PASO 2: Procesamiento Unificado de Archivos
    UnifiedFileProcessorV2.procesarArchivos()
    │
    │   - Parsea archivos GPS/Stability/Rotativo
    │   - Detecta sesiones (SessionDetectorV2)
    │   - Correlaciona temporalmente (TemporalCorrelator)
    │   - Valida sesiones (SessionValidator)
    │   ⚠️ Errores de parseo silenciados (flag hasErrors, no aborta)
    │   ❌ Sin transacciones a nivel de grupo
    │
    ▼
PASO 3: Guardar Sesion
    UnifiedFileProcessorV2.guardarSesion()
    │
    │ 3a. Check duplicado (vehicleId + startTime + sessionNumber)
    │     → Si existe: return ID existente (skip)
    │
    │ 3b. CREAR SESION ✅ EN TRANSACCION
    │     prisma.$transaction(tx => tx.session.create(...))
    │     timeout: 30s, maxWait: 10s, ReadCommitted
    │     P2002 (unique violation) → busca sesion existente
    │
    │ 3c. INSERTAR MEDICIONES ❌ FUERA DE TRANSACCION
    │     GPS: batched + retry x3 + skipDuplicates
    │     Stability: batched + retry x3 + skipDuplicates
    │     Rotativo: batched + retry x3 + skipDuplicates
    │
    │ ⚠️ PROBLEMA: Si crash despues de crear sesion pero antes
    │   de insertar mediciones → sesion vacia en BD
    │   Se marca como ERROR solo si el insert falla, no si el
    │   proceso muere
    │
    ▼
PASO 4: Post-Procesamiento
    UploadPostProcessor.process(sessionIds)
    │
    │ Para cada sesion (secuencial):
    │
    │ 4a. Contar mediciones (GPS + Stability)
    │     ⚠️ Silencia errores (fallback a 0)
    │
    │ 4b. Generar Segmentos Operacionales
    │     generateOperationalSegments(sessionId)
    │     ❌ Sin transaccion
    │
    │ 4c. Detectar Eventos de Estabilidad
    │     EventDetectorWithGPS.detectarYGuardarEventos()
    │     ✅ Idempotente (dedupeKey + ON CONFLICT DO UPDATE)
    │     ❌ Sin transaccion (inserts individuales en loop)
    │
    │ 4d. Calcular Distancia de Ruta (Haversine)
    │     ⚠️ Silencia errores (warn y continua)
    │
    │ 4e. Detectar Eventos Geofence
    │     ❌ SIN deduplicacion (gen_random_uuid)
    │     ⚠️ Re-ejecutar crea duplicados
    │     ⚠️ Silencia errores
    │
    │ 4f. Detectar Violaciones de Velocidad
    │     ✅ Idempotente (delete + re-insert con UUIDs deterministicos)
    │     ⚠️ Silencia errores
    │
    │ 4g. Invalidar Caches
    │     ⚠️ Silencia errores
    │
    │ ❌ Sin transacciones (cada sub-paso independiente)
    │ ❌ Sin mecanismo de retry/resume si crash
    │ ❌ Sin locking
    │
    ▼
PASO 5: Calculo de KPIs (DESACOPLADO)
    calculateVehicleKPI.ts → KPIService
    │
    │ NO forma parte del pipeline de upload
    │ Se ejecuta desde: scripts, jobs programados, o on-demand
    │
    │ - Obtiene sesiones por vehiculo+fecha
    │ - Calcula KPIs desde segmentos operacionales
    │ - findFirst → update o create (upsert manual)
    │
    │ ❌ Sin transacciones
    │ ✅ Idempotente (find+update/create)
    │ ⚠️ Race condition: dos calculos simultaneos → posible double-insert
```

## Resumen de Robustez del Pipeline

| Paso | Transacciones | Idempotencia | Error Handling | Locking |
|------|:---:|:---:|:---:|:---:|
| Scan/Enqueue | ❌ | ✅ fileHash | ✅ | ❌ |
| Process Pending | ❌ | ✅ session check | ✅ | ❌ |
| File Processing | ❌ | ❌ | ⚠️ silencia | ❌ |
| Session Create | ✅ (solo session) | ✅ P2002 | ✅ | ❌ |
| Measurements Insert | ❌ (fuera de tx) | ✅ skipDuplicates | ⚠️ marca ERROR | ❌ |
| Post-Processing | ❌ | ⚠️ parcial | ⚠️ silencia | ❌ |
| Event Detection | ❌ | ✅ upsert | ✅ | ❌ |
| KPI Calculation | ❌ | ✅ find+upsert | ✅ | ❌ |

## Puntos Criticos de Fallo

1. **Sesion + Mediciones NO son atomicas.** Session se crea en `$transaction`, mediciones se insertan fuera. Si crash → sesion vacia.
2. **Post-procesamiento NO tiene retry/resume.** Si crash en paso 4c, pasos 4d-4f nunca ejecutan. No hay forma de detectar post-procesamiento incompleto.
3. **Eventos Geofence SIN deduplicacion.** Re-ejecutar crea duplicados (`gen_random_uuid()`).
4. **Sin locking en ningun paso.** Dos scans concurrentes pueden procesar el mismo grupo.
5. **Jobs PROCESSING nunca se recuperan.** Si crash, quedan en PROCESSING para siempre.
6. **KPI tiene race condition read-then-write.** `findFirst` + `create` no es atomico.
7. **Post-procesador silencia demasiados errores.** Sesion aparece "completada" pero puede faltar distancia, geofences, o speed violations.

---

# 4. FRONTEND — Estado Real

## 4.1 Pantallas/Rutas — Tabla Completa

### Leyenda de estados:
- **OK**: Conectada a API real, funciona con datos reales
- **PARCIAL**: Mezcla de datos reales y mock/simulados
- **FAKE**: 100% datos mock, cero API
- **ROTA**: No funcional

| # | Ruta | Componente | Protegida | Role | APIs Reales | Estado |
|---|------|-----------|-----------|------|-------------|--------|
| 1 | `/login` | Login | No | Publico | `/api/auth/login` | **OK** |
| 2 | `/login-simple` | Login | No | Publico | Mismo | **OK** (duplicado) |
| 3 | `/register` | Register | No | Publico | `/api/auth/register` | **OK** |
| 4 | `/login-visor` | Login | No | Publico | Auth → redirect /visor | **OK** |
| 5 | `/login-formacion` | LoginFormacion | No | Publico | Auth → redirect /formacion | **OK** |
| 6 | `/visor` | VisorPage | Si | Todos | Sessions, measurements | **OK** (standalone) |
| 7 | `/` | Redirect | — | — | — | **OK** → /dashboard |
| 8 | `/inicio` | DirectoryPage | Si | ADMIN | Ninguna (pagina estatica) | **OK** |
| 9 | `/dashboard` | UnifiedDashboard | Si | Todos | `/api/kpis/*`, `/api/dashboard/*`, `/api/hotspots/*`, `/api/speed/*`, `/api/sessions/*` | **OK** |
| 10 | `/dashboard/panel` | UnifiedDashboard (tab 0) | Si | Todos | Mismo | **OK** |
| 11 | `/dashboard/estados-tiempos` | UnifiedDashboard (tab 1) | Si | ADMIN | Mismo | **OK** |
| 12 | `/dashboard/puntos-negros` | UnifiedDashboard (tab 2) | Si | Todos | Mismo | **OK** |
| 13 | `/dashboard/velocidad` | UnifiedDashboard (tab 3) | Si | Todos | Mismo | **OK** |
| 14 | `/dashboard/sesiones` | UnifiedDashboard (tab 4) | Si | Todos | Mismo | **OK** |
| 15 | `/dashboard/visor-operativo` | UnifiedDashboard (tab 5) | Si | ADMIN | Mismo | **OK** |
| 16 | `/vehicles` | UnifiedVehicles | Si | ADMIN | vehicleService, sessionService | **OK** |
| 17 | `/telemetry` | UnifiedTelemetria | Si | ADMIN | `/api/telemetry/*` | **OK** |
| 18 | `/stability` | UnifiedEstabilidad | Si | ADMIN | `/api/stability/*` | **OK** |
| 19 | `/ai` | UnifiedAI | Si | ADMIN | `/api/ai/explanations`, `/api/ai/stats`, `/api/ai/patterns` | **PARCIAL** |
| 20 | `/geofences` | GeofencesManager | Si | ADMIN | `/api/geofences/*` | **OK** |
| 21 | `/geofences-legacy` | GeofencesManager | Si | ADMIN | Mismo (duplicado) | **OK** |
| 22 | `/upload` | UploadPage | Si | ADMIN | File upload real | **OK** |
| 23 | `/upload-session` | UploadData | Si | ADMIN | `/api/vehicles`, file upload | **OK** |
| 24 | `/upload-single` | SingleSessionUpload | Si | ADMIN | **NINGUNA** | **ROTA** — shell vacio |
| 25 | `/ingestion` | IngestionDashboard | Si | ADMIN+MGR | `/api/ingestion/*` (15+ endpoints) | **OK** |
| 26 | `/operations` | UnifiedOperations | Si | ADMIN | Container tabs | **OK** |
| 27 | `/events` | Events | Si | ADMIN | `/api/events/*`, vehicleService | **OK** |
| 28 | `/alerts` | AlertsManager | Si | ADMIN | operationsService.getAlerts() | **PARCIAL** — rules tab 100% mock |
| 29 | `/maintenance` | MaintenanceManager | Si | ADMIN | operationsService.getMaintenance() | **PARCIAL** — schedules siempre mock |
| 30 | `/route-analysis` | RouteAnalysis | Si | ADMIN | `/api/route-analysis/summary` | **OK** |
| 31 | `/reports` | ReportesUnificadosPage | Si | ADMIN | `/api/automated-reports/*` | **PARCIAL** — history mock, sizes random |
| 32 | `/automated-reports` | Redirect → /reports | Si | ADMIN | — | **OK** (redirect) |
| 33 | `/analytics` | Analytics | Si | ADMIN | `/api/analytics/trends` | **OK** (defaults seguros en error) |
| 34 | `/admin` | UnifiedAdmin | Si | ADMIN | **NINGUNA** | **FAKE** — 100% mock |
| 35 | `/administration` | ManagerAdministration | Si | ADMIN | `/api/parks/*`, `/api/users/*`, `/api/notifications/*` | **OK** |
| 36 | `/knowledge-base` | KnowledgeBase | Si | ADMIN | `/api/knowledge/*` | **OK** |
| 37 | `/observability` | ObservabilityPage | Si | ADMIN | `/api/observability/*` | **OK** |
| 38 | `/diagnostics` | SystemDiagnostics | Si | ADMIN | `/api/kpis/summary`, `/api/vehicles`, `/api/sessions` | **OK** (fecha hardcoded 2025) |
| 39 | `/system-status` | SystemStatusPage | Si | ADMIN | `/system/status` | **OK** |
| 40 | `/settings` | Settings | Si | Todos | `/api/settings` | **OK** |
| 41 | `/profile` | Perfil | Si | Todos | `/api/auth/profile`, `/api/users/*/activity` | **OK** |
| 42 | `/perfil` | Perfil | Si | Todos | Mismo (duplicado) | **OK** |
| 43 | `/gestion-flota` | ManagementDashboard | Si | — | useVehicles, useParks, useEventClusters | **OK** (no en nav) |
| 44 | `/debug/daily` | DebugDailyAnalysis | Si | ADMIN | File upload + debug | **OK** (debug tool) |
| 45 | `/data-consistency` | DataConsistencyChecker | Si | ADMIN | apiService comparison | **OK** (no en nav) |
| 46 | `/emergency-modules` | Redirect → /dashboard | Si | — | — | **OK** (redirect muerto) |
| 47 | `/formacion` | Redirect → /formacion/visor | Si | — | — | **OK** |
| 48 | `/formacion/visor` | VisorFormacionPage | Si | ADMIN+MGR | Sessions, measurements | **OK** |
| 49 | `/formacion/casos` | CasosEstudioPage | Si | ADMIN | `/api/formacion/cases/*` | **OK** |
| 50 | `/formacion/evaluacion` | EvaluacionPage | Si | ADMIN | `/api/evaluations/*` | **OK** |
| 51 | `/formacion/estudiantes` | EstudiantesPage | Si | ADMIN | `/api/students/*` | **OK** |
| 52 | `/formacion/visor-operativo` | Redirect → /formacion/visor | Si | ADMIN | — | **OK** (redirect) |
| 53 | `/formacion/comparador` | ComparisonPage | Si | ADMIN+MGR | apiService, useSessionsTimeline | **OK** |
| 54 | `/formacion/subida-manual` | SubidaManualPage | Si | ADMIN+MGR | apiService upload | **OK** |
| 55 | `*` (catch-all) | Redirect | — | — | — | **OK** |

### Resumen

| Estado | Cantidad |
|--------|----------|
| **OK** | 44 |
| **PARCIAL** | 4 |
| **FAKE** | 1 |
| **ROTA** | 1 |
| Redirects/Duplicados | 5 |

## 4.2 Identificacion de Problemas

### Pantallas que MIENTEN (datos fake):

| Pantalla | Ruta | Que es fake |
|----------|------|-------------|
| **UnifiedAdmin** | `/admin` | 100% mock: `mockUsers`, `mockVehicles`, `mockDepartments`, `mockSystemStats`. Cero llamadas API. |
| **UnifiedAI** | `/ai` | `Math.random()` actualiza metricas cada 5s (animacion fake). Modulos IA hardcoded. API real solo para explanations/stats/patterns. |
| **AlertsManager** | `/alerts` | Tab "Reglas" usa `mockAlertRules` (7 reglas hardcoded). Las alertas reales SI vienen de API. |
| **MaintenanceManager** | `/maintenance` | `mockMaintenanceTasks`, `mockMaintenanceSchedules`, `mockMaintenanceStats` como fallback e initial data. Schedules SIEMPRE mock. |
| **ReportesUnificadosPage** | `/reports` | `mockReports[]` para historial, `Math.random()` para tamanos archivo, `mockAutomatedTemplates[]` como fallback. |

### Pantallas que PARECEN funcionar pero no lo hacen:

| Pantalla | Ruta | Problema |
|----------|------|---------|
| **SingleSessionUpload** | `/upload-single` | Shell vacio — no tiene ni subida de archivos ni llamadas API. Solo texto placeholder. |

### Pantallas duplicadas o redundantes:

| Duplicado | Original | Accion recomendada |
|-----------|----------|-------------------|
| `/login-simple` | `/login` | Eliminar |
| `/perfil` | `/profile` | Eliminar |
| `/geofences-legacy` | `/geofences` | Eliminar |
| `/automated-reports` | `/reports` (redirect) | Eliminar |
| `/formacion/visor-operativo` | `/formacion/visor` (redirect) | Eliminar |
| `/emergency-modules` | `/dashboard` (redirect) | Eliminar |

### Archivos con `Math.random()` (simulacion/fake data):

24 archivos contienen `Math.random()`:

| Archivo | Uso |
|---------|-----|
| `NewExecutiveKPIDashboardReal.tsx` | Simula variaciones KPI |
| `ExecutiveKPIDashboard.tsx` | Simula variaciones KPI |
| `DailyOperativeReportTab.tsx` | Simula datos operativos |
| `GPSMap.tsx` | Simula posiciones |
| `StudentExerciseModal.tsx` | Simula scores |
| `UnifiedAI.tsx` | Simula metricas IA |
| `ReportesUnificadosPage.tsx` | Simula tamanos archivo |
| `GestorEventos.tsx` | Simula eventos |
| `AdvancedSensorChart.tsx` | Simula datos sensor |
| `DashboardReportsTab.tsx` | Simula datos reportes |
| `SimpleMapComponent.tsx` | Simula posiciones mapa |
| `PerformanceMonitor.tsx` | Simula metricas rendimiento |
| `RealTimeSensors.tsx` | Simula datos sensores RT |
| `LoadingStates.tsx` | Simula progreso carga |
| `TelemetryChat.tsx` | Simula respuestas chat |
| `stabilitySimulation.ts` | Servicio simulacion estabilidad |
| `websocket.ts` | Simula datos WebSocket |
| `useVehicleLocations.ts` | Simula ubicaciones vehiculos |
| `useSimulatedEvents.ts` | Hook explicitamente simulado |
| `useSimulatedStabilityEvents.ts` | Hook explicitamente simulado |
| `useStabilityIndexEvents.ts` | Simula indices estabilidad |
| `radar.adapter.ts` | Simula datos radar |
| `diagnosticar-grafica.js` | Script diagnostico |
| `getSystemVersion.ts` | Build hash aleatorio |

### URLs hardcoded:

| Archivo | URL | Problema |
|---------|-----|---------|
| `services/telemetryService.ts` | `ws://localhost:8080/telemetry/` | Puerto diferente (8080), roto en produccion |

### `.catch(() => {})` silenciosos en frontend:

| Archivo | Problema |
|---------|---------|
| `components/sessions/SessionsAndRoutesView.tsx` | Silencia error de API |
| `services/staticMapService.ts` | Silencia error de mapa estatico |

### Sidebar.tsx (legacy, codigo muerto):

`components/Sidebar.tsx` enlaza a rutas que **NO EXISTEN**: `/estabilidad`, `/telemetria`, `/gestor-eventos`, `/processing-management`, `/advanced-kpis`. Es codigo completamente muerto.

---

# 5. MULTI-TENANT Y SEGURIDAD

## Como funciona el multi-tenant HOY

### Flujo completo del organizationId:

```
FRONTEND                                    BACKEND
────────                                    ───────

1. Login → POST /api/auth/login
   Response: { user: { organizationId } }
                                            
2. localStorage guarda:
   auth_user = JSON({ ..., organizationId })

3. Axios interceptor (api.ts):
   - Lee organizationId de localStorage
   - Envia header: X-Organization-ID: <orgId>
   - Envia header: Authorization: Bearer <token>
                                            
                                            4. authenticate middleware:
                                               - Verifica JWT
                                               - Consulta BD por user.id
                                               - Extrae organizationId DE LA BD ✅
                                               - IGNORA claims del JWT para orgId
                                               - Set req.user.organizationId = BD value
                                            
                                            5. requireOrg middleware:
                                               - Lee req.user.organizationId (del paso 4)
                                               - Si ADMIN: permite override via query/body
                                               - Si no-ADMIN: bloquea override
                                               - Set req.orgId = final orgId
                                            
                                            6. Controller:
                                               - Usa req.orgId (ideal)
                                               - O req.user.organizationId (fragil)
                                               - O req.query.organizationId (PELIGROSO)
```

### Tres fuentes de organizationId (INCONSISTENCIA):

| Fuente | Donde se usa | Seguridad |
|--------|-------------|-----------|
| `req.orgId` | StabilityController, ReportsController, ObservabilityController, KPI routes | **SEGURO** — puesto por `requireOrg` |
| `req.orgId \|\| req.user?.organizationId` | TelemetryV2Controller (11 locations), DashboardController (3) | **ACEPTABLE** — fallback razonable |
| `req.user?.organizationId` solo | 15+ controllers/routes | **FRAGIL** — no pasa por requireOrg |

### Donde se pierde el organizationId:

| Punto fragil | Archivo | Riesgo |
|-------------|---------|--------|
| `export.ts` linea 151 | Fallback chain: `req.orgId ?? req.user?.organizationId ?? req.query.organizationId` | **CRITICO** — si requireOrg no ejecuto, cliente elige org |
| `search.ts` linea 141 | Misma fallback chain | **CRITICO** |
| `stats.ts` linea 169 | Misma fallback chain | **CRITICO** |
| `reports.ts` linea 262 | Lee `req.query.organizationId` directo | **ALTO** |
| `documentation.ts` linea 130 | Lee `req.query.organizationId` directo | **ALTO** |
| `realtime.ts` linea 51 | Lee `req.query.organizationId` directo | **ALTO** |
| `config.ts` lineas 44,107,147 | Lee `req.query.organizationId` en 3 sitios | **ALTO** |
| `upload-unified.ts` | Usa `requireAuth` (no `authenticate`) — secret hardcoded fallback `'secret'` | **CRITICO** |
| `api.ts` getReports/postReports | Axios instances nuevos sin interceptor de orgId | **MEDIO** |

### Middleware `requireAuth` vs `authenticate`:

| Aspecto | `authenticate` | `requireAuth` |
|---------|---------------|---------------|
| Verifica JWT | Si | Si |
| Consulta BD | Si (user activo) | **NO** (confía en JWT) |
| Secret | `config.jwt.secret` | `process.env.JWT_SECRET \|\| 'secret'` |
| Set req.user | Desde BD | Desde JWT claims |
| Usado por | Mayoria de rutas | `upload-unified.ts` |

> **VULNERABILIDAD CRITICA:** Si `JWT_SECRET` env var no esta definida, `requireAuth` acepta tokens firmados con `'secret'`. Un atacante puede forjar tokens.

### Rol MANAGER no definido en permisos:

`permissions.ts` define roles: `ADMIN`, `OPERATOR`, `USER`. **No existe `MANAGER`**. Si hay usuarios con `role: MANAGER`, el middleware `requirePermission()` les deniega TODO.

### Header `X-Organization-ID`:

El frontend envia `X-Organization-ID` en TODAS las requests autenticadas. El backend **NUNCA lo lee**. El backend obtiene orgId del JWT → BD. El header es **codigo muerto**.

---

# 6. QUE ES DEMOSTRABLE HOY SIN MENTIR

## Se puede ensenar a un cliente con datos reales:

| Funcionalidad | Ruta | Condicion |
|--------------|------|-----------|
| **Login/Autenticacion** | `/login` | Funciona con credenciales reales |
| **Dashboard principal** | `/dashboard` | Con datos cargados via pipeline |
| **KPIs ejecutivos** | `/dashboard/panel` | Requiere sesiones procesadas y KPIs calculados |
| **Mapa de puntos negros** | `/dashboard/puntos-negros` | Requiere eventos de estabilidad con GPS |
| **Analisis de velocidad** | `/dashboard/velocidad` | Requiere speed violations detectadas |
| **Visor de sesiones** | `/dashboard/sesiones`, `/visor` | Funciona si hay sesiones con GPS |
| **Estados y tiempos** | `/dashboard/estados-tiempos` | Requiere segmentos operacionales generados |
| **Vehiculos** | `/vehicles` | Listado real de vehiculos por organizacion |
| **Telemetria** | `/telemetry` | Con datos CAN/GPS cargados |
| **Estabilidad** | `/stability` | Con datos de estabilidad cargados |
| **Geofences** | `/geofences` | CRUD funcional, deteccion de eventos real |
| **Subida de archivos** | `/upload` | Pipeline completo de ingestion |
| **Dashboard de ingestion** | `/ingestion` | Estado real de jobs procesados |
| **Eventos** | `/events` | Eventos detectados reales |
| **Formacion: Visor** | `/formacion/visor` | Sesiones con datos reales |
| **Formacion: Comparador** | `/formacion/comparador` | Comparacion entre sesiones reales |
| **Formacion: Casos** | `/formacion/casos` | CRUD funcional |
| **Formacion: Subida manual** | `/formacion/subida-manual` | Upload funcional |
| **Administracion** | `/administration` | Parks, users, notifications |
| **Observabilidad** | `/observability` | Logs, metricas, health (real) |
| **Perfil** | `/profile` | Datos del usuario autenticado |

## NO se deberia ensenar bajo ningun concepto:

| Funcionalidad | Ruta | Razon |
|--------------|------|-------|
| **Admin (UnifiedAdmin)** | `/admin` | 100% FAKE — datos mock, cero API |
| **IA (metricas)** | `/ai` | Metricas con `Math.random()` cada 5s |
| **Alertas (tab Reglas)** | `/alerts` | Rules tab 100% mock |
| **Mantenimiento (schedules)** | `/maintenance` | Schedules siempre mock |
| **Reportes (historial)** | `/reports` | Historial mock, tamanos random |
| **Upload Single** | `/upload-single` | Shell vacio, no funciona |
| **Diagnosticos** | `/diagnostics` | Fecha hardcoded 2025, herramienta interna |

---

# 7. QUE NO EXISTE (AUNQUE PAREZCA QUE SI)

## Features aparentes pero INEXISTENTES:

| Feature aparente | Donde parece existir | Realidad |
|-----------------|---------------------|----------|
| **Panel Admin completo** | Ruta `/admin`, menu "Sistema" | 100% mock. No hay API admin para gestion de usuarios/vehiculos/departamentos |
| **Reglas de alertas configurables** | Tab "Reglas" en `/alerts` | `mockAlertRules` hardcoded. No existe backend para CRUD de reglas |
| **Mantenimiento preventivo/correctivo** | Pantalla `/maintenance` | Mock data. Modelo `MaintenanceRecord` en schema pero **MUERTO** (sin codigo) |
| **Notificaciones push/email** | Modelo `Notification` en schema | Modelo MUERTO. No existe servicio ni controlador |
| **Posiciones en tiempo real** | Modelo `RealtimePosition` en schema | Modelo MUERTO. No existe WebSocket funcional |
| **Sugerencias IA automaticas** | Modelo `SugerenciaIA` en schema | Modelo MUERTO. No existe servicio IA que genere sugerencias |
| **Reportes programados por email** | Modelo `ScheduledReport` existe y se usa | Backend existe, pero **no hay scheduler activo** ni integracion email. `DESCONOCIDO` si se ejecuta realmente via cron |
| **KPIs por parque** | Modelo `ParkKPI` en schema | Modelo MUERTO |
| **Motor de eventos configurable** | Modelos `GestorDeEvento`, `EventCondition`, etc. | 6 modelos MUERTOS. Sistema de eventos configurable nunca implementado |
| **WebSocket telemetria** | `telemetryService.ts` con `ws://localhost:8080` | Hardcoded a puerto 8080. No hay servidor WS en el backend (backend usa 9998) |

## Features a medio hacer:

| Feature | Estado | Que falta |
|---------|--------|-----------|
| **Reportes automaticos** | Config tab funciona, historial mock | Historial usa mocks, falta scheduler real, falta envio email |
| **Alertas** | Lectura de alertas OK, reglas mock | Falta CRUD real de AlertRule, falta motor de evaluacion |
| **IA** | Explanations/stats/patterns reales | Metricas simuladas, modulos hardcoded, falta copiloto real |
| **Mantenimiento** | Lectura parcial, schedules mock | Falta CRUD real, falta integracion con pipeline |
| **Export PDF** | Servicio existe y funciona | Falta mapas en PDF (captura screenshot), falta IA en PDF |

## Features que SOLO existen en UI:

| UI Element | Realidad Backend |
|-----------|-----------------|
| Toggle "Modo TV Wall" en dashboard | Funciona solo en frontend (CSS), no persiste ni se configura |
| Selector de "Departamento" en admin | Mock. No existe modelo Departamento en Prisma |
| "Estadisticas del sistema" en admin | Mock hardcoded |
| "Usuarios activos" en admin | Mock. No hay API de actividad de usuarios |
| "Calcular automaticamente" en reportes | Boton que no conecta a backend |

---

# 8. RESUMEN EJECUTIVO

## Numeros clave

| Metrica | Valor |
|---------|-------|
| Endpoints HTTP totales | 134 |
| Endpoints sin auth | **9** (7 en processing, 2 en auth) |
| Endpoints destructivos sin auth | **1** (`/api/processing/reset`) |
| Modelos Prisma totales | 79 |
| Modelos muertos (sin uso) | **20** (25%) |
| Modelos con incoherencias schema | **5** |
| Rutas frontend totales | 55 |
| Rutas OK | 44 (80%) |
| Rutas PARCIAL (mock + real) | 4 (7%) |
| Rutas FAKE (100% mock) | 1 (2%) |
| Rutas ROTA | 1 (2%) |
| Rutas duplicadas/redirect | 5 (9%) |
| Archivos con Math.random() | **24** |
| Archivos con .catch(() => {}) | **4** (2 FE + 2 BE) |
| Hooks explicitamente simulados | **2** (useSimulatedEvents, useSimulatedStabilityEvents) |
| URLs localhost hardcoded | **1** (ws://localhost:8080) |
| Middlewares auth duplicados | **2** (authenticate vs requireAuth) |
| Fuentes de organizationId | **3** (inconsistente) |
| Fallbacks a req.query.organizationId | **7** archivos middleware |

## Veredicto por area

| Area | Veredicto |
|------|-----------|
| **Auth/Login** | FUNCIONAL — pero `requireAuth` tiene secret hardcoded como fallback |
| **Multi-tenant** | FRAGIL — 3 fuentes de orgId, 7 middlewares con fallback a query param |
| **Pipeline ingestion** | FUNCIONAL — pero sin transacciones atomicas, sin locking, sin retry |
| **Dashboard/KPIs** | FUNCIONAL — datos reales si pipeline ejecuto correctamente |
| **Estabilidad** | FUNCIONAL — deteccion de eventos real con GPS |
| **Telemetria** | FUNCIONAL — CAN/GPS real, WebSocket roto |
| **Geofences** | FUNCIONAL — CRUD + deteccion eventos (sin deduplicacion) |
| **Velocidad** | FUNCIONAL — deteccion con limites de TomTom |
| **Formacion** | FUNCIONAL — visor, comparador, casos, subida manual |
| **Admin** | FAKE — 100% mock |
| **Alertas** | PARCIAL — lectura real, reglas mock |
| **Mantenimiento** | PARCIAL — mayoria mock |
| **Reportes** | PARCIAL — historial mock, config real |
| **IA** | PARCIAL — API real para algunos datos, metricas fake |
| **Observabilidad** | FUNCIONAL — logs, metricas, health reales |
| **Seguridad endpoints** | CRITICO — 9 endpoints sin auth, 1 destructivo |

---

> **Este documento fue generado el 6 de febrero de 2026 a partir de analisis directo del codigo fuente.**
> **Cualquier afirmacion sin evidencia en codigo esta marcada como DESCONOCIDO.**
> **No contiene propuestas, mejoras ni roadmap — solo estado factual.**
