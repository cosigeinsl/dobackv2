# Auditoría Técnica: Pipeline de Ingesta y Dashboard - DobackSoft V3

## Resumen Ejecutivo

El pipeline de ingesta procesa archivos de telemetría vehicular (GPS, Estabilidad, Rotativo, CAN) y genera sesiones de viaje con mediciones asociadas. El **Pipeline Audit Dashboard v3** es la interfaz de monitoreo que muestra el estado, salud y tendencias del pipeline.

### Problemas conocidos

1. **Mediciones en 0**: El campo `dataPointsProcessed` se calcula desde `estadisticas.totalMediciones`, pero algunos grupos muestran 0 cuando el procesamiento completa sin guardar mediciones correctamente.
2. **Warnings de correlación**: "Sin GPS correlacionado" indica sesiones de estabilidad sin datos GPS en el mismo rango temporal — es un filtro del sistema, no un error de datos.
3. **Mensajes genéricos**: "Sin detalle de validación" aparece cuando `invalidReason` es null en sesiones rechazadas por estructura.

---

## 1. Arquitectura del Pipeline

### Flujo Completo de Procesamiento

```
┌─────────────────────────────────────────────────────────────────────────┐
│ 1. UPLOAD (routes/upload-unified.ts)                                    │
│    POST /api/upload-unified/unified                                      │
│    → Archivos: GPS, ESTABILIDAD, ROTATIVO, CAN                          │
└─────────────────────────────────────────────────────────────────────────┘
                                    ↓
┌─────────────────────────────────────────────────────────────────────────┐
│ 2. UNIFIED FILE PROCESSOR V2 (services/upload/UnifiedFileProcessorV2) │
│    ├── 2.1 SessionDetector.detectSessions() → detecta sesiones         │
│    │       - GPS: busca headers "Sesión X"                              │
│    │       - ESTABILIDAD: busca headers "Sesión X"                     │
│    │       - ROTATIVO: busca headers "Sesión X"                        │
│    │                                                                    │
│    ├── 2.2 TemporalCorrelator.correlate() → correlación temporal       │
│    │       - Agrupa sesiones por rango de tiempo (±5 min)              │
│    │       - warnings.push("Sesión X: Sin GPS correlacionado")          │
│    │                                                                    │
│    ├── 2.3 validarDistanciaVelocidad() → FILTRO CRÍTICO               │
│    │       - Sin GPS → inválida                                        │
│    │       - < 2 puntos GPS → inválida                                 │
│    │       - Distancia < 500m → rechazada                             │
│    │       - Velocidad máx < 8 km/h → rechazada                       │
│    │       - Coordenadas fuera de España (lat 35-45, lon -10 a 5) → descartadas │
│    │       - Segmento individual > 10 km → descartado (GPS noise)      │
│    │                                                                    │
│    └── 2.4 Crear Session + Measurements → PostgreSQL                   │
│        - GpsMeasurement, StabilityMeasurement, RotativoMeasurement    │
└─────────────────────────────────────────────────────────────────────────┘
                                    ↓
┌─────────────────────────────────────────────────────────────────────────┐
│ 3. POST-PROCESAMIENTO                                                    │
│    ├── StabilityService → stability_events                              │
│    ├── SpeedViolationService → speed_violations                        │
│    └── GeofenceService → geofence_events                                │
└─────────────────────────────────────────────────────────────────────────┘
                                    ↓
┌─────────────────────────────────────────────────────────────────────────┐
│ 4. TRACKING (ProcessingTrackingService)                                │
│    ├── Guardar en ProcessingEvent:                                      │
│    │   - metadata.estadisticas { gpsValido, estabilidadValida, ... }   │
│    │   - metadata.sessionIds []                                        │
│    │   - metadata.groupKey (agrupación lógica)                         │
│    │   - dataPointsProcessed = estadisticas.totalMediciones            │
│    │                                                                    │
│    └── Guardar en PipelineStep (por fase):                             │
│        - Fases: ingestion → parsing → correlation → validation → result │
│        - Cada fase: status, durationMs, dataPoints, errorMessage       │
└─────────────────────────────────────────────────────────────────────────┘
```

---

## 2. Estructura de Datos

### Modelos Principales

| Modelo | Propósito | Relaciones |
|--------|-----------|------------|
| `Session` | Sesión de viaje de un vehículo | Vehicle, Organization |
| `GpsMeasurement` | Puntos GPS de una sesión | Session |
| `StabilityEvent` | Eventos de estabilidad detectados | Session |
| `RotativoMeasurement` | Estados del rotativo | Session |
| `ProcessingEvent` | Tracking del pipeline por archivo | Vehicle, Organization, PipelineStep[] |
| `PipelineStep` | Tracking granular por fase del pipeline | ProcessingEvent |
| `IngestionJob` | Jobs de ingesta en cola | Vehicle, Organization |

