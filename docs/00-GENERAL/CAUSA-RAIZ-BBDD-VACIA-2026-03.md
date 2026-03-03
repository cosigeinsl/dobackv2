# Causa raíz: BBDD local vacía de sesiones/eventos (2026-03)

**Fecha:** 2026-03-03  
**Estado:** Análisis y medidas correctivas aplicadas

---

## 1. Síntomas

- Antes: `regenerar-violaciones-velocidad.ts` mostraba ~1123 sesiones procesadas, miles de `speed_violations`.
- Después: `Session` con `n_live_tup = 0`, `speed_violations` en 0 (pero `n_tup_ins` y `n_tup_del` altos).
- Tablas relacionadas vacías: `GpsMeasurement`, `RotativoMeasurement`, `StabilityMeasurement`, `stability_events`.
- `pg_stat_user_tables`: deletes masivos (`n_tup_del` enorme), FKs con `ON DELETE CASCADE` desde muchas tablas hacia `Session`.

---

## 2. Causa raíz

### 2.1 CASCADE en hijos de Session

En el schema Prisma, casi todas las tablas hijas de `Session` tienen `onDelete: Cascade`:

- `GpsMeasurement` → Session (CASCADE)
- `RotativoMeasurement` → Session (CASCADE)
- `StabilityMeasurement` → Session (CASCADE)
- `speed_violations` → Session (CASCADE)
- `stability_events` → Session (CASCADE)
- Y muchas más…

**Consecuencia:** Si se borra una fila de `Session`, se borran en cascada GPS, rotativo, estabilidad, eventos y violaciones.

### 2.2 Operaciones que pueden borrar Session (identificadas)

| Origen | Operación | Filtro | Riesgo |
|--------|-----------|--------|--------|
| `POST /api/clean-all-sessions` | `session.deleteMany({ organizationId })` | Por org (ADMIN puede varias) | **ALTO** — sin `requireOrg`, un click en UI puede borrar |
| `POST /api/observability/sessions/delete-all` | `ObservabilityController.deleteAllSessions` | Por org | Medio — requiere ADMIN/MANAGER, tiene diálogo |
| `POST /api/admin/delete-all-data` | Borrado total org | Por org | Medio — confirmación explícita |
| `npm run clean-all-sessions-global` | Script CLI | **Sin filtro** | **CRÍTICO** — borra TODAS las sesiones de TODAS las orgs |
| `backend/src/scripts/cleanup.ts` | `session.deleteMany({})` | **Sin filtro** | **CRÍTICO** — script de limpieza total |
| `backend/src/scripts/restore-vehicles-parks-alcobendas.ts` | Borra sesiones por org | Por org | Medio — script explícito |
| `backend/src/scripts/deleteVehicleSessions.ts` | Borra por vehicleId | Por vehículo | Bajo |
| `backend/src/routes/processing.ts` `/reset` | `session.deleteMany({ organizationId })` | Por org | **NO MONTADO** — `processing.ts` no está en `index.ts` actual |

### 2.3 Hipótesis más probable

1. **`npm run clean-all-sessions-global`** ejecutado por error (p. ej. antes de un restore).
2. **`POST /api/clean-all-sessions`** desde UI (AutoProcessTab, IngestionDashboard, useFileUpload con `allowDatabaseCleanup`) sin intención clara.
3. **`POST /api/observability/sessions/delete-all`** desde ObservabilityPage (botón "Borrar todas las sesiones").

---

## 3. Medidas implementadas

### 3.1 Guardrails (SessionDeleteService)

- Servicio centralizado `SessionDeleteService` para todo borrado de sesiones.
- Auditoría obligatoria en `AuditLog` (decision: `SESSION_BULK_DELETE`) con: actor, motivo, count, organizationIds.
- `requireOrg` añadido a `POST /api/clean-all-sessions`.
- Prohibición de `prisma.session.deleteMany` directo en handlers; usar siempre el servicio.

### 3.2 Scripts peligrosos

- `clean-all-sessions-global`: exige `CONFIRM_DELETE_ALL=yes` para ejecutar. Sin ella, el script sale con error.
- `cleanup.ts`: tiene `prisma` sin import (script roto); no se usa en flujo normal.

### 3.3 Recuperación

- Script de import desde producción: schema `stg`, import por columnas, batches para tablas grandes.
- Ver `scripts/import-from-production/README.md`.

---

## 4. Referencias

- Schema Session y CASCADE: `prisma/schema.prisma`
- Endpoints destructivos: `docs/00-GENERAL/SSOT-ESTADO-REAL-SISTEMA.md`
- Plan de recuperación: sección 4 del mensaje de usuario (staging schema, batches, bulk mode).
