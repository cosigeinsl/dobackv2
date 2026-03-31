# Index Reference for Vehicle Telemetry

This document provides index recommendations for optimal query performance on vehicle telemetry tables.

## Current Schema Indexes

### GpsMeasurement
```sql
@@unique([sessionId, timestamp], map: "gpsmeasurement_sessionid_timestamp_unique")
@@index([geog], type: Gist)
@@index([sessionId, timestamp])
@@index([timestamp])
```

### StabilityMeasurement
```sql
@@unique([sessionId, timestamp], map: "stabilitymeasurement_sessionid_timestamp_unique")
@@index([sessionId, timestamp])
@@index([timestamp])
@@index([sessionId, timestamp])
```

### RotativoMeasurement
```sql
@@unique([sessionId, timestamp], map: "rotativomeasurement_sessionid_timestamp_unique")
@@index([sessionId])
@@index([timestamp])
@@index([sessionId, key, timestamp])
@@index([sessionId, state, timestamp])
```

### CanMeasurement
```sql
@@unique([sessionId, timestamp], map: "canmeasurement_sessionid_timestamp_unique")
```

### stability_events
```sql
@@index([dedupeKey])
@@index([geog], type: Gist)
@@index([keyType, timestamp])
@@index([rotativoState])
@@index([session_id])
@@index([session_id, timestamp])
@@index([severity, timestamp])
@@index([speed])
@@index([timestamp])
@@index([type])
@@index([session_id, severity, timestamp])
@@index([lensId])
```

### speed_violations
```sql
@@index([organizationId, violationType, timestamp])
@@index([sessionId])
@@index([sessionId, timestamp])
@@index([sessionId, violationType])
@@index([timestamp])
@@index([violationType])
@@index([organizationId])
@@index([vehicleId])
```

## Missing Indexes (Recommended)

### Priority 1: High-Frequency Query Patterns

These indexes directly improve the most common analysis queries:

```sql
-- GPS: Speed range filtering (for speed distribution)
CREATE INDEX IF NOT EXISTS "idx_gpsmeasurement_speed" 
  ON "GpsMeasurement"("sessionId", speed);

-- GPS: Satellite quality filtering
CREATE INDEX IF NOT EXISTS "idx_gpsmeasurement_satellites" 
  ON "GpsMeasurement"("sessionId", satellites);

-- Stability: SI threshold queries (critical for event detection)
CREATE INDEX IF NOT EXISTS "idx_stabilitymeasurement_si" 
  ON "StabilityMeasurement"("sessionId", "si" DESC);

-- Stability: High-G events
CREATE INDEX IF NOT EXISTS "idx_stabilitymeasurement_high_si" 
  ON "StabilityMeasurement"("sessionId") 
  WHERE "si" > 1.5;

-- Stability: Event flags
CREATE INDEX IF NOT EXISTS "idx_stabilitymeasurement_event_flags" 
  ON "StabilityMeasurement"("sessionId", "isDRSHigh", "isLTRCritical", "isLateralGForceHigh");

-- CAN: ABS/ESP active events
CREATE INDEX IF NOT EXISTS "idx_canmeasurement_abs_active" 
  ON "CanMeasurement"("sessionId", "absActive") 
  WHERE "absActive" = true;

-- CAN: RPM range queries
CREATE INDEX IF NOT EXISTS "idx_canmeasurement_rpm" 
  ON "CanMeasurement"("sessionId", "engineRpm");

-- Rotativo: State filtering
CREATE INDEX IF NOT EXISTS "idx_rotativomeasurement_state_session" 
  ON "RotativoMeasurement"("sessionId", state);
```

### Priority 2: Cross-Sensor Queries

For time-window joins across sensors:

```sql
-- Composite index for cross-sensor time correlation
-- All measurement tables should have consistent (sessionId, timestamp) - already exists
-- Add covering index for stability-gps joins
CREATE INDEX IF NOT EXISTS "idx_stabilitymeasurement_gps_join" 
  ON "StabilityMeasurement"("sessionId", timestamp, "si", "accmag")
  INCLUDE (roll, pitch);
```

### Priority 3: Organization-Level Aggregations

```sql
-- Session count by organization
CREATE INDEX IF NOT EXISTS "idx_session_organization_time" 
  ON "Session"("organizationId", startTime DESC);

-- Vehicle sessions by organization
CREATE INDEX IF NOT EXISTS "idx_session_vehicle_org" 
  ON "Session"("organizationId", "vehicleId", startTime DESC);

-- Stability events by session
CREATE INDEX IF NOT EXISTS "idx_stability_events_session_severity" 
  ON "stability_events"("session_id", severity, timestamp DESC);
```

### Priority 4: Alert Queries

```sql
-- Speed violations by severity
CREATE INDEX IF NOT EXISTS "idx_speedviolations_severity" 
  ON "speed_violations"("vehicleId", "violationType", timestamp DESC);

-- Grave violations for alerts
CREATE INDEX IF NOT EXISTS "idx_speedviolations_grave" 
  ON "speed_violations"("vehicleId", timestamp) 
  WHERE "violationType" = 'grave';

-- Stability events by severity
CREATE INDEX IF NOT EXISTS "idx_stability_events_grave" 
  ON "stability_events"("session_id", timestamp) 
  WHERE severity = 'GRAVE';
```

