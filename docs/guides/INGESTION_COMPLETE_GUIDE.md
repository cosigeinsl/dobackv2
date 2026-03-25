# DobackSoft V3 - Ingestion Complete Guide

**Version:** 1.0  
**Last Updated:** 2026-03-22  
**Status:** Complete Technical Documentation

---

## Executive Summary

DobackSoft V3 es una plataforma multi-tenant de análisis de estabilidad y telemetría vehicular que ingiere datos de tres fuentes principales (GPS, Estabilidad, Rotativo) más CAN opcional. El proceso de ingestión convierte archivos TXT crudos en sesiones estructuradas con eventos detectados, violaciones de velocidad y KPIs calculados.

**Arquitectura:**
```
Archivos TXT → Parsers Robustos → UnifiedFileProcessor → Session → Post-Processing
                                                                              ├── Stability Events
                                                                              ├── Speed Violations  
                                                                              └── KPIs
```

---

## 1. File Formats

### 1.1 GPS Files

**File Naming Convention:**
```
GPS_DOBACK###_YYYYMMDD.txt
```
Example: `GPS_DOBACK024_20251127.txt`

**Headers:**
- **Formato Antiguo (comma-delimited):**
  ```
  Hora Raspberry-HH:MM:SS,Fecha,Hora GPS-HH:MM:SS,Latitud,Longitud,Altitud,HDOP,Fix,NumSats,Velocidad(km/h)
  ```
- **Formato Nuevo (semicolon-delimited):**
  ```
  [Empty Line]
  GPS;DD/MM/YYYY HH:MM:SS;DOBACK###;Sesión:N
  Timestamp;FechaGPS;HoraGPS;Latitud;Longitud;Altitud;HDOP;Fix;NumSats;Velocidad(km/h)
  ```

**Field Specification:**

| Field | Position (New) | Position (Old) | Type | Unit | Description |
|-------|---------------|----------------|------|------|-------------|
| Timestamp | 0 | - | String | - | Full timestamp (DD/MM/YYYY HH:MM:SS) |
| FechaGPS | 1 | 1 | String | - | Date (DD/MM/YYYY) |
| HoraGPS | 2 | 2 | String | - | Time (HH:MM:SS) |
| Latitud | 3 | 3 | Float | degrees | Latitude (-90 to 90) |
| Longitud | 4 | 4 | Float | degrees | Longitude (-180 to 180) |
| Altitud | 5 | 5 | Float | meters | Altitude |
| HDOP | 6 | 6 | Float | - | Horizontal Dilution of Precision |
| Fix | 7 | 7 | String | - | GPS Fix type |
| NumSats | 8 | 8 | Int | - | Number of satellites |
| Velocidad | 9 | 9 | Float | km/h | Speed |

**Validation Rules:**
- Coordinates must be within Spain: Lat 36-44°N, Lon -10 to 5°E
- Speed must be < 200 km/h
- GPS jumps > 1km in < 1 second are filtered
- Gaps < 10 seconds are interpolated

**Sample Data (New Format):**
```
;GPS;27/11/2025 08:30:00;DOBACK024;Sesión:1
14/11/2025 08:31:15;27/11/2025;08:31:15;40.4168;-3.7038;650;1.2;3;12;45.5
14/11/2025 08:31:16;27/11/2025;08:31:16;40.4169;-3.7037;651;1.1;4;15;47.2
```

**Parser:** `/backend/src/services/parsers/RobustGPSParser.ts`

---

### 1.2 Stability Files (Estabilidad)

**File Naming Convention:**
```
ESTABILIDAD_DOBACK###_YYYYMMDD.txt
```
Example: `ESTABILIDAD_DOBACK024_20251127.txt`

**Headers:**
```
ESTABILIDAD;DD/MM/YYYY HH:MM:SSAM/PM;DOBACK###;Sesión:N
ax; ay; az; gx; gy; gz; roll; pitch; yaw; timeantwifi; usciclo1-5; SI; accmag; microsds; k3;
```

**Field Specification:**

| Field | Position | Type | Unit | Description | Notes |
|-------|----------|------|------|-------------|-------|
| ax | 0 | Float | m/s² | Acceleration X (lateral) | Original: mg/100 |
| ay | 1 | Float | m/s² | Acceleration Y (longitudinal) | Original: mg/100 |
| az | 2 | Float | m/s² | Acceleration Z (vertical) | Original: mg/100 |
| gx | 3 | Float | °/s | Gyroscope X (roll rate) | |
| gy | 4 | Float | °/s | Gyroscope Y (pitch rate) | |
| gz | 5 | Float | °/s | Gyroscope Z (yaw rate) | |
| roll | 6 | Float | degrees | Roll angle | |
| pitch | 7 | Float | degrees | Pitch angle | |
| yaw | 8 | Float | degrees | Yaw angle | |
| timeantwifi | 9 | Float | ms | Time since WiFi connection | |
| usciclo1-5 | 10-14 | Float | - | Microcycle counters | |
| SI | 15 | Float | [0,1] | Stability Index | May come as 0-100, normalized |
| accmag | 16 | Float | m/s² | Acceleration magnitude | Original: mg/100 |
| microsds | 17 | Float | - | Micro SD status | |
| k3 | 18 | Float | - | Calibration constant | |

