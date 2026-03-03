-- Add highway and zone_maxspeed to road_speed_limits for audit (plan Speed Limit Auditable System)
-- Note: road_speed_limits may be created by import script; ensure table exists first
DO $$
BEGIN
    IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_name = 'road_speed_limits') THEN
        IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'road_speed_limits' AND column_name = 'highway') THEN
            ALTER TABLE road_speed_limits ADD COLUMN highway VARCHAR(50);
        END IF;
        IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'road_speed_limits' AND column_name = 'zone_maxspeed') THEN
            ALTER TABLE road_speed_limits ADD COLUMN zone_maxspeed VARCHAR(50);
        END IF;
    END IF;
END $$;
