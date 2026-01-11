# 📊 ANÁLISIS EXHAUSTIVO: Sesiones y Recorridos + Reproductor

## 1. ARQUITECTURA GENERAL

### 1.1 Componentes Frontend

| Componente | Archivo | Descripción |
|------------|---------|-------------|
| `SessionsAndRoutesView` | `frontend/src/components/sessions/SessionsAndRoutesView.tsx` | Vista principal de sesiones y recorridos |
| `OperationalTimelinePlayer` | `frontend/src/components/debug/OperationalTimelinePlayer.tsx` | Reproductor de timeline operativo |
| `TimelineScrubber` | `frontend/src/components/debug/TimelineScrubber.tsx` | Barra de scrubbing del timeline |
| `TimelineControls` | `frontend/src/components/debug/TimelineControls.tsx` | Controles de reproducción |
| `RouteMap` | `frontend/src/components/debug/RouteMap.tsx` | Mapa de ruta en el reproductor |
| `RouteMapComponent` | `frontend/src/components/maps/RouteMapComponent.tsx` | Mapa de ruta principal |

### 1.2 Hooks de Datos

| Hook | Endpoint | Descripción |
|------|----------|-------------|
| `useSessionsData` | `/api/telemetry-v2/sessions` | Lista de sesiones con paginación |
| `useSessionsTimeline` | `/api/sessions/timeline` | Timeline operativo para reproductor |
| `useSessionRoute` | `/api/session-route/{id}` | Ruta de una sesión específica |
| `useDailyReport` | `/api/sessions/daily-report` | Reporte diario con misiones |
| `useSessionsRanking` | `/api/telemetry-v2/sessions/ranking` | Ranking de sesiones por métrica |

### 1.3 Servicios Backend

| Servicio | Archivo | Función |
|----------|---------|---------|
| `TelemetryV2Controller` | `backend/src/controllers/TelemetryV2Controller.ts` | Sesiones y resúmenes diarios |
| `TimelineGeneratorService` | `backend/src/services/TimelineGeneratorService.ts` | Generación del timeline operativo |
| `DailyMissionAnalyzer` | `backend/src/services/DailyMissionAnalyzer.ts` | Análisis de misiones del día |
| `UnifiedFileProcessorV2` | `backend/src/services/upload/UnifiedFileProcessorV2.ts` | Procesamiento de archivos subidos |
| `UploadPostProcessor` | `backend/src/services/upload/UploadPostProcessor.ts` | Post-procesamiento (eventos, segmentos) |

---

## 2. FLUJO DE DATOS COMPLETO

### 2.1 Flujo de Subida de Archivos

```
1. SUBIDA (frontend)
   │
   ├── Archivos: GPS (.txt), Rotativo (.txt), Estabilidad (.txt)
   │
   └── Endpoint: POST /api/unified/upload
       │
       ▼
2. PROCESAMIENTO (UnifiedFileProcessorV2)
   │
   ├── SessionDetectorV2.detectGPSSessions()
   ├── SessionDetectorV2.detectRotativoSessions()
   ├── SessionDetectorV2.detectEstabilidadSessions()
   │
   └── TemporalCorrelator.correlate() → Correlaciona sesiones por timestamp
       │
       ▼
3. ALMACENAMIENTO
   │
   ├── Session → Tabla Session
   ├── GpsMeasurement → Tabla GpsMeasurement
   ├── RotativoMeasurement → Tabla RotativoMeasurement
   └── StabilityMeasurement → Tabla StabilityMeasurement
       │
       ▼
4. POST-PROCESAMIENTO (UploadPostProcessor)
   │
   ├── generateOperationalSegments() → operational_state_segments
   ├── generateStabilityEventsForSession() → stability_events
   └── detectarExcesosSesion() → speed_violations
```

### 2.2 Flujo de Visualización

