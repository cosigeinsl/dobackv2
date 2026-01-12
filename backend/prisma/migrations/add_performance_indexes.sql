-- ========================================
-- ÍNDICES DE OPTIMIZACIÓN DE PERFORMANCE
-- DobackSoft V3 - Auditoría 2026-01-09
-- ========================================

-- ✅ ÍNDICES COMPUESTOS para queries frecuentes
-- Optimizan filtros por organización + timestamp + vehículo

-- Stability Events: organizationId + vehicleId + timestamp
CREATE INDEX IF NOT EXISTS idx_stability_org_vehicle_timestamp 
ON stability_events USING btree (
    (("Session"."organizationId")), 
    (("Session"."vehicleId")), 
    timestamp DESC
) WHERE geog IS NOT NULL;

-- GPS Measurements: sessionId + timestamp (para timeline y análisis temporal)
CREATE INDEX IF NOT EXISTS idx_gps_session_timestamp 
ON "gpsMeasurement" USING btree (
    "sessionId", 
    timestamp ASC
);

-- Speed Violations: organizationId + timestamp (para filtros de velocidad)
CREATE INDEX IF NOT EXISTS idx_speed_violations_org_timestamp 
ON speed_violations USING btree (
    "organizationId", 
    timestamp DESC
);

-- Speed Violations: vehicleId + timestamp (para análisis por vehículo)
CREATE INDEX IF NOT EXISTS idx_speed_violations_vehicle_timestamp 
ON speed_violations USING btree (
    "vehicleId", 
    timestamp DESC
);

-- Sessions: organizationId + vehicleId + startTime
CREATE INDEX IF NOT EXISTS idx_session_org_vehicle_start 
ON "Session" USING btree (
    "organizationId", 
    "vehicleId", 
    "startTime" DESC
);

-- Operational State Segments: sessionId + startTime
CREATE INDEX IF NOT EXISTS idx_operational_segments_session_start 
ON operational_state_segments USING btree (
    "sessionId", 
    "startTime" ASC
);

-- Rotativo Measurements: sessionId + timestamp
CREATE INDEX IF NOT EXISTS idx_rotativo_session_timestamp 
ON "rotativoMeasurement" USING btree (
    "sessionId", 
    timestamp ASC
);

-- ✅ ÍNDICES ESPACIALES optimizados para clustering PostGIS

-- Stability Events: índice GIST para geog (clustering espacial)
CREATE INDEX IF NOT EXISTS idx_stability_geog_gist 
ON stability_events USING GIST (geog) 
WHERE geog IS NOT NULL;

-- Stability Events: índice GIST para geom_3857 (proyección Mercator para clustering)
-- Nota: Requiere columna computed o materialized view
-- Alternativa: crear geom_3857 como columna generada
ALTER TABLE stability_events 
ADD COLUMN IF NOT EXISTS geom_3857 geometry(Point, 3857) 
GENERATED ALWAYS AS (
    CASE 
        WHEN geog IS NOT NULL 
        THEN ST_Transform(geog::geometry, 3857)
        ELSE NULL 
    END
) STORED;

CREATE INDEX IF NOT EXISTS idx_stability_geom_3857_gist 
ON stability_events USING GIST (geom_3857) 
WHERE geom_3857 IS NOT NULL;

-- ✅ ÍNDICES PARCIALES para filtros comunes

-- Stability Events: solo eventos con severidad crítica/grave/moderada
CREATE INDEX IF NOT EXISTS idx_stability_severity_filtered 
ON stability_events (severity, timestamp DESC) 
WHERE severity IN ('CRÍTICA', 'CRITICA', 'GRAVE', 'MODERADA', 'MODERADO', 'G', 'M');

-- Stability Events: solo eventos con rotativo encendido
CREATE INDEX IF NOT EXISTS idx_stability_rotativo_on 
ON stability_events ("rotativoState", timestamp DESC) 
WHERE "rotativoState" IN (1, 2, 5);

-- Speed Violations: solo violaciones graves
CREATE INDEX IF NOT EXISTS idx_speed_violations_grave 
ON speed_violations ("violationType", timestamp DESC) 
WHERE "violationType" = 'grave';

-- ✅ ÍNDICES COVERING para queries que devuelven datos completos

-- Session: índice que incluye las columnas más consultadas
CREATE INDEX IF NOT EXISTS idx_session_covering 
ON "Session" (
    "organizationId", 
    "vehicleId", 
    "startTime" DESC
) INCLUDE (
    id, 
    "endTime", 
    status
);

-- ✅ ESTADÍSTICAS para mejorar el query planner

-- Actualizar estadísticas de las tablas principales
ANALYZE stability_events;
ANALYZE "gpsMeasurement";
ANALYZE speed_violations;
ANALYZE "Session";
ANALYZE operational_state_segments;
ANALYZE "rotativoMeasurement";

-- ========================================
-- NOTAS DE IMPLEMENTACIÓN
-- ========================================

-- Los índices GIST para geog mejoran queries espaciales (ST_DWithin, ST_ClusterDBSCAN)
-- Los índices compuestos optimizan filtros por organización + timestamp
-- Los índices parciales reducen tamaño y mejoran performance para filtros comunes
-- La columna geom_3857 mejora performance de clustering (proyección Mercator)

-- IMPACTO ESTIMADO:
-- - Queries espaciales: 50-70% más rápidas
-- - Filtros por timestamp: 60-80% más rápidos
-- - Clustering PostGIS: 40-60% más rápido
-- - Memory usage: Similar (índices bien dimensionados)

-- TRADE-OFFS:
-- - Espacio en disco: +15-20% (índices adicionales)
-- - INSERT/UPDATE: 5-10% más lentos (mantenimiento de índices)
-- - Beneficio neto: Muy positivo para aplicación read-heavy
