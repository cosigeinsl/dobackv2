# DobackSoft Training Module

Módulo de formación para bomberos/opositores integrado en DobackSoft. Permite gestionar rutas (R1..R20), alumnos, sesiones de entrenamiento y visualización de métricas sin duplicar el motor existente.

## Resumen

- **Frontend**: Rutas bajo `/training/*` (mismo build que la app principal)
- **Backend**: Rutas bajo `/api/training/*` (mismo servidor)
- **Auth**: Token separado `training_token` en localStorage (independiente de `auth_token`)
- **Puertos**: Backend 9998, Frontend 5174 (sin cambios)

## Roles

| Rol | Permisos |
|-----|----------|
| **ALUMNO** | Login, grid rutas (✔/⏳), iniciar/finalizar. NO ve sesiones, mapas, métricas |
| **INSTRUCTOR** | Alumnos, progreso, sesiones, resumen numérico, Visor, PDF, invalidar |
| **ADMIN_TRAINING** | Todo lo de instructor + Comparador + reproceso + audit log |

## Estados de sesión (trainingStatus)

| Estado | Significado |
|--------|-------------|
| RUNNING | Alumno inició, dispositivo grabando |
| FINISHED | Alumno finalizó, pendiente de datos del dispositivo |
| PROCESSED | Pipeline consolidó métricas → **DONE** |
| ERROR | Fallo en pipeline |
| INVALIDATED | Instructor/admin invalidó (irreversible) |

**DONE** = `trainingStatus === 'PROCESSED'` AND NOT `INVALIDATED`

## Documentos

| Documento | Contenido |
|-----------|-----------|
| [DISCOVERY.md](./DISCOVERY.md) | Paths, hook points, canary-3, evidencia (gate PR1) |
| [ARCHITECTURE.md](./ARCHITECTURE.md) | Arquitectura, flujos, estructura de archivos |
| [API.md](./API.md) | Referencia de endpoints |
| [DATA_MODEL.md](./DATA_MODEL.md) | Modelo de datos Prisma |
| [PIPELINE_HOOK.md](./PIPELINE_HOOK.md) | Detalle del enganche en processGroup |
| [QA_STAGING.md](./QA_STAGING.md) | 8 pruebas manuales obligatorias |
| [DEPLOYMENT.md](./DEPLOYMENT.md) | Variables de entorno, configuración |

## Quick Start

1. **Variables de entorno** (backend):
   - `TRAINING_DEV_LOGIN=true` (solo dev/staging) para habilitar login manual
   - `DATABASE_URL`, `JWT_SECRET` (existentes)

2. **Seeds**:
   ```bash
   cd backend && npx prisma db seed
   ```
   Crea: R1..R20, 1 instructor, 1 admin, 2 alumnos (167, 102), RFID dummy, vehículo formación.

3. **Acceso**:
   - Kiosk: `/training/kiosk`
   - Con `TRAINING_DEV_LOGIN=true`: botón "Modo pruebas" → identifier `167` o `102`
   - RFID: UID `dummy-rfid-167` o `dummy-rfid-102`

## Tests

```bash
cd backend && npm run test:training
```

**Si falla con "columna existe no existe":** La BD puede estar desincronizada. Ejecutar migraciones y regenerar:

```bash
DATABASE_URL=postgresql://postgres:cosigein@localhost:5432/dobacksoft_test npx prisma migrate deploy --schema=../prisma/schema.prisma
npx prisma generate --schema=../prisma/schema.prisma
npm run test:training
```

Diagnóstico: `npx ts-node scripts/diagnose-training-existe.ts`

---

## Restricciones críticas

- No hardcodear URLs → `frontend/src/config/api.ts`
- No `console.log` → `logger` de `backend/src/utils/logger.ts`
- No nuevos contenedores/servicios
- No segundo build frontend
- `organizationId` en todas las queries training
- DONE solo vía pipeline (nunca marcar manualmente)
