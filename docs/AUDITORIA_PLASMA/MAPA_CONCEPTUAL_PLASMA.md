# Mapa Conceptual DobackSoft → PLASMA

**Fecha:** 2026-01-25  
**Objetivo:** Mapear conceptos de DobackSoft a entidades universales de PLASMA y documentar qué existe, qué falta, y qué está implícito

---

## Tabla de Mapeo: Conceptos DobackSoft → PLASMA

| Concepto PLASMA | Concepto DobackSoft | Estado | Archivos/Ubicación | Notas |
|----------------|---------------------|--------|-------------------|-------|
| **Trace** (Huella temporal) | `Session` | ✅ Existe (Parcial) | `prisma/schema.prisma:Session` | Tiene `startTime`, `endTime`, pero falta trazabilidad de origen |
| | `operational_state_segments` | ✅ Existe (Parcial) | `prisma/schema.prisma:operational_state_segments` | Timeline de claves 0-5, pero falta unificación con múltiples fuentes |
| | Mediciones ordenadas por timestamp | ✅ Existe | `GpsMeasurement`, `StabilityMeasurement`, `RotativoMeasurement` | Ordenadas pero no unificadas explícitamente |
| **Fact** (Hecho observado) | `GpsMeasurement` | ✅ Existe (Parcial) | `prisma/schema.prisma:GpsMeasurement` | Tiene datos pero falta `confidence`, `source`, `evidence` |
| | `StabilityMeasurement` | ✅ Existe (Parcial) | `prisma/schema.prisma:StabilityMeasurement` | Tiene `si`, `ax`, `ay`, `az` pero falta metadatos de calidad |
| | `RotativoMeasurement` | ✅ Existe (Parcial) | `prisma/schema.prisma:RotativoMeasurement` | Tiene `state` pero falta validación explícita |
| **Event** (Evento detectado) | `stability_events` | ✅ Existe (Parcial) | `prisma/schema.prisma:stability_events` | Tiene `type`, `severity`, `timestamp` pero falta `evidence[]` explícita |
| | `dedupeKey` | ✅ Existe | `stability_events.dedupeKey` | Idempotencia implementada |
| | Correlación GPS | ✅ Existe (Parcial) | `EventDetectorWithGPS.ts` | Correlaciona pero no guarda `confidence` de correlación |
| **Evidence** (Evidencia) | `DataQualityMetrics` | ⚠️ Parcial | `prisma/schema.prisma:DataQualityMetrics` | Guarda `porcentajeGPSValido` pero no se usa en decisiones |
| | `offsetConfidence` | ❌ Calculado pero no persistido | `DataCorrelationService.ts:262` | Se calcula pero no se guarda |
| | Calidad de datos | ⚠️ Parcial | Parsers retornan estadísticas | Se calcula pero no siempre se persiste |
| **Timeline** (Línea temporal) | `operational_state_segments` | ✅ Existe (Parcial) | `prisma/schema.prisma:operational_state_segments` | Timeline de claves pero falta unificación con GPS/Estabilidad |
| | Mediciones por timestamp | ✅ Existe | Tablas de mediciones | Ordenadas pero no unificadas |
| | Resolución de conflictos | ❌ No existe | - | No hay sistema para resolver conflictos entre fuentes |
| **Lens** (Lente de interpretación) | Umbrales hardcodeados | ⚠️ Implícito | `EventDetectorWithGPS.ts`, `severity.ts` | SI < 0.50, SI < 0.20, etc. hardcodeados |
| | Reglas de negocio | ⚠️ Implícito | `generateOperationalSegments()` | Claves 0-5 en código, no configurables |
| | Lógica de detección | ⚠️ Implícito | `EventDetectorWithGPS.ts` | Algoritmos en código, no configurables |

---

## Análisis Detallado por Concepto PLASMA

### 1. Trace (Huella Temporal)

#### Qué Existe en DobackSoft

**Session (Sesión):**
- **Tabla:** `Session` en Prisma schema
- **Campos:** `id`, `vehicleId`, `startTime`, `endTime`, `organizationId`
- **Relaciones:** `GpsMeasurement[]`, `StabilityMeasurement[]`, `RotativoMeasurement[]`
- **Ubicación:** `prisma/schema.prisma:836-892`

