# Training Module — Setup

Guía de configuración para el módulo Training en desarrollo local.

## Requisitos previos

- Node.js 18+
- PostgreSQL
- Backend y frontend del monorepo DobackSoft

## Variables de entorno

### Backend (`.env` en raíz o `backend/.env`)

| Variable | Descripción | Ejemplo |
|----------|-------------|---------|
| `TRAINING_DEV_LOGIN` | Habilita login por identifier sin RFID (solo dev/staging) | `true` |
| `DATABASE_URL` | Conexión PostgreSQL | `postgresql://user:pass@localhost:5432/dobacksoft` |
| `JWT_SECRET` | Secreto para tokens | (obligatorio) |

**Importante:** `TRAINING_DEV_LOGIN` es una variable del **backend**, no del frontend. Si está en `false` o ausente, el endpoint `POST /api/training/auth/dev-login` **no se monta** y devuelve 404.

### Frontend (`.env` o `.env.local` en raíz del proyecto)

| Variable | Descripción | Ejemplo |
|----------|-------------|---------|
| `VITE_TRAINING_DEV_LOGIN` | Muestra el botón "Modo pruebas" en el Kiosk | `true` |
| `VITE_API_URL` | URL del backend | `http://localhost:9998` |

Para que el login manual funcione, **ambas** deben estar en `true`:
- Backend: `TRAINING_DEV_LOGIN=true` → monta el endpoint dev-login
- Frontend: `VITE_TRAINING_DEV_LOGIN=true` → muestra el formulario de pruebas

## Configuración mínima para desarrollo

En tu `.env` (raíz del proyecto):

```env
# Backend
TRAINING_DEV_LOGIN=true

# Frontend (Vite)
VITE_TRAINING_DEV_LOGIN=true
VITE_API_URL=http://localhost:9998
```

## Seeds

```bash
cd backend && npx prisma db seed
```

Crea: rutas R1..R20, instructor, admin, alumnos (identifiers `167`, `102`), RFID dummy, vehículo formación.

## Rutas de acceso

| Ruta | Rol | Descripción |
|------|-----|-------------|
| `/training/kiosk` | Público | Login RFID o modo pruebas (identifier) |
| `/training/student` | ALUMNO | Grid rutas, iniciar/finalizar sesión |
| `/training/instructor/students` | INSTRUCTOR, ADMIN_TRAINING | Lista de alumnos |
| `/training/admin/*` | ADMIN_TRAINING | Rutas (routeUrl), vehículos, RFID, sesiones unassigned, subida manual, audit log |
| `/training/instructor/sessions/:id` | INSTRUCTOR, ADMIN_TRAINING | Detalle de sesión (clic en sesión) |

## Identificadores de prueba (dev-login)

- Alumnos: `167`, `102`
- Instructor: `instructor-1`
- Admin: `admin-1`

## Migraciones

Si añades cambios al schema (ej. `TrainingRoute.geometry`):

```bash
cd backend && npx prisma migrate dev --name nombre_migracion
```

Para aplicar en producción:

```bash
cd backend && npx prisma migrate deploy
```

## Inicio del sistema

Usar siempre `iniciar.ps1` (no iniciar backend/frontend manualmente):

- Backend: puerto **9998**
- Frontend: puerto **5174**

## Problemas frecuentes

### 404 en `/api/training/auth/dev-login`

- Comprobar que `TRAINING_DEV_LOGIN=true` está en el `.env` que usa el backend (raíz o `backend/`).
- Reiniciar el backend tras cambiar variables de entorno.

### "Unexpected token '<'" al hacer login

- Indica que el endpoint devuelve HTML (p. ej. 404) en lugar de JSON.
- Suele deberse al mismo problema: endpoint dev-login no montado o URL incorrecta.

### Error "Null constraint violation" en TrainingAuditLog

- Verificar que la migración de `TrainingAuditLog` está aplicada.
- Ejecutar `npx prisma migrate deploy` si hace falta.
