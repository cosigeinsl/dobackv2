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
