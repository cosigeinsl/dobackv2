---
name: vehicle-data-quality-analysis
description: Comprehensive data quality analysis for vehicle telemetry. Detect corrupted data, sensor failures, calculation errors, and anomalies in GPS, Stability (IMU), Rotativo (PTO), and CAN bus data. Triggers: "data quality", "sensor issues", "corrupt data", "calculation errors", "SI problems", "roll pitch errors", "data validation", "sensor health", "anomaly detection", "data forensics".
license: MIT
version: 1.0.0
author: DobackSoft
tags: [data-quality, telemetry, sensor-health, anomaly-detection, forensics, GPS, stability, SI, IMU, data-validation]
user-invocable: true
allowed-tools: [Read, Grep, Glob, Bash, Task, Question]
---

# Vehicle Data Quality Analysis - DobackSoft V3

Comprehensive skill for analyzing telemetry data quality, detecting sensor failures, calculation errors, and data corruption. Covers GPS, Stability (IMU), Rotativo (PTO), and CAN bus with deep forensic analysis.

---

## Table of Contents

1. [Data Models Reference](#data-models-reference)
2. [GPS Quality Analysis](#gps-quality-analysis)
3. [Stability SI Analysis](#stability-si-analysis)
4. [Roll/Pitch/Yaw Analysis](#rollpitchyaw-analysis)
5. [Rotativo Analysis](#rotativo-analysis)
6. [Cross-Sensor Validation](#cross-sensor-validation)
7. [Calculation Verification](#calculation-verification)
8. [Anomaly Detection](#anomaly-detection)
9. [Session Quality Score](#session-quality-score)
10. [Vehicle Health Report](#vehicle-health-report)
11. [Common Issues Found](#common-issues-found)
12. [Thresholds Reference](#thresholds-reference)

---

## Data Models Reference

### GpsMeasurement
| Field | Type | Unit | Expected Range |
|-------|------|------|----------------|
| `latitude` | Float | degrees | -90 to 90 |
| `longitude` | Float | degrees | -180 to 180 |
| `altitude` | Float | meters | -500 to 9000 |
| `speed` | Float | km/h | 0 to 300 |
| `satellites` | Int | count | 0 to 32 |
| `hdop` | Float | - | 0.5 to 50 |
| `accuracy` | Float | meters | 0.1 to 100 |
| `heading` | Float | degrees | 0 to 360 |

### StabilityMeasurement
| Field | Type | Unit | Expected Range |
|-------|------|------|----------------|
| `ax`, `ay`, `az` | Float | g | -5 to 5 |
| `gx`, `gy`, `gz` | Float | °/s | -500 to 500 |
| `roll`, `pitch`, `yaw` | Float | degrees | -180 to 180 |
| `si` | Float | - | 0 to 10 |
| `accmag` | Float | g | 0 to 10 |
| `sif` | Float | - | 0 to 10 |
| `temperature` | Float | °C | -40 to 85 |

### RotativoMeasurement
| Field | Type | Expected Values |
|-------|------|-----------------|
| `state` | String | 'ON', 'OFF', '1', '0' |
| `key` | Int | 0, 1, 2 |

---

## GPS Quality Analysis

### GPS Data Completeness Check
```sql
SELECT 
  s.id as session_id,
  v.name as vehicle,
  COUNT(g.id) as total_gps,
  COUNT(g.id) FILTER (WHERE g.latitude IS NULL OR g.longitude IS NULL) as missing_coords,
  COUNT(g.id) FILTER (WHERE g.speed IS NULL) as missing_speed,
  COUNT(g.id) FILTER (WHERE g.timestamp IS NULL) as missing_timestamp,
  -- Invalid ranges
  COUNT(g.id) FILTER (WHERE g.latitude < -90 OR g.latitude > 90) as invalid_lat,
  COUNT(g.id) FILTER (WHERE g.longitude < -180 OR g.longitude > 180) as invalid_lon,
  COUNT(g.id) FILTER (WHERE g.speed < 0 OR g.speed > 300) as invalid_speed,
  -- Quality issues
  COUNT(g.id) FILTER (WHERE g.satellites < 4) as low_satellites,
  COUNT(g.id) FILTER (WHERE g.hdop > 10) as high_hdop,
  -- Zero values that shouldn't be zero
  COUNT(g.id) FILTER (WHERE g.latitude = 0 AND g.longitude = 0) as zero_coords
FROM "Session" s
JOIN "Vehicle" v ON v.id = s."vehicleId"
LEFT JOIN "GpsMeasurement" g ON g."sessionId" = s.id
WHERE s."organizationId" = $orgId
GROUP BY s.id, v.name
HAVING 
  COUNT(g.id) FILTER (WHERE g.latitude IS NULL) > 0 OR
  COUNT(g.id) FILTER (WHERE g.latitude < -90 OR g.latitude > 90) > 0 OR
  COUNT(g.id) FILTER (WHERE g.satellites < 4) > COUNT(g.id) * 0.2
ORDER BY total_gps DESC;
```

### GPS Coordinate Outliers (Using IQR Method)
```sql
WITH gps_data AS (
  SELECT 
    id,
    timestamp,
    latitude,
    longitude,
    speed,
    PERCENTILE_CONT(0.25) WITHIN GROUP (ORDER BY latitude) as lat_q1,
    PERCENTILE_CONT(0.75) WITHIN GROUP (ORDER BY latitude) as lat_q3,
    PERCENTILE_CONT(0.25) WITHIN GROUP (ORDER BY longitude) as lon_q1,
    PERCENTILE_CONT(0.75) WITHIN GROUP (ORDER BY longitude) as lon_q3
  FROM "GpsMeasurement"
  WHERE "sessionId" = $sessionId
  GROUP BY id, timestamp, latitude, longitude, speed
),
bounds AS (
  SELECT 
    lat_q1, lat_q3,
    lon_q1, lon_q3,
    (lat_q3 - lat_q1) * 3 as lat_iqr,
    (lon_q3 - lon_q1) * 3 as lon_iqr
  FROM gps_data
  LIMIT 1
)
SELECT 
  g.timestamp,
  g.latitude,
  g.longitude,
  g.speed,
  CASE 
    WHEN g.latitude < b.lat_q1 - b.lat_iqr OR g.latitude > b.lat_q3 + b.lat_iqr THEN 'LAT_OUTLIER'
    WHEN g.longitude < b.lon_q1 - b.lon_iqr OR g.longitude > b.lon_q3 + b.lon_iqr THEN 'LON_OUTLIER'
    WHEN g.speed < 0 OR g.speed > 250 THEN 'SPEED_OUTLIER'
  END as issue_type
FROM "GpsMeasurement" g, bounds b
WHERE g."sessionId" = $sessionId
  AND (
    g.latitude < b.lat_q1 - b.lat_iqr OR g.latitude > b.lat_q3 + b.lat_iqr OR
    g.longitude < b.lon_q1 - b.lon_iqr OR g.longitude > b.lon_q3 + b.lon_iqr OR
    g.speed < 0 OR g.speed > 250
  )
ORDER BY g.timestamp;
```

### GPS Speed Spikes (Impossible Accelerations)
```sql
WITH speed_analysis AS (
  SELECT 
    timestamp,
    speed,
    LAG(speed) OVER (ORDER BY timestamp) as prev_speed,
    LAG(timestamp) OVER (ORDER BY timestamp) as prev_ts,
    speed - LAG(speed) OVER (ORDER BY timestamp) as speed_delta,
    EXTRACT(EPOCH FROM (timestamp - LAG(timestamp) OVER (ORDER BY timestamp))) as time_delta
  FROM "GpsMeasurement"
  WHERE "sessionId" = $sessionId
)
SELECT 
  timestamp,
  speed,
  prev_speed,
  speed_delta,
  time_delta,
  ROUND(speed_delta / NULLIF(time_delta, 0), 2) as acceleration_kmh_per_s,
  CASE 
    WHEN speed_delta / NULLIF(time_delta, 0) > 50 THEN 'EXTREME_ACCELERATION'
    WHEN speed_delta / NULLIF(time_delta, 0) > 30 THEN 'HIGH_ACCELERATION'
    WHEN speed_delta / NULLIF(time_delta, 0) < -50 THEN 'EXTREME_BRAKING'
    WHEN speed_delta / NULLIF(time_delta, 0) < -30 THEN 'HIGH_BRAKING'
  END as anomaly_type
FROM speed_analysis
WHERE time_delta IS NOT NULL AND time_delta > 0
  AND (speed_delta / NULLIF(time_delta, 0) > 30 OR speed_delta / NULLIF(time_delta, 0) < -30)
ORDER BY ABS(speed_delta) DESC;
```

### GPS Gap Analysis
```sql
WITH gaps AS (
  SELECT 
    timestamp,
    LEAD(timestamp) OVER (ORDER BY timestamp) as next_ts,
    EXTRACT(EPOCH FROM (LEAD(timestamp) OVER (ORDER BY timestamp) - timestamp)) as gap_seconds
  FROM "GpsMeasurement"
  WHERE "sessionId" = $sessionId
)
SELECT 
  CASE 
    WHEN gap_seconds <= 1 THEN 'PERFECT'
    WHEN gap_seconds <= 2 THEN 'GOOD'
    WHEN gap_seconds <= 5 THEN 'NORMAL'
    WHEN gap_seconds <= 10 THEN 'ACCEPTABLE'
    WHEN gap_seconds <= 30 THEN 'MODERATE_GAP'
    WHEN gap_seconds <= 60 THEN 'LARGE_GAP'
    WHEN gap_seconds <= 300 THEN 'CRITICAL_GAP'
    ELSE 'SESSION_BREAK'
  END as gap_category,
  COUNT(*) as count,
  ROUND(AVG(gap_seconds), 2) as avg_gap
FROM gaps
WHERE gap_seconds IS NOT NULL
GROUP BY 1
ORDER BY MIN(gap_seconds);
```

---

## Stability SI Analysis

### SI Value Distribution Check
```sql
SELECT 
  CASE 
    WHEN "si" < 0 THEN 'NEGATIVE_SI_ERROR'
    WHEN "si" = 0 THEN 'ZERO_SI'
    WHEN "si" < 0.3 THEN 'NORMAL'
    WHEN "si" < 0.5 THEN 'LOW'
    WHEN "si" < 0.8 THEN 'MODERATE'
    WHEN "si" < 1.0 THEN 'NOTABLE'
    WHEN "si" < 1.5 THEN 'HIGH'
    WHEN "si" < 2.0 THEN 'SEVERE'
    WHEN "si" < 5.0 THEN 'CRITICAL'
    WHEN "si" < 10.0 THEN 'EXTREME'
    ELSE 'IMPOSSIBLE_SI'
  END as si_category,
  COUNT(*) as count,
  ROUND(COUNT(*)::numeric / SUM(COUNT(*)) OVER () * 100, 2) as percentage
FROM "StabilityMeasurement"
WHERE "sessionId" = $sessionId
GROUP BY 1
ORDER BY MIN(
  CASE 
    WHEN "si" < 0 THEN 0
    WHEN "si" = 0 THEN 1
    WHEN "si" < 0.3 THEN 2
    WHEN "si" < 0.5 THEN 3
    WHEN "si" < 0.8 THEN 4
    WHEN "si" < 1.0 THEN 5
    WHEN "si" < 1.5 THEN 6
    WHEN "si" < 2.0 THEN 7
    WHEN "si" < 5.0 THEN 8
    WHEN "si" < 10.0 THEN 9
    ELSE 10
  END
);
```

### SI Calculation Verification
```sql
-- Verify SI calculation: SI should be derived from accmag, roll, pitch
-- SI ≈ sqrt(accmag^2 + (roll/45)^2 + (pitch/45)^2)
SELECT 
  timestamp,
  "si",
  "accmag",
  roll,
  pitch,
  yaw,
  -- Expected SI calculation
  SQRT(POWER(COALESCE("accmag", 0), 2) + POWER(COALESCE(roll, 0) / 45, 2) + POWER(COALESCE(pitch, 0) / 45, 2)) as calculated_si,
  -- Difference
  ABS("si" - SQRT(POWER(COALESCE("accmag", 0), 2) + POWER(COALESCE(roll, 0) / 45, 2) + POWER(COALESCE(pitch, 0) / 45, 2))) as si_difference,
  CASE 
    WHEN "si" < 0 THEN 'NEGATIVE_SI'
    WHEN "si" > 10 THEN 'IMPOSSIBLE_SI'
    WHEN ABS("si" - SQRT(POWER(COALESCE("accmag", 0), 2) + POWER(COALESCE(roll, 0) / 45, 2) + POWER(COALESCE(pitch, 0) / 45, 2))) > 0.5 THEN 'CALCULATION_MISMATCH'
    WHEN "accmag" IS NULL OR roll IS NULL OR pitch IS NULL THEN 'MISSING_COMPONENTS'
  END as issue_type
FROM "StabilityMeasurement"
WHERE "sessionId" = $sessionId
  AND ("si" < 0 OR "si" > 10 OR "accmag" IS NULL OR roll IS NULL OR pitch IS NULL)
ORDER BY "si" DESC;
```

### SI Filter Verification (sif field)
```sql
-- sif should be a filtered version of si (moving average or similar)
SELECT 
  timestamp,
  "si",
  "sif",
  COALESCE("sif", 0) - COALESCE("si", 0) as si_sif_diff,
  CASE 
    WHEN "sif" IS NULL THEN 'MISSING_SIF'
    WHEN "sif" < 0 THEN 'NEGATIVE_SIF'
    WHEN "sif" > "si" * 1.5 THEN 'SIF_HIGHER_THAN_SI'
    WHEN "si" > 0 AND "sif" = 0 THEN 'SIF_ZERO_WHEN_SI_NONZERO'
  END as issue
FROM "StabilityMeasurement"
WHERE "sessionId" = $sessionId
  AND ("sif" IS NULL OR "sif" < 0 OR "sif" > "si" * 1.5 OR ("si" > 0 AND "sif" = 0))
ORDER BY "si" DESC;
```

### Accelerometer Values Check
```sql
SELECT 
  timestamp,
  ax,
  ay,
  az,
  accmag,
  CASE 
    WHEN ax IS NULL OR ay IS NULL OR az IS NULL THEN 'MISSING_AXIS'
    WHEN ax < -10 OR ax > 10 THEN 'AX_OUT_OF_RANGE'
    WHEN ay < -10 OR ay > 10 THEN 'AY_OUT_OF_RANGE'
    WHEN az < -10 OR az > 10 THEN 'AZ_OUT_OF_RANGE'
    WHEN accmag IS NULL THEN 'MISSING_ACCMAG'
    WHEN accmag < 0 THEN 'NEGATIVE_ACCMAG'
    WHEN accmag > 10 THEN 'EXTREME_ACCMAG'
    -- Verify accmag calculation
    WHEN ABS(accmag - SQRT(ax*ax + ay*ay + az*az)) > 0.1 THEN 'ACCMAG_CALC_ERROR'
  END as issue_type,
  SQRT(ax*ax + ay*ay + az*az) as calculated_accmag
FROM "StabilityMeasurement"
WHERE "sessionId" = $sessionId
  AND (
    ax < -10 OR ax > 10 OR
    ay < -10 OR ay > 10 OR
    az < -10 OR az > 10 OR
    accmag IS NULL OR
    accmag < 0 OR
    accmag > 10 OR
    ABS(accmag - SQRT(ax*ax + ay*ay + az*az)) > 0.1
  )
ORDER BY accmag DESC;
```

---

## Roll/Pitch/Yaw Analysis

### Angle Range Validation
```sql
SELECT 
  timestamp,
  roll,
  pitch,
  yaw,
  CASE 
    WHEN roll IS NULL THEN 'MISSING_ROLL'
    WHEN pitch IS NULL THEN 'MISSING_PITCH'
    WHEN yaw IS NULL THEN 'MISSING_YAW'
    WHEN roll < -180 OR roll > 180 THEN 'ROLL_OUT_OF_RANGE'
    WHEN pitch < -90 OR pitch > 90 THEN 'PITCH_OUT_OF_RANGE'
    WHEN yaw < -180 OR yaw > 180 THEN 'YAW_OUT_OF_RANGE'
    -- Sudden changes indicate sensor noise
    WHEN ABS(roll - LAG(roll) OVER (ORDER BY timestamp)) > 90 THEN 'ROLL_SPIKE'
    WHEN ABS(pitch - LAG(pitch) OVER (ORDER BY timestamp)) > 45 THEN 'PITCH_SPIKE'
  END as issue_type
FROM "StabilityMeasurement"
WHERE "sessionId" = $sessionId
  AND (roll IS NULL OR pitch IS NULL OR yaw IS NULL OR roll < -180 OR roll > 180 OR pitch < -90 OR pitch > 90 OR yaw < -180 OR yaw > 180)
ORDER BY timestamp;
```

### Angular Velocity (Gyroscope) Check
```sql
SELECT 
  timestamp,
  gx,
  gy,
  gz,
  CASE 
    WHEN gx IS NULL OR gy IS NULL OR gz IS NULL THEN 'MISSING_GYRO'
    WHEN ABS(gx) > 1000 THEN 'GX_EXTREME'
    WHEN ABS(gy) > 1000 THEN 'GY_EXTREME'
    WHEN ABS(gz) > 1000 THEN 'GZ_EXTREME'
    -- High angular velocity without corresponding angle change
    WHEN ABS(gx) > 500 AND ABS(roll - LAG(roll) OVER (ORDER BY timestamp)) < 1 THEN 'GYRO_ANGLE_MISMATCH'
  END as issue_type
FROM "StabilityMeasurement"
WHERE "sessionId" = $sessionId
  AND (gx IS NULL OR gy IS NULL OR gz IS NULL OR ABS(gx) > 500 OR ABS(gy) > 500 OR ABS(gz) > 500)
ORDER BY ABS(gx) DESC, ABS(gy)) DESC, ABS(gz) DESC;
```

---

## Rotativo Analysis

### Rotativo State Validation
```sql
SELECT 
  state,
  COUNT(*) as count,
  CASE 
    WHEN state NOT IN ('ON', 'OFF', '1', '0', 'on', 'off') THEN 'INVALID_STATE'
    WHEN state = '' OR state IS NULL THEN 'NULL_OR_EMPTY_STATE'
  END as issue_type
FROM "RotativoMeasurement"
WHERE "sessionId" = $sessionId
GROUP BY state;
```

### Rotativo Transitions Analysis
```sql
WITH transitions AS (
  SELECT 
    timestamp,
    state,
    LAG(state) OVER (ORDER BY timestamp) as prev_state,
    LEAD(state) OVER (ORDER BY timestamp) as next_state
  FROM "RotativoMeasurement"
  WHERE "sessionId" = $sessionId
)
SELECT 
  prev_state || ' -> ' || state as transition,
  COUNT(*) as count,
  CASE 
    WHEN prev_state = state THEN 'DUPLICATE_STATE'
    WHEN prev_state IS NULL AND state IS NOT NULL THEN 'FIRST_TRANSITION'
    WHEN state IS NULL AND prev_state IS NOT NULL THEN 'NULL_STATE'
  END as issue_type
FROM transitions
WHERE prev_state IS NOT NULL
GROUP BY prev_state, state
ORDER BY count DESC;
```

### Rotativo vs GPS Speed Correlation
```sql
SELECT 
  r.timestamp,
  r.state as rotativo_state,
  g.speed as gps_speed,
  CASE 
    WHEN r.state IN ('ON', '1') AND g.speed > 20 THEN 'ROTATIVO_ON_BUT_MOVING_FAST'
    WHEN r.state IN ('OFF', '0') AND g.speed = 0 THEN 'ROTATIVO_OFF_BUT_STOPPED_UNEXPECTED'
  END as issue
FROM "RotativoMeasurement" r
JOIN "GpsMeasurement" g ON g."sessionId" = r."sessionId"
  AND ABS(EXTRACT(EPOCH FROM (r.timestamp - g.timestamp))) < 1
WHERE r."sessionId" = $sessionId
  AND (
    (r.state IN ('ON', '1') AND g.speed > 20) OR
    (r.state IN ('OFF', '0') AND g.speed = 0)
  )
ORDER BY r.timestamp;
```

---

## Cross-Sensor Validation

### GPS vs Stability Timestamp Alignment
```sql
-- Check if GPS and Stability data are temporally aligned
SELECT 
  g.timestamp as gps_time,
  st.timestamp as stability_time,
  EXTRACT(EPOCH FROM (st.timestamp - g.timestamp)) as time_diff_ms,
  CASE 
    WHEN ABS(EXTRACT(EPOCH FROM (st.timestamp - g.timestamp))) > 5000 THEN 'LARGE_TIME_GAP'
    WHEN st.timestamp < g.timestamp - INTERVAL '1 second' THEN 'STABILITY_BEFORE_GPS'
    WHEN st.timestamp > g.timestamp + INTERVAL '1 second' THEN 'STABILITY_AFTER_GPS'
  END as alignment_issue
FROM "GpsMeasurement" g
JOIN "StabilityMeasurement" st ON st."sessionId" = g."sessionId"
WHERE g."sessionId" = $sessionId
  AND ABS(EXTRACT(EPOCH FROM (st.timestamp - g.timestamp))) > 1000
ORDER BY ABS(EXTRACT(EPOCH FROM (st.timestamp - g.timestamp))) DESC
LIMIT 100;
```

### Speed Consistency (GPS vs CAN)
```sql
SELECT 
  g.timestamp as gps_time,
  g.speed as gps_speed,
  c."vehicleSpeed" as can_speed,
  ABS(g.speed - COALESCE(c."vehicleSpeed", 0)) as speed_diff,
  CASE 
    WHEN ABS(g.speed - COALESCE(c."vehicleSpeed", 0)) > 20 THEN 'LARGE_SPEED_MISMATCH'
    WHEN g.speed > 0 AND c."vehicleSpeed" = 0 THEN 'GPS_MOVING_CAN_STOPPED'
    WHEN g.speed = 0 AND c."vehicleSpeed" > 0 THEN 'GPS_STOPPED_CAN_MOVING'
  END as issue_type
FROM "GpsMeasurement" g
LEFT JOIN "CanMeasurement" c ON c."sessionId" = g."sessionId"
  AND ABS(EXTRACT(EPOCH FROM (c.timestamp - g.timestamp))) < 1
WHERE g."sessionId" = $sessionId
  AND (ABS(g.speed - COALESCE(c."vehicleSpeed", 0)) > 20 OR (g.speed > 0 AND c."vehicleSpeed" = 0) OR (g.speed = 0 AND c."vehicleSpeed" > 0))
ORDER BY speed_diff DESC
LIMIT 50;
```

---

## Calculation Verification

### Verify SI Formula Implementation
```sql
-- SI should be calculated as: SI = sqrt(accmag^2 + (roll/45)^2 + (pitch/45)^2)
-- This query shows where calculation might be wrong
SELECT 
  id,
  timestamp,
  "si",
  "accmag",
  roll,
  pitch,
  SQRT(POWER(COALESCE("accmag", 0), 2) + POWER(COALESCE(roll, 0) / 45.0, 2) + POWER(COALESCE(pitch, 0) / 45.0, 2)) as expected_si,
  CASE 
    WHEN "si" IS NULL THEN 'NULL_SI'
    WHEN "si" < 0 THEN 'NEGATIVE_SI'
    WHEN ABS("si" - SQRT(POWER(COALESCE("accmag", 0), 2) + POWER(COALESCE(roll, 0) / 45.0, 2) + POWER(COALESCE(pitch, 0) / 45.0, 2))) > 0.01 
    THEN 'CALCULATION_ERROR'
  END as issue
FROM "StabilityMeasurement"
WHERE "sessionId" = $sessionId
  AND ("si" IS NULL OR "si" < 0 OR ABS("si" - SQRT(POWER(COALESCE("accmag", 0), 2) + POWER(COALESCE(roll, 0) / 45.0, 2) + POWER(COALESCE(pitch, 0) / 45.0, 2))) > 0.01)
ORDER BY "si" DESC;
```

### Verify accmag Calculation
```sql
-- accmag should be: sqrt(ax^2 + ay^2 + az^2)
SELECT 
  id,
  timestamp,
  ax,
  ay,
  az,
  accmag,
  SQRT(ax*ax + ay*ay + az*az) as expected_accmag,
  CASE 
    WHEN accmag IS NULL THEN 'NULL_ACCMAG'
    WHEN accmag < 0 THEN 'NEGATIVE_ACCMAG'
    WHEN ABS(accmag - SQRT(ax*ax + ay*ay + az*az)) > 0.01 THEN 'CALCULATION_ERROR'
  END as issue
FROM "StabilityMeasurement"
WHERE "sessionId" = $sessionId
  AND (accmag IS NULL OR ABS(accmag - SQRT(ax*ax + ay*ay + az*az)) > 0.01)
ORDER BY accmag DESC;
```

---

## Anomaly Detection

### Multi-Sensor Anomaly Detection
```sql
SELECT 
  g.timestamp,
  g.speed as gps_speed,
  st."si",
  st.roll,
  st.pitch,
  st.accmag,
  CASE 
    WHEN st."si" > 2.0 AND g.speed < 10 THEN 'HIGH SI BUT SLOW'
    WHEN st."si" > 1.5 AND g.speed > 100 THEN 'HIGH SI AT HIGH SPEED'
    WHEN ABS(st.roll) > 45 AND ABS(g.speed) < 5 THEN 'HIGH ROLL BUT STOPPED'
    WHEN st."accmag" > 3 AND g.speed < 2 THEN 'HIGH ACCEL BUT STOPPED'
    WHEN st."si" > st."sif" * 2 THEN 'SI_SIF_MISMATCH'
  END as anomaly_type
FROM "GpsMeasurement" g
JOIN "StabilityMeasurement" st ON st."sessionId" = g."sessionId"
  AND ABS(EXTRACT(EPOCH FROM (st.timestamp - g.timestamp))) < 0.5
WHERE g."sessionId" = $sessionId
  AND (
    (st."si" > 2.0 AND g.speed < 10) OR
    (st."si" > 1.5 AND g.speed > 100) OR
    (ABS(st.roll) > 45 AND ABS(g.speed) < 5) OR
    (st."accmag" > 3 AND g.speed < 2) OR
    (st."si" > st."sif" * 2)
  )
ORDER BY st."si" DESC;
```

### Statistical Outliers (Z-Score Method)
```sql
WITH stats AS (
  SELECT 
    AVG("si") as mean_si,
    STDDEV("si") as stddev_si,
    AVG(roll) as mean_roll,
    STDDEV(roll) as stddev_roll
  FROM "StabilityMeasurement"
  WHERE "sessionId" = $sessionId
)
SELECT 
  st.timestamp,
  st."si",
  st.roll,
  st.pitch,
  (st."si" - s.mean_si) / NULLIF(s.stddev_si, 0) as si_zscore,
  (st.roll - s.mean_roll) / NULLIF(s.stddev_roll, 0) as roll_zscore,
  CASE 
    WHEN ABS((st."si" - s.mean_si) / NULLIF(s.stddev_si, 0)) > 3 THEN 'SI_OUTLIER'
    WHEN ABS((st.roll - s.mean_roll) / NULLIF(s.stddev_roll, 0)) > 3 THEN 'ROLL_OUTLIER'
  END as anomaly_type
FROM "StabilityMeasurement" st, stats s
WHERE st."sessionId" = $sessionId
  AND (
    ABS((st."si" - s.mean_si) / NULLIF(s.stddev_si, 0)) > 3 OR
    ABS((st.roll - s.mean_roll) / NULLIF(s.stddev_roll, 0)) > 3
  )
ORDER BY st."si" DESC;
```

---

## Session Quality Score

### Complete Session Quality Assessment
```sql
WITH session_stats AS (
  SELECT 
    s.id,
    v.name as vehicle,
    -- GPS metrics
    COUNT(g.id) as gps_count,
    COUNT(g.id) FILTER (WHERE g.satellites >= 8) as gps_excellent,
    COUNT(g.id) FILTER (WHERE g.satellites < 4) as gps_poor,
    COUNT(g.id) FILTER (WHERE g.latitude = 0 AND g.longitude = 0) as gps_zero_coords,
    -- Stability metrics
    COUNT(st.id) as stability_count,
    COUNT(st.id) FILTER (WHERE st."si" < 0 OR st."si" > 10) as si_invalid,
    COUNT(st.id) FILTER (WHERE st.accmag IS NULL) as accmag_missing,
    COUNT(st.id) FILTER (WHERE st.roll IS NULL OR st.pitch IS NULL) as angle_missing,
    -- Rotativo
    COUNT(r.id) as rotativo_count,
    COUNT(r.id) FILTER (WHERE r.state NOT IN ('ON', 'OFF', '1', '0')) as rotativo_invalid,
    -- Events
    COUNT(e.id) as event_count,
    COUNT(e.id) FILTER (WHERE e.severity = 'GRAVE') as grave_events
  FROM "Session" s
  JOIN "Vehicle" v ON v.id = s."vehicleId"
  LEFT JOIN "GpsMeasurement" g ON g."sessionId" = s.id
  LEFT JOIN "StabilityMeasurement" st ON st."sessionId" = s.id
  LEFT JOIN "RotativoMeasurement" r ON r."sessionId" = s.id
  LEFT JOIN "stability_events" e ON e."session_id" = s.id
  WHERE s."organizationId" = $orgId
  GROUP BY s.id, v.name
)
SELECT 
  id,
  vehicle,
  gps_count,
  stability_count,
  rotativo_count,
  -- GPS Quality Score (0-100)
  ROUND(
    (gps_excellent::numeric / NULLIF(gps_count, 0) * 0.4 +
     (1 - gps_poor::numeric / NULLIF(gps_count, 0)) * 0.4 +
     (1 - gps_zero_coords::numeric / NULLIF(gps_count, 0)) * 0.2) * 100, 1
  ) as gps_quality_score,
  -- Stability Quality Score
  ROUND(
    (1 - si_invalid::numeric / NULLIF(stability_count, 0) * 0.3 +
     (1 - accmag_missing::numeric / NULLIF(stability_count, 0)) * 0.3 +
     (1 - angle_missing::numeric / NULLIF(stability_count, 0)) * 0.4) * 100, 1
  ) as stability_quality_score,
  -- Rotativo Quality Score
  ROUND(
    (1 - rotativo_invalid::numeric / NULLIF(rotativo_count, 0)) * 100, 1
  ) as rotativo_quality_score,
  -- Data completeness
  CASE 
    WHEN gps_count = 0 THEN 'NO_GPS'
    WHEN stability_count = 0 THEN 'NO_STABILITY'
    WHEN rotativo_count = 0 THEN 'NO_ROTATIVO'
    WHEN si_invalid > 0 THEN 'SI_ISSUES'
    WHEN gps_poor > gps_count * 0.2 THEN 'LOW_GPS_QUALITY'
    ELSE 'OK'
  END as data_health_status
FROM session_stats
ORDER BY gps_quality_score ASC, stability_quality_score ASC
LIMIT 50;
```

---

## Vehicle Health Report

### Complete Vehicle Health Check
```sql
SELECT 
  v.name,
  v.identifier,
  -- Session count
  COUNT(DISTINCT s.id) as sessions,
  -- GPS health
  ROUND(COUNT(g.id) FILTER (WHERE g.satellites >= 4)::numeric / NULLIF(COUNT(g.id), 0) * 100, 1) as gps_quality_pct,
  COUNT(g.id) FILTER (WHERE g.satellites < 4)::numeric / NULLIF(COUNT(g.id), 0) * 100 as gps_poor_pct,
  COUNT(g.id) FILTER (WHERE g.latitude = 0 AND g.longitude = 0) as gps_zero_coords,
  -- Stability health
  ROUND(AVG(st."si")::numeric, 4) as avg_si,
  COUNT(st.id) FILTER (WHERE st."si" < 0 OR st."si" > 10) as si_errors,
  COUNT(st.id) FILTER (WHERE st.accmag IS NULL) as accmag_missing,
  COUNT(st.id) FILTER (WHERE st.roll IS NULL OR st.pitch IS NULL) as angles_missing,
  -- Events
  COUNT(e.id) as total_events,
  COUNT(e.id) FILTER (WHERE e.severity = 'GRAVE') as grave_events,
  -- Violations
  COUNT(vv.id) as violations,
  -- Overall health
  CASE 
    WHEN COUNT(st.id) FILTER (WHERE st."si" < 0 OR st."si" > 10) > 0 THEN 'SI_CALC_ERROR'
    WHEN COUNT(st.id) FILTER (WHERE st.accmag IS NULL) > COUNT(st.id) * 0.1 THEN 'ACCMAG_MISSING'
    WHEN COUNT(g.id) FILTER (WHERE g.satellites < 4) > COUNT(g.id) * 0.2 THEN 'GPS_QUALITY_POOR'
    WHEN COUNT(e.id) FILTER (WHERE e.severity = 'GRAVE') > 10 THEN 'HIGH_RISK'
    ELSE 'HEALTHY'
  END as health_status
FROM "Vehicle" v
LEFT JOIN "Session" s ON s."vehicleId" = v.id AND s."organizationId" = $orgId
LEFT JOIN "GpsMeasurement" g ON g."sessionId" = s.id
LEFT JOIN "StabilityMeasurement" st ON st."sessionId" = s.id
LEFT JOIN "stability_events" e ON e."session_id" = s.id
LEFT JOIN "speed_violations" vv ON vv."sessionId" = s.id
WHERE v."organizationId" = $orgId
GROUP BY v.id, v.name, v.identifier
ORDER BY health_status ASC, si_errors DESC;
```

---

## Common Issues Found

### Issue Categories and Detection

| Issue | Detection Query | Likely Cause |
|-------|-----------------|--------------|
| **SI negative** | `si < 0` | Calculation bug in backend |
| **SI > 10** | `si > 10` | Sensor malfunction or calculation error |
| **accmag missing** | `accmag IS NULL` | Parsing error, missing field |
| **accmag wrong** | `accmag != sqrt(ax²+ay²+az²)` | Backend calculation error |
| **Roll/Pitch null** | `roll IS NULL OR pitch IS NULL` | Parsing or sensor issue |
| **GPS zero coords** | `latitude = 0 AND longitude = 0` | GPS not fixed, antenna issue |
| **Low satellites** | `satellites < 4` | GPS antenna placement |
| **Speed spikes** | `delta_speed/time > 30 km/h/s` | GPS noise or interpolation error |
| **Rotativo invalid** | `state NOT IN ('ON','OFF')` | Parsing error |
| **Timestamp gaps** | `gap > 30s` | Data upload interruption |

### Severity Classification

| Severity | Condition | Action Required |
|----------|-----------|-----------------|
| **CRITICAL** | SI < 0 OR SI > 10 | Fix backend calculation immediately |
| **HIGH** | accmag missing > 10% | Check parser, reprocess sessions |
| **HIGH** | GPS quality < 80% | Check GPS antenna |
| **MEDIUM** | Roll/Pitch null > 5% | Check IMU sensor |
| **MEDIUM** | Speed spikes > 10 | Review GPS data |
| **LOW** | Minor calculation mismatches | Log for investigation |

---

## Thresholds Reference

### GPS Quality Thresholds
| Metric | Warning | Critical | Action |
|--------|---------|----------|--------|
| Satellites avg | < 6 | < 4 | Check antenna |
| Poor quality % | > 10% | > 20% | Check antenna |
| Zero coordinates | > 0 | > 1% | Check GPS module |
| Speed gaps > 30s | > 5 | > 20 | Check data upload |

### Stability Quality Thresholds
| Metric | Warning | Critical | Action |
|--------|---------|----------|--------|
| SI negative | 0 | > 0 | Fix calculation |
| SI > 10 | 0 | > 0 | Check sensor |
| accmag missing | > 1% | > 10% | Check parser |
| Roll/Pitch missing | > 1% | > 5% | Check IMU |

### Data Completeness Thresholds
| Metric | Minimum | Warning | Critical |
|--------|---------|---------|----------|
| GPS points/session | 100 | < 1000 | < 100 |
| Stability points/session | 1000 | < 5000 | < 500 |
| Rotativo points/session | 10 | < 100 | < 10 |

---

## Quick Reference - Organization Analysis

### Full Organization Data Quality Report
```sql
-- Run this for organization-level analysis
WITH org_stats AS (
  SELECT 
    s."organizationId",
    COUNT(DISTINCT s.id) as sessions,
    COUNT(g.id) as gps_points,
    COUNT(st.id) as stability_points,
    COUNT(g.id) FILTER (WHERE g.satellites < 4) as gps_poor,
    COUNT(st.id) FILTER (WHERE st."si" < 0 OR st."si" > 10) as si_errors,
    COUNT(st.id) FILTER (WHERE st.accmag IS NULL) as accmag_missing,
    COUNT(e.id) as events,
    COUNT(e.id) FILTER (WHERE e.severity = 'GRAVE') as grave_events,
    COUNT(vv.id) as violations
  FROM "Session" s
  LEFT JOIN "GpsMeasurement" g ON g."sessionId" = s.id
  LEFT JOIN "StabilityMeasurement" st ON st."sessionId" = s.id
  LEFT JOIN "stability_events" e ON e."session_id" = s.id
  LEFT JOIN "speed_violations" vv ON vv."sessionId" = s.id
  WHERE s."organizationId" = $orgId
  GROUP BY s."organizationId"
)
SELECT 
  *,
  ROUND(gps_poor::numeric / NULLIF(gps_points, 0) * 100, 2) as gps_poor_pct,
  ROUND(si_errors::numeric / NULLIF(stability_points, 0) * 100, 2) as si_error_pct,
  ROUND(accmag_missing::numeric / NULLIF(stability_points, 0) * 100, 2) as accmag_missing_pct
FROM org_stats;
```

---

## Related Skills

- `vehicle-raw-data-analysis` - For telemetry data queries
- `systematic-debugging` - For root cause investigation
- `postgresql-best-practices` - For query optimization