**Operational State Segments (Segmentos Operacionales):**
- **Tabla:** `operational_state_segments`
- **Campos:** `sessionId`, `clave` (0-5), `startTime`, `endTime`, `durationSeconds`
- **Propósito:** Timeline de estados operacionales del vehículo
- **Ubicación:** `prisma/schema.prisma:1357-1372`

**Mediciones Ordenadas:**
- Todas las tablas de mediciones tienen `timestamp`
- Se ordenan por timestamp en queries
- **Ejemplo:** `GpsMeasurement.findMany({ orderBy: { timestamp: 'asc' } })`

#### Qué Falta para PLASMA

1. **Trazabilidad de Origen:**
   - ❌ No se guarda qué archivo generó qué medición
   - ⚠️ Tabla `ArchivoSubido` existe pero relación no siempre se mantiene
   - **Necesario:** `Trace.source = { file: "ESTABILIDAD_DOBACK028_20251008.txt", line: 1234 }`

2. **Versionado de Transformaciones:**
   - ❌ No se guarda qué transformaciones se aplicaron
   - **Necesario:** `Trace.transformations = [{ type: "SI_NORMALIZATION", version: "1.0", appliedAt: "2025-01-25T10:00:00Z" }]`

3. **Historial de Cambios:**
   - ❌ No se guarda cuándo se modificó la timeline
   - **Necesario:** `Trace.history = [{ action: "SEGMENT_MERGED", timestamp: "...", reason: "..." }]`

4. **Unificación de Múltiples Fuentes:**
   - ⚠️ Existen múltiples timelines (GPS, Estabilidad, Rotativo) pero no están unificadas explícitamente
   - **Necesario:** `Trace.unifiedTimeline = { segments: [...], sources: ["GPS", "ESTABILIDAD", "ROTATIVO"] }`

#### Mapeo Propuesto

```typescript
// PLASMA Trace
interface Trace {
  id: string;
  startTime: Date;
  endTime: Date;
  source: {
    file: string;
    line?: number;
    organizationId: string;
  };
  transformations: Transformation[];
  segments: TimelineSegment[];
  unifiedTimeline?: UnifiedTimeline;
  history: TraceHistory[];
}

// DobackSoft → PLASMA
const trace: Trace = {
  id: session.id,
  startTime: session.startTime,
  endTime: session.endTime,
  source: {
    file: archivoSubido.nombre, // ⚠️ Falta relación explícita
    organizationId: session.organizationId
  },
  transformations: [], // ❌ No existe
  segments: operationalStateSegments.map(s => ({
    type: `CLAVE_${s.clave}`,
    startTime: s.startTime,
    endTime: s.endTime,
    duration: s.durationSeconds
  })),
  unifiedTimeline: undefined, // ❌ No existe
  history: [] // ❌ No existe
};
```

---

### 2. Fact (Hecho Observado)

#### Qué Existe en DobackSoft

**GpsMeasurement:**
- **Tabla:** `GpsMeasurement`
- **Campos:** `timestamp`, `latitude`, `longitude`, `altitude`, `speed`, `satellites`, `hdop`
- **Ubicación:** `prisma/schema.prisma:415-439`

**StabilityMeasurement:**
- **Tabla:** `StabilityMeasurement`
- **Campos:** `timestamp`, `ax`, `ay`, `az`, `gx`, `gy`, `gz`, `roll`, `pitch`, `yaw`, `si`
- **Ubicación:** `prisma/schema.prisma:930-968`

**RotativoMeasurement:**
- **Tabla:** `RotativoMeasurement`
- **Campos:** `timestamp`, `state` (0, 1, 2)
- **Ubicación:** `prisma/schema.prisma:786-802`

#### Qué Falta para PLASMA

1. **Confianza del Hecho:**
   - ❌ No existe campo `confidence` en mediciones
   - **Necesario:** `Fact.confidence = 0.95` (GPS con 4+ satélites)

2. **Fuente del Hecho:**
   - ⚠️ Parcial: `sessionId` relaciona con sesión, pero no con archivo original
   - **Necesario:** `Fact.source = { file: "...", line: 1234, parser: "RobustGPSParser", version: "1.0" }`

3. **Evidencia de Validación:**
   - ⚠️ Parcial: Validaciones se hacen pero no se guardan
   - **Necesario:** `Fact.validated = { passed: true, validations: ["COORDINATES_IN_SPAIN", "SPEED_REASONABLE"], timestamp: "..." }`

