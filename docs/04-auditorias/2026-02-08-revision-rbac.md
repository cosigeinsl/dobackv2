# Revisión RBAC y control de acceso (skill access-control-rbac)

**Fecha:** 2026-02-08  
**Alcance:** Backend – middleware de autorización, permisos y rutas protegidas.

---

## 1. Estado actual

### 1.1 Modelo de roles (AGENTS.md / reglas)

- **ADMIN:** acceso total; puede ver/cambiar cualquier organización.
- **MANAGER:** solo su organización y flota.
- **OPERATOR / VIEWER:** definidos en tipos y permisos; uso limitado en rutas.

### 1.2 Capas de autorización

| Capa | Archivo | Uso |
|------|---------|-----|
| Auth + org | `auth.ts` (`authenticate`), `requireOrg.ts` (`requireOrg`) | Mayoría de rutas: `authenticate` + `requireOrg`. |
| Roles | `auth.ts` (`authorize(roles)`), `authorization.ts` (`requireRole`) | `authorize` en `users.ts`; `requireRole` solo en tests. |
| Permisos granulares | `authorization.ts` + `types/permissions.ts` | `requirePermission(Permission.XXX)` en `systemStatus.ts` y `scheduledReports.ts`. |
| Permisos legacy (strings) | `permissions.ts` (`read:vehicles`, etc.) | **No usado en ninguna ruta.** |

### 1.3 Rutas que usan permisos granulares

- `systemStatus.ts`: `requirePermission(Permission.SYSTEM_STATUS_VIEW)`.
- `scheduledReports.ts`: `requirePermission` para REPORTES_VIEW_SCHEDULED, REPORTS_SCHEDULE, REPORTS_EDIT_SCHEDULED, REPORTS_DELETE_SCHEDULED.

### 1.4 Rutas con verificación de rol en handler (no middleware)

- **admin.ts:** solo `authenticate`; comprueba `req.user?.role !== 'ADMIN' && !== 'MANAGER'` dentro del handler. No usa `requireOrg`, por lo que `req.orgId` puede no estar definido para estas rutas.

### 1.5 Rutas con `requireAuth` legacy

- knowledge, settings, routeAnalysis, analytics, geofences: usan `requireAuth` en lugar de `authenticate` + `requireOrg` (según AGENTS.md conviene migrar a `authenticate` + `requireOrg`).

---

## 2. Recomendaciones (skill access-control-rbac)

### 2.1 Aplicadas en esta revisión

- **Rutas admin:** proteger con middleware de autorización (`requireRole` + `requireOrg`) en lugar de comprobar rol dentro del handler, y garantizar `req.orgId` para MANAGER.
- **Un solo criterio de autorización por ruta:** middleware en lugar de lógica duplicada en handlers.

### 2.2 Pendientes / mejoras futuras

- **Least privilege:** la mayoría de rutas solo exigen `authenticate` + `requireOrg`; no comprueban permiso recurso:acción. Valorar extender el uso de `requirePermission(Permission.XXX)` a más rutas sensibles.
- **Unificar permisos:** `permissions.ts` (strings) no se usa; considerar deprecar o integrar en el modelo de `types/permissions.ts`.
- **Migrar requireAuth:** sustituir `requireAuth` por `authenticate` + `requireOrg` en knowledge, settings, routeAnalysis, analytics, geofences.
- **Documentar permisos:** mantener `types/permissions.ts` (y frontend sincronizado) como fuente única de permisos documentados.

### 2.3 Buenas prácticas ya presentes

- **Default deny:** sin token o sin org válida se devuelve 401/403.
- **Multi-tenant:** `requireOrg` asigna `req.orgId`; handlers deben usar solo `req.orgId`.
- **ADMIN override:** solo en `requireOrg` (query/body `organizationId` para ADMIN).
- **Auditoría:** logs en `authorization.ts` y `requireOrg` para accesos denegados.

---

## 3. Cambios realizados (2026-02-08)

- **admin.ts:**
  - Añadidos `requireOrg` y `requireRole([UserRole.ADMIN, UserRole.MANAGER])` como middleware.
  - Eliminada la comprobación manual de rol dentro del handler (evitar duplicación y garantizar `req.orgId` vía `requireOrg`).

---

## 4. Referencias

- Skill: `access-control-rbac` (RBAC, least privilege, middleware de autorización).
- AGENTS.md: Auth (`authenticate` + `requireOrg`), multi-tenant (`req.orgId`), roles ADMIN/MANAGER.
- Backend: `backend/src/middleware/authorization.ts`, `backend/src/types/permissions.ts`, `backend/src/middleware/requireOrg.ts`.
