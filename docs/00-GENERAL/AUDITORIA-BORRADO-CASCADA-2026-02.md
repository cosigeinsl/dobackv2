# Auditoría: Borrado masivo por cascada (2026-02-27)

## Síntomas

- Session quedó en 0 filas vivas
- Tablas dependientes vacías: GpsMeasurement, RotativoMeasurement, StabilityMeasurement, speed_violations, stability_events, operational_state_segments, etc.
- pg_stat_all_tables: Organization n_tup_del=16, Session n_tup_del=2030

## Causa raíz

**FKs con ON DELETE CASCADE** en Session:
- `Session.organizationId` → Organization (CASCADE en migración 20251001_full_init)
- `Session.vehicleId` → Vehicle (CASCADE en migración 20251001_full_init)

Al borrar Organization (o Vehicle), PostgreSQL ejecuta CASCADE y borra todas las Session referenciadas, y a su vez las hijas (GpsMeasurement, etc.).

## Culpables identificados

| Script/Origen | Acción | Riesgo |
|---------------|--------|--------|
| `seedDatabase.ts` | `prisma.organization.deleteMany()` | **CRÍTICO** – borra todas las orgs; con CASCADE borra todo |
| `clean-all-org-data.ts` | Borra hijos y luego orgs | Alto – borrado explícito por org |
| `delete-orgs-except-allowed.ts` | Llama cleanAllOrgData por org | Alto |
| `restore-vehicles-parks-alcobendas.ts` | `session.deleteMany` por orgId | Medio – borra sesiones de 3 orgs |
| `regenerar-violaciones-velocidad.ts` | Solo TRUNCATE speed_violations | Bajo – no toca Session |

## Correcciones aplicadas

1. **Schema Prisma**: `Session` → `Organization` y `Session` → `Vehicle` con `onDelete: Restrict`
2. **Migración**: `20260227120000_remove_cascade_session_fks` – cambia FKs a RESTRICT
3. **Migración**: `20260227130000_restrict_root_fks` – User.organizationId SET NULL → RESTRICT; Vehicle.organizationId explícito RESTRICT
4. **Fuse en scripts destructivos**: Si `Organization.count()===0` o `Session.count()===0` → abortar
5. **Logs explícitos**: Recuentos antes de TRUNCATE/delete
6. **seedDatabase.ts**: Deprecado; aborta si hay datos
7. **Guard rails en código**: VehicleService.deleteVehicle y OrganizationService.deleteOrganization comprueban sesiones/vehículos/usuarios antes de borrar; devuelven 409 con mensaje claro si hay datos dependientes

## Verificación de FKs

```bash
psql -U postgres -d dobacksoft -f scripts/audit-root-fks.sql
```

Raíces deben tener RESTRICT:
- Session.organizationId, Session.vehicleId
- Vehicle.organizationId
- User.organizationId

## Aplicar migración

```bash
cd backend
npx prisma migrate deploy --schema=../prisma/schema.prisma
```
