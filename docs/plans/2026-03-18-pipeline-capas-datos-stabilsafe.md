# Pipeline y capas de datos — StabilSafe V3

**Estado:** v1.1 — mini-sprint pipeline (estados + capas + logs + huecos) cerrado en documentación; ejecutable Fase 0/3 sigue en cola.  
**Invariantes de dominio (SSOT):** [SSOT-INVARIANTES-DOMINIO-V3.md](../00-GENERAL/SSOT-INVARIANTES-DOMINIO-V3.md).  
**Python (decisión formal):** [ESTRATEGIA-PYTHON-SUBSISTEMA-V3.md](../00-GENERAL/ESTRATEGIA-PYTHON-SUBSISTEMA-V3.md).  
**Código relacionado Fase 0 (2026-03-18):** rutas Python resueltas con `getBackendRoot()` + `getPythonExecutable()`; imagen `Dockerfile.prod` incluye Python, `cantools`, `data/`, `legacy-python/`, `agrupar_sesiones.py`.

---

## 1. Estados — IngestionJob (`IngestionJobStatus`)

**Implementación principal:** `IngestionService.processPendingJobs` ([IngestionService.ts](../../backend/src/services/IngestionService.ts)).

| Transición | Cuándo |
| ---------- | ------ |
| (create) → **PENDING** | Scan/cola (`scanAndEnqueue`, creación de job) |
| **PENDING** → **PROCESSING** | Grupo vehículo+fecha completo (sin CAN en cola); `updateMany` con `startedAt`, `processedBy` |
| **PROCESSING** → **COMPLETED** | Varios caminos tras `UnifiedFileProcessorV2` / sesión creada (múltiples `updateMany` a COMPLETED con `sessionIds`) |
| **PROCESSING** → **FAILED** | `catch` del grupo: `errorMessage`, `errorDetails` (stack) |
| **PENDING** → **COMPLETED** | `fixPendingJobsInCompletedGroups`: reconciliación si el grupo ya tiene ≥2 COMPLETED |

**Riesgos documentados:**

- Jobs en **PROCESSING** si el proceso muere (SIGKILL, OOM) sin pasar por el `catch` → quedan colgados hasta intervención manual o job de limpieza.
- Concurrencia: varios workers con el mismo `processPendingJobs` podrían teóricamente tomar el mismo PENDING; el agrupamiento mitiga pero no sustituye locking explícito.

**Unicidad:** `(fileHash, organizationId)`.

---

## 2. Cola de informes (BullMQ)

- Cola `reports`; worker: `backend/src/workers/reportWorker.ts`.
- Estados gestionados por BullMQ (waiting, active, completed, failed). No duplicar en Prisma salvo tabla `Report` con `status`.
- **Riesgo:** fallo silencioso si Redis cae; health ya marca degraded.

---

## 3. Reprocess / regeneración

**Lock en memoria:** `acquireRegenerationLock(orgId)` / `isRegenerationInProgress` ([regenerationLock.ts](../../backend/src/utils/regenerationLock.ts)). Mientras una org tiene lock, la ingesta **omite** grupos de esa org (`IngestionService`). **Nota:** el lock es por proceso Node (no distribuido entre réplicas).

| Entrada | Ruta / acción | Qué hace | Estados persistidos |
| ------- | ------------- | -------- | --------------------- |
| Regeneración amplia org | `POST /api/ingestion/regenerate-all` | `runRegeneration` → encadena scripts Node en `dist` (KPIs, violaciones, etc.) | Tablas derivadas según scripts |
| Solo eventos estabilidad | `POST /api/ingestion/regenerate-events` | Regeneración de eventos (mismo lock) | `stability_events` / relacionadas |
| Eventos (admin batch) | `POST /api/admin/regenerate-all-events` | Handler en [uploadOps.ts](../../backend/src/routes/uploadOps.ts) (montado vía [admin.ts](../../backend/src/routes/admin.ts)) | Eventos |
| Segmentos operacionales | `POST /api/reprocess/segments` | Borra `operational_state_segments` por org y recalcula con `calcularYGuardarSegmentos` | Segmentos |
| Sesión formación | `POST /api/training/admin/sessions/:id/reprocess` | Admin training | Según controlador training |

**Orquestación:** [run-regeneration.ts](../../backend/src/scripts/run-regeneration.ts) usa `spawn('node', [script, ...])` sobre `dist/src/scripts` o `dist/scripts`.

---

## 4. Capas de datos (modelo mental)

| Capa | Ejemplos en sistema |
| ---- | ------------------- |
| Fuente | Archivos en disco (ESTABILIDAD, GPS, CAN txt), `ArchivoSubido` / metadatos de subida |
| Normalizado | `Session`, `GpsMeasurement`, `StabilityMeasurement`, `CanMeasurement`, `RotativoMeasurement` |
| Eventos | `stability_events`, `Event`, geofence events |
| Agregados KPI | `AdvancedVehicleKPI`, `VehicleKPI`, `daily_kpi`, `ParkKPI` |
| Snapshot informe | PDF generado, `InformeGenerado`, adjuntos de reporte programado |

