-- =============================================================================
-- DobackSoft V3: Add Missing FK Constraints
-- =============================================================================
-- Generated from prisma/schema.prisma @relation directives.
-- Prisma db push does NOT create FK constraints; this script adds them.
-- Idempotent: DROP IF EXISTS before each ADD.
-- =============================================================================

BEGIN;

ALTER TABLE "AccionDisparada" DROP CONSTRAINT IF EXISTS "AccionDisparada_ejecucionId_fkey";
ALTER TABLE "AccionDisparada" ADD CONSTRAINT "AccionDisparada_ejecucionId_fkey"
  FOREIGN KEY ("ejecucionId") REFERENCES "EjecucionEvento"("id")
  ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "AdvancedVehicleKPI" DROP CONSTRAINT IF EXISTS "AdvancedVehicleKPI_organizationId_fkey";
ALTER TABLE "AdvancedVehicleKPI" ADD CONSTRAINT "AdvancedVehicleKPI_organizationId_fkey"
  FOREIGN KEY ("organizationId") REFERENCES "Organization"("id")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "AdvancedVehicleKPI" DROP CONSTRAINT IF EXISTS "AdvancedVehicleKPI_vehicleId_fkey";
ALTER TABLE "AdvancedVehicleKPI" ADD CONSTRAINT "AdvancedVehicleKPI_vehicleId_fkey"
  FOREIGN KEY ("vehicleId") REFERENCES "Vehicle"("id")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "Alert" DROP CONSTRAINT IF EXISTS "Alert_organizationId_fkey";
ALTER TABLE "Alert" ADD CONSTRAINT "Alert_organizationId_fkey"
  FOREIGN KEY ("organizationId") REFERENCES "Organization"("id")
  ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "AlertRule" DROP CONSTRAINT IF EXISTS "AlertRule_organizationId_fkey";
ALTER TABLE "AlertRule" ADD CONSTRAINT "AlertRule_organizationId_fkey"
  FOREIGN KEY ("organizationId") REFERENCES "Organization"("id")
  ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "ArchivoSubido" DROP CONSTRAINT IF EXISTS "ArchivoSubido_sessionId_fkey";
ALTER TABLE "ArchivoSubido" ADD CONSTRAINT "ArchivoSubido_sessionId_fkey"
  FOREIGN KEY ("sessionId") REFERENCES "Session"("id")
  ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "ArchivoSubido" DROP CONSTRAINT IF EXISTS "ArchivoSubido_vehiculoId_fkey";
ALTER TABLE "ArchivoSubido" ADD CONSTRAINT "ArchivoSubido_vehiculoId_fkey"
  FOREIGN KEY ("vehiculoId") REFERENCES "Vehicle"("id")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "AuditLog" DROP CONSTRAINT IF EXISTS "AuditLog_organizationId_fkey";
ALTER TABLE "AuditLog" ADD CONSTRAINT "AuditLog_organizationId_fkey"
  FOREIGN KEY ("organizationId") REFERENCES "Organization"("id")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "AuditLog" DROP CONSTRAINT IF EXISTS "AuditLog_sessionId_fkey";
ALTER TABLE "AuditLog" ADD CONSTRAINT "AuditLog_sessionId_fkey"
  FOREIGN KEY ("sessionId") REFERENCES "Session"("id")
  ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "CanMeasurement" DROP CONSTRAINT IF EXISTS "CanMeasurement_sessionId_fkey";
ALTER TABLE "CanMeasurement" ADD CONSTRAINT "CanMeasurement_sessionId_fkey"
  FOREIGN KEY ("sessionId") REFERENCES "Session"("id")
  ON DELETE CASCADE ON UPDATE NO ACTION;

ALTER TABLE "DailyProcessingReport" DROP CONSTRAINT IF EXISTS "DailyProcessingReport_organizationId_fkey";
ALTER TABLE "DailyProcessingReport" ADD CONSTRAINT "DailyProcessingReport_organizationId_fkey"
  FOREIGN KEY ("organizationId") REFERENCES "Organization"("id")
  ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "EjecucionEvento" DROP CONSTRAINT IF EXISTS "EjecucionEvento_eventId_fkey";
ALTER TABLE "EjecucionEvento" ADD CONSTRAINT "EjecucionEvento_eventId_fkey"
  FOREIGN KEY ("eventId") REFERENCES "GestorDeEvento"("id")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "EjecucionEvento" DROP CONSTRAINT IF EXISTS "EjecucionEvento_sessionId_fkey";
ALTER TABLE "EjecucionEvento" ADD CONSTRAINT "EjecucionEvento_sessionId_fkey"
  FOREIGN KEY ("sessionId") REFERENCES "Session"("id")
  ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "EjecucionEvento" DROP CONSTRAINT IF EXISTS "EjecucionEvento_vehicleId_fkey";
