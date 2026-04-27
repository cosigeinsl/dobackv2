-- 🗺️ Migración: Añadir soporte para Google Roads API
-- Fecha: 2025-11-06
-- Descripción: Añade campos para almacenar datos de Google Roads API (placeId y source)

-- 1. Añadir columna place_id (placeId de Google Roads)
ALTER TABLE speed_limits_cache
ADD COLUMN IF NOT EXISTS place_id VARCHAR(255);

-- 2. Añadir columna source (google, tomtom, osm, default)
ALTER TABLE speed_limits_cache
ADD COLUMN IF NOT EXISTS source VARCHAR(50) DEFAULT 'unknown';

-- 3. Crear índice para place_id (para búsquedas rápidas)
CREATE INDEX IF NOT EXISTS idx_speed_limits_cache_place_id 
ON speed_limits_cache(place_id);

-- 4. Crear índice compuesto para búsquedas geoespaciales optimizadas
CREATE INDEX IF NOT EXISTS idx_speed_limits_cache_lat_lon 
ON speed_limits_cache(lat, lon);

-- 5. Añadir comentarios para documentación
COMMENT ON COLUMN speed_limits_cache.place_id IS 'Place ID de Google Roads API';
COMMENT ON COLUMN speed_limits_cache.source IS 'Origen del límite: google, tomtom, osm, default';

-- 6. Actualizar registros existentes para marcarlos como 'tomtom' si no tienen source
UPDATE speed_limits_cache
SET source = 'tomtom'
WHERE source = 'unknown' OR source IS NULL;

-- 7. Verificar cambios
SELECT 
    column_name, 
    data_type, 
    is_nullable,
    column_default
FROM information_schema.columns
WHERE table_name = 'speed_limits_cache'
AND column_name IN ('place_id', 'source');

-- Resultado esperado:
-- place_id   | varchar(255) | YES | NULL
-- source     | varchar(50)  | YES | 'unknown'

-- 8. Ver estadísticas de uso por fuente
SELECT 
    source,
    COUNT(*) as total,
    AVG(speed_limit) as avg_speed_limit
FROM speed_limits_cache
GROUP BY source
ORDER BY total DESC;

