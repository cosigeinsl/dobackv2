# Revisión completa: flujo ingesta automática → informe organizacional

**Fecha:** 2026-03-11  
**Objetivo:** Documentar el flujo desde la subida de archivos por ingesta automática hasta las estadísticas en el informe organizacional, incluyendo filtros, procesamiento y generación de incidencias de estabilidad.

---

## 1. Resumen ejecutivo

| Fase | Componente principal | Ubicación |
|------|----------------------|-----------|
| **Ingesta** | IngestionService | `backend/src/services/IngestionService.ts` |
| **Procesamiento** | UnifiedFileProcessorV2 + UploadPostProcessor | `backend/src/services/upload/` |
| **Eventos estabilidad** | EventDetectorWithGPS | `backend/src/services/EventDetectorWithGPS.ts` |
| **Informe** | OrgVehiclesIncidentsReportService | `backend/src/services/OrgVehiclesIncidentsReportService.ts` |

---

## 2. Ingesta automática

### 2.1 Carpeta de datos

- **Variable de entorno:** `INGESTION_DATA_FOLDER` (por defecto: `getDatosDobackPath()`)
- **Estructura esperada:** `datosDoback/{nombreOrg}/vehiculo/archivos`
- **Mapeo org → carpeta:** `getFolderNameForOrganization()` en IngestionService:
  - `CMadrid` / `Bomberos Madrid` → `CMadrid`
  - `demo` → `demo`
  - `CMadrid 28` → `CMadrid 28`
  - `Formación` → `Formacion`
  - Resto → nombre de la org o `CMadrid`

### 2.2 Escaneo periódico (cron)

- **Frecuencia:** cada 6 horas (00:00, 06:00, 12:00, 18:00)
- **Archivo:** `backend/src/cron/index.ts`
- **Flujo:**
  1. `ingestionService.scanAndEnqueue()` → crea jobs PENDING para archivos nuevos
  2. `ingestionService.processPendingJobs()` → procesa grupos completos (GPS + ESTABILIDAD + ROTATIVO)

### 2.3 Escaneo manual

- **API:** `POST /api/ingestion/scan` (con `authenticate` + `requireOrg`)
- **Rutas:** `backend/src/routes/ingestion.ts`

---

## 3. Qué se sube y filtros de subida

### 3.1 Archivos que NO se procesan (se ignoran)

| Filtro | Patrón / condición | Motivo |
|--------|--------------------|--------|
| CAN | `fileName.toUpperCase().includes('CAN_')` | CAN se procesa por otro flujo |
| Secuencia | `^(GPS\|ESTABILIDAD\|ROTATIVO)_(DOBACK\d+)_(\d{8})_\d+\.txt$` | Formato con sufijo numérico (ej. `_0`, `_1`) |
| AUTO | `*_AUTO.txt` o `*_\d+_AUTO.txt` | Archivos automáticos |
| Realtime | `*realtime*` | Archivos en tiempo real |

### 3.2 Formato aceptado

**Patrón único:** `TIPO_DOBACKXXX_YYYYMMDD.txt`

- **TIPO:** `GPS`, `ESTABILIDAD`, `ROTATIVO`
- **XXX:** 2–3 dígitos (ej. `024`, `028`)
- **YYYYMMDD:** fecha (ej. `20251127`)

**Ejemplos válidos:**
- `GPS_DOBACK024_20251127.txt`
- `ESTABILIDAD_DOBACK024_20251127.txt`
- `ROTATIVO_DOBACK024_20251127.txt`

### 3.3 Requisito de grupo completo

Para procesar un grupo (vehículo + fecha) se exigen **los 3 archivos**:

- GPS
- ESTABILIDAD
- ROTATIVO

Si falta alguno, el grupo no se procesa y los jobs quedan en PENDING.

### 3.4 Verificación de sesiones existentes

- Se consultan sesiones existentes para el vehículo y la fecha (`existingSessionsAll`, `existingTrainingSessions`).
- Si ya existe una sesión con métricas (estabilidad, velocidad, GPS), se puede omitir el post-procesamiento (canary skip en training).
- Para sesiones normales, se crea sesión nueva o se reutiliza según la lógica de `UnifiedFileProcessorV2` y `SessionDetectorV2`.

---

## 4. Procesamiento de archivos

### 4.1 Flujo principal

1. **IngestionService.processPendingJobs()** agrupa jobs por `(vehicleId, date)`.
2. Solo se procesan grupos con GPS + ESTABILIDAD + ROTATIVO.
3. **UnifiedFileProcessorV2** procesa los archivos:
   - SessionDetectorV2 + TemporalCorrelator + SessionValidator
   - Crea sesión(es) y carga mediciones (StabilityMeasurement, GpsMeasurement, etc.).