ALTER TABLE "EjecucionEvento" ADD CONSTRAINT "EjecucionEvento_vehicleId_fkey"
  FOREIGN KEY ("vehicleId") REFERENCES "Vehicle"("id")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "Event" DROP CONSTRAINT IF EXISTS "Event_organizationId_fkey";
ALTER TABLE "Event" ADD CONSTRAINT "Event_organizationId_fkey"
  FOREIGN KEY ("organizationId") REFERENCES "Organization"("id")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "Event" DROP CONSTRAINT IF EXISTS "Event_parkId_fkey";
ALTER TABLE "Event" ADD CONSTRAINT "Event_parkId_fkey"
  FOREIGN KEY ("parkId") REFERENCES "Park"("id")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "Event" DROP CONSTRAINT IF EXISTS "Event_zoneId_fkey";
ALTER TABLE "Event" ADD CONSTRAINT "Event_zoneId_fkey"
  FOREIGN KEY ("zoneId") REFERENCES "Zone"("id")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "EventCondition" DROP CONSTRAINT IF EXISTS "EventCondition_eventId_fkey";
ALTER TABLE "EventCondition" ADD CONSTRAINT "EventCondition_eventId_fkey"
  FOREIGN KEY ("eventId") REFERENCES "GestorDeEvento"("id")
  ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "EventVehicle" DROP CONSTRAINT IF EXISTS "EventVehicle_eventId_fkey";
ALTER TABLE "EventVehicle" ADD CONSTRAINT "EventVehicle_eventId_fkey"
  FOREIGN KEY ("eventId") REFERENCES "Event"("id")
  ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "EventVehicle" DROP CONSTRAINT IF EXISTS "EventVehicle_vehicleId_fkey";
ALTER TABLE "EventVehicle" ADD CONSTRAINT "EventVehicle_vehicleId_fkey"
  FOREIGN KEY ("vehicleId") REFERENCES "Vehicle"("id")
  ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "EventoVariableVisible" DROP CONSTRAINT IF EXISTS "EventoVariableVisible_eventoId_fkey";
ALTER TABLE "EventoVariableVisible" ADD CONSTRAINT "EventoVariableVisible_eventoId_fkey"
  FOREIGN KEY ("eventoId") REFERENCES "GestorDeEvento"("id")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "Evidence" DROP CONSTRAINT IF EXISTS "Evidence_sessionId_fkey";
ALTER TABLE "Evidence" ADD CONSTRAINT "Evidence_sessionId_fkey"
  FOREIGN KEY ("sessionId") REFERENCES "Session"("id")
  ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "FileState" DROP CONSTRAINT IF EXISTS "FileState_organizationId_fkey";
ALTER TABLE "FileState" ADD CONSTRAINT "FileState_organizationId_fkey"
  FOREIGN KEY ("organizationId") REFERENCES "Organization"("id")
  ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "FileState" DROP CONSTRAINT IF EXISTS "FileState_vehicleId_fkey";
ALTER TABLE "FileState" ADD CONSTRAINT "FileState_vehicleId_fkey"
  FOREIGN KEY ("vehicleId") REFERENCES "Vehicle"("id")
  ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "Geofence" DROP CONSTRAINT IF EXISTS "Geofence_organizationId_fkey";
ALTER TABLE "Geofence" ADD CONSTRAINT "Geofence_organizationId_fkey"
  FOREIGN KEY ("organizationId") REFERENCES "Organization"("id")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "GeofenceEvent" DROP CONSTRAINT IF EXISTS "GeofenceEvent_geofenceId_fkey";
ALTER TABLE "GeofenceEvent" ADD CONSTRAINT "GeofenceEvent_geofenceId_fkey"
  FOREIGN KEY ("geofenceId") REFERENCES "Geofence"("id")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "GeofenceEvent" DROP CONSTRAINT IF EXISTS "GeofenceEvent_organizationId_fkey";
ALTER TABLE "GeofenceEvent" ADD CONSTRAINT "GeofenceEvent_organizationId_fkey"
  FOREIGN KEY ("organizationId") REFERENCES "Organization"("id")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "GeofenceEvent" DROP CONSTRAINT IF EXISTS "GeofenceEvent_sessionId_fkey";
ALTER TABLE "GeofenceEvent" ADD CONSTRAINT "GeofenceEvent_sessionId_fkey"
  FOREIGN KEY ("sessionId") REFERENCES "Session"("id")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "GeofenceEvent" DROP CONSTRAINT IF EXISTS "GeofenceEvent_vehicleId_fkey";
ALTER TABLE "GeofenceEvent" ADD CONSTRAINT "GeofenceEvent_vehicleId_fkey"
  FOREIGN KEY ("vehicleId") REFERENCES "Vehicle"("id")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "GeofenceRule" DROP CONSTRAINT IF EXISTS "GeofenceRule_organizationId_fkey";
ALTER TABLE "GeofenceRule" ADD CONSTRAINT "GeofenceRule_organizationId_fkey"
  FOREIGN KEY ("organizationId") REFERENCES "Organization"("id")
  ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "GeofenceRule" DROP CONSTRAINT IF EXISTS "GeofenceRule_parkId_fkey";