4. **Metadatos de Calidad:**
   - ⚠️ Parcial: `DataQualityMetrics` existe pero no está vinculado a mediciones individuales
   - **Necesario:** `Fact.quality = { hdop: 1.2, satellites: 8, interpolated: false }`

#### Mapeo Propuesto

```typescript
// PLASMA Fact
interface Fact {
  id: string;
  timestamp: Date;
  data: Record<string, any>;
  confidence: number;
  source: {
    file: string;
    line?: number;
    parser: string;
    version: string;
  };
  validated: {
    passed: boolean;
    validations: string[];
    timestamp: Date;
  };
  quality: {
    hdop?: number;
    satellites?: number;
    interpolated: boolean;
  };
}

// DobackSoft → PLASMA
const fact: Fact = {
  id: gpsMeasurement.id,
  timestamp: gpsMeasurement.timestamp,
  data: {
    latitude: gpsMeasurement.latitude,
    longitude: gpsMeasurement.longitude,
    speed: gpsMeasurement.speed
  },
  confidence: calculateGPSConfidence(gpsMeasurement), // ❌ No existe función
  source: {
    file: "GPS_DOBACK028_20251008.txt", // ⚠️ Falta relación
    parser: "RobustGPSParser",
    version: "1.0"
  },
  validated: {
    passed: true, // ⚠️ Se valida pero no se guarda
    validations: ["COORDINATES_IN_SPAIN", "SPEED_REASONABLE"],
    timestamp: new Date()
  },
  quality: {
    hdop: gpsMeasurement.hdop,
    satellites: gpsMeasurement.satellites,
    interpolated: false // ⚠️ No se marca si es interpolado
  }
};
```

---

### 3. Event (Evento Detectado)

#### Qué Existe en DobackSoft

**stability_events:**
- **Tabla:** `stability_events`
- **Campos:** `id`, `session_id`, `timestamp`, `type`, `severity`, `lat`, `lon`, `speed`, `dedupeKey`
- **Ubicación:** `prisma/schema.prisma:1481-1519`

**DedupeKey:**
- **Campo:** `dedupeKey` en `stability_events`
- **Propósito:** Idempotencia (evitar eventos duplicados)
- **Constraint:** `unique_event_per_session` (línea 1503)

**Correlación GPS:**
- **Implementación:** `EventDetectorWithGPS.ts`
- **Proceso:** Busca GPS más cercano dentro de ±30s
- **Resultado:** Evento con `lat`, `lon`, `speed`

#### Qué Falta para PLASMA

1. **Evidencia Explícita:**
   - ❌ No existe relación explícita entre evento y mediciones que lo causaron
   - **Necesario:** `Event.evidence = [{ factId: "...", role: "TRIGGER" }, { factId: "...", role: "CONTEXT" }]`

2. **Confianza del Evento:**
   - ❌ No existe campo `confidence` en eventos
   - **Necesario:** `Event.confidence = 0.85` (basado en calidad de mediciones)

3. **Método de Detección:**
   - ⚠️ Implícito: Lógica en código pero no documentada
   - **Necesario:** `Event.detectionMethod = { algorithm: "EPISODE_BASED", version: "1.0", lens: "STABILITY_LENS_V1" }`

4. **Justificación:**
   - ❌ No se guarda por qué se detectó el evento
   - **Necesario:** `Event.justification = "SI < 0.50 for 1.2s, peak SI = 0.15, lateral accel = 2.5 m/s²"`

#### Mapeo Propuesto

```typescript
// PLASMA Event
interface Event {
  id: string;
  timestamp: Date;
  type: string;
  severity: string;
  confidence: number;
  evidence: Evidence[];
  detectionMethod: {
    algorithm: string;
    version: string;
    lens: string;
  };
  justification: string;
  location?: {
    lat: number;
    lon: number;
    source: "GPS" | "INTERPOLATED";
  };
}

// DobackSoft → PLASMA
const event: Event = {
  id: stabilityEvent.id,
  timestamp: stabilityEvent.timestamp,
  type: stabilityEvent.type,
  severity: stabilityEvent.severity,
  confidence: calculateEventConfidence(stabilityEvent), // ❌ No existe
  evidence: [
    // ❌ No existe relación explícita
    // Necesario: stabilityEvent.evidence = [{ factId: measurement.id, role: "TRIGGER" }]
  ],
  detectionMethod: {
    algorithm: "EPISODE_BASED",
    version: "1.0",
    lens: "STABILITY_LENS_V1" // ⚠️ Implícito, no explícito
  },
  justification: buildJustification(stabilityEvent), // ❌ No existe
  location: stabilityEvent.lat && stabilityEvent.lon ? {
    lat: stabilityEvent.lat,
    lon: stabilityEvent.lon,
    source: stabilityEvent.interpolatedGPS ? "INTERPOLATED" : "GPS"
  } : undefined
};
```