**Timestamp Structure:**
- Headers contain timestamp: `ESTABILIDAD;DD/MM/YYYY HH:MM:SSAM/PM;...`
- Intermediate markers: `HH:MM:SS` lines every ~10 measurements
- Measurements at 10 Hz (100ms intervals)

**Scale Factor:**
- **CRITICAL:** Values are in mg (millig) divided by 100 to get m/s²
- Formula: `value_m_s2 = value_raw / 100`
- Example: `az = 981 / 100 = 9.81 m/s²` (gravity)

**Validation Rules:**
- 19 fields required (20 with trailing empty field)
- SI must be normalized to [0,1]
- accmag should be in range 980-1030 mg (9.8-10.3 m/s²)
- az average should be ~9.81 m/s² when stationary

**Sample Data:**
```
ESTABILIDAD;27/11/2025 08:30:00AM;DOBACK024;Sesión:1
08:30:00
0.012;0.045;9.810;0.5;0.3;0.1;0.5;0.2;180.0;1000;0;0;0;0;0;0.89;9.85;512;1.15
08:30:01
0.015;0.052;9.805;0.6;0.4;0.2;0.6;0.3;180.1;1001;1;0;0;0;0;0.87;9.82;513;1.15
```

**Parser:** `/backend/src/services/parsers/RobustStabilityParser.ts`

---

### 1.3 Rotativo Files (Tachograph)

**File Naming Convention:**
```
ROTATIVO_DOBACK###_YYYYMMDD.txt
```
Example: `ROTATIVO_DOBACK024_20251127.txt`

**Headers:**
```
ROTATIVO;DD/MM/YYYY-HH:MM:SS;DOBACK###;Sesión:N
Fecha-Hora;Estado
```

**Field Specification:**

| Field | Position | Type | Unit | Description |
|-------|----------|------|------|-------------|
| Timestamp | 0 | DateTime | - | DateTime (DD/MM/YYYY HH:MM:SS) |
| State | 1 | String | - | 0=OFF, 1=ON |

**Key Types (Operational Keys):**
| Value | Meaning | Description |
|-------|---------|-------------|
| 0 | Taller | Vehicle in workshop |
| 1 | Parque | Vehicle in park |
| 2 | Emergencia | Emergency mode |
| 3 | Incendio | Fire mode |
| 5 | Regreso | Return mode |

**Validation Rules:**
- State must be '0' or '1'
- Timestamp must be valid datetime
- Optional third column for key type (0,1,2,3,5)

**Sample Data:**
```
ROTATIVO;27/11/2025-08:30:00;DOBACK024;Sesión:1
Fecha-Hora;Estado
27/11/2025-08:30:00;0
27/11/2025-08:30:05;1;1
27/11/2025-09:45:30;0
27/11/2025-12:00:00;1;5
```

**Parser:** `/backend/src/services/parsers/RobustRotativoParser.ts`

---

### 1.4 CAN Files

**File Naming Convention:**
```
CAN_DOBACK###_YYYYMMDD.txt
```

**Status:** CAN files are currently **NOT processed** by the ingestion system. They are detected but skipped.

**Parser Location:** `/backend/src/utils/optimalParsers.ts` (CANStreamParser)

**Interface Definition:**
```typescript
interface CANData {
    timestamp: Date;
    engineRpm: number;
    vehicleSpeed: number;
    fuelSystemStatus: string;
    engineTemperature: number;
    fuelConsumption: number;
}
```

---

## 2. Ingestion Pipeline

### 2.1 Architecture Overview

