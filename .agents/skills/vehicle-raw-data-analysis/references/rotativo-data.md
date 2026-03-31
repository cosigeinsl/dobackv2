# Rotativo Data Analysis Reference

## Data Model

The `RotativoMeasurement` table stores PTO (Power Take-Off) state data:

```prisma
model RotativoMeasurement {
  id        String   @id
  sessionId String   // FK to Session
  timestamp DateTime // UTC timestamp
  state     String   // ON/OFF state
  key       Int?     // Key position (optional)
  createdAt DateTime
  updatedAt DateTime
}
```

## State Values

| State | Description |
|-------|-------------|
| `ON` | Rotativo is engaged |
| `OFF` | Rotativo is disengaged |
| `ON_TRANSITION` | Transitioning to ON |
| `OFF_TRANSITION` | Transitioning to OFF |

## Common Queries

### Basic State Summary

```sql
SELECT 
  state,
  COUNT(*) as count,
  MIN(timestamp) as first_occurrence,
  MAX(timestamp) as last_occurrence,
  EXTRACT(EPOCH FROM (
    MAX(timestamp) - MIN(timestamp)
  )) / 60 as total_duration_minutes
FROM "RotativoMeasurement"
WHERE "sessionId" = $1
GROUP BY state
ORDER BY count DESC;
```

### State Transitions

```sql
WITH state_changes AS (
  SELECT 
    timestamp,
    state,
    LAG(state) OVER (ORDER BY timestamp) as prev_state,
    CASE 
      WHEN state != LAG(state) OVER (ORDER BY timestamp) 
      THEN 'TRANSITION'
    END as change_type
  FROM "RotativoMeasurement"
  WHERE "sessionId" = $1
)
SELECT 
  prev_state,
  state,
  COUNT(*) as transition_count,
  MIN(timestamp) as first_transition,
  MAX(timestamp) as last_transition
FROM state_changes
WHERE change_type = 'TRANSITION'
GROUP BY prev_state, state
ORDER BY transition_count DESC;
```

### Time in Each State

```sql
WITH ordered_states AS (
  SELECT 
    timestamp,
    state,
    LEAD(timestamp) OVER (ORDER BY timestamp) as next_timestamp
  FROM "RotativoMeasurement"
  WHERE "sessionId" = $1
),
state_durations AS (
  SELECT 
    state,
    EXTRACT(EPOCH FROM (next_timestamp - timestamp)) as duration_seconds
  FROM ordered_states
  WHERE next_timestamp IS NOT NULL
)
SELECT 
  state,
  COUNT(*) as occurrences,
  SUM(duration_seconds) as total_seconds,
  AVG(duration_seconds) as avg_duration_seconds,
  MIN(duration_seconds) as min_duration_seconds,
  MAX(duration_seconds) as max_duration_seconds
FROM state_durations
GROUP BY state
ORDER BY total_seconds DESC;
```

### ON/OFF Time Percentage

```sql
WITH durations AS (
  SELECT 
    state,
    SUM(duration_seconds) as total_seconds
  FROM (
    SELECT 
      state,
      EXTRACT(EPOCH FROM (next_timestamp - timestamp)) as duration_seconds
    FROM (
      SELECT 
        timestamp,
        state,
        LEAD(timestamp) OVER (ORDER BY timestamp) as next_timestamp
      FROM "RotativoMeasurement"
      WHERE "sessionId" = $1
    ) intervals
    WHERE next_timestamp IS NOT NULL
  ) d
  GROUP BY state
)
SELECT 
  state,
  total_seconds,
  ROUND(
    total_seconds::numeric / 
    SUM(total_seconds) OVER () * 100, 1
  ) as percentage
FROM durations
ORDER BY total_seconds DESC;
```

### Key Position Analysis

```sql
SELECT 
  COALESCE("key", -1) as key_position,
  COUNT(*) as count,
  state,
  MIN(timestamp) as first_seen,
  MAX(timestamp) as last_seen
FROM "RotativoMeasurement"
WHERE "sessionId" = $1
GROUP BY COALESCE("key", -1), state
ORDER BY key_position;
```

