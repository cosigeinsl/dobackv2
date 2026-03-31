# Cross-Sensor Data Analysis

## Overview

Correlating data across multiple sensor types reveals patterns not visible in single-sensor analysis.

## GPS + Stability Correlation

### Speed vs G-Forces

```sql
SELECT 
  CASE 
    WHEN g.speed < 20 THEN 'Slow'
    WHEN g.speed < 50 THEN 'Medium'
    WHEN g.speed < 80 THEN 'Fast'
    ELSE 'Very Fast'
  END as speed_category,
  AVG(st.accmag) as avg_accmag,
  MAX(st."si") as max_si,
  COUNT(*) FILTER (WHERE st."si" > 1.0) as high_si_events,
  AVG(ABS(st.roll)) as avg_abs_roll,
  AVG(ABS(st.pitch)) as avg_abs_pitch
FROM "GpsMeasurement" g
JOIN "StabilityMeasurement" st ON st."sessionId" = g."sessionId"
  AND ABS(EXTRACT(EPOCH FROM (st.timestamp - g.timestamp))) < 0.5
WHERE g."sessionId" = $1
GROUP BY 
  CASE 
    WHEN g.speed < 20 THEN 'Slow'
    WHEN g.speed < 50 THEN 'Medium'
    WHEN g.speed < 80 THEN 'Fast'
    ELSE 'Very Fast'
  END
ORDER BY MIN(g.speed);
```

### Sharp Turns: GPS Heading Change + Lateral G

```sql
WITH gps_heading AS (
  SELECT 
    timestamp,
    latitude,
    longitude,
    speed,
    heading,
    LAG(heading) OVER (ORDER BY timestamp) as prev_heading
  FROM "GpsMeasurement"
  WHERE "sessionId" = $1
),
heading_changes AS (
  SELECT 
    timestamp,
    speed,
    latitude,
    longitude,
    heading,
    prev_heading,
    ABS(
      CASE 
        WHEN heading - prev_heading > 180 THEN heading - prev_heading - 360
        WHEN prev_heading - heading > 180 THEN heading - prev_heading + 360
        ELSE heading - prev_heading
      END
    ) as heading_delta_deg,
    EXTRACT(EPOCH FROM (
      timestamp - LAG(timestamp) OVER (ORDER BY timestamp)
    )) as time_delta
  FROM gps_heading
  WHERE prev_heading IS NOT NULL
)
SELECT 
  hc.timestamp,
  hc.heading_delta_deg,
  hc.speed,
  hc.latitude,
  hc.longitude,
  st."si",
  st."isLateralGForceHigh",
  st.roll
FROM heading_changes hc
JOIN "StabilityMeasurement" st ON st."sessionId" = hc.timestamp
  AND st."sessionId" = $1
  AND ABS(EXTRACT(EPOCH FROM (st.timestamp - hc.timestamp))) < 1
WHERE hc.heading_delta_deg > 30
  AND hc.time_delta < 2
ORDER BY hc.heading_delta_deg DESC
LIMIT 50;
```

## GPS + Rotativo Correlation

### Speed While Rotativo Active

```sql
SELECT 
  r.state,
  COUNT(*) as measurements,
  AVG(g.speed) as avg_speed,
  MAX(g.speed) as max_speed,
  MIN(g.speed) as min_speed,
  COUNT(*) FILTER (WHERE g.speed > 5) as moving_count,
  AVG(g.accuracy) as avg_accuracy
FROM "GpsMeasurement" g
JOIN "RotativoMeasurement" r ON r."sessionId" = g."sessionId"
  AND ABS(EXTRACT(EPOCH FROM (r.timestamp - g.timestamp))) < 1
WHERE g."sessionId" = $1
GROUP BY r.state
ORDER BY avg_speed DESC;
```

### Distance Covered: Rotativo ON vs OFF

```sql
WITH gps_with_rotativo AS (
  SELECT 
    g.timestamp,
    g.speed,
    g.latitude,
    g.longitude,
    r.state,
    LAG(g.latitude) OVER (ORDER BY g.timestamp) as prev_lat,
    LAG(g.longitude) OVER (ORDER BY g.timestamp) as prev_lon,
    LAG(r.state) OVER (ORDER BY g.timestamp) as prev_state
  FROM "GpsMeasurement" g
  JOIN "RotativoMeasurement" r ON r."sessionId" = g."sessionId"
    AND ABS(EXTRACT(EPOCH FROM (r.timestamp - g.timestamp))) < 1
  WHERE g."sessionId" = $1
),
distance_by_state AS (
  SELECT 
    COALESCE(prev_state, state) as rotativo_state,
    SUM(
      6371 * 2 * ASIN(SQRT(
        POWER(SIN((RADIANS(latitude - prev_lat) / 2)), 2) +
        COS(RADIANS(prev_lat)) * COS(RADIANS(latitude)) *
        POWER(SIN((RADIANS(longitude - prev_lon) / 2)), 2)
      ))
    ) as distance_km
  FROM gps_with_rotativo
  WHERE prev_lat IS NOT NULL
  GROUP BY COALESCE(prev_state, state)
)
SELECT 
  rotativo_state,
  distance_km,
  ROUND(distance_km::numeric / SUM(distance_km) OVER () * 100, 1) as percentage
FROM distance_by_state
ORDER BY distance_km DESC;
```

