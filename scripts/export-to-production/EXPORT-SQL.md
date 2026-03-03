# Exportar datos a producción con SQL directo

## Paso 1: Exportar desde tu BD local

Desde PowerShell (o CMD), con `pg_dump` en el PATH:

```powershell
# Ajusta host, usuario, BD según tu .env
$env:PGPASSWORD = "tu_password_local"
pg_dump -h localhost -p 5432 -U postgres -d dobacksoft `
  --data-only --inserts `
  -t '"Organization"' -t '"User"' -t '"Park"' -t '"Zone"' -t '"Vehicle"' `
  -t '"TrainingUser"' -t '"TrainingRfidCard"' -t '"TrainingRoute"' `
  -t '"TrainingKiosk"' -t '"TrainingExamConfig"' `
  -t '"case_studies"' -t '"conductores"' -t '"conductor_badges"' `
  -t '"conductor_exercises"' -t '"conductor_progress"' `
  > export_to_prod.sql
```

O usa el script: `.\export-data.sql.ps1`

## Paso 2: Importar en producción

```powershell
# Conectando a la BD de producción
$env:PGPASSWORD = "password_prod"
psql -h tu-servidor-prod -p 5432 -U postgres -d dobacksoft -f export_to_prod.sql
```

## Si hay errores de duplicados (ya existen filas)

Añade al inicio del SQL generado (antes de los INSERT) para ignorar conflictos:

```sql
-- Añadir al inicio de export_to_prod.sql si quieres ignorar duplicados
SET session_replication_role = replica;  -- desactiva FKs temporalmente
-- ... (los INSERT de pg_dump)
SET session_replication_role = DEFAULT;
```

O usa `ON CONFLICT` manualmente: sustituir los INSERT por variantes con `ON CONFLICT (id) DO NOTHING` (requiere editar el SQL).

## Tablas exportadas

| Tabla | Descripción |
|-------|-------------|
| Organization | Organizaciones |
| User | Usuarios |
| Park, Zone, Vehicle | Parques, zonas, vehículos |
| TrainingUser | Usuarios de formación |
| TrainingRfidCard | Tarjetas RFID |
| TrainingRoute | Rutas de formación |
| TrainingKiosk | Kioscos |
| TrainingExamConfig | Configuración exámenes |
| case_studies | Casos de estudio |
| conductores | Conductores |
| conductor_badges | Insignias |
| conductor_exercises | Ejercicios |
| conductor_progress | Progreso |

## Puerto y credenciales

- **Local**: puerto por defecto 5432 (o 5433 si usas docker-compose)
- **Credenciales**: extrae de `DATABASE_URL` en `backend/.env`
