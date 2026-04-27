# Stability Data Analysis Reference

## Data Model

The `StabilityMeasurement` table stores IMU (Inertial Measurement Unit) data:

```prisma
model StabilityMeasurement {
  id           String   @id
  timestamp    DateTime
  ax, ay, az   Float    // Accelerometer (g)
  gx, gy, gz   Float    // Gyroscope (°/s)
  roll         Float?   // Roll angle (°)
  pitch        Float?   // Pitch angle (°)
  yaw          Float?   // Yaw angle (°)
  si           Float    // Severity Index
  accmag       Float    // Acceleration magnitude
  microsds     Float    // Micro SD storage
  sif          Float?   // Filtered Severity Index
  temperature  Float?   // Sensor temperature (°C)
  isDRSHigh    Boolean  // DRS triggered
  isLTRCritical Boolean // LTR critical state
  isLateralGForceHigh Boolean // High lateral G
  confidence   Float?   // Measurement confidence
  sessionId    String   // FK to Session
}
```

## Key Metrics

### Severity Index (SI)

The SI is a composite metric for event severity:
- **< 0.5**: Normal driving
- **0.5 - 1.0**: Moderate event
- **1.0 - 1.5**: Significant event
- **1.5 - 2.0**: Severe event
- **> 2.0**: Critical event

### Acceleration Magnitude

```python
accmag = sqrt(ax² + ay² + az²)
```

Normal values: ~1.0g (gravity) when stationary, up to ~2.0g during maneuvers.

## Common Queries

### Session Statistics

```sql
SELECT 
  COUNT(*) as total_samples,
  AVG(accmag) as avg_accmag,
  MIN(accmag) as min_accmag,
  MAX(accmag) as max_accmag,
  STDDEV(accmag) as stddev_accmag,
  AVG("si") as avg_si,
  MAX("si") as max_si,
  MAX("sif") as max_sif,
  AVG(ABS(roll)) as avg_abs_roll,
  AVG(ABS(pitch)) as avg_abs_pitch,
  AVG(ABS(yaw)) as avg_abs_yaw,
  AVG(temperature) as avg_temp
FROM "StabilityMeasurement"
WHERE "sessionId" = $1;
```

### Event Count by Type

```sql
SELECT 
  COUNT(*) FILTER (WHERE "isDRSHigh" = true) as drs_events,
  COUNT(*) FILTER (WHERE "isLTRCritical" = true) as ltr_events,
  COUNT(*) FILTER (WHERE "isLateralGForceHigh" = true) as lateral_g_events,
  COUNT(*) FILTER (WHERE "si" > 1.0) as high_si_events,
  COUNT(*) FILTER (WHERE "si" > 1.5) as critical_events
FROM "StabilityMeasurement"
WHERE "sessionId" = $1;
```

### SI Threshold Analysis

```sql
SELECT 
  si_threshold,
  COUNT(*) as count,
  ROUND(COUNT(*)::numeric / SUM(COUNT(*)) OVER () * 100, 1) as percentage
FROM (
  SELECT 
    CASE 
      WHEN "si" < 0.5 THEN 'Normal (< 0.5)'
      WHEN "si" < 1.0 THEN 'Moderate (0.5-1.0)'
      WHEN "si" < 1.5 THEN 'Significant (1.0-1.5)'
      WHEN "si" < 2.0 THEN 'Severe (1.5-2.0)'
      ELSE 'Critical (> 2.0)'
    END as si_threshold
  FROM "StabilityMeasurement"
  WHERE "sessionId" = $1
) thresholds
GROUP BY si_threshold
ORDER BY MIN(REGEXP_REPLACE(si_threshold, '[^0-9.].*', '', 'g')::float);
```

### Time Series with Rolling Average

```sql
SELECT 
  timestamp,
  "si",
  AVG("si") OVER (
    ORDER BY timestamp 
    ROWS BETWEEN 9 PRECEDING AND CURRENT ROW
  ) as si_10sample_avg,
  accmag,
  roll,
  pitch
FROM "StabilityMeasurement"
WHERE "sessionId" = $1
ORDER BY timestamp;
```