ALTER TABLE "GeofenceRule" ADD CONSTRAINT "GeofenceRule_parkId_fkey"
  FOREIGN KEY ("parkId") REFERENCES "Park"("id")
  ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "GeofenceRule" DROP CONSTRAINT IF EXISTS "GeofenceRule_zoneId_fkey";
ALTER TABLE "GeofenceRule" ADD CONSTRAINT "GeofenceRule_zoneId_fkey"
  FOREIGN KEY ("zoneId") REFERENCES "Zone"("id")
  ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "GeofenceVehicleState" DROP CONSTRAINT IF EXISTS "GeofenceVehicleState_geofenceId_fkey";
ALTER TABLE "GeofenceVehicleState" ADD CONSTRAINT "GeofenceVehicleState_geofenceId_fkey"
  FOREIGN KEY ("geofenceId") REFERENCES "Geofence"("id")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "GeofenceVehicleState" DROP CONSTRAINT IF EXISTS "GeofenceVehicleState_organizationId_fkey";
ALTER TABLE "GeofenceVehicleState" ADD CONSTRAINT "GeofenceVehicleState_organizationId_fkey"
  FOREIGN KEY ("organizationId") REFERENCES "Organization"("id")
  ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "GestorDeEvento" DROP CONSTRAINT IF EXISTS "GestorDeEvento_createdById_fkey";
ALTER TABLE "GestorDeEvento" ADD CONSTRAINT "GestorDeEvento_createdById_fkey"
  FOREIGN KEY ("createdById") REFERENCES "User"("id")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "GestorDeEventoVehicle" DROP CONSTRAINT IF EXISTS "GestorDeEventoVehicle_gestorDeEventoId_fkey";
ALTER TABLE "GestorDeEventoVehicle" ADD CONSTRAINT "GestorDeEventoVehicle_gestorDeEventoId_fkey"
  FOREIGN KEY ("gestorDeEventoId") REFERENCES "GestorDeEvento"("id")
  ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "GestorDeEventoVehicle" DROP CONSTRAINT IF EXISTS "GestorDeEventoVehicle_vehicleId_fkey";
ALTER TABLE "GestorDeEventoVehicle" ADD CONSTRAINT "GestorDeEventoVehicle_vehicleId_fkey"
  FOREIGN KEY ("vehicleId") REFERENCES "Vehicle"("id")
  ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "GpsMeasurement" DROP CONSTRAINT IF EXISTS "GpsMeasurement_sessionId_fkey";
ALTER TABLE "GpsMeasurement" ADD CONSTRAINT "GpsMeasurement_sessionId_fkey"
  FOREIGN KEY ("sessionId") REFERENCES "Session"("id")
  ON DELETE CASCADE ON UPDATE NO ACTION;

ALTER TABLE "GpsMeasurement" DROP CONSTRAINT IF EXISTS "GpsMeasurement_organizationId_fkey";
ALTER TABLE "GpsMeasurement" ADD CONSTRAINT "GpsMeasurement_organizationId_fkey"
  FOREIGN KEY ("organizationId") REFERENCES "Organization"("id")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "InformeGenerado" DROP CONSTRAINT IF EXISTS "InformeGenerado_ejecucionEventoId_fkey";
ALTER TABLE "InformeGenerado" ADD CONSTRAINT "InformeGenerado_ejecucionEventoId_fkey"
  FOREIGN KEY ("ejecucionEventoId") REFERENCES "EjecucionEvento"("id")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "InformeGenerado" DROP CONSTRAINT IF EXISTS "InformeGenerado_sessionId_fkey";
ALTER TABLE "InformeGenerado" ADD CONSTRAINT "InformeGenerado_sessionId_fkey"
  FOREIGN KEY ("sessionId") REFERENCES "Session"("id")
  ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "InformeGenerado" DROP CONSTRAINT IF EXISTS "InformeGenerado_sugerenciaIAId_fkey";
ALTER TABLE "InformeGenerado" ADD CONSTRAINT "InformeGenerado_sugerenciaIAId_fkey"
  FOREIGN KEY ("sugerenciaIAId") REFERENCES "SugerenciaIA"("id")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "InformeGenerado" DROP CONSTRAINT IF EXISTS "InformeGenerado_userId_fkey";
ALTER TABLE "InformeGenerado" ADD CONSTRAINT "InformeGenerado_userId_fkey"
  FOREIGN KEY ("userId") REFERENCES "User"("id")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "InformeGenerado" DROP CONSTRAINT IF EXISTS "InformeGenerado_vehicleId_fkey";
ALTER TABLE "InformeGenerado" ADD CONSTRAINT "InformeGenerado_vehicleId_fkey"
  FOREIGN KEY ("vehicleId") REFERENCES "Vehicle"("id")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "IngestionJob" DROP CONSTRAINT IF EXISTS "IngestionJob_organizationId_fkey";