```
┌─────────────────────────────────────────────────────────────────────────────┐
│                           INGESTION ARCHITECTURE                            │
├─────────────────────────────────────────────────────────────────────────────┤
│                                                                             │
│  ┌──────────────┐    ┌──────────────┐    ┌──────────────┐                  │
│  │   FILE       │    │   FILE       │    │   FOLDER     │                  │
│  │   UPLOAD     │    │   WATCHER    │    │   SCAN       │                  │
│  │   (API)      │    │   (Auto)     │    │   (Batch)    │                  │
│  └──────┬───────┘    └──────┬───────┘    └──────┬───────┘                  │
│         │                   │                   │                           │
│         └───────────────────┼───────────────────┘                           │
│                             ▼                                               │
│                    ┌──────────────┐                                        │
│                    │  INGESTION   │                                        │
│                    │    JOB       │                                        │
│                    │  CREATION    │                                        │
│                    └──────┬───────┘                                        │
│                             ▼                                               │
│                    ┌──────────────┐                                        │
│                    │   UNIFIED    │                                        │
│                    │   FILE       │                                        │
│                    │  PROCESSOR   │──────────┐                             │
│                    │   V2         │          │                             │
│                    └──────┬───────┘          │                             │
│                             │                │                             │
│              ┌─────────────┼────────────────┼─────────────┐              │
│              ▼             ▼                ▼             ▼              │
│     ┌────────────┐ ┌────────────┐ ┌────────────┐ ┌────────────┐            │
│     │   GPS      │ │ STABILITY  │ │  ROTATIVO  │ │    CAN     │            │
│     │  Parser    │ │   Parser   │ │   Parser   │ │   Parser   │            │
│     └─────┬──────┘ └─────┬──────┘ └─────┬──────┘ └─────┬──────┘            │
│           │              │               │              │                    │
│           └──────────────┴───────┬───────┴──────────────┘                    │
│                                  ▼                                            │
│                         ┌──────────────┐                                    │
│                         │   SESSION    │                                    │
│                         │   CREATION   │                                    │
│                         └──────┬───────┘                                    │
│                                │                                            │
│              ┌─────────────────┼─────────────────┐                          │
│              ▼                 ▼                 ▼                          │
│     ┌────────────┐ ┌─────────────────┐ ┌────────────┐                       │
│     │  GPS       │ │ STABILITY       │ │ ROTATIVO   │                       │
│     │ MEASUREMENT│ │ MEASUREMENT     │ │ MEASUREMENT│                       │
│     └────────────┘ └─────────────────┘ └────────────┘                       │
│                                │                                            │
│                                ▼                                            │
│                    ┌─────────────────────┐                                  │
│                    │   POST-PROCESSING   │                                  │
│                    │   PIPELINE          │                                  │
│                    └────────┬────────────┘                                  │
│                             │                                               │
│     ┌───────────────────────┼───────────────────────┐                       │
│     ▼                       ▼                       ▼                       │
│ ┌──────────────┐  ┌───────────────────┐  ┌──────────────┐              │
│ │ STABILITY    │  │ SPEED VIOLATION    │  │ ADVANCED KPI  │              │
│ │ EVENT        │  │ POST-PROCESSOR     │  │ CALCULATION   │              │
│ │ DETECTOR     │  │                    │  │ SERVICE       │              │
│ └──────────────┘  └───────────────────┘  └──────────────┘              │
│                                                                             │
└─────────────────────────────────────────────────────────────────────────────┘
```

### 2.2 Entry Points

| Endpoint | Method | Handler | Purpose |
|----------|--------|---------|---------|
| `/api/upload-unified/unified` | POST | UnifiedFileProcessor | Manual file upload |
| `/api/upload/automatic` | POST | IngestionService | Automatic upload trigger |
| Folder Watch | - | FileWatcherService | Auto-detect new files |
| Batch Scan | - | IngestionService.scanAndEnqueue | Process pending folder |

### 2.3 Detailed Flow

#### Step 1: File Detection & Validation

```
1.1. File received (upload or folder scan)
1.2. Validate filename pattern:
     ^(?<type>ESTABILIDAD|GPS|ROTATIVO|CAN)_(?<vehicle>DOBACK\d{3})_(?<date>\d{8})\.txt$
1.3. Calculate file hash (SHA-256)
1.4. Check for duplicates (fileHash + organizationId)
1.5. Create IngestionJob with status PENDING
```

#### Step 2: File Processing

```
2.1. Read file buffer
2.2. Route to appropriate parser:
     - GPS → parseGPSRobust()
     - ESTABILIDAD → parseEstabilidadRobust()
     - ROTATIVO → parseRotativoRobust()
2.3. Parser validates and normalizes data
2.4. Parser returns structured data + quality metrics
```

#### Step 3: Session Creation

```
3.1. Check if session exists for vehicle + date
3.2. If exists: merge data or skip (depending on type)
3.3. If new: create Session record
3.4. Store measurements in batch inserts:
     - GpsMeasurement
     - StabilityMeasurement
     - RotativoMeasurement
```

#### Step 4: Post-Processing

