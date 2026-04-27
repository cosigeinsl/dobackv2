-- Migración 010: Añadir columna geog (geography) a stability_events
-- Fecha: 2026-01-13
-- Propósito: Habilitar queries PostGIS para clustering de hotspots

-- Añadir columna geog de tipo geography (PostGIS)
ALTER TABLE stability_events 
ADD COLUMN IF NOT EXISTS geog geography(Point, 4326);

-- Poblar la columna geog desde lat/lon existentes
UPDATE stability_events
SET geog = ST_SetSRID(ST_MakePoint(lon, lat), 4326)::geography
WHERE lat IS NOT NULL 
  AND lon IS NOT NULL 
  AND lat != 0 
  AND lon != 0
  AND geog IS NULL;

-- Crear índice espacial GiST para mejorar rendimiento de queries PostGIS
CREATE INDEX IF NOT EXISTS idx_stability_events_geog 
ON stability_events USING GIST (geog);

-- Comentario descriptivo
COMMENT ON COLUMN stability_events.geog IS 'Punto geográfico PostGIS generado desde lat/lon para clustering espacial';

-- Verificación
DO $$
DECLARE
    total_events INTEGER;
    events_with_geog INTEGER;
BEGIN
    SELECT COUNT(*) INTO total_events FROM stability_events;
    SELECT COUNT(*) INTO events_with_geog FROM stability_events WHERE geog IS NOT NULL;
    
    RAISE NOTICE '✅ Migración 010 completada:';
    RAISE NOTICE '   Total eventos: %', total_events;
    RAISE NOTICE '   Eventos con geog: %', events_with_geog;
    RAISE NOTICE '   Eventos sin geog: %', (total_events - events_with_geog);
END $$;