ALTER TABLE "IngestionJob" ADD CONSTRAINT "IngestionJob_organizationId_fkey"
  FOREIGN KEY ("organizationId") REFERENCES "Organization"("id")
  ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "IngestionJob" DROP CONSTRAINT IF EXISTS "IngestionJob_vehicleId_fkey";
ALTER TABLE "IngestionJob" ADD CONSTRAINT "IngestionJob_vehicleId_fkey"
  FOREIGN KEY ("vehicleId") REFERENCES "Vehicle"("id")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "KnowledgeDocument" DROP CONSTRAINT IF EXISTS "KnowledgeDocument_organizationId_fkey";
ALTER TABLE "KnowledgeDocument" ADD CONSTRAINT "KnowledgeDocument_organizationId_fkey"
  FOREIGN KEY ("organizationId") REFERENCES "Organization"("id")
  ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "Lens" DROP CONSTRAINT IF EXISTS "Lens_organizationId_fkey";
ALTER TABLE "Lens" ADD CONSTRAINT "Lens_organizationId_fkey"
  FOREIGN KEY ("organizationId") REFERENCES "Organization"("id")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "LogAuditoria" DROP CONSTRAINT IF EXISTS "LogAuditoria_userId_fkey";
ALTER TABLE "LogAuditoria" ADD CONSTRAINT "LogAuditoria_userId_fkey"
  FOREIGN KEY ("userId") REFERENCES "User"("id")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "MaintenanceRecord" DROP CONSTRAINT IF EXISTS "MaintenanceRecord_userId_fkey";
ALTER TABLE "MaintenanceRecord" ADD CONSTRAINT "MaintenanceRecord_userId_fkey"
  FOREIGN KEY ("userId") REFERENCES "User"("id")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "MaintenanceRecord" DROP CONSTRAINT IF EXISTS "MaintenanceRecord_vehicleId_fkey";
ALTER TABLE "MaintenanceRecord" ADD CONSTRAINT "MaintenanceRecord_vehicleId_fkey"
  FOREIGN KEY ("vehicleId") REFERENCES "Vehicle"("id")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "MaintenanceSchedule" DROP CONSTRAINT IF EXISTS "MaintenanceSchedule_vehicleId_fkey";
ALTER TABLE "MaintenanceSchedule" ADD CONSTRAINT "MaintenanceSchedule_vehicleId_fkey"
  FOREIGN KEY ("vehicleId") REFERENCES "Vehicle"("id")
  ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "MissingFileAlert" DROP CONSTRAINT IF EXISTS "MissingFileAlert_organizationId_fkey";
ALTER TABLE "MissingFileAlert" ADD CONSTRAINT "MissingFileAlert_organizationId_fkey"
  FOREIGN KEY ("organizationId") REFERENCES "Organization"("id")
  ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "MissingFileAlert" DROP CONSTRAINT IF EXISTS "MissingFileAlert_resolvedBy_fkey";
ALTER TABLE "MissingFileAlert" ADD CONSTRAINT "MissingFileAlert_resolvedBy_fkey"
  FOREIGN KEY ("resolvedBy") REFERENCES "User"("id")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "MissingFileAlert" DROP CONSTRAINT IF EXISTS "MissingFileAlert_vehicleId_fkey";
ALTER TABLE "MissingFileAlert" ADD CONSTRAINT "MissingFileAlert_vehicleId_fkey"
  FOREIGN KEY ("vehicleId") REFERENCES "Vehicle"("id")
  ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "Notification" DROP CONSTRAINT IF EXISTS "Notification_userId_fkey";
ALTER TABLE "Notification" ADD CONSTRAINT "Notification_userId_fkey"
  FOREIGN KEY ("userId") REFERENCES "User"("id")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "observability_settings" DROP CONSTRAINT IF EXISTS "observability_settings_organizationId_fkey";
ALTER TABLE "observability_settings" ADD CONSTRAINT "observability_settings_organizationId_fkey"
  FOREIGN KEY ("organizationId") REFERENCES "Organization"("id")
  ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "OrganizationConfig" DROP CONSTRAINT IF EXISTS "OrganizationConfig_organizationId_fkey";
ALTER TABLE "OrganizationConfig" ADD CONSTRAINT "OrganizationConfig_organizationId_fkey"
  FOREIGN KEY ("organizationId") REFERENCES "Organization"("id")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "Park" DROP CONSTRAINT IF EXISTS "Park_organizationId_fkey";
ALTER TABLE "Park" ADD CONSTRAINT "Park_organizationId_fkey"
  FOREIGN KEY ("organizationId") REFERENCES "Organization"("id")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "ParkKPI" DROP CONSTRAINT IF EXISTS "ParkKPI_parkId_fkey";
