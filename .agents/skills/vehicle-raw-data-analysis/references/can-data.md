# CAN Bus Data Analysis Reference

## Data Model

The `CanMeasurement` table stores Controller Area Network data from vehicle:

```prisma
model CanMeasurement {
  id               String   @id
  sessionId        String   // FK to Session
  timestamp        DateTime // UTC timestamp
  engineRpm        Float    // Engine RPM
  vehicleSpeed     Float    // km/h
  fuelSystemStatus Float    // Fuel system state
  temperature      Float?   // Engine temperature (°C)
  absActive        Boolean? // ABS status
  brakePressure    Float?   // Brake pressure (bar)
  espActive        Boolean? // ESP/ESC status
  gearPosition     Int?     // Current gear (1-6, etc.)
  steeringAngle    Float?   // Steering angle (degrees)
  throttlePosition Float?   // Throttle position (%)
  createdAt        DateTime
  updatedAt        DateTime
}
```

## Key Signals

| Signal | Unit | Typical Range | Notes |
|--------|------|----------------|-------|
| engineRpm | RPM | 0 - 8000 | Idle ~700-900 |
| vehicleSpeed | km/h | 0 - 120+ | From wheel speed |
| brakePressure | bar | 0 - 250 | Full brake ~200 |
| throttlePosition | % | 0 - 100 | 0 = closed |
| steeringAngle | ° | -720 to +720 | Full lock ~±540 |
| temperature | °C | -40 to 150 | Normal 80-100 |

## Common Queries

### Basic Engine Statistics

```sql
SELECT 
  COUNT(*) as total_readings,
  AVG("engineRpm") as avg_rpm,
  MIN("engineRpm") as min_rpm,
  MAX("engineRpm") as max_rpm,
  STDDEV("engineRpm") as stddev_rpm,
  COUNT(*) FILTER (WHERE "engineRpm" < 500) as idle_readings,
  COUNT(*) FILTER (WHERE "engineRpm" > 5000) as high_rpm_count
FROM "CanMeasurement"
WHERE "sessionId" = $1;
```

### Speed Statistics

```sql
SELECT 
  AVG("vehicleSpeed") as avg_speed,
  MAX("vehicleSpeed") as max_speed,
  PERCENTILE_CONT(0.5) WITHIN GROUP (ORDER BY "vehicleSpeed") as median_speed,
  PERCENTILE_CONT(0.95) WITHIN GROUP (ORDER BY "vehicleSpeed") as p95_speed,
  COUNT(*) FILTER (WHERE "vehicleSpeed" = 0) as stopped_count,
  COUNT(*) FILTER (WHERE "vehicleSpeed" > 100) as overspeed_count
FROM "CanMeasurement"
WHERE "sessionId" = $1;
```

### RPM vs Speed Correlation

```sql
SELECT 
  CASE 
    WHEN "vehicleSpeed" < 10 THEN 'Stationary'
    WHEN "vehicleSpeed" < 30 THEN 'Urban'
    WHEN "vehicleSpeed" < 60 THEN 'Suburban'
    WHEN "vehicleSpeed" < 90 THEN 'Highway'
    ELSE 'Fast'
  END as speed_category,
  AVG("engineRpm") as avg_rpm,
  AVG("throttlePosition") as avg_throttle,
  AVG("brakePressure") as avg_brake,
  COUNT(*) as samples
FROM "CanMeasurement"
WHERE "sessionId" = $1
GROUP BY 
  CASE 
    WHEN "vehicleSpeed" < 10 THEN 'Stationary'
    WHEN "vehicleSpeed" < 30 THEN 'Urban'
    WHEN "vehicleSpeed" < 60 THEN 'Suburban'
    WHEN "vehicleSpeed" < 90 THEN 'Highway'
    ELSE 'Fast'
  END
ORDER BY MIN("vehicleSpeed");
```

### ABS Activation Analysis

```sql
SELECT 
  COUNT(*) as total_readings,
  COUNT(*) FILTER (WHERE "absActive" = true) as abs_activations,
  COUNT(*) FILTER (WHERE "espActive" = true) as esp_activations,
  -- ABS events by speed range
  COUNT(*) FILTER (WHERE "absActive" = true AND "vehicleSpeed" < 30) as abs_urban,
  COUNT(*) FILTER (WHERE "absActive" = true AND "vehicleSpeed" BETWEEN 30 AND 60) as abs_suburban,
  COUNT(*) FILTER (WHERE "absActive" = true AND "vehicleSpeed" > 60) as abs_highway
FROM "CanMeasurement"
WHERE "sessionId" = $1;
```