## CAN + Stability Correlation

### Engine Load vs Stability Events

```sql
SELECT 
  CASE 
    WHEN c."engineRpm" < 1500 THEN 'Low RPM'
    WHEN c."engineRpm" < 3000 THEN 'Medium RPM'
    ELSE 'High RPM'
  END as rpm_category,
  CASE 
    WHEN c."throttlePosition" < 20 THEN 'Light throttle'
    WHEN c."throttlePosition" < 60 THEN 'Medium throttle'
    ELSE 'Heavy throttle'
  END as throttle_category,
  AVG(st.accmag) as avg_accmag,
  MAX(st."si") as max_si,
  COUNT(*) FILTER (WHERE st."si" > 1.0) as high_si_events
FROM "CanMeasurement" c
JOIN "StabilityMeasurement" st ON st."sessionId" = c."sessionId"
  AND ABS(EXTRACT(EPOCH FROM (st.timestamp - c.timestamp))) < 0.5
WHERE c."sessionId" = $1
GROUP BY 
  CASE 
    WHEN c."engineRpm" < 1500 THEN 'Low RPM'
    WHEN c."engineRpm" < 3000 THEN 'Medium RPM'
    ELSE 'High RPM'
  END,
  CASE 
    WHEN c."throttlePosition" < 20 THEN 'Light throttle'
    WHEN c."throttlePosition" < 60 THEN 'Medium throttle'
    ELSE 'Heavy throttle'
  END
ORDER BY high_si_events DESC;
```

### ABS Events vs Stability SI

```sql
SELECT 
  CASE 
    WHEN c."absActive" = true THEN 'ABS Active'
    WHEN c."espActive" = true THEN 'ESP Active'
    ELSE 'Normal'
  END as safety_system,
  COUNT(*) as measurements,
  AVG(st."si") as avg_si,
  MAX(st."si") as max_si,
  AVG(st."accmag") as avg_accmag,
  AVG(c."brakePressure") as avg_brake_pressure,
  AVG(g.speed) as avg_speed
FROM "CanMeasurement" c
JOIN "StabilityMeasurement" st ON st."sessionId" = c."sessionId"
  AND ABS(EXTRACT(EPOCH FROM (st.timestamp - c.timestamp))) < 0.5
JOIN "GpsMeasurement" g ON g."sessionId" = c."sessionId"
  AND ABS(EXTRACT(EPOCH FROM (g.timestamp - c.timestamp))) < 0.5
WHERE c."sessionId" = $1
GROUP BY 
  CASE 
    WHEN c."absActive" = true THEN 'ABS Active'
    WHEN c."espActive" = true THEN 'ESP Active'
    ELSE 'Normal'
  END
ORDER BY max_si DESC;
```

## All Four Sensors: Full Correlation

### Driving Mode Classification

```sql
SELECT 
  CASE 
    WHEN r.state = 'ON' THEN 'Rotativo ON'
    ELSE 'Rotativo OFF'
  END as rotativo_mode,
  CASE 
    WHEN c."absActive" = true OR c."espActive" = true THEN 'Safety Active'
    WHEN c."brakePressure" > 50 THEN 'Braking'
    WHEN c."throttlePosition" > 50 THEN 'Accelerating'
    WHEN g.speed = 0 THEN 'Stationary'
    ELSE 'Normal'
  END as driving_state,
  COUNT(*) as samples,
  AVG(st."si") as avg_si,
  MAX(st."si") as max_si,
  AVG(g.speed) as avg_speed,
  AVG(c."engineRpm") as avg_rpm
FROM "CanMeasurement" c
JOIN "GpsMeasurement" g ON g."sessionId" = c."sessionId"
  AND ABS(EXTRACT(EPOCH FROM (g.timestamp - c.timestamp))) < 0.5
JOIN "StabilityMeasurement" st ON st."sessionId" = c."sessionId"
  AND ABS(EXTRACT(EPOCH FROM (st.timestamp - c.timestamp))) < 0.5
JOIN "RotativoMeasurement" r ON r."sessionId" = c."sessionId"
  AND ABS(EXTRACT(EPOCH FROM (r.timestamp - c.timestamp))) < 1
WHERE c."sessionId" = $1
GROUP BY 
  CASE 
    WHEN r.state = 'ON' THEN 'Rotativo ON'
    ELSE 'Rotativo OFF'
  END,
  CASE 
    WHEN c."absActive" = true OR c."espActive" = true THEN 'Safety Active'
    WHEN c."brakePressure" > 50 THEN 'Braking'
    WHEN c."throttlePosition" > 50 THEN 'Accelerating'
    WHEN g.speed = 0 THEN 'Stationary'
    ELSE 'Normal'
  END
ORDER BY samples DESC;
```

