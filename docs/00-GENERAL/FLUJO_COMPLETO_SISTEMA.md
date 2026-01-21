# 🔄 Flujo Completo del Sistema DobackSoft

**Versión:** 2.0  
**Última actualización:** 13 de enero de 2026

---

## 📋 Resumen Ejecutivo

Este documento describe el flujo end-to-end completo del sistema DobackSoft (StabilSafe V3), desde la subida de archivos hasta la visualización de eventos de estabilidad en el frontend, con todos los nuevos campos implementados.

---

## 🏗️ Arquitectura General

```mermaid
flowchart TD
    subgraph sources [FUENTES DE DATOS]
        Firmware[Firmware Doback<br/>ISM330DHCX]
        Files[Archivos TXT<br/>ESTABILIDAD + GPS + ROTATIVO]
    end
    
    subgraph upload [SUBIDA]
        FTP[FTP Automático]
        Manual[Subida Manual Web]
        Ingestion[Ingesta Automática<br/>Escaneo Carpetas]
    end
    
    subgraph processing [PROCESAMIENTO]
        UFP[UnifiedFileProcessorV2]
        Parsers[RobustParsers<br/>Stability + GPS + Rotativo]
        Detection[SessionDetector<br/>Detección Multi-Sesión]
        Correlation[DataCorrelation<br/>Temporal ±5s]
    end
    
    subgraph storage [ALMACENAMIENTO]
        DB[(PostgreSQL + PostGIS)]
        Sessions[Sessions]
        Measurements[Measurements<br/>GPS + Stability + Rotativo]
        Events[stability_events<br/>Con turn_direction]
    end
    
    subgraph backend [BACKEND API]
        StabilityAPI[/api/stability-events<br/>Incluye nuevos campos]
        IngestionAPI[/api/ingestion<br/>Control automático]
        GenerateAPI[/api/generate-events<br/>Regeneración]
    end
    
    subgraph eventgen [GENERACIÓN EVENTOS]
        EventDetector[EventDetectorWithGPS<br/>Detector Canónico]
        Validators[Validadores<br/>siValidator + imuAxes]
        Classifiers[Clasificadores<br/>Severity + Type]
    end
    
    subgraph frontend [FRONTEND]
        Upload[UploadPage<br/>Drag & Drop]
        Stability[UnifiedEstabilidad<br/>Visualización Principal]
        EventModal[EventDetailsModal<br/>Detalles Evento]
        BlackSpots[BlackSpotsTab<br/>Puntos Negros]
        Timeline[OperationalTimeline<br/>Timeline HUD]
    end
    
    Firmware --> Files
    Files --> FTP
    Files --> Manual
    Files --> Ingestion
    
    FTP --> UFP
    Manual --> UFP
    Ingestion --> UFP
    
    UFP --> Parsers
    Parsers --> Detection
    Detection --> Correlation
    Correlation --> Measurements
    
    Measurements --> DB
    Sessions --> DB
    
    DB --> EventDetector
    EventDetector --> Validators
    Validators --> Classifiers
    Classifiers --> Events
    
    Events --> DB
    
    DB --> StabilityAPI
    DB --> IngestionAPI
    Sessions --> GenerateAPI
    
    StabilityAPI --> Stability
    StabilityAPI --> EventModal
    StabilityAPI --> BlackSpots
    StabilityAPI --> Timeline
    
    Upload -.HTTP POST.-> Manual
```

---

## 📊 Flujo Detallado

### FASE 1: Captura de Datos (Firmware)

**Componente:** Firmware Doback (ISM330DHCX)

**Proceso:**
1. Sensor IMU lee aceleraciones (ax, ay, az) y giroscopios (gx, gy, gz)
2. Firmware calcula:
   - Roll, pitch, yaw (integración giroscopios)
   - SI (Stability Index) usando fórmula propietaria
   - accmag (magnitud aceleración total)
3. GPS captura coordenadas (lat, lon, alt, speed)
4. Rotativo detecta estado sirena (claves 0-5)
5. Datos se escriben a archivos TXT en Raspberry Pi