### ProcessingEvent — Campos clave

| Campo | Tipo | Descripción |
|-------|------|-------------|
| `fileName` | `String` | Nombre del archivo procesado |
| `fileType` | `ProcessingFileType` | GPS, ESTABILIDAD, ROTATIVO, CAN |
| `status` | `ProcessingStatus` | PENDING, PROCESSING, COMPLETED, FAILED, SKIPPED |
| `dataPointsProcessed` | `Int?` | Mediciones totales procesadas |
| `processingTime` | `Int?` | Tiempo de procesamiento en ms |
| `metadata` | `Json?` | Contiene `groupKey`, `estadisticas`, `problemas`, `warnings`, `sessionIds` |
| `organizationId` | `String` | Tenant del evento |

> **Nota**: `groupKey` NO es una columna directa — vive dentro de `metadata` (JSON). Se accede como `metadata->>'groupKey'` en SQL o `metadata?.groupKey` en TypeScript.

### Estructura de `metadata`

```typescript
interface ProcessingMetadata {
    // Agrupación lógica (ej: "DOBACK028_20260316")
    groupKey: string;
    
    // Conteo de mediciones
    estadisticas: {
        gpsValido: number;
        gpsInterpolado: number;
        gpsSinSenal: number;
        estabilidadValida: number;
        rotativoValido: number;
        totalMediciones: number;
    };
    
    // Sesiones generadas
    sessionIds: string[];
    sesionesCreadas: number;
    sesionesValidas: number;
    sesionesRechazadasPorFiltro: number;
    
    // Problemas encontrados
    problemas: Array<{
        archivo: string;      // "Sesión 1", "Sesión 2"
        error: string;        // "Sin detalle de validación", "Distancia recorrida < 500m"
        tipo: string;         // "INVALIDA_ESTRUCTURA" | "RECHAZADA_FILTRO_AUTOMATICO"
    }>;
    
    // Advertencias de correlación
    warnings: Array<{
        session?: number;
        message: string;     // "Sin GPS correlacionado", "Sin ROTATIVO correlacionado"
    }>;
    
    // Métricas de calidad temporal
    correlationStats: {
        avgTimeDiff: number;
        maxTimeDiff: number;
    };
}
```

### PipelineStep — Tracking por fase

```prisma
model PipelineStep {
  id                String           @id
  processingEventId String
  phase             String           // "ingestion", "processing.parsing", "processing.correlation", "validation", "result"
  status            ProcessingStatus
  durationMs        Int?
  dataPoints        Int?
  metadata          Json?
  errorMessage      String?
  startedAt         DateTime
  completedAt       DateTime?
}
```

**Referencia**: `prisma/schema.prisma:962-979`

---

## 3. Filtros de Validación

### Umbrales y Justificación

Los filtros automáticos en `ProcessorValidation.ts` rechazan sesiones que no representan viajes reales:

| Filtro | Umbral | Justificación |
|--------|--------|---------------|
| Sin GPS | — | Sin GPS no hay geolocalización; la sesión no tiene valor analítico |
| < 2 puntos GPS | — | Imposible calcular distancia ni velocidad con un solo punto |
| Distancia < 500m | 500 metros | Descarta estacionamientos, maniobras en parking, movimientos dentro de depósito |
| Velocidad máx < 8 km/h | 8 km/h | Descarta ralentí prolongado, colas de tráfico estáticas, GPS drift |
| Coordenadas fuera de España | lat 35-45, lon -10 a 5 | Bounding box de operación; descarta datos GPS corruptos o de otro país |
| Segmento > 10 km | 10.000 metros | Un salto de >10 km entre puntos consecutivos indica GPS noise o desconexión |

> **Fail-open**: Si la validación lanza excepción, la sesión pasa como válida (línea 116-119). Esto evita bloquear datos buenos por errores en el validador.

**Referencia**: `backend/src/services/upload/ProcessorValidation.ts:25-119`

---

## 4. Catálogo de Errores y Warnings

### Problemas (errores del pipeline)

| Tipo | Mensaje ejemplo | Causa | Origen |
|------|----------------|-------|--------|
| `INVALIDA_ESTRUCTURA` | "Sesión X — Sin detalle de validación" | Sesión sin datos mínimos requeridos | `UnifiedFileProcessorV2.ts:1194-1206` |
| `INVALIDA_ESTRUCTURA` | "Sesión X — Sin archivo GPS (sesión inválida)" | Estabilidad detectada pero sin GPS para correlacionar | `ProcessorValidation.ts:37-41` |
| `RECHAZADA_FILTRO_AUTOMATICO` | "Sesión X — Distancia recorrida < 500m (245m)" | No pasó filtros de calidad (distancia o velocidad) | `ProcessorValidation.ts:90-98` |