### Event Timeline

```sql
WITH all_events AS (
  -- High SI events
  SELECT 
    timestamp,
    'High SI' as event_type,
    "si" as severity,
    latitude,
    longitude
  FROM (
    SELECT 
      st.timestamp,
      st."si",
      g.latitude,
      g.longitude,
      ROW_NUMBER() OVER (PARTITION BY DATE_TRUNC('minute', st.timestamp) ORDER BY st."si" DESC) as rn
    FROM "StabilityMeasurement" st
    JOIN "GpsMeasurement" g ON g."sessionId" = st."sessionId"
      AND ABS(EXTRACT(EPOCH FROM (g.timestamp - st.timestamp))) < 1
    WHERE st."sessionId" = $1 AND st."si" > 1.0
  ) high_si
  WHERE rn = 1
  
  UNION ALL
  
  -- Rotativo state changes
  SELECT 
    timestamp,
    'Rotativo: ' || state as event_type,
    CASE WHEN state = 'ON' THEN 0.5 ELSE 0.1 END as severity,
    latitude,
    longitude
  FROM (
    SELECT 
      r.timestamp,
      r.state,
      LAG(r.state) OVER (ORDER BY r.timestamp) as prev_state,
      g.latitude,
      g.longitude
    FROM "RotativoMeasurement" r
    JOIN "GpsMeasurement" g ON g."sessionId" = r."sessionId"
      AND ABS(EXTRACT(EPOCH FROM (g.timestamp - r.timestamp))) < 1
    WHERE r."sessionId" = $1
  ) rot
  WHERE state != COALESCE(prev_state, state)
  
  UNION ALL
  
  -- Speed violations
  SELECT 
    timestamp,
    'Speed: ' || ROUND(speed::int::text) || 'km/h' as event_type,
    LEAST(speed / 100, 1) as severity,
    latitude,
    longitude
  FROM (
    SELECT 
      g.timestamp,
      g.speed,
      g.latitude,
      g.longitude,
      ROW_NUMBER() OVER (PARTITION BY DATE_TRUNC('minute', g.timestamp) ORDER BY g.speed DESC) as rn
    FROM "GpsMeasurement" g
    WHERE g."sessionId" = $1 AND g.speed > 80
  ) speeds
  WHERE rn = 1
)
SELECT 
  timestamp,
  event_type,
  severity,
  latitude,
  longitude
FROM all_events
ORDER BY timestamp
LIMIT 100;
```

## Time Windows

### Per-Minute Summary

```sql
WITH minute_data AS (
  SELECT 
    DATE_TRUNC('minute', g.timestamp) as minute,
    AVG(g.speed) as avg_speed,
    MAX(g.speed) as max_speed,
    AVG(st."si") as avg_si,
    MAX(st."si") as max_si,
    COUNT(DISTINCT r.state) as rotativo_states,
    AVG(c."engineRpm") as avg_rpm,
    AVG(c."vehicleSpeed") as avg_can_speed
  FROM "GpsMeasurement" g
  LEFT JOIN "StabilityMeasurement" st ON st."sessionId" = g."sessionId"
    AND ABS(EXTRACT(EPOCH FROM (st.timestamp - g.timestamp))) < 30
  LEFT JOIN "RotativoMeasurement" r ON r."sessionId" = g."sessionId"
    AND ABS(EXTRACT(EPOCH FROM (r.timestamp - g.timestamp))) < 30
  LEFT JOIN "CanMeasurement" c ON c."sessionId" = g."sessionId"
    AND ABS(EXTRACT(EPOCH FROM (c.timestamp - g.timestamp))) < 30
  WHERE g."sessionId" = $1
  GROUP BY DATE_TRUNC('minute', g.timestamp)
)
SELECT * FROM minute_data ORDER BY minute;
```

## Performance Considerations

1. Use time-window joins (e.g., `< 0.5` or `< 1` second) instead of exact matches
2. Prefer `LEFT JOIN` when data might be sparse
3. Use `DATE_TRUNC` for bucketing instead of multiple WHERE clauses
4. Index on `(sessionId, timestamp)` for all measurement tables
