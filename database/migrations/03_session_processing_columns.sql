-- ==================================================
-- 03_session_processing_columns.sql
-- Normaliza a snake_case y conserva datos existentes
-- Crea columnas de map-matching (4) + processing_version
-- Idempotente + verificación
-- ==================================================

BEGIN;

-- 0) Migrar processingVersion -> processing_version (snake_case) preservando datos
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_name='Session' AND column_name='processingVersion'
  ) AND NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_name='Session' AND column_name='processing_version'
  ) THEN
    ALTER TABLE "Session" ADD COLUMN processing_version VARCHAR(20);
    EXECUTE 'UPDATE "Session" SET processing_version = "processingVersion"';
    ALTER TABLE "Session" ALTER COLUMN processing_version SET DEFAULT '1.0';
    ALTER TABLE "Session" ALTER COLUMN processing_version SET NOT NULL;
    -- (Opcional) Drop de la vieja columna, comentar si quieres mantener compatibilidad
    ALTER TABLE "Session" DROP COLUMN "processingVersion";
  ELSIF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_name='Session' AND column_name='processing_version'
  ) THEN
    -- Crear directamente si no existía ninguna
    ALTER TABLE "Session" ADD COLUMN processing_version VARCHAR(20) NOT NULL DEFAULT '1.0';
  END IF;
END $$;

COMMENT ON COLUMN "Session".processing_version IS
  'Versión del pipeline posterior al parser (map-matching, eventos, KPIs, etc.)';

-- 1) Map-matching (4 columnas) en snake_case, conservando datos de las camelCase si existieran
-- matchedDistance -> matched_distance
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_name='Session' AND column_name='matchedDistance'
  ) AND NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_name='Session' AND column_name='matched_distance'
  ) THEN
    ALTER TABLE "Session" ADD COLUMN matched_distance DOUBLE PRECISION;
    EXECUTE 'UPDATE "Session" SET matched_distance = "matchedDistance"';
    ALTER TABLE "Session" DROP COLUMN "matchedDistance";
  ELSIF NOT EXISTS (
    SELECT 1 FROM information_schema.columns WHERE table_name='Session' AND column_name='matched_distance'
  ) THEN
    ALTER TABLE "Session" ADD COLUMN matched_distance DOUBLE PRECISION;
  END IF;
END $$;

-- matchedDuration -> matched_duration
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_name='Session' AND column_name='matchedDuration'
  ) AND NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_name='Session' AND column_name='matched_duration'
  ) THEN
    ALTER TABLE "Session" ADD COLUMN matched_duration DOUBLE PRECISION;
    EXECUTE 'UPDATE "Session" SET matched_duration = "matchedDuration"';
    ALTER TABLE "Session" DROP COLUMN "matchedDuration";
  ELSIF NOT EXISTS (
    SELECT 1 FROM information_schema.columns WHERE table_name='Session' AND column_name='matched_duration'
  ) THEN
    ALTER TABLE "Session" ADD COLUMN matched_duration DOUBLE PRECISION;
  END IF;
END $$;

-- matchedGeometry -> matched_geometry (TEXT)
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_name='Session' AND column_name='matchedGeometry'
  ) AND NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_name='Session' AND column_name='matched_geometry'
  ) THEN
    ALTER TABLE "Session" ADD COLUMN matched_geometry TEXT;
    EXECUTE 'UPDATE "Session" SET matched_geometry = "matchedGeometry"';
    ALTER TABLE "Session" DROP COLUMN "matchedGeometry";
  ELSIF NOT EXISTS (
    SELECT 1 FROM information_schema.columns WHERE table_name='Session' AND column_name='matched_geometry'
  ) THEN
    ALTER TABLE "Session" ADD COLUMN matched_geometry TEXT;
  END IF;
END $$;

-- matchedConfidence -> matched_confidence
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_name='Session' AND column_name='matchedConfidence'
  ) AND NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_name='Session' AND column_name='matched_confidence'
  ) THEN
    ALTER TABLE "Session" ADD COLUMN matched_confidence DOUBLE PRECISION;
    EXECUTE 'UPDATE "Session" SET matched_confidence = "matchedConfidence"';
    ALTER TABLE "Session" DROP COLUMN "matchedConfidence";
  ELSIF NOT EXISTS (
    SELECT 1 FROM information_schema.columns WHERE table_name='Session' AND column_name='matched_confidence'
  ) THEN
    ALTER TABLE "Session" ADD COLUMN matched_confidence DOUBLE PRECISION;
  END IF;
END $$;

COMMIT;

-- Verificación
SELECT
  column_name, data_type
FROM information_schema.columns
WHERE table_name='Session'
  AND column_name IN ('processing_version','matched_distance','matched_duration','matched_geometry','matched_confidence')
ORDER BY column_name;

