# Data Quality Assessment Reference

This document provides patterns and thresholds for assessing telemetry data quality.

## Quality Thresholds

Based on real data analysis from DobackSoft:

| Metric | Excellent | Good | Acceptable | Poor | Critical |
|--------|-----------|------|------------|------|----------|
| **GPS Quality %** | ≥ 95% | ≥ 90% | ≥ 85% | ≥ 80% | < 80% |
| **Satellites** | ≥ 8 | ≥ 6 | ≥ 4 | ≥ 3 | < 3 |
| **SI Max** | < 1.0 | < 1.5 | < 2.0 | < 2.5 | ≥ 2.5 |
| **SI Avg** | < 0.5 | < 0.8 | < 1.0 | < 1.2 | ≥ 1.2 |
| **GPS Gaps > 30s** | 0 | < 5 | < 10 | < 20 | ≥ 20 |

## GPS Quality Assessment

### Quality Score Calculation

```sql
WITH gps_stats AS (
  SELECT 
    "sessionId",
    COUNT(*) as total,
    COUNT(*) FILTER (WHERE satellites >= 8) as excellent,
    COUNT(*) FILTER (WHERE satellites >= 5 AND satellites < 8) as good,
    COUNT(*) FILTER (WHERE satellites >= 4 AND satellites < 5) as acceptable,
    COUNT(*) FILTER (WHERE satellites < 4) as poor
  FROM "GpsMeasurement"
  GROUP BY "sessionId"
)
SELECT 
  sessionId,
  total,
  excellent,
  good,
  acceptable,
  poor,
  -- Quality score (0-100)
  ROUND(
    (excellent::numeric / NULLIF(total, 0) * 0.5 +
     good::numeric / NULLIF(total, 0) * 0.3 +
     acceptable::numeric / NULLIF(total, 0) * 0.15 +
     poor::numeric / NULLIF(total, 0) * 0.05) * 100, 1
  ) as quality_score,
  -- Quality level
  CASE 
    WHEN excellent::numeric / NULLIF(total, 0) >= 0.90 THEN 'EXCELLENT'
    WHEN good::numeric / NULLIF(total, 0) >= 0.80 THEN 'GOOD'
    WHEN acceptable::numeric / NULLIF(total, 0) >= 0.70 THEN 'ACCEPTABLE'
    ELSE 'NEEDS_ATTENTION'
  END as quality_level
FROM gps_stats;
```

### Satellite Distribution Check

```sql
SELECT 
  satellites,
  COUNT(*) as count,
  ROUND(COUNT(*)::numeric / SUM(COUNT(*)) OVER () * 100, 2) as percentage,
  CASE 
    WHEN satellites >= 8 THEN 'EXCELLENT'
    WHEN satellites >= 5 THEN 'GOOD'
    WHEN satellites >= 4 THEN 'ACCEPTABLE'
    ELSE 'POOR'
  END as quality_level
FROM "GpsMeasurement"
WHERE "sessionId" = $sessionId
GROUP BY satellites
ORDER BY satellites;
```

### GPS Data Completeness

```sql
WITH time_analysis AS (
  SELECT 
    timestamp,
    LEAD(timestamp) OVER (ORDER BY timestamp) as next_ts
  FROM "GpsMeasurement"
  WHERE "sessionId" = $sessionId
),
gaps AS (
  SELECT 
    CASE 
      WHEN EXTRACT(EPOCH FROM (next_ts - timestamp)) <= 1 THEN 'Perfect'
      WHEN EXTRACT(EPOCH FROM (next_ts - timestamp)) <= 2 THEN 'Good'
      WHEN EXTRACT(EPOCH FROM (next_ts - timestamp)) <= 5 THEN 'Normal'
      WHEN EXTRACT(EPOCH FROM (next_ts - timestamp)) <= 30 THEN 'Moderate'
      WHEN EXTRACT(EPOCH FROM (next_ts - timestamp)) <= 60 THEN 'Large'
      ELSE 'Critical'
    END as gap_level,
    EXTRACT(EPOCH FROM (next_ts - timestamp)) as gap_seconds
  FROM time_analysis
  WHERE next_ts IS NOT NULL
)
SELECT 
  gap_level,
  COUNT(*) as count,
  ROUND(COUNT(*)::numeric / SUM(COUNT(*)) OVER () * 100, 2) as percentage,
  ROUND(AVG(gap_seconds), 2) as avg_gap_seconds
FROM gaps
GROUP BY gap_level
ORDER BY MIN(gap_seconds);
```

## Stability Quality Assessment

### SI Distribution Check