ALTER TABLE "ParkKPI" ADD CONSTRAINT "ParkKPI_parkId_fkey"
  FOREIGN KEY ("parkId") REFERENCES "Park"("id")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "ProcessingEvent" DROP CONSTRAINT IF EXISTS "ProcessingEvent_organizationId_fkey";
ALTER TABLE "ProcessingEvent" ADD CONSTRAINT "ProcessingEvent_organizationId_fkey"
  FOREIGN KEY ("organizationId") REFERENCES "Organization"("id")
  ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "ProcessingEvent" DROP CONSTRAINT IF EXISTS "ProcessingEvent_vehicleId_fkey";
ALTER TABLE "ProcessingEvent" ADD CONSTRAINT "ProcessingEvent_vehicleId_fkey"
  FOREIGN KEY ("vehicleId") REFERENCES "Vehicle"("id")
  ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "ProcessingLog" DROP CONSTRAINT IF EXISTS "ProcessingLog_sessionId_fkey";
ALTER TABLE "ProcessingLog" ADD CONSTRAINT "ProcessingLog_sessionId_fkey"
  FOREIGN KEY ("sessionId") REFERENCES "Session"("id")
  ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "RealtimePosition" DROP CONSTRAINT IF EXISTS "RealtimePosition_vehicleId_fkey";
ALTER TABLE "RealtimePosition" ADD CONSTRAINT "RealtimePosition_vehicleId_fkey"
  FOREIGN KEY ("vehicleId") REFERENCES "Vehicle"("id")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "Report" DROP CONSTRAINT IF EXISTS "Report_organizationId_fkey";
ALTER TABLE "Report" ADD CONSTRAINT "Report_organizationId_fkey"
  FOREIGN KEY ("organizationId") REFERENCES "Organization"("id")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "Report" DROP CONSTRAINT IF EXISTS "Report_requestedById_fkey";
ALTER TABLE "Report" ADD CONSTRAINT "Report_requestedById_fkey"
  FOREIGN KEY ("requestedById") REFERENCES "User"("id")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "RotativoMeasurement" DROP CONSTRAINT IF EXISTS "RotativoMeasurement_organizationId_fkey";
ALTER TABLE "RotativoMeasurement" ADD CONSTRAINT "RotativoMeasurement_organizationId_fkey"
  FOREIGN KEY ("organizationId") REFERENCES "Organization"("id")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "ScheduledReport" DROP CONSTRAINT IF EXISTS "ScheduledReport_organizationId_fkey";
ALTER TABLE "ScheduledReport" ADD CONSTRAINT "ScheduledReport_organizationId_fkey"
  FOREIGN KEY ("organizationId") REFERENCES "Organization"("id")
  ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "Session" DROP CONSTRAINT IF EXISTS "Session_conductorId_fkey";
ALTER TABLE "Session" ADD CONSTRAINT "Session_conductorId_fkey"
  FOREIGN KEY ("conductorId") REFERENCES "conductores"("id")
  ON DELETE RESTRICT ON UPDATE NO ACTION;

ALTER TABLE "Session" DROP CONSTRAINT IF EXISTS "Session_organizationId_fkey";
ALTER TABLE "Session" ADD CONSTRAINT "Session_organizationId_fkey"
  FOREIGN KEY ("organizationId") REFERENCES "Organization"("id")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "Session" DROP CONSTRAINT IF EXISTS "Session_parkId_fkey";
ALTER TABLE "Session" ADD CONSTRAINT "Session_parkId_fkey"
  FOREIGN KEY ("parkId") REFERENCES "Park"("id")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "Session" DROP CONSTRAINT IF EXISTS "Session_userId_fkey";
ALTER TABLE "Session" ADD CONSTRAINT "Session_userId_fkey"
  FOREIGN KEY ("userId") REFERENCES "User"("id")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "Session" DROP CONSTRAINT IF EXISTS "Session_vehicleId_fkey";
ALTER TABLE "Session" ADD CONSTRAINT "Session_vehicleId_fkey"
  FOREIGN KEY ("vehicleId") REFERENCES "Vehicle"("id")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "Session" DROP CONSTRAINT IF EXISTS "Session_zoneId_fkey";
ALTER TABLE "Session" ADD CONSTRAINT "Session_zoneId_fkey"
  FOREIGN KEY ("zoneId") REFERENCES "Zone"("id")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "session_evaluations" DROP CONSTRAINT IF EXISTS "session_evaluations_trainingSessionId_fkey";
ALTER TABLE "session_evaluations" ADD CONSTRAINT "session_evaluations_trainingSessionId_fkey"
  FOREIGN KEY ("trainingSessionId") REFERENCES "training_sessions"("id")
  ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "SessionProcessingReport" DROP CONSTRAINT IF EXISTS "SessionProcessingReport_sessionId_fkey";
ALTER TABLE "SessionProcessingReport" ADD CONSTRAINT "SessionProcessingReport_sessionId_fkey"
  FOREIGN KEY ("sessionId") REFERENCES "Session"("id")
  ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "SessionUploadLog" DROP CONSTRAINT IF EXISTS "SessionUploadLog_sessionId_fkey";
