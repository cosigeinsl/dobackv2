# Análisis vista Manager y flujos (Backend, Frontend, BBDD)

**Fecha:** 2026-02-08  
**Objetivo:** Documentar la vista Manager y todos sus flujos para análisis y automatización.

---

## 1. Resumen ejecutivo

- **Rol MANAGER:** Admin de parque; ve solo su organización (`organizationId`).
- **Backend:** Puerto 9998. Auth JWT + `X-Organization-ID`. Filtro por organización en queries.
- **Frontend:** Puerto 5174. Menú limitado vs ADMIN: Panel (tabs), Ingesta Automática, Mi Cuenta.
- **BBDD:** PostgreSQL (Prisma). `User.role = MANAGER`, `User.organizationId` obligatorio para no-ADMIN.

---

## 2. Backend

### 2.1 Autenticación y autorización

- **Login:** `POST /api/auth/login` → JWT + user (role, organizationId).
- **Middleware:** `authenticate` (JWT), `requireRole([MANAGER])`, `requirePermission(Permission.XXX)`, `requireOrganizationAccess`, `applyOrganizationFilter`.
- **MANAGER:** Solo accede a recursos donde `organizationId === req.orgId`. ADMIN no tiene filtro.

Archivos clave:
- `backend/src/middleware/auth.ts` – JWT, `req.user`, `req.orgId`
- `backend/src/middleware/authorization.ts` – requireRole, requirePermission, requireOrganizationAccess
- `backend/src/types/permissions.ts` – lista de permisos del rol MANAGER

### 2.2 Permisos del rol MANAGER (backend)

```ts
// backend/src/types/permissions.ts - rolePermissions[UserRole.MANAGER]
DASHBOARD_VIEW_MANAGER, DASHBOARD_EXPORT,
VEHICLES_VIEW, VEHICLES_ASSIGN_PARK,
SESSIONS_VIEW, SESSIONS_EXPORT,
STABILITY_VIEW_BLACK_SPOTS, STABILITY_EXPORT,
OPERATIONS_VIEW, OPERATIONS_VIEW_ALERTS, OPERATIONS_VIEW_MAINTENANCE,
REPORTS_VIEW, REPORTS_EXPORT, REPORTS_SCHEDULE, REPORTS_VIEW_SCHEDULED, REPORTS_EDIT_SCHEDULED,
ALERTS_VIEW, ALERTS_VIEW_MISSING_FILES, ALERTS_CONFIGURE, ALERTS_RESOLVE, ALERTS_VIEW_HISTORY,
USERS_VIEW, USERS_CREATE_MANAGER, USERS_EDIT_OWN,
PARKS_VIEW, PARKS_CREATE, PARKS_EDIT, PARKS_ASSIGN_VEHICLES,
ORGANIZATIONS_VIEW_CONFIG
```

### 2.3 Rutas API usadas por flujos Manager

- Dashboard: `/api/dashboard/*` (metrics, vehicles, alarms, stats).
- Sesiones/estabilidad: `/api/stability/sessions`, `/api/stability/events`, etc. (con filtro org).
- Formación: `/api/formacion/*` (reports, estudiantes, ejercicios, etc.).
- Ingesta: `/api/ingestion/*` (ADMIN o MANAGER con email permitido en algunos endpoints).
- Reportes programados: `/api/scheduled-reports/*` (requirePermission REPORTS_*).
- Organización: siempre enviar `X-Organization-ID` (desde frontend con `createOrgHeaders`).

### 2.4 Lógica de negocio Manager

- **Inicio (app.ts):** Si `user.role === MANAGER` se aplican restricciones (ej. menú reducido).
- **Ingestion:** Algunos endpoints permiten MANAGER solo si el email está en lista permitida (ej. `ahermoso@rugexport.de`).
- **Index/routes:** Varias rutas comprueban `req.user?.role === 'MANAGER'` para devolver datos filtrados por organización.

---

## 3. Frontend

### 3.1 Rutas accesibles por MANAGER

| Ruta | Componente | Descripción |
|------|------------|-------------|
| `/dashboard` | UnifiedDashboard | KPIs (tab 0) |
| `/dashboard/panel` | UnifiedDashboard | Igual que dashboard |
| `/dashboard/puntos-negros` | UnifiedDashboard | Tab Puntos Negros |
| `/dashboard/velocidad` | UnifiedDashboard | Tab Velocidad |
| `/dashboard/sesiones` | UnifiedDashboard | Tab Sesiones |
| `/dashboard/tendencias` | UnifiedDashboard | Tab Tendencias |
| `/formacion/visor` | VisorFormacionPage | Visor formación |
| `/formacion/casos` | CasosEstudioPage | Casos de estudio |
| `/formacion/comparador` | ComparisonPage | Comparador |
| `/formacion/subida-manual` | SubidaManualPage | Subida manual |
| `/ingestion` | IngestionDashboard / UnifiedIngestionPage | Ingesta automática (si permiso SESSIONS_UPLOAD) |
| `/profile` | Perfil | Mi cuenta |

**Nota:** ADMIN ve además: `/inicio`, `/stability`, `/telemetry`, `/ai`, `/geofences`, `/upload`, `/operations`, `/reports`, `/alerts`, `/observability`, `/administration`, `/admin`, `/knowledge-base`. MANAGER no tiene esas rutas en el menú (ProtectedRoute puede redirigir según permisos).

### 3.2 Menú lateral (Navigation.tsx)