```sql
SELECT 
  CASE 
    WHEN "si" < 0.3 THEN 'Normal'
    WHEN "si" < 0.5 THEN 'Low'
    WHEN "si" < 0.8 THEN 'Moderate'
    WHEN "si" < 1.0 THEN 'Notable'
    WHEN "si" < 1.5 THEN 'High'
    WHEN "si" < 2.0 THEN 'Severe'
    ELSE 'Critical'
  END as si_level,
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

### Anomalous SI Values

```sql
-- SI values that indicate sensor malfunction or extreme events
SELECT 
  timestamp,
  "si",
  "accmag",
  roll,
  pitch,
  CASE 
    WHEN "si" > 100 THEN 'EXTREME_SI'  -- Likely sensor error
    WHEN "si" > 5 THEN 'VERY_HIGH_SI'
    WHEN "si" > 2 THEN 'HIGH_SI'
    WHEN "accmag" > 10 THEN 'EXTREME_ACCEL'
    WHEN "accmag" < 0.1 THEN 'ZERO_ACCEL'
    WHEN roll IS NULL AND pitch IS NULL THEN 'MISSING_ANGLES'
  END as anomaly_type
FROM "StabilityMeasurement"
WHERE "sessionId" = $sessionId
  AND (
    "si" > 5 OR
    "accmag" > 10 OR
    "accmag" < 0.1 OR
    (roll IS NULL AND pitch IS NULL)
  )
ORDER BY "si" DESC;
```

## Session Quality Assessment

### Complete Session Quality Report

```sql
WITH session_stats AS (
  SELECT 
    s.id,
    s."vehicleId",
    v.name as vehicle,
    s.startTime,
    s.endTime,
    -- GPS stats
    COUNT(g.id) as gps_count,
    COUNT(g.id) FILTER (WHERE g.satellites >= 8) as gps_excellent,
    COUNT(g.id) FILTER (WHERE g.satellites < 4) as gps_poor,
    -- Stability stats
    COUNT(st.id) as stability_count,
    ROUND(AVG(st."si")::numeric, 4) as avg_si,
    ROUND(MAX(st."si")::numeric, 4) as max_si,
    -- Events
    COUNT(e.id) as event_count,
    COUNT(e.id) FILTER (WHERE e.severity = 'GRAVE') as grave_events,
    COUNT(e.id) FILTER (WHERE e.severity = 'MODERADA') as moderada_events,
    -- Violations
    COUNT(vv.id) as violation_count,
    ROUND(AVG(vv.excess) FILTER (WHERE vv.excess > 0)::numeric, 1) as avg_excess
  FROM "Session" s
  JOIN "Vehicle" v ON v.id = s."vehicleId"
  LEFT JOIN "GpsMeasurement" g ON g."sessionId" = s.id
  LEFT JOIN "StabilityMeasurement" st ON st."sessionId" = s.id
  LEFT JOIN "stability_events" e ON e."session_id" = s.id
  LEFT JOIN "speed_violations" vv ON vv."sessionId" = s.id
  WHERE s."organizationId" = $orgId
  GROUP BY s.id, s."vehicleId", v.name, s.startTime, s.endTime
)
SELECT 
  id,
  vehicle,
  startTime,
  endTime,
  -- GPS Quality Score
  ROUND(
    gps_excellent::numeric / NULLIF(gps_count, 0) * 100, 1
  ) as gps_quality_pct,
  -- Stability Score
  CASE 
    WHEN max_si < 1.0 THEN 'EXCELLENT'
    WHEN max_si < 1.5 THEN 'GOOD'
    WHEN max_si < 2.0 THEN 'ACCEPTABLE'
    ELSE 'CRITICAL'
  END as stability_level,
  -- Event Score
  CASE 
    WHEN grave_events = 0 THEN 'EXCELLENT'
    WHEN grave_events <= 2 THEN 'GOOD'
    WHEN grave_events <= 5 THEN 'ACCEPTABLE'
    ELSE 'CRITICAL'
  END as event_level,
  -- Overall alerts
  CASE 
    WHEN gps_quality_pct < 80 THEN 'LOW_GPS_QUALITY'
    WHEN max_si > 2.0 THEN 'HIGH_STABILITY'
    WHEN grave_events > 5 THEN 'EXCESSIVE_EVENTS'
    WHEN violation_count > 10 THEN 'EXCESSIVE_VIOLATIONS'
  END as alerts
FROM session_stats
ORDER BY startTime DESC;
```

## Data Quality Alerts

### Automatic Alert Detection

```sql
-- Sessions requiring immediate attention
SELECT 
  s.id,
  v.name as vehicle,
  s.startTime,
  -- GPS quality alert
  CASE 
    WHEN COUNT(g.id) FILTER (WHERE g.satellites < 4)::numeric / 
         NULLIF(COUNT(g.id), 0) > 0.2 
    THEN 'GPS_QUALITY_WARNING'
  END as gps_alert,
  -- Stability alert
  CASE 
    WHEN MAX(st."si") > 5 THEN 'EXTREME_STABILITY_ANOMALY'
    WHEN MAX(st."si") > 2 THEN 'HIGH_STABILITY_EVENTS'
  END as stability_alert,
  -- Event alert
  CASE 
    WHEN COUNT(e.id) FILTER (WHERE e.severity = 'GRAVE') > 5 
    THEN 'EXCESSIVE_GRAVE_EVENTS'
  END as event_alert,
  -- Violation alert
  CASE 
    WHEN COUNT(vv.id) > 10 THEN 'EXCESSIVE_VIOLATIONS'
    WHEN COUNT(vv.id) FILTER (WHERE vv.excess > 50) > 0 
    THEN 'EXTREME_SPEEDING'
  END as violation_alert
