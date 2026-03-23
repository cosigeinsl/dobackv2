# Mapa de dominios y ownership — StabilSafe V3

**Versión:** 1.0  
**Estado:** inventario de límites de dominio (no sustituye listado exhaustivo de 600+ rutas).  
**Relacionado:** [Capas de datos](../plans/2026-03-18-pipeline-capas-datos-stabilsafe.md), [SSOT invariantes](SSOT-INVARIANTES-DOMINIO-V3.md), [Taxonomía API](TAXONOMIA-API-V3.md).

---

## Leyenda

| Columna | Significado |
| ------- | ----------- |
| **Tablas fuente** | Donde vive el dato primario o normalizado de ese dominio. |
| **Tablas derivadas** | Agregados, caches, informes generados desde fuente. |
| **API (oficial)** | Prefijos / módulos preferidos para nuevas integraciones. |
| **API (legacy)** | Conviven hasta deprecación; ver taxonomía. |
| **Jobs** | Cron, BullMQ, workers. |
| **Permisos** | Patrón típico; detalle en rutas concretas. |

---

## 1. Auth / tenant / usuarios

| Aspecto | Contenido |
| ------- | --------- |
| **Tablas fuente** | `User`, `Organization`, sesiones de auth (según implementación). |
| **Tablas derivadas** | — |
| **API oficial** | `/api/auth/*` (público login/register/refresh), `/api/users`, `/api/organizations`. |
| **API legacy** | Perfiles alternativos según `routes` históricos. |
| **Jobs** | — |
| **Permisos** | `authenticate` + `requireOrg`; ADMIN en orgs/users; MANAGER acotado. |

**Owner lógico:** equipo backend auth + cumplimiento AGENTS.md (`req.orgId`).

---

## 2. Flota / vehículos / parques / zonas

| Aspecto | Contenido |
| ------- | --------- |
| **Tablas fuente** | `Vehicle`, `Park`, `Zone`, relaciones org. |
| **Tablas derivadas** | KPIs por parque (`ParkKPI`). |
| **API oficial** | `/api/vehicles`, `/api/parks`, `/api/zones`. |
| **Módulos** | `vehicles.routes`, `parks.routes`. |
| **Jobs** | — |
| **Permisos** | Filtrado por `req.orgId`; ADMIN override. |

---

## 3. Ingesta (archivos → cola)

| Aspecto | Contenido |
| ------- | --------- |
| **Tablas fuente** | `IngestionJob`, `ArchivoSubido`, metadatos de fichero. |
| **Tablas derivadas** | — |
| **API oficial (objetivo)** | Unificar hacia flujo documentado en [TAXONOMIA-API-V3](TAXONOMIA-API-V3.md). |
| **API actual** | `/api/upload-unified`, `/api/uploads`, `/api/sesion` / `sessionsUpload`, `/api/ingestion`, `/api/automatic-upload`, `/api/mass-upload`, batch admin `POST /api/admin/process-all-cmadrid` + `regenerate-all-events`, etc. |
| **Jobs** | Cron ingesta (`IngestionService.scanAndEnqueue` / `processPendingJobs` cada ~6 h). |
| **Permisos** | Autenticado + org; algunos paths ADMIN. |

**Owner lógico:** pipeline + `UnifiedFileProcessorV2`.

---

## 4. Sesiones

| Aspecto | Contenido |
| ------- | --------- |
| **Tablas fuente** | `Session`. |
| **Tablas derivadas** | `DataQualityMetrics`, segmentos operacionales. |
| **API oficial** | `/api/sessions/*` (listado, detalle, timeline según rutas). |
| **Jobs** | Procesamiento tras ingesta. |
| **Permisos** | `req.orgId`. |

---

## 5. Mediciones (normalizado)

| Aspecto | Contenido |
| ------- | --------- |
| **Tablas fuente** | `GpsMeasurement`, `CanMeasurement`, `StabilityMeasurement`, `RotativoMeasurement`. |
| **Tablas derivadas** | — |
| **API oficial** | `/api/telemetry`, `/api/telemetry-v2`, `/api/stability`, mapas. |
| **Python** | Decodificación CAN vía subproceso (ver [ESTRATEGIA-PYTHON](ESTRATEGIA-PYTHON-SUBSISTEMA-V3.md)). |
| **Permisos** | Sesión acotada a vehículo/org. |

---

## 6. Eventos (estabilidad, reglas, geocerca)