**Salida:**
- `ESTABILIDAD_DOBACK###_YYYYMMDD.txt` (19 campos, 10 Hz)
- `GPS_DOBACK###_YYYYMMDD.txt` (9 campos, ~1 Hz)
- `ROTATIVO_DOBACK###_YYYYMMDD.txt` (2 campos, eventos)

---

### FASE 2: Subida de Archivos

#### Opción A: Subida Manual (Web)

**Ruta:** `POST /api/upload/unified`

**Componente Frontend:** [`frontend/src/pages/UploadPage.tsx`](../frontend/src/pages/UploadPage.tsx)

**Flujo:**
1. Usuario arrastra archivos a dropzone
2. Frontend valida nombres de archivo
3. FormData con hasta 20 archivos
4. POST a `/api/upload/unified` con JWT token
5. Backend responde con `sessionIds` creadas

**Código ejemplo:**
```typescript
const formData = new FormData();
files.forEach(file => formData.append('files', file));

const response = await fetch('/api/upload/unified', {
  method: 'POST',
  headers: { 'Authorization': `Bearer ${token}` },
  body: formData
});

const result = await response.json();
// result.data.sessionIds contiene IDs de sesiones creadas
```

#### Opción B: Ingesta Automática (FTP/Carpetas)

**Ruta:** `POST /api/ingestion/scan` + `POST /api/ingestion/process`

**Componente Backend:** [`backend/src/services/IngestionService.ts`](../backend/src/services/IngestionService.ts)

**Flujo:**
1. Cron job o trigger manual escanea carpetas
2. Detecta archivos nuevos (hash SHA256)
3. Crea `IngestionJob` con status PENDING
4. Procesamiento en lotes (agrupa por vehículo + fecha)
5. Llama a `UnifiedFileProcessorV2`

**Configuración carpetas:**
```
datosDoback/
  ├── CMadrid/            (Bomberos Madrid)
  │   ├── DOBACK028/
  │   │   ├── ESTABILIDAD_DOBACK028_20251201.txt
  │   │   ├── GPS_DOBACK028_20251201.txt
  │   │   └── ROTATIVO_DOBACK028_20251201.txt
  │   └── DOBACK029/
  └── OtraOrganizacion/
```

---

### FASE 3: Procesamiento de Archivos

**Componente:** [`backend/src/services/upload/UnifiedFileProcessorV2.ts`](../backend/src/services/upload/UnifiedFileProcessorV2.ts)

#### Paso 3.1: Validación Foreign Keys

```typescript
// Verificar que usuario y organización existen
const validation = await ForeignKeyValidator.validateAll(userId, organizationId);
if (!validation.valid) throw new Error('Foreign keys inválidas');
```

#### Paso 3.2: Agrupación de Archivos

```typescript
// Agrupar por vehículo y fecha
const grupos = agruparArchivos(archivos);
// Resultado: Map<'DOBACK028_20251201', {estabilidad, gps, rotativo}>
```

#### Paso 3.3: Parsing Robusto

**RobustStabilityParser:**
```typescript
// Valida 19 campos, convierte mg → m/s²
const { mediciones, problemas } = parseEstabilidadRobust(buffer);
// mediciones contiene ax, ay, az, gx, gy, gz, roll, pitch, yaw, si, etc.
```

**RobustGPSParser:**
```typescript
// Valida coordenadas, interpola gaps
const { puntos, problemas } = parseGPSRobust(buffer);
// puntos contiene lat, lon, alt, speed, fix, satellites
```

**RobustRotativoParser:**
```typescript
// Detecta cambios de estado
const { mediciones } = parseRotativoRobust(buffer);
// mediciones contiene timestamp, state (0-5)
```

#### Paso 3.4: Detección de Sesiones Múltiples

```typescript
// Detecta 1-62 sesiones por archivo
const sesiones = SessionDetectorV2.detectarSesiones(mediciones);
// Criterio: gaps > 30 min = sesión nueva
```

#### Paso 3.5: Correlación Temporal

```typescript
// Correlaciona estabilidad + GPS + rotativo (±5s)
const correladas = TemporalCorrelator.correlacionar(sesiones);
// Cada medición de estabilidad obtiene GPS y rotativo más cercano
```

#### Paso 3.6: Validación de Sesiones

```typescript
// Valida calidad de datos
const validas = SessionValidator.validar(correladas);
// Rechazo si: duración < 60s, datos GPS < 50%, etc.
```

