-- ✅ CORRECCIÓN P1: Añadir índices faltantes para optimizar queries frecuentes
-- Índices añadidos según auditoría para mejorar performance en queries por organizationId, vehicleId y startTime

-- Índices para Session
CREATE INDEX IF NOT EXISTS "Session_organizationId_idx" ON "Session"("organizationId");
CREATE INDEX IF NOT EXISTS "Session_organizationId_startTime_idx" ON "Session"("organizationId", "startTime");
CREATE INDEX IF NOT EXISTS "Session_vehicleId_startTime_idx" ON "Session"("vehicleId", "startTime");

-- Índice adicional para stability_events (sin sort para queries que no requieren orden descendente)
CREATE INDEX IF NOT EXISTS "idx_stability_events_session_timestamp" ON "stability_events"("session_id", "timestamp");

