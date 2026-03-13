# Proceso: Borrar todo y re-subir CMadrid (con logs y comparación)

**Objetivo:** Documentar el flujo completo para borrar los datos de CMadrid, re-subir desde archivos, y comparar estadísticas antes/después para identificar diferencias y causas (sesiones que no suben, archivos fallidos, procesos fallidos).

---

## 1. ANTES de borrar: Snapshot completo

Ejecutar el script de snapshot para guardar todas las estadísticas actuales:

```powershell
cd backend
npm run snapshot:cmadrid -- --output reports/snapshot-cmadrid-ANTES.json
```

O con ruta personalizada:

```powershell
npx ts-node --transpile-only scripts/snapshot-org-cmadrid.ts --output reports/snapshot-cmadrid-2026-03-11.json
```

**Qué incluye el snapshot:**
- Conteos: sesiones, vehículos, StabilityMeasurement, GpsMeasurement, RotativoMeasurement
- Eventos de estabilidad, violaciones, segmentos operacionales, GeofenceEvent, KPIs
- IngestionJob por status (PENDING, COMPLETED, FAILED, PROCESSING)
- IngestionJob por tipo (GPS, ESTABILIDAD, ROTATIVO)
- Eventos por severidad (GRAVE, MODERADA, LEVE)
- Estadísticas por vehículo
- Sesiones sin GPS
- Sesiones con GPS pero sin segmentos
- Sesiones sin matcheddistance
- Jobs PENDING/FAILED con errorMessage y errorDetails (por qué no sube una sesión)
- Detalle de 200 sesiones (GPS, eventos, violaciones, segmentos por sesión)
- Agrupación por fecha (últimos 90 días)

---

## 2. Configurar logs para la re-subida

### Para ingesta (scan + process)

Los logs del backend (logger) capturan automáticamente:
- Escaneo: archivos detectados, jobs creados
- Procesamiento: grupos completos, sesiones creadas, errores por archivo
- Post-procesamiento: UploadPostProcessor, violaciones, KPIs
- Errores: `errorMessage`, `errorDetails` (blockedReason, completedReason, skippedReason, INCOMPLETE_GROUP)

### Para regeneración (si usas "Regenerar todo servidor")

En `backend/.env`:

```
REGENERATION_VERBOSE=1
REGENERATION_LOG_FILE=logs/regeneration.log
```

---

## 3. Borrar datos de CMadrid

**Opciones según alcance:**

### 3.1 Solo datos derivados (sin tocar sesiones crudas)

Usar "Regenerar todo servidor" con `fromDate` muy antigua o ejecutar scripts de regeneración. No borra sesiones ni mediciones.

### 3.2 Borrar todo (sesiones + mediciones + derivados)

Requiere script o SQL que elimine en orden (respetando FKs):
- speed_violations, stability_events, operational_state_segments, GeofenceEvent
- AdvancedVehicleKPI
- GpsMeasurement, StabilityMeasurement, RotativoMeasurement
- IngestionJob
- Session

O usar el endpoint de eliminación por vehículo si existe, o script ad-hoc.

---

## 4. Re-subida

1. **Colocar archivos** en la carpeta de ingesta (ej. `data/datosDoback/CMadrid/` por vehículo)
2. **Escanear:** `POST /api/ingestion/scan` (con organizationIds de CMadrid)
3. **Procesar:** `POST /api/ingestion/process` (o esperar al cron cada 6h)
4. **Revisar logs** del backend para:
   - Grupos aplazados (falta GPS/ESTABILIDAD/ROTATIVO)
   - Sesiones omitidas (duplicados, sesión ya existe)
   - Errores de parseo por archivo
   - Fallos en post-procesamiento (UploadPostProcessor, violaciones, KPIs)

---

## 5. DESPUÉS de re-subir: Snapshot de comparación

```powershell
npm run snapshot:cmadrid -- --output reports/snapshot-cmadrid-DESPUES.json
```

---

## 6. Comparar snapshots

```powershell
npm run compare:snapshots -- reports/snapshot-cmadrid-ANTES.json reports/snapshot-cmadrid-DESPUES.json
```

O comparar manualmente los dos JSON:

```powershell
# Comparar summary
# ANTES: reports/snapshot-cmadrid-ANTES.json
# DESPUÉS: reports/snapshot-cmadrid-DESPUES.json
```

**Campos clave a comparar:**
- `summary.sessions`, `summary.stabilityMeasurements`, `summary.gpsMeasurements`
- `summary.stabilityEvents`, `summary.speedViolations`, `summary.operationalSegments`
- `summary.ingestionJobs` vs jobs por status
- `anomalies`: qué anomalías desaparecieron o aparecieron
- `failedJobsDetail`: qué jobs fallaban antes y si siguen fallando
- `byVehicle`: diferencias por vehículo
- `sessionDetails`: sesiones que tenían GPS/segmentos y ahora no (o viceversa)

---

## 7. Dónde encontrar por qué falla algo

| Problema | Dónde buscar |
|----------|---------------|
| Sesión no se crea | IngestionJob.status=FAILED, errorMessage, errorDetails |
| Grupo no se procesa | IngestionJob.errorDetails.blockedReason = "INCOMPLETE_GROUP" (falta GPS/ESTABILIDAD/ROTATIVO) |
| Archivo no detectado | Patrón de nombre, filtros de exclusión (CAN, AUTO, realtime) |
| Post-proceso falla | Logs: "Error en post-procesamiento", "UploadPostProcessor failed" |
| Sesión sin eventos | EventDetectorWithGPS: minSamples, filtros geográficos, correlación GPS |
| Sesión sin violaciones | Sesión sin GPS, o SpeedViolationPostProcessor |
| Sesión sin segmentos | Sin GPS o sin RotativoMeasurement |

---

## 8. Referencias

- Snapshot script: `backend/scripts/snapshot-org-cmadrid.ts`
- Auditoría regenerar: `docs/AUDITORIA/AUDITORIA_REGENERAR_TODO_SERVIDOR.md`
- Flujo ingesta: `docs/AUDITORIA/REVISION_EXHAUSTIVA_FLUJO_INGESTA_INFORME.md`