```
4.1. Event Detection (Stability)
    - Process StabilityMeasurements
    - Apply SI thresholds
    - Classify event types and severity
    - Store in stability_events

4.2. Speed Violation Analysis
    - Get speed limits (OSM/Valhalla/Heuristic)
    - Detect episodes of speeding
    - Store in SpeedViolation

4.3. KPI Calculation
    - Calculate time in zones
    - Count events by severity
    - Calculate distances
    - Store in AdvancedVehicleKPI
```

### 2.4 File Grouping Requirements

**Files are processed in GROUPS per vehicle + date:**

| Required Files | Status |
|---------------|--------|
| GPS | REQUIRED |
| ESTABILIDAD | REQUIRED |
| ROTATIVO | REQUIRED |
| CAN | IGNORED (not processed) |

**Grouping Logic:**
```typescript
const groupKey = `${organizationId}_${vehicleId}_${date}`;
// All three files (GPS, ESTABILIDAD, ROTATIVO) must be present
// If any are missing, the group is rejected and jobs remain PENDING
```

### 2.5 Error Handling

| Error Type | Handling | Recovery |
|-----------|----------|----------|
| Invalid filename | Log warning, skip file | Manual |
| Duplicate file | Skip (log debug) | Automatic |
| Incomplete group | Jobs stay PENDING | Wait for missing files |
| Parse error | Mark job FAILED, log details | Manual retry |
| Database error | Mark job FAILED, retry once | Automatic retry |
| Session exists | Mark jobs COMPLETED, skip | Automatic |

---

## 3. Data Models

### 3.1 Core Models

#### Session
```prisma
model Session {
  id             String       @id @default(dbgenerated("gen_random_uuid()"))
  vehicleId      String
  userId         String
  conductorId    String?
  startTime      DateTime
  endTime        DateTime?
  sequence       Int
  sessionNumber  Int
  status         SessionStatus @default(ACTIVE)
  type           SessionType   @default(ROUTINE)
  organizationId String
  parkId         String?
  zoneId         String?
  source         String
  matcheddistance Float?
  matchedduration Float?
  processingversion String?
  
  // Relations
  GpsMeasurement      GpsMeasurement[]
  StabilityMeasurement StabilityMeasurement[]
  RotativoMeasurement RotativoMeasurement[]
  CanMeasurement       CanMeasurement[]
  stability_events    stability_events[]
  SpeedViolation       SpeedViolation[]
}
```

#### GpsMeasurement
```prisma
model GpsMeasurement {
  id         String  @id
  latitude   Float
  longitude  Float
  altitude   Float
  speed      Float
  satellites Int
  quality    String?
  hdop       Float?
  fix        String?
  heading    Float?
  accuracy   Float?
  confidence Float?  // GPS quality confidence (0-1)
  sessionId  String
  timestamp  DateTime
  geog       Unsupported("geography")?  // PostGIS point
  
  @@unique([sessionId, timestamp])
  @@index([geog], type: Gist)
}
```

#### StabilityMeasurement
```prisma
model StabilityMeasurement {
  id           String  @id
  timestamp    DateTime
  ax           Float   // m/s²
  ay           Float   // m/s²
  az           Float   // m/s²
  gx           Float   // °/s
  gy           Float   // °/s
  gz           Float   // °/s
  roll         Float?
  pitch        Float?
  yaw          Float?
  timeantwifi  Float?
  usciclo1-8   Float   // Microcycles
  si           Float   // Stability Index [0,1]
  accmag       Float   // m/s²
  microsds     Float?
  k3           Float?
  sif          Float?  // Frontal Stability Index
  confidence   Float?   // Stability confidence (0-1)
  sessionId    String
  
  @@unique([sessionId, timestamp])
}
```

#### RotativoMeasurement
```prisma
model RotativoMeasurement {
  id        String   @id
  sessionId String
  timestamp DateTime
  state     String   // '0' or '1'
  key       Int?     // Operational key (0,1,2,3,5)
  
  @@unique([sessionId, timestamp])
}
```

#### CanMeasurement
```prisma
model CanMeasurement {
  id              String  @id
  timestamp       DateTime
  engineRpm       Float
  vehicleSpeed    Float
  fuelSystemStatus Float
  temperature     Float?
  absActive       Boolean?
  brakePressure   Float?
  espActive       Boolean?
  gearPosition    Int?
  steeringAngle   Float?
  throttlePosition Float?
  sessionId       String
  
  @@unique([sessionId, timestamp])
}
```

### 3.2 Event Models