### Advertencias (warnings de correlación)

| Mensaje | Causa | Origen |
|---------|-------|--------|
| `Sesión X: Sin GPS correlacionado` | Sesión de estabilidad sin datos GPS en el rango temporal (±5 min) | `TemporalCorrelator.ts:194-196` |
| `Sesión X: Sin ROTATIVO correlacionado` | Sesión detectada sin datos de rotativo asociados | `TemporalCorrelator.ts` |

---

## 5. Dashboard v3 — Funcionalidades

### Inventario completo de features

El dashboard está implementado en un único componente con sub-componentes internos:

**Archivo**: `frontend/src/components/operations/IngestionStatusDashboard.tsx` (~2084 líneas)

#### Monitoreo y Salud

| Feature | Descripción |
|---------|-------------|
| **Health Assessment** | Indicador HEALTHY / WARNING / CRITICAL con throughput, error rate, tiempo promedio |
| **Alertas automáticas** | Snackbar cuando health es CRITICAL o WARNING, o cuando hay archivos fallidos |
| **Auto-refresh** | Refresco cada 30 segundos |
| **Active Jobs Panel** | Jobs PENDING + PROCESSING con barras de progreso |

#### Filtros y Navegación

| Feature | Descripción |
|---------|-------------|
| **Date Range** | 8 presets (24h, 7d, 30d, 90d, 6m, 12m, YTD) + rango custom |
| **Filtro por vehículo** | Dropdown poblado desde stats del backend |
| **Filtro por status** | COMPLETED, FAILED, PROCESSING, SKIPPED |
| **Filtro por tipo** | GPS, ESTABILIDAD, ROTATIVO, CAN |
| **Paginación server-side** | 10, 25, 50, 100 por página |

#### Visualización de Datos

| Feature | Descripción |
|---------|-------------|
| **Group View** | Eventos agrupados por `metadata.groupKey` con status consolidado (ALL_OK / PARTIAL / ALL_FAILED / IN_PROGRESS) |
| **Pipeline Stepper** | Stepper de 5 fases (ingestion → parsing → correlation → validation → result) con duración por fase |
| **Hourly Throughput** | AreaChart (Recharts) con series Procesados + Fallidos |
| **Daily Trend** | BarChart con mismas series |
| **Vehicle Performance** | Cards por vehículo con success rate y barra de progreso |
| **Top Errors** | Chips con los 8 errores más frecuentes |

#### Tendencias Históricas

| Feature | Descripción |
|---------|-------------|
| **Weekly Trends** | AreaChart de últimas 12 semanas |
| **Monthly Trends** | BarChart del año calendario completo |
| **Year-over-Year** | Comparación lado a lado con deltas de cambio |

#### Debugging y Drill-down

| Feature | Descripción |
|---------|-------------|
| **Metadata Detail** | Panel expandible con datos crudos del evento |
| **Session Debug Dialog** | Modal con puntos GPS, eventos de estabilidad y rotativo raw de una sesión |
| **Incident Drilldown** | Tabla de stability_events + speed_violations con links a Google Maps |

#### Exportación

| Feature | Descripción |
|---------|-------------|
| **PDF Export** | Genera PDF con jsPDF: health status, stats summary, tabla de eventos (top 50) |
| **Excel Export** | Exportación a Excel de los eventos |

#### Acciones

| Feature | Descripción |
|---------|-------------|
| **Retry/Reprocess** | Botón de reintentar en archivos con status FAILED |

---

## 6. Backend API — Métodos del Servicio

**Archivo**: `backend/src/services/ProcessingTrackingService.ts` (~1056 líneas)

### Lifecycle del pipeline

| Método | Descripción |
|--------|-------------|
| `startProcessing(fileInfo)` | Registra inicio de procesamiento, retorna eventId |
| `updateProgress(eventId, dataPoints, metadata?)` | Actualiza progreso mid-processing |
| `completeProcessing(eventId, dataPoints, time, metadata?)` | Marca como COMPLETED |
| `failProcessing(eventId, error, code?, metadata?)` | Marca como FAILED |
| `skipProcessing(eventId, reason, metadata?)` | Marca como SKIPPED |

### Consultas y estadísticas

| Método | Descripción |
|--------|-------------|
| `getProcessingStatistics(orgId, timeRange?, filters?)` | Stats completas: conteos, data points, avg time, error breakdown, trends horarios/diarios |
| `getProcessingHealth(orgId, timeRange?)` | Health assessment: HEALTHY / WARNING / CRITICAL con issues y recomendaciones |
| `getRecentProcessingEvents(orgId, options)` | Lista paginada y filtrada de eventos con join a vehicle |
| `getEventById(eventId, orgId)` | Lookup individual con org guard |
| `listUploadedFilesForOrganization(orgId, limit?)` | Lista de ArchivoSubido para tracking de archivos |