#### Paso 3.7: Almacenamiento en BD

```typescript
// Guarda en BD con transacciones
for (const sesion of validas) {
  const session = await prisma.session.create({...});
  await prisma.stabilityMeasurement.createMany({...});
  await prisma.gpsMeasurement.createMany({...});
  await prisma.rotativoMeasurement.createMany({...});
}
```

---

### FASE 4: Generación de Eventos

**Componente:** [`backend/src/services/EventDetectorWithGPS.ts`](../backend/src/services/EventDetectorWithGPS.ts)

#### Paso 4.1: Correlación de Datos

```typescript
const { estabilidadConGPS } = await dataCorrelationService.correlacionarSesion(sessionId);
// Resultado: Mediciones de estabilidad con coordenadas GPS correlacionadas
```

#### Paso 4.2: Validación SI

```typescript
const siValidation = validateAndNormalizeSI(muestra.si);
// Maneja SI negativo, 0, porcentajes (>1.5 → /100)
// Resultado: { si_raw, si_clamped, is_valid, warnings }
```

#### Paso 4.3: Clasificación Severidad

```typescript
const severidad = classifySeverityFromSI(siValidation.si_clamped);
// SI ≤ 0.20 → GRAVE
// 0.20 < SI ≤ 0.35 → MODERADA
// 0.35 < SI ≤ 0.50 → LEVE
// SI > 0.50 → null (no guardar evento)
```

#### Paso 4.4: Cálculo Dirección Maniobra

```typescript
const turnDirection = calcularDireccionManiobra(muestra.ax, muestra.ay);
// |ax| > 0.5 m/s² → derecha/izquierda
// |ay| > 2.0 m/s² (sin ax) → frontal
// Ambos bajos → recto
```

#### Paso 4.5: Detección Tipos de Eventos

```typescript
const tipos: string[] = [];

// Vuelco inminente
if (muestra.si < 0.10 && (Math.abs(muestra.roll) > 10 || Math.abs(muestra.gx) > 30)) {
  tipos.push('VUELCO_INMINENTE');
}

// Deriva peligrosa
if (Math.abs(muestra.gx) > 45) {
  tipos.push('DERIVA_PELIGROSA');
}

// Frenadas/aceleraciones
if (muestra.ay < -3.0) {
  tipos.push(muestra.ay < -5.0 ? 'FRENADA_SEVERA' : 'FRENADA_BRUSCA');
} else if (muestra.ay > 3.0) {
  tipos.push(muestra.ay > 5.0 ? 'ACELERACION_SEVERA' : 'ACELERACION_FUERTE');
}

// Riesgo vuelco
if (muestra.si < 0.30) {
  tipos.push('RIESGO_VUELCO');
}

const tipoFinal = tipos.length > 0 ? tipos.join(',') : 'ESTABILIDAD_BAJA';
```

#### Paso 4.6: Cálculo Métricas Adicionales

```typescript
const angularVelocity = Math.sqrt(
  Math.pow(muestra.gx, 2) + 
  Math.pow(muestra.gy, 2) + 
  Math.pow(muestra.gz, 2)
);
```

#### Paso 4.7: Almacenamiento Eventos

```typescript
await prisma.stability_events.upsert({
  where: {
    unique_event_per_session: {
      session_id: sessionId,
      timestamp: evento.timestamp,
      type: evento.tipo
    }
  },
  create: {
    session_id: sessionId,
    timestamp: evento.timestamp,
    // ✅ NUEVOS CAMPOS
    turn_direction: evento.turnDirection,        // 'derecha' | 'izquierda' | 'frontal' | 'recto'
    lateral_accel: evento.lateralAccel,         // m/s²
    longitudinal_accel: evento.longitudinalAccel, // m/s²
    vertical_accel: evento.verticalAccel,       // m/s²
    angular_velocity: evento.angularVelocity,   // °/s
    type: evento.tipo,
    severity: evento.severidad,
    lat: evento.lat,
    lon: evento.lon,
    speed: evento.speed,
    interpolatedGPS: evento.interpolatedGPS,
    rotativoState: evento.rotativoState,
    details: evento.valores
  },
  update: {}  // Inmutable: primera versión prevalece
});
```

