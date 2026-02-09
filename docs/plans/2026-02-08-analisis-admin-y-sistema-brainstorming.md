# Análisis: Administración y Sistema (brainstorming)

**Fecha:** 2026-02-08  
**Objetivo:** Analizar toda la aplicación con foco en el área "Administración y Sistema": qué existe, qué falta y qué se podría implementar.  
**Skill usada:** brainstorming (explorar estado actual antes de diseño/implementación).

---

## 1. Estado actual del Directorio (UI)

El **Directorio del Sistema** (página Inicio `/inicio`) y el menú de navegación exponen la sección **"Administración y Sistema"** con 4 ítems:

| Ítem en UI | Ruta | Componente que se renderiza | Permiso |
|------------|------|------------------------------|---------|
| Administración | `/administration` | `ManagerAdministration` | ADMIN |
| Config. Sistema | `/admin` | `UnifiedAdmin` | ADMIN (menú) |
| Observabilidad | `/observability` | `ObservabilityPage` | ADMIN (menú) |
| Base de Conocimiento | `/knowledge-base` | `KnowledgeBase` | ADMIN (permiso KNOWLEDGE_BASE_VIEW) |

Además existe **`AdministrationPage`** (tabs: Parques, Vehículos, Geocercas, Zonas) que **no está montada en ninguna ruta**: la ruta `/administration` usa `ManagerAdministration`, no `AdministrationPage`. Los componentes `ParksManagement`, `VehiclesManagement`, `GeofencesManagement`, `ZonesManagement` se usan solo dentro de `AdministrationPage`, por tanto no se muestran en la app actual.

---

## 2. Backend: qué hay realmente

### 2.1 Rutas bajo `/api/admin`

- **`PUT /api/admin/maintenance-mode`** — Activa/desactiva modo mantenimiento (solo ADMIN). Implementado en `backend/src/routes/admin.ts`.
- **`POST /api/admin/delete-all-data`** — Borrado total de datos de la organización (ADMIN o MANAGER, con confirmación).
- **`POST /api/admin/delete-vehicle-data`** — Borrado de datos de un vehículo (ADMIN o MANAGER, con confirmación).

No existen en el backend endpoints como `/api/admin/users`, `/api/admin/organizations`, `/api/admin/api-keys`, `/api/admin/feature-flags`, `/api/admin/security/*`, `/api/admin/audit/*`, `/api/admin/stats`, `/api/admin/settings`. El frontend tiene un cliente `AdminAPI` en `frontend/src/api/admin.ts` que llama a esos paths; el backend no los implementa.

### 2.2 Usuarios y organizaciones

- **Usuarios:** `backend/src/routes/users.ts` montado en `/api/users`. Incluye perfil, config, CRUD usuarios, roles, permisos, actividad. ADMIN/MANAGER según ruta.
- **Organizaciones:** `backend/src/routes/organizations.ts` existe con CRUD completo (organizaciones, config, usuarios por org, vehículos, eventos, reportes, facturación), pero **no está montado** en `backend/src/routes/index.ts`. Solo se usa en `index.refactored.ts` (no es el entrypoint actual de la app).

### 2.3 Otras rutas relevantes para admin

- **Parques:** `/api/parks` (parksRoutes).
- **Zonas:** `/api/zones` (zonesRoutes).
- **Geocercas:** `/api/geofences`, `/api/geofence-alerts`.
- **Vehículos:** rutas bajo dashboard/vehicles/upload, etc.
- **Observabilidad:** `/api/observability` (logs, métricas, health, alertas, tests, settings).
- **Configuración usuario:** `/api/settings` (preferencias).
- **Base de conocimiento:** `/api/knowledge`.
- **Modo mantenimiento (lectura):** `GET /api/system/maintenance-mode` (config/api.ts); escritura en `/api/admin/maintenance-mode`.

---

## 3. Frontend: páginas y datos

### 3.1 ManagerAdministration (`/administration`)

- Usa APIs reales: `/api/parks`, `/api/users`, `/api/users/config`, `/api/users/profile`.
- Funcionalidad: perfil propio, CRUD parques (nombre, identifier, geometry), lista de usuarios MANAGER de la org, configuración de notificaciones (email alerts/reports/daily summary). Incluye lógica de confirmación para eliminar parques.
- La ruta está protegida con `allowedRoles={['ADMIN']}`; el propio componente usa `usePermissions().isManager()` para mostrar contenido (parques, usuarios, config). Hay una pequeña incoherencia: la ruta es solo ADMIN pero la página habla de "Manager".

