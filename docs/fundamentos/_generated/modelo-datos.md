<!-- AUTOGENERADO — no editar a mano. Regenerar con:
     python3 docs/fundamentos/scripts/generate_docs.py
     Última regeneración: 2026-04-16 01:48 -->

# Modelo de datos — inventario completo autogenerado

**Fuente:** `prisma/schema.prisma` · **Commit:** `a039dbfb` · **Generado:** 2026-04-16 01:48

**Totales:** 99 modelos · 42 enums.

Este documento lista la totalidad de entidades del esquema agrupadas por dominio funcional. Para el subconjunto representativo utilizado en el diagrama UML ver la Figura 2 del TFG (§5.2.3). Para el esquema crudo ver `prisma/schema.prisma`.

## Modelos por dominio

| Dominio | Nº modelos | Entidades |
|---|---|---|
| Multi-tenant y usuarios | 5 | AuditLog, Organization, OrganizationConfig, User, UserConfig |
| Flota y vehículos | 8 | AdvancedVehicleKPI, Park, ParkKPI, Vehicle, VehicleConfiguration, VehicleKPI, Zone, ZoneAudit |
| Sesiones y mediciones de telemetría | 6 | CanMeasurement, GpsMeasurement, RotativoMeasurement, Session, SessionUploadLog, StabilityMeasurement |
| Eventos de estabilidad | 7 | Event, EventCondition, EventVehicle, EventoVariableVisible, SpeedViolation, stability_events, EventSnapshot |
| Gestor de eventos | 5 | AccionDisparada, Evidence, EjecucionEvento, GestorDeEvento, GestorDeEventoVehicle |
| Geocercas y zonas | 5 | Geofence, GeofenceEvent, GeofenceRule, GeofenceVehicleState, geofence_usage_logs |
| Alertas y notificaciones | 5 | MissingFileAlert, Alert, AlertRule, Notification, performance_alerts |
| Reportes y entregables | 8 | DailyProcessingReport, InformeGenerado, QualityReport, Report, ScheduledReport, DeliverableVehicle, DailyReview, WeeklyReport |
| Ingesta y procesamiento | 10 | ArchivoSubido, FileState, IngestionJob, IngestionHistory, ProcessingEvent, PipelineStep, ExpectedVsActualComparison, ProcessingLog, ProcessingReport, processing_log |
| Indicadores y KPIs globales | 4 | daily_kpi, metric_aggregations, metrics, OperationalStateSegment |
| Subsistema de inteligencia artificial | 4 | Lens, KnowledgeDocument, SugerenciaIA, AIUsageLog |
| Mantenimiento e incidencias | 3 | MaintenanceRecord, MaintenanceSchedule, Incident |
| Cartografía y límites de velocidad | 6 | GeocodeCache, debug_overspeed, spatial_ref_sys, speed_limits_cache, speed_limits_config, road_speed_limits |
| Casos de estudio y evaluaciones | 3 | case_studies, evaluations, SessionEvaluation |
| Observabilidad y calidad | 5 | DataQualityMetrics, ObservabilitySettings, application_logs, error_events, web_vitals |
| Subsistema de formación | 13 | TrainingUser, TrainingRfidCard, TrainingRoute, TrainingKiosk, TrainingAuditLog, TrainingUploadLog, TrainingExamConfig, conductor_badges, conductor_exercises, conductor_progress, conductores, TrainingSession, TrainingEvaluationRule |
| Tiempo real y claves operativas | 2 | OperationalKey, RealtimePosition |

## Enums (42)

- `AlertSeverity`
- `AlertStatus`
- `DeliverableStatus`
- `EvaluationResult`
- `EvaluationSource`
- `EventConditionOperator`
- `EventConditionType`
- `EventLogicOperator`
- `EventSeverity`
- `EventSnapshotTrigger`
- `EventStatus`
- `EventType`
- `GeofenceEventStatus`
- `GeofenceEventType`
- `GeofenceMode`
- `GeofenceType`
- `IncidentSeverity`
- `IncidentStatus`
- `IngestionJobStatus`
- `MaintenancePriority`
- `MaintenanceStatus`
- `MaintenanceType`
- `NotificationChannel`
- `NotificationStatus`
- `NotificationType`
- `ProcessingFileType`
- `ProcessingStatus`
- `ReportFormat`
- `ReportFrequency`
- `ReportSchedule`
- `ReportStatus`
- `ReportType`
- `SessionStatus`
- `SessionType`
- `TrainingAuditAction`
- `TrainingIdentityMethod`
- `TrainingRole`
- `TrainingSessionStatus`
- `TrainingStatus`
- `UserRole`
- `VehicleStatus`
- `VehicleType`

---

*Este inventario se actualiza automáticamente. Para añadir semántica a cada entidad, editar `FUNDAMENTOS-PROYECTO.md` o crear documento específico por dominio.*
