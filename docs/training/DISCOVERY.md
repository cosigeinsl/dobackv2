# DobackSoft Training Module — DISCOVERY

**Gate obligatorio**: Este documento debe estar completo antes de implementar PR2 en adelante. Contiene paths reales, hook points, y evidencia verificada en el repo.

**Documentación completa**: Ver [README.md](./README.md) para índice de archivos (ARCHITECTURE, API, DATA_MODEL, PIPELINE_HOOK, QA_STAGING, DEPLOYMENT).

---

## 1. Estructura del Repo

### Backend
- **Entry point**: `backend/src/index.ts` → crea HTTP server, WebSocket, cron jobs, escucha puerto 9998
- **App setup**: `backend/src/app.ts` — Express con middleware, rutas bajo `/api`
- **Router principal**: `backend/src/routes/index.ts` — registra todos los módulos con `router.use('/path', routeModule)`
- **Logger**: `backend/src/utils/logger.ts` (Winston) — `logger.info`, `logger.error`, `logger.warn`, `logger.debug`

### Frontend
- **Router**: `frontend/src/routes.tsx` — React Router con `Routes`, `ProtectedRoute`, `MainLayout`
- **API config**: `frontend/src/config/api.ts` — `getApiBaseUrl()` devuelve `VITE_API_URL` o `http://localhost:9998` en dev
- **Auth principal**: `frontend/src/contexts/AuthContext.tsx` — localStorage keys `auth_token`, `refresh_token`, `auth_user`

### Prisma
- **Schema**: `prisma/schema.prisma`
- **Session model**: líneas 999-1060 — campos `type: SessionType`, `trainingMetadata: Json?`, `organizationId`, `status: SessionStatus`
- **SessionType enum**: ya incluye `TRAINING` (línea 2017)

---

## 2. Pipeline Hook — Punto Exacto

### Ubicación
- **Archivo**: `backend/src/services/IngestionService.ts`
- **Función**: `processGroup` (async, línea ~823)
- **Bloque crítico**: líneas 984-1042 — donde se verifica `existingSession` y se rechazan archivos tardíos

### Flujo actual (líneas 984-1042)
1. Query `existingSession` con `vehicleId` + `createdAt` en rango [dateFormatted 00:00, 23:59]
2. Si `existingSession` existe → rechaza archivos, marca jobs COMPLETED con `sessionIds: [existingSession.id]`, llama `IngestionHistoryService.logError`, **return**
3. Si no existe → continúa con `procesarArchivos` y post-procesamiento

### Variables disponibles en el bloque
- `existingSession`: `{ id, createdAt }` — **actualmente solo estos campos**. Para training hay que extender el `select` a: `id`, `createdAt`, `type`, `trainingRouteId`, `trainingStatus`, `organizationId`, `startTime`
- `dateFormatted`: `YYYY-MM-DD` — viene de `this.formatParsedDate(parsed.date)` (línea 852)
- `vehicleId`: ID del vehículo desde el nombre del archivo
- `firstJob.organizationId`: org del grupo
- `jobsToProcess`: array de jobs del grupo

### Código de cierre de jobs (rechazo actual, líneas 1014-1024)
```typescript
await prisma.ingestionJob.updateMany({
    where: { id: { in: jobsToProcess.map(j => j.id) } },
    data: {
        status: 'COMPLETED',
        completedAt: new Date(),
        sessionIds: [existingSession.id],
        updatedAt: new Date()
    }
});
```

**Nota**: El flujo normal de éxito (líneas 1324-1333) no incluye `updatedAt`. El rechazo sí. Para `closeJobsOfficial` training usar exactamente el mismo `data` que el flujo normal exitoso (líneas 1324-1333):
```typescript
data: {
    status: 'COMPLETED',
    completedAt: new Date(),
    sessionIds: processingResult.sessionIds  // o [existingSession.id] para training
}
```

### IngestionHistoryService.logProcessOperation
- **Archivo**: `backend/src/services/IngestionHistoryService.ts` líneas 98-125
- **Firma**: `logProcessOperation(organizationId, vehicleId, date, files, sessionsCreated, errors, processingTime, status)`
- **Parámetros para training branch**:
  - `organizationId`: `firstJob.organizationId`
  - `vehicleId`: `vehicle.id` (del vehicle obtenido)
  - `date`: `new Date(\`${dateFormatted}T00:00:00.000Z\`)`
  - `files`: `jobsToProcess.map(job => ({ fileName, filePath, type, size }))`
  - `sessionsCreated`: `[existingSession.id]`
  - `errors`: `[]`
  - `processingTime`: `0` o tiempo real si se procesó
  - `status`: `'COMPLETED'`

---

## 3. Canary Check — Tabla 3 (evidencia)

### Tablas que escribe el pipeline

| Tabla | Cuándo se escribe | Evidencia |
|-------|-------------------|-----------|
| `stability_events` | UploadPostProcessor (EventDetectorWithGPS) | Puede ser 0 si ruta tranquila |
| `speed_violations` | UploadPostProcessor | Puede ser 0 si no hay excesos |
| `GpsMeasurement` | UnifiedFileProcessorV2.guardarSesion() | **Siempre** si hay datos GPS del dispositivo |