---

### 4. Evidence (Evidencia)

#### Qué Existe en DobackSoft

**DataQualityMetrics:**
- **Tabla:** `DataQualityMetrics`
- **Campos:** `sessionId`, `gpsTotal`, `gpsValidas`, `porcentajeGPSValido`, `estabilidadTotal`, `estabilidadValidas`
- **Ubicación:** `prisma/schema.prisma:142-160`
- **Problema:** Se guarda pero no se usa en decisiones de validación

**Cálculos de Confianza:**
- **offsetConfidence:** Se calcula en `DataCorrelationService.ts:262`
- **Código:** `offsetConfidence = closeDeltas / deltas.length`
- **Problema:** Se calcula pero no se persiste

**Estadísticas de Parsing:**
- Parsers retornan estadísticas (`GPSParsingResult.estadisticas`)
- **Problema:** Se calculan pero no siempre se persisten

#### Qué Falta para PLASMA

1. **Sistema Explícito de Evidencia:**
   - ❌ No existe tabla `Evidence`
   - ❌ No existe relación `Event.evidence[]`
   - **Necesario:** Tabla `Evidence` con `factId`, `eventId`, `confidence`, `method`, `validated`

2. **Confianza Vinculada:**
   - ❌ No existe `Fact.confidence`
   - ❌ No existe `Event.confidence`
   - **Necesario:** Cada hecho y evento debe tener confianza explícita

3. **Método de Validación:**
   - ⚠️ Validaciones se hacen pero no se documentan
   - **Necesario:** `Evidence.method = "HAVERSINE_DISTANCE", Evidence.validated = true`

4. **Fuente de Evidencia:**
   - ❌ No se guarda de dónde viene la evidencia
   - **Necesario:** `Evidence.source = { sensor: "GPS", calibration: "2025-01-01", accuracy: "±5m" }`

#### Mapeo Propuesto

```typescript
// PLASMA Evidence
interface Evidence {
  id: string;
  factId?: string;
  eventId?: string;
  confidence: number;
  method: string;
  source: {
    sensor?: string;
    calibration?: Date;
    accuracy?: string;
  };
  validated: {
    passed: boolean;
    validations: string[];
    timestamp: Date;
  };
}

// DobackSoft → PLASMA
const evidence: Evidence = {
  id: generateId(),
  factId: gpsMeasurement.id,
  eventId: stabilityEvent.id,
  confidence: offsetConfidence, // ⚠️ Se calcula pero no se persiste
  method: "TEMPORAL_CORRELATION",
  source: {
    sensor: "GPS",
    calibration: undefined, // ❌ No se guarda
    accuracy: "±5m" // ❌ No se guarda
  },
  validated: {
    passed: true, // ⚠️ Se valida pero no se guarda
    validations: ["WITHIN_30S_WINDOW", "VALID_COORDINATES"],
    timestamp: new Date()
  }
};
```

---

### 5. Timeline (Línea Temporal)

#### Qué Existe en DobackSoft

**operational_state_segments:**
- **Tabla:** `operational_state_segments`
- **Campos:** `sessionId`, `clave` (0-5), `startTime`, `endTime`, `durationSeconds`
- **Propósito:** Timeline de estados operacionales
- **Ubicación:** `prisma/schema.prisma:1357-1372`

**Mediciones Ordenadas:**
- Todas las mediciones tienen `timestamp`
- Se ordenan en queries: `orderBy: { timestamp: 'asc' }`

#### Qué Falta para PLASMA

1. **Timeline Unificada:**
   - ⚠️ Existen múltiples timelines (GPS, Estabilidad, Rotativo, Segmentos) pero no están unificadas
   - **Necesario:** `Timeline.unified = { segments: [...], sources: ["GPS", "ESTABILIDAD", "ROTATIVO", "SEGMENTS"] }`

2. **Resolución de Conflictos:**
   - ❌ No existe sistema para resolver conflictos entre fuentes
   - **Ejemplo:** GPS dice "en movimiento" pero Rotativo dice "parado"
   - **Necesario:** `Timeline.conflicts = [{ time: "...", sources: ["GPS", "ROTATIVO"], resolution: "..." }]`

