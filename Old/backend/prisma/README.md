# Prisma Migrations

Este directorio contiene las migraciones de Prisma.

## Schema Canónico

**IMPORTANTE:** El schema canónico de Prisma está en:
```
prisma/schema.prisma  (en la raíz del proyecto)
```

**NO usar:** `backend/prisma/schema.prisma` (eliminado - era duplicado)

## Uso

Todas las operaciones de Prisma deben usar el schema canónico:

```bash
# Generar cliente
npx prisma generate --schema=./prisma/schema.prisma

# Crear migración
npx prisma migrate dev --schema=./prisma/schema.prisma

# Aplicar migraciones
npx prisma migrate deploy --schema=./prisma/schema.prisma
```

## Migraciones

Las migraciones en este directorio se aplican automáticamente cuando se ejecuta `prisma migrate deploy`.

### Migración 20260202000000 (ScheduledReport, metric_aggregations, metrics)

Añade las tablas `ScheduledReport`, `metric_aggregations` y `metrics` (y el enum `ReportFrequency` si no existe). Resuelve los errores "relation public.ScheduledReport does not exist" y "relation public.metric_aggregations does not exist" al arrancar el backend.

- **Con Docker:** reconstruir backend y levantar de nuevo (`docker compose build backend && docker compose up -d`); al iniciar el contenedor se ejecuta `prisma migrate deploy` y se aplica la migración.
- **En local:** desde la raíz del proyecto:  
  `npx prisma migrate deploy --schema=prisma/schema.prisma`  
  (La misma migración está en `prisma/migrations/` en la raíz y en `backend/prisma/migrations/` para Docker.)