ALTER TABLE "SessionUploadLog" ADD CONSTRAINT "SessionUploadLog_sessionId_fkey"
  FOREIGN KEY ("sessionId") REFERENCES "Session"("id")
  ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "SessionUploadLog" DROP CONSTRAINT IF EXISTS "SessionUploadLog_userId_fkey";
ALTER TABLE "SessionUploadLog" ADD CONSTRAINT "SessionUploadLog_userId_fkey"
  FOREIGN KEY ("userId") REFERENCES "User"("id")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "speed_violations" DROP CONSTRAINT IF EXISTS "speed_violations_organizationId_fkey";
ALTER TABLE "speed_violations" ADD CONSTRAINT "speed_violations_organizationId_fkey"
  FOREIGN KEY ("organizationId") REFERENCES "Organization"("id")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "speed_violations" DROP CONSTRAINT IF EXISTS "speed_violations_sessionId_fkey";
ALTER TABLE "speed_violations" ADD CONSTRAINT "speed_violations_sessionId_fkey"
  FOREIGN KEY ("sessionId") REFERENCES "Session"("id")
  ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "speed_violations" DROP CONSTRAINT IF EXISTS "speed_violations_vehicleId_fkey";
ALTER TABLE "speed_violations" ADD CONSTRAINT "speed_violations_vehicleId_fkey"
  FOREIGN KEY ("vehicleId") REFERENCES "Vehicle"("id")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "StabilityMeasurement" DROP CONSTRAINT IF EXISTS "StabilityMeasurement_sessionId_fkey";
ALTER TABLE "StabilityMeasurement" ADD CONSTRAINT "StabilityMeasurement_sessionId_fkey"
  FOREIGN KEY ("sessionId") REFERENCES "Session"("id")
  ON DELETE CASCADE ON UPDATE NO ACTION;

ALTER TABLE "StabilityMeasurement" DROP CONSTRAINT IF EXISTS "StabilityMeasurement_organizationId_fkey";
ALTER TABLE "StabilityMeasurement" ADD CONSTRAINT "StabilityMeasurement_organizationId_fkey"
  FOREIGN KEY ("organizationId") REFERENCES "Organization"("id")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "SugerenciaIA" DROP CONSTRAINT IF EXISTS "SugerenciaIA_sessionId_fkey";
ALTER TABLE "SugerenciaIA" ADD CONSTRAINT "SugerenciaIA_sessionId_fkey"
  FOREIGN KEY ("sessionId") REFERENCES "Session"("id")
  ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "SugerenciaIA" DROP CONSTRAINT IF EXISTS "SugerenciaIA_vehicleId_fkey";
ALTER TABLE "SugerenciaIA" ADD CONSTRAINT "SugerenciaIA_vehicleId_fkey"
  FOREIGN KEY ("vehicleId") REFERENCES "Vehicle"("id")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "TrainingAuditLog" DROP CONSTRAINT IF EXISTS "TrainingAuditLog_organizationId_fkey";
ALTER TABLE "TrainingAuditLog" ADD CONSTRAINT "TrainingAuditLog_organizationId_fkey"
  FOREIGN KEY ("organizationId") REFERENCES "Organization"("id")
  ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "training_evaluation_rules" DROP CONSTRAINT IF EXISTS "training_evaluation_rules_organizationId_fkey";
ALTER TABLE "training_evaluation_rules" ADD CONSTRAINT "training_evaluation_rules_organizationId_fkey"
  FOREIGN KEY ("organizationId") REFERENCES "Organization"("id")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "training_evaluation_rules" DROP CONSTRAINT IF EXISTS "training_evaluation_rules_routeId_fkey";
ALTER TABLE "training_evaluation_rules" ADD CONSTRAINT "training_evaluation_rules_routeId_fkey"
  FOREIGN KEY ("routeId") REFERENCES "TrainingRoute"("id")
  ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "TrainingExamConfig" DROP CONSTRAINT IF EXISTS "TrainingExamConfig_organizationId_fkey";
ALTER TABLE "TrainingExamConfig" ADD CONSTRAINT "TrainingExamConfig_organizationId_fkey"
  FOREIGN KEY ("organizationId") REFERENCES "Organization"("id")
  ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "TrainingExamConfig" DROP CONSTRAINT IF EXISTS "TrainingExamConfig_trainingRouteId_fkey";
ALTER TABLE "TrainingExamConfig" ADD CONSTRAINT "TrainingExamConfig_trainingRouteId_fkey"
  FOREIGN KEY ("trainingRouteId") REFERENCES "TrainingRoute"("id")
  ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "TrainingKiosk" DROP CONSTRAINT IF EXISTS "TrainingKiosk_organizationId_fkey";
ALTER TABLE "TrainingKiosk" ADD CONSTRAINT "TrainingKiosk_organizationId_fkey"
  FOREIGN KEY ("organizationId") REFERENCES "Organization"("id")
  ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "TrainingRfidCard" DROP CONSTRAINT IF EXISTS "TrainingRfidCard_trainingUserId_fkey";