#### stability_events
```prisma
model stability_events {
  id                 String   @id
  session_id         String
  timestamp          DateTime
  lat               Float?
  lon               Float?
  type              String   // Event type
  details           Json?    // Raw values at event time
  rotativoState     Int?     // 0=OFF, 1=ON
  speed             Float?
  severity          String?   // grave, moderada, leve
  confidence        Float?    // Event confidence (0-1)
  keyType          Int?
  interpolatedGPS   Boolean?
  turn_direction    String?
  lateral_accel    Float?
  longitudinal_accel Float?
  vertical_accel   Float?
  angular_velocity Float?
  geog             Unsupported("geography")?
  dedupeKey        String?   // For idempotency
  lensId           String?   // Interpretation lens used
  
  @@unique([session_id, dedupeKey])
  @@index([geog], type: Gist)
  @@index([session_id, severity, timestamp(sort: Desc)])
}
```

#### SpeedViolation
```prisma
model SpeedViolation {
  id               String   @id
  sessionId        String
  timestamp        DateTime
  lat              Float
  lon              Float
  speed            Float     // Actual speed (km/h)
  speedLimit       Float     // Limit (km/h)
  excess           Float     // Speed excess (km/h)
  violationType    String    // LEVE, MODERADA, GRAVE, MUY_GRAVE
  roadType         String
  rotativoOn       Boolean
  inPark           Boolean
  vehicleId        String
  organizationId    String
  confidence       String?   // high, medium, low
  source           String?   // osm, valhalla, heuristic
  reviewStatus     String?
  confidenceScore  Float?
  startTime       DateTime?
  endTime         DateTime?
  osmWayId        BigInt?
  limitSource     String?
  valhallaRoadClass String?
  matchDistance   Float?
  gpsHdop         Float?
  gpsNumSats      Int?
  analysisVersion  String?
  
  @@index([organizationId, violationType, timestamp(sort: Desc)])
}
```

### 3.3 KPI Models

#### AdvancedVehicleKPI
```prisma
model AdvancedVehicleKPI {
  id                 String   @id
  vehicleId          String
  date               DateTime
  organizationId     String
  
  // Time metrics (minutes)
  tiempoEnParque     Int
  tiempoEnTaller     Int
  tiempoFueraParque  Int
  tiempoEnZonaSensible Int
  
  // Time with/without rotativo
  tiempoEnParqueConRotativo     Int
  tiempoEnParqueSinRotativo     Int
  tiempoFueraParqueConRotativo  Int
  tiempoFueraParqueSinRotativo   Int
  tiempoEnTallerConRotativo      Int
  tiempoEnTallerSinRotativo      Int
  
  // Events by severity
  eventosCriticos    Int
  eventosPeligrosos  Int
  eventosModerados   Int
  eventosLeves       Int
  
  // Events by location
  eventosCriticosEnParque     Int
  eventosCriticosFueraParque  Int
  eventosCriticosEnTaller     Int
  
  // Speed metrics
  tiempoExcediendoVelocidad           Int
  tiempoExcediendoVelocidadEnParque   Int
  tiempoExcediendoVelocidadFueraParque Int
  maxVelocidadAlcanzada               Float
  velocidadPromedio                   Float
  excesosVelocidadLeves               Int
  excesosVelocidadModerados           Int
  excesosVelocidadGraves              Int
  excesosVelocidadMuyGraves           Int
  
  // GPS stats
  totalPuntosGPS     Int
  totalTiempo        Int
  distanciaRecorrida Float
  tiempoEnMovimiento Int
  tiempoDetenido     Int
  
  // Compatibility
  clave2Minutes      Int
  clave5Minutes      Int
  outOfParkMinutes   Int
  timeInWorkshop     Int
  eventsHigh         Int
  eventsModerate     Int
  
  calculatedAt       DateTime
  isValid            Boolean @default(true)
  calculationVersion String
  
  @@unique([vehicleId, date])
}
```

### 3.4 Ingestion Models

#### IngestionJob
```prisma
model IngestionJob {
  id             String             @id
  organizationId String
  vehicleId      String?
  filePath       String
  fileName       String
  fileType       ProcessingFileType // CAN, ESTABILIDAD, GPS, ROTATIVO
  fileHash       String
  status         IngestionJobStatus  // PENDING, PROCESSING, COMPLETED, FAILED
  priority       Int                @default(0)
  sessionIds     String[]
  errorMessage   String?
  errorDetails   Json?
  detectedAt     DateTime
  startedAt      DateTime?
  completedAt    DateTime?
  processedBy    String?
  
  @@unique([fileHash, organizationId])
  @@index([status, priority])
}
```

