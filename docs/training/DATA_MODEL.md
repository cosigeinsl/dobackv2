# Training Module — Modelo de datos

## Tablas nuevas

### training_users

| Campo | Tipo | Descripción |
|-------|------|-------------|
| id | uuid PK | |
| organizationId | string FK | Filtro obligatorio en todas las queries |
| role | TrainingRole | ALUMNO \| INSTRUCTOR \| ADMIN_TRAINING |
| displayName | string | |
| identifier | string | Único por org (ej. "167") |
| active | boolean | |
| createdAt | datetime | |

**Índice**: `@@unique([organizationId, identifier])`

---

### training_rfid_cards

| Campo | Tipo | Descripción |
|-------|------|-------------|
| id | uuid PK | |
| uid | string unique | UID de la tarjeta RFID |
| trainingUserId | FK → training_users | |
| active | boolean | |
| assignedAt | datetime | |

---

### training_routes

| Campo | Tipo | Descripción |
|-------|------|-------------|
| id | uuid PK | |
| code | string unique | R1..R20 |
| name | string | |
| description | string? | |
| order | int | |
| active | boolean | |
| createdAt | datetime | |

---

### training_audit_log

| Campo | Tipo | Descripción |
|-------|------|-------------|
| id | uuid PK | |
| action | TrainingAuditAction | Enum |
| actorTrainingUserId | uuid? FK | |
| sessionId | string? | |
| metadata | Json | |
| createdAt | datetime | |

**TrainingAuditAction**: `RFID_LOGIN_OK` \| `RFID_LOGIN_FAIL` \| `DEV_LOGIN_USED` \| `SESSION_START` \| `SESSION_FINISH` \| `SESSION_PROCESSED` \| `SESSION_ERROR` \| `PDF_GENERATED` \| `SESSION_INVALIDATED` \| `REPROCESS_REQUESTED`

---

## Extensión de Session

| Campo | Tipo | Descripción |
|-------|------|-------------|
| trainingRouteId | string? FK | → training_routes |
| trainingStudentId | string? FK | → training_users (role ALUMNO) |
| trainingStatus | TrainingStatus? | RUNNING \| FINISHED \| PROCESSED \| ERROR \| INVALIDATED |
| trainingInvalidatedAt | DateTime? | |
| trainingInvalidatedById | string? FK | → training_users |
| trainingInvalidationReason | string? | |

**TrainingStatus**: `RUNNING` \| `FINISHED` \| `PROCESSED` \| `ERROR` \| `INVALIDATED`

**Condición training session**: `type === 'TRAINING'` AND `trainingRouteId != null`

---

## IngestionJob.sessionIds

Tipo en Prisma: `String[]` (array de strings). El flujo normal y closeJobsOfficial usan:

```typescript
sessionIds: [sessionId]  // String[]
```

---

## Seeds

- Rutas R1..R20
- 1 instructor (identifier: instructor-1)
- 1 admin (identifier: admin-training-1)
- 2 alumnos (167, 102)
- RFID: dummy-rfid-167, dummy-rfid-102
- Vehículo formación: TRAIN-01-{orgId} para org formacion/demo
