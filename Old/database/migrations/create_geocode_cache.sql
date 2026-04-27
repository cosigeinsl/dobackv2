-- ✅ CACHE DE GEOCODING EN POSTGRESQL
-- Tabla para almacenar direcciones geocodificadas y evitar llamadas repetidas a Nominatim

CREATE TABLE IF NOT EXISTS "GeocodeCache" (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    
    -- Coordenadas (redondeadas a 4 decimales = ~11 metros de precisión)
    latitude DECIMAL(8, 4) NOT NULL,
    longitude DECIMAL(9, 4) NOT NULL,
    
    -- Dirección geocodificada
    address TEXT NOT NULL,
    
    -- Metadata
    provider VARCHAR(50) DEFAULT 'nominatim',
    quality VARCHAR(20), -- 'high', 'medium', 'low'
    
    -- Timestamps
    "createdAt" TIMESTAMP NOT NULL DEFAULT NOW(),
    "updatedAt" TIMESTAMP NOT NULL DEFAULT NOW(),
    
    -- Índice único por coordenadas (para búsqueda rápida)
    CONSTRAINT unique_coordinates UNIQUE (latitude, longitude)
);

-- Índice para búsquedas rápidas por coordenadas
CREATE INDEX IF NOT EXISTS idx_geocode_cache_coords 
ON "GeocodeCache" (latitude, longitude);

-- Índice para limpiar cache antiguo (opcional)
CREATE INDEX IF NOT EXISTS idx_geocode_cache_created 
ON "GeocodeCache" ("createdAt");

-- Comentarios
COMMENT ON TABLE "GeocodeCache" IS 'Cache de direcciones geocodificadas para evitar llamadas repetidas a APIs externas';
COMMENT ON COLUMN "GeocodeCache".latitude IS 'Latitud redondeada a 4 decimales (~11m precisión)';
COMMENT ON COLUMN "GeocodeCache".longitude IS 'Longitud redondeada a 4 decimales (~11m precisión)';
COMMENT ON COLUMN "GeocodeCache".address IS 'Dirección legible (ej: Calle Mayor 123, Madrid)';
COMMENT ON COLUMN "GeocodeCache".quality IS 'Calidad del geocoding: high (calle+número), medium (calle), low (zona)';
