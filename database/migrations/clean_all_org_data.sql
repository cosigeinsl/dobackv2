-- Script para borrar TODOS los datos de organizaciones en orden correcto (respetando FKs).
-- EJECUTAR CON PRECAUCIÓN: Operación destructiva e irreversible.
--
-- Uso:
--   psql -U postgres -d dobacksoft -f clean_all_org_data.sql
--
-- Para borrar solo una organización, sustituir 'ORGANIZATION_ID' por el UUID real:
--   \set org_id 'xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx'

-- =============================================================================
-- BORRAR TODO (todas las organizaciones)
-- =============================================================================

-- Orden: tablas dependientes primero, padres al final

-- 1. GeofenceEvent (por organizationId)
DELETE FROM "GeofenceEvent";

-- 2. GeofenceVehicleState (por Geofence)
DELETE FROM "GeofenceVehicleState";

-- 3. Geofence
DELETE FROM "Geofence";

-- 4. Tablas que dependen de Session (por organizationId vía Session)
DELETE FROM "AccionDisparada" WHERE "ejecucionId" IN (SELECT id FROM "EjecucionEvento" WHERE "sessionId" IN (SELECT id FROM "Session"));
DELETE FROM "Evidence" WHERE "sessionId" IN (SELECT id FROM "Session");
DELETE FROM "stability_events" WHERE session_id IN (SELECT id FROM "Session");
DELETE FROM "speed_violations" WHERE "sessionId" IN (SELECT id FROM "Session");
DELETE FROM "OperationalKey" WHERE "sessionId" IN (SELECT id FROM "Session");
DELETE FROM "ProcessingLog" WHERE "sessionId" IN (SELECT id FROM "Session");
DELETE FROM "RotativoMeasurement" WHERE "sessionId" IN (SELECT id FROM "Session");
DELETE FROM "StabilityMeasurement" WHERE "sessionId" IN (SELECT id FROM "Session");
DELETE FROM "GpsMeasurement" WHERE "sessionId" IN (SELECT id FROM "Session");
DELETE FROM "CanMeasurement" WHERE "sessionId" IN (SELECT id FROM "Session");
DELETE FROM "DataQualityMetrics" WHERE "sessionId" IN (SELECT id FROM "Session");
DELETE FROM "SessionProcessingReport" WHERE "sessionId" IN (SELECT id FROM "Session");
DELETE FROM "SessionUploadLog" WHERE "sessionId" IN (SELECT id FROM "Session");
DELETE FROM "AuditLog" WHERE "sessionId" IN (SELECT id FROM "Session");
DELETE FROM "SugerenciaIA" WHERE "sessionId" IN (SELECT id FROM "Session");
DELETE FROM "InformeGenerado" WHERE "sessionId" IN (SELECT id FROM "Session");
DELETE FROM "ArchivoSubido" WHERE "sessionId" IN (SELECT id FROM "Session");
DELETE FROM "EjecucionEvento" WHERE "sessionId" IN (SELECT id FROM "Session");
DELETE FROM "case_studies" WHERE session_id IN (SELECT id FROM "Session");
DELETE FROM "evaluations" WHERE session_id IN (SELECT id FROM "Session");
DELETE FROM "operational_state_segments" WHERE "sessionId" IN (SELECT id FROM "Session");
DELETE FROM "processing_log" WHERE session_id IN (SELECT id FROM "Session");

-- 5. Session
DELETE FROM "Session";

-- 6. Tablas que dependen de Vehicle/Park/Zone (por organizationId)
DELETE FROM "AdvancedVehicleKPI";
DELETE FROM "VehicleKPI";
DELETE FROM "daily_kpi";
DELETE FROM "VehicleConfiguration";
DELETE FROM "EventVehicle";
DELETE FROM "GestorDeEventoVehicle";
DELETE FROM "RealtimePosition";
DELETE FROM "MaintenanceRecord";
DELETE FROM "MaintenanceSchedule";
DELETE FROM "MissingFileAlert";
DELETE FROM "IngestionJob";
DELETE FROM "FileState";
DELETE FROM "ProcessingEvent";
DELETE FROM "Vehicle";

-- 7. GestorDeEvento (antes Organization)
DELETE FROM "GestorDeEventoVehicle";
DELETE FROM "EventCondition";
DELETE FROM "EventVehicle";
DELETE FROM "EjecucionEvento"; -- puede quedar por Event, no por Session
DELETE FROM "AccionDisparada";
DELETE FROM "EventoVariableVisible";
DELETE FROM "GestorDeEvento";
DELETE FROM "Event";

-- 8. Parque y zonas
DELETE FROM "ParkKPI";
DELETE FROM "Park";
DELETE FROM "GeofenceRule";
DELETE FROM "ZoneAudit";
DELETE FROM "Zone";

-- 9. Resto por organización
DELETE FROM "Report";
DELETE FROM "ScheduledReport";
DELETE FROM "Notification";
DELETE FROM "Alert";
DELETE FROM "AlertRule";
DELETE FROM "KnowledgeDocument";
DELETE FROM "OrganizationConfig";

-- 10. Usuarios (organizationId a NULL o borrar)
DELETE FROM "User";

-- 11. Organizaciones
DELETE FROM "Organization";

-- Opcional: resetear secuencias si se usan
-- SELECT setval(pg_get_serial_sequence('"Tabla"', 'columna'), 1);
