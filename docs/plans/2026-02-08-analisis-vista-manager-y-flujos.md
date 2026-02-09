# Análisis: Vista Manager y flujos Backend, Frontend y BBDD

**Fecha:** 2026-02-08  
**Objetivo:** Entender la aplicación DobackSoft/StabilSafe V3 centrándose en la vista de MANAGER y todos sus flujos (backend, frontend, base de datos).

---

## 1. Resumen ejecutivo

- **Roles:** ADMIN (acceso total), MANAGER (solo su organización y flota), OPERATOR y VIEWER (definidos en permisos, uso futuro).
- **Manager** ve un menú reducido (dashboard tabs), accede solo a datos de su `organizationId`, y tiene una página específica de administración (`ManagerAdministration`) que actualmente presenta **inconsistencias** con el backend y la BBDD.
- **Flujo de organización:** `authenticate` → `requireOrg` → `req.orgId`; MANAGER no puede solicitar otra organización.

---

## 2. Backend

### 2.1 Autenticación y organización

- **Middleware:** `authenticate` (JWT/cookies) y `requireOrg` (asigna `req.orgId`).
- **Fuente de org:** `req.orgId` (y por compatibilidad `req.user.organizationId`) desde token/BD.
- **Reglas:**
  - ADMIN: puede usar `organizationId` en query/body para ver cualquier org.
  - MANAGER: solo su org; si pide otra → 403.

Archivos clave:

- `backend/src/middleware/auth.ts` – JWT, sesión.
- `backend/src/middleware/requireOrg.ts` – Validación de organización y `req.orgId`.

### 2.2 Autorización por rol y permisos

- **Rutas:** `requireRole([UserRole.ADMIN])`, `requirePermission(Permission.XXX)`, `requireOrganizationAccess()`, `applyOrganizationFilter()`.
- **Permisos MANAGER** (resumen): dashboard (manager), vehículos (ver, asignar parque), sesiones (ver, exportar), estabilidad (puntos negros, exportar), operaciones (ver, alertas, mantenimiento), reportes (ver, exportar, programar, ver/editar programados), alertas (ver, configurar, resolver, historial), usuarios (ver, crear MANAGER, editar propio), parques (ver, crear, editar, asignar vehículos), organizaciones (ver config).

Definición:

- `backend/src/types/permissions.ts` – Enum `Permission` y `rolePermissions[UserRole.MANAGER]`.
- `backend/src/middleware/authorization.ts` – Middlewares por rol/permiso/org.

### 2.3 Rutas usadas por la vista Manager

| Recurso    | Ruta (ej.)        | Protección              | Filtro org                          |
|-----------|-------------------|-------------------------|-------------------------------------|
| Parques   | GET/POST /api/parks | authenticate + requireOrg | Sí (req.orgId)                     |
| Usuarios  | GET /api/users    | authorize(['ADMIN'])    | —                                   |
| Perfil    | PUT /api/users/profile | authenticate           | Implícito (usuario actual)          |
| Config    | GET/PUT /api/users/config | (revisar si existe ruta) | Implícito                        |

**Problemas detectados:**

1. **GET /api/users**  
   En `backend/src/routes/users.ts`, `router.get('/', authorize(['ADMIN']), controller.getUsers)`. Un MANAGER que llame a `GET /api/users?organizationId=...` recibe **403**. La página `ManagerAdministration` hace `fetchUsers()` contra ese endpoint → los managers no pueden listar usuarios de su organización.

2. **POST /api/parks**  
   En `backend/src/routes/parks.ts`, crear parque exige `name`, `identifier`, `geometry` (y opcionalmente `geometryPostgis`). El modelo Prisma `Park` tiene: `name`, `identifier`, `geometry`, `organizationId`; **no** hay `address` ni `capacity`.  
   `ManagerAdministration` envía `name`, `address`, `capacity`, `organizationId` → el backend devuelve **400** (name, identifier y geometry requeridos) y el modelo no tiene address/capacity.

3. **PUT /api/parks/:id**  
   El backend actualiza `name`, `identifier`, `geometry`. La UI de manager edita nombre, dirección y capacidad → desalineación de datos y validación.

---

## 3. Frontend

### 3.1 Rutas y layout

- **Ruta única:** `/administration` → componente `ManagerAdministration` (todos los usuarios autenticados que accedan a la URL).
- **Layout:** `MainLayout` (navbar + barra de filtros cuando aplica + contenido). No hay ruta distinta para “admin completo” vs “admin manager”; la misma URL sirve a ambos, y el contenido de la página depende del rol (la página está pensada para MANAGER).

### 3.2 Navegación para MANAGER

