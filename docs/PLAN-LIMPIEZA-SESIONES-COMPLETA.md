# Plan: Borrado completo de datos de sesiones

Cuando se ejecuta "borrar todos los datos de sesiones", la base de datos debe quedar limpia para permitir restores sin conflictos. Este documento lista todas las tablas que deben vaciarse.

## Categorías de tablas

### 1. Dependientes directas de Session (FK sessionId/session_id)

| Tabla | Campo | Notas |
|-------|-------|-------|
| AccionDisparada | ejecucionId → EjecucionEvento.sessionId | Borrar vía EjecucionEvento |
| ArchivoSubido | sessionId | |
| AuditLog | sessionId | |
| CanMeasurement | sessionId | |
| DataQualityMetrics | sessionId | |
| Evidence | sessionId | |
| EjecucionEvento | sessionId | |
| GpsMeasurement | sessionId | |
| InformeGenerado | sessionId | |
| OperationalKey | sessionId | |
| ProcessingLog | sessionId | |
| RotativoMeasurement | sessionId | |
| SessionProcessingReport | sessionId | |
| SessionUploadLog | sessionId | |
| StabilityMeasurement | sessionId | |
| SugerenciaIA | sessionId | |
| case_studies | session_id | |
| evaluations | session_id | |
| operational_state_segments | sessionId | |
| processing_log | session_id | |
| stability_events | session_id | |
| SpeedViolation | sessionId | |

### 2. EjecucionEvento (depende de Session)

| Tabla | Campo | Notas |
|-------|-------|-------|
| AccionDisparada | ejecucionId | Borrar antes de EjecucionEvento |
| InformeGenerado | ejecucionEventoId | Borrar antes de EjecucionEvento |

### 3. GeofenceEvent (por organizationId - datos de sesiones procesadas)

| Tabla | Notas |
|-------|-------|
| GeofenceEvent | Eventos de entrada/salida de geocercas generados por sesiones |

### 4. Tablas con sessionIds o datos derivados de sesiones

| Tabla | Notas |
|-------|-------|
| IngestionJob | sessionIds[] - cola de ingesta, referencias a sesiones creadas |
| AdvancedVehicleKPI | KPIs derivados de sesiones |
| VehicleKPI | KPIs derivados de sesiones |
| daily_kpi | KPIs diarios por vehículo |
| student_badges | session_id opcional |

### 5. Reportes y observabilidad (datos de procesamiento)

| Tabla | Notas |
|-------|-------|
| DailyProcessingReport | Reportes de procesamiento diario |
| ProcessingReport | Reportes de procesamiento |
| QualityReport | Métricas de calidad |
| web_vitals | Métricas de rendimiento web (CLS, LCP, etc.) |
| application_logs | Logs de aplicación |
| metric_aggregations | Agregaciones de métricas |
| metrics | Métricas observabilidad |
| geofence_usage_logs | Logs de uso de geocercas |
| performance_alerts | Alertas de rendimiento |
| error_events | Eventos de error |

### 6. Tabla principal

| Tabla | Notas |
|-------|-------|
| Session | Tabla padre - borrar al final |

## Orden de borrado

1. Tablas con FK a EjecucionEvento: AccionDisparada, InformeGenerado
2. Tablas dependientes de Session (todas las de categoría 1)
3. GeofenceEvent
4. IngestionJob, AdvancedVehicleKPI, VehicleKPI, daily_kpi, student_badges
5. Reportes y observabilidad
6. Session

## Tablas que NO se borran (se mantienen)

- Organization, User, Vehicle, Geofence, Park, Zone
- GestorDeEvento, Event, GeofenceRule
- OrganizationConfig, KnowledgeDocument
- MaintenanceRecord, MaintenanceSchedule
- students, student_progress, student_exercises (formación - opcional incluir)
- case_studies, evaluations (se borran - dependen de session_id)

## Comando

```powershell
cd backend
npm run clean-all-sessions-global
```