### Evidencia GpsMeasurement
- **Archivo**: `backend/src/services/upload/UnifiedFileProcessorV2.ts` línea 1501
- **Código**: `await tx.gpsMeasurement.createMany({ data, skipDuplicates: true });`
- **Contexto**: Dentro de la transacción que crea la Session, se insertan los puntos GPS parseados. Si el dispositivo grabó datos GPS, hay al menos 1 fila.
- **Limitación**: Para sesiones training pre-creadas sin datos GPS aún, el pipeline procesará los archivos y los insertará en la sesión existente. En ese caso, `GpsMeasurement` se poblará cuando el procesador procese los archivos (el flujo training usa la sesión existente como target; el procesador necesita ser modificado para insertar en sesión existente en vez de crear nueva).

### Conclusión canary-3
**Usar `GpsMeasurement`** como tercera tabla del canary. Si `prisma.gpsMeasurement.count({ where: { sessionId } }) > 0`, la sesión ya tiene datos procesados del dispositivo. Fallback documentado: `Session.matcheddistance IS NOT NULL` (UploadPostProcessor actualiza esto en línea 469 si hay >1 GPS point).

---

## 4. Upload Date (date-window validation)

- **Origen**: `dateFormatted = this.formatParsedDate(parsed.date)` (línea 852)
- **Formato**: `YYYY-MM-DD`
- **parseado desde**: nombre del archivo del job (ej. `20250115_...`)
- **Disponible en**: `dateFormatted` dentro de `processGroup` antes del bloque existingSession
- **Validación**: `sessionDate = existingSession.startTime.toISOString().slice(0, 10)` debe coincidir con `dateFormatted` para que el upload corresponda al mismo día que la sesión training.

---

## 5. Rutas URL de Visualizadores

| Componente | Ruta URL | Parámetro |
|------------|----------|-----------|
| Visor | `/formacion/visor` | `?session=<sessionId>` (query param `session`) |
| Comparador | `/formacion/comparador` | `?sessionIdA=<id1>&sessionIdB=<id2>` |
| Session Simple | No tiene ruta directa | Embebido en dashboard |

---

## 6. Speed Metrics — Query por sessionId

- **Servicio actual**: `VehicleReportFichaService` (o equivalente) — `querySpeedDurationAggregation(vehicleIds, dateRange)` devuelve `total_duration_seconds` calculado con SQL (ventanas de episodios).
- **No está en exq**: `VehicleReportFichaService` no existe en el worktree actual. Buscar en `backend/src/services/` por `querySpeedDurationAggregation` o `speed_violations` para localizar la query de duración.
- **Plan B**: Si no se encuentra, usar `speed_violations` count por `severity` y `speedIsApprox: true` hasta que se extraiga la lógica.

---

## 7. Riesgos Detectados

1. **existingSession select actual**: Solo devuelve `id`, `createdAt`. Hay que extender para incluir `type`, `trainingRouteId`, `trainingStatus`, `organizationId`, `startTime`.
2. **Flujo training vs creación**: El pipeline normal crea una Session nueva con `UnifiedFileProcessorV2.procesarArchivos`. Para training, la sesión ya existe. El flujo debe bifurcar: si es training session, procesar los archivos e insertar en la sesión existente. **Solución**: Extender `procesarArchivos` (o `guardarSesion`) para aceptar un parámetro opcional `existingSessionId`. Cuando se proporciona, el procesador debe insertar GPS/Stability/Rotativo en esa sesión en vez de crear una nueva. Alternativa: usar la misma lógica de parsing pero con un flujo de "merge into existing session" que evite crear duplicados.
3. **IngestionHistoryService**: El rechazo actual usa `logError`, no `logProcessOperation`. Para training branch exitoso (canary skip o postprocess OK), usar `logProcessOperation` con status COMPLETED para que el historial sea coherente (no "error" sino "procesado").

---

## 8. Resumen de Archivos Clave

| Propósito | Archivo |
|-----------|---------|
| Hook pipeline | `backend/src/services/IngestionService.ts` líneas 984-1042, 1324-1330, 1341-1355 |
| Post-procesador | `backend/src/services/upload/UploadPostProcessor.ts` |
| Creación sesión | `backend/src/services/upload/UnifiedFileProcessorV2.ts` (guardarSesion, createMany GpsMeasurement) |
| Historial | `backend/src/services/IngestionHistoryService.ts` |
| Schema Session | `prisma/schema.prisma` líneas 999-1060 |
| IngestionJob | `prisma/schema.prisma` líneas 538-565 — `sessionIds: String[]` |
| API config | `frontend/src/config/api.ts` |
| Rutas | `frontend/src/routes.tsx` |

---

*Documento generado como gate PR1. Verificar y actualizar antes de PR5 (pipeline hook).*