```
1. CONSULTA SESIONES
   │
   └── useSessionsData → /api/telemetry-v2/sessions
       │
       ├── Filtros: fecha, vehículo, organización
       └── Paginación: page, limit
       │
       ▼
2. SELECCIÓN DE DÍA/VEHÍCULO
   │
   └── TelemetryAPI.getDailySummary() → /api/telemetry-v2/sessions/daily-summary
       │
       └── Agrupa sesiones por vehículo + día
           │
           ▼
3. GENERACIÓN DE TIMELINE
   │
   └── useSessionsTimeline → /api/sessions/timeline?sessionIds=...
       │
       └── TimelineGeneratorService.generateTimelineFromSessions()
           │
           ├── Carga: GPS, Rotativo, Estabilidad, Velocidad, Geocercas
           ├── Calcula: Claves operativas por punto GPS
           └── Genera: TimelinePoint[] con todos los datos sincronizados
           │
           ▼
4. RENDERIZADO
   │
   └── OperationalTimelinePlayer recibe:
       ├── timeline: TimelinePoint[] (cada punto GPS con estado)
       ├── segments: Segmentos operacionales
       ├── stabilityEvents: Eventos de estabilidad
       ├── speedViolations: Excesos de velocidad
       ├── geofenceEvents: Entradas/salidas de geocercas
       └── ruta: Puntos GPS con eventos
```

---

## 3. ESTRUCTURA DEL TIMELINE

### 3.1 TimelinePoint (cada punto GPS)

```typescript
interface TimelinePoint {
    idx: number;                    // Índice del punto
    tMs: number;                    // Timestamp en milisegundos
    timestamp: string;              // Timestamp ISO
    lat: number;                    // Latitud
    lon: number;                    // Longitud
    speedKmh: number | null;        // Velocidad km/h
    rotativo: 'ON' | 'OFF' | 'UNKNOWN';  // Estado del rotativo
    opKey: 0 | 1 | 2 | 3 | 5;       // Clave operativa
    inGeofence: boolean;            // ¿Dentro de geocerca?
    geofenceId?: string;            // ID de geocerca actual
    geofenceName?: string;          // Nombre de geocerca
    
    // Eventos en este punto (si aplica)
    stability?: { tipo, severidad, si };
    speedViolation?: { limite, exceso, tipoVia };
    geofenceEvent?: { type: 'ENTER'|'EXIT', geofenceId };
    
    // Tiempos acumulados hasta este punto
    accumulatedTimes?: { [key: number]: number };
}
```

### 3.2 Claves Operativas (opKey)

| Clave | Nombre | Condición |
|-------|--------|-----------|
| 0 | TALLER | Dentro de geocerca tipo TALLER |
| 1 | PARQUE | Dentro de geocerca tipo PARQUE |
| 2 | EMERGENCIA | Fuera de parque + Rotativo ON + En movimiento |
| 3 | INCENDIO | Fuera de parque + Rotativo ON + Parado |
| 5 | REGRESO | Fuera de parque + Rotativo OFF |

---

## 4. RELACIÓN CON OTRAS PÁGINAS

### 4.1 Panel de Control (KPIsTab)

| Métrica | Fuente en Sesiones | Fuente en KPIs | ¿Consistente? |
|---------|-------------------|----------------|---------------|
| Distancia Total | `matchedDistance` de Session | `calculateDailySummariesForKPIs` | ✅ Sí |
| Horas de Conducción | `endTime - startTime` | `calculateDailySummariesForKPIs` | ✅ Sí |
| Eventos Estabilidad | `stability_events` (SI < 0.50) | `UnifiedMetricsService.getStabilityMetrics` | ✅ Sí |
| % Rotativo ON | N/A | Conteo de samples en claves 2,3 | ⚠️ Diferente cálculo |
| Salidas Emergencia | N/A | Transiciones a clave 2 | ✅ Sí |

**NOTA**: KPIs calcula tiempos desde `operational_state_segments`, mientras que Sesiones usa `matchedDuration` de la sesión.

