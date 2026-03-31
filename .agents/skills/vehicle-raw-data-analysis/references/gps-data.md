# GPS Data Analysis Reference

## Data Model

The `GpsMeasurement` table stores raw GPS readings from vehicles:

```prisma
model GpsMeasurement {
  id         String   @id
  latitude   Float    // Degrees, WGS84
  longitude  Float    // Degrees, WGS84
  altitude   Float    // Meters
  speed      Float    // km/h
  satellites Int      // Satellite count
  quality    String?  // GPS quality indicator
  hdop       Float?   // Horizontal Dilution of Precision
  heading    Float?   // Direction in degrees (0-360)
  accuracy   Float?   // Position accuracy in meters
  fix        String?  // Fix type: "2D", "3D", "DGPS", etc.
  confidence Float?   // Signal confidence (0-1)
  timestamp  DateTime // UTC timestamp
  sessionId  String  // FK to Session
  geog       Unsupported("geography")? // PostGIS point
}
```

## Quality Thresholds

| Metric | Good | Acceptable | Poor |
|--------|------|------------|------|
| Satellites | >= 8 | 4-7 | < 4 |
| Accuracy | < 5m | 5-10m | > 10m |
| HDOP | < 1 | 1-2 | > 2 |
| Speed | Any | Any | Negative (invalid) |

## Common Queries

### Basic Session Statistics

```sql
SELECT 
  COUNT(*) as total_readings,
  MIN(timestamp) as first_reading,
  MAX(timestamp) as last_reading,
  EXTRACT(EPOCH FROM (MAX(timestamp) - MIN(timestamp))) / 60 as duration_minutes,
  AVG(speed) as avg_speed_kmh,
  MAX(speed) as max_speed_kmh,
  AVG(accuracy) as avg_accuracy_m,
  MIN(satellites) as min_satellites
FROM "GpsMeasurement"
WHERE "sessionId" = $1;
```

### Distance Calculation

Use Haversine formula for accurate distance:

```sql
WITH ordered_gps AS (
  SELECT 
    latitude,
    longitude,
    timestamp,
    LAG(latitude) OVER (ORDER BY timestamp) as prev_lat,
    LAG(longitude) OVER (ORDER BY timestamp) as prev_lon
  FROM "GpsMeasurement"
  WHERE "sessionId" = $1
)
SELECT 
  SUM(
    6371 * 2 * ASIN(SQRT(
      POWER(SIN((RADIANS(latitude - prev_lat) / 2)), 2) +
      COS(RADIANS(prev_lat)) * COS(RADIANS(latitude)) *
      POWER(SIN((RADIANS(longitude - prev_lon) / 2)), 2)
    ))
  ) as total_distance_km
FROM ordered_gps
WHERE prev_lat IS NOT NULL;
```

### Speed Distribution

```sql
SELECT 
  speed_bucket,
  COUNT(*) as count,
  ROUND(COUNT(*)::numeric / SUM(COUNT(*)) OVER () * 100, 1) as percentage
FROM (
  SELECT 
    CASE 
      WHEN speed = 0 THEN 'Stopped'
      WHEN speed < 20 THEN '0-20 km/h'
      WHEN speed < 40 THEN '20-40 km/h'
      WHEN speed < 60 THEN '40-60 km/h'
      WHEN speed < 80 THEN '60-80 km/h'
      ELSE '80+ km/h'
    END as speed_bucket
  FROM "GpsMeasurement"
  WHERE "sessionId" = $1
) buckets
GROUP BY speed_bucket
ORDER BY MIN(REGEXP_REPLACE(speed_bucket, '[^0-9].*', '', 'g')::int);
```

### Interpolation Detection

Find gaps that might need GPS interpolation:

```sql
WITH gps_gaps AS (
  SELECT 
    timestamp,
    LEAD(timestamp) OVER (ORDER BY timestamp) as next_timestamp,
    EXTRACT(EPOCH FROM (
      LEAD(timestamp) OVER (ORDER BY timestamp) - timestamp
    )) as gap_seconds,
    speed
  FROM "GpsMeasurement"
  WHERE "sessionId" = $1
)
SELECT 
  COUNT(*) as total_gaps,
  COUNT(*) FILTER (WHERE gap_seconds > 1 AND gap_seconds <= 5) as small_gaps,
  COUNT(*) FILTER (WHERE gap_seconds > 5 AND gap_seconds <= 30) as medium_gaps,
  COUNT(*) FILTER (WHERE gap_seconds > 30) as large_gaps
FROM gps_gaps
WHERE gap_seconds IS NOT NULL;
```

### Coordinate Bounding Box

```sql
SELECT 
  MIN(latitude) as min_lat,
  MAX(latitude) as max_lat,
  MIN(longitude) as min_lon,
  MAX(longitude) as max_lon,
  MAX(latitude) - MIN(latitude) as lat_range,
  MAX(longitude) - MIN(longitude) as lon_range
FROM "GpsMeasurement"
WHERE "sessionId" = $1;
```

### Satellite Quality Over Time

```sql
SELECT 
  DATE_TRUNC('hour', timestamp) as hour,
  AVG(satellites) as avg_satellites,
  COUNT(*) as readings,
  COUNT(*) FILTER (WHERE satellites >= 4) as good_readings,
  ROUND(
    COUNT(*) FILTER (WHERE satellites >= 4)::numeric / 
    COUNT(*) * 100, 1
  ) as quality_pct
FROM "GpsMeasurement"
WHERE "sessionId" = $1
GROUP BY DATE_TRUNC('hour', timestamp)
ORDER BY hour;
```

### Stop Detection

Identify stops (stationary periods):

```sql
WITH speed_changes AS (
  SELECT 
    timestamp,
    speed,
    LAG(speed) OVER (ORDER BY timestamp) as prev_speed,
    CASE 
      WHEN speed > 1 AND (LAG(speed) OVER (ORDER BY timestamp) IS NULL OR LAG(speed) OVER (ORDER BY timestamp) <= 1) 
      THEN 'START_MOVING'
      WHEN speed <= 1 AND LAG(speed) OVER (ORDER BY timestamp) > 1 
      THEN 'STOP'
    END as event_type
  FROM "GpsMeasurement"
  WHERE "sessionId" = $1
)
SELECT 
  event_type,
  COUNT(*) as count
FROM speed_changes
WHERE event_type IS NOT NULL
GROUP BY event_type;
```

## Performance Tips

1. Use `sessionId` as first filter in WHERE clause
2. Add time range filters for large sessions
3. Use window functions instead of self-joins
4. Consider partitioning by date for very large tables

## Related References

- `references/gps-anomalies.md` - Detecting GPS anomalies
- `references/gps-interpolation.md` - GPS gap filling strategies