3. **Versionado:**
   - ❌ No existe versionado de timeline
   - **Necesario:** `Timeline.version = "1.0", Timeline.history = [{ version: "1.0", changes: "..." }]`

4. **Múltiples Fuentes:**
   - ⚠️ Existen pero no están explícitamente unificadas
   - **Necesario:** `Timeline.sources = [{ type: "GPS", segments: [...] }, { type: "ESTABILIDAD", segments: [...] }]`

#### Mapeo Propuesto

```typescript
// PLASMA Timeline
interface Timeline {
  id: string;
  traceId: string;
  unified: {
    segments: TimelineSegment[];
    sources: string[];
  };
  sources: TimelineSource[];
  conflicts: TimelineConflict[];
  version: string;
  history: TimelineHistory[];
}

interface TimelineSegment {
  startTime: Date;
  endTime: Date;
  type: string;
  confidence: number;
  sources: string[];
}

// DobackSoft → PLASMA
const timeline: Timeline = {
  id: generateId(),
  traceId: session.id,
  unified: {
    segments: operationalStateSegments.map(s => ({
      startTime: s.startTime,
      endTime: s.endTime,
      type: `CLAVE_${s.clave}`,
      confidence: 1.0, // ⚠️ No se calcula
      sources: ["SEGMENTS"] // ⚠️ Solo una fuente
    })),
    sources: ["SEGMENTS"] // ❌ Falta unificar con GPS, ESTABILIDAD, ROTATIVO
  },
  sources: [
    { type: "SEGMENTS", segments: operationalStateSegments },
    // ❌ Falta: GPS timeline, ESTABILIDAD timeline, ROTATIVO timeline
  ],
  conflicts: [], // ❌ No se detectan conflictos
  version: "1.0", // ❌ No existe versionado
  history: [] // ❌ No existe historial
};
```

---

### 6. Lens (Lente de Interpretación)

#### Qué Existe en DobackSoft

**Umbrales Hardcodeados:**
- **SI < 0.50:** Umbral de evento (línea 376 de `EventDetectorWithGPS.ts`)
- **SI < 0.20:** Severidad GRAVE (`utils/severity.ts`)
- **0.20 ≤ SI < 0.35:** Severidad MODERADA
- **0.35 ≤ SI < 0.50:** Severidad LEVE

**Reglas de Negocio:**
- **Claves 0-5:** Lógica en `generateOperationalSegments()`
- **Clave 0:** En taller
- **Clave 1:** En parque
- **Clave 2:** Rotativo ON, fuera parque, en movimiento
- **Clave 3:** Rotativo ON, fuera parque, parado
- **Clave 5:** Rotativo OFF, fuera parque

**Lógica de Detección:**
- **Algoritmo:** Episode-based (episodios de SI < 0.50)
- **Ventana:** 700ms para cerrar episodio
- **Máxima duración:** 10 segundos

#### Qué Falta para PLASMA

1. **Sistema Explícito de Lentes:**
   - ❌ No existe tabla `Lens`
   - ❌ No existe configuración de lentes
   - **Necesario:** `Lens.config = { thresholds: { event: 0.50, grave: 0.20, ... }, rules: [...] }`

2. **Versionado de Lentes:**
   - ❌ No existe versionado
   - **Necesario:** `Lens.version = "1.0", Lens.history = [{ version: "1.0", changes: "..." }]`

3. **Múltiples Lentes:**
   - ❌ No existe sistema para múltiples interpretaciones
   - **Necesario:** `Event.lens = "STABILITY_LENS_V1", Event.alternativeLenses = [{ lens: "CONSERVATIVE_LENS", result: "..." }]`

4. **Configurabilidad:**
   - ❌ Umbrales están hardcodeados
   - **Necesario:** `Lens.configurable = true, Lens.thresholds = { event: configurable, grave: configurable, ... }`

#### Mapeo Propuesto