FROM "Session" s
JOIN "Vehicle" v ON v.id = s."vehicleId"
LEFT JOIN "GpsMeasurement" g ON g."sessionId" = s.id
LEFT JOIN "StabilityMeasurement" st ON st."sessionId" = s.id
LEFT JOIN "stability_events" e ON e."session_id" = s.id
LEFT JOIN "speed_violations" vv ON vv."sessionId" = s.id
WHERE s."organizationId" = $orgId
GROUP BY s.id, v.name, s.startTime
HAVING 
  COUNT(g.id) FILTER (WHERE g.satellites < 4)::numeric / 
    NULLIF(COUNT(g.id), 0) > 0.2
  OR MAX(st."si") > 2.0
  OR COUNT(e.id) FILTER (WHERE e.severity = 'GRAVE') > 5
  OR COUNT(vv.id) > 10
ORDER BY s.startTime DESC;
```

## Vehicle Quality Ranking

```sql
SELECT 
  v.name,
  v.identifier,
  -- GPS quality
  ROUND(
    COUNT(g.id) FILTER (WHERE g.satellites >= 4)::numeric /
    NULLIF(COUNT(g.id), 0) * 100, 1
  ) as gps_quality_pct,
  -- Stability
  ROUND(AVG(st."si")::numeric, 4) as avg_si,
  -- Events per session
  ROUND(
    COUNT(e.id)::numeric / NULLIF(COUNT(DISTINCT s.id), 0), 2
  ) as events_per_session,
  -- Violations per session
  ROUND(
    COUNT(vv.id)::numeric / NULLIF(COUNT(DISTINCT s.id), 0), 2
  ) as violations_per_session,
  -- Overall quality score
  ROUND(
    (
      COUNT(g.id) FILTER (WHERE g.satellites >= 4)::numeric / NULLIF(COUNT(g.id), 0) * 0.4 +
      CASE WHEN AVG(st."si") < 0.5 THEN 0.3 
           WHEN AVG(st."si") < 1.0 THEN 0.2 
           ELSE 0.1 END +
      CASE WHEN COUNT(e.id) FILTER (WHERE e.severity = 'GRAVE') = 0 THEN 0.3 ELSE 0.1 END
    ) * 100, 1
  ) as quality_score,
  -- Risk level
  CASE 
    WHEN COUNT(e.id) FILTER (WHERE e.severity = 'GRAVE') > 10 THEN 'HIGH_RISK'
    WHEN COUNT(vv.id) FILTER (WHERE vv.excess > 30) > 5 THEN 'MODERATE_RISK'
    ELSE 'LOW_RISK'
  END as risk_level
FROM "Vehicle" v
LEFT JOIN "Session" s ON s."vehicleId" = v.id
LEFT JOIN "GpsMeasurement" g ON g."sessionId" = s.id
LEFT JOIN "StabilityMeasurement" st ON st."sessionId" = s.id
LEFT JOIN "stability_events" e ON e."session_id" = s.id
LEFT JOIN "speed_violations" vv ON vv."sessionId" = s.id
WHERE v."organizationId" = $orgId
GROUP BY v.id, v.name, v.identifier
ORDER BY quality_score DESC, events_per_session DESC;
```

## Recommendations

Based on quality assessment results:

| Issue | Cause | Solution |
|-------|-------|----------|
| Low GPS quality (<80%) | Antenna placement, signal blockage | Check/reposition GPS antenna |
| Extreme SI values (>100) | Sensor malfunction | Calibrate/replace IMU sensor |
| Missing stability data | Processing error | Reprocess session files |
| High grave event count | Aggressive driving | Driver training |
| Excessive violations | Speed limit issues | Review routes/limits |

## Quality Trends

Track quality over time:

```sql
SELECT 
  DATE_TRUNC('week', s.startTime) as week,
  ROUND(
    COUNT(g.id) FILTER (WHERE g.satellites >= 4)::numeric /
    NULLIF(COUNT(g.id), 0) * 100, 1
  ) as gps_quality_pct,
  ROUND(AVG(st."si")::numeric, 4) as avg_si,
  COUNT(e.id) FILTER (WHERE e.severity = 'GRAVE') as grave_events,
  COUNT(vv.id) as violations
FROM "Session" s
LEFT JOIN "GpsMeasurement" g ON g."sessionId" = s.id
LEFT JOIN "StabilityMeasurement" st ON st."sessionId" = s.id
LEFT JOIN "stability_events" e ON e."session_id" = s.id
LEFT JOIN "speed_violations" vv ON vv."sessionId" = s.id
WHERE s."organizationId" = $orgId
  AND s.startTime >= NOW() - INTERVAL '90 days'
GROUP BY DATE_TRUNC('week', s.startTime)
ORDER BY week;
```
