-- Migración para sincronizar producción/test con el esquema local
-- Idempotente: segura para ejecutar en dobacksoft_prod_1 (test) y producción real
-- Basada en la comparación exhaustiva dobacksoft vs dobacksoft_prod_1

-- =============================================================================
-- 1. speed_violations: añadir columnas que tiene local y faltan en producción
-- =============================================================================
DO $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema='public' AND table_name='speed_violations' AND column_name='confirmationStatus') THEN
        ALTER TABLE speed_violations ADD COLUMN "confirmationStatus" VARCHAR(20);
    END IF;
    IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema='public' AND table_name='speed_violations' AND column_name='gpsFix') THEN
        ALTER TABLE speed_violations ADD COLUMN "gpsFix" VARCHAR(10);
    END IF;
    IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema='public' AND table_name='speed_violations' AND column_name='gpsHdop') THEN
        ALTER TABLE speed_violations ADD COLUMN "gpsHdop" DOUBLE PRECISION;
    END IF;
    IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema='public' AND table_name='speed_violations' AND column_name='gpsNumSats') THEN
        ALTER TABLE speed_violations ADD COLUMN "gpsNumSats" INTEGER;
    END IF;
    IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema='public' AND table_name='speed_violations' AND column_name='gpsQuality') THEN
        ALTER TABLE speed_violations ADD COLUMN "gpsQuality" VARCHAR(10);
    END IF;
    IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema='public' AND table_name='speed_violations' AND column_name='matchDistance') THEN
        ALTER TABLE speed_violations ADD COLUMN "matchDistance" DOUBLE PRECISION;
    END IF;
    IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema='public' AND table_name='speed_violations' AND column_name='matchType') THEN
        ALTER TABLE speed_violations ADD COLUMN "matchType" VARCHAR(20);
    END IF;
    IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema='public' AND table_name='speed_violations' AND column_name='reasonCodes') THEN
        ALTER TABLE speed_violations ADD COLUMN "reasonCodes" JSONB;
    END IF;
    IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema='public' AND table_name='speed_violations' AND column_name='speedQuality') THEN
        ALTER TABLE speed_violations ADD COLUMN "speedQuality" VARCHAR(10);
    END IF;
    IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema='public' AND table_name='speed_violations' AND column_name='valhallaRoadClass') THEN
        ALTER TABLE speed_violations ADD COLUMN "valhallaRoadClass" TEXT;
    END IF;
END $$;

-- reviewStatus: si es TEXT, cambiar a VARCHAR(20)
DO $$
BEGIN
    IF EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema='public' AND table_name='speed_violations' AND column_name='reviewStatus' AND data_type='text') THEN
        ALTER TABLE speed_violations ALTER COLUMN "reviewStatus" TYPE VARCHAR(20);
    END IF;
END $$;

-- segmentId: el schema actual no lo usa; opcional eliminarlo (dejar comentado para no perder datos)
-- DO $$ BEGIN IF EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema='public' AND table_name='speed_violations' AND column_name='segmentId') THEN ALTER TABLE speed_violations DROP COLUMN "segmentId"; END IF; END $$;

-- =============================================================================
-- 2. TrainingKiosk.id: añadir default gen_random_uuid() si no existe
-- =============================================================================
DO $$
BEGIN
    IF EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema='public' AND table_name='TrainingKiosk' AND column_name='id') THEN
        ALTER TABLE "TrainingKiosk" ALTER COLUMN "id" SET DEFAULT gen_random_uuid();
    END IF;
END $$;

-- =============================================================================
-- 3. TrainingExamConfig.id: añadir default gen_random_uuid() si no existe
-- =============================================================================
DO $$
BEGIN
    IF EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema='public' AND table_name='TrainingExamConfig' AND column_name='id') THEN
        ALTER TABLE "TrainingExamConfig" ALTER COLUMN "id" SET DEFAULT gen_random_uuid();
    END IF;
END $$;

-- =============================================================================
-- 4. Renombrar constraints de student_* a conductor_* (si existen los antiguos)
-- =============================================================================
DO $$
BEGIN
    IF EXISTS (SELECT 1 FROM information_schema.table_constraints WHERE constraint_schema='public' AND constraint_name='student_badges_pkey' AND table_name='conductor_badges') THEN
        ALTER TABLE conductor_badges RENAME CONSTRAINT student_badges_pkey TO conductor_badges_pkey;
    END IF;