```typescript
// PLASMA Lens
interface Lens {
  id: string;
  name: string;
  version: string;
  config: {
    thresholds: {
      event: number;
      grave: number;
      moderate: number;
      light: number;
    };
    rules: Rule[];
  };
  history: LensHistory[];
}

// DobackSoft → PLASMA
const lens: Lens = {
  id: "STABILITY_LENS_V1",
  name: "Stability Lens V1",
  version: "1.0",
  config: {
    thresholds: {
      event: 0.50, // ⚠️ Hardcodeado en EventDetectorWithGPS.ts:376
      grave: 0.20, // ⚠️ Hardcodeado en severity.ts
      moderate: 0.35, // ⚠️ Hardcodeado en severity.ts
      light: 0.50 // ⚠️ Hardcodeado en severity.ts
    },
    rules: [
      // ⚠️ Implícito en código, no explícito
      { type: "EPISODE_BASED", endGap: 700, maxDuration: 10000 }
    ]
  },
  history: [] // ❌ No existe versionado
};
```

---

## Resumen: Qué Existe, Qué Falta, Qué Está Implícito

### ✅ Existe (Parcial)

- **Trace:** `Session` y `operational_state_segments` existen pero falta trazabilidad completa
- **Fact:** Mediciones existen pero falta confianza y fuente explícita
- **Event:** `stability_events` existe pero falta evidencia explícita
- **Timeline:** Segmentos existen pero falta unificación con múltiples fuentes

### ⚠️ Implícito (No Explícito)

- **Lens:** Umbrales y reglas están en código pero no como entidad explícita
- **Evidence:** Se calcula confianza pero no se persiste como entidad
- **Trazabilidad:** Relaciones existen pero no están completamente documentadas

### ❌ Falta (Necesario para PLASMA)

1. **Evidence Explícita:**
   - Tabla `Evidence` con relaciones a `Fact` y `Event`
   - Campo `confidence` en todas las entidades
   - Método de validación documentado

2. **Auditoría de Verdad:**
   - Sistema de auditoría de decisiones
   - Guardar quién/quién decidió qué
   - Guardar cuándo se tomó la decisión

3. **Lentes Configurables:**
   - Tabla `Lens` con configuración
   - Versionado de lentes
   - Múltiples lentes para diferentes interpretaciones

4. **Trazabilidad Completa:**
   - Relación explícita `Measurement → ArchivoSubido`
   - Guardar transformaciones aplicadas
   - Guardar validaciones pasadas/falladas

---

## Recomendaciones de Extracción para PLASMA

### 1. Extraer Núcleo de Trace

**Qué extraer:**
- Concepto de sesión con `startTime` y `endTime`
- Concepto de segmentos temporales
- Ordenamiento por timestamp

**Qué agregar:**
- Trazabilidad de origen explícita
- Versionado de transformaciones
- Historial de cambios

### 2. Extraer Núcleo de Fact

**Qué extraer:**
- Concepto de medición con `timestamp` y datos
- Validaciones de datos (coordenadas, velocidad, etc.)
- Parsers como transformadores de texto → objetos

**Qué agregar:**
- Campo `confidence` explícito
- Campo `source` explícito
- Campo `validated` explícito

### 3. Extraer Núcleo de Event

**Qué extraer:**
- Concepto de detección de eventos desde mediciones
- Clasificación de severidad
- Idempotencia con `dedupeKey`

**Qué agregar:**
- Relación explícita `Event.evidence[]`
- Campo `confidence` explícito
- Campo `detectionMethod` explícito

### 4. Extraer Núcleo de Evidence

**Qué extraer:**
- Concepto de calidad de datos (`DataQualityMetrics`)
- Cálculos de confianza (aunque no se persistan)

**Qué agregar:**
- Tabla `Evidence` explícita
- Relaciones `Evidence → Fact`, `Evidence → Event`
- Persistencia de confianza

### 5. Extraer Núcleo de Timeline

**Qué extraer:**
- Concepto de segmentos temporales
- Ordenamiento por timestamp

**Qué agregar:**
- Unificación de múltiples fuentes
- Resolución de conflictos
- Versionado

### 6. Extraer Núcleo de Lens

**Qué extraer:**
- Concepto de umbrales y reglas
- Lógica de detección (aunque esté en código)

**Qué agregar:**
- Sistema explícito de lentes
- Configurabilidad
- Versionado

---

## Conclusión

DobackSoft tiene **conceptos parciales** de todas las entidades PLASMA, pero falta:

1. **Formalización explícita** de conceptos implícitos
2. **Sistema de evidencia** completo
3. **Auditoría de verdad** para decisiones
4. **Lentes configurables** en lugar de hardcodeados
5. **Trazabilidad completa** de origen y transformaciones

**Próximo paso:** Diseñar esquema PLASMA universal basado en estos hallazgos.
