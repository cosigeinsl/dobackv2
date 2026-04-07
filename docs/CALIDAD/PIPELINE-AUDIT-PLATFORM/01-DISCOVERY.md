# Pipeline Audit Platform — Fase 1: Discovery

**Fecha:** 2026-04-07
**Autor:** Análisis arquitectónico inicial
**Scope:** Inventario del sistema de tracking, ingesta, procesamiento e incidencias existente
**Principio:** No reinventar lo que ya existe. Mapear primero, decidir después.

---

## TL;DR — La verdad incómoda

> El sistema tiene **TODO** el código que hace falta para una plataforma de auditoría end-to-end. **Pero las piezas no están conectadas entre sí.**

- Hay **10 modelos Prisma** dedicados a tracking/audit. Varios están vacíos en producción (dead schema).
- Hay **2 servicios enteros** (`ProcessingTrackingService`, `DailyProcessingService`) con controllers y rutas montadas. **Ninguno se invoca desde el pipeline real.**
- Hay un **endpoint público** `/api/processing-tracking/*` con 6 sub-rutas funcionando. **Cero consumidores en frontend.**
- Hay **3 páginas frontend** dedicadas a ingestion. Una es **stub vacío** (placeholder de 34 líneas), las otras dos consumen `/api/dashboard/vehicles` (genérico), no el endpoint específico de tracking.
- El pipeline real (`UnifiedFileProcessorV2.ts`, 1336 líneas) hace logging manual con `logger.info` y nunca registra estados estructurados.

**Conclusión Fase 1:** No hay que diseñar nada nuevo. Hay que **reconectar** lo que ya está construido y **podar** lo duplicado.

---

## 1. Flujo real del pipeline (reconstruido desde código)

```
┌──────────────┐    ┌─────────────────────────────┐    ┌────────────────────┐
│ Archivo .csv │───►│ IngestionService            │───►│ UnifiedFileProcessorV2│
│ (subida API/ │    │ backend/src/services/       │    │ backend/src/services/  │
│  upload web/ │    │   IngestionService.ts (946) │    │   upload/              │
│  cron)       │    │                             │    │   UnifiedFileProcessor │
└──────────────┘    └─────────────────────────────┘    │   V2.ts (1336)         │
                                                       └────────────────────┘
                                                                  │
                                                                  ▼
        ┌─────────────────────────────────────────────────────────┐
        │   SessionDetector / SessionDetectorV2                   │
        │   TemporalCorrelator                                    │
        │   SessionValidator                                      │
        │   ProcessorDataPersistence                              │
        │   parsers/RobustGPSParser, RobustStabilityParser, ...   │
        └─────────────────────────────────────────────────────────┘
                                  │
                                  ▼
        ┌─────────────────────────────────────────────────────────┐
        │   Prisma → BD (PostgreSQL + PostGIS)                    │
        │     Session, GpsMeasurement, StabilityMeasurement,      │
        │     CanMeasurement, RotativoMeasurement,                │
        │     stability_events, AdvancedVehicleKPI                │
        └─────────────────────────────────────────────────────────┘
                                  │
                                  ▼
        ┌─────────────────────────────────────────────────────────┐
        │   API REST (Express)                                    │
        │     /api/dashboard, /api/sessions, /api/vehicles, ...   │
        └─────────────────────────────────────────────────────────┘
                                  │
                                  ▼
        ┌─────────────────────────────────────────────────────────┐
        │   Frontend (React)                                      │
        │     pages/Dashboard, pages/IngestionDashboardRefactored │
        │     pages/SessionDetail, pages/UnifiedTelemetria, ...   │
        └─────────────────────────────────────────────────────────┘
```

### Lo que falta en este flujo

Cada flecha del diagrama anterior es un **agujero de trazabilidad**. No hay registro estructurado de:

- Cuándo entró el archivo (solo `ArchivoSubido.fechaSubida`, sin estado de pipeline).
- Qué parser corrió, con qué versión, qué validó, qué descartó.
- En qué punto exacto falló si falló.
- Cuántas líneas se descartaron y por qué.
- Si la sesión llegó a generar KPIs y si los KPIs coinciden con lo que se ve en frontend.

