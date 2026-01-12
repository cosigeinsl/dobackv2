-- Migración para añadir soporte PostGIS a geocercas
-- Ejecutar después de instalar extensión PostGIS en PostgreSQL

-- 1. Habilitar extensión PostGIS si no está habilitada
CREATE EXTENSION IF NOT EXISTS postgis;

-- 2. Añadir columnas PostGIS a Park
ALTER TABLE "Park" ADD COLUMN IF NOT EXISTS geometry_postgis GEOMETRY(POLYGON, 4326);

-- 3. Añadir columnas PostGIS a Zone  
ALTER TABLE "Zone" ADD COLUMN IF NOT EXISTS geometry_postgis GEOMETRY(POLYGON, 4326);

-- 4. Crear índices espaciales para performance
CREATE INDEX IF NOT EXISTS idx_park_geometry_postgis ON "Park" USING GIST (geometry_postgis);
CREATE INDEX IF NOT EXISTS idx_zone_geometry_postgis ON "Zone" USING GIST (geometry_postgis);

-- 5. Crear función helper para convertir JSON a PostGIS
CREATE OR REPLACE FUNCTION json_to_postgis_geometry(geo_json JSONB)
RETURNS GEOMETRY AS $$
DECLARE
    geom_type TEXT;
    coords JSONB;
    center_lon DOUBLE PRECISION;
    center_lat DOUBLE PRECISION;
    radius DOUBLE PRECISION;
    polygon_geom GEOMETRY;
BEGIN
    -- Extraer tipo de geometría
    geom_type := geo_json->>'type';
    
    IF geom_type = 'Circle' THEN
        -- Convertir círculo a polígono (32 puntos)
        center_lon := (geo_json->>'center')->>'lon';
        center_lat := (geo_json->>'center')->>'lat';
        radius := (geo_json->>'radius')::DOUBLE PRECISION;
        
        -- Crear polígono circular usando ST_Buffer
        polygon_geom := ST_Buffer(
            ST_Point(center_lon, center_lat)::GEOMETRY,
            radius / 111000.0, -- Aproximación: 1 grado ≈ 111km
            32 -- Número de segmentos
        );
        
        RETURN polygon_geom;
        
    ELSIF geom_type = 'Polygon' THEN
        -- Convertir GeoJSON Polygon a PostGIS
        coords := geo_json->'coordinates';
        RETURN ST_GeomFromGeoJSON(geo_json::TEXT);
        
    ELSE
        RAISE EXCEPTION 'Tipo de geometría no soportado: %', geom_type;
    END IF;
END;
$$ LANGUAGE plpgsql IMMUTABLE;

-- 6. Crear función para migrar datos existentes
CREATE OR REPLACE FUNCTION migrate_existing_geometries()
RETURNS VOID AS $$
DECLARE
    park_record RECORD;
    zone_record RECORD;
BEGIN
    -- Migrar geometrías de Park
    FOR park_record IN SELECT id, geometry FROM "Park" WHERE geometry_postgis IS NULL LOOP
        BEGIN
            UPDATE "Park" 
            SET geometry_postgis = json_to_postgis_geometry(geometry::JSONB)
            WHERE id = park_record.id;
        EXCEPTION WHEN OTHERS THEN
            RAISE NOTICE 'Error migrando Park %: %', park_record.id, SQLERRM;
        END;
    END LOOP;
    
    -- Migrar geometrías de Zone
    FOR zone_record IN SELECT id, geometry FROM "Zone" WHERE geometry_postgis IS NULL LOOP
        BEGIN
            UPDATE "Zone" 
            SET geometry_postgis = json_to_postgis_geometry(zone_record.geometry::JSONB)
            WHERE id = zone_record.id;
        EXCEPTION WHEN OTHERS THEN
            RAISE NOTICE 'Error migrando Zone %: %', zone_record.id, SQLERRM;
        END;
    END LOOP;
END;
$$ LANGUAGE plpgsql;

-- 7. Ejecutar migración de datos existentes
SELECT migrate_existing_geometries();

-- 8. Limpiar funciones temporales
DROP FUNCTION IF EXISTS migrate_existing_geometries();
DROP FUNCTION IF EXISTS json_to_postgis_geometry(JSONB);

-- 9. Crear función final para conversión JSON a PostGIS
CREATE OR REPLACE FUNCTION json_to_postgis_geometry(geo_json JSONB)
RETURNS GEOMETRY AS $$
DECLARE
    geom_type TEXT;
    center_lon DOUBLE PRECISION;
    center_lat DOUBLE PRECISION;
    radius DOUBLE PRECISION;
    polygon_geom GEOMETRY;
BEGIN
    geom_type := geo_json->>'type';
    
    IF geom_type = 'Circle' THEN
        center_lon := (geo_json->>'center')->>'lon';
        center_lat := (geo_json->>'center')->>'lat';
        radius := (geo_json->>'radius')::DOUBLE PRECISION;
        
        polygon_geom := ST_Buffer(
            ST_Point(center_lon, center_lat)::GEOMETRY,
            radius / 111000.0,
            32
        );
        
        RETURN polygon_geom;
        
    ELSIF geom_type = 'Polygon' THEN
        RETURN ST_GeomFromGeoJSON(geo_json::TEXT);
        
    ELSE
        RAISE EXCEPTION 'Tipo de geometría no soportado: %', geom_type;
    END IF;
END;
$$ LANGUAGE plpgsql IMMUTABLE; 