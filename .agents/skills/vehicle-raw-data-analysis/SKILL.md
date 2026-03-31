---
name: vehicle-raw-data-analysis
description: Analyze raw vehicle telemetry data (GPS, Stability, Rotativo, CAN). Use when querying vehicle sensor data, computing metrics, detecting anomalies, correlating sensor readings, or generating vehicle-by-vehicle reports. Triggers: "datos crudos", "telemetría", "análisis de sensores", "datos GPS", "datos estabilidad", "datos rotativo", "métricas de sensor", "raw data", "sensor data", "vehículo", "flota", "comparar vehículos", "informe vehículo".
license: MIT
version: 2.0.0
author: DobackSoft
tags: [telemetry, vehicle-data, GPS, stability, CAN, rotativo, sensors, metrics, fleet, vehicle-report, comparative-analysis]
user-invocable: true
allowed-tools: [Read, Grep, Glob, Bash, Task, Question]
---

# Vehicle Raw Data Analysis - DobackSoft V3

Comprehensive skill for analyzing raw vehicle telemetry data from the DobackSoft platform. Covers GPS, Stability (IMU), Rotativo (PTO), and CAN bus data with vehicle-by-vehicle analysis, anomaly detection, and comparative fleet metrics.

---

## Table of Contents

1. [Data Models](#data-models)
2. [Quick Reference Queries](#quick-reference-queries)
3. [Vehicle-by-Vehicle Analysis](#vehicle-by-vehicle-analysis)
4. [GPS Analysis](#gps-analysis)
5. [Stability Analysis](#stability-analysis)
6. [Rotativo Analysis](#rotativo-analysis)
7. [CAN Analysis](#can-analysis)
8. [Speed Violations](#speed-violations)
9. [Cross-Sensor Correlation](#cross-sensor-correlation)
10. [Session Analysis](#session-analysis)
11. [Organization & Fleet Analysis](#organization--fleet-analysis)
12. [Data Quality Assessment](#data-quality-assessment)
13. [Anomaly Detection](#anomaly-detection)
14. [Performance KPIs](#performance-kpis)
15. [Thresholds & Alerts](#thresholds--alerts)
16. [Index Recommendations](#index-recommendations)
17. [Common Pitfalls](#common-pitfalls)

---

## Data Models

### GpsMeasurement

Raw GPS readings from vehicles.

| Field | Type | Unit | Description |
|-------|------|------|-------------|
| `id` | String | - | UUID primary key |
| `latitude` | Float | degrees | WGS84 latitude |
| `longitude` | Float | degrees | WGS84 longitude |
| `altitude` | Float | meters | Altitude above sea level |
| `speed` | Float | km/h | Vehicle speed |
| `satellites` | Int | count | Number of satellites |
| `quality` | String? | - | GPS quality indicator |
| `hdop` | Float? | - | Horizontal Dilution of Precision |
| `heading` | Float? | degrees | Direction (0-360) |
| `accuracy` | Float? | meters | Position accuracy |
| `fix` | String? | - | Fix type: 2D, 3D, DGPS, RTK |
| `confidence` | Float? | 0-1 | Signal confidence |
| `timestamp` | DateTime | UTC | Measurement timestamp |
| `sessionId` | String | - | FK to Session |

### StabilityMeasurement

IMU (Inertial Measurement Unit) raw data.

| Field | Type | Unit | Description |
|-------|------|------|-------------|
| `ax`, `ay`, `az` | Float | g | Accelerometer axes |
| `gx`, `gy`, `gz` | Float | °/s | Gyroscope axes |
| `roll` | Float? | degrees | Roll angle |
| `pitch` | Float? | degrees | Pitch angle |
| `yaw` | Float? | degrees | Yaw angle |
| `si` | Float | - | Severity Index |
| `accmag` | Float | g | Acceleration magnitude |
| `sif` | Float? | - | Filtered Severity Index |
| `isDRSHigh` | Boolean | - | DRS triggered flag |
| `isLTRCritical` | Boolean | - | LTR critical state |
| `isLateralGForceHigh` | Boolean | - | High lateral G-force |
| `temperature` | Float? | °C | Sensor temperature |
| `microsds` | Float | - | Micro SD storage indicator |
| `sessionId` | String | - | FK to Session |

### RotativoMeasurement

PTO (Power Take-Off) state data.

| Field | Type | Description |
|-------|------|-------------|
| `id` | String | UUID primary key |
| `sessionId` | String | FK to Session |
| `timestamp` | DateTime | UTC timestamp |
| `state` | String | ON/OFF (or "1"/"0") |
| `key` | Int? | Key position |

### CanMeasurement

Vehicle CAN bus data.

| Field | Type | Unit | Description |
|-------|------|------|-------------|
| `engineRpm` | Float | RPM | Engine speed |
| `vehicleSpeed` | Float | km/h | Wheel speed |
| `fuelSystemStatus` | Float | - | Fuel system state |
| `absActive` | Boolean? | - | ABS active |
| `espActive` | Boolean? | - | ESP/ESC active |
| `brakePressure` | Float? | bar | Brake pressure |
| `throttlePosition` | Float? | % | Throttle position |
| `steeringAngle` | Float? | degrees | Steering angle |
| `gearPosition` | Int? | - | Current gear |
| `temperature` | Float? | °C | Engine temperature |

### stability_events

Detected stability events.

| Field | Type | Description |
|-------|------|-------------|
| `id` | String | UUID primary key |
| `session_id` | String | FK to Session |
| `timestamp` | DateTime | Event timestamp |
| `lat` | Float? | Latitude |
| `lon` | Float? | Longitude |
| `type` | String | Event type (e.g., VUELCO_LATERAL_IZQUIERDA) |
| `severity` | String | LEVE, MODERADA, GRAVE |
| `speed` | Float? | Speed at event |
| `details` | Json? | Additional details |
| `rotativoState` | Int? | Rotativo state |
| `keyType` | Int? | Operational key type |

### speed_violations

Detected speed violations.

| Field | Type | Description |
|-------|------|-------------|
| `id` | String | UUID primary key |
| `sessionId` | String | FK to Session |
| `vehicleId` | String | FK to Vehicle |
| `timestamp` | DateTime | Violation timestamp |
| `speed` | Float | Actual speed |
| `speedLimit` | Float | Speed limit |
| `excess` | Float | Speed excess |
| `violationType` | String | Type of violation |
| `roadType` | String | Road classification |
| `rotativoOn` | Boolean | Rotativo state |
| `inPark` | Boolean | In park zone |

---

## Quick Reference Queries

### Vehicle Summary (All Data)

```sql
SELECT 
  v.id,
  v.name,
  v.identifier,
  COUNT(DISTINCT s.id) as total_sessions,
  COUNT(g.id) as gps_points,
  COUNT(st.id) as stability_points,
  COUNT(r.id) as rotativo_points,
  COUNT(e.id) as stability_events,
  COUNT(vv.id) as speed_violations,
  MIN(s.startTime) as first_session,
  MAX(s.startTime) as last_session
FROM "Vehicle" v
LEFT JOIN "Session" s ON s."vehicleId" = v.id
LEFT JOIN "GpsMeasurement" g ON g."sessionId" = s.id
LEFT JOIN "StabilityMeasurement" st ON st."sessionId" = s.id
LEFT JOIN "RotativoMeasurement" r ON r."sessionId" = s.id
LEFT JOIN "stability_events" e ON e."session_id" = s.id
LEFT JOIN "speed_violations" vv ON vv."sessionId" = s.id
WHERE v."organizationId" = $orgId
GROUP BY v.id, v.name, v.identifier
ORDER BY total_sessions DESC;
```

### Session Quick Stats

```sql
SELECT 
  s.id,
  s.startTime,
  s.endTime,
  s.status,
  COUNT(g.id) as gps,
  COUNT(st.id) as stability,
  COUNT(r.id) as rotativo,
  COUNT(e.id) as events
FROM "Session" s
LEFT JOIN "GpsMeasurement" g ON g."sessionId" = s.id
LEFT JOIN "StabilityMeasurement" st ON st."sessionId" = s.id
LEFT JOIN "RotativoMeasurement" r ON r."sessionId" = s.id
LEFT JOIN "stability_events" e ON e."session_id" = s.id
WHERE s."vehicleId" = $vehicleId
GROUP BY s.id, s.startTime, s.endTime, s.status
ORDER BY s.startTime DESC
LIMIT 100;
```

---

## Vehicle-by-Vehicle Analysis

This is the **core analysis pattern** for individual vehicle assessment.

### Complete Vehicle Profile

```sql
-- VEHICLE PROFILE: All metrics in one query
WITH vehicle_base AS (
  SELECT 
    v.id,
    v.name,
    v.identifier,
    v.status,
    COUNT(DISTINCT s.id) as sessions,
    MIN(s.startTime) as first_session,
    MAX(s.startTime) as last_session
  FROM "Vehicle" v
  LEFT JOIN "Session" s ON s."vehicleId" = v.id
  WHERE v.id = $vehicleId
  GROUP BY v.id, v.name, v.identifier, v.status
),
gps_stats AS (
  SELECT 
    v.id,
    COUNT(g.id) as gps_points,
    ROUND(AVG(g.speed)::numeric, 2) as avg_speed,
    ROUND(MAX(g.speed)::numeric, 2) as max_speed,
    ROUND(AVG(g.satellites)::numeric, 1) as avg_satellites,
    COUNT(g.id) FILTER (WHERE g.satellites >= 8) as excellent_gps,
    COUNT(g.id) FILTER (WHERE g.satellites < 4) as poor_gps
  FROM "Vehicle" v
  JOIN "Session" s ON s."vehicleId" = v.id
  JOIN "GpsMeasurement" g ON g."sessionId" = s.id
  WHERE v.id = $vehicleId
  GROUP BY v.id
),
stability_stats AS (
  SELECT 
    v.id,
    COUNT(st.id) as stability_points,
    ROUND(AVG(st."si")::numeric, 4) as avg_si,
    ROUND(MAX(st."si")::numeric, 4) as max_si,
    ROUND(AVG(ABS(st.roll))::numeric, 2) as avg_abs_roll,
    ROUND(AVG(ABS(st.pitch))::numeric, 2) as avg_abs_pitch,
    COUNT(st.id) FILTER (WHERE st."si" > 1.5) as high_si_events
  FROM "Vehicle" v
  JOIN "Session" s ON s."vehicleId" = v.id
  JOIN "StabilityMeasurement" st ON st."sessionId" = s.id
  WHERE v.id = $vehicleId
  GROUP BY v.id
),
event_stats AS (
  SELECT 
    v.id,
    COUNT(e.id) as total_events,
    COUNT(e.id) FILTER (WHERE e.severity = 'GRAVE') as grave_events,
    COUNT(e.id) FILTER (WHERE e.severity = 'MODERADA') as moderada_events,
    COUNT(e.id) FILTER (WHERE e.severity = 'LEVE') as leve_events
  FROM "Vehicle" v
  JOIN "Session" s ON s."vehicleId" = v.id
  JOIN "stability_events" e ON e."session_id" = s.id
  WHERE v.id = $vehicleId
  GROUP BY v.id
),
rotativo_stats AS (
  SELECT 
    v.id,
    COUNT(r.id) as rotativo_points,
    COUNT(r.id) FILTER (WHERE r.state IN ('ON', '1')) as rotativo_on,
    COUNT(r.id) FILTER (WHERE r.state IN ('OFF', '0')) as rotativo_off
  FROM "Vehicle" v
  JOIN "Session" s ON s."vehicleId" = v.id
  JOIN "RotativoMeasurement" r ON r."sessionId" = s.id
  WHERE v.id = $vehicleId
  GROUP BY v.id
),
violation_stats AS (
  SELECT 
    v.id,
    COUNT(vv.id) as total_violations,
    COUNT(vv.id) FILTER (WHERE vv."violationType" = 'grave') as grave_violations,
    COUNT(vv.id) FILTER (WHERE vv."violationType" = 'moderada') as moderada_violations,
    ROUND(AVG(vv.excess)::numeric, 1) as avg_excess
  FROM "Vehicle" v
  JOIN "Session" s ON s."vehicleId" = v.id
  JOIN "speed_violations" vv ON vv."sessionId" = s.id
  WHERE v.id = $vehicleId
  GROUP BY v.id
)
SELECT 
  vb.*,
  gps.* EXCLUDE (id),
  stb.* EXCLUDE (id),
  ev.* EXCLUDE (id),
  rot.* EXCLUDE (id),
  viol.* EXCLUDE (id)
FROM vehicle_base vb
LEFT JOIN gps_stats gps ON gps.id = vb.id
LEFT JOIN stability_stats stb ON stb.id = vb.id
LEFT JOIN event_stats ev ON ev.id = vb.id
LEFT JOIN rotativo_stats rot ON rot.id = vb.id
LEFT JOIN violation_stats viol ON viol.id = vb.id;
```

### Vehicle GPS Quality Report

```sql
SELECT 
  v.name,
  v.identifier,
  COUNT(g.id) as total_gps,
  -- Quality distribution
  COUNT(g.id) FILTER (WHERE g.satellites >= 8) as excellent,
  COUNT(g.id) FILTER (WHERE g.satellites >= 5 AND g.satellites < 8) as good,
  COUNT(g.id) FILTER (WHERE g.satellites >= 4 AND g.satellites < 5) as acceptable,
  COUNT(g.id) FILTER (WHERE g.satellites < 4) as poor,
  -- Quality percentage
  ROUND(
    COUNT(g.id) FILTER (WHERE g.satellites >= 4)::numeric / 
    NULLIF(COUNT(g.id), 0) * 100, 1
  ) as quality_percentage,
  -- Accuracy stats
  ROUND(AVG(g.accuracy) FILTER (WHERE g.accuracy IS NOT NULL)::numeric, 2) as avg_accuracy,
  ROUND(MAX(g.accuracy) FILTER (WHERE g.accuracy IS NOT NULL)::numeric, 2) as max_accuracy
FROM "Vehicle" v
JOIN "Session" s ON s."vehicleId" = v.id
JOIN "GpsMeasurement" g ON g."sessionId" = s.id
WHERE v.id = $vehicleId
GROUP BY v.id, v.name, v.identifier;
```

### Vehicle Speed Analysis

```sql
SELECT 
  v.name,
  COUNT(g.id) as readings,
  ROUND(AVG(g.speed)::numeric, 2) as avg_speed,
  ROUND(MAX(g.speed)::numeric, 2) as max_speed,
  ROUND(MIN(g.speed)::numeric, 2) as min_speed,
  ROUND(STDDEV(g.speed)::numeric, 2) as stddev_speed,
  -- Speed distribution
  COUNT(g.id) FILTER (WHERE g.speed = 0) as stopped,
  COUNT(g.id) FILTER (WHERE g.speed > 0 AND g.speed <= 20) as slow,
  COUNT(g.id) FILTER (WHERE g.speed > 20 AND g.speed <= 40) as urban,
  COUNT(g.id) FILTER (WHERE g.speed > 40 AND g.speed <= 60) as interurban,
  COUNT(g.id) FILTER (WHERE g.speed > 60 AND g.speed <= 90) as highway,
  COUNT(g.id) FILTER (WHERE g.speed > 90) as overspeed
FROM "Vehicle" v
JOIN "Session" s ON s."vehicleId" = v.id
JOIN "GpsMeasurement" g ON g."sessionId" = s.id
WHERE v.id = $vehicleId
GROUP BY v.id, v.name;
```

### Vehicle Stability Analysis

```sql
SELECT 
  v.name,
  COUNT(st.id) as measurements,
  -- SI stats
  ROUND(AVG(st."si")::numeric, 4) as avg_si,
  ROUND(MAX(st."si")::numeric, 4) as max_si,
  ROUND(PERCENTILE_CONT(0.95) WITHIN GROUP (ORDER BY st."si")::numeric, 4) as p95_si,
  -- Angular stats
  ROUND(AVG(ABS(st.roll))::numeric, 2) as avg_abs_roll,
  ROUND(AVG(ABS(st.pitch))::numeric, 2) as avg_abs_pitch,
  ROUND(MAX(ABS(st.roll))::numeric, 2) as max_abs_roll,
  ROUND(MAX(ABS(st.pitch))::numeric, 2) as max_abs_pitch,
  -- SI distribution
  COUNT(st.id) FILTER (WHERE st."si" < 0.3) as si_normal,
  COUNT(st.id) FILTER (WHERE st."si" >= 0.3 AND st."si" < 0.5) as si_low,
  COUNT(st.id) FILTER (WHERE st."si" >= 0.5 AND st."si" < 0.8) as si_moderate,
  COUNT(st.id) FILTER (WHERE st."si" >= 0.8 AND st."si" < 1.0) as si_notable,
  COUNT(st.id) FILTER (WHERE st."si" >= 1.0 AND st."si" < 1.5) as si_high,
  COUNT(st.id) FILTER (WHERE st."si" >= 1.5 AND st."si" < 2.0) as si_severe,
  COUNT(st.id) FILTER (WHERE st."si" >= 2.0) as si_critical
FROM "Vehicle" v
JOIN "Session" s ON s."vehicleId" = v.id
JOIN "StabilityMeasurement" st ON st."sessionId" = s.id
WHERE v.id = $vehicleId
GROUP BY v.id, v.name;
```

### Vehicle Event Analysis

```sql
SELECT 
  v.name,
  COUNT(e.id) as total_events,
  -- By severity
  COUNT(e.id) FILTER (WHERE e.severity = 'GRAVE') as grave,
  COUNT(e.id) FILTER (WHERE e.severity = 'MODERADA') as moderada,
  COUNT(e.id) FILTER (WHERE e.severity = 'LEVE') as leve,
  -- By type (top 10)
  e.type,
  COUNT(*) as count
FROM "Vehicle" v
JOIN "Session" s ON s."vehicleId" = v.id
JOIN "stability_events" e ON e."session_id" = s.id
WHERE v.id = $vehicleId
GROUP BY v.id, v.name, e.type
ORDER BY count DESC
LIMIT 10;
```

### Vehicle Rotativo Analysis

```sql
SELECT 
  v.name,
  COUNT(r.id) as measurements,
  -- State distribution
  COUNT(r.id) FILTER (WHERE r.state IN ('ON', '1')) as rotativo_on,
  COUNT(r.id) FILTER (WHERE r.state IN ('OFF', '0')) as rotativo_off,
  ROUND(
    COUNT(r.id) FILTER (WHERE r.state IN ('ON', '1'))::numeric /
    NULLIF(COUNT(r.id), 0) * 100, 1
  ) as rotativo_on_percentage,
  -- Time analysis
  ROUND(
    SUM(
      EXTRACT(EPOCH FROM (
        LEAD(r.timestamp) OVER (PARTITION BY r."sessionId" ORDER BY r.timestamp) - r.timestamp
      ))
    ) FILTER (WHERE r.state IN ('ON', '1')) / 60, 1
  ) as rotativo_on_minutes,
  ROUND(
    SUM(
      EXTRACT(EPOCH FROM (
        LEAD(r.timestamp) OVER (PARTITION BY r."sessionId" ORDER BY r.timestamp) - r.timestamp
      ))
    ) FILTER (WHERE r.state IN ('OFF', '0')) / 60, 1
  ) as rotativo_off_minutes
FROM "Vehicle" v
JOIN "Session" s ON s."vehicleId" = v.id
JOIN "RotativoMeasurement" r ON r."sessionId" = s.id
WHERE v.id = $vehicleId
GROUP BY v.id, v.name;
```

### Vehicle Speed Violations

```sql
SELECT 
  v.name,
  COUNT(vv.id) as total_violations,
  -- By type
  COUNT(vv.id) FILTER (WHERE vv."violationType" = 'grave') as grave,
  COUNT(vv.id) FILTER (WHERE vv."violationType" = 'moderada') as moderada,
  COUNT(vv.id) FILTER (WHERE vv."violationType" = 'leve') as leve,
  -- Excess stats
  ROUND(AVG(vv.excess)::numeric, 1) as avg_excess,
  ROUND(MAX(vv.excess)::numeric, 1) as max_excess,
  -- By rotativo state
  COUNT(vv.id) FILTER (WHERE vv."rotativoOn" = true) as violations_rotativo_on,
  COUNT(vv.id) FILTER (WHERE vv."rotativoOn" = false) as violations_rotativo_off
FROM "Vehicle" v
JOIN "Session" s ON s."vehicleId" = v.id
JOIN "speed_violations" vv ON vv."sessionId" = s.id
WHERE v.id = $vehicleId
GROUP BY v.id, v.name;
```

---

## GPS Analysis

### GPS Session Statistics

```sql
SELECT 
  COUNT(*) as total_points,
  COUNT(DISTINCT DATE(timestamp)) as days,
  MIN(timestamp) as first_reading,
  MAX(timestamp) as last_reading,
  EXTRACT(EPOCH FROM (MAX(timestamp) - MIN(timestamp))) / 3600 as duration_hours,
  ROUND(AVG(speed)::numeric, 2) as avg_speed,
  ROUND(MAX(speed)::numeric, 2) as max_speed,
  ROUND(MIN(speed)::numeric, 2) as min_speed,
  ROUND(STDDEV(speed)::numeric, 2) as stddev_speed,
  ROUND(AVG(satellites)::numeric, 1) as avg_satellites,
  ROUND(AVG(accuracy) FILTER (WHERE accuracy IS NOT NULL)::numeric, 2) as avg_accuracy,
  COUNT(*) FILTER (WHERE satellites >= 8) as excellent_readings,
  COUNT(*) FILTER (WHERE satellites < 4) as poor_readings
FROM "GpsMeasurement"
WHERE "sessionId" = $sessionId;
```

### GPS Quality Metrics

```sql
SELECT 
  -- Quality counts
  COUNT(*) as total,
  COUNT(*) FILTER (WHERE satellites >= 8) as excellent,
  COUNT(*) FILTER (WHERE satellites >= 5 AND satellites < 8) as good,
  COUNT(*) FILTER (WHERE satellites >= 4 AND satellites < 5) as acceptable,
  COUNT(*) FILTER (WHERE satellites < 4) as poor,
  -- Quality percentages
  ROUND(COUNT(*) FILTER (WHERE satellites >= 8)::numeric / NULLIF(COUNT(*), 0) * 100, 1) as excellent_pct,
  ROUND(COUNT(*) FILTER (WHERE satellites < 4)::numeric / NULLIF(COUNT(*), 0) * 100, 1) as poor_pct,
  -- Accuracy stats
  ROUND(AVG(accuracy) FILTER (WHERE accuracy IS NOT NULL)::numeric, 2) as avg_accuracy,
  ROUND(MAX(accuracy) FILTER (WHERE accuracy IS NOT NULL)::numeric, 2) as max_accuracy,
  -- Fix type distribution
  COUNT(*) FILTER (WHERE fix = '3D') as fix_3d,
  COUNT(*) FILTER (WHERE fix = '2D') as fix_2d,
  COUNT(*) FILTER (WHERE fix = 'DGPS') as fix_dgps
FROM "GpsMeasurement"
WHERE "sessionId" = $sessionId;
```

### Distance Calculation (Haversine)

```sql
WITH ordered_gps AS (
  SELECT 
    latitude,
    longitude,
    timestamp,
    LAG(latitude) OVER (ORDER BY timestamp) as prev_lat,
    LAG(longitude) OVER (ORDER BY timestamp) as prev_lon
  FROM "GpsMeasurement"
  WHERE "sessionId" = $sessionId
),
distances AS (
  SELECT 
    6371 * 2 * ASIN(SQRT(
      POWER(SIN((RADIANS(latitude - prev_lat) / 2)), 2) +
      COS(RADIANS(prev_lat)) * COS(RADIANS(latitude)) *
      POWER(SIN((RADIANS(longitude - prev_lon) / 2)), 2)
    )) as segment_km
  FROM ordered_gps
  WHERE prev_lat IS NOT NULL
)
SELECT 
  ROUND(SUM(segment_km)::numeric, 3) as total_distance_km,
  ROUND(SUM(segment_km) FILTER (WHERE segment_km > 0.001)::numeric, 3) as moving_distance_km
FROM distances;
```

### GPS Speed Distribution

```sql
SELECT 
  CASE 
    WHEN speed = 0 THEN 'Detenido (0)'
    WHEN speed <= 10 THEN 'Muy lento (1-10)'
    WHEN speed <= 20 THEN 'Lento (11-20)'
    WHEN speed <= 30 THEN 'Urbano bajo (21-30)'
    WHEN speed <= 40 THEN 'Urbano alto (31-40)'
    WHEN speed <= 50 THEN 'Carretera baja (41-50)'
    WHEN speed <= 60 THEN 'Carretera alta (51-60)'
    WHEN speed <= 70 THEN 'Autopista baja (61-70)'
    WHEN speed <= 80 THEN 'Autopista media (71-80)'
    WHEN speed <= 90 THEN 'Autopista alta (81-90)'
    WHEN speed <= 100 THEN 'Exceso leve (91-100)'
    ELSE 'Exceso grave (>100)'
  END as speed_range,
  COUNT(*) as count,
  ROUND(COUNT(*)::numeric / SUM(COUNT(*)) OVER () * 100, 1) as percentage
FROM "GpsMeasurement"
WHERE "sessionId" = $sessionId
GROUP BY 1
ORDER BY MIN(
  CASE 
    WHEN speed = 0 THEN 0
    WHEN speed <= 10 THEN 1
    WHEN speed <= 20 THEN 2
    WHEN speed <= 30 THEN 3
    WHEN speed <= 40 THEN 4
    WHEN speed <= 50 THEN 5
    WHEN speed <= 60 THEN 6
    WHEN speed <= 70 THEN 7
    WHEN speed <= 80 THEN 8
    WHEN speed <= 90 THEN 9
    WHEN speed <= 100 THEN 10
    ELSE 11
  END
);
```

### GPS Gap Analysis

```sql
WITH gaps AS (
  SELECT 
    timestamp,
    latitude,
    longitude,
    speed,
    LEAD(timestamp) OVER (ORDER BY timestamp) as next_ts,
    EXTRACT(EPOCH FROM (
      LEAD(timestamp) OVER (ORDER BY timestamp) - timestamp
    )) as gap_seconds
  FROM "GpsMeasurement"
  WHERE "sessionId" = $sessionId
)
SELECT 
  CASE 
    WHEN gap_seconds <= 1 THEN 'Perfecto (<=1s)'
    WHEN gap_seconds <= 2 THEN 'Bueno (1-2s)'
    WHEN gap_seconds <= 5 THEN 'Normal (2-5s)'
    WHEN gap_seconds <= 10 THEN 'Aceptable (5-10s)'
    WHEN gap_seconds <= 30 THEN 'Moderado (10-30s)'
    WHEN gap_seconds <= 60 THEN 'Grande (30-60s)'
    ELSE 'Critico (>60s)'
  END as gap_category,
  COUNT(*) as count,
  ROUND(COUNT(*)::numeric / SUM(COUNT(*)) OVER () * 100, 2) as percentage
FROM gaps
WHERE gap_seconds IS NOT NULL AND gap_seconds > 0
GROUP BY 1
ORDER BY MIN(gap_seconds);
```

---

## Stability Analysis

### Stability Session Statistics

```sql
SELECT 
  COUNT(*) as total_measurements,
  -- SI stats
  ROUND(AVG("si")::numeric, 4) as avg_si,
  ROUND(MAX("si")::numeric, 4) as max_si,
  ROUND(PERCENTILE_CONT(0.5) WITHIN GROUP (ORDER BY "si")::numeric, 4) as median_si,
  ROUND(PERCENTILE_CONT(0.95) WITHIN GROUP (ORDER BY "si")::numeric, 4) as p95_si,
  ROUND(PERCENTILE_CONT(0.99) WITHIN GROUP (ORDER BY "si")::numeric, 4) as p99_si,
  -- Acceleration stats
  ROUND(AVG("accmag")::numeric, 4) as avg_accmag,
  ROUND(MAX("accmag")::numeric, 4) as max_accmag,
  ROUND(MIN("accmag")::numeric, 4) as min_accmag,
  -- Angular stats
  ROUND(AVG(ABS(roll))::numeric, 2) as avg_abs_roll,
  ROUND(MAX(ABS(roll))::numeric, 2) as max_abs_roll,
  ROUND(AVG(ABS(pitch))::numeric, 2) as avg_abs_pitch,
  ROUND(MAX(ABS(pitch))::numeric, 2) as max_abs_pitch,
  ROUND(AVG(ABS(yaw))::numeric, 2) as avg_abs_yaw,
  -- Flags
  COUNT(*) FILTER (WHERE "isDRSHigh" = true) as drs_high,
  COUNT(*) FILTER (WHERE "isLTRCritical" = true) as ltr_critical,
  COUNT(*) FILTER (WHERE "isLateralGForceHigh" = true) as lateral_g_high,
  -- Temperature
  ROUND(AVG(temperature) FILTER (WHERE temperature IS NOT NULL)::numeric, 1) as avg_temp
FROM "StabilityMeasurement"
WHERE "sessionId" = $sessionId;
```

### Stability SI Distribution

```sql
SELECT 
  CASE 
    WHEN "si" < 0.3 THEN 'Normal (<0.3)'
    WHEN "si" < 0.5 THEN 'Bajo (0.3-0.5)'
    WHEN "si" < 0.8 THEN 'Moderado (0.5-0.8)'
    WHEN "si" < 1.0 THEN 'Notable (0.8-1.0)'
    WHEN "si" < 1.5 THEN 'Alto (1.0-1.5)'
    WHEN "si" < 2.0 THEN 'Severo (1.5-2.0)'
    ELSE 'Critico (>2.0)'
  END as si_range,
  COUNT(*) as count,
  ROUND(COUNT(*)::numeric / SUM(COUNT(*)) OVER () * 100, 2) as percentage
FROM "StabilityMeasurement"
WHERE "sessionId" = $sessionId
GROUP BY 1
ORDER BY MIN(
  CASE 
    WHEN "si" < 0.3 THEN 1
    WHEN "si" < 0.5 THEN 2
    WHEN "si" < 0.8 THEN 3
    WHEN "si" < 1.0 THEN 4
    WHEN "si" < 1.5 THEN 5
    WHEN "si" < 2.0 THEN 6
    ELSE 7
  END
);
```

### Angular Velocity Analysis

```sql
SELECT 
  ROUND(AVG(ABS(gx))::numeric, 2) as avg_gx,
  ROUND(MAX(ABS(gx))::numeric, 2) as max_gx,
  ROUND(AVG(ABS(gy))::numeric, 2) as avg_gy,
  ROUND(MAX(ABS(gy))::numeric, 2) as max_gy,
  ROUND(AVG(ABS(gz))::numeric, 2) as avg_gz,
  ROUND(MAX(ABS(gz))::numeric, 2) as max_gz,
  -- Event detection
  COUNT(*) FILTER (WHERE ABS(gz) > 50) as sharp_turns,
  COUNT(*) FILTER (WHERE gy > 30) as hard_braking,
  COUNT(*) FILTER (WHERE ABS(gx) > 30) as extreme_pitch
FROM "StabilityMeasurement"
WHERE "sessionId" = $sessionId;
```

### Stability Events by Type

```sql
SELECT 
  type,
  severity,
  COUNT(*) as count,
  ROUND(COUNT(*)::numeric / SUM(COUNT(*)) OVER () * 100, 2) as percentage,
  ROUND(AVG(speed) FILTER (WHERE speed IS NOT NULL)::numeric, 2) as avg_speed_at_event,
  MIN(timestamp) as first_event,
  MAX(timestamp) as last_event
FROM "stability_events"
WHERE "session_id" = $sessionId
GROUP BY type, severity
ORDER BY count DESC;
```

---

## Rotativo Analysis

### Rotativo State Analysis

```sql
SELECT 
  state,
  COUNT(*) as measurements,
  COUNT(DISTINCT "sessionId") as sessions_with_state,
  ROUND(COUNT(*)::numeric / SUM(COUNT(*)) OVER () * 100, 2) as percentage
FROM "RotativoMeasurement"
WHERE "sessionId" = $sessionId
GROUP BY state
ORDER BY measurements DESC;
```

### Rotativo Time Analysis

```sql
WITH ordered_rotativo AS (
  SELECT 
    timestamp,
    state,
    LEAD(timestamp) OVER (ORDER BY timestamp) as next_ts
  FROM "RotativoMeasurement"
  WHERE "sessionId" = $sessionId
),
durations AS (
  SELECT 
    state,
    EXTRACT(EPOCH FROM (next_ts - timestamp)) as duration_seconds
  FROM ordered_rotativo
  WHERE next_ts IS NOT NULL
)
SELECT 
  state,
  COUNT(*) as transitions,
  ROUND(SUM(duration_seconds) / 60, 2) as total_minutes,
  ROUND(AVG(duration_seconds) / 60, 2) as avg_duration_min,
  ROUND(MIN(duration_seconds) / 60, 2) as min_duration_min,
  ROUND(MAX(duration_seconds) / 60, 2) as max_duration_min
FROM durations
GROUP BY state
ORDER BY total_minutes DESC;
```

### Rotativo Transitions

```sql
WITH transitions AS (
  SELECT 
    timestamp,
    state,
    LAG(state) OVER (ORDER BY timestamp) as prev_state
  FROM "RotativoMeasurement"
  WHERE "sessionId" = $sessionId
)
SELECT 
  prev_state || ' -> ' || state as transition,
  COUNT(*) as count,
  ROUND(COUNT(*)::numeric / SUM(COUNT(*)) OVER () * 100, 2) as percentage
FROM transitions
WHERE prev_state IS NOT NULL
GROUP BY prev_state, state
ORDER BY count DESC;
```

---

## CAN Analysis

### CAN Bus Statistics

```sql
SELECT 
  COUNT(*) as total_measurements,
  -- RPM stats
  ROUND(AVG("engineRpm")::numeric, 0) as avg_rpm,
  ROUND(MAX("engineRpm")::numeric, 0) as max_rpm,
  ROUND(MIN("engineRpm")::numeric, 0) as min_rpm,
  ROUND(PERCENTILE_CONT(0.5) WITHIN GROUP (ORDER BY "engineRpm")::numeric, 0) as median_rpm,
  -- Speed stats
  ROUND(AVG("vehicleSpeed")::numeric, 2) as avg_speed,
  ROUND(MAX("vehicleSpeed")::numeric, 2) as max_speed,
  -- Safety systems
  COUNT(*) FILTER (WHERE "absActive" = true) as abs_activations,
  COUNT(*) FILTER (WHERE "espActive" = true) as esp_activations,
  -- Brake/Throttle
  ROUND(AVG("brakePressure")::numeric, 2) as avg_brake_pressure,
  ROUND(MAX("brakePressure")::numeric, 2) as max_brake_pressure,
  ROUND(AVG("throttlePosition")::numeric, 2) as avg_throttle,
  -- Steering
  ROUND(AVG(ABS("steeringAngle"))::numeric, 2) as avg_abs_steering,
  ROUND(MAX(ABS("steeringAngle"))::numeric, 2) as max_abs_steering,
  -- Temperature
  ROUND(AVG(temperature) FILTER (WHERE temperature IS NOT NULL)::numeric, 1) as avg_temp,
  ROUND(MAX(temperature) FILTER (WHERE temperature IS NOT NULL)::numeric, 1) as max_temp
FROM "CanMeasurement"
WHERE "sessionId" = $sessionId;
```

### ABS/ESP Event Analysis

```sql
WITH abs_events AS (
  SELECT 
    timestamp,
    "vehicleSpeed",
    "brakePressure",
    "engineRpm",
    LAG("absActive") OVER (ORDER BY timestamp) as prev_abs
  FROM "CanMeasurement"
  WHERE "sessionId" = $sessionId
),
events AS (
  SELECT 
    timestamp as start_time,
    LEAD(timestamp) OVER (ORDER BY timestamp) as end_time,
    "vehicleSpeed",
    MAX("brakePressure") as max_brake
  FROM abs_events
  WHERE "absActive" = true AND (prev_abs = false OR prev_abs IS NULL)
  GROUP BY timestamp, "vehicleSpeed"
)
SELECT 
  COUNT(*) as abs_events,
  ROUND(AVG(
    EXTRACT(EPOCH FROM (end_time - start_time))
  ) FILTER (WHERE end_time IS NOT NULL), 2) as avg_duration_ms,
  ROUND(AVG("vehicleSpeed")::numeric, 2) as avg_speed_kmh,
  ROUND(AVG(max_brake)::numeric, 2) as avg_max_brake
FROM events;
```

### RPM Distribution

```sql
SELECT 
  CASE 
    WHEN "engineRpm" < 500 THEN 'Ralenti bajo (<500)'
    WHEN "engineRpm" < 1000 THEN 'Ralenti (500-1000)'
    WHEN "engineRpm" < 1500 THEN 'Bajo (1000-1500)'
    WHEN "engineRpm" < 2000 THEN 'Normal bajo (1500-2000)'
    WHEN "engineRpm" < 2500 THEN 'Normal (2000-2500)'
    WHEN "engineRpm" < 3000 THEN 'Normal alto (2500-3000)'
    WHEN "engineRpm" < 4000 THEN 'Alto (3000-4000)'
    WHEN "engineRpm" < 5000 THEN 'Muy alto (4000-5000)'
    ELSE 'Limite (>5000)'
  END as rpm_range,
  COUNT(*) as count,
  ROUND(COUNT(*)::numeric / SUM(COUNT(*)) OVER () * 100, 2) as percentage
FROM "CanMeasurement"
WHERE "sessionId" = $sessionId
GROUP BY 1
ORDER BY MIN(
  CASE 
    WHEN "engineRpm" < 500 THEN 1
    WHEN "engineRpm" < 1000 THEN 2
    WHEN "engineRpm" < 1500 THEN 3
    WHEN "engineRpm" < 2000 THEN 4
    WHEN "engineRpm" < 2500 THEN 5
    WHEN "engineRpm" < 3000 THEN 6
    WHEN "engineRpm" < 4000 THEN 7
    WHEN "engineRpm" < 5000 THEN 8
    ELSE 9
  END
);
```

---

## Speed Violations

### Violation Summary

```sql
SELECT 
  COUNT(*) as total_violations,
  -- By type
  COUNT(*) FILTER (WHERE "violationType" = 'grave') as grave,
  COUNT(*) FILTER (WHERE "violationType" = 'moderada') as moderada,
  COUNT(*) FILTER (WHERE "violationType" = 'leve') as leve,
  COUNT(*) FILTER (WHERE "violationType" = 'SPEED_EXCESS_NO_EVID') as no_evidence,
  -- Excess stats
  ROUND(AVG(excess)::numeric, 2) as avg_excess,
  ROUND(MAX(excess)::numeric, 2) as max_excess,
  -- By rotativo
  COUNT(*) FILTER (WHERE "rotativoOn" = true) as rotativo_on,
  COUNT(*) FILTER (WHERE "rotativoOn" = false) as rotativo_off,
  -- By location
  COUNT(*) FILTER (WHERE "inPark" = true) as in_park,
  COUNT(*) FILTER (WHERE "inPark" = false) as outside_park
FROM "speed_violations"
WHERE "sessionId" = $sessionId;
```

### Violation Distribution

```sql
SELECT 
  CASE 
    WHEN excess <= 5 THEN 'Muy leve (1-5 km/h)'
    WHEN excess <= 10 THEN 'Leve (6-10 km/h)'
    WHEN excess <= 15 THEN 'Moderado bajo (11-15 km/h)'
    WHEN excess <= 20 THEN 'Moderado (16-20 km/h)'
    WHEN excess <= 30 THEN 'Grave (21-30 km/h)'
    WHEN excess <= 50 THEN 'Muy grave (31-50 km/h)'
    ELSE 'Critico (>50 km/h)'
  END as excess_range,
  COUNT(*) as count,
  ROUND(COUNT(*)::numeric / SUM(COUNT(*)) OVER () * 100, 2) as percentage
FROM "speed_violations"
WHERE "sessionId" = $sessionId
GROUP BY 1
ORDER BY MIN(
  CASE 
    WHEN excess <= 5 THEN 1
    WHEN excess <= 10 THEN 2
    WHEN excess <= 15 THEN 3
    WHEN excess <= 20 THEN 4
    WHEN excess <= 30 THEN 5
    WHEN excess <= 50 THEN 6
    ELSE 7
  END
);
```

---

## Cross-Sensor Correlation

### Speed vs G-Forces

```sql
SELECT 
  CASE 
    WHEN g.speed < 20 THEN 'Slow'
    WHEN g.speed < 50 THEN 'Medium'
    WHEN g.speed < 80 THEN 'Fast'
    ELSE 'Very Fast'
  END as speed_category,
  COUNT(*) as measurements,
  ROUND(AVG(st."si")::numeric, 4) as avg_si,
  ROUND(MAX(st."si")::numeric, 4) as max_si,
  ROUND(AVG(st."accmag")::numeric, 4) as avg_accmag,
  ROUND(AVG(ABS(st.roll))::numeric, 2) as avg_abs_roll,
  ROUND(AVG(ABS(st.pitch))::numeric, 2) as avg_abs_pitch
FROM "GpsMeasurement" g
JOIN "StabilityMeasurement" st ON st."sessionId" = g."sessionId"
  AND ABS(EXTRACT(EPOCH FROM (st.timestamp - g.timestamp))) < 0.5
WHERE g."sessionId" = $sessionId
GROUP BY 1
ORDER BY MIN(g.speed);
```

### Rotativo vs Speed

```sql
SELECT 
  r.state as rotativo_state,
  COUNT(*) as measurements,
  ROUND(AVG(g.speed)::numeric, 2) as avg_speed,
  ROUND(MAX(g.speed)::numeric, 2) as max_speed,
  COUNT(*) FILTER (WHERE g.speed > 5) as moving_count
FROM "RotativoMeasurement" r
JOIN "GpsMeasurement" g ON g."sessionId" = r."sessionId"
  AND ABS(EXTRACT(EPOCH FROM (r.timestamp - g.timestamp))) < 1
WHERE r."sessionId" = $sessionId
GROUP BY r.state
ORDER BY avg_speed DESC;
```

### Full Multi-Sensor Correlation

```sql
SELECT 
  CASE 
    WHEN r.state IN ('ON', '1') THEN 'Rotativo ON'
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
  ROUND(AVG(st."si")::numeric, 4) as avg_si,
  ROUND(MAX(st."si")::numeric, 4) as max_si,
  ROUND(AVG(g.speed)::numeric, 2) as avg_speed,
  ROUND(AVG(c."engineRpm")::numeric, 0) as avg_rpm
FROM "CanMeasurement" c
JOIN "GpsMeasurement" g ON g."sessionId" = c."sessionId"
  AND ABS(EXTRACT(EPOCH FROM (g.timestamp - c.timestamp))) < 0.5
JOIN "StabilityMeasurement" st ON st."sessionId" = c."sessionId"
  AND ABS(EXTRACT(EPOCH FROM (st.timestamp - c.timestamp))) < 0.5
JOIN "RotativoMeasurement" r ON r."sessionId" = c."sessionId"
  AND ABS(EXTRACT(EPOCH FROM (r.timestamp - c.timestamp))) < 1
WHERE c."sessionId" = $sessionId
GROUP BY 1, 2
ORDER BY samples DESC;
```

---

## Session Analysis

### Session Data Quality Summary

```sql
SELECT 
  s.id as session_id,
  s.startTime,
  s.endTime,
  s.status,
  EXTRACT(EPOCH FROM (COALESCE(s.endTime, NOW()) - s.startTime)) / 60 as duration_minutes,
  -- Data counts
  COUNT(g.id) as gps_points,
  COUNT(st.id) as stability_points,
  COUNT(r.id) as rotativo_points,
  COUNT(e.id) as stability_events,
  COUNT(vv.id) as speed_violations,
  -- GPS quality
  ROUND(AVG(g.satellites)::numeric, 1) as avg_satellites,
  COUNT(g.id) FILTER (WHERE g.satellites >= 4) as good_gps,
  -- Stability quality
  ROUND(AVG(st."si")::numeric, 4) as avg_si,
  ROUND(MAX(st."si")::numeric, 4) as max_si
FROM "Session" s
LEFT JOIN "GpsMeasurement" g ON g."sessionId" = s.id
LEFT JOIN "StabilityMeasurement" st ON st."sessionId" = s.id
LEFT JOIN "RotativoMeasurement" r ON r."sessionId" = s.id
LEFT JOIN "stability_events" e ON e."session_id" = s.id
LEFT JOIN "speed_violations" vv ON vv."sessionId" = s.id
WHERE s."vehicleId" = $vehicleId
GROUP BY s.id, s.startTime, s.endTime, s.status
ORDER BY s.startTime DESC
LIMIT 100;
```

### Session Quality Score

```sql
WITH gps_quality AS (
  SELECT 
    "sessionId",
    COUNT(*) as total,
    COUNT(*) FILTER (WHERE satellites >= 4) as good
  FROM "GpsMeasurement"
  GROUP BY "sessionId"
),
stability_quality AS (
  SELECT 
    "sessionId",
    MAX("si") as max_si
  FROM "StabilityMeasurement"
  GROUP BY "sessionId"
)
SELECT 
  s.id,
  s.startTime,
  s.status,
  ROUND(
    (
      COALESCE(gps.good, 0)::numeric / NULLIF(gps.total, 0) * 0.4 +
      CASE WHEN COALESCE(st.max_si, 0) < 1.0 THEN 0.3 
           WHEN COALESCE(st.max_si, 0) < 1.5 THEN 0.2 
           ELSE 0.1 END +
      CASE WHEN s.status = 'COMPLETED' THEN 0.3 ELSE 0.1 END
    ) * 100, 1
  ) as quality_score,
  gps.total as gps_total,
  gps.good as gps_good,
  ROUND(gps.good::numeric / NULLIF(gps.total, 0) * 100, 1) as gps_quality_pct,
  st.max_si
FROM "Session" s
LEFT JOIN gps_quality gps ON gps."sessionId" = s.id
LEFT JOIN stability_quality st ON st."sessionId" = s.id
WHERE s."vehicleId" = $vehicleId
ORDER BY quality_score DESC
LIMIT 50;
```

---

## Organization & Fleet Analysis

### Fleet Summary

```sql
SELECT 
  o.name as organization,
  COUNT(DISTINCT v.id) as vehicles,
  COUNT(DISTINCT s.id) as sessions,
  SUM(
    EXTRACT(EPOCH FROM (COALESCE(s.endTime, NOW()) - s.startTime))
  ) / 3600 as total_hours,
  COUNT(g.id) as gps_points,
  COUNT(st.id) as stability_points,
  COUNT(e.id) as stability_events,
  COUNT(vv.id) as speed_violations
FROM "Organization" o
JOIN "Vehicle" v ON v."organizationId" = o.id
JOIN "Session" s ON s."vehicleId" = v.id
LEFT JOIN "GpsMeasurement" g ON g."sessionId" = s.id
LEFT JOIN "StabilityMeasurement" st ON st."sessionId" = s.id
LEFT JOIN "stability_events" e ON e."session_id" = s.id
LEFT JOIN "speed_violations" vv ON vv."sessionId" = s.id
WHERE o.id = $orgId
GROUP BY o.id, o.name;
```

### Vehicle Ranking

```sql
SELECT 
  v.name,
  v.identifier,
  COUNT(DISTINCT s.id) as sessions,
  COUNT(e.id) as stability_events,
  COUNT(e.id) FILTER (WHERE e.severity = 'GRAVE') as grave_events,
  COUNT(vv.id) as speed_violations,
  ROUND(AVG(st."si")::numeric, 4) as avg_si,
  ROUND(MAX(st."si")::numeric, 4) as max_si,
  -- Risk score
  ROUND(
    (
      COUNT(e.id) FILTER (WHERE e.severity = 'GRAVE') * 10 +
      COUNT(vv.id) * 2 +
      MAX(st."si") * 5
    )::numeric / NULLIF(COUNT(DISTINCT s.id), 0), 2
  ) as risk_score
FROM "Vehicle" v
LEFT JOIN "Session" s ON s."vehicleId" = v.id
LEFT JOIN "stability_events" e ON e."session_id" = s.id
LEFT JOIN "StabilityMeasurement" st ON st."sessionId" = s.id
LEFT JOIN "speed_violations" vv ON vv."sessionId" = s.id
WHERE v."organizationId" = $orgId
GROUP BY v.id, v.name, v.identifier
ORDER BY risk_score DESC NULLS LAST;
```

### Comparative Analysis

```sql
SELECT 
  v.name,
  -- GPS metrics
  ROUND(AVG(g.speed)::numeric, 2) as avg_speed,
  ROUND(MAX(g.speed)::numeric, 2) as max_speed,
  -- Stability metrics
  ROUND(AVG(st."si")::numeric, 4) as avg_si,
  ROUND(MAX(st."si")::numeric, 4) as max_si,
  -- Events per session
  ROUND(COUNT(e.id)::numeric / NULLIF(COUNT(DISTINCT s.id), 0), 2) as events_per_session,
  -- Violations per session
  ROUND(COUNT(vv.id)::numeric / NULLIF(COUNT(DISTINCT s.id), 0), 2) as violations_per_session,
  -- GPS quality
  ROUND(AVG(g.satellites)::numeric, 1) as avg_satellites,
  ROUND(
    COUNT(g.id) FILTER (WHERE g.satellites >= 4)::numeric /
    NULLIF(COUNT(g.id), 0) * 100, 1
  ) as gps_quality_pct
FROM "Vehicle" v
JOIN "Session" s ON s."vehicleId" = v.id
JOIN "GpsMeasurement" g ON g."sessionId" = s.id
JOIN "StabilityMeasurement" st ON st."sessionId" = s.id
LEFT JOIN "stability_events" e ON e."session_id" = s.id
LEFT JOIN "speed_violations" vv ON vv."sessionId" = s.id
WHERE v."organizationId" = $orgId
  AND s.startTime >= NOW() - INTERVAL '30 days'
GROUP BY v.id, v.name
ORDER BY max_si DESC;
```

---

## Data Quality Assessment

### Complete Data Quality Report

```sql
WITH session_data AS (
  SELECT 
    s.id,
    s."vehicleId",
    COUNT(g.id) as gps_count,
    COUNT(st.id) as stability_count,
    COUNT(r.id) as rotativo_count,
    COUNT(e.id) as event_count,
    COUNT(vv.id) as violation_count
  FROM "Session" s
  LEFT JOIN "GpsMeasurement" g ON g."sessionId" = s.id
  LEFT JOIN "StabilityMeasurement" st ON st."sessionId" = s.id
  LEFT JOIN "RotativoMeasurement" r ON r."sessionId" = s.id
  LEFT JOIN "stability_events" e ON e."session_id" = s.id
  LEFT JOIN "speed_violations" vv ON vv."sessionId" = s.id
  WHERE s."organizationId" = $orgId
  GROUP BY s.id, s."vehicleId"
)
SELECT 
  sd.id,
  v.name as vehicle,
  s.startTime,
  -- Data completeness
  CASE WHEN gps_count > 0 THEN 1 ELSE 0 END as has_gps,
  CASE WHEN stability_count > 0 THEN 1 ELSE 0 END as has_stability,
  CASE WHEN rotativo_count > 0 THEN 1 ELSE 0 END as has_rotativo,
  CASE WHEN event_count > 0 THEN 1 ELSE 0 END as has_events,
  -- Data volume
  gps_count,
  stability_count,
  rotativo_count,
  event_count,
  violation_count,
  -- Expected thresholds
  CASE WHEN gps_count < 100 THEN 'LOW_GPS' END as gps_warning,
  CASE WHEN stability_count < 1000 THEN 'LOW_STABILITY' END as stability_warning
FROM session_data sd
JOIN "Session" s ON s.id = sd.id
JOIN "Vehicle" v ON v.id = sd."vehicleId"
ORDER BY s.startTime DESC
LIMIT 100;
```

### Missing Data Detection

```sql
SELECT 
  v.name,
  COUNT(DISTINCT s.id) as sessions,
  -- Missing data types
  COUNT(*) FILTER (WHERE NOT EXISTS (
    SELECT 1 FROM "GpsMeasurement" g WHERE g."sessionId" = s.id
  )) as missing_gps,
  COUNT(*) FILTER (WHERE NOT EXISTS (
    SELECT 1 FROM "StabilityMeasurement" st WHERE st."sessionId" = s.id
  )) as missing_stability,
  COUNT(*) FILTER (WHERE NOT EXISTS (
    SELECT 1 FROM "RotativoMeasurement" r WHERE r."sessionId" = s.id
  )) as missing_rotativo
FROM "Vehicle" v
JOIN "Session" s ON s."vehicleId" = v.id
WHERE v."organizationId" = $orgId
GROUP BY v.id, v.name
HAVING COUNT(*) FILTER (WHERE NOT EXISTS (
  SELECT 1 FROM "GpsMeasurement" g WHERE g."sessionId" = s.id
)) > 0
ORDER BY missing_gps DESC;
```

---

## Anomaly Detection

### GPS Speed Spikes

```sql
WITH speed_changes AS (
  SELECT 
    timestamp,
    speed,
    LAG(speed) OVER (ORDER BY timestamp) as prev_speed,
    ABS(speed - LAG(speed) OVER (ORDER BY timestamp)) as speed_delta,
    EXTRACT(EPOCH FROM (
      timestamp - LAG(timestamp) OVER (ORDER BY timestamp)
    )) as time_delta
  FROM "GpsMeasurement"
  WHERE "sessionId" = $sessionId
)
SELECT 
  timestamp,
  speed,
  prev_speed,
  speed_delta,
  ROUND(speed_delta / NULLIF(time_delta, 0), 2) as acceleration_kmh_per_s
FROM speed_changes
WHERE speed_delta > 30
ORDER BY speed_delta DESC
LIMIT 50;
```

### Stability Anomalies

```sql
SELECT 
  timestamp,
  "si",
  "accmag",
  roll,
  pitch,
  speed,
  CASE 
    WHEN "si" > 2.0 THEN 'CRITICAL'
    WHEN "si" > 1.5 THEN 'SEVERE'
    WHEN "si" > 1.0 THEN 'HIGH'
    WHEN "accmag" > 2.0 THEN 'HIGH_ACCEL'
    WHEN ABS(roll) > 30 THEN 'HIGH_ROLL'
    WHEN ABS(pitch) > 20 THEN 'HIGH_PITCH'
  END as anomaly_type
FROM "StabilityMeasurement"
WHERE "sessionId" = $sessionId
  AND (
    "si" > 1.5 OR
    "accmag" > 2.0 OR
    ABS(roll) > 30 OR
    ABS(pitch) > 20
  )
ORDER BY "si" DESC
LIMIT 100;
```

### GPS Coordinate Outliers

```sql
WITH bounds AS (
  SELECT 
    PERCENTILE_CONT(0.01) WITHIN GROUP (ORDER BY latitude) as lat_min,
    PERCENTILE_CONT(0.99) WITHIN GROUP (ORDER BY latitude) as lat_max,
    PERCENTILE_CONT(0.01) WITHIN GROUP (ORDER BY longitude) as lon_min,
    PERCENTILE_CONT(0.99) WITHIN GROUP (ORDER BY longitude) as lon_max
  FROM "GpsMeasurement"
  WHERE "sessionId" = $sessionId
)
SELECT 
  g.timestamp,
  g.latitude,
  g.longitude,
  g.speed,
  CASE 
    WHEN g.latitude < b.lat_min OR g.latitude > b.lat_max THEN 'LAT_OUTLIER'
    WHEN g.longitude < b.lon_min OR g.longitude > b.lon_max THEN 'LON_OUTLIER'
    WHEN g.speed < 0 OR g.speed > 250 THEN 'SPEED_OUTLIER'
  END as outlier_type
FROM "GpsMeasurement" g, bounds b
WHERE g."sessionId" = $sessionId
  AND (
    g.latitude < b.lat_min OR g.latitude > b.lat_max OR
    g.longitude < b.lon_min OR g.longitude > b.lon_max OR
    g.speed < 0 OR g.speed > 250
  )
ORDER BY g.timestamp;
```

---

## Performance KPIs

### Vehicle Performance Score

```sql
WITH vehicle_metrics AS (
  SELECT 
    v.id,
    v.name,
    -- GPS quality (40%)
    ROUND(
      COUNT(g.id) FILTER (WHERE g.satellites >= 4)::numeric /
      NULLIF(COUNT(g.id), 0) * 100, 1
    ) as gps_quality_score,
    -- Stability score (30%)
    CASE 
      WHEN MAX(st."si") > 2.0 THEN 20
      WHEN MAX(st."si") > 1.5 THEN 40
      WHEN MAX(st."si") > 1.0 THEN 60
      WHEN MAX(st."si") > 0.5 THEN 80
      ELSE 100
    END as stability_score,
    -- Event ratio (20%)
    ROUND(
      100 - LEAST(
        COUNT(e.id) FILTER (WHERE e.severity = 'GRAVE')::numeric /
        NULLIF(COUNT(DISTINCT s.id), 0) * 100, 100
      ), 1
    ) as event_score,
    -- Violation score (10%)
    ROUND(
      100 - LEAST(
        COUNT(vv.id)::numeric /
        NULLIF(COUNT(DISTINCT s.id), 0) * 2, 100
      ), 1
    ) as violation_score
  FROM "Vehicle" v
  LEFT JOIN "Session" s ON s."vehicleId" = v.id
  LEFT JOIN "GpsMeasurement" g ON g."sessionId" = s.id
  LEFT JOIN "StabilityMeasurement" st ON st."sessionId" = s.id
  LEFT JOIN "stability_events" e ON e."session_id" = s.id
  LEFT JOIN "speed_violations" vv ON vv."sessionId" = s.id
  WHERE v."organizationId" = $orgId
  GROUP BY v.id, v.name
)
SELECT 
  id,
  name,
  gps_quality_score,
  stability_score,
  event_score,
  violation_score,
  ROUND(
    gps_quality_score * 0.4 +
    stability_score * 0.3 +
    event_score * 0.2 +
    violation_score * 0.1, 1
  ) as overall_score
FROM vehicle_metrics
ORDER BY overall_score DESC;
```

### Daily Activity Summary

```sql
SELECT 
  DATE(s.startTime) as date,
  COUNT(DISTINCT v.id) as active_vehicles,
  COUNT(DISTINCT s.id) as sessions,
  ROUND(SUM(
    EXTRACT(EPOCH FROM (COALESCE(s.endTime, NOW()) - s.startTime)) / 3600
  ), 1) as total_hours,
  COUNT(e.id) as stability_events,
  COUNT(e.id) FILTER (WHERE e.severity = 'GRAVE') as grave_events,
  COUNT(vv.id) as speed_violations,
  ROUND(AVG(g.speed) FILTER (WHERE g.speed > 0)::numeric, 2) as avg_speed
FROM "Session" s
JOIN "Vehicle" v ON v.id = s."vehicleId"
LEFT JOIN "stability_events" e ON e."session_id" = s.id
LEFT JOIN "speed_violations" vv ON vv."sessionId" = s.id
LEFT JOIN "GpsMeasurement" g ON g."sessionId" = s.id
WHERE s."organizationId" = $orgId
  AND s.startTime >= NOW() - INTERVAL '30 days'
GROUP BY DATE(s.startTime)
ORDER BY date DESC;
```

---

## Thresholds & Alerts

### Recommended Thresholds

| Metric | Warning | Critical | Action |
|--------|---------|----------|--------|
| GPS Quality % | < 90% | < 80% | Check antenna |
| SI Max | > 1.5 | > 2.0 | Inspect driving |
| Speed Violations/Session | > 5 | > 10 | Training needed |
| Grave Events/Session | > 2 | > 5 | Immediate review |
| GPS Gaps > 30s | > 10 | > 30 | Check GPS module |
| Satellite Count | < 6 | < 4 | Reposition antenna |

### Alert Query Template

```sql
-- Sessions requiring attention
SELECT 
  s.id,
  v.name as vehicle,
  s.startTime,
  s.status,
  -- GPS quality alert
  CASE 
    WHEN COUNT(g.id) FILTER (WHERE g.satellites < 4)::numeric / 
         NULLIF(COUNT(g.id), 0) > 0.2 THEN 'LOW_GPS_QUALITY'
  END as gps_alert,
  -- Stability alert
  CASE 
    WHEN MAX(st."si") > 2.0 THEN 'CRITICAL_STABILITY'
    WHEN MAX(st."si") > 1.5 THEN 'HIGH_STABILITY'
  END as stability_alert,
  -- Event alert
  CASE 
    WHEN COUNT(e.id) FILTER (WHERE e.severity = 'GRAVE') > 5 THEN 'CRITICAL_EVENTS'
    WHEN COUNT(e.id) FILTER (WHERE e.severity = 'GRAVE') > 2 THEN 'HIGH_EVENTS'
  END as event_alert,
  -- Violation alert
  CASE 
    WHEN COUNT(vv.id) > 10 THEN 'EXCESSIVE_VIOLATIONS'
    WHEN COUNT(vv.id) > 5 THEN 'HIGH_VIOLATIONS'
  END as violation_alert
FROM "Session" s
JOIN "Vehicle" v ON v.id = s."vehicleId"
LEFT JOIN "GpsMeasurement" g ON g."sessionId" = s.id
LEFT JOIN "StabilityMeasurement" st ON st."sessionId" = s.id
LEFT JOIN "stability_events" e ON e."session_id" = s.id
LEFT JOIN "speed_violations" vv ON vv."sessionId" = s.id
WHERE s."organizationId" = $orgId
GROUP BY s.id, v.name, s.startTime, s.status
HAVING 
  MAX(st."si") > 1.5 OR
  COUNT(e.id) FILTER (WHERE e.severity = 'GRAVE') > 2 OR
  COUNT(vv.id) > 5
ORDER BY s.startTime DESC;
```

---

## Index Recommendations

```sql
-- GPS indexes
CREATE INDEX IF NOT EXISTS "idx_gpsmeasurement_session_timestamp" 
  ON "GpsMeasurement"("sessionId", timestamp);
CREATE INDEX IF NOT EXISTS "idx_gpsmeasurement_speed" 
  ON "GpsMeasurement"("sessionId", speed);
CREATE INDEX IF NOT EXISTS "idx_gpsmeasurement_satellites" 
  ON "GpsMeasurement"("sessionId", satellites);

-- Stability indexes
CREATE INDEX IF NOT EXISTS "idx_stabilitymeasurement_session_timestamp" 
  ON "StabilityMeasurement"("sessionId", timestamp);
CREATE INDEX IF NOT EXISTS "idx_stabilitymeasurement_si" 
  ON "StabilityMeasurement"("sessionId", "si" DESC);
CREATE INDEX IF NOT EXISTS "idx_stabilitymeasurement_events" 
  ON "StabilityMeasurement"("sessionId", "isDRSHigh", "isLTRCritical");

-- Rotativo indexes
CREATE INDEX IF NOT EXISTS "idx_rotativomeasurement_session_timestamp" 
  ON "RotativoMeasurement"("sessionId", timestamp);
CREATE INDEX IF NOT EXISTS "idx_rotativomeasurement_state" 
  ON "RotativoMeasurement"("sessionId", state);

-- CAN indexes
CREATE INDEX IF NOT EXISTS "idx_canmeasurement_session_timestamp" 
  ON "CanMeasurement"("sessionId", timestamp);
CREATE INDEX IF NOT EXISTS "idx_canmeasurement_rpm" 
  ON "CanMeasurement"("sessionId", "engineRpm");

-- Speed violations indexes
CREATE INDEX IF NOT EXISTS "idx_speedviolations_session" 
  ON "speed_violations"("sessionId", timestamp);
CREATE INDEX IF NOT EXISTS "idx_speedviolations_vehicle" 
  ON "speed_violations"("vehicleId", timestamp);
CREATE INDEX IF NOT EXISTS "idx_speedviolations_type" 
  ON "speed_violations"("violationType", timestamp);
```

---

## Common Pitfalls

1. **Missing session filter**: Always filter by `sessionId`, `vehicleId`, or `organizationId` to avoid full table scans
2. **Ignoring timezone**: All timestamps are UTC; convert for display
3. **Large result sets**: Use LIMIT and pagination for raw data queries
4. **Missing quality checks**: Always check satellites/accuracy for GPS, SI thresholds for stability
5. **Not using proper indexes**: Ensure queries use indexed columns in WHERE clauses
6. **NULL handling**: Use COALESCE and NULLIF for division operations
7. **Window functions**: Use `ROWS BETWEEN` for rolling calculations instead of self-joins
8. **Type casting**: Explicitly cast to avoid implicit conversion errors

---

## Related Skills

- `supabase-postgres-best-practices` - For query optimization and PostgreSQL patterns
- `systematic-debugging` - For diagnosing data quality issues
- `database-expert` - For complex aggregation queries
- `postgresql-database-engineering` - For schema and index design