#### DataQualityMetrics
```prisma
model DataQualityMetrics {
  id                String   @id
  sessionId         String   @unique
  
  // GPS quality
  gpsTotal          Int
  gpsValidas        Int
  gpsSinSenal       Int
  gpsInterpoladas   Int
  porcentajeGPSValido Float
  
  // Stability quality
  estabilidadTotal   Int
  estabilidadValidas Int
  
  // Rotativo quality
  rotativoTotal     Int
  rotativoValidas   Int
  
  problemas         Json?
  
  @@index([porcentajeGPSValido(sort: Desc)])
}
```

---

## 4. Calculations

### 4.1 Stability Index (SI)

**Definition:** Measure of vehicle stability (0-1 scale)

| SI Range | Meaning | Event Threshold |
|----------|---------|-----------------|
| 0.0 - 0.20 | Critical instability | GRAVE event |
| 0.20 - 0.35 | Moderate instability | MODERADA event |
| 0.35 - 0.50 | Light instability | LEVE event |
| 0.50 - 1.0 | Stable | No event |

**Formula:**
```
SI comes from firmware directly, normalized to [0,1]
If SI > 1: SI_normalized = SI / 100
Clamp to [0, 1]
```

### 4.2 Frontal Stability Index (SIF)

**Definition:** Index measuring risk of frontal rollover

**Formula (from firmware):**
```typescript
phi1F = abs(atan(ay / az))                    // Current frontal angle (radians)
phi1critF = atan((k4 / 2) / h)               // Critical frontal angle (radians)
SIF = 1 - k1 * (phi1F / phi1critF)           // Frontal Stability Index

// Clamp to [0, 1]
```

**Default Parameters:**
- k1 = 1.15 (weight factor)
- k4 = 1.1 m (front wheelbase distance)
- h = 1.3 m (center of gravity height)

**Risk Threshold:**
- SIF < 0.17 indicates critical frontal rollover risk

### 4.3 Geometry Calculations

#### Haversine Distance
```typescript
function haversineDistance(lat1, lon1, lat2, lon2): number {
    const R = 6371000; // Earth radius in meters
    const dLat = toRadians(lat2 - lat1);
    const dLon = toRadians(lon2 - lon1);
    
    const a = Math.sin(dLat/2)² + 
              Math.cos(toRadians(lat1)) * Math.cos(toRadians(lat2)) * 
              Math.sin(dLon/2)²;
    
    const c = 2 * atan2(√a, √(1-a));
    
    return R * c; // Distance in meters
}
```

#### PostGIS Operations

| Operation | PostGIS Function | Purpose |
|-----------|------------------|---------|
| Point creation | `ST_SetSRID(ST_MakePoint(lon, lat), 4326)` | Create GPS point |
| Distance | `ST_DWithin(geography, geography, radius)` | Check proximity |
| Within polygon | `ST_Within(point, polygon)` | Check geofence |
| Valid geometry | `ST_IsValid(geometry)` | Validate geofence |

### 4.4 Event Detection Formulas

#### Rollover Imminent
```typescript
condition = SI < 0.10 AND (|roll| > 10° OR |gx| > 30°/s)
severity = GRAVE (forced)
```

#### Dangerous Drift
```typescript
condition = |gx| > 45°/s AND SI < 0.50
severity = by SI threshold
```

#### Harsh Maneuver
```typescript
condition = |Δgx| > 100°/s² OR |ay| > 3.0 m/s²
severity = by SI threshold
```

#### Lateral Inclination
```typescript
condition = roll > 20° (critical) or roll > 15° (moderate)
severity = GRAVE or MODERADA
```

### 4.5 Speed Violation Calculations

#### Speed Excess
```typescript
excess = speed_actual - speed_limit
violationType = classifyExcess(excess)

// Classification
| Excess (km/h) | Type |
|----------------|------|
| 0-10 | LEVE |
| 10-20 | MODERADA |
| 20-30 | GRAVE |
| >30 | MUY_GRAVE |
```

#### Speed Limit Sources (Priority)
1. Valhalla (OSRM-based map matching)
2. OSM (OpenStreetMap data)
3. Heuristic (based on road type)
4. Default (organization config)

---

## 5. Event Detection

### 5.1 Stability Events

