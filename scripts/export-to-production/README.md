# Exportar datos de local a producción

Copia datos desde tu base de datos **local** (donde tienes RFID, usuarios, rutas, conductores, etc.) hacia **producción**.

## Requisitos

- `DATABASE_URL` en `backend/.env` → tu BD local (origen)
- `DATABASE_URL_PROD` en `backend/.env` → BD de producción (destino)

## Uso

```powershell
cd backend

# Exportar todo
npm run export:to-production

# Solo una organización
npm run export:to-production -- --orgId=uuid-de-la-org

# Simular sin escribir (ver qué se exportaría)
npm run export:to-production -- --dry-run
```

## Tablas exportadas (orden respetando FKs)

1. Organization  
2. User  
3. Park, Zone, Vehicle  
4. TrainingUser, TrainingRfidCard  
5. TrainingRoute, TrainingKiosk, TrainingExamConfig  
6. case_studies  
7. conductores, conductor_badges, conductor_exercises, conductor_progress  

## Notas

- Usa **upsert**: si el registro ya existe en prod, no se duplica.
- Si `case_studies` tiene `session_id` y esa sesión no existe en prod, se omite (FK).
- Ejecutar con el backend detenido para evitar conflictos.
