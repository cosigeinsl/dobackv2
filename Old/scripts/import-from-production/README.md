# Importar datos desde producción a local

Recupera sesiones y datos relacionados desde producción sin sobrescribir el schema local.

## Contexto

- **Local** tiene schema más nuevo (más tablas/columnas).
- **Producción** tiene menos tablas pero sí tiene filas de Session.
- No restaurar prod encima de local: mezclaría schemas.

## Flujo recomendado

### 1. Congelar el sistema

- Detener backend local.
- Confirmar que no hay scripts/jobs tocando la BD.

### 2. Crear schema staging y cargar dump de prod

```powershell
# Desde raíz del proyecto
$env:PGPASSWORD = "tu_password"
psql -h localhost -U postgres -d dobacksoft -c "CREATE SCHEMA IF NOT EXISTS stg;"

# Opción A: Si tienes dump de prod (ej. prod_dump.dump)
# Restaurar SOLO a schema stg (requiere dump con -n public y luego mapear)
pg_restore -h localhost -U postgres -d dobacksoft --schema=public --no-owner --no-privileges prod_dump.dump
# Luego renombrar/mover tablas a stg (ver script SQL abajo)

# Opción B: Si prod es accesible por red, usar el script Node
# Configurar DATABASE_URL_PROD en .env
```

### 3. Ejecutar import

```powershell
cd backend
# Añadir a .env: DATABASE_URL_PROD=postgresql://user:pass@prod-host:5432/dobacksoft
npm run import:from-production
```

### 4. Orden de import (el script lo hace automáticamente)

1. Session
2. GpsMeasurement (batches por semana)
3. RotativoMeasurement (batches)
4. StabilityMeasurement (batches)

Tras importar, ejecutar el script de regeneración (recomendado):
```powershell
.\scripts\post-import-regenerar.ps1 -OrgId "<orgId>" -Concurrency 2
```

O manualmente desde `backend/`:
- `npm run preflight:org -- <orgId>`
- `npm run regenerar:datos-sesiones -- <orgId> --force --skip-violations`
- **En contenedor aparte** (no se interrumpe si el backend se reinicia): `.\scripts\regenerar-en-contenedor.ps1 -OrgId "guid" [-FromDate "2025-05-04"]` o `docker compose run --rm backend npm run regenerar:all:standalone -- <orgId> [--from-date YYYY-MM-DD]`
- `npm run regenerar:violaciones -- <orgId> --concurrency 2`
- `npm run recalcular:kpis -- <orgId>`
- `npm run postcheck:org -- <orgId>`

### 5. Bulk mode para acelerar (antes de batches)

```sql
SET synchronous_commit = off;
SET work_mem = '128MB';
SET maintenance_work_mem = '1GB';
```

## Ejemplo INSERT Session (columnas explícitas)

Si prod no tiene `trainingRouteId`, `conductorId`, etc.:

```sql
INSERT INTO "Session" (
  "id","vehicleId","userId","endTime","startTime","createdAt","sequence","sessionNumber",
  "status","updatedAt","type","weatherConditions","organizationId","parkId","zoneId","source",
  "matcheddistance","matchedduration","matchedgeometry","matchedconfidence","processingversion",
  "trainingMetadata","conductorId"
)
SELECT
  "id","vehicleId","userId","endTime","startTime","createdAt","sequence","sessionNumber",
  "status","updatedAt","type","weatherConditions","organizationId","parkId","zoneId","source",
  COALESCE("matcheddistance",0),"matchedduration","matchedgeometry","matchedconfidence","processingversion",
  "trainingMetadata",
  NULL::uuid
FROM stg."Session"
ON CONFLICT ("id") DO NOTHING;
```

## Ejemplo batch GPS (por semana)

```sql
INSERT INTO "GpsMeasurement"( ... columnas ... )
SELECT gm....
FROM stg."GpsMeasurement" gm
JOIN "Session" s ON s.id = gm."sessionId"
WHERE gm."timestamp" >= '2026-02-01'::timestamptz
  AND gm."timestamp" <  '2026-02-08'::timestamptz
ON CONFLICT DO NOTHING;
```

Repetir semana a semana.

## Tras importar

1. Ejecutar regeneración completa: `.\scripts\post-import-regenerar.ps1 -OrgId "<orgId>"`
2. Verificar: `SELECT COUNT(*) FROM "Session";`