| Event Type | Detection Logic | Threshold | Severity |
|------------|----------------|-----------|----------|
| VUELCO_INMINENTE | SI < 0.10 AND (\|roll\| > 10° OR \|gx\| > 30°/s) | Forced GRAVE | GRAVE |
| RIESGO_VUELCO | SI < 0.50 | By SI value | GRAVE/MODERADA/LEVE |
| DERIVA_PELIGROSA | \|gx\| > 45°/s AND SI < 0.50 | By SI | GRAVE/MODERADA/LEVE |
| MANIOBRA_BRUSCA | \|Δgx\| > 100°/s² OR \|ay\| > 3.0 m/s² | By SI | GRAVE/MODERADA/LEVE |
| INCLINACION_LATERAL_EXCESIVA | roll > 20° | Static | GRAVE |
| CURVA_ALTA_VELOCIDAD | ay > 0.3g AND roll < 20° AND roll_rate < 10°/s | Dynamic | GRAVE/MODERADA |
| MANIOBRA_LATERAL_BRUSCA | roll_rate > 15°/s AND roll < 10° | Harsh turn | GRAVE/MODERADA |
| IMPACTO_O_BACHE | az > 1300 mg | Vertical | GRAVE |
| PENDIENTE_O_CABECEO_BRUSCO | pitch > 12° | Longitudinal | GRAVE/MODERADA |
| CARGA_DINAMICA_ELEVADA | accmag > 1300 mg | Load shift | GRAVE |
| ZONA_INESTABLE | Δgz > 50°/s AND >3 gx peaks | Terrain | LEVE |

### 5.2 Severity Thresholds

```typescript
const UMBRALES = {
    EVENTO_MAXIMO: 0.50,    // Only generate events if SI < 0.50
    GRAVE: 0.20,           // SI < 0.20
    MODERADA: 0.35,        // 0.20 ≤ SI < 0.35
    LEVE: 0.50            // 0.35 ≤ SI < 0.50
};
```

### 5.3 Event Correlation

Events are correlated with:
- **GPS Location:** Nearest GPS point within ±30 seconds
- **Rotativo State:** State at event timestamp (±5 seconds)
- **Speed:** From correlated GPS point

### 5.4 Geofence Event Filtering

Events **NOT stored** if:
1. Inside any enabled geofence (park, workshop, sensitive zone)
2. SI ≥ 0.50 (stable)
3. No GPS correlation available
4. Duplicate within 3 seconds (deduplication)

---

## 6. KPIs Summary

### 6.1 KPI Categories

#### Time-Based KPIs

| KPI | Unit | Source | Calculation |
|-----|------|--------|-------------|
| tiempoEnParque | minutes | GPS + Zones | Points inside park geofence |
| tiempoEnTaller | minutes | GPS + Zones | Points inside workshop zone |
| tiempoFueraParque | minutes | GPS + Zones | Points outside all zones |
| tiempoEnZonaSensible | minutes | GPS + Zones | Points inside sensitive zone |
| tiempoEnMovimiento | minutes | GPS speed | Points where speed > 5 km/h |
| tiempoDetenido | minutes | GPS speed | Points where speed = 0 |

#### Operational State KPIs

| KPI | Unit | Source | Calculation |
|-----|------|--------|-------------|
| clave2Minutes | minutes | Rotativo key=2 | Time with key type 2 |
| clave5Minutes | minutes | Rotativo key=5 | Time with key type 5 |
| outOfParkMinutes | minutes | GPS + Rotativo | Time outside park with rotativo ON |
| timeInWorkshop | minutes | GPS + Zone type | Time in workshop zone |

#### Event KPIs

| KPI | Unit | Source | Calculation |
|-----|------|--------|-------------|
| eventosCriticos | count | stability_events | Events with severity=grave |
| eventosPeligrosos | count | stability_events | Events with severity=grave (alt name) |
| eventosModerados | count | stability_events | Events with severity=moderada |
| eventosLeves | count | stability_events | Events with severity=leve |
| eventsHigh | count | stability_events | Alias for eventosCriticos |
| eventsModerate | count | stability_events | Alias for eventosModerados |

#### Speed KPIs

| KPI | Unit | Source | Calculation |
|-----|------|--------|-------------|
| maxVelocidadAlcanzada | km/h | GPS | Maximum speed in session |
| velocidadPromedio | km/h | GPS | Average speed |
| tiempoExcediendoVelocidad | minutes | SpeedViolation | Total time over limit |
| excesosVelocidadLeves | count | SpeedViolation | Count of LEVE violations |
| excesosVelocidadModerados | count | SpeedViolation | Count of MODERADA violations |
| excesosVelocidadGraves | count | SpeedViolation | Count of GRAVE violations |
| excesosVelocidadMuyGraves | count | SpeedViolation | Count of MUY_GRAVE violations |

#### Distance KPIs

| KPI | Unit | Source | Calculation |
|-----|------|--------|-------------|
| distanciaRecorrida | km | GPS | Sum of Haversine distances between points |
| totalPuntosGPS | count | GpsMeasurement | Number of GPS records |
| totalTiempo | seconds | Session | Session duration |

### 6.2 Rotativo Key Definitions

