-- PR-M2.5-3: Deduplicación de eventos de geocerca.
-- Clave única: sessionId + geofenceId + eventType + timestamp (reprocesar sesión no crea duplicados).
-- Si la tabla usa "type" y "timestamp" en lugar de "eventType" y "occurredAt", ejecutar la variante comentada al final.

CREATE UNIQUE INDEX IF NOT EXISTS "geofence_event_dedup_idx"
ON "GeofenceEvent" ("sessionId", "geofenceId", "eventType", "occurredAt")
WHERE "sessionId" IS NOT NULL;

-- Variante si la tabla tiene columnas "type" y "timestamp" en lugar de "eventType" y "occurredAt":
-- DROP INDEX IF EXISTS "geofence_event_dedup_idx";
-- CREATE UNIQUE INDEX IF NOT EXISTS "geofence_event_dedup_idx"
-- ON "GeofenceEvent" ("sessionId", "geofenceId", type, timestamp)
-- WHERE "sessionId" IS NOT NULL;
