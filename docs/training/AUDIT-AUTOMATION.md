# Auditoría Automatizada del Módulo Training

Script Playwright que automatiza la prueba completa del módulo Training para los tres roles.

## Requisitos

- Backend en 9998, Frontend en 5174 (`.\iniciar.ps1`)
- `TRAINING_DEV_LOGIN=true` en backend
- Seed ejecutado (TrainingUser, TrainingKiosk KIOSK_01)

## Uso

```powershell
# Auditoría completa (navegador visible)
npm run audit:training

# Modo headless
npm run audit:training:headless

# Directamente con node
node scripts/testing/audit-training-playwright.js
node scripts/testing/audit-training-playwright.js --headless
```

## Identificadores por defecto (seed)

| Rol | Identifier | Rutas probadas |
|-----|------------|----------------|
| ALUMNO | 167 | /training/student (grid rutas) |
| INSTRUCTOR | instructor-1 | /training/instructor/students, detalle alumno, detalle sesión |
| ADMIN_TRAINING | admin-training-1 | Rutas, RFID, Kiosks, Sin asignar, Subida manual, Audit log, Examen |

## Identificadores personalizados (id 1, 3, 4)

Si tienes TrainingUser con `identifier` "1", "3", "4":

```powershell
$env:TRAINING_ALUMNO="1"
$env:TRAINING_ADMIN="3"
$env:TRAINING_INSTRUCTOR="4"
npm run audit:training
```

## Variables de entorno

| Variable | Descripción | Default |
|----------|-------------|---------|
| API_URL | URL backend | http://localhost:9998 |
| FRONTEND_URL | URL frontend | http://localhost:5174 |
| TRAINING_KIOSK_CODE | Código kiosk | KIOSK_01 |
| TRAINING_ALUMNO | Identifier alumno | 167 |
| TRAINING_INSTRUCTOR | Identifier instructor | instructor-1 |
| TRAINING_ADMIN | Identifier admin | admin-training-1 |

## Resultados

- Screenshots en `scripts/testing/results/training-screenshots/`
- Errores de consola capturados
- Exit code 1 si falla