### ABS Event Duration

```sql
WITH abs_status AS (
  SELECT 
    timestamp,
    "absActive",
    "vehicleSpeed",
    "brakePressure",
    LAG("absActive") OVER (ORDER BY timestamp) as prev_abs
  FROM "CanMeasurement"
  WHERE "sessionId" = $1
),
abs_events AS (
  SELECT 
    timestamp as start_time,
    LEAD(timestamp) OVER (ORDER BY timestamp) as end_time,
    "vehicleSpeed",
    "brakePressure"
  FROM abs_status
  WHERE "absActive" = true 
    AND (prev_abs = false OR prev_abs IS NULL)
),
abs_durations AS (
  SELECT 
    start_time,
    end_time,
    EXTRACT(EPOCH FROM (end_time - start_time)) as duration_seconds,
    "vehicleSpeed",
    MAX("brakePressure") as max_brake_pressure
  FROM abs_events
  WHERE end_time IS NOT NULL
  GROUP BY start_time, end_time, "vehicleSpeed"
)
SELECT 
  COUNT(*) as total_events,
  AVG(duration_seconds) as avg_duration_s,
  MAX(duration_seconds) as max_duration_s,
  AVG("vehicleSpeed") as avg_speed_kmh,
  AVG(max_brake_pressure) as avg_max_brake
FROM abs_durations;
```

### Gear Analysis

```sql
SELECT 
  COALESCE("gearPosition"::text, 'Unknown') as gear,
  COUNT(*) as count,
  AVG("engineRpm") as avg_rpm,
  AVG("vehicleSpeed") as avg_speed,
  AVG("throttlePosition") as avg_throttle
FROM "CanMeasurement"
WHERE "sessionId" = $1
GROUP BY COALESCE("gearPosition"::text, 'Unknown')
ORDER BY count DESC;
```

### Throttle and Brake Patterns

```sql
SELECT 
  CASE 
    WHEN "throttlePosition" = 0 AND "brakePressure" > 10 THEN 'Braking'
    WHEN "throttlePosition" > 50 AND "brakePressure" < 5 THEN 'Accelerating'
    WHEN "throttlePosition" < 10 AND "brakePressure" < 5 THEN 'Coasting'
    WHEN "throttlePosition" < 10 AND "brakePressure" > 10 THEN 'Brake+Throttle'
    ELSE 'Mixed'
  END as driving_mode,
  COUNT(*) as count,
  AVG("vehicleSpeed") as avg_speed
FROM "CanMeasurement"
WHERE "sessionId" = $1
GROUP BY 
  CASE 
    WHEN "throttlePosition" = 0 AND "brakePressure" > 10 THEN 'Braking'
    WHEN "throttlePosition" > 50 AND "brakePressure" < 5 THEN 'Accelerating'
    WHEN "throttlePosition" < 10 AND "brakePressure" < 5 THEN 'Coasting'
    WHEN "throttlePosition" < 10 AND "brakePressure" > 10 THEN 'Brake+Throttle'
    ELSE 'Mixed'
  END
ORDER BY count DESC;
```

### Steering Analysis

```sql
SELECT 
  AVG(ABS("steeringAngle")) as avg_abs_steering,
  MAX(ABS("steeringAngle")) as max_abs_steering,
  COUNT(*) FILTER (WHERE ABS("steeringAngle") > 100) as sharp_turns,
  COUNT(*) FILTER (WHERE ABS("steeringAngle") > 300) as full_lock_count,
  AVG("vehicleSpeed") as avg_speed_during_steering
FROM "CanMeasurement"
WHERE "sessionId" = $1
  AND ABS("steeringAngle") > 10;
```

### Engine Temperature Analysis

```sql
SELECT 
  MIN("temperature") as min_temp,
  AVG("temperature") as avg_temp,
  MAX("temperature") as max_temp,
  -- Operating temperature bands
  COUNT(*) FILTER (WHERE "temperature" < 60) as cold_count,
  COUNT(*) FILTER (WHERE "temperature" BETWEEN 60 AND 100) as normal_count,
  COUNT(*) FILTER (WHERE "temperature" > 100) as hot_count
FROM "CanMeasurement"
WHERE "sessionId" = $1
  AND "temperature" IS NOT NULL;
```