4. **UploadPostProcessor.process(sessionIds)** ejecuta el post-proceso.

### 4.2 Post-procesador (UploadPostProcessor)

Orden de ejecución por sesión:

1. **Segmentos operacionales** (`generateOperationalSegments`)
2. **Eventos de estabilidad** (`EventDetectorWithGPS.detectarYGuardarEventos`)
3. **GeofenceEvents** (entrada/salida de geocercas)
4. **Invalidación de cache de KPIs**

---

## 5. Generación de incidencias de estabilidad

### 5.1 Detector: EventDetectorWithGPS

- **Archivo:** `backend/src/services/EventDetectorWithGPS.ts`
- **Versión:** EDWGPS_v2.0

### 5.2 Algoritmo de episodios

- **Umbral SI:** configurable por lente (por defecto 0.50)
- **Gap de cierre:** 700 ms (SI ≥ umbral durante 700 ms cierra episodio)
- **Duración máxima episodio:** 30 s
- **Prioridad GPS:** no guardar evento sin GPS si hay uno con GPS en ±30 s (`OVERLAP_PRIORITIZE_GPS_MS`)

### 5.3 Tipos de eventos detectados

| Tipo | Condición |
|------|-----------|
| VUELCO_FRONTAL | SI > SIF |
| VUELCO_FRONTAL_CRITICO | SIF < 0.17 |
| VUELCO_LATERAL_DERECHA / IZQUIERDA | SI < SIF, según signo de ax |
| VUELCO_CRITICO | SI < 0.17 |
| VUELCO_INMINENTE | SI < 0.10 y (|roll| > 10° o |gx| > 30 °/s) |
| DERIVA_PELIGROSA | |gx| > 45 °/s |
| FRENADA_BRUSCA / SEVERA | ay < -3.0 m/s² |
| ACELERACION_FUERTE / SEVERA | ay > 3.0 m/s² |
| RIESGO_VUELCO | SI < 0.30 |
| ZONA_INESTABLE | |gz| > 50 °/s |
| CURVA_RAPIDA | clasificación descriptiva |

### 5.4 Canonicalizer

- Agrupa contradicciones (ej. FRONTAL vs LATERAL) y elige un tipo principal (`pickPrimaryType`).
- **Archivo:** `backend/src/utils/eventTypeCanonicalizer.ts`

### 5.5 Severidad

- **Umbrales por defecto (lente):** grave ≤ 0.20, moderada ≤ 0.35, leve ≤ 0.50
- Se usa `classifySeverityWithLens(si, lensConfig)`.

### 5.6 Persistencia

- Tabla: `stability_events`
- Campos relevantes: `session_id`, `type`, `severity`, `timestamp`, `lat`, `lon`, `si`, etc.

---

## 6. Informe organizacional

### 6.1 Servicio

- **Archivo:** `backend/src/services/OrgVehiclesIncidentsReportService.ts`
- **Función:** `generateOrgVehiclesIncidentsReport(organizationId, from, to)`

### 6.2 Endpoints

| Método | Ruta | Uso |
|--------|------|-----|
| GET | `/api/reports/org-vehicles-incidents?from=YYYY-MM-DD&to=YYYY-MM-DD` | Preview JSON |
| POST | `/api/reports/org-vehicles-incidents-pdf` | PDF (body: `{ from, to, vehicleIds? }`) |

### 6.3 Filtrado temporal

- **Utilidad:** `parseDateRangeForFilter(from, to)` en `backend/src/utils/dateFormatters.ts`
- **Un solo día (from === to):** bounds en Europe/Madrid
- **Rango multi-día:** UTC, `dateToExclusive` = día siguiente a `to`

### 6.4 Consulta de estabilidad

```sql
SELECT v.id AS vehicle_id, se.type AS stability_event_type, COUNT(se.id)::bigint AS count
FROM "Vehicle" v
LEFT JOIN "Session" s ON s."vehicleId" = v.id
LEFT JOIN stability_events se ON se.session_id = s.id
  AND se.timestamp >= fromDate
  AND se.timestamp < toDate
WHERE v."organizationId" = organizationId
GROUP BY v.id, se.type
```

- **Filtro de fechas:** por `se.timestamp` (no por `session.startTime`/`endTime`).
- **Sin filtro por severidad:** se cuentan todos los eventos de estabilidad en el rango.