- **Criterio:** `useDashboardMenu = isManager || (isDemoOrg && !isAdmin)`.
- Cuando es MANAGER se usan **dashboardTabs**, no el menú completo.
- **dashboardTabs** incluye: Panel de Control, Puntos Negros, Velocidad, Sesiones, Visor Operativo, Casos de estudio, Comparador, Subida manual.
- **“Administración”** solo está en ítems/categorías con `allowedRoles: [UserRole.ADMIN]`, por tanto **no aparece en el menú del MANAGER**.

Consecuencia: un MANAGER **no tiene enlace en la UI** a `/administration`; solo puede llegar escribiendo la URL. La intención del diseño (módulo de administración para MANAGER) no se refleja en la navegación.

### 3.3 Página ManagerAdministration

- **Tabs:** Mi Perfil, Parques/Talleres, Usuarios, Configuración.
- **APIs llamadas:**
  - `GET /api/parks?organizationId=...` – listar parques (correcto, con requireOrg).
  - `GET /api/users?organizationId=...` – listar usuarios (falla 403 para MANAGER).
  - `GET /api/users/config` – preferencias (asumiendo que existe y acepta MANAGER).
  - `PUT /api/users/profile` – actualizar perfil.
  - `POST /api/parks` – cuerpo incompatible (address, capacity; falta identifier, geometry).
  - `PUT /api/parks/:id` – mismo desajuste.
  - `DELETE /api/parks/:id` – correcto en concepto; backend filtra por org.
  - `POST /api/users` – crear usuario; en backend está bajo `authorize(['ADMIN'])`, por tanto 403 para MANAGER.

Resumen: **solo** el listado de parques y el perfil/config (si las rutas de config existen y permiten MANAGER) son viables hoy; parques crear/editar y toda la pestaña Usuarios fallan por backend/permisos y por modelo de datos.

### 3.4 Configuración de API

- **Base URL:** `frontend/src/config/api.ts` – `getApiBaseUrl()` (env, prod relativo, dev localhost:9998). Cumple reglas del proyecto (no hardcodear URLs).
- **Headers:** El cliente debe enviar el token; `organizationId` en params/body según diseño. No se hardcodea organización en la URL base.

---

## 4. Base de datos (Prisma)

### 4.1 Modelos relevantes para Manager

- **User:** id, email, name, password, organizationId, role (ADMIN/MANAGER/OPERATOR/VIEWER), status, permissions, managedParks, etc. Relación con `Organization`.
- **Organization:** id y demás campos.
- **Park:** id, name, **identifier**, **geometry**, organizationId, geometry_postgis. **No** hay campos `address` ni `capacity`.
- **UserConfig:** userId, notificationPreferences, reportPreferences, language, timezone.

La UI de ManagerAdministration asume parques con “dirección” y “capacidad”, que no existen en el esquema actual.

### 4.2 Filtrado por organización

- En backend, las consultas que deben restringirse por organización usan `req.orgId` (por ejemplo en `parks.ts`: `where: { organizationId }`). MANAGER solo obtiene datos de su org porque `requireOrg` fija `req.orgId` a la suya.

---

## 5. Flujos end-to-end (Manager)

### 5.1 Login → Dashboard

1. Login (email/password o OAuth) → backend devuelve JWT y datos de usuario (incl. role, organizationId).
2. Frontend guarda token y usuario; AuthContext expone user (role, organizationId, etc.).
3. Redirección a `/dashboard`.
4. Navegación: si `user.role === MANAGER` se muestra el menú de dashboard (tabs); no se muestra “Administración”.

### 5.2 Acceso a “Administración” (Manager)

1. Manager escribe manualmente `/administration` o llega por un enlace externo.
2. Ruta `/administration` → `ManagerAdministration` dentro de `ProtectedRoute`.
3. **Mi Perfil:** PUT profile y posiblemente config → puede funcionar si las rutas existen y aceptan MANAGER.
4. **Parques:** GET lista OK; crear/editar fallan por validación y modelo (identifier, geometry; no address/capacity).
5. **Usuarios:** GET y POST devuelven 403 (solo ADMIN en users.ts).

### 5.3 Panel de Control y resto de módulos para Manager

- Dashboard, Puntos Negros, Velocidad, Sesiones, Formación (visor, casos, comparador, subida manual), Ingesta automática (si tiene permiso): las rutas backend que usan `requireOrg` y opcionalmente `applyOrganizationFilter` devuelven solo datos de la organización del manager. El flujo es coherente siempre que el frontend envíe el mismo organizationId (o no envíe otra org, usando la del usuario).

---

## 6. Inconsistencias y recomendaciones

