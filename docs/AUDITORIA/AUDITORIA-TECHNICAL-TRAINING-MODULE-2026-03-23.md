# Auditoría Técnica — Módulo Training (StabilSafe V3)

**Fecha:** 2026-03-23  
**Alcance:** Modelo de datos Prisma, migraciones, pipeline de ingesta, seeds, campos Session Training.  
**Referencias:** supabase-postgres-best-practices, AGENTS.md, prisma/schema.prisma.

---

## 1. Prisma — Modelo Training

### 1.1 Modelos y relaciones

| Modelo | PK | Relaciones FK | Observaciones |
|-------|----|----------------|---------------|
| **TrainingUser** | id UUID | organizationId→Organization, defaultVehicleId→Vehicle | `@@unique([organizationId, identifier])` correcto |
| **TrainingRfidCard** | id UUID | trainingUserId→TrainingUser | `uid` UNIQUE global (no por org) |
| **TrainingRoute** | id UUID | organizationId→Organization, vehicleId→Vehicle | `@@unique([organizationId, code])` |
| **TrainingKiosk** | id UUID | vehicleId→Vehicle, organizationId→Organization | `kioskCode` UNIQUE global |
| **TrainingAuditLog** | id UUID | organizationId→Organization?, actorTrainingUserId→TrainingUser?, sessionId→Session? | organizationId nullable (RFID_LOGIN_FAIL sin org) |
| **TrainingExamConfig** | id UUID | organizationId→Organization, trainingRouteId→TrainingRoute? | `@@unique([organizationId, trainingRouteId])` |

### 1.2 Índices existentes

**TrainingUser:** `organizationId`, `organizationId+role`, `defaultVehicleId` ✅  
**TrainingRfidCard:** `trainingUserId` ✅  
**TrainingRoute:** `organizationId`, `code`, `vehicleId` ✅  
**TrainingKiosk:** `organizationId`, `vehicleId` (idx_training_kiosk_vehicle), `active` ✅  
**TrainingAuditLog:** `action`, `sessionId`, `createdAt`, `organizationId`, `actorTrainingUserId` ✅  
**TrainingExamConfig:** `organizationId`, `trainingRouteId` ✅

### 1.3 Session — Campos Training

```prisma
// prisma/schema.prisma líneas 1042-1050
trainingMetadata           Json?
trainingRouteId            String?
trainingStudentId          String?
trainingStatus             TrainingStatus?
trainingInvalidatedAt      DateTime?
trainingInvalidatedById    String?
trainingInvalidationReason String?
trainingKioskCode          String?
```

**Índices Session Training:**
- `idx_session_training_route_student` (trainingRouteId, trainingStudentId)
- `idx_session_org_trainingstatus_starttime` (organizationId, trainingStatus, startTime DESC)
- `idx_session_org_student_starttime` (organizationId, trainingStudentId, startTime DESC)
- `idx_session_org_route_starttime` (organizationId, trainingRouteId, startTime DESC)
- `idx_session_training_metadata` (trainingMetadata) GIN

### 1.4 Hallazgos — Modelo Prisma

| Prioridad | Hallazgo | Archivo/Línea |
|-----------|----------|---------------|
| **Crítico** | `TrainingRfidCard.uid` es UNIQUE global. Si dos orgs usan el mismo UID físico, conflicto. Documentar si es intencional. | schema.prisma:909 |
| **Crítico** | `TrainingKiosk.kioskCode` UNIQUE global: un código no puede repetirse entre orgs. Verificar diseño multi-tenant. | schema.prisma:927 |
| **Recomendado** | `TrainingExamConfig`: `@@unique([organizationId, trainingRouteId])` con `trainingRouteId` nullable. En Postgres, varios registros con (orgId, NULL) son permitidos (NULL ≠ NULL). Si se quiere "un solo default por org", considerar partial unique o cambiar lógica. | schema.prisma:886 |
| **Opcional** | `maxStabilityLeve`: posible typo (¿`Leve` vs `Leve`?). Si es convención sin acentos en nombres de campo, documentar. | schema.prisma:875 |
| **Opcional** | `TrainingAuditLog.organizationId` nullable: correcto para RFID_LOGIN_FAIL. Backfill en migración 20260303180000 cubre filas existentes. | — |

