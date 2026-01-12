-- ============================================================
-- 02_geo_backfill_and_sync.sql
-- GPS: geog en GpsMeasurement (POINT,4326) + índice + trigger
-- GEO: Park con geometry_postgis como fuente de verdad (geometry)
--      y sincronización a JSONB geometry (GeoJSON). Unidireccional.
-- Idempotente + verificaciones
-- ============================================================

BEGIN;

-- =======================
-- A) GPS MEASUREMENTS
-- =======================

-- 1) Columna geog (POINT,4326)
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_name = 'GpsMeasurement' AND column_name = 'geog'
  ) THEN
    ALTER TABLE "GpsMeasurement"
      ADD COLUMN geog geography(POINT,4326);
  END IF;
END $$;

-- 2) Backfill desde (longitude, latitude) si existen
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.columns WHERE table_name='GpsMeasurement' AND column_name='longitude'
  ) AND EXISTS (
    SELECT 1 FROM information_schema.columns WHERE table_name='GpsMeasurement' AND column_name='latitude'
  ) THEN
    UPDATE "GpsMeasurement"
    SET geog = ST_SetSRID(ST_MakePoint(longitude, latitude),4326)::geography
    WHERE geog IS NULL AND longitude IS NOT NULL AND latitude IS NOT NULL;
  END IF;
END $$;

-- 3) Índice GIST
CREATE INDEX IF NOT EXISTS idx_gpsmeasurement_geog_gist
  ON "GpsMeasurement" USING GIST (geog);

-- 4) Trigger para mantener geog si cambian lon/lat
CREATE OR REPLACE FUNCTION gps_update_geog() RETURNS trigger AS $$
BEGIN
  IF NEW.longitude IS NOT NULL AND NEW.latitude IS NOT NULL THEN
    NEW.geog := ST_SetSRID(ST_MakePoint(NEW.longitude, NEW.latitude),4326)::geography;
  ELSE
    NEW.geog := NULL;
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_gps_update_geog ON "GpsMeasurement";
CREATE TRIGGER trg_gps_update_geog
BEFORE INSERT OR UPDATE OF longitude, latitude ON "GpsMeasurement"
FOR EACH ROW EXECUTE FUNCTION gps_update_geog();

-- =======================
-- B) PARKS / GEOFENCES
-- =======================

-- 1) Asegurar columnas en Park: geometry_postgis (source of truth) y geometry (JSONB)
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_name='Park' AND column_name='geometry_postgis'
  ) THEN
    ALTER TABLE "Park" ADD COLUMN geometry_postgis geometry(GEOMETRY,4326);
  END IF;

  -- geometry en JSONB
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_name='Park' AND column_name='geometry'
  ) THEN
    ALTER TABLE "Park" ADD COLUMN geometry JSONB;
  ELSE
    -- Si es JSON (no JSONB), castear a JSONB
    IF EXISTS (
      SELECT 1 FROM information_schema.columns
      WHERE table_name='Park' AND column_name='geometry' AND data_type='json'
    ) THEN
      ALTER TABLE "Park" ALTER COLUMN geometry TYPE JSONB USING geometry::JSONB;
    END IF;
  END IF;
END $$;

-- 2) Inicialización de geometry_postgis desde geometry (si existe GeoJSON y falta geom)
DO $$
BEGIN
  UPDATE "Park"
  SET geometry_postgis = ST_SetSRID(ST_GeomFromGeoJSON(geometry::text),4326)
  WHERE geometry_postgis IS NULL AND geometry IS NOT NULL;
END $$;

-- 3) Trigger unidireccional: geometry_postgis -> geometry (GeoJSON)
CREATE OR REPLACE FUNCTION park_geom_to_json() RETURNS trigger AS $$
BEGIN
  IF NEW.geometry_postgis IS NOT NULL THEN
    NEW.geometry := to_jsonb(ST_AsGeoJSON(NEW.geometry_postgis)::json);
  ELSE
    NEW.geometry := NULL;
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_park_geom_to_json ON "Park";
CREATE TRIGGER trg_park_geom_to_json
BEFORE INSERT OR UPDATE OF geometry_postgis ON "Park"
FOR EACH ROW EXECUTE FUNCTION park_geom_to_json();

-- 4) Índice GIST en geometry_postgis (solo si la columna existe y es tipo geometry)
DO $$
BEGIN
    IF EXISTS (
        SELECT 1 FROM information_schema.columns
        WHERE table_name='Park' AND column_name='geometry_postgis'
        AND udt_name='geometry'
    ) THEN
        CREATE INDEX IF NOT EXISTS idx_park_geom_gist
            ON "Park" USING GIST (geometry_postgis);
    END IF;
END $$;

COMMIT;

-- Verificaciones
-- GPS
SELECT COUNT(*) AS gps_without_geog FROM "GpsMeasurement" WHERE geog IS NULL;
-- PARK
SELECT
  COUNT(*) FILTER (WHERE geometry_postgis IS NULL AND geometry IS NOT NULL) AS parks_missing_geom_after_init,
  COUNT(*) FILTER (WHERE geometry_postgis IS NOT NULL AND geometry IS NULL) AS parks_missing_json_after_trigger
FROM "Park";

