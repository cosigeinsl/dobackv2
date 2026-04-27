# vehicle-raw-data-analysis

Skill for analyzing raw vehicle telemetry data from DobackSoft platform.

## Overview

Analyze raw vehicle telemetry data including GPS, Stability (IMU), Rotativo (PTO), and CAN bus data. Query sensor readings, compute metrics, detect anomalies, and correlate across sensors. **Now includes comprehensive vehicle-by-vehicle analysis.**

## Structure

```
vehicle-raw-data-analysis/
├── SKILL.md                    # Main skill file - COMPLETE REFERENCE
├── AGENTS.md                   # This navigation guide
└── references/
    ├── indexes.md              # Index recommendations
    └── data-quality.md         # Data quality patterns
```

## Quick Reference

### Data Models

| Model | Description | Key Fields |
|-------|-------------|------------|
| `GpsMeasurement` | GPS coordinates | lat, lon, speed, satellites |
| `StabilityMeasurement` | IMU data | ax/ay/az, gx/gy/gz, si, roll/pitch/yaw |
| `RotativoMeasurement` | PTO state | state (ON/OFF), key |
| `CanMeasurement` | Vehicle CAN | engineRpm, vehicleSpeed, brakePressure |
| `stability_events` | Detected events | type, severity, speed |
| `speed_violations` | Speed violations | excess, violationType |

### Key Queries

**Complete vehicle profile:**
```sql
-- See SKILL.md section "Vehicle-by-Vehicle Analysis"
```

**GPS session stats:**
```sql
SELECT COUNT(*), AVG(speed), MAX(speed) 
FROM "GpsMeasurement" 
WHERE "sessionId" = $1;
```

**Stability events:**
```sql
SELECT * FROM "StabilityMeasurement" 
WHERE "sessionId" = $1 AND "si" > 1.5
ORDER BY "si" DESC;
```

**Rotativo summary:**
```sql
SELECT state, COUNT(*) 
FROM "RotativoMeasurement" 
WHERE "sessionId" = $1 
GROUP BY state;
```

**Fleet ranking by risk:**
```sql
-- See SKILL.md section "Fleet Analysis"
```

## Usage

1. Read `SKILL.md` for comprehensive documentation
2. Use `references/indexes.md` for performance tuning
3. Use `references/data-quality.md` for quality assessment patterns
4. See specific sections for GPS, Stability, Rotativo, CAN analysis

## Tags

- telemetry, vehicle-data, GPS, stability, CAN, rotativo, sensors, metrics
- fleet, vehicle-report, comparative-analysis

## Version

2.0.0 - Added vehicle-by-vehicle analysis, cross-sensor correlation, anomaly detection