---

## 2. Migraciones Training

### 2.1 Orden y contenido

| Migración | Descripción |
|-----------|-------------|
| `20260226000000_add_training_module` | Crea TrainingUser, TrainingRfidCard, TrainingRoute, TrainingAuditLog; añade columnas Session; enum TrainingStatus (sin UNASSIGNED) |
| `20260226100000_add_training_id_defaults` | DEFAULT gen_random_uuid() en ids |
| `20260226120000_drop_training_route_code_unique` | Elimina TrainingRoute_code_key (unique solo en code) |
| `20260226120000_training_route_org_routeurl_audit` | organizationId, routeUrl; unique (organizationId, code) |
| `20260226200000_training_kiosk` | Crea TrainingKiosk; trainingKioskCode en Session; nuevos valores enum TrainingAuditAction |
| `20260226200000_training_route_geometry` | geometry, kmzFileKey en TrainingRoute |
| `20260226200000_training_vehicle_unassigned` | UNASSIGNED en TrainingStatus; defaultVehicleId, vehicleId; SESSION_UNASSIGNED/ASSIGNED/AUTO_INVALIDATED |
| `20260227120000_training_exam_config` | Crea TrainingExamConfig |
| `20260227120000_training_production_indexes` | Índices compuestos Session y TrainingKiosk |
| `20260227130000_add_session_validated_enum` | SESSION_VALIDATED en TrainingAuditAction |
| `20260303180000_training_audit_org_exam_unique` | organizationId en TrainingAuditLog; unique (org, trainingRouteId) en TrainingExamConfig; updatedAt en varias tablas |
| `20260303160000_sync_production_schema` | speed_violations, TrainingKiosk/ExamConfig defaults, renombres conductor_* |

### 2.2 Consistencia con schema.prisma

- Schema actual incluye todos los modelos y enums creados en las migraciones.
- `trainingMetadata` y `idx_session_training_metadata` ya existen en `20260210000000_init`.
- Enums `TrainingAuditAction` y `TrainingStatus` alineados con schema.

### 2.3 Hallazgos — Migraciones

| Prioridad | Hallazgo | Detalle |
|-----------|----------|---------|
| **Recomendado** | Orden de migraciones: `20260226200000_*` son tres migraciones con el mismo prefijo. Prisma ordena por timestamp; si se aplican en orden correcto no hay problema, pero puede confundir. | 20260226200000_training_kiosk, _route_geometry, _vehicle_unassigned |
| **Opcional** | `20260303160000_sync_production_schema`: mezcla cambios training (defaults) con speed_violations y conductor_*. Migración de sincronización, no ideal para trazabilidad. | — |

---

## 3. Pipeline de ingesta

### 3.1 Flujo general

```
IngestionService.processPendingJobs (processGroup)
    │
    ├─► Grupo con sesión TRAINING existente (RUNNING/FINISHED/ERROR)
    │   └─► UnifiedFileProcessorV2.procesarArchivos(..., existingSessionId)
    │       └─► guardarSesion(..., mergeSessionId, config?.trainingMode)
    │           └─► Inserta en sesión existente (no crea nueva)
    │
    ├─► Grupo con vehículo en TrainingRoute (isVehicleInTraining)
    │   └─► Crear Session UNASSIGNED
    │   └─► procesarArchivos(..., unassignedSession.id)
    │       └─► Merge en sesión recién creada
    │
    └─► Grupo normal (sin training)
        └─► procesarArchivos(...) sin existingSessionId
```

### 3.2 Entradas al procesador

| Origen | existingSessionId | trainingMode |
|--------|-------------------|--------------|
| IngestionService (merge en sesión existente) | ✅ id sesión | no se pasa |
| IngestionService (UNASSIGNED nuevo) | ✅ unassignedSession.id | no se pasa |
| training/uploadController | — | `true` |
| upload-unified.ts | — | — |
| MassUploadController | — | — |
| upload.ts (legacy) | — | uploadConfig (puede tener trainingMode) |

### 3.3 Código crítico

