# Auditoría BBDD DobackSoft — Febrero 2026

**Fecha:** 10 de febrero de 2026  
**Estado:** Revisión completa desde 0 tras reset y migración única.

---

## 1. Estado de migraciones

| Aspecto | Valor |
|---------|-------|
| Migraciones | 1 (`20260210000000_init`) |
| Estado | Schema sincronizado |
| PostGIS | `CREATE EXTENSION IF NOT EXISTS postgis` en migración |

---

## 2. Schema vs base de datos

| Comprobación | Resultado |
|--------------|-----------|
| `prisma migrate diff` (BD → schema) | `No difference detected` |
| `prisma validate` | Schema válido |
| `prisma migrate status` | Database schema is up to date |

---

## 3. Tablas en BD (78 tablas públicas)

Core: Organization, User, Vehicle, Session, GpsMeasurement, CanMeasurement, StabilityMeasurement, RotativoMeasurement, stability_events, GeofenceEvent, IngestionJob, daily_kpi, AdvancedVehicleKPI, Park, Zone, Geofence, etc.

---

## 4. Correcciones aplicadas (plan auditoría)

| Correción | Estado |
|-----------|--------|
| evaluations.instructor_id | `onDelete: Restrict` (evita SetNull en campo required) |
| GeofenceEvent.sessionId | `sessionId String?` + FK Session con `onDelete: SetNull` |
| ArchivoSubido → Session | `onDelete: Cascade` |
| AuditLog → Session | `onDelete: Cascade` |
| EjecucionEvento → Session | `onDelete: Cascade` |
| InformeGenerado → Session | `onDelete: Cascade` |
| SessionUploadLog → Session | `onDelete: Cascade` |
| SugerenciaIA → Session | `onDelete: Cascade` |

---

## 5. Pendientes (SSOT)

| Modelo | Problema |
|--------|----------|
| evaluations | Múltiples FK con onDelete variada |
| GestorDeEvento | organizationId con NoAction |
| student_exercises | FK con NoAction |
| ProcessingLog vs processing_log | Duplicidad |
| VehicleKPI vs AdvancedVehicleKPI vs daily_kpi | Solapamiento |

---

## 6. Datos actuales

| Tabla | Registros |
|-------|-----------|
| Organization | 0 |
| User | 0 |
| Vehicle | 0 |
| Session | 0 |

BD vacía tras reset. Para cargar datos iniciales: `cd backend && npx prisma db seed` (configurado en `package.json`).

---

## 7. Comandos de verificación

```powershell
# Estado migraciones
npx prisma migrate status --schema=prisma/schema.prisma

# Diferencias BD vs schema
npx prisma migrate diff --from-schema-datasource prisma/schema.prisma --to-schema-datamodel prisma/schema.prisma

# Validar schema
npx prisma validate --schema=prisma/schema.prisma

# Seed (datos iniciales)
cd backend && npx prisma db seed
```

---

## 8. Resumen

- **Schema:** Válido y sincronizado con BD.
- **Migraciones:** Una única migración init aplicada correctamente.
- **PostGIS:** Extensión incluida en migración.
- **Correcciones plan auditoría:** Aplicadas.
- **Compilación backend:** OK.
