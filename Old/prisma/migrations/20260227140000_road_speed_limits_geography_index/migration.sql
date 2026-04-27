-- Índice GIST sobre geography para acelerar ST_DWithin en LocalSpeedLimitService
DO $$
BEGIN
  IF to_regclass('public.road_speed_limits') IS NOT NULL THEN
    CREATE INDEX IF NOT EXISTS idx_road_speed_limits_geog
    ON road_speed_limits USING GIST ((geom::geography));
  END IF;
END $$;
