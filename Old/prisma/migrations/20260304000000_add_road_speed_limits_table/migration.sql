-- Tabla road_speed_limits para límites OSM (LocalSpeedLimitService, Valhalla fallback)
-- Requiere PostGIS (ya creado en init)
CREATE TABLE IF NOT EXISTS road_speed_limits (
    id SERIAL PRIMARY KEY,
    geom GEOMETRY(LINESTRING, 4326),
    maxspeed INTEGER,
    road_type VARCHAR(50),
    highway VARCHAR(50),
    zone_maxspeed VARCHAR(50),
    osm_way_id BIGINT,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_road_speed_limits_geom ON road_speed_limits USING GIST (geom);
CREATE INDEX IF NOT EXISTS idx_road_speed_limits_osm_way_id ON road_speed_limits (osm_way_id) WHERE osm_way_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_road_speed_limits_geog ON road_speed_limits USING GIST ((geom::geography));