**UnifiedFileProcessorV2.guardarSesion** (~líneas 1152–1600):
- Si `mergeSessionId`: usa sesión existente, inserte GPS/Stability/Rotativo en ella.
- Si `trainingMode` y no merge: crea Session con `type: TRAINING`, `trainingStatus: UNASSIGNED`, `source: TRAINING_UNASSIGNED`.
- Duplicados: si `trainingMode` y sesión duplicada, incluye `existing.id` en sessionIds para asignación posterior.

### 3.4 Hallazgos — Pipeline

| Prioridad | Hallazgo | Archivo/Línea |
|-----------|----------|---------------|
| **Crítico** | IngestionService SESSION_AUTO_INVALIDATED no setea `trainingInvalidatedAt` ni `trainingInvalidatedById`. InstructorController sí los setea en invalidación manual. Inconsistencia: sesiones auto-invalidadas tienen esos campos vacíos. | IngestionService.ts:1309–1314 vs instructorController.ts:220–223 |
| **Recomendado** | `validateSession` limpia `trainingInvalidationReason` pero no `trainingInvalidatedAt` ni `trainingInvalidatedById`. Queda inconsistencia si se revierte. | adminController.ts:173–176 |
| **Recomendado** | MassUploadController no pasa `trainingMode`. Subida masiva de archivos de formación crearía sesiones ROUTINE si no pasan por IngestionService. | MassUploadController.ts:101–106 |
| **Opcional** | IngestionService usa `config.training.timeToleranceMinutes` y `config.training.minDistanceMeters`. Verificar que existan en configuración y valores por defecto. | IngestionService.ts:978, 1287 |

---

## 4. Seeds

### 4.1 Archivos de seed

| Archivo | Uso |
|---------|-----|
| `backend/prisma/seed.ts` | Seed principal. Incluye Training: rutas R1–R20, instructor, admin, alumnos 167/102, RFID dummy, TrainingKiosk KIOSK_01, KIOSK_02. |
| `backend/prisma/seed-training.ts` | Seed específico Training. Rutas R1–R20, usuarios 1–4 (modo pruebas), legacy instructor/admin/102/167, RFID, Kiosk. Más completo que lo del seed principal. |
| `prisma/seed-training.ts` | Duplicado en raíz. Versión más simple (sin modo pruebas 1–4, sin KIOSK_02). Usa `console.log` en lugar de `logger`. |

### 4.2 Invocación

- `package.json` (raíz): `"seed": "ts-node backend/prisma/seed.ts"`
- `backend/package.json` prisma.seed: `"ts-node prisma/seed.ts"`
- **No hay invocación explícita de seed-training.ts** en scripts npm.

### 4.3 Hallazgos — Seeds

| Prioridad | Hallazgo | Detalle |
|-----------|----------|---------|
| **Crítico** | Tres seeds Training con contenido solapado y diferencias. Riesgo de divergencia y confusión. | backend/prisma/seed.ts, backend/prisma/seed-training.ts, prisma/seed-training.ts |
| **Recomendado** | `prisma/seed-training.ts` usa `console.log` en lugar de `logger`. Viola reglas del proyecto. | prisma/seed-training.ts:110–114 |
| ~~**Recomendado**~~ | Seed principal crea KIOSK_02; seed-training en backend no. | ✅ Corregido: seed-training.ts ahora crea KIOSK_02. |
| **Opcional** | Añadir script `npm run seed:training` que ejecute `backend/prisma/seed-training.ts` para entornos de formación. | — |

---

## 5. Session — Campos Training: Tipos y transiciones

### 5.1 TrainingStatus

```prisma
enum TrainingStatus {
  RUNNING
  FINISHED
  PROCESSED
  ERROR
  INVALIDATED
  UNASSIGNED
}
```

### 5.2 Transiciones observadas en código

| De | A | Origen |
|----|---|--------|
| — | UNASSIGNED | UnifiedFileProcessorV2 (trainingMode), IngestionService (nueva sesión sin asignar) |
| UNASSIGNED | RUNNING | TrainingService.startSession (asignación alumno+ruta) |
| UNASSIGNED | FINISHED | adminController.assignSession (asignación post-upload) |
| RUNNING | FINISHED | TrainingService.finishSession (kiosk/instructor) |
| FINISHED | PROCESSED | IngestionService (tras post-procesamiento), adminController.validateSession |
| RUNNING/FINISHED/ERROR | ERROR | IngestionService (fallo en post-procesamiento) |
| RUNNING/FINISHED/PROCESSED | INVALIDATED | instructorController (manual), IngestionService (AUTO_SHORT_DISTANCE) |
| INVALIDATED | PROCESSED/FINISHED | adminController.validateSession |