---

### FASE 5: API Backend

**Endpoint principal:** `GET /api/stability-events`

**Componente:** [`backend/src/routes/stabilityEvents.ts`](../backend/src/routes/stabilityEvents.ts)

#### Consulta a BD

```typescript
const events = await prisma.stability_events.findMany({
  where: {
    Session: { organizationId },
    timestamp: { gte: startDate, lte: endDate }
  },
  include: {
    Session: {
      include: {
        Vehicle: { select: { name: true, identifier: true } }
      }
    }
  },
  orderBy: { timestamp: 'desc' }
});
```

#### Transformación Respuesta

```typescript
const processed = events.map(event => ({
  id: event.id,
  vehicle_id: event.Session?.vehicleId,
  vehicle_name: event.Session?.Vehicle?.name,
  timestamp: event.timestamp.toISOString(),
  event_type: event.type,
  severity: event.severity,
  // ✅ NUEVOS CAMPOS EXPUESTOS
  turn_direction: event.turn_direction || 'recto',
  lateral_accel: event.lateral_accel || 0,
  longitudinal_accel: event.longitudinal_accel || 0,
  vertical_accel: event.vertical_accel || 0,
  angular_velocity: event.angular_velocity || 0,
  speed: event.speed || 0,
  rotativo: !!event.rotativoState,
  location: formatLocation(event.lat, event.lon),
  gps_lat: includeGPS ? event.lat : null,
  gps_lng: includeGPS ? event.lon : null,
  si: event.details?.si || 0,
  session_id: event.session_id
}));
```

---

### FASE 6: Frontend Visualización

#### Página Principal: UnifiedEstabilidad

**Componente:** [`frontend/src/pages/UnifiedEstabilidad.tsx`](../frontend/src/pages/UnifiedEstabilidad.tsx)

**Flujo:**
1. Usuario selecciona vehículo y rango de fechas
2. `useStabilityData` hook fetch datos de API
3. Renderiza mapa con eventos (Leaflet + TomTom)
4. Muestra métricas agregadas (KPIs)
5. Timeline con gráficas interactivas

#### Modal de Detalles: EventDetailsModal

**Componente:** [`frontend/src/components/EventDetailsModal.tsx`](../frontend/src/components/EventDetailsModal.tsx)

**Visualización:**
```tsx
{/* ✅ Dirección de giro */}
{event.turn_direction && event.turn_direction !== 'recto' && (
  <Typography variant="body2" color="text.secondary">
    🔄 Giro: {
      event.turn_direction === 'izquierda' ? '⬅️ Izquierda' :
      event.turn_direction === 'derecha' ? '➡️ Derecha' :
      event.turn_direction === 'frontal' ? '⬆️ Frontal' :
      '↕️ Recto'
    }
  </Typography>
)}

{/* ✅ Aceleración lateral */}
{event.lateral_accel !== undefined && Math.abs(event.lateral_accel) > 0.1 && (
  <Typography variant="body2" color="text.secondary">
    ↔️ Acel. Lateral: {event.lateral_accel.toFixed(2)} m/s²
  </Typography>
)}

{/* ✅ Aceleración longitudinal */}
{event.longitudinal_accel !== undefined && Math.abs(event.longitudinal_accel) > 0.1 && (
  <Typography variant="body2" color="text.secondary">
    ⬆️ Acel. Longitud.: {event.longitudinal_accel.toFixed(2)} m/s²
  </Typography>
)}

{/* ✅ Aceleración vertical */}
{event.vertical_accel !== undefined && Math.abs(event.vertical_accel - 9.81) > 1 && (
  <Typography variant="body2" color="text.secondary">
    ⬇️ Acel. Vertical: {event.vertical_accel.toFixed(2)} m/s²
  </Typography>
)}

{/* ✅ Velocidad angular */}
{event.angular_velocity !== undefined && event.angular_velocity > 5 && (
  <Typography variant="body2" color="text.secondary">
    🔄 Vel. Angular: {event.angular_velocity.toFixed(1)} °/s
  </Typography>
)}
```

#### Componentes Adicionales

**EventNarrative:**
- Genera narrativas contextuales usando `turn_direction`
- "Curva peligrosa a la derecha con alta velocidad lateral"