Al **recalcular**, definir qué capas se borran/reescriben y cuál es la fuente de verdad (ver plan unificado §3.6).

### 4.1 Sesión sin GPS, sin CAN o con ficheros faltantes

| Situación | Comportamiento esperado (producto) |
| --------- | ---------------------------------- |
| Sin GPS | Sesión puede existir si hay otros streams; mapas y KPIs que dependen de GPS muestran baja calidad o vacío; `DataQualityMetrics` debe reflejarlo. |
| Sin CAN | Frecuente; sesión con estabilidad/GPS/rotativo; CAN opcional según flota. |
| Grupo vehículo+día incompleto | Jobs pueden permanecer **PENDING** hasta que lleguen el resto de tipos esperados (lógica `IngestionService`). |
| Archivo corrupto o sin ID | Error explícito en job o respuesta API; no crear sesión “fantasma” sin criterio documentado. |

Detalle normativo: [SSOT-INVARIANTES-DOMINIO-V3.md §3–5](../00-GENERAL/SSOT-INVARIANTES-DOMINIO-V3.md).

---

## 5. ProcessingLog (Prisma) vs `processing_log` (snake_case)

| Aspecto | **ProcessingLog** | **processing_log** |
| ------- | ----------------- | ------------------- |
| Escritura principal | Post-subida / validación: `PostProcessingValidator.createProcessingLog` | Geoprocesamiento: SQL en `RouteProcessorService` |
| Lectura en producto | `processing-stats.ts` (métricas agregadas) | Casi solo borrados en mantenimiento; no alimenta el mismo dashboard que `ProcessingLog` |
| Riesgo | Dos sitios de “log por sesión” → confusión soporte | Documentar en runbook qué flujo escribe en cuál |

**Regla práctica:** incidencias “post-upload / parser / mediciones” → **ProcessingLog**; matching rutas / versiones geoproceso → **processing_log**.

---

## 6. ProcessingEvent y FileState

- **ProcessingEvent** (`ProcessingStatus`: STARTED, PROCESSING, COMPLETED, FAILED, SKIPPED): eventos de pipeline por archivo/proceso; buscar `prisma.processingEvent` para escrituras.
- **FileState** (`processingStatus`, `decodedStatus` como string): valores dependen del código que actualiza; no hay enum Prisma único → al auditar, grep de literales en servicios de subida/procesado.

---

## 7. Huecos conocidos (frontend ↔ backend)

| Origen UI (referencia) | Estado (2026-03-18) |
| ---------------------- | --------------------- |
| `ProcessingTrackingDashboard.tsx` | **GET `/api/processing/files`** implementado (lista `ArchivoSubido` por `req.orgId`). **POST reprocess / DELETE** existen como rutas que responden **400** + `code` (`NOT_IMPLEMENTED`); UI usa `apiService` + toast. |
| `stabilityService.ts` | **POST `/api/stability/sessions/:id/regenerate-events`** implementado (regenera eventos de una sesión de la org). El cliente usa esta URL. |

**Pendiente opcional:** reproceso real por `fileId` (cola/ingesta) si producto lo exige; hoy es explícitamente no soportado en API de seguimiento.

---

## 8. Observabilidad pipeline

- **Ingestión:** `IngestionDashboard` + API ingestion; jobs con `errorDetails` / `blockedReason` (ver `ingestionJobReasons.ts`).
- **Stats post-proceso:** `GET` agregados sobre **ProcessingLog** (`processing-stats.ts`).
- **Informes:** cola BullMQ `reports`; si Redis caído, worker no consume (ver health degraded).

---

## 9. Glosario breve

| Término | Significado |
| ------- | ----------- |
| PENDING (IngestionJob) | Grupo vehículo+día esperando ficheros o turno de procesamiento |
| PROCESSING | Procesador unificado en curso para el grupo |
| Cola Redis (BullMQ) | Solo **informes PDF** en el diseño actual; ingesta **no** usa BullMQ |
| Regeneración | Recalcula derivados (KPI, eventos, segmentos); lock por org en memoria |

---

## 10. Próximos pasos

- [x] Transiciones `IngestionJob` documentadas (flujo principal `processPendingJobs` + reconciliación PENDING).
- [x] Flujos reprocess/regeneración documentados (tabla §3).
- [x] Matriz consumidor KPI viva: [MATRIZ-KPI-CONSUMIDORES-V3.md](../00-GENERAL/MATRIZ-KPI-CONSUMIDORES-V3.md) (completar filas “Revisar”).
- [x] **Mini-sprint doc:** ProcessingLog vs `processing_log`, ProcessingEvent/FileState, huecos API, observabilidad, glosario (§5–9).
- [ ] Cerrar huecos §7 (rutas reprocess) o alinear UI.
- [ ] Consolidar una fila canónica por métrica crítica (Fase 3).