ALTER TABLE "TrainingRfidCard" ADD CONSTRAINT "TrainingRfidCard_trainingUserId_fkey"
  FOREIGN KEY ("trainingUserId") REFERENCES "TrainingUser"("id")
  ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "TrainingRoute" DROP CONSTRAINT IF EXISTS "TrainingRoute_organizationId_fkey";
ALTER TABLE "TrainingRoute" ADD CONSTRAINT "TrainingRoute_organizationId_fkey"
  FOREIGN KEY ("organizationId") REFERENCES "Organization"("id")
  ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "training_sessions" DROP CONSTRAINT IF EXISTS "training_sessions_sessionId_fkey";
ALTER TABLE "training_sessions" ADD CONSTRAINT "training_sessions_sessionId_fkey"
  FOREIGN KEY ("sessionId") REFERENCES "Session"("id")
  ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "training_sessions" DROP CONSTRAINT IF EXISTS "training_sessions_routeId_fkey";
ALTER TABLE "training_sessions" ADD CONSTRAINT "training_sessions_routeId_fkey"
  FOREIGN KEY ("routeId") REFERENCES "TrainingRoute"("id")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "training_sessions" DROP CONSTRAINT IF EXISTS "training_sessions_organizationId_fkey";
ALTER TABLE "training_sessions" ADD CONSTRAINT "training_sessions_organizationId_fkey"
  FOREIGN KEY ("organizationId") REFERENCES "Organization"("id")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "training_upload_logs" DROP CONSTRAINT IF EXISTS "training_upload_logs_sessionId_fkey";
ALTER TABLE "training_upload_logs" ADD CONSTRAINT "training_upload_logs_sessionId_fkey"
  FOREIGN KEY ("sessionId") REFERENCES "Session"("id")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "training_upload_logs" DROP CONSTRAINT IF EXISTS "training_upload_logs_organizationId_fkey";
ALTER TABLE "training_upload_logs" ADD CONSTRAINT "training_upload_logs_organizationId_fkey"
  FOREIGN KEY ("organizationId") REFERENCES "Organization"("id")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "training_upload_logs" DROP CONSTRAINT IF EXISTS "training_upload_logs_uploadedBy_fkey";
ALTER TABLE "training_upload_logs" ADD CONSTRAINT "training_upload_logs_uploadedBy_fkey"
  FOREIGN KEY ("uploadedBy") REFERENCES "TrainingUser"("id")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "TrainingUser" DROP CONSTRAINT IF EXISTS "TrainingUser_organizationId_fkey";
ALTER TABLE "TrainingUser" ADD CONSTRAINT "TrainingUser_organizationId_fkey"
  FOREIGN KEY ("organizationId") REFERENCES "Organization"("id")
  ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "User" DROP CONSTRAINT IF EXISTS "User_organizationId_fkey";
ALTER TABLE "User" ADD CONSTRAINT "User_organizationId_fkey"
  FOREIGN KEY ("organizationId") REFERENCES "Organization"("id")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "UserConfig" DROP CONSTRAINT IF EXISTS "UserConfig_userId_fkey";
ALTER TABLE "UserConfig" ADD CONSTRAINT "UserConfig_userId_fkey"
  FOREIGN KEY ("userId") REFERENCES "User"("id")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "Vehicle" DROP CONSTRAINT IF EXISTS "Vehicle_organizationId_fkey";
ALTER TABLE "Vehicle" ADD CONSTRAINT "Vehicle_organizationId_fkey"
  FOREIGN KEY ("organizationId") REFERENCES "Organization"("id")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "Vehicle" DROP CONSTRAINT IF EXISTS "Vehicle_parkId_fkey";
ALTER TABLE "Vehicle" ADD CONSTRAINT "Vehicle_parkId_fkey"
  FOREIGN KEY ("parkId") REFERENCES "Park"("id")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "Vehicle" DROP CONSTRAINT IF EXISTS "Vehicle_userId_fkey";
ALTER TABLE "Vehicle" ADD CONSTRAINT "Vehicle_userId_fkey"
  FOREIGN KEY ("userId") REFERENCES "User"("id")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "VehicleConfiguration" DROP CONSTRAINT IF EXISTS "VehicleConfiguration_vehicleId_fkey";
ALTER TABLE "VehicleConfiguration" ADD CONSTRAINT "VehicleConfiguration_vehicleId_fkey"
  FOREIGN KEY ("vehicleId") REFERENCES "Vehicle"("id")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "VehicleKPI" DROP CONSTRAINT IF EXISTS "VehicleKPI_vehicleId_fkey";
ALTER TABLE "VehicleKPI" ADD CONSTRAINT "VehicleKPI_vehicleId_fkey"
  FOREIGN KEY ("vehicleId") REFERENCES "Vehicle"("id")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "Zone" DROP CONSTRAINT IF EXISTS "Zone_organizationId_fkey";
