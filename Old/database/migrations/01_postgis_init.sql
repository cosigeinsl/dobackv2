-- ============================================
-- 01_postgis_init.sql
-- Inicialización de extensiones y verificación
-- Idempotente
-- ============================================

BEGIN;

CREATE EXTENSION IF NOT EXISTS postgis;
CREATE EXTENSION IF NOT EXISTS postgis_topology;
CREATE EXTENSION IF NOT EXISTS pgcrypto; -- gen_random_uuid()

COMMIT;

-- Verificación
DO $$
BEGIN
  RAISE NOTICE 'PostGIS version: %', PostGIS_version();
END $$;

