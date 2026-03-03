# Migración de sincronización producción

**Fecha:** 2026-03-03  
**Migración:** `20260303160000_sync_production_schema`

## Objetivo

Sincronizar la BBDD de producción (y la copia de test `dobacksoft_prod_1`) con el esquema definido en `prisma/schema.prisma`. La comparación exhaustiva detectó que producción tenía un esquema desactualizado respecto a local.

## Por qué producción puede estar desactualizada

Posibles causas:

1. **Deploy sin `prisma migrate deploy`**: El proceso de despliegue no ejecuta migraciones automáticamente.
2. **Historial divergente**: Producción tiene migraciones legacy que no existen en el repo (ej. `20250722141210_init_fleet_schema`).
3. **BBDD creada manualmente**: Producción se creó con un dump o script distinto al flujo de migraciones.

## Cambios de la migración

| Área | Cambio |
|------|--------|
| speed_violations | +10 columnas (confirmationStatus, gpsFix, gpsHdop, gpsNumSats, gpsQuality, matchDistance, matchType, reasonCodes, speedQuality, valhallaRoadClass) |
| speed_violations | reviewStatus: TEXT → VARCHAR(20) |
| TrainingKiosk.id | + default gen_random_uuid() |
| TrainingExamConfig.id | + default gen_random_uuid() |
| conductor_* | Renombra constraints e índices de student_* a conductor_* |
| FK | Crea índices en columnas FK para rendimiento |

## Cómo aplicar

### En BBDD de test (dobacksoft_prod_1)

```powershell
.\scripts\apply-sync-production-migration.ps1 -Target dobacksoft_prod_1
```

O manualmente:

```powershell
$env:DATABASE_URL = "postgresql://postgres:cosigein@localhost:5432/dobacksoft_prod_1"
cd backend
npm run migrate:sync-prod
```

### En producción real

1. Añadir en `backend/.env`:
   ```
   DATABASE_URL_PROD=postgresql://user:pass@host-prod:5432/dobacksoft
   ```

2. Ejecutar:
   ```powershell
   .\scripts\apply-sync-production-migration.ps1 -Target prod
   ```

3. **Recomendación:** Hacer backup de producción antes de aplicar.

## Verificación

### Comprobar que la migración se aplicó

**Tabla/columna a revisar:** `speed_violations.confirmationStatus`

Si esa columna existe, la migración se aplicó correctamente.

**Script de verificación:**

```powershell
# Local / dobacksoft_prod_1
.\scripts\verificar-migracion-sync.ps1

# Producción real
.\scripts\verificar-migracion-sync.ps1 -Target prod
```

O consulta SQL directa:

```sql
SELECT column_name FROM information_schema.columns
WHERE table_schema='public' AND table_name='speed_violations' AND column_name='confirmationStatus';
```

Si devuelve 1 fila → migración aplicada.

### Comparación exhaustiva (opcional)

```powershell
cd backend
npm run compare:bbdd
```

Debe mostrar 0 diferencias en columnas, índices y constraints (las extensiones y conteos pueden seguir siendo distintos).

## Deploy automático (push a main)

El workflow `.github/workflows/deploy.yml` ya incluye:

1. `prisma migrate deploy` (cuando cambia backend)
2. `prisma db execute` con la migración sync (idempotente, aplica aunque migrate deploy falle por historial divergente)

Al hacer push a `main`, la migración se aplica automáticamente en producción.