END $$;
DO $$
BEGIN
    IF EXISTS (SELECT 1 FROM information_schema.table_constraints WHERE constraint_schema='public' AND constraint_name='student_exercises_pkey' AND table_name='conductor_exercises') THEN
        ALTER TABLE conductor_exercises RENAME CONSTRAINT student_exercises_pkey TO conductor_exercises_pkey;
    END IF;
END $$;
DO $$
BEGIN
    IF EXISTS (SELECT 1 FROM information_schema.table_constraints WHERE constraint_schema='public' AND constraint_name='student_progress_pkey' AND table_name='conductor_progress') THEN
        ALTER TABLE conductor_progress RENAME CONSTRAINT student_progress_pkey TO conductor_progress_pkey;
    END IF;
END $$;
DO $$
BEGIN
    IF EXISTS (SELECT 1 FROM information_schema.table_constraints WHERE constraint_schema='public' AND constraint_name='students_pkey' AND table_name='conductores') THEN
        ALTER TABLE conductores RENAME CONSTRAINT students_pkey TO conductores_pkey;
    END IF;
END $$;

-- =============================================================================
-- 5. Renombrar índices de student_* a conductor_* (si existen los antiguos)
-- =============================================================================
DO $$
BEGIN
    IF EXISTS (SELECT 1 FROM pg_indexes WHERE schemaname='public' AND indexname='idx_student_badges_code') THEN
        ALTER INDEX idx_student_badges_code RENAME TO idx_conductor_badges_code;
    END IF;
END $$;
DO $$
BEGIN
    IF EXISTS (SELECT 1 FROM pg_indexes WHERE schemaname='public' AND indexname='idx_student_progress_score') THEN
        ALTER INDEX idx_student_progress_score RENAME TO idx_conductor_progress_score;
    END IF;
END $$;