### 4.2 Puntos Negros (BlackSpotsTab)

| Aspecto | Sesiones/Timeline | Puntos Negros | ¿Consistente? |
|---------|-------------------|---------------|---------------|
| Eventos mostrados | `stability_events` de sesión | `stability_events` clustereados | ✅ Misma tabla |
| Clasificación severidad | `classifySeverityFromSI()` | `getSeverityClassificationSQL()` | ✅ Mismos umbrales |
| Coordenadas | `lat, lon` de evento | `lat, lon` para clustering | ✅ Mismos datos |

**CONSISTENCIA DE SEVERIDAD**:
- SI ≤ 0.20 → GRAVE
- 0.20 < SI ≤ 0.35 → MODERADA
- 0.35 < SI ≤ 0.50 → LEVE
- SI > 0.50 → No se genera evento

### 4.3 Velocidad (SpeedAnalysisTab)

| Aspecto | Sesiones/Timeline | Velocidad | ¿Consistente? |
|---------|-------------------|-----------|---------------|
| Excesos mostrados | `speed_violations` de sesión | `speed_violations` de BD | ⚠️ Depende de cálculo |
| Agrupación | Individual por punto | Por episodios (agrupación temporal) | ❌ Diferente |
| Límites de velocidad | Límites de BD | Límites DGT + TomTom | ✅ Misma fuente |

**DIFERENCIA CLAVE**: 
- En **Timeline**: Se muestran violaciones individuales por punto GPS
- En **Velocidad**: Se agrupan en episodios (múltiples violaciones cercanas = 1 episodio)

---

## 5. GENERACIÓN DE DATOS

### 5.1 Eventos de Estabilidad

**Servicio**: `eventDetector.generateStabilityEventsForSession()`

```
1. Cargar StabilityMeasurement de la sesión
2. Filtrar outliers (valores anómalos)
3. Detectar frecuencia de muestreo (10-200 Hz)
4. Crear máscara donde SI < 0.50
5. Encontrar regiones contiguas bajo umbral
6. Para cada región:
   a. Encontrar mínimos locales de SI
   b. Para cada mínimo:
      - Calcular severidad por SI + duración
      - Detectar tipo de evento (DERIVA, VUELCO, etc.)
      - Enriquecer con GPS/rotativo/CAN más cercanos
7. Deduplicar eventos cercanos (< 3s)
8. Guardar en stability_events
```

### 5.2 Excesos de Velocidad

**Servicio**: `speedAnalyzer.detectarExcesosSesion()`

```
1. Cargar GpsMeasurement de la sesión
2. Para cada punto con velocidad:
   a. Obtener límite de velocidad (BD o TomTom)
   b. Si velocidad > límite:
      - Calcular exceso
      - Clasificar tipo (GRAVE/MODERADA/LEVE por exceso %)
      - Verificar si está en parque (geocerca)
      - Obtener estado del rotativo
3. Agrupar por episodios (violaciones cercanas)
4. Guardar en speed_violations
```

### 5.3 Segmentos Operacionales

**Servicio**: `OperationalKeyCalculator.generateOperationalSegments()`

```
1. Cargar GPS + Rotativo de la sesión
2. Cargar geocercas de la organización
3. Para cada punto GPS:
   a. Verificar si está en geocerca (PARQUE/TALLER)
   b. Obtener estado del rotativo
   c. Determinar clave operativa:
      - En TALLER → Clave 0
      - En PARQUE → Clave 1
      - Fuera + Rotativo ON + Moviendo → Clave 2
      - Fuera + Rotativo ON + Parado → Clave 3
      - Fuera + Rotativo OFF → Clave 5
4. Agrupar puntos consecutivos con misma clave → Segmentos
5. Guardar en operational_state_segments
```

---

## 6. PROBLEMAS IDENTIFICADOS

### 6.1 ✅ RESUELTO: Inconsistencia en Cálculo de Distancia