### 3.2 UnifiedAdmin (`/admin` — "Config. Sistema")

- **Usuarios, vehículos, departamentos y estadísticas del sistema son datos mock** (arrays y objetos definidos en el componente). No llama a `AdminAPI` ni a `/api/users`/`/api/organizations` para esa parte.
- Incluye la pestaña **Reportes automatizados** con el componente `AutomatedReportsManagement`, que sí puede usar APIs reales de reportes.
- Conclusión: la página "Config. Sistema" actúa como panel admin unificado pero con datos inventados para usuarios/vehículos/departamentos/stats; solo Reportes automatizados está conectado a backend real.

### 3.3 AdministrationPage (no montada)

- Cuatro tabs: Parques, Vehículos, Geocercas, Zonas.
- Usa los componentes reutilizables: `ParksManagement`, `VehiclesManagement`, `GeofencesManagement`, `ZonesManagement`.
- No aparece en `routes.tsx`; por tanto es código muerto desde el punto de vista de rutas.

### 3.4 Modo mantenimiento

- **MaintenanceGate** y **MaintenanceModeContext** leen el estado vía `GET /api/system/maintenance-mode`.
- El toggle para ADMIN está en el **menú de usuario** de la navegación (`Navigation.tsx`): `handleToggleMaintenance` llama a `setMaintenanceEnabled` (PUT `/api/admin/maintenance-mode`). Correcto y usable.

### 3.5 Observabilidad y Base de Conocimiento

- **ObservabilityPage:** usa `ObservabilityAPI` (logs, métricas, health, alertas, tests, export, etc.). Backend tiene rutas bajo `/api/observability`. Coherente.
- **KnowledgeBase:** listado, subida y borrado de documentos vía `/api/knowledge`. Coherente.
- **Settings:** preferencias de usuario (idioma, unidades, notificaciones, umbrales, etc.) con `/api/settings/preferences`. No es "config sistema" global; es por usuario.

---

## 4. Huecos detectados

1. **AdministrationPage y los 4 componentes de gestión**  
   AdministrationPage (Parques, Vehículos, Geocercas, Zonas) no está en ninguna ruta. Los componentes existen pero no se muestran. ManagerAdministration ya gestiona parques y usuarios; no reutiliza GeofencesManagement ni ZonesManagement.

2. **UnifiedAdmin con datos mock**  
   "Config. Sistema" sugiere parámetros globales y ajustes avanzados, pero la página muestra un panel con usuarios/vehículos/departamentos/stats inventados. El cliente `AdminAPI` apunta a `/api/admin/*` que no existe para esos recursos.

3. **Rutas de organizaciones no montadas**  
   El backend tiene un módulo completo de organizaciones (`organizations.ts`) que no está montado en el `index.ts` principal. La gestión multi-tenant desde la API (CRUD organizaciones, usuarios por org, etc.) no está disponible en la app que usa `routes/index.ts`.

4. **Nomenclatura y expectativas**  
   - "Administración" (gestión usuarios, organizaciones y parques) → `/administration` → ManagerAdministration: encaja con parques y usuarios de la org; no con "organizaciones" globales porque esa API no está montada.  
   - "Config. Sistema" (parámetros globales, variables de entorno, ajustes avanzados) → `/admin` → UnifiedAdmin: actualmente es un panel con mocks y reportes automatizados, no configuración global real.

5. **Permisos en rutas**  
   Observabilidad está en el menú solo para ADMIN, pero la ruta `/observability` usa `ProtectedRoute` sin `allowedRoles`, por lo que cualquier usuario autenticado podría acceder si conociera la URL. La coherencia sería restringir también por rol en la ruta.

---

## 5. Oportunidades de implementación

### 5.1 Unificar y dar uso a la gestión de entidades (Parques, Vehículos, Geocercas, Zonas)

- **Opción A:** Hacer que `/administration` renderice **AdministrationPage** en lugar de ManagerAdministration, y mover la lógica de perfil/usuarios MANAGER/config de notificaciones a otra pestaña o a una subsección (p. ej. "Mi organización").
- **Opción B:** Mantener ManagerAdministration en `/administration` y **añadir** dentro de ella las pestañas o secciones que usen `ParksManagement`, `VehiclesManagement`, `GeofencesManagement`, `ZonesManagement` (reutilizando los componentes existentes y las APIs de parques, vehículos, geofences, zones que ya existen).
- **Opción C:** Dejar ManagerAdministration como está y montar **AdministrationPage** en otra ruta (p. ej. `/admin/entities` o `/administration/entities`) solo para ADMIN, dedicada a Parques, Vehículos, Geocercas, Zonas.