---

## 2. Inventario de módulos existentes

### 2.1 Modelos Prisma de tracking/audit (10 modelos)

| # | Modelo | Líneas | ¿Quién escribe? | Estado |
|---|--------|--------|-----------------|--------|
| 1 | `ArchivoSubido` | 88 | `IngestionService`, `AlertService` | 🟡 **Parcial** — guarda subida y métricas básicas (líneas válidas/inválidas, problemas), pero no hay estado de pipeline ni timeline |
| 2 | `IngestionJob` | 575 | `IngestionService` (vía cola) | 🟡 **Parcial** — registra cola con `PENDING/PROCESSING/COMPLETED`, pero no granularidad por fase |
| 3 | `ProcessingEvent` | 916 | `ProcessingTrackingService` (servicio abandonado) | 🔴 **DEAD en producción** — modelo perfecto para tracking, servicio existe, pero **el pipeline real nunca lo invoca** |
| 4 | `ProcessingLog` | 940 | `PostProcessingValidator.createProcessingLog()` | 🔴 **DEAD code** — la función existe pero `rg "createProcessingLog"` solo encuentra la definición. Cero callers. |
| 5 | `ProcessingReport` | 970 | Nadie escribe directamente | 🔴 **DEAD** — sin writers en `backend/src/` |
| 6 | `SessionProcessingReport` | 1328 | Nadie | 🔴 **DEAD en schema** — modelo bonito, sin escrituras |
| 7 | `DailyProcessingReport` | 132 | `DailyProcessingService` (cron 2 AM) | 🟡 **Probablemente inactivo** — el servicio NO se inicializa en `index.ts`/`app.ts`, hay un script aparte `init-daily-processing.ts`. Si nadie lo arranca, no genera reports. |
| 8 | `DataQualityMetrics` | 150 | Solo cuando `config.generateQualityMetrics === true` | 🟡 **Parcial** — generación opcional. Audit T4-04 ya marcó esto como HIGH. |
| 9 | `AuditLog` | 225 | `AuditService` (general) | 🟢 **Activo** — auditoría de acciones de usuario |
| 10 | `LogAuditoria` | 604 | Varios servicios legacy | 🟡 **Duplicado de AuditLog** — nombres distintos, columnas similares, decir cuál sobrevive |

**Verdad incómoda:** de 10 modelos, **4 están muertos en producción** (`ProcessingEvent`, `ProcessingLog`, `ProcessingReport`, `SessionProcessingReport`) y **2 están duplicados** (`AuditLog` ↔ `LogAuditoria`, `DailyProcessingReport` ↔ los `Processing*Report` huérfanos).

### 2.2 Servicios

| Servicio | Archivo | LOC | ¿Vivo? | Función |
|----------|---------|-----|--------|---------|
| `IngestionService` | `services/IngestionService.ts` | 946 | 🟢 Sí | Recibe archivos, los encola en `IngestionJob`, los pasa al processor |
| `UnifiedFileProcessorV2` | `services/upload/UnifiedFileProcessorV2.ts` | 1336 | 🟢 Sí (núcleo) | Orquesta parsing, validación, detección sesiones, persistencia |
| `SessionDetector` / `SessionDetectorV2` | `services/upload/SessionDetector.ts` | — | 🟢 Sí | Detecta cortes de sesión por tiempo/ignición |
| `TemporalCorrelator` | `services/upload/TemporalCorrelator.ts` | — | 🟢 Sí | Correlaciona timestamps GPS↔Estabilidad↔CAN |
| `SessionValidator` | `services/upload/validators/SessionValidator.ts` | — | 🟢 Sí | Valida físicamente las sesiones detectadas |
| `ProcessorDataPersistence` | `services/upload/ProcessorDataPersistence.ts` | — | 🟢 Sí | Escribe a Prisma |
| `PostProcessingValidator` | `services/upload/PostProcessingValidator.ts` | — | 🟡 Parcial | Tiene `createProcessingLog` huérfana + funciones de validación que sí se usan |
| `ProcessingTrackingService` | `services/ProcessingTrackingService.ts` | 720 | 🔴 **Abandonado** | API completa: `startProcessing`, `updateProgress`, `completeProcessing`, `failProcessing`, `getStatistics`, `getHealth`. **Ningún consumidor.** |
| `DailyProcessingService` | `services/DailyProcessingService.ts` | — | 🟡 No inicializado | Cron `0 2 * * *` para generar `DailyProcessingReport`. No se llama desde `index.ts`. |
| `ProcessingReportService` | `services/ProcessingReportService.ts` | — | ❓ Por verificar | Existe; uso real desconocido |
| `AuditService` | `services/AuditService.ts` | 125 | 🟢 Sí | Auditoría de acciones generales |
| `AuditTrailService` (en `harness/audit/`) | — | — | 🟢 Sí (training) | Auditoría específica del módulo training |
| `FileWatcherService` | `services/FileWatcherService.ts` | — | 🟢 Sí | Watcher de filesystem para subidas locales |