### 5.3 Campos de invalidación

- `trainingInvalidatedAt`: instructorController (manual) e IngestionService (SESSION_AUTO_INVALIDATED). ✅
- `trainingInvalidatedById`: manual = actor; auto = null. ✅
- `trainingInvalidationReason`: manual y auto (AUTO_SHORT_DISTANCE). ✅

### 5.4 Uso en API/UI

- **API:** adminController (validate, invalidate, assign), instructorController (finish, invalidate), TrainingService (start, finish, list).
- **UI:** Filtros por trainingStatus, listados de sesiones por alumno/ruta, flujo Kiosk.

---

## 6. Resumen priorizado

### Crítico (corregidos 2026-03-23)

1. ~~**Inconsistencia trainingInvalidatedAt/ById en auto-invalidación**~~ ✅  
   **Corregido:** IngestionService ahora setea `trainingInvalidatedAt` y `trainingInvalidatedById: null` en SESSION_AUTO_INVALIDATED.

2. ~~**Seeds Training duplicados y divergentes**~~ ✅  
   **Corregido:** Eliminado `prisma/seed-training.ts` (raíz). Canonical: `backend/prisma/seed-training.ts`. Añadido `npm run seed:training`.

3. ~~**TrainingRfidCard.uid y TrainingKiosk.kioskCode UNIQUE globales**~~ ✅  
   **Documentado:** Comentarios en schema.prisma indican que es intencional (tarjetas/kioscos no se comparten entre orgs).

### Recomendado (corregidos 2026-03-23)

4. ~~**validateSession no limpia trainingInvalidatedAt/ById**~~ ✅  
   **Corregido:** `validateSession` ahora limpia `trainingInvalidatedAt`, `trainingInvalidatedById`, `trainingInvalidationReason`.

5. ~~**MassUploadController sin trainingMode**~~ ✅  
   **Corregido:** Si `organization.formacionHabilitada` es true, se pasa `{ trainingMode: true }` al processor.

6. ~~**TrainingExamConfig unique con trainingRouteId nullable**~~ ✅  
   **Corregido:** Migración 20260323100000 añade índice parcial `(organizationId) WHERE trainingRouteId IS NULL`. Un solo default por org. Documentado en schema.

7. ~~**prisma/seed-training.ts usa console.log**~~ ✅  
   **Resuelto:** Archivo eliminado. `backend/prisma/seed-training.ts` usa `logger`.

### Opcional (corregidos 2026-03-23)

8. ~~Script `npm run seed:training`~~ ✅ Añadido.
9. Revisar orden/nomenclatura de migraciones 20260226200000_* — baja prioridad.
10. ~~Documentar convención de `maxStabilityLeve`~~ ✅ Comentario en schema.prisma.

---

## Archivos citados

| Archivo | Fragmentos |
|---------|------------|
| `prisma/schema.prisma` | L.811–886 (Session, TrainingUser, TrainingRfidCard, TrainingRoute, TrainingKiosk, TrainingAuditLog, TrainingExamConfig) |
| `prisma/migrations/20260226000000_add_training_module/migration.sql` | Creación inicial |
| `backend/src/services/IngestionService.ts` | L.841–1596 (processGroup, merge, UNASSIGNED, AUTO_INVALIDATED) |
| `backend/src/services/upload/UnifiedFileProcessorV2.ts` | L.151–368, 539–833, 1151–1605 (procesarArchivos, procesarGrupo, guardarSesion) |
| `backend/src/controllers/training/uploadController.ts` | L.49–54 (trainingMode: true) |
| `backend/src/controllers/training/adminController.ts` | L.132–195 (validateSession, invalidate) |
| `backend/src/controllers/training/instructorController.ts` | L.220–223 (invalidación manual con InvalidatedAt/ById) |
| `backend/prisma/seed.ts` | L.224–324 (Training en seed principal, KIOSK_01, KIOSK_02) |
| `backend/prisma/seed-training.ts` | Seed específico Training (R1..R20, KIOSK_01, KIOSK_02, RFID) |
