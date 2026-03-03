# Training Module — Pipeline Hook

## Ubicación

**Archivo**: `backend/src/services/IngestionService.ts`  
**Función**: `processGroup`  
**Bloque**: Tras obtener `existingSession` (vehicleId + date)

## Condición de entrada (training branch)

```typescript
const isTrainingSession =
  existingSession &&
  existingSession.type === 'TRAINING' &&
  existingSession.trainingRouteId != null &&
  existingSession.trainingStatus &&
  ['RUNNING', 'FINISHED', 'ERROR'].includes(existingSession.trainingStatus) &&
  existingSession.trainingStatus !== 'INVALIDATED' &&
  existingSession.trainingStatus !== 'PROCESSED';
```

## Guardrails (orden de ejecución)

1. **Org check**: `existingSession.organizationId === firstJob.organizationId`  
   Si no → log error, closeJobsOfficial, return.

2. **Canary check** (3 tablas):
   ```typescript
   alreadyHasMetrics =
     stability_events.count(sessionId) > 0 ||
     speed_violations.count(sessionId) > 0 ||
     gpsMeasurement.count(sessionId) > 0;
   ```

3. **Si alreadyHasMetrics**:
   - NO ejecutar `UploadPostProcessor.process()`
   - Si `trainingStatus === 'FINISHED'` → `setTrainingProcessed(sessionId)`
   - `closeJobsOfficial` + `logProcessOperation`
   - return

4. **Si !alreadyHasMetrics**:
   - `procesarArchivos(..., existingSessionId)` — merge en sesión existente
   - `UploadPostProcessor.process([sessionId])`
   - Si `trainingStatus === 'FINISHED'` → `setTrainingProcessed(sessionId)`
   - `closeJobsOfficial` + `logProcessOperation`
   - En catch → `setTrainingError(sessionId)` + closeJobsOfficial + logError

## setTrainingProcessed

```typescript
const r = await prisma.session.updateMany({
  where: {
    id: sessionId,
    type: 'TRAINING',
    trainingRouteId: { not: null },
    trainingStatus: 'FINISHED',
  },
  data: { trainingStatus: 'PROCESSED' },
});
if (r.count === 1) {
  await writeAuditLog({ action: 'SESSION_PROCESSED', sessionId });
}
```

**Regla**: Audit solo si `updateMany.count === 1` (evita duplicados por concurrencia).

## setTrainingError

```typescript
const r = await prisma.session.updateMany({
  where: {
    id: sessionId,
    type: 'TRAINING',
    trainingRouteId: { not: null },
    trainingStatus: { in: ['RUNNING', 'FINISHED', 'ERROR'] },
  },
  data: { trainingStatus: 'ERROR' },
});
if (r.count === 1) {
  await writeAuditLog({ action: 'SESSION_ERROR', sessionId });
}
```

## closeJobsOfficial

Copia 1:1 del flujo normal (líneas ~1324-1333):

```typescript
await prisma.ingestionJob.updateMany({
  where: { id: { in: jobsToProcess.map(j => j.id) } },
  data: {
    status: 'COMPLETED',
    completedAt: new Date(),
    sessionIds: [existingSession.id],
  },
});
await IngestionHistoryService.logProcessOperation(
  organizationId,
  vehicleId,
  date,
  files,
  [existingSession.id],
  [],
  processingTime,
  'COMPLETED'
);
```

**Nota**: `sessionIds` es `String[]` en Prisma. No incluir `updatedAt` si el flujo normal no lo hace.

## Merge en UnifiedFileProcessorV2

Cuando `existingSessionId` se pasa a `procesarArchivos`:

- `guardarSesion(..., mergeSessionId)` usa la sesión existente
- No crea nueva Session
- Inserta GPS, Stability, Rotativo en esa sesión
- Retorna `sessionIds: [existingSessionId]`

## Máquina de estados

| Desde | Hacia | Permitido |
|-------|-------|-----------|
| RUNNING | FINISHED | sí (alumno /finish) |
| RUNNING | RUNNING | sí (datos antes de /finish) |
| FINISHED | PROCESSED | sí (pipeline OK / canary skip) |
| FINISHED | ERROR | sí (pipeline catch) |
| ERROR | PROCESSED | sí (solo vía FINISHED → pipeline OK) |
| cualquiera | INVALIDATED | sí (instructor/admin) |
| INVALIDATED | cualquiera | **NO** |
| PROCESSED | cualquiera | **NO** |
| RUNNING | PROCESSED | **NO** |