### 2.3 Controllers y rutas

| Endpoint | Controller | Estado |
|----------|------------|--------|
| `GET /api/processing-tracking/stats` | `ProcessingTrackingController.getProcessingStats` | 🔴 **API viva, datos vacíos** |
| `GET /api/processing-tracking/health` | `ProcessingTrackingController.getProcessingHealth` | 🔴 idem |
| `GET /api/processing-tracking/events` | `ProcessingTrackingController.getRecentEvents` | 🔴 idem |
| `GET /api/processing-tracking/files` | `ProcessingTrackingController.getProcessingFiles` | 🔴 idem |
| `POST /api/processing-tracking/files/:fileId/reprocess` | `ProcessingTrackingController.reprocessProcessingFileStub` | 🔴 **Stub** (sufijo `Stub` en el método) |
| `DELETE /api/processing-tracking/files/:fileId` | `ProcessingTrackingController.deleteProcessingFileStub` | 🔴 **Stub** idem |

**Estado:** rutas montadas en `routes/index.ts` línea 303, con `authenticate + requireOrg + unifiedCacheMiddleware`. Todo el plumbing existe. **El service que las alimenta nunca recibe eventos del pipeline.**

### 2.4 Frontend pages relacionadas

| Página | LOC | Estado | Endpoints que consume |
|--------|-----|--------|----------------------|
| `IngestionStatusPage.tsx` | 34 | 🔴 **STUB** — placeholder con texto fijo, sin lógica | (ninguno) |
| `IngestionDashboardRefactored.tsx` | 764 | 🟢 Real | `/api/dashboard/vehicles`, `/api/vehicles`, `/api/clean-all-sessions` |
| `DailyIngestionSummary.tsx` | 621 | 🟢 Real | (verificar — probablemente `/api/dashboard/*`) |
| `UploadData.tsx` | 592 | 🟢 Real | Endpoint de upload |
| `DebugDailyAnalysis.tsx` | — | ❓ Por verificar | — |
| `AdminOperationsPanel.tsx` | — | ❓ Por verificar | — |
| `UnifiedOperations.tsx` | — | ❓ Por verificar | — |

**Verdad incómoda:** `grep -l "processing-tracking" frontend/src/` retorna **CERO archivos**. Ninguna página del frontend conoce la existencia del endpoint de tracking. El backend expone, el frontend ignora.

---

## 3. Hallazgos vs problema declarado por el usuario

| Problema declarado | Causa raíz encontrada en el código |
|-------------------|-----------------------------------|
| "No sabemos exactamente dónde falla cada cosa" | `ProcessingTrackingService` existe con todos los métodos para registrar estados (`STARTED → PROCESSING → COMPLETED/FAILED`), pero el pipeline real no lo invoca. Solo hay `logger.info` disperso. |
| "Hay errores en datos brutos" | `DataQualityMetrics` solo se genera si `config.generateQualityMetrics === true`. Audit previo (T4-04) ya lo marcó como HIGH. |
| "Hay errores en transformaciones" | Sin validación de estructura previa al parse (audit T4-02). Los parsers son tolerantes pero silencian malformados. |
| "Hay posibles diferencias entre lo procesado y lo mostrado en la app" | No existe ninguna comparación expected vs actual en el código. No hay tabla `pipeline_comparisons`. Imposible detectar drift. |
| "Existen muchos módulos pero no están bien conectados" | Confirmado: 4 servicios de tracking abandonados, 6 modelos Prisma huérfanos, 1 página stub vacía, 0 conexiones frontend↔tracking endpoint. |
| "No hay visibilidad clara del flujo completo" | Confirmado por inventario. No hay timeline visualizable de un archivo. |

