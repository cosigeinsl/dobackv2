-- ========================================
-- MIGRACIÓN CRÍTICA: LIMPIEZA BASE DE DATOS
-- ========================================
-- Fecha: 2025-10-22
-- Descripción: Elimina tabla CAN, agrega índices, corrige relaciones
-- ========================================

-- 1. ELIMINAR TABLA CAN (NO HAY DATOS)
DROP TABLE IF EXISTS "CanMeasurement" CASCADE;

-- 2. ELIMINAR TABLA DEBUG
DROP TABLE IF EXISTS "debug_overspeed" CASCADE;

-- 3. AGREGAR ÍNDICES FALTANTES

-- RealtimePosition (queries frecuentes sin índice)
CREATE INDEX IF NOT EXISTS idx_realtimeposition_vehicle_time 
ON "RealtimePosition"("vehicleId", "timestamp" DESC);

CREATE INDEX IF NOT EXISTS idx_realtimeposition_timestamp 
ON "RealtimePosition"("timestamp");

-- 4. ELIMINAR ÍNDICES DUPLICADOS

-- stability_events tiene índices duplicados
DROP INDEX IF EXISTS "stability_events_session_idx";
DROP INDEX IF EXISTS "stability_events_time_idx";
-- Mantener solo: idx_stability_events_session, idx_stability_events_time

-- 5. AGREGAR onDelete CASCADE A RELACIONES CRÍTICAS

-- GeofenceEvent → Geofence
ALTER TABLE "GeofenceEvent" 
DROP CONSTRAINT IF EXISTS "GeofenceEvent_geofenceId_fkey";

ALTER TABLE "GeofenceEvent"
ADD CONSTRAINT "GeofenceEvent_geofenceId_fkey"
FOREIGN KEY ("geofenceId") REFERENCES "Geofence"("id") 
ON DELETE CASCADE ON UPDATE CASCADE;

-- RealtimePosition → Vehicle
ALTER TABLE "RealtimePosition"
DROP CONSTRAINT IF EXISTS "RealtimePosition_vehicleId_fkey";

ALTER TABLE "RealtimePosition"
ADD CONSTRAINT "RealtimePosition_vehicleId_fkey"
FOREIGN KEY ("vehicleId") REFERENCES "Vehicle"("id")
ON DELETE CASCADE ON UPDATE CASCADE;

-- GeofenceVehicleState → Vehicle
ALTER TABLE "GeofenceVehicleState"
DROP CONSTRAINT IF EXISTS "GeofenceVehicleState_vehicleId_fkey";

ALTER TABLE "GeofenceVehicleState"
ADD CONSTRAINT "GeofenceVehicleState_vehicleId_fkey"
FOREIGN KEY ("vehicleId") REFERENCES "Vehicle"("id")
ON DELETE CASCADE ON UPDATE CASCADE;

-- 6. OPTIMIZAR ÍNDICES EXISTENTES

-- Session queries frecuentes por organización + fecha
CREATE INDEX IF NOT EXISTS idx_session_org_date 
ON "Session"("organizationId", "startTime" DESC);

-- Vehicle queries frecuentes por organización + status
CREATE INDEX IF NOT EXISTS idx_vehicle_org_status 
ON "Vehicle"("organizationId", "status", "active");

-- Event queries frecuentes
CREATE INDEX IF NOT EXISTS idx_event_org_type_timestamp
ON "Event"("organizationId", "type", "timestamp" DESC);

-- ========================================
-- FIN MIGRACIÓN
-- ========================================