### Peak Detection

Find top SI peaks:

```sql
WITH peaks AS (
  SELECT 
    timestamp,
    "si",
    LAG("si") OVER (ORDER BY timestamp) as prev_si,
    LEAD("si") OVER (ORDER BY timestamp) as next_si
  FROM "StabilityMeasurement"
  WHERE "sessionId" = $1
)
SELECT 
  timestamp,
  "si",
  accmag
FROM peaks
WHERE "si" > 1.0
  AND ("si" > COALESCE(prev_si, 0) OR "si" > COALESCE(next_si, 0))
ORDER BY "si" DESC
LIMIT 50;
```

### Cross-Sensor: Stability + GPS Speed

```sql
SELECT 
  st.timestamp,
  st."si",
  st.roll,
  st.pitch,
  st."isDRSHigh",
  g.speed as gps_speed
FROM "StabilityMeasurement" st
JOIN "GpsMeasurement" g ON g."sessionId" = st."sessionId"
  AND ABS(EXTRACT(EPOCH FROM (st.timestamp - g.timestamp))) < 0.5
WHERE st."sessionId" = $1
ORDER BY st."si" DESC
LIMIT 100;
```

### Angular Velocity Analysis

```sql
SELECT 
  AVG(ABS(gx)) as avg_gx,
  AVG(ABS(gy)) as avg_gy,
  AVG(ABS(gz)) as avg_gz,
  MAX(ABS(gx)) as max_gx,
  MAX(ABS(gy)) as max_gy,
  MAX(ABS(gz)) as max_gz,
  -- Detect sharp turns (high gz)
  COUNT(*) FILTER (WHERE ABS(gz) > 50) as sharp_turns,
  -- Detect hard braking (high gy)
  COUNT(*) FILTER (WHERE gy > 30) as hard_braking,
  -- Detect wheelies (high gx)
  COUNT(*) FILTER (WHERE ABS(gx) > 30) as extreme_pitch
FROM "StabilityMeasurement"
WHERE "sessionId" = $1;
```

## Event Correlation

### Stability Events vs Rotativo State

```sql
SELECT 
  r.state as rotativo_state,
  COUNT(*) as measurements,
  AVG(st."si") as avg_si,
  MAX(st."si") as max_si,
  AVG(st.accmag) as avg_accmag,
  COUNT(*) FILTER (WHERE st."si" > 1.0) as high_si_count
FROM "StabilityMeasurement" st
JOIN "RotativoMeasurement" r ON r."sessionId" = st."sessionId"
  AND ABS(EXTRACT(EPOCH FROM (st.timestamp - r.timestamp))) < 1
WHERE st."sessionId" = $1
GROUP BY r.state
ORDER BY high_si_count DESC;
```

## Derived Metrics

###jerk (Rate of Change of Acceleration)

```sql
WITH acceleration_change AS (
  SELECT 
    timestamp,
    accmag,
    accmag - LAG(accmag) OVER (ORDER BY timestamp) as accmag_delta,
    EXTRACT(EPOCH FROM (timestamp - LAG(timestamp) OVER (ORDER BY timestamp))) as dt
  FROM "StabilityMeasurement"
  WHERE "sessionId" = $1
)
SELECT 
  AVG(ABS(accmag_delta) / NULLIF(dt, 0)) as avg_jerk,
  MAX(ABS(accmag_delta) / NULLIF(dt, 0)) as max_jerk
FROM acceleration_change
WHERE dt > 0;
```

## Performance Tips

1. Filter by `sessionId` first
2. Use `timestamp` range for time-bounded queries
3. Index on `(sessionId, si)` for event queries
4. Consider downsampling for visualization (1-second buckets)

## Related References

- `references/stability-events.md` - Event detection patterns
- `references/stability-thresholds.md` - Configuring SI thresholds
