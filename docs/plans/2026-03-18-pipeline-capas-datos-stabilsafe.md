# Pipeline y capas de datos — StabilSafe V3

**Estado:** borrador vivo (mini-sprint plan auditoría).  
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
| Eventos (upload) | `POST /api/upload/regenerate-all-events` | Handler en [upload.ts](../../backend/src/routes/upload.ts) | Eventos |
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

## 5. Próximos pasos

- [x] Transiciones `IngestionJob` documentadas (flujo principal `processPendingJobs` + reconciliación PENDING).
- [x] Flujos reprocess/regeneración documentados (tabla §3).
- [x] Matriz consumidor KPI viva: [MATRIZ-KPI-CONSUMIDORES-V3.md](../00-GENERAL/MATRIZ-KPI-CONSUMIDORES-V3.md) (completar filas “Revisar”).
- [ ] Consolidar una fila canónica por métrica crítica (Fase 3).