---

## 4. Mapa de huecos (gap analysis)

### 🔴 Lo que **falta** crear (mínimo)

1. **Conectar `ProcessingTrackingService` al pipeline real.** Insertar `startProcessing` / `updateProgress` / `completeProcessing` / `failProcessing` en cada paso de `UnifiedFileProcessorV2`. Esto solo requiere ~6-8 puntos de instrumentación. Esfuerzo audit-previo: **4h**.
2. **Tabla `PipelineRun` y `PipelineStep`** (o reusar `ProcessingEvent` + nuevo `PipelineStep`) que registre el viaje completo: ingesta → validación → parsing → detección → correlación → persistencia → KPIs.
3. **Tabla `ExpectedVsActualComparison`** para el caso de uso "vehículo de pruebas" (yo sé que hubo 4 incidencias, el sistema detecta 3).
4. **Endpoint `GET /api/pipeline/:fileId`** y `GET /api/pipeline/:vehicleId` que devuelva el viaje completo de un archivo.
5. **Página frontend `PipelineAuditDashboard`** que consuma el endpoint y muestre timeline + estado por fase.
6. **Reemplazar `IngestionStatusPage` stub** con la nueva vista de pipeline real.

### 🟡 Lo que hay que **reconectar/integrar** (no recrear)

1. **`ProcessingTrackingService`** → el code-bone está, falta el harness.
2. **`DailyProcessingService` + cron** → ya hace el job, falta inicializarlo en `index.ts`/`app.ts` para que el cron arranque solo.
3. **`createProcessingLog` en `PostProcessingValidator`** → función huérfana que calza con el nuevo flujo.
4. **`DataQualityMetrics`** → quitar la opción `config.generateQualityMetrics`, hacerla obligatoria (audit T4-04, 2h).
5. **`/api/processing-tracking/*`** → endpoint vivo, alimentarlo con el flujo real.
6. **Frontend pages reales (`IngestionDashboardRefactored`, `DailyIngestionSummary`)** → pueden absorber componentes nuevos del pipeline audit, no hay que tirar nada.

### 🗑️ Lo que hay que **eliminar** (deuda)

1. **`SessionProcessingReport`** modelo Prisma — 0 escrituras, 0 lectores, dead schema.
2. **`ProcessingReport`** modelo Prisma — sin writers, decidir si se reusa o se borra.
3. **`LogAuditoria`** vs **`AuditLog`** — decidir cuál es el canónico, deprecar el otro.
4. **`IngestionStatusPage.tsx`** stub vacío — reemplazar con el dashboard real.
5. **Sufijos `Stub` en `ProcessingTrackingController`** (`reprocessProcessingFileStub`, `deleteProcessingFileStub`) — implementar o eliminar las rutas.

---

## 5. Riesgos arquitectónicos del sistema actual

| # | Riesgo | Severidad | Origen |
|---|--------|-----------|--------|
| R1 | Sin rollback ni reproceso atómico de un archivo | 🔴 Alto | El pipeline no registra checkpoints, hay que recargar el archivo entero |
| R2 | Sin idempotencia garantizada en reproceso | 🔴 Alto | `IngestionJob` tiene `fileHash` único pero el procesamiento puede crear sesiones duplicadas si se ejecuta dos veces |
| R3 | Audit log fragmentado en 10 tablas | 🟡 Medio | Confusión sobre cuál usar; agregaciones imposibles |
| R4 | Frontend ciego al estado real del backend | 🟡 Medio | Endpoint existe, frontend lo ignora |
| R5 | Cron de daily report posiblemente sin arrancar | 🟡 Medio | `DailyProcessingService` no se inicializa en boot |
| R6 | Multi-tenant leak en queries de tracking | 🔴 Crítico | Audit T4-03 ya lo marcó como CRITICAL — algunas queries de servicios no filtran por `organizationId` |