**Archivos afectados**:
- `backend/src/routes/kpis.ts` - Calcula desde GPS con smoothing (alpha=0.6)
- `backend/src/controllers/TelemetryV2Controller.ts` - Calcula desde GPS con smoothing (alpha=0.6)

**Estado**: ✅ RESUELTO - Ambos endpoints ahora usan `calculateDistanceFromGPS()` con los mismos parámetros:
- `enableSmoothing: true`
- `smoothingAlpha: 0.6`
- `maxJumpKm: 10`
- Zona España peninsular: lat 35-45, lon -10 a 5

**Resultado**: Las distancias son ahora consistentes entre Panel de Control y Sesiones/Recorridos.

### 6.2 ✅ RESUELTO: Duplicación de Código de Severidad

**Archivo único**: `backend/src/utils/severity.ts`

**Estado**: ✅ RESUELTO - Toda la lógica de severidad está ahora consolidada:
- Enum `Severity` (LEVE, MODERADA, GRAVE)
- `SEVERITY_THRESHOLDS` (umbrales 0.20/0.35/0.50)
- `SEVERITY_CONFIG` (colores, iconos para UI)
- `clasificarSeveridadPorSI()` - Clasificación por SI
- `classifySeverityFromSI()` - Versión string
- `getSeverityClassificationSQL()` - Para queries SQL

**Archivos actualizados**:
- `eventDetector.ts` → import desde `utils/severity`
- `debug.ts` → import desde `utils/severity`
- `StabilityEventAnalyzer.ts` → import desde `utils/severity`

**Eliminado**: `types/severity.ts`

### 6.3 ⚠️ Inconsistencia en Velocidad

**Problema**: En el Timeline del reproductor se muestran violaciones individuales, pero en SpeedAnalysisTab se muestran episodios agrupados.

**Impacto**: El usuario puede ver "20 excesos" en el Timeline pero "5 episodios" en Velocidad.

**Recomendación**: 
- Opción A: Mostrar episodios también en Timeline
- Opción B: Añadir contador de "puntos dentro del episodio" en Velocidad

### 6.4 ⚠️ Eventos sin Coordenadas GPS

**Problema**: Algunos eventos de estabilidad tienen `lat=0, lon=0` porque no se encontró punto GPS cercano.

**Impacto**: No se muestran en el mapa de Puntos Negros.

**Estado**: ✅ RESUELTO - Se añadió contador `eventsWithoutCoords` en BlackSpotsTab.

### 6.5 ✅ RESUELTO: Parques Hardcodeados

**Problema anterior**: `speedAnalysis.ts` usaba coordenadas hardcodeadas de parques.

**Estado**: ✅ RESUELTO - Ahora usa geocercas de la BD con PostGIS.

### 6.6 ✅ RESUELTO: Consistencia de KPIs

**Problema anterior**: KPIs calculaba métricas de forma diferente a daily-summary.

**Estado**: ✅ COMPLETAMENTE RESUELTO - Ambos endpoints (`kpis.ts` y `TelemetryV2Controller.getDailySummary`) ahora usan `calculateDistanceFromGPS()` con smoothing alpha=0.6.

---

## 7. REPRODUCTOR: FUNCIONAMIENTO DETALLADO

### 7.1 Modos de Reproducción

| Modo | Descripción | Uso |
|------|-------------|-----|
| `time` | Avanza en tiempo real (x playSpeed) | Análisis detallado |
| `points` | Avanza N puntos por tick | Revisión rápida |

### 7.2 Controles

| Control | Acción | Atajo |
|---------|--------|-------|
| Play/Pause | Iniciar/detener reproducción | Espacio |
| Step Back | Retroceder 1 punto | ← |
| Step Forward | Avanzar 1 punto | → |
| Speed Up | Aumentar velocidad | + |
| Speed Down | Reducir velocidad | - |

### 7.3 Opciones