### Drill-down

| Método | Descripción |
|--------|-------------|
| `getIncidentsBySessions(sessionIds, options)` | stability_events + speed_violations por sesión |

### Tendencias históricas

| Método | Descripción |
|--------|-------------|
| `getWeeklyTrends(orgId, weeks?)` | Últimas N semanas (default 12): processed, failed, successRate |
| `getMonthlyTrends(orgId, year)` | 12 meses del año: processed, failed, successRate |
| `getYearOverYearComparison(orgId, year1, year2)` | Comparación YoY con deltas de cambio |

---

## 7. Queries de Verificación

### Ver datos crudos de una sesión

```sql
SELECT 
    s.id,
    s."vehicleId",
    s."startTime",
    s."endTime",
    s."organizationId",
    (SELECT COUNT(*) FROM "GpsMeasurement" WHERE "sessionId" = s.id) as gps_count,
    (SELECT COUNT(*) FROM "StabilityEvent" WHERE "session_id" = s.id) as stability_events,
    (SELECT COUNT(*) FROM "RotativoMeasurement" WHERE "sessionId" = s.id) as rotativo_count,
    (SELECT COUNT(*) FROM "SpeedViolation" WHERE "sessionId" = s.id) as speed_violations
FROM "Session" s
WHERE s.id = 'SESSION_ID_AQUI';
```

### Ver eventos agrupados por groupKey

```sql
SELECT 
    "metadata"->>'groupKey' as group_key,
    COUNT(*) as files_in_group,
    SUM("dataPointsProcessed") as total_measurements,
    array_agg(DISTINCT status) as statuses
FROM "ProcessingEvent"
WHERE "organizationId" = 'ORG_ID_AQUI'
GROUP BY "metadata"->>'groupKey'
ORDER BY MAX("timestamp") DESC;
```

### Ver problemas de un grupo específico

```sql
SELECT 
    "fileName",
    "fileType",
    status,
    "dataPointsProcessed",
    "metadata"->>'estadisticas' as estadisticas,
    "metadata"->>'problemas' as problemas,
    "metadata"->>'warnings' as warnings
FROM "ProcessingEvent"
WHERE "metadata"->>'groupKey' = 'DOBACK028_20260309'
ORDER BY "fileType";
```

### Ver fases del pipeline de un evento

```sql
SELECT 
    phase,
    status,
    "durationMs",
    "dataPoints",
    "errorMessage",
    "startedAt",
    "completedAt"
FROM "PipelineStep"
WHERE "processingEventId" = 'EVENT_ID_AQUI'
ORDER BY "startedAt";
```

### Ver sesiones sin mediciones GPS

```sql
SELECT 
    s.id,
    s."startTime",
    s."endTime",
    (SELECT COUNT(*) FROM "GpsMeasurement" WHERE "sessionId" = s.id) as gps_points
FROM "Session" s
WHERE s."organizationId" = 'ORG_ID_AQUI'
AND NOT EXISTS (SELECT 1 FROM "GpsMeasurement" WHERE "sessionId" = s.id)
ORDER BY s."startTime" DESC
LIMIT 20;
```

---

## 8. Problemas Conocidos y Estado

### Resueltos

- [x] Dashboard v3 con filtros, paginación server-side y group view
- [x] PipelineStep para tracking granular por fase
- [x] Tendencias históricas (weekly, monthly, YoY)
- [x] PDF export funcional
- [x] Session debug dialog para inspección de datos raw
- [x] Health assessment con alertas automáticas
- [x] Retry de archivos fallidos

### Pendientes

| # | Prioridad | Problema | Detalle |
|---|-----------|----------|---------|
| 1 | P0 | Mediciones en 0 | Algunos grupos COMPLETED tienen `dataPointsProcessed = 0` — el procesamiento finaliza pero no persiste mediciones |
| 2 | P1 | "Sin detalle de validación" genérico | `invalidReason` llega null; propagar razón específica desde el validador |
| 3 | P1 | Umbrales sin documentar en UI | Los filtros (500m, 8 km/h) no se explican al operador en el dashboard |
| 4 | P2 | Fail-open en validación | Si `validarDistanciaVelocidad` lanza excepción, la sesión pasa como válida — puede admitir datos corruptos silenciosamente |

---

*Documento generado: 09/04/2026 — Actualizado con estado real del dashboard v3*
*Proyecto: DobackSoft V3*