## Performance Verification

### Check if Index is Being Used

```sql
EXPLAIN ANALYZE
SELECT * FROM "GpsMeasurement"
WHERE "sessionId" = $1
ORDER BY timestamp
LIMIT 1000;
```

### Check Index Usage Statistics

```sql
SELECT 
  schemaname,
  relname as table_name,
  indexrelname as index_name,
  idx_scan as scans,
  idx_tup_read as tuples_read,
  idx_tup_fetch as tuples_fetched,
  pg_size_pretty(pg_relation_size(indexrelid)) as index_size
FROM pg_stat_user_indexes
WHERE schemaname = 'public'
  AND relname IN (
    'GpsMeasurement', 
    'StabilityMeasurement', 
    'RotativoMeasurement', 
    'CanMeasurement',
    'stability_events',
    'speed_violations'
  )
ORDER BY idx_scan DESC;
```

### Find Unused Indexes

```sql
SELECT 
  schemaname,
  relname as table_name,
  indexrelname as index_name,
  pg_size_pretty(pg_relation_size(indexrelid)) as index_size
FROM pg_stat_user_indexes
WHERE idx_scan = 0
  AND schemaname = 'public'
  AND indexname NOT LIKE '%pkey%'
ORDER BY pg_relation_size(indexrelid) DESC;
```

## Maintenance

### Analyze Tables (Update Statistics)

```sql
-- After bulk inserts or significant data changes
ANALYZE "GpsMeasurement";
ANALYZE "StabilityMeasurement";
ANALYZE "RotativoMeasurement";
ANALYZE "CanMeasurement";
ANALYZE "stability_events";
ANALYZE "speed_violations";
```

### Reindex After Bulk Operations

```sql
-- After mass updates or deletions
REINDEX TABLE "GpsMeasurement";
REINDEX TABLE "StabilityMeasurement";
REINDEX TABLE "RotativoMeasurement";
```

### Vacuum to Reclaim Space

```sql
-- Regular maintenance
VACUUM ANALYZE "GpsMeasurement";
VACUUM ANALYZE "StabilityMeasurement";
```

## Partitioning Strategy (For Large Tables)

For organizations with millions of records, consider partitioning:

### GpsMeasurement Partitioning

```sql
-- Create partitioned table
CREATE TABLE "GpsMeasurement_partitioned" (
  id TEXT,
  latitude FLOAT,
  longitude FLOAT,
  altitude FLOAT,
  speed FLOAT,
  satellites INT,
  quality TEXT,
  hdop FLOAT,
  heading FLOAT,
  accuracy FLOAT,
  fix TEXT,
  confidence FLOAT,
  timestamp TIMESTAMPTZ,
  sessionId TEXT,
  geog geometry,
  createdAt TIMESTAMPTZ,
  updatedAt TIMESTAMPTZ
) PARTITION BY RANGE (timestamp);

-- Create monthly partitions
CREATE TABLE "GpsMeasurement_2026_01" 
  PARTITION OF "GpsMeasurement_partitioned"
  FOR VALUES FROM ('2026-01-01') TO ('2026-02-01');

CREATE TABLE "GpsMeasurement_2026_02" 
  PARTITION OF "GpsMeasurement_partitioned"
  FOR VALUES FROM ('2026-02-01') TO ('2026-03-01');

-- Create additional partitions as needed
```

### StabilityMeasurement Partitioning

```sql
CREATE TABLE "StabilityMeasurement_partitioned" (
  -- same columns as original
) PARTITION BY RANGE (timestamp);

CREATE TABLE "StabilityMeasurement_2026_01" 
  PARTITION OF "StabilityMeasurement_partitioned"
  FOR VALUES FROM ('2026-01-01') TO ('2026-02-01');
```

## Query Performance Tips

1. **Always filter by `sessionId` first**: This uses the unique constraint/index
2. **Add time range filters**: Reduces scan size significantly
3. **Use `LIMIT` for raw data**: Return only what you need
4. **Prefer `COUNT(*)` over `COUNT(column)`**: COUNT(*) uses indexes better
5. **Use `EXPLAIN ANALYZE`**: Verify index usage and identify bottlenecks

## Current Table Sizes (Reference)

Based on real data from DobackSoft:

| Table | Rows | Size | Notes |
|-------|------|------|-------|
| GpsMeasurement | 5.3M | Large | ~5M per org |
| StabilityMeasurement | 56.7M | Very Large | Primary data |
| RotativoMeasurement | 4.9M | Large | ~5M per org |
| CanMeasurement | 0 | Empty | No CAN data |
| stability_events | 13K | Medium | ~50 per org |
| speed_violations | 18K | Medium | ~50 per org |

These sizes indicate that indexes and query optimization are critical for performance.
