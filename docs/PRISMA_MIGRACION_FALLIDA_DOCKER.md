# Recuperar migración Prisma fallida en Docker

Cuando una migración Prisma falla a mitad (por ejemplo, constraint ya existente), Prisma marca el intento como fallido (P3009) y no aplica nuevas migraciones hasta resolverlo.

## Síntomas

- `Error: P3009` – "migrate found failed migrations in the target database"
- `Error: P3018` – "A migration failed to apply" (p. ej. constraint ya existe)

## Pasos para recuperar

### 1. Marcar la migración fallida como "rolled back"

Así Prisma puede volver a ejecutarla en el siguiente arranque (el SQL ya está hecho idempotente).

**Con Docker (desde la raíz del proyecto):**

Si usas **iniciardocker.ps1** (docker-compose.yml, servicio `backend`):

```powershell
docker compose -f docker-compose.yml exec backend npx prisma migrate resolve --rolled-back 20260202000000_add_scheduled_report_and_metric_aggregations
```

Si usas **docker-compose.dev.yml** (servicio `dobacksoft-backend`):

```powershell
docker compose -f docker-compose.dev.yml exec dobacksoft-backend npx prisma migrate resolve --rolled-back 20260202000000_add_scheduled_report_and_metric_aggregations
```

### 2. Reiniciar el backend

Reinicia el contenedor del backend para que vuelva a ejecutar `prisma migrate deploy`. La migración se aplicará de nuevo; el SQL idempotente omitirá constraints que ya existan y creará lo que falte.

```powershell
# Con iniciardocker.ps1 (docker-compose.yml):
docker compose -f docker-compose.yml restart backend

# Con docker-compose.dev.yml:
docker compose -f docker-compose.dev.yml restart dobacksoft-backend
```

### Alternativa: marcar como aplicada

Si compruebas que la base de datos **ya tiene** el esquema correcto (tablas y constraints de esa migración), puedes marcar la migración como aplicada para que Prisma no la vuelva a ejecutar:

```powershell
# Con iniciardocker.ps1:
docker compose -f docker-compose.yml exec backend npx prisma migrate resolve --applied 20260202000000_add_scheduled_report_and_metric_aggregations

# Con docker-compose.dev.yml:
docker compose -f docker-compose.dev.yml exec dobacksoft-backend npx prisma migrate resolve --applied 20260202000000_add_scheduled_report_and_metric_aggregations
```

Luego reinicia el backend.

---

**Nota:** La migración `20260202000000_add_scheduled_report_and_metric_aggregations` se ha hecho idempotente: los `ADD CONSTRAINT` solo se ejecutan si el constraint no existe, así se puede recuperar sin errores de "constraint already exists".