### 6.5 Contenido del informe

- **Vehículos:** todos los de la organización (incluidos con 0 incidencias).
- **Estabilidad:** conteo por `type` (ej. `VUELCO_FRONTAL_CRITICO`, `DERIVA_PELIGROSA`).
- **Velocidad:** duración acumulada por tipo de vía y severidad (LEVE, MODERADO, GRAVE, CRITICO) vía `querySpeedDurationMethodG`.

### 6.6 Frontend

- **Página:** `ReportesUnificadosPage.tsx`
- **Plantilla:** `org-vehicles-incidents`
- **Parámetros:** `from`, `to` (YYYY-MM-DD)
- **API preview:** `GET /api/reports/org-vehicles-incidents?from=...&to=...`
- **API PDF:** `POST /api/reports/org-vehicles-incidents-pdf`

---

## 7. Diagrama de flujo simplificado

```
[Archivos en datosDoback/{org}/vehiculo/]
         │
         ▼
[scanAndEnqueue] ──► Filtros (CAN, secuencia, AUTO, realtime)
         │
         ▼
[Jobs PENDING] ──► Agrupación por (vehicleId, date)
         │
         ▼
[Grupo completo?] ──► GPS + ESTABILIDAD + ROTATIVO
         │
         ▼
[UnifiedFileProcessorV2] ──► Sesión + StabilityMeasurement + GpsMeasurement
         │
         ▼
[UploadPostProcessor]
         │
         ├── generateOperationalSegments
         ├── EventDetectorWithGPS.detectarYGuardarEventos ──► stability_events
         ├── GeofenceEvents
         └── invalidateCache
         │
         ▼
[Informe org-vehicles-incidents]
         │
         ▼
queryStabilityAggregation + querySpeedDurationMethodG
         │
         ▼
[JSON / PDF] ──► Frontend ReportesUnificadosPage
```

---

## 8. Puntos de atención y recomendaciones

### 8.1 Filtros de ingesta

- Los archivos con secuencia `_YYYYMMDD_N.txt` se ignoran. Si se quieren procesar, habría que ajustar el patrón.
- Los archivos CAN se excluyen de la ingesta automática; se asume otro flujo para CAN.

### 8.2 Grupo obligatorio

- Si falta GPS, ESTABILIDAD o ROTATIVO, el grupo no se procesa. Los jobs quedan PENDING.
- Revisar si en algún caso se debe permitir procesar con menos de 3 archivos.

### 8.3 Informe: filtro por severidad

- Actualmente se cuentan **todos** los eventos de estabilidad.
- Si se desea priorizar GRAVE/MODERADA, habría que añadir `AND se.severity IN ('GRAVE','MODERADA')` (o similar) en `queryStabilityAggregation`.

### 8.4 Fechas en el informe

- El filtro usa `se.timestamp`, no la fecha de la sesión.
- Un evento con `timestamp` fuera del rango de la sesión no se incluiría si se filtrara por sesión; con `se.timestamp` sí se incluye si cae en el rango.

### 8.5 Duplicados de sesión

- La lógica de `existingSessionsAll` y rechazo de grupos puede dejar jobs PENDING si hay sesiones previas.
- Revisar la política deseada: ¿reprocesar siempre, nunca, o solo cuando falten métricas?

---

## 9. Archivos clave

| Archivo | Rol |
|---------|-----|
| `backend/src/services/IngestionService.ts` | Ingesta, escaneo, jobs, procesamiento |
| `backend/src/services/upload/UnifiedFileProcessorV2.ts` | Procesamiento de archivos y creación de sesiones |
| `backend/src/services/upload/UploadPostProcessor.ts` | Post-proceso: EventDetectorWithGPS, segmentos |
| `backend/src/services/EventDetectorWithGPS.ts` | Detección de eventos de estabilidad |
| `backend/src/services/OrgVehiclesIncidentsReportService.ts` | Informe organizacional |
| `backend/src/routes/ingestion.ts` | API de ingesta |
| `backend/src/routes/reports.ts` | Endpoints del informe |
| `backend/src/cron/index.ts` | Cron de escaneo cada 6 h |
| `backend/src/utils/dateFormatters.ts` | parseDateRangeForFilter |
| `backend/src/config/paths.ts` | getIngestionDataFolder, getDatosDobackPath |
| `frontend/src/pages/ReportesUnificadosPage.tsx` | UI del informe |
| `frontend/src/config/api.ts` | URLs de API |

---

*Documento generado en la revisión del flujo ingesta → informe organizacional (2026-03-11).*