| Key | Value | Meaning | Typical Usage |
|-----|-------|---------|---------------|
| 0 | Taller | Workshop | Vehicle being serviced |
| 1 | Parque | Park | Vehicle stationary in designated area |
| 2 | Emergencia | Emergency | Emergency mode activated |
| 3 | Incendio | Fire | Fire mode (specific vehicles) |
| 5 | Regreso | Return | Return to base |

---

## 7. File Inventory

### 7.1 Parser Files

| File | Path | Purpose |
|------|------|---------|
| RobustGPSParser.ts | /backend/src/services/parsers/ | GPS file parsing |
| RobustStabilityParser.ts | /backend/src/services/parsers/ | Estabilidad file parsing |
| RobustRotativoParser.ts | /backend/src/services/parsers/ | Rotativo file parsing |
| gpsUtils.ts | /backend/src/services/parsers/ | GPS utilities (Haversine) |
| optimalParsers.ts | /backend/src/utils/ | Stream parsers for large files |

### 7.2 Service Files

| File | Path | Purpose |
|------|------|---------|
| IngestionService.ts | /backend/src/services/ | Main ingestion orchestration |
| UnifiedFileProcessorV2.ts | /backend/src/services/upload/ | File processing coordinator |
| EventDetectorWithGPS.ts | /backend/src/services/ | Event detection (canonical) |
| eventDetector.ts | /backend/src/services/ | Legacy event detector |
| SpeedViolationPostProcessor.ts | /backend/src/services/ | Speed violation analysis |
| AdvancedKPICalculationService.ts | /backend/src/services/ | KPI calculation |
| PostGISGeometryService.ts | /backend/src/services/ | PostGIS operations |

### 7.3 Calculation Utilities

| File | Path | Purpose |
|------|------|---------|
| sifCalculator.ts | /backend/src/utils/ | SIF calculation |
| severity.ts | /backend/src/utils/ | Severity classification |
| haversineDistance | /backend/src/services/parsers/gpsUtils.ts | Distance calculation |

### 7.4 API Routes

| File | Path | Endpoints |
|------|------|-----------|
| upload.ts | /backend/src/routes/ | POST /upload/unified |
| sessions.routes.ts | /backend/src/routes/modules/ | Session management |
| stabilityEvents.routes.ts | /backend/src/routes/modules/ | Event queries |

---

## 8. Appendix

### A. GPS Coordinate Validation

```typescript
// Spain bounds
const SPAIN_BOUNDS = {
    minLat: 36.0,
    maxLat: 44.0,
    minLon: -10.0,
    maxLon: 5.0
};

// Validation
function isValidSpainCoordinates(lat, lon) {
    return lat >= SPAIN_BOUNDS.minLat && 
           lat <= SPAIN_BOUNDS.maxLat &&
           lon >= SPAIN_BOUNDS.minLon && 
           lon <= SPAIN_BOUNDS.maxLon;
}
```

### B. Stability Index Normalization

```typescript
function normalizeSI(rawSI: number): number {
    if (rawSI === null || rawSI === undefined) return 0;
    
    // If percentage (1-120), convert to decimal
    if (rawSI > 1 && rawSI <= 120) {
        return Math.min(Math.max(rawSI / 100, 0), 1);
    }
    
    // If > 120, invalid, return maximum
    if (rawSI > 120) return 1;
    
    // If already in [0, 1], use directly
    if (rawSI >= 0 && rawSI <= 1) return rawSI;
    
    // If negative, return 0
    if (rawSI < 0) return 0;
    
    // Fallback: clamp to [0, 1]
    return Math.min(Math.max(rawSI, 0), 1);
}
```

### C. Unit Conversion Reference

| From | To | Factor |
|------|-----|--------|
| mg (millig) | m/s² | divide by 100 |
| m/s² | mg | multiply by 100 |
| km/h | m/s | divide by 3.6 |
| m/s | km/h | multiply by 3.6 |
| degrees | radians | multiply by π/180 |
| radians | degrees | multiply by 180/π |

### D. Quality Thresholds

| Metric | Minimum | Target | Critical |
|--------|---------|--------|----------|
| GPS Valid % | 60% | 90% | <40% |
| Stability Valid % | 80% | 95% | <60% |
| Rotativo Valid % | 70% | 90% | <50% |
| GPS Satellites | 3 | 6+ | <3 |
| GPS HDOP | <3.0 | <1.5 | >5.0 |

---

## Document Revision History

| Version | Date | Author | Changes |
|---------|------|--------|---------|
| 1.0 | 2026-03-22 | Auto-generated | Initial complete documentation |

---

*This document is the complete technical reference for DobackSoft V3 ingestion system.*