-- =============================================================================
-- 6. Índices FK: crear los que falten (local los tiene vía 20260210170000)
--    Producción puede tener nombres distintos; estos son idempotentes
-- =============================================================================
CREATE INDEX IF NOT EXISTS "idx_AccionDisparada_ejecucionId" ON "AccionDisparada" ("ejecucionId");
CREATE INDEX IF NOT EXISTS "idx_ArchivoSubido_sessionId" ON "ArchivoSubido" ("sessionId");
CREATE INDEX IF NOT EXISTS "idx_ArchivoSubido_vehiculoId" ON "ArchivoSubido" ("vehiculoId");
CREATE INDEX IF NOT EXISTS "idx_DailyProcessingReport_organizationId" ON "DailyProcessingReport" ("organizationId");
CREATE INDEX IF NOT EXISTS "idx_EjecucionEvento_eventId" ON "EjecucionEvento" ("eventId");
CREATE INDEX IF NOT EXISTS "idx_EjecucionEvento_sessionId" ON "EjecucionEvento" ("sessionId");
CREATE INDEX IF NOT EXISTS "idx_EjecucionEvento_vehicleId" ON "EjecucionEvento" ("vehicleId");
CREATE INDEX IF NOT EXISTS "idx_Event_parkId" ON "Event" ("parkId");
CREATE INDEX IF NOT EXISTS "idx_Event_zoneId" ON "Event" ("zoneId");
CREATE INDEX IF NOT EXISTS "idx_EventCondition_eventId" ON "EventCondition" ("eventId");
CREATE INDEX IF NOT EXISTS "idx_EventoVariableVisible_eventoId" ON "EventoVariableVisible" ("eventoId");
CREATE INDEX IF NOT EXISTS "idx_FileState_vehicleId" ON "FileState" ("vehicleId");
CREATE INDEX IF NOT EXISTS "idx_GeofenceRule_organizationId" ON "GeofenceRule" ("organizationId");
CREATE INDEX IF NOT EXISTS "idx_GeofenceRule_parkId" ON "GeofenceRule" ("parkId");
CREATE INDEX IF NOT EXISTS "idx_GeofenceRule_zoneId" ON "GeofenceRule" ("zoneId");
CREATE INDEX IF NOT EXISTS "idx_GeofenceVehicleState_geofenceId" ON "GeofenceVehicleState" ("geofenceId");
CREATE INDEX IF NOT EXISTS "idx_GestorDeEvento_createdById" ON "GestorDeEvento" ("createdById");
CREATE INDEX IF NOT EXISTS "idx_GestorDeEvento_organizationId" ON "GestorDeEvento" ("organizationId");
CREATE INDEX IF NOT EXISTS "idx_InformeGenerado_ejecucionEventoId" ON "InformeGenerado" ("ejecucionEventoId");
CREATE INDEX IF NOT EXISTS "idx_InformeGenerado_sessionId" ON "InformeGenerado" ("sessionId");
CREATE INDEX IF NOT EXISTS "idx_InformeGenerado_sugerenciaIAId" ON "InformeGenerado" ("sugerenciaIAId");
CREATE INDEX IF NOT EXISTS "idx_InformeGenerado_userId" ON "InformeGenerado" ("userId");
CREATE INDEX IF NOT EXISTS "idx_InformeGenerado_vehicleId" ON "InformeGenerado" ("vehicleId");
CREATE INDEX IF NOT EXISTS "idx_LogAuditoria_userId" ON "LogAuditoria" ("userId");
CREATE INDEX IF NOT EXISTS "idx_MaintenanceRecord_userId" ON "MaintenanceRecord" ("userId");
CREATE INDEX IF NOT EXISTS "idx_MaintenanceRecord_vehicleId" ON "MaintenanceRecord" ("vehicleId");
CREATE INDEX IF NOT EXISTS "idx_MissingFileAlert_resolvedBy" ON "MissingFileAlert" ("resolvedBy");
CREATE INDEX IF NOT EXISTS "idx_Notification_userId" ON "Notification" ("userId");
CREATE INDEX IF NOT EXISTS "idx_Park_organizationId" ON "Park" ("organizationId");
CREATE INDEX IF NOT EXISTS "idx_ParkKPI_parkId" ON "ParkKPI" ("parkId");
CREATE INDEX IF NOT EXISTS "idx_RealtimePosition_vehicleId" ON "RealtimePosition" ("vehicleId");
CREATE INDEX IF NOT EXISTS "idx_Report_requestedById" ON "Report" ("requestedById");
CREATE INDEX IF NOT EXISTS "idx_ScheduledReport_createdBy" ON "ScheduledReport" ("createdBy");
CREATE INDEX IF NOT EXISTS "idx_ScheduledReport_userId" ON "ScheduledReport" ("userId");
CREATE INDEX IF NOT EXISTS "idx_Session_parkId" ON "Session" ("parkId");
CREATE INDEX IF NOT EXISTS "idx_Session_userId" ON "Session" ("userId");
CREATE INDEX IF NOT EXISTS "idx_Session_zoneId" ON "Session" ("zoneId");
CREATE INDEX IF NOT EXISTS "idx_SessionUploadLog_sessionId" ON "SessionUploadLog" ("sessionId");
CREATE INDEX IF NOT EXISTS "idx_SessionUploadLog_userId" ON "SessionUploadLog" ("userId");
CREATE INDEX IF NOT EXISTS "idx_SugerenciaIA_sessionId" ON "SugerenciaIA" ("sessionId");
CREATE INDEX IF NOT EXISTS "idx_SugerenciaIA_vehicleId" ON "SugerenciaIA" ("vehicleId");
CREATE INDEX IF NOT EXISTS "idx_Vehicle_parkId" ON "Vehicle" ("parkId");
CREATE INDEX IF NOT EXISTS "idx_Vehicle_userId" ON "Vehicle" ("userId");
CREATE INDEX IF NOT EXISTS "idx_VehicleKPI_vehicleId" ON "VehicleKPI" ("vehicleId");
CREATE INDEX IF NOT EXISTS "idx_Zone_organizationId" ON "Zone" ("organizationId");
CREATE INDEX IF NOT EXISTS "idx_Zone_parkId" ON "Zone" ("parkId");
CREATE INDEX IF NOT EXISTS "idx_ZoneAudit_userId" ON "ZoneAudit" ("userId");
CREATE INDEX IF NOT EXISTS "idx_ZoneAudit_zoneId" ON "ZoneAudit" ("zoneId");
CREATE INDEX IF NOT EXISTS "idx_stability_events_lensId" ON "stability_events" ("lensId");
-- conductor_exercises.reviewed_by: renombrar si existe idx_student_exercises_reviewed_by, si no crear
DO $$
BEGIN
    IF EXISTS (SELECT 1 FROM pg_indexes WHERE schemaname='public' AND indexname='idx_student_exercises_reviewed_by') THEN
        ALTER INDEX idx_student_exercises_reviewed_by RENAME TO idx_conductor_exercises_reviewed_by;
    ELSIF NOT EXISTS (SELECT 1 FROM pg_indexes WHERE schemaname='public' AND indexname='idx_conductor_exercises_reviewed_by') THEN
        CREATE INDEX idx_conductor_exercises_reviewed_by ON conductor_exercises (reviewed_by);
    END IF;
END $$;
-- Session.conductorId
CREATE INDEX IF NOT EXISTS "idx_session_conductor" ON "Session" ("conductorId");