| Problema | Dónde | Recomendación |
|----------|--------|----------------|
| MANAGER no ve enlace a Administración | Navigation: “Administración” solo ADMIN | Añadir ítem “Administración” o “Mi administración” con `allowedRoles: [UserRole.ADMIN, UserRole.MANAGER]` y path `/administration` (o redirigir ADMIN a otra ruta de admin completo si se desea separar). |
| GET/POST /api/users solo ADMIN | backend/src/routes/users.ts | Para MANAGER: nueva ruta o condición que permita listar/crear usuarios de su organización (solo rol MANAGER), con filtro estricto por `req.orgId`. |
| POST/PUT parques: body y modelo | Frontend ManagerAdministration + backend parks.ts + Prisma Park | Opción A: Ampliar modelo Park con address y capacity (y migración) y aceptarlos en API; Opción B: Cambiar la UI a identifier + geometry (p. ej. mapa o coordenadas) y quitar address/capacity. |
| Crear parque desde UI manager | ManagerAdministration envía name, address, capacity | Mientras no haya address/capacity en BD, generar `identifier` desde name (o campo obligatorio en formulario) y enviar geometry por defecto o desde mapa; o deshabilitar alta de parques en vista manager hasta alinear modelo y API. |

---

## 7. Checklist de verificación (reglas DobackSoft)

- [x] API: uso de `frontend/src/config/api.ts` (no URLs hardcodeadas).
- [x] Logging: uso de `logger` en el código revisado (no console.log).
- [x] organizationId en requests y filtrado por organización en backend.
- [x] Puertos: backend 9998, frontend 5174 (referenciados en config).
- [x] Menú oficial V3: módulos respetados; la diferencia ADMIN/MANAGER es por permisos y visibilidad de ítems.
- [ ] Flujo Manager Administración: actualmente roto en listado/creación de usuarios y en crear/editar parques por permisos y modelo de datos; requiere los ajustes anteriores.

---

## 8. GEO Content Score (skill content-scoring)

El contenido evaluado es el que ve un **MANAGER** en la aplicación: textos de la página **ManagerAdministration**, etiquetas de pestañas, botones y mensajes, y la navegación (tabs del dashboard). No es contenido de marketing ni landing; se interpreta como “contenido de producto” para claridad, intención y usabilidad.

```
┌─────────────────────────────────────────────────────────────┐
│  📊 GEO CONTENT SCORE (Contenido vista Manager)             │
├─────────────────────────────────────────────────────────────┤
│                                                             │
│  OVERALL SCORE: 52/100                                      │
│  ██████████░░░░░░░░░░░░░░░░░░  52%                          │
│                                                             │
│  BREAKDOWN                                                  │
│  ─────────                                                  │
│  1. Ranking Emphasis    ██░░░░░░░░  2/10  (no aplica)      │
│  2. User Intent         ████████░░  8/10  ✓ Objetivo claro │
│  3. Competitive Diff    ██░░░░░░░░  2/10  (interno)         │
│  4. Social Proof        ░░░░░░░░░░  0/10  (no aplica)      │
│  5. Narrative           ██████░░░░  6/10  ✓ Flujo lógico  │
│  6. Authority           ███████░░░  7/10  ✓ Tono profesional│
│  7. USPs                ████░░░░░░  4/10  (funcional)       │
│  8. Urgency             ░░░░░░░░░░  0/10  (no aplica)       │
│  9. Scannable           ████████░░  8/10  ✓ Tabs, tablas    │
│  10. Factual            ██████░░░░  6/10  ⚠️ Mensajes genéricos│
│                                                             │
│  TOP PRIORITIES (para mejorar contenido/UX)                  │
│  ──────────────                                             │
│  1. Mensajes de error/éxito específicos (no solo "alert")  │
│  2. Textos de ayuda o tooltips en formularios (Parques/Usuarios)│
│  3. Añadir enlace visible "Administración" para MANAGER      │
│                                                             │
│  EVIDENCE                                                   │
│  ────────                                                   │
│  ✓ "Gestión de perfil, parques y usuarios" (intención clara) │
│  ✓ Tabs: Mi Perfil, Parques/Talleres, Usuarios, Config      │
│  ✗ Uso de alert() para éxito/error (poco profesional)       │
│  ✗ Sin acceso desde menú para MANAGER                        │
└─────────────────────────────────────────────────────────────┘
```

**Nota:** Los criterios 1, 2, 3, 4 y 8 (ranking, competitive diff, social proof, urgency) son poco aplicables a una pantalla de administración interna; la puntuación baja en esos no indica un fallo de contenido, sino que el contexto es operativo, no comercial. Los criterios útiles para mejorar son **User Intent**, **Scannable** y **Factual** (mensajes claros y precisos).

---

*Documento generado a partir del análisis del código en feature/formacion (backend, frontend, prisma).*