**BlackSpotsTab:**
- Filtro por `turn_direction`
- Clustering de eventos por ubicación + dirección
- Heatmap de puntos negros

**OperationalTimeline:**
- Muestra `turn_direction` en HUD en tiempo real
- Visualiza aceleraciones con gráficos

---

## 🔍 Puntos de Integración Críticos

### 1. Correlación Temporal (±5s)

**Problema:** GPS a ~1 Hz, Estabilidad a 10 Hz

**Solución:**
```typescript
function encontrarPuntoGPSMasCercano(timestamp: Date, puntosGPS: any[], maxDiffMs: number = 5000) {
  const targetTime = timestamp.getTime();
  let puntoMasCercano = null;
  let menorDiferencia = Infinity;

  for (const punto of puntosGPS) {
    const diff = Math.abs(targetTime - punto.timestamp.getTime());
    if (diff < menorDiferencia && diff <= maxDiffMs) {
      menorDiferencia = diff;
      puntoMasCercano = punto;
    }
  }

  return puntoMasCercano;
}
```

### 2. Idempotencia (Constraint Único)

**Problema:** Regenerar eventos no debe duplicar

**Solución:**
```sql
CREATE UNIQUE INDEX unique_event_per_session 
ON stability_events (session_id, timestamp, type);
```

```typescript
await prisma.stability_events.upsert({
  where: { unique_event_per_session: { session_id, timestamp, type } },
  create: { ... },
  update: {}  // Inmutable
});
```

### 3. Consistencia de Tipos (turn_direction)

**Problema:** Backend string, algunos componentes esperaban number

**Solución:**
- BD: `VARCHAR(10)` → 'derecha', 'izquierda', 'frontal', 'recto'
- Backend: String en todas partes
- Frontend: Type guard `'derecha' | 'izquierda' | 'frontal' | 'recto'`

---

## 📊 Métricas de Performance

### Tiempo de Procesamiento Típico

| Fase | Tiempo | Optimización |
|------|--------|--------------|
| Upload | 500ms | Paralelo con streams |
| Parsing | 1-2s | Parsers robustos optimizados |
| BD Insert | 200-500ms | Batch inserts |
| Event Generation | 500ms-1s | Correlación eficiente |
| **Total** | **2-4s** | Para sesión típica (3 archivos, 10 min datos) |

### Capacidad

- **Archivos simultáneos:** 20 por request
- **Sesiones por día:** Sin límite (probado con 62)
- **Eventos por sesión:** 100-500 típico
- **Tamaño archivo max:** 100 MB

---

## 🚨 Manejo de Errores

### Nivel 1: Validación Entrada

```typescript
if (!files || files.length === 0) {
  return res.status(400).json({
    success: false,
    error: 'No se proporcionaron archivos'
  });
}
```

### Nivel 2: Validación Parsing

```typescript
const { mediciones, problemas } = parseEstabilidadRobust(buffer);

if (problemas.length > 0) {
  logger.warn('Problemas en parsing', { problemas });
  // Continúa con mediciones válidas
}
```

### Nivel 3: Sesiones Rechazadas

```typescript
if (sesion.duracion < 60) {
  warnings.push('Sesión rechazada: duración < 60s');
  continue;
}
```

### Nivel 4: Rollback Transacciones

```typescript
try {
  await prisma.$transaction(async (tx) => {
    const session = await tx.session.create({...});
    await tx.stabilityMeasurement.createMany({...});
    // ...
  });
} catch (error) {
  logger.error('Error en transacción, rollback automático', { error });
  throw error;
}
```

---

## 📚 Referencias

- [API de Upload](API_UPLOAD.md)
- [Guía de Campos Nuevos](CAMPOS_NUEVOS_GUIA.md)
- [Testing Manual](TESTING_MANUAL.md)
- [Análisis Firmware](../FIRMWARE_DOBACK_ANALISIS_COMPLETO.md)
- [Investigación Eventos](../INFORME_INVESTIGACION_EVENTOS_ESTABILIDAD.md)

---

**Versión:** 2.0  
**Última actualización:** 13 de enero de 2026  
**Mantenido por:** Equipo DobackSoft