### Correlation with GPS Speed

```sql
SELECT 
  r.state as rotativo_state,
  COUNT(*) as measurements,
  AVG(g.speed) as avg_speed,
  MAX(g.speed) as max_speed,
  COUNT(*) FILTER (WHERE g.speed > 5) as moving_count
FROM "RotativoMeasurement" r
JOIN "GpsMeasurement" g ON g."sessionId" = r."sessionId"
  AND ABS(EXTRACT(EPOCH FROM (r.timestamp - g.timestamp))) < 1
WHERE r."sessionId" = $1
GROUP BY r.state
ORDER BY measurements DESC;
```

### Correlation with Stability Events

```sql
SELECT 
  r.state as rotativo_state,
  COUNT(*) as stability_readings,
  AVG(st."si") as avg_si,
  MAX(st."si") as max_si,
  COUNT(*) FILTER (WHERE st."si" > 1.0) as high_si_events,
  AVG(st.accmag) as avg_accmag
FROM "RotativoMeasurement" r
JOIN "StabilityMeasurement" st ON st."sessionId" = r."sessionId"
  AND ABS(EXTRACT(EPOCH FROM (r.timestamp - st.timestamp))) < 1
WHERE r."sessionId" = $1
GROUP BY r.state
ORDER BY high_si_events DESC;
```

### Session Patterns

```sql
SELECT 
  DATE(startTime) as session_date,
  COUNT(*) as sessions,
  COUNT(*) FILTER (WHERE EXISTS (
    SELECT 1 FROM "RotativoMeasurement" r 
    WHERE r."sessionId" = s.id AND r.state = 'ON'
  )) as sessions_with_rotativo_on,
  AVG(
    (SELECT EXTRACT(EPOCH FROM (
      MAX(timestamp) - MIN(timestamp)
    )) / 60 
    FROM "RotativoMeasurement" r 
    WHERE r."sessionId" = s.id AND r.state = 'ON'
  ) as avg_rotativo_minutes
FROM "Session" s
WHERE s."vehicleId" = $1
  AND s.startTime >= NOW() - INTERVAL '30 days'
GROUP BY DATE(startTime)
ORDER BY session_date DESC;
```

## Operational Analysis

### Daily Usage Pattern

```sql
SELECT 
  EXTRACT(HOUR FROM timestamp) as hour,
  state,
  COUNT(*) as readings,
  ROUND(
    COUNT(*)::numeric / 
    SUM(COUNT(*)) OVER (PARTITION BY EXTRACT(HOUR FROM timestamp)) * 100, 1
  ) as state_percentage
FROM "RotativoMeasurement"
WHERE "sessionId" = $1
GROUP BY EXTRACT(HOUR FROM timestamp), state
ORDER BY hour, state;
```

### Transition Frequency

```sql
WITH transitions AS (
  SELECT 
    timestamp,
    LAG(state) OVER (ORDER BY timestamp) as prev_state
  FROM "RotativoMeasurement"
  WHERE "sessionId" = $1
),
transition_counts AS (
  SELECT 
    prev_state,
    state,
    COUNT(*) as count
  FROM (
    SELECT 
      timestamp,
      prev_state,
      LEAD(prev_state) OVER (ORDER BY timestamp) as state
    FROM transitions
  ) t
  WHERE prev_state IS NOT NULL
    AND prev_state != state
  GROUP BY prev_state, state
)
SELECT 
  CONCAT(prev_state, ' -> ', state) as transition,
  count
FROM transition_counts
ORDER BY count DESC;
```

## Performance Tips

1. Create index on `(sessionId, timestamp)` for time-ordered queries
2. Use state filter early to reduce data
3. Consider materializing durations for frequently accessed sessions

## Related References

- `references/rotativo-gps-correlation.md` - GPS + Rotativo patterns
- `references/operational-states.md` - Operational state transitions
