# Revisión exhaustiva: flujo ingesta automática → informe organizacional

**Fecha:** 2026-03-11  
**Versión:** 1.1  
**Objetivo:** Documentación exhaustiva del flujo completo desde la subida de archivos por ingesta automática hasta las estadísticas en el informe organizacional, con nivel de implementación: algoritmos, umbrales, condiciones de rechazo, edge cases y referencias de código.

**Changelog v1.1:** Incorporación de revisión crítica: asimetría GPS ingesta vs SessionValidator, semántica aplazado vs rechazo, riesgo jobs PENDING permanentes, deduplicación fileHash vs existingSessionsAll, nota fix-pending, regla temporal del informe, asimetría stability/speeding, unidades físicas, MAX_EPISODE_MS, diagrama estados, matriz de capas, fuentes de discrepancia, condiciones terminales vs no terminales.

**Changelog v1.2:** Implementación: (1) Observabilidad: `errorDetails` con `blockedReason`/`completedReason`/`skippedReason` en IngestionJob; (2) Filtro opcional por severidad en informe: `?severity=all|moderada_grave|grave`; (3) Tabla de unidades físicas (ax, ay, az, gx, gy, gz, roll, si, sif).

---

## Índice

1. [Parte 1: Ingesta automática](#parte-1-ingesta-automática)
2. [Parte 2: Procesamiento de archivos (UnifiedFileProcessorV2)](#parte-2-procesamiento-de-archivos-unifiedfileprocessorv2)
3. [Parte 3: Generación de incidencias de estabilidad (EventDetectorWithGPS)](#parte-3-generación-de-incidencias-de-estabilidad-eventdetectorwithgps)
4. [Parte 4: Post-procesador (UploadPostProcessor)](#parte-4-post-procesador-uploadpostprocessor)
5. [Parte 5: Informe organizacional](#parte-5-informe-organizacional)
6. [Parte 6: Diagramas, estados, matriz y condiciones](#parte-6-diagramas-y-tabla-de-condiciones-de-rechazo)
7. [Parte 7: Edge cases y recomendaciones](#parte-7-edge-cases-y-recomendaciones)

---

## Parte 1: Ingesta automática

### 1.1 Configuración y rutas

**Variables de entorno:**

| Variable | Descripción | Fallback |
|----------|-------------|----------|
| `INGESTION_DATA_FOLDER` | Carpeta base de ingesta | `getDatosDobackPath()` |
| `DATA_DIR` | Ruta base de datos (incluye CMadrid) | `process.cwd()/data/datosDoback/CMadrid` |

**Archivo:** [`backend/src/config/paths.ts`](backend/src/config/paths.ts)

- `getIngestionDataFolder()`: usa `INGESTION_DATA_FOLDER` o `getDatosDobackPath()`
- `getDatosDobackPath()`: usa `DATA_DIR` (quitando `/CMadrid` si existe) o `process.cwd()/data/datosDoback`
- `normalizePathFromEnv()`: trim y elimina trailing slashes

**Estructura de carpetas esperada:**

```
datosDoback/{nombreCarpeta}/vehiculo/archivos
```

**Mapeo organización → carpeta** ([`IngestionService.ts`](backend/src/services/IngestionService.ts) L282-290):

| Nombre organización (BD) | Carpeta bajo datosDoback |
|-------------------------|---------------------------|
| `demo` | `demo` |
| `Bomberos Madrid`, `cmadrid` | `CMadrid` |
| `CMadrid 28` | `CMadrid 28` |
| `formacion`, `Formación` | `Formacion` |
| Cualquier otro | nombre de la org o `CMadrid` |

---

### 1.2 Escaneo

**`scanAndEnqueue()`** ([`IngestionService.ts`](backend/src/services/IngestionService.ts) L91-177):

1. Obtiene organizaciones (una o todas según parámetros)
2. Para cada org: `getFolderNameForOrganization()` → ruta carpeta
3. Si la carpeta existe: `scanOrganizationFolder(orgFolder, orgId, result, startDate)`
4. Retorna `{ filesDetected, jobsCreated, errors }`

**`scanOrganizationFolder()`** (L482-620):

- Recorre subcarpetas (vehículos) con `fs.readdirSync`
- Para cada vehículo: `findFilesRecursive(vehiclePath, ['.txt'])` — solo extensión `.txt`

**`findFilesRecursive()`** (L2976-3002):

- Recursión en subdirectorios
- Solo archivos con extensión en la lista (p. ej. `.txt`)
- Retorna rutas absolutas de archivos

**Filtros de exclusión** (aplicados en `scanOrganizationFolder` antes de crear job):

| Filtro | Condición | Archivo:Línea |
|--------|-----------|---------------|
| CAN | `fileName.toUpperCase().includes('CAN_')` | IngestionService.ts:505-507 |
| Secuencia | `^(GPS\|ESTABILIDAD\|ROTATIVO)_(DOBACK\d+)_(\d{8})_\d+\.txt$` | IngestionService.ts:511-514 |
| AUTO | `*_AUTO.txt` o `*_\d+_AUTO.txt` | IngestionService.ts:517-519 |
| Realtime | `fileName.toLowerCase().includes('realtime')` | IngestionService.ts:522-524 |

**Patrón aceptado** (único que crea job):

```
^(GPS|ESTABILIDAD|ROTATIVO)_(DOBACK\d+)_(\d{8})\.txt$
```

Ejemplos: `GPS_DOBACK024_20251127.txt`, `ESTABILIDAD_DOBACK024_20251127.txt`, `ROTATIVO_DOBACK024_20251127.txt`

**`parseFileName()`** (L2807-2856):

- Retorna `{ type, vehicleId, date }` o `null`
- Excluye CAN, realtime, AUTO, secuencia antes de aplicar el patrón
- `type`: `GPS` | `ESTABILIDAD` | `ROTATIVO`
- `vehicleId`: DOBACK + 2-3 dígitos (ej. DOBACK024)
- `date`: YYYYMMDD (ej. 20251127)

**`calculateFileHash()`** (L2783-2791):

- SHA256 del contenido del archivo (stream)
- Usado para deduplicación: `@@unique([fileHash, organizationId])` en IngestionJob

**`calculatePriority()`** (L2961-2972):

| Tipo | Prioridad |
|------|-----------|
| GPS | 10 |
| ESTABILIDAD | 8 |
| ROTATIVO | 6 |
| CAN | 5 |

**Condición de job existente:**

- No crear si ya existe job con `status IN (COMPLETED, PENDING, PROCESSING)` para el mismo `fileHash` y `organizationId`

**Filtro `startDate`:**

- Si se pasa `startDate` (YYYY-MM-DD), solo se crean jobs para archivos con fecha >= startDate
- `isOnOrAfterMinProcessingDate(parsed.date, minDate)`

---

### 1.3 Procesamiento de jobs

**`processPendingJobs()`** ([`IngestionService.ts`](backend/src/services/IngestionService.ts) L657-2750):

1. Obtiene todos los jobs PENDING (sin límite por defecto)
2. Ordena por `priority DESC`, `detectedAt ASC`
3. Agrupa por `organizationId_vehicleId_date` (groupKey)
4. Si hay `limit`: procesa solo los primeros N grupos (default API: 25)
5. Si `limit === undefined`: procesa TODOS los grupos
6. Concurrencia: 1-8 grupos en paralelo (`effectiveConcurrency`)

**Verificación de grupo completo:**

- Se requieren **ROTATIVO + GPS + ESTABILIDAD** (los 3 obligatorios para ingesta)
- Jobs CAN: se marcan COMPLETED y se excluyen del grupo
- Si falta alguno → **aplazado** (no elegible aún para procesar); jobs siguen PENDING a la espera de completar la tríada. No es rechazo terminal.

**`existingSessionsAll` / `existingTrainingSessions`:**

- Consulta sesiones existentes para el vehículo y fecha (rango día local)
- **Sesión normal existente:** no procesar para evitar duplicados; jobs permanecen PENDING (bloqueo funcional, no terminal)
- **Sesión TRAINING existente:** merge en esa sesión en lugar de crear nueva; si ya tiene métricas (stability_events, speedViolation, gpsMeasurement) y trainingStatus=FINISHED, se marca PROCESSED y se omite UploadPostProcessor (canary skip)

**Dos barreras de deduplicación distintas:**

| Barrera | Protege contra | Ubicación |
|---------|----------------|-----------|
| `fileHash` + `organizationId` | Reprocesar el mismo contenido binario | IngestionJob @@unique |
| `existingSessionsAll` | Regenerar sesión aunque el contenido venga distinto o por otro camino | processPendingJobs |

Si el archivo cambió levemente (hash nuevo) pero ya existe sesión para vehículo+fecha, el job se rechaza por sesión existente y queda PENDING. Es **duplicado semántico**, no duplicado binario.

**Política de sesiones TRAINING:** Si existe sesión tipo TRAINING para el vehículo y fecha, se hace merge en esa sesión en lugar de crear nueva. Si la sesión TRAINING ya tiene métricas (stability_events, speedViolation, gpsMeasurement) y trainingStatus=FINISHED, se marca PROCESSED y se omite UploadPostProcessor (canary skip). Esta rama cambia bastante el comportamiento del pipeline respecto al flujo normal.

**`validateFile()`** (L2759-2777):

| Validación | Condición | Error |
|------------|-----------|-------|
| Existe | `fs.existsSync(filePath)` | "Archivo no existe" |
| Tamaño > 0 | `stats.size === 0` | "Archivo vacío" |
| Tamaño <= 100MB | `stats.size > 100 * 1024 * 1024` | "Archivo demasiado grande (>100MB)" |

**Estados del job:**

- Antes de procesar: `PROCESSING`
- Tras éxito: `COMPLETED` (con `sessionIds`)
- Tras error: `FAILED` (con `errorMessage`)

**`fixPendingFilesInCompletedGroups()`** (L3085-3217):

- Busca grupos con jobs PENDING
- Si el mismo grupo tiene ≥2 jobs COMPLETED, marca los PENDING como COMPLETED con los mismos `sessionIds`
- **Importante:** Esta reparación normaliza el estado administrativo del grupo; no implica necesariamente que el fichero pendiente se haya leído y consumido. El job hereda `sessionIds` de sus compañeros; puede tapar inconsistencias donde un fichero nunca se procesó realmente.

---

### 1.4 Cron y FileWatcher

**Cron** ([`backend/src/cron/index.ts`](backend/src/cron/index.ts) L57-93):

- Expresión: `0 */6 * * *` (cada 6 horas: 00:00, 06:00, 12:00, 18:00)
- Zona: Europe/Madrid
- Flujo:
  1. `ingestionService.scanAndEnqueue()`
  2. Si `jobsCreated > 0` o `filesDetected > 0`: `ingestionService.processPendingJobs()` (sin límite)

**FileWatcherService** ([`backend/src/services/FileWatcherService.ts`](backend/src/services/FileWatcherService.ts)):

- `startWatching(basePath)`: busca organizaciones, llama `watchPath()` por cada una
- `findOrganizations(basePath)`: subdirectorios del basePath
- Eventos: `fileProcessed`, `fileError`
- Los handlers son manejados por AutoSessionProcessor (si existe)

---

### 1.5 Schema IngestionJob

**Archivo:** [`prisma/schema.prisma`](prisma/schema.prisma) L538-565

| Campo | Tipo | Descripción |
|-------|------|-------------|
| id | String | UUID generado |
| organizationId | String | FK Organization |
| vehicleId | String? | FK Vehicle |
| filePath | String | Ruta absoluta |
| fileName | String | Nombre archivo |
| fileType | ProcessingFileType | GPS, ESTABILIDAD, ROTATIVO, CAN |
| fileHash | String | SHA256 |
| status | IngestionJobStatus | PENDING, PROCESSING, COMPLETED, FAILED |
| priority | Int | Default 0 |
| sessionIds | String[] | IDs de sesiones creadas |
| errorMessage | String? | Mensaje si FAILED |
| errorDetails | Json? | Motivo de no-procesado: `{ blockedReason?: 'INCOMPLETE_GROUP', missingTypes?: string[] }`, `{ completedReason?: 'DUPLICATE_SESSION', existingSessionId?: string }`, `{ skippedReason?: 'SKIPPED_CAN' }` |
| detectedAt | DateTime | Cuándo se detectó |
| startedAt | DateTime? | Inicio procesamiento |
| completedAt | DateTime? | Fin procesamiento |
| processedBy | String? | Usuario que procesó |

**Índices:**

- `@@unique([fileHash, organizationId])`
- `@@index([organizationId, detectedAt])`
- `@@index([status])`
- `@@index([status, priority])`
- `@@index([vehicleId])`

---

### 1.6 API de ingesta

**Archivo:** [`backend/src/routes/ingestion.ts`](backend/src/routes/ingestion.ts)

Todas las rutas usan `authenticate` + `requireOrg`.

| Método | Endpoint | Descripción |
|--------|----------|-------------|
| GET | `/api/ingestion/summary` | Resumen del día (detectados, procesados, fallidos, pendientes) |
| GET | `/api/ingestion/jobs` | Lista de jobs (filtros: status, vehicleId, limit, offset) |
| POST | `/api/ingestion/scan` | Escaneo manual |
| POST | `/api/ingestion/process` | Procesamiento manual. Body: `{ limit?: number, concurrency?: number }`. limit default 25 (999 = todos); concurrency 1-8 (default 1) |
| POST | `/api/ingestion/force-rescan` | Borra jobs y vuelve a escanear |
| DELETE | `/api/ingestion/cleanup-can` | Elimina jobs CAN PENDING/FAILED |
| POST | `/api/ingestion/fix-pending` | Marca PENDING como COMPLETED si grupo ya procesado |
| POST | `/api/ingestion/regenerate-all` | Regenera segmentos, eventos, geocercas, KPIs |
| POST | `/api/ingestion/regenerate-events` | Regenera solo eventos de estabilidad (aplica minSamples) |
| POST | `/api/ingestion/backup-db` | Backup de BD |
| POST | `/api/ingestion/delete-vehicle-all-data` | Borra datos de un vehículo |
| GET | `/api/ingestion/dashboard/summary` | Resumen para dashboard |
| GET | `/api/ingestion/dashboard/status` | Estado por vehículo y día |
| POST | `/api/ingestion/filewatcher/start` | Inicia FileWatcher |
| POST | `/api/ingestion/filewatcher/stop` | Detiene FileWatcher |
| GET | `/api/ingestion/filewatcher/status` | Estado del FileWatcher |
| GET | `/api/ingestion/daily-summary` | Resumen diario por vehículo |

---

## Parte 2: Procesamiento de archivos (UnifiedFileProcessorV2)

### 2.1 Flujo general

**Archivo:** [`backend/src/services/upload/UnifiedFileProcessorV2.ts`](backend/src/services/upload/UnifiedFileProcessorV2.ts)

**`procesarArchivos()`** → **`procesarGrupo()`** por vehículo + fecha:

1. **ForeignKeyValidator**: valida usuario y organización
2. **Agrupación**: por vehículo y YYYYMMDD
3. Para cada grupo:
   - SessionDetectorV2 (detectar sesiones en cada archivo)
   - TemporalCorrelator (correlacionar temporalmente)
   - SessionValidator (validar sesiones correlacionadas)
   - Persistir solo sesiones válidas

---

### 2.2 SessionDetectorV2

**Archivo:** [`backend/src/services/upload/SessionDetectorV2.ts`](backend/src/services/upload/SessionDetectorV2.ts)

- `detectEstabilidadSessions()`: `parseEstabilidadRobust` + `groupByGaps`
- `detectGPSSessions()`: `parseGPSRobust` + `groupByGaps`
- `detectRotativoSessions()`: `parseRotativoRobust` + `groupByGaps`

**Gap para nueva sesión:** 300 s (5 min) — [`SessionCorrelationRules.ts`](backend/src/services/upload/SessionCorrelationRules.ts) `OPERATIONAL_PERIOD_RULES.gapThresholdSeconds`

---

### 2.3 TemporalCorrelator

**Archivo:** [`backend/src/services/upload/TemporalCorrelator.ts`](backend/src/services/upload/TemporalCorrelator.ts)

- **Tolerancia:** 300 s (`CORRELATION_TIME_THRESHOLD_SECONDS`)
- **Base:** ESTABILIDAD; fusiona fragmentos GPS y ROTATIVO dentro del rango
- **START_TIME_STRATEGY:** EARLIEST (timestamp más temprano)
- **END_TIME_STRATEGY:** LATEST (timestamp más tardío)

---

### 2.4 SessionValidator

**Archivo:** [`backend/src/services/upload/validators/SessionValidator.ts`](backend/src/services/upload/validators/SessionValidator.ts)

**Criterios de validez** ([`SessionCorrelationRules.ts`](backend/src/services/upload/SessionCorrelationRules.ts)):

| Criterio | Valor |
|----------|-------|
| Obligatorios | ESTABILIDAD, ROTATIVO |
| GPS | Opcional (`allowMissingGPS: true`) |
| Duración mínima | 1 s (`minimumDurationSeconds`) |

**Asimetría importante:** Aunque el validador de sesiones permite sesiones sin GPS, **la ingesta automática actual exige la presencia del fichero GPS** para abrir el procesamiento del grupo. La validez de sesión y la validez de grupo de ingesta no son equivalentes. En la práctica, para este flujo, GPS no es opcional.

**Validaciones (errores):**

- Falta ESTABILIDAD
- Falta ROTATIVO
- Duración < 1 s
- Timestamp inicio inválido (NaN)
- Timestamp fin inválido (NaN)
- startTime >= endTime

**Warnings:**

- `estabilidadGpsDiff > 120` s: "GPS starts tarde/temprano vs Stability"
- `estabilidadRotativoDiff > 120` s
- `gpsJumpsCount > 10`: "GPS con N saltos detectados"
- `gpsValidPercent < 50`: "Solo N% de GPS válido"

---

### 2.5 Persistencia

- Creación de `Session`, `StabilityMeasurement`, `GpsMeasurement`, `RotativoMeasurement`
- Solo sesiones que pasan `SessionValidator.validate()` (errors.length === 0)

---

## Parte 3: Generación de incidencias de estabilidad (EventDetectorWithGPS)

### 3.1 Flujo `detectarYGuardarEventos`

**Archivo:** [`backend/src/services/EventDetectorWithGPS.ts`](backend/src/services/EventDetectorWithGPS.ts)

1. Obtener calidad GPS (`DataQualityMetrics.porcentajeGPSValido`)
2. Obtener lente (`getDefaultLens` por organización)
3. `DataCorrelationService.correlacionarSesion(sessionId)`:
   - `estabilidadConGPS`: muestras con GPS en ventana ±5 s
   - `gpsConRotativo`: GPS con estado rotativo
   - `estabilidadSinGPS`: muestras sin GPS válido
4. Crear `rotativoMap` (timestamp → rotativoOn)
5. `buildEpisodes(estabilidadConGPS, lens)` → episodios con GPS
6. **Filtro minSamples:** episodios con < 3 muestras se descartan (configurable en `lens.config.rules.minSamples`)
7. Por cada episodio con GPS: muestra representativa (SI mínimo), severidad, tipos, dedupeKey, confidence, upsert
8. `buildEpisodes(estabilidadSinGPS, lens)` → episodios sin GPS
9. Por cada episodio sin GPS: prioridad GPS (omitir si hay evento con GPS en ±30 s), upsert
10. Actualizar `geog` para eventos con lat/lon válidos

**DataCorrelationService** ([`backend/src/services/DataCorrelationService.ts`](backend/src/services/DataCorrelationService.ts)):

- Ventana correlación GPS: ±5 s
- Interpolación cuando falta señal
- Offset temporal: si >120 s y confianza suficiente, compensación

---

### 3.2 Algoritmo de episodios (`buildEpisodes`)

| Parámetro | Default | Configurable (lente) |
|-----------|---------|----------------------|
| SI_THRESHOLD | 0.50 | `lens.config.thresholds.event` |
| END_GAP_MS | 700 | `lens.config.rules.episodeGapMs` |
| MAX_EPISODE_MS | 30000 | `lens.config.rules.maxEpisodeMs` |
| minSamples | 3 | `lens.config.rules.minSamples` — episodios < N muestras se descartan |

**Lógica:**

- Si `si < SI_THRESHOLD`: zona de evento
  - Si no hay episodio: abrir nuevo
  - Actualizar siMin, siAvg, endTs
- Si `si >= SI_THRESHOLD`: zona de gap
  - Si gap dura >= END_GAP_MS: cerrar episodio
  - Si episodio dura >= MAX_EPISODE_MS: forzar cierre

**Consecuencia de MAX_EPISODE_MS = 30 s:** Un único fenómeno físico prolongado puede persistirse como múltiples episodios consecutivos; el informe lo contará como varios eventos. Si el usuario espera "una maniobra" y el sistema cuenta "varios episodios", esta es la causa.

**`validateAndNormalizeSI()`** ([`backend/src/utils/siValidator.ts`](backend/src/utils/siValidator.ts)):

- Si SI > 1.5: interpretar como porcentaje → dividir por 100
- Clamping a rango válido

---

### 3.3 Tipos de eventos (`detectarTiposEvento`)

| Tipo | Condición |
|------|-----------|
| VUELCO_FRONTAL | `si > sif` (si existe SIF) |
| VUELCO_FRONTAL_CRITICO | `si > sif` y `sif < 0.17` (`isFrontalRolloverRisk`) |
| VUELCO_LATERAL_DERECHA | `si < sif` y `ax > 0` |
| VUELCO_LATERAL_IZQUIERDA | `si < sif` y `ax < 0` |
| VUELCO_LATERAL | `si < sif` y `ax = 0` |
| VUELCO_CRITICO | `si < 0.17` |
| VUELCO_INMINENTE | `si < 0.10` y (`|roll| > 10°` o `|gx| > 30` °/s) |
| DERIVA_PELIGROSA_DERECHA/IZQUIERDA | `|gx| > 45` °/s según dirección |
| DERIVA_PELIGROSA | `|gx| > 45` sin dirección |
| FRENADA_SEVERA | `ay < -5.0` m/s² |
| FRENADA_BRUSCA | `ay < -3.0` m/s² |
| ACELERACION_SEVERA | `ay > 5.0` m/s² |
| ACELERACION_FUERTE | `ay > 3.0` m/s² |
| MANIOBRA_BRUSCA | `|ay| > 300` — fallback cuando la señal se detecta en mg y no en m/s² (parser no normalizó) |
| RIESGO_VUELCO | `si < 0.30` |
| ZONA_INESTABLE | `|gz| > 50` °/s |
| CURVA_RAPIDA_DERECHA/IZQUIERDA | `descriptiveClassification.type === 'CURVA_RAPIDA'` y dirección |

**`calcularDireccionManiobra()`:**

- Prioridad 1: `roll` — si `|roll| > 5°` → derecha/izquierda según signo
- Prioridad 2: `ax` — si `|ax| > LATERAL_ACCEL_THRESHOLDS_MS2.MIN_TURN` (0.5 m/s²)

**Clasificación descriptiva** ([`backend/src/utils/descriptiveEventClassification.ts`](backend/src/utils/descriptiveEventClassification.ts)):

| Tipo | Condición |
|------|-----------|
| CURVA_RAPIDA | meanAy > 0.8 m/s² y meanGz > 8 rad/s (o °/s si > 100) |
| PENDIENTE_LATERAL | meanRoll > 15° y meanGz < 5 rad/s |
| ROTONDA_GIRO_SOSTENIDO | duration > 120 muestras, meanGz > 8, meanRoll > 10° |
| CONTRAMANILLAR_ZIGZAG | maxAy > 0.45 m/s², yawRange > 20 rad/s, duration < 120 |
| BACHE_TERRENO_IRREGULAR | maxRoll > 10° y meanGz < 5 rad/s |
| COMBINACION_LEVE | fallback |

Solo `CURVA_RAPIDA` se usa para añadir `CURVA_RAPIDA_DERECHA`/`CURVA_RAPIDA_IZQUIERDA` en `detectarTiposEvento`.

**Nota unidades:** El código de clasificación descriptiva detecta si gz está en °/s (valores > 100) y normaliza. Revisar en código: unidad nativa tras parseo vs unidad usada en umbral para gx, gz, roll, ay.

### 3.3.1 Unidades físicas de señales (referencia)

**Fuente:** [`backend/src/utils/unitsConfig.ts`](backend/src/utils/unitsConfig.ts)

| Variable | Unidad en archivo (firmware) | Unidad tras parseo | Unidad en umbrales |
|----------|------------------------------|---------------------|---------------------|
| ax, ay, az | mg | m/s² (mg/100) | m/s² |
| gx, gy, gz | °/s | °/s | °/s |
| roll, pitch, yaw | ° | ° | ° |
| si, sif | [0,1] adimensional | [0,1] | [0,1] |
| speed | km/h | km/h | km/h |

**Convención:** Backend trabaja siempre en m/s² para aceleraciones. BD y detectores usan m/s². Conversión a "g" solo para logs/UI.

---

### 3.4 Canonicalizer

**Archivo:** [`backend/src/utils/eventTypeCanonicalizer.ts`](backend/src/utils/eventTypeCanonicalizer.ts)

**Familias** (solo un nivel por familia):

| Familia | Tipos |
|---------|-------|
| FRENADA | FRENADA_SEVERA, FRENADA_BRUSCA |
| ACELERACION | ACELERACION_SEVERA, ACELERACION_FUERTE |
| VUELCO_FRONTAL | VUELCO_FRONTAL_CRITICO, VUELCO_FRONTAL |
| VUELCO_CRITICO | VUELCO_INMINENTE, VUELCO_CRITICO, RIESGO_VUELCO |
| DERIVA | DERIVA_PELIGROSA_DERECHA, DERIVA_PELIGROSA_IZQUIERDA, DERIVA_PELIGROSA |
| VUELCO_LATERAL | VUELCO_LATERAL_DERECHA, VUELCO_LATERAL_IZQUIERDA, VUELCO_LATERAL |

**Contradicciones** (solo uno de cada grupo):

- VUELCO_LATERAL_DERECHA vs VUELCO_LATERAL_IZQUIERDA
- DERIVA_PELIGROSA_DERECHA vs DERIVA_PELIGROSA_IZQUIERDA
- CURVA_RAPIDA_DERECHA vs CURVA_RAPIDA_IZQUIERDA
- FRONTAL vs LATERAL: `['VUELCO_FRONTAL_CRITICO', 'VUELCO_FRONTAL', 'VUELCO_LATERAL_DERECHA', 'VUELCO_LATERAL_IZQUIERDA', 'VUELCO_LATERAL']` — físicamente excluyentes

Resolución por `siValues` (menor SI gana).

**`pickPrimaryType()`:** devuelve tipo con mayor `SEVERITY_LEVELS`.

---

### 3.5 Severidad

**Con GPS:** `classifySeverityFromSI()` ([`backend/src/utils/severity.ts`](backend/src/utils/severity.ts)):

| Umbral | Severidad |
|--------|-----------|
| SI <= 0.20 | GRAVE |
| 0.20 < SI <= 0.35 | MODERADA |
| 0.35 < SI <= 0.50 | LEVE |
| SI > 0.50 | null (no se guarda) |

**Sin GPS:** `classifySeverityWithLens()` — umbrales del lente (grave 0.20, moderada 0.35, leve 0.50)

---

### 3.6 Prioridad GPS

- **Constante:** `OVERLAP_PRIORITIZE_GPS_MS = 30 * 1000` (30 s)
- No guardar episodio sin GPS si hay evento con GPS en ±30 s
- Evita duplicados por el mismo evento

---

### 3.7 Confianza y persistencia

**`calculateEventConfidence()`:**

- Base: 0.7 (0.6 sin GPS)
- GPS quality: hasta +0.15
- Proximidad GPS: ≤5 s +0.1, ≤15 s +0.05, ≤30 s +0.02
- SI validado: +0.05
- Satélites: ≥8 +0.03, ≥6 +0.02, ≥4 +0.01
- HDOP: <1.0 +0.02, <2.0 +0.01
- GPS interpolado: -0.05
- Rango final: [0, 1]

**`dedupeKey`:** SHA1(sessionId + startTs + endTs + tipoPrimary + DETECTOR_VERSION)

**Upsert:** `ON CONFLICT (session_id, dedupeKey) DO UPDATE`

**Schema `stability_events`** ([`prisma/schema.prisma`](prisma/schema.prisma) L1831-1873):

| Campo | Tipo | Descripción |
|-------|------|-------------|
| id | String | UUID |
| session_id | String | FK Session |
| timestamp | DateTime | Timestamp del evento |
| lat, lon | Float? | Coordenadas GPS |
| type | String | Tipo de evento |
| severity | String? | LEVE, MODERADA, GRAVE |
| confidence | Float? | 0-1 |
| keyType | Int? | Clave operativa |
| interpolatedGPS | Boolean? | GPS interpolado |
| turn_direction | String? | Dirección maniobra |
| lateral_accel, longitudinal_accel, vertical_accel | Float? | Aceleraciones |
| angular_velocity | Float? | Velocidad angular |
| geog | geography? | PostGIS |
| dedupeKey | String? | Clave deduplicación |
| lensId | String? | FK Lens |

**Unique:** `(session_id, dedupeKey)`

---

### 3.8 LensService

**Archivo:** [`backend/src/services/LensService.ts`](backend/src/services/LensService.ts)

- `getDefaultLens()`: org → global → createDefaultLens
- Config por defecto: event 0.50, grave 0.20, moderada 0.35, leve 0.50, episodeGapMs 700, maxEpisodeMs 30000
- Cache: 5 min por organización

---

## Parte 4: Post-procesador (UploadPostProcessor)

**Archivo:** [`backend/src/services/upload/UploadPostProcessor.ts`](backend/src/services/upload/UploadPostProcessor.ts)

### 4.1 Orden de ejecución por sesión

1. **generateOperationalSegments** — segmentos operacionales (clave 2, clave 5)
2. **EventDetectorWithGPS.detectarYGuardarEventos** — eventos de estabilidad
3. **GeofenceEvents** — entrada/salida de geocercas
4. **invalidateCache** — invalidar cache de KPIs

### 4.2 Reintentos

- Primera pasada para todas las sesiones
- Si hay errores: reintento 1 vez para sesiones que fallaron

### 4.3 SpeedViolations

- No se generan en UploadPostProcessor
- Se usan en SpeedViolationPostProcessor (otro flujo)
- El informe organizacional las obtiene de la tabla `speed_violations` persistida

---

## Parte 5: Informe organizacional

### 5.1 Servicios

| Servicio | Uso | Archivo |
|----------|-----|---------|
| `generateOrgVehiclesIncidentsReport(orgId, from, to)` | JSON preview | OrgVehiclesIncidentsReportService.ts |
| `generateVehicleFichaReport(orgId, from, to, vehicleIds?, { skipRecalculation })` | PDF | VehicleReportFichaService.ts |

### 5.2 queryStabilityAggregation

**Archivo:** [`backend/src/services/OrgVehiclesIncidentsReportService.ts`](backend/src/services/OrgVehiclesIncidentsReportService.ts) L109-125

```sql
SELECT v.id AS vehicle_id, se.type AS stability_event_type, COUNT(se.id)::bigint AS count
FROM "Vehicle" v
LEFT JOIN "Session" s ON s."vehicleId" = v.id
LEFT JOIN stability_events se ON se.session_id = s.id
  AND se.timestamp >= $fromDate::timestamptz
  AND se.timestamp < $toDate::timestamptz
WHERE v."organizationId" = $organizationId
GROUP BY v.id, se.type
```

**Regla de negocio clave:** El filtro temporal usa `se.timestamp`, **no** `session.startTime`/`endTime`. Consecuencias:
- Una sesión que empieza fuera del rango pero tiene eventos dentro, **sí cuenta**.
- Una sesión que cae dentro del rango pero cuyos eventos están fuera, **no cuenta**.
- El reporte de estabilidad se construye por timestamp del evento, no por fecha de sesión. Es el tipo de detalle que genera discrepancias con usuarios.

- Sin filtro por severidad: se cuentan todos los eventos
- Sin filtro por confidence mínima

### 5.3 querySpeedDurationMethodG

**Archivo:** [`backend/src/services/SpeedDurationMethodGService.ts`](backend/src/services/SpeedDurationMethodGService.ts)

**Filtros:**

- `violationType IN ('grave', 'moderada', 'leve')` — excluye NO_EVIDENCE
- `confirmationStatus = 'CONFIRMED'`
- `speedLimit > 0`
- `roadType IS DISTINCT FROM 'unknown'`
- Excluir `reasonCodes` con `LIMIT_CONFLICT_WITH_CORRIDOR` o `SEGMENT_CONFLICT_UNRESOLVED`

**Campo:** `durationConsecutiveIntervalsSeconds` (Método G)

**SQL (sin filtro por vehículos):**

```sql
SELECT s."vehicleId", sv."violationType", sv."roadType",
       COALESCE(SUM(sv."durationConsecutiveIntervalsSeconds"), 0)::int as total_duration_seconds
FROM speed_violations sv
JOIN "Session" s ON s.id = sv."sessionId"
WHERE sv."organizationId" = $organizationId
  AND sv.timestamp >= $fromDate::timestamptz
  AND sv.timestamp < $toDate::timestamptz
  AND sv."durationConsecutiveIntervalsSeconds" IS NOT NULL
  AND sv."violationType" IN ('grave', 'moderada', 'leve')
  AND sv."confirmationStatus" = 'CONFIRMED'
  AND sv."speedLimit" > 0
  AND sv."roadType" IS DISTINCT FROM 'unknown'
  AND (sv."reasonCodes" IS NULL OR (
    NOT (sv."reasonCodes"::jsonb @> '["LIMIT_CONFLICT_WITH_CORRIDOR"]'::jsonb)
    AND NOT (sv."reasonCodes"::jsonb @> '["SEGMENT_CONFLICT_UNRESOLVED"]'::jsonb)
  ))
GROUP BY s."vehicleId", sv."violationType", sv."roadType"
```

**Recalculo legacy:** si `skipRecalculation === false`, busca sesiones con `startTime`/`endTime` y sin `durationConsecutiveIntervalsSeconds`, y llama a `detectarEpisodiosSesion()` para recalcular desde GPS

### 5.4 parseDateRangeForFilter

**Archivo:** [`backend/src/utils/dateFormatters.ts`](backend/src/utils/dateFormatters.ts)

- **Un día** (from === to, sin 'T'): `getMadridDayBounds(from)` → Europe/Madrid
- **Rango multi-día o con hora:** UTC, `dateToExclusive = toDate + 1 día`
- Si from > to: intercambia
- from/to vacíos: retorna undefined

### 5.5 mergeResults

- **stability:** Map vehicle_id → Record<type, count>; ignora type null y count 0
- **speeding:** Map vehicleId → SpeedingEntry[]; `normalizeViolationType`: leve→LEVE, moderada→MODERADO, grave→GRAVE, critica→CRITICO

**Asimetría stability vs speeding en filtros de calidad:**

| Bloque | Nivel de depuración | Filtros |
|--------|---------------------|---------|
| Estabilidad | Más "crudo persistido" | Sin filtro severidad, sin filtro confidence |
| Velocidad | Más "curado operacional" | CONFIRMED, speedLimit>0, roadType!=unknown, exclusión reasonCodes, solo grave/moderada/leve |

Si esa diferencia es intencional, conviene tenerla presente: estabilidad refleja todo lo persistido; velocidad solo lo operacionalmente validado.

### 5.6 Endpoints y frontend

| Método | Endpoint | Uso |
|--------|----------|-----|
| GET | `/api/reports/org-vehicles-incidents?from=&to=&severity=` | Preview JSON. severity: all (default), moderada_grave, grave |
| POST | `/api/reports/org-vehicles-incidents-pdf` | PDF (body: from, to, vehicleIds?, skipRecalculation?) |

**Frontend** ([`ReportesUnificadosPage.tsx`](frontend/src/pages/ReportesUnificadosPage.tsx)):

- `handleOrgIncidentsGenerate(withRecalculation)`: POST con `skipRecalculation: !withRecalculation`
- Parámetros: from, to (default 2025-10-01, 2026-03-01), vehicleIds opcional
- Laboratorio: GET `/api/reports-lab/org-vehicles-incidents?pointByPoint=true`

---

## Parte 6: Diagramas y tabla de condiciones de rechazo

### 6.1 Diagrama de flujo completo

```mermaid
flowchart TB
    subgraph Ingesta [Ingesta]
        A[Archivos datosDoback] --> B[scanAndEnqueue]
        B --> C{Filtros}
        C -->|CAN/secuencia/AUTO/realtime| D[Ignorar]
        C -->|Valido| E[IngestionJob PENDING]
        E --> F[processPendingJobs]
    end
    subgraph Procesamiento [Procesamiento]
        F --> G{Grupo completo?}
        G -->|No| H[PENDING]
        G -->|Si| I[UnifiedFileProcessorV2]
        I --> J[SessionDetectorV2]
        J --> K[TemporalCorrelator]
        K --> L[SessionValidator]
        L --> M[Persistir Session]
        M --> N[UploadPostProcessor]
    end
    subgraph Eventos [Eventos]
        N --> O[generateOperationalSegments]
        O --> P[EventDetectorWithGPS]
        P --> Q[buildEpisodes]
        Q --> R[detectarTiposEvento]
        R --> S[canonicalizeTypes]
        S --> T[stability_events]
    end
    subgraph Informe [Informe]
        T --> U[queryStabilityAggregation]
        U --> V[mergeResults]
        V --> W[JSON/PDF]
    end
```

### 6.2 Diagrama de estados de IngestionJob

```mermaid
stateDiagram-v2
    [*] --> PENDING: detectado en scan
    PENDING --> PROCESSING: grupo elegible, procesando
    PROCESSING --> COMPLETED: éxito
    PROCESSING --> FAILED: error duro
    PENDING --> PENDING: grupo incompleto (aplazado)
    PENDING --> PENDING: sesión existente (bloqueo funcional)
    PENDING --> COMPLETED: fix-pending (hereda sessionIds)
```

**Problema conceptual:** PENDING sobrecarga varios casos distintos: espera legítima (grupo incompleto), duplicado semántico (sesión existente), bloqueo permanente (archivos ignorados por patrón). Hoy no se distingue entre PENDING elegible y PENDING bloqueado.

### 6.3 Tabla de condiciones: terminales vs no terminales

| Tipo | Condición | Acción | ¿Recuperable? |
|------|-----------|--------|---------------|
| **No terminal (aplazado)** | Grupo sin ROTATIVO, GPS o ESTABILIDAD | PENDING, espera completar tríada | Sí |
| **No terminal (bloqueo)** | Sesión ya existe (no TRAINING) | PENDING, no procesar | No sin borrar sesión |
| **Reparable** | PENDING en grupo con ≥2 COMPLETED | fix-pending → COMPLETED | Sí (hereda sessionIds) |
| **Terminal** | Archivo vacío, >100MB, no existe | FAILED | No |
| **Terminal** | Parseo inválido, timestamps inválidos | Sesión inválida, no persistir | No |
| **Terminal** | SI > 0.50 | No guardar evento | No |

### 6.4 Tabla de condiciones de rechazo (referencia)

| Fase | Condición | Acción | Archivo:Línea |
|------|-----------|--------|---------------|
| Scan | Archivo CAN | No crear job | IngestionService.ts:505-507 |
| Scan | Patrón secuencia _N.txt | No crear job | IngestionService.ts:511-514 |
| Scan | Archivo AUTO | No crear job | IngestionService.ts:517-519 |
| Scan | Archivo realtime | No crear job | IngestionService.ts:522-524 |
| Scan | Job ya existe (COMPLETED/PENDING/PROCESSING) | No crear job | IngestionService.ts:434-436 |
| Scan | startDate y fecha anterior | No crear job | IngestionService.ts:439-442 |
| Process | Grupo sin ROTATIVO, GPS o ESTABILIDAD | Aplazado, PENDING | IngestionService.ts:876-920 |
| Process | Sesión ya existe (no TRAINING) | Bloqueo, PENDING | IngestionService.ts:920-970 |
| Process | validateFile falla | FAILED | IngestionService.ts:974-985 |
| Processor | Falta ESTABILIDAD o ROTATIVO | Sesión inválida | SessionValidator.ts:31-37 |
| Processor | Duración < 1 s | Sesión inválida | SessionValidator.ts:46-48 |
| Processor | Timestamps inválidos | Sesión inválida | SessionValidator.ts:51-61 |
| Eventos | SI > 0.50 | No guardar | severity.ts, classifySeverityFromSI |
| Eventos | Episodio sin GPS con evento GPS en ±30s | Omitir | EventDetectorWithGPS.ts, OVERLAP_PRIORITIZE_GPS_MS |

### 6.5 Matriz: qué crea sesión / qué crea eventos / qué alimenta informe

| Capa | Fuente | Persistencia | Consumidor final |
|------|--------|--------------|------------------|
| Ingesta | .txt en disco | IngestionJob | processPendingJobs |
| Procesamiento | Archivos correlacionados | Session + StabilityMeasurement, GpsMeasurement, RotativoMeasurement | UploadPostProcessor |
| Eventos | Measurements correlacionadas | stability_events | OrgVehiclesIncidentsReport (queryStabilityAggregation) |
| Velocidad | GPS / postproceso específico | speed_violations | SpeedDurationMethodG (querySpeedDurationMethodG) |

### 6.6 Fuentes de discrepancia entre dashboard e informe

Por qué un usuario puede ver resultados distintos entre módulos:

1. **Filtros por severidad distintos** — estabilidad sin filtro; velocidad solo grave/moderada/leve
2. **Filtros temporales distintos** — estabilidad por `se.timestamp`; velocidad por `sv.timestamp`
3. **Timezone / day-bounds** — un día usa Europe/Madrid; rango multi-día usa UTC
4. **Sesiones existentes rechazadas** — jobs PENDING por sesión ya creada
5. **Eventos sin severidad no guardados** — SI > 0.50 → null, no se persiste
6. **Speed violations no confirmadas no cuentan** — solo CONFIRMED
7. **Eventos persistidos sí cuentan** aunque la sesión sea antigua — criterio por evento, no por sesión

---

## Parte 7: Edge cases y recomendaciones

### Edge cases

1. **Grupos incompletos:** los jobs permanecen PENDING hasta que lleguen los 3 archivos obligatorios.
2. **Archivos con secuencia _N.txt:** se ignoran; si se quieren procesar, habría que cambiar el patrón.
3. **Sesión existente (no TRAINING):** no procesar para evitar duplicados; jobs PENDING.
4. **Severidad inconsistente:** `classifySeverityFromSI` para eventos con GPS; `classifySeverityWithLens` para eventos sin GPS.
5. **Informe sin filtro por severidad:** se cuentan todos los eventos de estabilidad.
6. **Fechas:** el informe filtra por `se.timestamp`, no por `session.startTime`/`endTime`.
7. **fix-pending:** corrige PENDING huérfanos cuando el grupo ya está COMPLETED (hereda sessionIds).
8. **Sesiones TRAINING:** merge en sesión existente en lugar de crear nueva.
9. **CAN:** se marca COMPLETED sin procesar en ingesta.

**Riesgo de jobs PENDING permanentes:** Archivos ignorados por patrón, grupos incompletos, sesión existente no TRAINING — todos quedan PENDING aunque nunca vayan a procesarse. El sistema mezcla espera legítima, duplicado y bloqueo permanente. Complica dashboard y troubleshooting.

### Recomendaciones

1. **Filtro por severidad en informe:** considerar añadir `AND se.severity IN ('GRAVE','MODERADA')` si se desea priorizar.
2. **Archivos con secuencia:** evaluar si se deben procesar (formato alternativo).
3. **Política de grupo incompleto:** definir si se debe permitir procesar con menos de 3 archivos en algún caso.
4. **Revisar duplicados de sesión:** lógica de `existingSessionsAll` y rechazo de grupos.

### Recomendaciones técnicas (revisión crítica)

1. **Estados explícitos para bloqueo funcional:** Añadir subestado o `errorDetails` con motivo: `BLOCKED_INCOMPLETE_GROUP`, `BLOCKED_DUPLICATE_SESSION`, `SKIPPED_FILTERED`, `SKIPPED_CAN`. Mejoraría trazabilidad.
2. **Filtro opcional por severidad y/o confidence en informe:** Permitir todas / moderada+grave / grave solo; confidence >= X.
3. **Documentar unidades físicas de todas las señales:** gx, gy, gz; ax, ay, az; roll; si, sif — unidad nativa, tras parseo, usada en umbral.
4. **Política de sesiones TRAINING:** Bloque propio porque cambia bastante el comportamiento del pipeline (merge, canary skip).
5. **Observabilidad por motivo de no-procesado:** Contador por causa: incompleto, duplicado, validación archivo, sesión existente, merge training, canary skip.

---

## Archivos relevantes

| Archivo | Secciones |
|---------|-----------|
| `backend/src/services/IngestionService.ts` | 1.1-1.6 |
| `backend/src/services/upload/UnifiedFileProcessorV2.ts` | 2.1-2.5 |
| `backend/src/services/upload/SessionDetectorV2.ts` | 2.2 |
| `backend/src/services/upload/TemporalCorrelator.ts` | 2.3 |
| `backend/src/services/upload/validators/SessionValidator.ts` | 2.4 |
| `backend/src/services/upload/SessionCorrelationRules.ts` | 2.2, 2.4 |
| `backend/src/services/EventDetectorWithGPS.ts` | 3.1-3.8 |
| `backend/src/utils/eventTypeCanonicalizer.ts` | 3.4 |
| `backend/src/utils/severity.ts` | 3.5 |
| `backend/src/utils/descriptiveEventClassification.ts` | 3.3 |
| `backend/src/services/DataCorrelationService.ts` | 3.1 |
| `backend/src/services/LensService.ts` | 3.8 |
| `backend/src/services/upload/UploadPostProcessor.ts` | 4 |
| `backend/src/services/OrgVehiclesIncidentsReportService.ts` | 5.1-5.5 |
| `backend/src/services/SpeedDurationMethodGService.ts` | 5.3 |
| `backend/src/utils/dateFormatters.ts` | 5.4 |
| `backend/src/routes/ingestion.ts` | 1.6 |
| `backend/src/routes/reports.ts` | 5.6 |
| `backend/src/cron/index.ts` | 1.4 |
| `backend/src/services/FileWatcherService.ts` | 1.4 |
| `prisma/schema.prisma` | 1.5, 3.7 |
| `frontend/src/pages/ReportesUnificadosPage.tsx` | 5.6 |
| `frontend/src/config/api.ts` | 5.6 |

---

*Documento generado en la revisión exhaustiva del flujo ingesta → informe organizacional (2026-03-11).*
