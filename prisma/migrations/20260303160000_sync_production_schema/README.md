# Migración: Sincronizar producción con esquema local

Sincroniza la BBDD de producción (o dobacksoft_prod_1 para test) con el esquema definido en `schema.prisma`.

## Cambios aplicados

- **speed_violations**: Añade columnas `confirmationStatus`, `gpsFix`, `gpsHdop`, `gpsNumSats`, `gpsQuality`, `matchDistance`, `matchType`, `reasonCodes`, `speedQuality`, `valhallaRoadClass`
- **speed_violations.reviewStatus**: Cambia de TEXT a VARCHAR(20)
- **TrainingKiosk.id**, **TrainingExamConfig.id**: Añade default `gen_random_uuid()`
- **Constraints**: Renombra `student_*` a `conductor_*` (pkey, fkeys)
- **Índices**: Renombra y crea índices FK para rendimiento

## Cómo aplicar

### 1. En BBDD de test (dobacksoft_prod_1)

```powershell
.\scripts\apply-sync-production-migration.ps1 -Target dobacksoft_prod_1
```

### 2. En producción real

1. Añade `DATABASE_URL_PROD` en `backend/.env` con la URL de producción
2. Ejecuta:

```powershell
.\scripts\apply-sync-production-migration.ps1 -Target prod
```

### 3. Vía Prisma migrate (si el historial está alineado)

```powershell
$env:DATABASE_URL = "postgresql://user:pass@host:5432/dobacksoft_prod_1"
cd backend
npx prisma migrate deploy
```

## Verificación

Tras aplicar, ejecuta la comparación exhaustiva:

```powershell
cd backend
npm run compare:bbdd
```

Las diferencias en columnas, índices y constraints deberían reducirse o desaparecer.