Recomendación: **B** para no duplicar conceptos y tener una sola "Administración" con parques, vehículos, geocercas, zonas y lo que ya tiene Manager (perfil, usuarios MANAGER, notificaciones).

### 5.2 Conectar "Config. Sistema" a datos reales o renombrar

- **Opción A:** Sustituir los mocks de UnifiedAdmin por llamadas a APIs reales: usuarios vía `/api/users`, organizaciones vía `/api/organizations` cuando se monte esa ruta, y estadísticas desde un endpoint nuevo o existente (p. ej. dashboard/observability). Así "/admin" se convierte en un panel admin real.
- **Opción B:** Renombrar "Config. Sistema" en el directorio y menú a algo como "Panel Admin" o "Resumen Admin" y dejar claro que incluye reportes automatizados y (cuando existan) métricas/stats reales; reducir o eliminar los mocks que no tengan backend.
- **Opción C:** Crear una página específica de "Configuración Sistema" con: toggle de modo mantenimiento (ya existe en menú), variables/parámetros globales si el backend los expone, y enlace a Observabilidad. Dejar UnifiedAdmin como panel resumen solo con datos reales.

Recomendación: **A** si se montan `/api/organizations` y se añade (o reutiliza) un endpoint de stats; **B** como paso intermedio si no se quiere tocar backend aún.

### 5.3 Montar rutas de organizaciones

- En `backend/src/routes/index.ts`, importar y montar `organizationsRoutes` en `/api/organizations` (con `authenticate` y `authorize(['ADMIN'])` según corresponda, como en `index.refactored.ts`). Así el frontend puede usar `/api/organizations` para CRUD de organizaciones y el AdminAPI podría adaptarse a estos paths en lugar de `/api/admin/organizations`.

### 5.4 Alinear frontend AdminAPI con backend

- O bien implementar en backend los endpoints que espera `api/admin.ts` bajo `/api/admin/*` (users, organizations, api-keys, feature-flags, security, audit, stats, settings), o bien cambiar el frontend para usar solo las rutas existentes: `/api/users`, `/api/organizations` (cuando existan), `/api/parks`, etc. Evitar mantener un cliente que llame a paths que no existen.

### 5.5 Restricción de Observabilidad por rol

- Añadir `allowedRoles={['ADMIN']}` (o el rol que corresponda) a la ruta `/observability` para que coincida con el menú y no se pueda acceder sin rol admin.

### 5.6 Documentar y limpiar

- Documentar en AGENTS.md o en docs de admin: qué ruta es "Administración" (gestión de org/parques/usuarios) y qué ruta es "Config. Sistema" / Panel Admin.
- Si se consolida todo en ManagerAdministration + componentes de Parques/Vehículos/Geocercas/Zonas, valorar deprecar o eliminar `AdministrationPage` para evitar dos fuentes de verdad.

---

## 6. Resumen ejecutivo

| Área | Qué hay | Qué falta | Acción sugerida |
|-----|---------|-----------|------------------|
| Administración (gestión) | ManagerAdministration con parques, usuarios MANAGER, notificaciones; APIs parques y usuarios | Geocercas y Zonas no integradas en esa página; AdministrationPage sin uso | Integrar Parques/Vehículos/Geocercas/Zonas en ManagerAdministration o montar AdministrationPage |
| Config. Sistema | UnifiedAdmin con mocks + AutomatedReportsManagement | Datos reales; alineación con backend | Conectar a /api/users (y /api/organizations si se montan) o renombrar y simplificar |
| Backend admin | maintenance-mode, delete-all-data, delete-vehicle-data | /api/admin/users, organizations, stats, etc. | Montar organizations; unificar criterio: o implementar /api/admin/* o usar solo /api/users y /api/organizations |
| Modo mantenimiento | Toggle en menú usuario para ADMIN; API PUT/GET | Nada crítico | Dejar como está |
| Observabilidad / Knowledge / Settings | Páginas y APIs coherentes | Restricción por rol en ruta Observabilidad | Añadir allowedRoles en ruta /observability |

Este documento sirve como base para decidir el siguiente paso (por ejemplo: unificar administración en una sola página, montar organizaciones, o sustituir mocks en UnifiedAdmin) y luego bajar a diseño detallado por feature en `docs/plans/YYYY-MM-DD-<tema>-design.md`.