---

## 6. Decisiones que necesitamos tomar (antes de implementar nada)

1. **¿Sobre qué modelo Prisma construir el pipeline tracking?**
   - Opción A: reusar `ProcessingEvent` (modelo perfecto, ya existe, schema limpio).
   - Opción B: crear `PipelineRun` + `PipelineStep` nuevos (más granular, más trabajo).
   - **Recomendación:** **Opción A + 1 modelo nuevo `PipelineStep`** que referencie a `ProcessingEvent`. Reusa lo que hay, agrega lo que falta.

2. **¿Mantener `LogAuditoria` o `AuditLog`?**
   - **Recomendación:** consolidar en `AuditLog` (más reciente, más usado), migrar `LogAuditoria` y deprecar.

3. **¿Borrar los modelos huérfanos?**
   - `SessionProcessingReport`, `ProcessingReport` → **sí, borrar**.
   - `ProcessingLog` → **decidir**: si se reusa para registrar logs por sesión post-validación, mantener; si no, borrar.

4. **¿El comparison expected-vs-actual va en BD o en filesystem?**
   - **Recomendación:** BD (`ExpectedVsActualComparison`), un registro por sesión, vinculado a `Session.id` y `Vehicle.id`.

5. **¿Reemplazar `IngestionStatusPage` stub o crear página nueva?**
   - **Recomendación:** **reemplazar** la stub. Misma ruta, contenido nuevo. No multiplicar paths.

---

## 7. Próximos pasos (qué hacer antes de tocar código)

1. **Validar este discovery** con el usuario (corregir hallazgos errados).
2. **Decidir las 5 preguntas de la sección 6.**
3. **Generar `02-DESIGN.md`** con:
   - Modelo de datos final (qué queda, qué se borra, qué se crea).
   - Contrato de API (endpoints exactos del Pipeline Audit).
   - Wireframe de bajo detalle del Dashboard.
   - Checkpoints de instrumentación en `UnifiedFileProcessorV2`.
4. **Generar `03-TASKS.md`** con tareas atómicas en orden de dependencias.
5. **Ejecutar Sprint 1** — instrumentación pipeline + endpoint vivo + dashboard mínimo.

---

## 8. Lo que NO se va a hacer en este proyecto

Para evitar scope creep:

- ❌ No se va a refactorizar `UnifiedFileProcessorV2` (1336 líneas) más allá de añadir hooks de tracking.
- ❌ No se van a tocar parsers ni la lógica de cálculo de KPIs.
- ❌ No se va a migrar el módulo de training (tiene su propio audit trail).
- ❌ No se va a tocar el módulo de incidencias (`stability_events`) salvo para leerlo desde el dashboard.

**Foco único:** **trazabilidad** del viaje de un archivo, **visibilidad** de su estado, **comparación** expected vs actual.

---

## Apéndice A — Comandos para reproducir el discovery

```bash
# Modelos Prisma de tracking
rg -n "^model.*Processing|^model.*Pipeline|^model.*Audit|^model.*Tracking" prisma/schema.prisma

# Servicios de tracking
fd -e ts -t f "ProcessingTracking|UnifiedFileProcessor|IngestionService|FileWatcher|DataQuality" backend/src/

# Verificar dead service: ProcessingTrackingService no se importa desde el pipeline
rg "ProcessingTrackingService|processingTrackingService" backend/src/services/upload/UnifiedFileProcessorV2.ts backend/src/services/IngestionService.ts

# Verificar dead function: createProcessingLog
rg -l "createProcessingLog" backend/src/

# Endpoint montado
rg -n "processing-tracking" backend/src/routes/index.ts

# Frontend ignora el endpoint
rg -l "processing-tracking|processingTracking" frontend/src/
```