| Aspecto | Contenido |
| ------- | --------- |
| **Tablas fuente / evento** | `stability_events`, `Event`, `EjecucionEvento`, `GeofenceEvent`, `GestorDeEvento`. |
| **Tablas derivadas** | Alertas derivadas de eventos. |
| **API oficial** | `/api/stability-events`, `/api/generate-events`, `/api/geofences`, `/api/reprocess/*`, `/api/ingestion/regenerate-events`. |
| **Jobs** | Regeneración bajo demanda + lock por org. |
| **Permisos** | Mix ADMIN / gestor según ruta. |

---

## 7. Geocercas

| Aspecto | Contenido |
| ------- | --------- |
| **Tablas fuente** | `Geofence`, `GeofenceRule`, `GeofenceVehicleState`. |
| **PostGIS** | `geometry_postgis` en geocerca; consultas espaciales. |
| **API oficial** | `/api/geofences`, `/api/geofence-*`, `realTimeGeofence`. |
| **Jobs** | Evaluación en tiempo real / WebSocket. |
| **Permisos** | Org-scoped. |

---

## 8. KPIs

| Aspecto | Contenido |
| ------- | --------- |
| **Tablas derivadas** | `AdvancedVehicleKPI`, `VehicleKPI`, `daily_kpi`, `ParkKPI`. |
| **API oficial** | `/api/kpis`, `/api/kpiRoutes`, `/api/park-kpi`, `/api/trends`, `executiveDashboard`, `panel`. |
| **Servicios** | `AdvancedKPICalculationService`, `AdvancedKPIService`, `ParkKPIService`, scripts regeneración. |
| **Jobs** | Parte de `runRegeneration` / cálculo diario. |
| **Riesgo** | Solapamiento entre tablas → [MATRIZ-KPI-CONSUMIDORES-V3](MATRIZ-KPI-CONSUMIDORES-V3.md). |

---

## 9. Reportes e informes

| Aspecto | Contenido |
| ------- | --------- |
| **Tablas** | `Report`, `ScheduledReport`, `InformeGenerado`. |
| **API oficial** | `/api/reports`, `/api/scheduled-reports`, `/api/pdf-export`, `/api/professional-reports`, `simple-reports`. |
| **Jobs** | BullMQ cola `reports` (`reportWorker.ts`). |
| **Permisos** | Org + usuario solicitante. |

---

## 10. IA

| Aspecto | Contenido |
| ------- | --------- |
| **Tablas** | Sugerencias, contexto según `ai` routes y schema. |
| **API oficial** | `/api/ai/*`. |
| **Jobs** | On-demand. |
| **Permisos** | Según producto (ADMIN/módulo IA). |

---

## 11. Formación / training

| Aspecto | Contenido |
| ------- | --------- |
| **Tablas** | `TrainingUser`, `TrainingRoute`, `TrainingKiosk`, `conductores`, `conductor_exercises`, `case_studies`, `evaluations`. |
| **API oficial** | `/api/training/*`, `/api/case-studies`, formación reports. |
| **Middleware** | `requireFormacion`, `requireFormacionCompleta` donde aplique. |
| **Permisos** | Org + flags formación. |

---

## 12. Admin / sistema / observabilidad

| Aspecto | Contenido |
| ------- | --------- |
| **Tablas** | `AuditLog`, métricas observabilidad, `KnowledgeDocument`. |
| **API oficial** | `/api/admin/*` (según rutas), `/api/observability/*`, `/api/system*`, maintenance mode. |
| **Permisos** | Principalmente ADMIN. |

---

## 13. Alertas y notificaciones

| Aspecto | Contenido |
| ------- | --------- |
| **Tablas** | `Alert`, `AlertRule`, `MissingFileAlert`, push/notificaciones. |
| **API oficial** | `/api/alerts`, `/api/alert-rules`, `/api/alertEscalation`, notificaciones. |
| **Jobs** | Crons missing files, escalado. |
| **WebSocket** | Alertas en tiempo real (`ws`). |

---

## Diagrama de dependencias (alto nivel)

```mermaid
flowchart LR
  Auth[Auth_tenant]
  Fleet[Fleet_parks]
  Ingest[Ingesta]
  Sess[Sesiones]
  Meas[Mediciones]
  Ev[Eventos]
  KPI[KPIs]
  Rep[Reportes]
  Auth --> Fleet
  Fleet --> Sess
  Ingest --> Sess
  Sess --> Meas
  Meas --> Ev
  Ev --> KPI
  KPI --> Rep
```

---

*Actualizar este mapa cuando se cree un dominio nuevo o se deprecue un módulo API.*