ALTER TABLE "Zone" ADD CONSTRAINT "Zone_organizationId_fkey"
  FOREIGN KEY ("organizationId") REFERENCES "Organization"("id")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "Zone" DROP CONSTRAINT IF EXISTS "Zone_parkId_fkey";
ALTER TABLE "Zone" ADD CONSTRAINT "Zone_parkId_fkey"
  FOREIGN KEY ("parkId") REFERENCES "Park"("id")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "ZoneAudit" DROP CONSTRAINT IF EXISTS "ZoneAudit_userId_fkey";
ALTER TABLE "ZoneAudit" ADD CONSTRAINT "ZoneAudit_userId_fkey"
  FOREIGN KEY ("userId") REFERENCES "User"("id")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "ZoneAudit" DROP CONSTRAINT IF EXISTS "ZoneAudit_zoneId_fkey";
ALTER TABLE "ZoneAudit" ADD CONSTRAINT "ZoneAudit_zoneId_fkey"
  FOREIGN KEY ("zoneId") REFERENCES "Zone"("id")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "case_studies" DROP CONSTRAINT IF EXISTS "case_studies_created_by_fkey";
ALTER TABLE "case_studies" ADD CONSTRAINT "case_studies_created_by_fkey"
  FOREIGN KEY ("created_by") REFERENCES "User"("id")
  ON DELETE RESTRICT ON UPDATE NO ACTION;

ALTER TABLE "case_studies" DROP CONSTRAINT IF EXISTS "case_studies_organization_id_fkey";
ALTER TABLE "case_studies" ADD CONSTRAINT "case_studies_organization_id_fkey"
  FOREIGN KEY ("organization_id") REFERENCES "Organization"("id")
  ON DELETE CASCADE ON UPDATE NO ACTION;

ALTER TABLE "case_studies" DROP CONSTRAINT IF EXISTS "case_studies_session_id_fkey";
ALTER TABLE "case_studies" ADD CONSTRAINT "case_studies_session_id_fkey"
  FOREIGN KEY ("session_id") REFERENCES "Session"("id")
  ON DELETE CASCADE ON UPDATE NO ACTION;

ALTER TABLE "daily_kpi" DROP CONSTRAINT IF EXISTS "daily_kpi_organizationId_fkey";
ALTER TABLE "daily_kpi" ADD CONSTRAINT "daily_kpi_organizationId_fkey"
  FOREIGN KEY ("organizationId") REFERENCES "Organization"("id")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "daily_kpi" DROP CONSTRAINT IF EXISTS "daily_kpi_vehicleId_fkey";
ALTER TABLE "daily_kpi" ADD CONSTRAINT "daily_kpi_vehicleId_fkey"
  FOREIGN KEY ("vehicleId") REFERENCES "Vehicle"("id")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "evaluations" DROP CONSTRAINT IF EXISTS "evaluations_exercise_id_fkey";
ALTER TABLE "evaluations" ADD CONSTRAINT "evaluations_exercise_id_fkey"
  FOREIGN KEY ("exercise_id") REFERENCES "conductor_exercises"("id")
  ON DELETE RESTRICT ON UPDATE NO ACTION;

ALTER TABLE "evaluations" DROP CONSTRAINT IF EXISTS "evaluations_instructor_id_fkey";
ALTER TABLE "evaluations" ADD CONSTRAINT "evaluations_instructor_id_fkey"
  FOREIGN KEY ("instructor_id") REFERENCES "User"("id")
  ON DELETE RESTRICT ON UPDATE NO ACTION;

ALTER TABLE "evaluations" DROP CONSTRAINT IF EXISTS "evaluations_organization_id_fkey";
ALTER TABLE "evaluations" ADD CONSTRAINT "evaluations_organization_id_fkey"
  FOREIGN KEY ("organization_id") REFERENCES "Organization"("id")
  ON DELETE CASCADE ON UPDATE NO ACTION;

ALTER TABLE "evaluations" DROP CONSTRAINT IF EXISTS "evaluations_session_id_fkey";
ALTER TABLE "evaluations" ADD CONSTRAINT "evaluations_session_id_fkey"
  FOREIGN KEY ("session_id") REFERENCES "Session"("id")
  ON DELETE CASCADE ON UPDATE NO ACTION;

ALTER TABLE "processing_log" DROP CONSTRAINT IF EXISTS "processing_log_session_id_fkey";
ALTER TABLE "processing_log" ADD CONSTRAINT "processing_log_session_id_fkey"
  FOREIGN KEY ("session_id") REFERENCES "Session"("id")
  ON DELETE CASCADE ON UPDATE NO ACTION;

COMMIT;

-- Expected: 121 FK constraints
-- Verify with:
-- SELECT count(*) FROM information_schema.table_constraints WHERE constraint_type = 'FOREIGN KEY';