### Time Series: RPM Over Session

```sql
SELECT 
  DATE_TRUNC('minute', timestamp) as minute,
  AVG("engineRpm") as avg_rpm,
  MAX("engineRpm") as max_rpm,
  MIN("engineRpm") as min_rpm,
  AVG("vehicleSpeed") as avg_speed,
  COUNT(*) as samples
FROM "CanMeasurement"
WHERE "sessionId" = $1
GROUP BY DATE_TRUNC('minute', timestamp)
ORDER BY minute;
```

### Fuel Efficiency Proxy

```sql
SELECT 
  AVG(
    CASE 
      WHEN "vehicleSpeed" > 0 AND "engineRpm" > 0 
      THEN "engineRpm" / NULLIF("vehicleSpeed", 0)
      ELSE NULL
    END
  ) as avg_rpm_per_kmh,
  AVG("fuelSystemStatus") as avg_fuel_status,
  COUNT(*) FILTER (WHERE "fuelSystemStatus" > 100) as rich_mixture_count
FROM "CanMeasurement"
WHERE "sessionId" = $1;
```

## Anomaly Detection

### Rapid RPM Changes

```sql
WITH rpm_changes AS (
  SELECT 
    timestamp,
    "engineRpm",
    "engineRpm" - LAG("engineRpm") OVER (ORDER BY timestamp) as rpm_delta,
    EXTRACT(EPOCH FROM (
      timestamp - LAG(timestamp) OVER (ORDER BY timestamp)
    )) as time_delta
  FROM "CanMeasurement"
  WHERE "sessionId" = $1
)
SELECT 
  timestamp,
  "engineRpm",
  rpm_delta,
  rpm_delta / NULLIF(time_delta, 0) as rpm_per_second
FROM rpm_changes
WHERE ABS(rpm_delta / NULLIF(time_delta, 0)) > 1000
ORDER BY ABS(rpm_delta) DESC
LIMIT 50;
```

### Speed vs RPM Mismatch

```sql
SELECT 
  timestamp,
  "vehicleSpeed",
  "engineRpm",
  "gearPosition",
  -- Expected RPM at this speed and gear
  CASE 
    WHEN "gearPosition" = 1 AND "vehicleSpeed" > 0 
    THEN 3000 / 30 * "vehicleSpeed" -- rough estimate
    WHEN "gearPosition" = 2 AND "vehicleSpeed" > 0 
    THEN 2500 / 50 * "vehicleSpeed"
    ELSE NULL
  END as expected_rpm,
  "engineRpm" - (
    CASE 
      WHEN "gearPosition" = 1 AND "vehicleSpeed" > 0 
      THEN 3000 / 30 * "vehicleSpeed"
      WHEN "gearPosition" = 2 AND "vehicleSpeed" > 0 
      THEN 2500 / 50 * "vehicleSpeed"
      ELSE NULL
    END
  ) as rpm_mismatch
FROM "CanMeasurement"
WHERE "sessionId" = $1
  AND "gearPosition" IN (1, 2)
  AND "vehicleSpeed" > 5
HAVING ABS(
  "engineRpm" - (
    CASE 
      WHEN "gearPosition" = 1 AND "vehicleSpeed" > 0 
      THEN 3000 / 30 * "vehicleSpeed"
      WHEN "gearPosition" = 2 AND "vehicleSpeed" > 0 
      THEN 2500 / 50 * "vehicleSpeed"
      ELSE NULL
    END
  )
) > 1000
ORDER BY ABS(
  "engineRpm" - (
    CASE 
      WHEN "gearPosition" = 1 AND "vehicleSpeed" > 0 
      THEN 3000 / 30 * "vehicleSpeed"
      WHEN "gearPosition" = 2 AND "vehicleSpeed" > 0 
      THEN 2500 / 50 * "vehicleSpeed"
      ELSE NULL
    END
  )
) DESC
LIMIT 50;
```

## Performance Tips

1. Index on `(sessionId, timestamp)` for time-ordered queries
2. Index on `(sessionId, engineRpm)` for RPM filtering
3. Consider columnar storage for analytics on large datasets

## Related References

- `references/can-signal-analysis.md` - Advanced signal patterns
- `references/engine-behavior.md` - Engine operating patterns