| Opción | Descripción |
|--------|-------------|
| `pauseOnEvents` | Pausar automáticamente en eventos |
| `highlightMode` | Saltar solo a puntos relevantes |
| `playSpeed` | 0.5x, 1x, 2x, 5x, 10x, 30x |

### 7.4 Sincronización de Datos

El reproductor sincroniza en cada punto:
1. **Posición en mapa**: Marcador del vehículo
2. **Estado operativo**: Chip con clave (PARQUE, EMERGENCIA, etc.)
3. **Rotativo**: ON/OFF
4. **Velocidad**: km/h actual
5. **Geocerca**: Nombre si está dentro
6. **Segmento activo**: Tipo y duración
7. **Tiempos acumulados**: Por cada clave operativa
8. **Eventos**: Estabilidad, velocidad, geocerca en ese instante

---

## 8. VERIFICACIÓN DE CONSISTENCIA

### 8.1 Prueba Manual Recomendada

1. **Seleccionar un día/vehículo específico**
2. **En Sesiones y Recorridos**:
   - Anotar: distancia total, duración, eventos de estabilidad
3. **En Panel de Control** (mismo filtro):
   - Verificar: distancia, horas conducción, eventos estabilidad
4. **En Puntos Negros** (mismo filtro):
   - Verificar: total eventos = suma grave + moderada + leve
5. **En Velocidad** (mismo filtro):
   - Verificar: episodios vs violaciones individuales del Timeline

### 8.2 Script de Verificación

```bash
cd backend
npx ts-node ../scripts/analisis/verificar-consistencia-dashboard.ts
```

Este script compara:
- Distancia total (KPIs vs Daily-Summary)
- Duración total
- Eventos de estabilidad por severidad
- Velocidad promedio

---

## 9. MEJORAS IMPLEMENTADAS

| Mejora | Estado | Descripción |
|--------|--------|-------------|
| Parques desde BD | ✅ | `speedAnalysis.ts` usa geocercas PostGIS |
| Invalidación de caché | ✅ | `invalidateCachesByOrganization()` tras subida |
| Eventos sin coords | ✅ | Contador visible en BlackSpotsTab |
| Tolerancia emergencia | ✅ | Mantenida en 0 (ningún exceso justificado) |

---

## 10. ARQUITECTURA DE DATOS

### 10.1 Tablas Principales

```
Session
├── id
├── vehicleId → Vehicle
├── organizationId → Organization
├── startTime, endTime
├── matchedDistance, matchedDuration
└── status

GpsMeasurement
├── sessionId → Session
├── timestamp
├── latitude, longitude
└── speed (m/s)

RotativoMeasurement
├── sessionId → Session
├── timestamp
└── state (ON/OFF/0/1)

StabilityMeasurement
├── sessionId → Session
├── timestamp
└── ax, ay, gx, roll, si, etc.

stability_events
├── session_id → Session
├── timestamp
├── lat, lon
├── type, severity
├── details (JSON con SI, valores)
└── keyType (clave operativa)

speed_violations
├── sessionId → Session
├── timestamp
├── lat, lon
├── speed, speedLimit, excess
└── violationType, roadType

operational_state_segments
├── sessionId → Session
├── startTime, endTime
├── clave (0-5)
├── durationSeconds
└── metadata (JSON)
```

---

## 11. CONCLUSIONES

### Consistencia Verificada ✅
- Umbrales de severidad idénticos en todo el sistema
- Eventos de estabilidad provienen de la misma tabla
- Distancias calculadas con la misma lógica

### Diferencias por Diseño (No son bugs)
- Velocidad muestra episodios agrupados, Timeline muestra puntos individuales
- KPIs calcula % rotativo desde samples, Sesiones muestra duración total

### Áreas de Mejora Pendientes
- Consolidar archivos de severidad (`types/` vs `utils/`)
- Documentar diferencia de visualización en Velocidad vs Timeline

