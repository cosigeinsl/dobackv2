# Training Module — Modelo de datos

> Actualizado: 2026-03-18. Fuente de verdad: `prisma/schema.prisma`.

## Tablas nuevas

### training_users

| Campo | Tipo | Descripción |
|-------|------|-------------|
| id | uuid PK (dbgenerated) | |
| organizationId | string FK → organizations | Filtro obligatorio en todas las queries |
| role | TrainingRole | ALUMNO \| INSTRUCTOR \| ADMIN_TRAINING |
| displayName | string | |
| identifier | string | Único por org (ej. "167") |
| active | boolean | default true |
| defaultVehicleId | string? FK → vehicles | Vehículo asignado por defecto |
| createdAt | datetime | |
| updatedAt | datetime | @updatedAt |

**Índices**: `@@unique([organizationId, identifier])`, `@@index([organizationId])`, `@@index([organizationId, role])`, `@@index([defaultVehicleId])`

---

### training_rfid_cards

| Campo | Tipo | Descripción |
|-------|------|-------------|
| id | uuid PK (dbgenerated) | |
| uid | string unique | UID de la tarjeta RFID |
| trainingUserId | FK → training_users | |
| active | boolean | default true |
| assignedAt | datetime | default now() |
| updatedAt | datetime | @updatedAt |

**Índice**: `@@index([trainingUserId])`

---

### training_routes

| Campo | Tipo | Descripción |
|-------|------|-------------|
| id | uuid PK (dbgenerated) | |
| organizationId | string FK → organizations | |
| code | string | Único por org (R1..R20) |
| name | string | |
| description | string? | |
| order | int | default 0 |
| active | boolean | default true |
| vehicleId | string? FK → vehicles | Vehículo asignado a la ruta |
| routeUrl | string? | Google Maps / MyMaps URL |
| geometry | Json? | GeoJSON LineString extraído del KMZ |
| kmzFileKey | string? | Referencia S3 opcional |
| createdAt | datetime | |
| updatedAt | datetime | @updatedAt |

**Índices**: `@@unique([organizationId, code])`, `@@index([organizationId])`

---

### training_kiosks

| Campo | Tipo | Descripción |
|-------|------|-------------|
| id | uuid PK (dbgenerated) | |
| kioskCode | string unique | Código del kiosk (ej. "KIOSK_01") |
| vehicleId | string FK → vehicles | Vehículo asociado |
| organizationId | string FK → organizations | |
| active | boolean | default true |
| lastSeenAt | datetime? | Última vez que se usó |
| createdAt | datetime | |
| updatedAt | datetime | @updatedAt |

---

### training_exam_configs

| Campo | Tipo | Descripción |
|-------|------|-------------|
| id | uuid PK (dbgenerated) | |
| organizationId | string FK → organizations | |
| trainingRouteId | string? FK → training_routes | null = config global |
| maxStabilityLeve | int | default 10 |
| maxStabilityModerada | int | default 3 |
| maxStabilityGrave | int | default 1 |
| maxSpeedLeveSeconds | int | default 60 |
| maxSpeedModeradaSeconds | int | default 30 |
| maxSpeedGraveSeconds | int | default 10 |
| createdAt | datetime | |
| updatedAt | datetime | @updatedAt |

**Índices**: `@@unique([organizationId, trainingRouteId])`, `@@index([organizationId])`, `@@index([trainingRouteId])`

---

### training_audit_log

| Campo | Tipo | Descripción |
|-------|------|-------------|
| id | uuid PK (dbgenerated) | |
| organizationId | string? | Nullable: RFID_LOGIN_FAIL puede no tener contexto de org |
| action | TrainingAuditAction | Enum |
| actorTrainingUserId | string? FK → training_users | |
| sessionId | string? FK → sessions | |
| metadata | Json | default {} |
| createdAt | datetime | |

**Índices**: `@@index([action])`, `@@index([sessionId])`, `@@index([createdAt])`, `@@index([organizationId])`

**TrainingAuditAction**: `RFID_LOGIN_OK` | `RFID_LOGIN_FAIL` | `DEV_LOGIN_USED` | `SESSION_START` | `SESSION_FINISH` | `SESSION_PROCESSED` | `SESSION_ERROR` | `SESSION_ALREADY_PROCESSED` | `PDF_GENERATED` | `SESSION_INVALIDATED` | `SESSION_VALIDATED` | `SESSION_UNASSIGNED` | `SESSION_ASSIGNED` | `SESSION_AUTO_INVALIDATED` | `REPROCESS_REQUESTED` | `KIOSK_REPAIRED` | `MANUAL_UPLOAD_USED` | `AMBIGUOUS_MATCH`

---

## Extensión de Session

| Campo | Tipo | Descripción |
|-------|------|-------------|
| trainingRouteId | string? FK → training_routes | |
| trainingStudentId | string? FK → training_users (role ALUMNO) | |
| trainingStatus | TrainingStatus? | Estado del flujo de training |
| trainingInvalidatedAt | DateTime? | |
| trainingInvalidatedById | string? FK → training_users | |
| trainingInvalidationReason | string? | |

**TrainingStatus**: `RUNNING` | `FINISHED` | `PROCESSED` | `ERROR` | `INVALIDATED` | `UNASSIGNED`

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
- Kiosks: KIOSK_01, KIOSK_02
- Vehículo formación: TRAIN-01-{orgId} para org formacion/demo
