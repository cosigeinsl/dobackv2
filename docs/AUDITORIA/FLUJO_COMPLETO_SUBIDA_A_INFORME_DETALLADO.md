# Flujo completo: subida → informe (caso "un solo episodio")

**Fecha:** 2026-03-11  
**Objetivo:** Explicar paso a paso cómo un archivo de estabilidad llega desde la subida hasta el informe, con el caso concreto de **un solo episodio de evento** (p. ej. 25 s con SI < 0.50).

---

## Índice

1. [Resumen del flujo](#1-resumen-del-flujo)
2. [Fase 1: Subida e ingesta](#2-fase-1-subida-e-ingesta)
3. [Fase 2: Procesamiento de archivos](#3-fase-2-procesamiento-de-archivos)
4. [Fase 3: Detección de episodios y eventos](#4-fase-3-detección-de-episodios-y-eventos)
5. [Fase 4: Post-procesador](#5-fase-4-post-procesador)
6. [Fase 5: Informe organizacional](#6-fase-5-informe-organizacional)
7. [Caso concreto: un episodio de 25 segundos](#7-caso-concreto-un-episodio-de-25-segundos)

---

## 1. Resumen del flujo

```
Archivos en disco
    → Escaneo (cron / API)
    → IngestionJob (PENDING)
    → processPendingJobs (grupo completo: GPS + ESTABILIDAD + ROTATIVO)
    → UnifiedFileProcessorV2
        → SessionDetectorV2 (parseo + gaps)
        → TemporalCorrelator (fusionar por tiempo)
        → SessionValidator (validar)
        → Persistir Session + StabilityMeasurement + GpsMeasurement + RotativoMeasurement
    → UploadPostProcessor
        → EventDetectorWithGPS.detectarYGuardarEventos
            → buildEpisodes (regiones SI < 0.50)
            → Filtro minSamples (episodios < 3 muestras se descartan)
            → Por episodio válido: 1 fila en stability_events
    → Informe: queryStabilityAggregation → mergeResults → JSON/PDF
```

---

## 2. Fase 1: Subida e ingesta

### 2.1 Dónde se colocan los archivos

**Estructura esperada:**
```
datosDoback/{nombreCarpeta}/{vehicleId}/
    GPS_DOBACK024_20251127.txt
    ESTABILIDAD_DOBACK024_20251127.txt
    ROTATIVO_DOBACK024_20251127.txt
```

**Mapeo organización → carpeta:** `IngestionService.getFolderNameForOrganization()`
- `Bomberos Madrid`, `cmadrid` → `CMadrid`
- `demo` → `demo`
- etc.

### 2.2 Escaneo

**Cron:** cada 6 horas (`0 */6 * * *`, Europe/Madrid)
1. `ingestionService.scanAndEnqueue()`
2. Si hay archivos nuevos: `ingestionService.processPendingJobs()` (sin límite)

**Escaneo manual:** `POST /api/ingestion/scan`

**`scanOrganizationFolder()`:**
- Recorre subcarpetas (vehículos)
- `findFilesRecursive(vehiclePath, ['.txt'])` → lista de archivos `.txt`
- Para cada archivo:
  - Excluye: CAN, secuencia `_N.txt`, AUTO, realtime
  - Patrón aceptado: `^(GPS|ESTABILIDAD|ROTATIVO)_(DOBACK\d+)_(\d{8})\.txt$`
  - `parseFileName()` → `{ type, vehicleId, date }`
  - `calculateFileHash()` → SHA256 del contenido
  - Si no existe job con mismo `fileHash`+`organizationId`: crea `IngestionJob` con status `PENDING`

### 2.3 Procesamiento de jobs

**`processPendingJobs()`:**
1. Obtiene todos los jobs `PENDING`
2. Ordena por `priority DESC`, `detectedAt ASC`
3. Agrupa por `organizationId_vehicleId_date` (groupKey)
4. **Condición de grupo completo:** debe haber al menos un job de cada tipo: **GPS**, **ESTABILIDAD**, **ROTATIVO**
5. Si falta alguno → **aplazado** (no procesa ese grupo; jobs siguen PENDING)
6. **Comprueba sesión existente:** si ya existe sesión para ese vehículo y fecha → no procesar (evitar duplicados)
7. **Valida archivos:** existe, tamaño > 0, ≤ 100MB
8. Llama a `UnifiedFileProcessorV2.procesarGrupo()` con los 3 buffers

---

## 3. Fase 2: Procesamiento de archivos

### 3.1 SessionDetectorV2

**Archivo ESTABILIDAD:**
```ts
parseEstabilidadRobust(buffer, baseDate)
```
- Lee cabecera `ESTABILIDAD;dd/mm/yyyy hh:mm:ss;...`
- Detecta marcadores `HH:MM:SS` cada ~10 líneas
- Entre marcadores: 10 muestras/segundo (100 ms por muestra)
- Por cada línea de datos: parsea 19 campos (ax, ay, az, gx, gy, gz, roll, pitch, yaw, …, si, …)
- Convierte mg → m/s² (dividir por 100)
- Normaliza SI: si > 1 → porcentaje, dividir por 100
- Retorna `{ mediciones: StabilityMeasurement[], problemas, estadisticas }`

**`groupByGaps(timestamps, 'ESTABILIDAD', ...)`:**
- Ordena timestamps
- Si entre dos muestras hay **gap > 300 s** (5 min) → nueva sesión
- Mínimo 1 medición por sesión
- Retorna `DetectedSession[]` con `{ startTime, endTime, measurementCount }`

**Archivos GPS y ROTATIVO:** mismo patrón (parse + groupByGaps).

### 3.2 TemporalCorrelator

- Toma las sesiones detectadas en cada archivo
- **Tolerancia:** 300 s
- **Base:** ESTABILIDAD; fusiona fragmentos GPS y ROTATIVO que caigan dentro del rango
- **START_TIME:** EARLIEST (timestamp más temprano)
- **END_TIME:** LATEST (timestamp más tardío)
- Resultado: sesiones correlacionadas con `{ startTime, endTime, estabilidad, gps, rotativo }`

### 3.3 SessionValidator

- **Obligatorios:** ESTABILIDAD y ROTATIVO
- **GPS:** opcional en el validador (pero la ingesta exige los 3 archivos)
- **Duración mínima:** 1 s
- Si `errors.length === 0` → sesión válida

### 3.4 Persistencia

- Crea `Session` en BD
- Filtra mediciones de ESTABILIDAD por `startTime`/`endTime` de la sesión
- Inserta `StabilityMeasurement` (batch)
- Inserta `GpsMeasurement`, `RotativoMeasurement`
- Retorna `sessionIds` para marcar jobs como COMPLETED

---

## 4. Fase 3: Detección de episodios y eventos

### 4.1 UploadPostProcessor

Por cada sesión creada:
1. `generateOperationalSegments` (claves 2, 5)
2. **`EventDetectorWithGPS.detectarYGuardarEventos(sessionId)`**
3. GeofenceEvents
4. invalidateCache

### 4.2 EventDetectorWithGPS.detectarYGuardarEventos

**Paso 1: Correlación de datos**
```ts
dataCorrelationService.correlacionarSesion(sessionId)
```
- Lee `StabilityMeasurement`, `GpsMeasurement`, `RotativoMeasurement`
- Para cada muestra de estabilidad: busca GPS en ventana **±5 s**
- Si hay GPS → `estabilidadConGPS`
- Si no hay GPS → `estabilidadSinGPS`
- Retorna `{ estabilidadConGPS, gpsConRotativo, estabilidadSinGPS }`

**Paso 2: Construir episodios**
```ts
buildEpisodes(estabilidadConGPS, lens)
```

### 4.3 Algoritmo buildEpisodes (clave del "un solo episodio")

**Parámetros (lente por defecto):**
| Parámetro      | Valor   | Significado                          |
|----------------|---------|--------------------------------------|
| SI_THRESHOLD   | 0.50    | Umbral: debajo = zona de evento      |
| END_GAP_MS     | 700     | Gap en zona "segura" para cerrar     |
| MAX_EPISODE_MS | 30000   | Máximo 30 s por episodio; luego cierre forzado |
| **minSamples** | **3**   | Episodios con < 3 muestras se descartan (evita falsos positivos) |

**Lógica (simplificada):**
```
Para cada muestra en orden temporal:
  si si < 0.50:
    Si no hay episodio abierto → abrir nuevo
    Añadir muestra al episodio actual
    Actualizar siMin, siAvg, endTs
  si si >= 0.50:
    Si hay episodio abierto:
      Iniciar/actualizar contador de gap
      Si gap >= 700 ms → cerrar episodio
      Si duración episodio >= 30000 ms → forzar cierre
```

**Consecuencias:**
- **Un solo episodio** si: SI < 0.50 durante T segundos, sin gap ≥ 700 ms, y T < 30 s
- Si T ≥ 30 s: se fuerza cierre a los 30 s y se abre uno nuevo → **varios episodios**
- Si hay un gap ≥ 700 ms con SI ≥ 0.50 en medio: se cierra el episodio

**Filtro minSamples (2026-03-11):** Tras `buildEpisodes`, se descartan episodios con menos de 3 muestras (~300 ms). Reduce falsos positivos por ruido o micro-dips.

### 4.4 De episodio a evento

Por cada episodio (que pasa el filtro minSamples):
1. **Muestra representativa:** la del `siMinTs` (timestamp del SI mínimo)
2. **Severidad:** `classifySeverityFromSI(siMin)` → GRAVE (< 0.20), MODERADA (0.20–0.35), LEVE (0.35–0.50)
3. **Tipos:** `detectarTiposEvento(windowData)` → VUELCO_INMINENTE, DERIVA_PELIGROSA, RIESGO_VUELCO, etc.
4. **Canonicalizer:** `canonicalizeTypes()`, `pickPrimaryType()`
5. **dedupeKey:** SHA1(sessionId + startTs + endTs + tipoPrimary + version)
6. **Upsert** en `stability_events` con `ON CONFLICT (session_id, dedupeKey) DO UPDATE`

**Campos guardados:** `session_id`, `timestamp` (inicio episodio), `type`, `severity`, `lat`, `lon`, `details` (JSON con siMin, roll, ay, etc.), `dedupeKey`, `confidence`, `turn_direction`, etc.

---

## 5. Fase 4: Post-procesador

Tras guardar eventos:
- GeofenceEvents (entrada/salida geocercas)
- invalidateCache (KPIs)

**SpeedViolations:** se generan en otro flujo (SpeedViolationPostProcessor), no en UploadPostProcessor.

---

## 6. Fase 5: Informe organizacional

### 6.1 Vista previa JSON

**Endpoint:** `GET /api/reports/org-vehicles-incidents?from=2025-10-01&to=2026-03-01&severity=all`

**Servicio:** `generateOrgVehiclesIncidentsReport(orgId, from, to, severityFilter)`

**queryStabilityAggregation:**
```sql
SELECT v.id AS vehicle_id, se.type AS stability_event_type, COUNT(se.id)::bigint AS count
FROM "Vehicle" v
LEFT JOIN "Session" s ON s."vehicleId" = v.id
LEFT JOIN stability_events se ON se.session_id = s.id
  AND se.timestamp >= $fromDate
  AND se.timestamp < $toDate
  [AND se.severity IN ('MODERADA','GRAVE')]  -- si severityFilter
WHERE v."organizationId" = $organizationId
GROUP BY v.id, se.type
```

**Regla importante:** el filtro temporal usa `se.timestamp`, **no** `session.startTime`/`endTime`.

**mergeResults:** une vehículos + stability + speeding en un solo reporte.

### 6.2 PDF

**Endpoint:** `POST /api/reports/org-vehicles-incidents-pdf`  
**Body:** `{ from, to, vehicleIds?, severity?, skipRecalculation? }`

**Servicio:** `generateVehicleFichaReport()` → `PDFExportService.generateOrgVehiclesFichaPDF()`

- Fichas por vehículo
- Estabilidad por severidad (leves, moderadas, graves)
- Velocidad por tipo de vía
- Claves operativas

---

## 7. Caso concreto: un episodio de 25 segundos

### Escenario

- Archivo ESTABILIDAD con ~10 muestras/s
- Entre t=100 s y t=125 s: **SI < 0.50** de forma continua (sin subir a ≥ 0.50 durante ≥ 700 ms)
- Duración: **25 segundos**
- Hay GPS en ventana ±5 s para esas muestras

### Paso a paso

1. **Ingesta:** Los 3 archivos (GPS, ESTABILIDAD, ROTATIVO) se escanean y se crean 3 `IngestionJob` PENDING.

2. **processPendingJobs:** Grupo completo. No hay sesión previa. Se llama a `UnifiedFileProcessorV2.procesarGrupo()`.

3. **SessionDetectorV2:** `parseEstabilidadRobust` devuelve ~N mediciones (p. ej. 2000 para 200 s). `groupByGaps` detecta una o más sesiones según gaps > 300 s.

4. **TemporalCorrelator + SessionValidator:** Se obtiene una sesión válida con `startTime` y `endTime`.

5. **Persistencia:** Se crea `Session` y se insertan las `StabilityMeasurement` en BD.

6. **UploadPostProcessor → EventDetectorWithGPS:**
   - `correlacionarSesion` → `estabilidadConGPS` con las muestras que tienen GPS en ±5 s.
   - `buildEpisodes(estabilidadConGPS)`:
     - Muestras entre t=100 s y t=125 s tienen SI < 0.50.
     - No hay gap ≥ 700 ms (SI no sube a ≥ 0.50 en medio).
     - Duración 25 s < 30 s → **no se fuerza cierre**.
     - Resultado: **un solo episodio** de 25 s.

7. **Persistencia del evento:**
   - Se toma la muestra con SI mínimo del episodio.
   - Se calcula severidad, tipos, dedupeKey.
   - Se hace upsert en `stability_events`.
   - **1 fila** en `stability_events` para ese episodio.

8. **Informe:**
   - `queryStabilityAggregation` cuenta `COUNT(se.id)` por `vehicle_id` y `se.type`.
   - Ese episodio contribuye **1** al conteo del tipo correspondiente (p. ej. RIESGO_VUELCO).

### Si la duración fuera 45 segundos

- A los 30 s se aplica `MAX_EPISODE_MS` → **cierre forzado** del primer episodio.
- Se abre un nuevo episodio con las muestras siguientes.
- Resultado: **2 episodios** → **2 filas** en `stability_events` → **2** en el conteo del informe.

---

## Referencias

- `docs/AUDITORIA/REVISION_EXHAUSTIVA_FLUJO_INGESTA_INFORME.md`
- `docs/AUDITORIA/INVESTIGACION_ALTO_NUMERO_INCIDENCIAS_LEVES.md` (minSamples, reprocesamiento)
- `backend/src/services/IngestionService.ts`
- `backend/src/services/upload/UnifiedFileProcessorV2.ts`
- `backend/src/services/upload/SessionDetectorV2.ts`
- `backend/src/services/EventDetectorWithGPS.ts`
- `backend/src/services/OrgVehiclesIncidentsReportService.ts`
- `backend/src/services/VehicleReportFichaService.ts`