- **Para MANAGER (isManager):** Se muestra un menú tipo “dashboard” con ítems: Panel de Control, Puntos Negros, Velocidad, Sesiones, Visor Operativo, Casos de estudio, Comparador, Subida manual (+ Ingesta Automática si tiene permiso, y Mi Cuenta).
- **Panel de Control** lleva a `/dashboard`; las pestañas internas del UnifiedDashboard mapean a rutas `/dashboard/puntos-negros`, etc.
- **Formación:** Visor Operativo → `/formacion/visor`, Casos → `/formacion/casos`, Comparador → `/formacion/comparador`, Subida manual → `/formacion/subida-manual`.

### 3.3 Configuración API (frontend)

- `frontend/src/config/api.ts`: base URL (dev: `http://localhost:9998`), timeouts, `createOrgHeaders(token, organizationId)`.
- Todas las peticiones autenticadas deben enviar `X-Organization-ID` cuando aplique (según reglas DobackSoft).

### 3.4 Permisos en frontend

- `UnifiedDashboard`: tabs visibles según `Permission.DASHBOARD_VIEW_MANAGER` y mapeo de rutas.
- `IngestionDashboard`: comprueba `user?.role === 'MANAGER'` (y en algunos casos email permitido).
- Filtros globales (`GlobalFiltersBar`): comportamiento distinto si `user?.role === 'MANAGER'` (ej. ocultar o limitar filtros).

---

## 4. Base de datos (Prisma)

### 4.1 Modelos relevantes para Manager

- **User:** `id`, `email`, `name`, `password`, `organizationId`, `role` (ADMIN | MANAGER | OPERATOR | VIEWER), `status`, etc. MANAGER siempre tiene `organizationId` no nulo.
- **Organization:** `id`, `name`, `apiKey`. Todas las entidades de negocio (Vehicle, Session, Park, etc.) tienen `organizationId`.
- **Vehicle, Session, Park, Geofence, Alert, etc.:** filtrados por `organizationId` cuando el usuario es MANAGER (vía `applyOrganizationFilter` o lógica equivalente en controllers).

### 4.2 Flujo de datos típico

1. Login → se devuelve `user.organizationId` y se guarda en contexto (frontend).
2. Cada request → backend lee `req.orgId` (del token o sesión) y aplica `WHERE organizationId = req.orgId` en Prisma para MANAGER.
3. Dashboard / sesiones / formación leen solo datos de esa organización.

---

## 5. Flujos E2E para automatización

### 5.1 Login como Manager

1. GET `http://localhost:5174/login`
2. Rellenar email: `manager@demo.com`, contraseña: `admin123` (según `iniciar.ps1`)
3. Submit → POST `/api/auth/login` → redirección a `/dashboard`

### 5.2 Navegación por vistas Manager

1. **Dashboard:** `/dashboard` → comprobar pestañas (KPIs, Puntos Negros, Velocidad, Sesiones, Tendencias).
2. **Formación – Visor:** `/formacion/visor` → comprobar carga del visor.
3. **Formación – Casos:** `/formacion/casos` → listado casos de estudio.
4. **Formación – Comparador:** `/formacion/comparador` → UI comparador.
5. **Formación – Subida manual:** `/formacion/subida-manual` → formulario subida.
6. **Ingesta:** `/ingestion` → solo si el usuario tiene permiso y (en algunos backends) email permitido.
7. **Mi Cuenta:** `/profile` → perfil y opciones de cuenta.

### 5.3 Comprobaciones backend

- Llamadas a `/api/dashboard/metrics`, `/api/stability/sessions`, etc. con header `X-Organization-ID` y JWT de MANAGER deben devolver solo datos de su organización.
- Llamadas sin `X-Organization-ID` o con organizationId de otra org deben fallar o devolver vacío para MANAGER.

---

## 6. Referencias de código

| Área | Archivo(s) |
|------|------------|
| Permisos MANAGER | `backend/src/types/permissions.ts` |
| Autorización | `backend/src/middleware/authorization.ts` |
| Menú y rutas Manager | `frontend/src/components/Navigation.tsx` |
| Rutas frontend | `frontend/src/routes.tsx` |
| Dashboard unificado | `frontend/src/pages/UnifiedDashboard.tsx` |
| API y headers | `frontend/src/config/api.ts` |
| Modelos User/Organization | `prisma/schema.prisma` |

---

Este documento sirve como base para pruebas E2E automatizadas (Chrome DevTools / agent-browser) y para mantener la coherencia entre backend, frontend y BBDD en la vista Manager.

---

## 7. Automatización

### 7.1 Playwright (recomendado en Windows)

Spec: `scripts/testing/e2e-manager-flows.spec.ts`

```powershell
$env:FRONTEND_URL="http://localhost:5174"
$env:BACKEND_URL="http://localhost:9998"
$env:E2E_MANAGER_EMAIL="manager@demo.com"
$env:E2E_MANAGER_PASSWORD="admin123"
npx playwright test scripts/testing/e2e-manager-flows.spec.ts
```

Cubre: login Manager, dashboard y pestañas, formacion/visor, formacion/casos, formacion/comparador, formacion/subida-manual, ingestion, profile.

### 7.2 agent-browser (skill)

Script: `scripts/testing/agent-browser-manager-flows.sh`

Ejecutar con agent-browser instalado (Git Bash o WSL):

```bash
export FRONTEND_URL=http://localhost:5174
export E2E_MANAGER_EMAIL=manager@demo.com
export E2E_MANAGER_PASSWORD=admin123
bash scripts/testing/agent-browser-manager-flows.sh
```

Ajustar refs `@e1`, `@e2`, `@e3` tras el primer `snapshot -i` en login según la salida del comando.
