# Brainstorming: Modo mantenimiento (pantalla amigable para no-admin, admin sigue trabajando)

**Objetivo:** Cuando el sistema esté en "modo mantenimiento", los usuarios que no sean ADMIN vean una pantalla amigable (mensaje, posible hora estimada), mientras que los ADMIN puedan seguir usando la aplicación con normalidad.

---

## 1. Contexto y anclaje al repo

### 1.1 Rutas y auth actuales

| Elemento | Archivo / dato |
|----------|----------------|
| Rutas protegidas | Todas bajo `<Route element={<MainLayout />}>` en `frontend/src/routes.tsx`; entrada por `ProtectedRoute` que solo comprueba `isAuthenticated`. |
| Rol de usuario | `user.role` (`UserRole.ADMIN` | MANAGER | OPERATOR | VIEWER | USER); `useAuth().isAdmin()` en `frontend/src/contexts/AuthContext.tsx` (usa `authService.hasRole('ADMIN')`). |
| Layout principal | `frontend/src/components/Layout/MainLayout.tsx`: renderiza `Navigation` + barra de filtros + `<Outlet />`. No hay comprobación de "modo mantenimiento". |
| Ruta `/maintenance` existente | Apunta a **MaintenanceManager** (módulo Operaciones: tareas de mantenimiento de vehículos). No es "modo mantenimiento del sistema". Para evitar confusión, la pantalla amigable de modo mantenimiento puede ser una ruta distinta, p. ej. `/en-mantenimiento` o un componente full-screen sin ruta (gate que reemplaza el contenido). |

### 1.2 Dónde leer el flag "modo mantenimiento"

- **Backend:** No existe hoy un endpoint de "maintenance mode". Existe `GET /api/health` y `GET /health` en `backend/src/config/server.ts` (estado del sistema, sin flag de mantenimiento).
- **Opciones:**
  - **A)** Endpoint nuevo tipo `GET /api/system/config` o `GET /api/system/maintenance` que devuelva `{ maintenanceMode: boolean, message?: string, estimatedEnd?: string }`. Requiere backend + posible persistencia (env, Redis o tabla).
  - **B)** Variable de entorno (p. ej. `VITE_MAINTENANCE_MODE=true`). Solo útil si el modo se activa en build/deploy; no permite activar/desactivar sin redeploy.
  - **C)** Híbrido: backend como fuente de verdad (activar/desactivar sin redeploy); front puede usar `config/api.ts` para la URL del endpoint.

Para que los ADMIN sigan trabajando y el resto vea la pantalla amigable, el front debe:
1. Saber si "modo mantenimiento" está activo (API o env).
2. Conocer el rol del usuario ya autenticado (`user.role` / `isAdmin()`).
3. Si `maintenanceMode === true` y el usuario no es ADMIN → mostrar pantalla amigable; en caso contrario → mostrar la app normal.

---

## 2. Enfoques posibles (trade-offs)

### Enfoque A: Gate dentro de MainLayout (recomendado)

- **Idea:** Dentro de `MainLayout`, antes de pintar navegación y `<Outlet />`, un componente tipo `MaintenanceGate`: si la API (o env) dice que hay mantenimiento y `!isAdmin()`, renderizar una pantalla full-screen amigable; si no, renderizar `children` (el layout normal).
- **Ventajas:** Un solo punto de decisión; todas las rutas protegidas pasan por MainLayout; no toca rutas ni ProtectedRoute. Los ADMIN no ven nunca la pantalla de mantenimiento.
- **Inconvenientes:** Hay que definir cómo se obtiene el flag (endpoint o env) y manejar loading/error (ej. si la API falla, decidir si considerar "sin mantenimiento" o mostrar mensaje genérico).

### Enfoque B: Ruta dedicada + redirección

- **Idea:** Ruta `/en-mantenimiento` con un componente `MaintenanceModePage`. Un wrapper (o middleware de rutas) que, si hay mantenimiento y el usuario no es ADMIN, redirige a `/en-mantenimiento`; los ADMIN no son redirigidos.
- **Ventajas:** URL clara para "estoy en modo mantenimiento"; el usuario puede guardar el enlace o ver la URL.
- **Inconvenientes:** Más lógica de redirección (evitar bucles, tratar deep links); si el flag se desactiva, hay que redirigir de vuelta a `/dashboard` o a la ruta original.

### Enfoque C: Solo variable de entorno en front

- **Idea:** `VITE_MAINTENANCE_MODE=true`; en MainLayout, si esa variable es true y el usuario no es ADMIN, mostrar pantalla amigable.
- **Ventajas:** Muy simple; no requiere backend.
- **Inconvenientes:** Para activar/desactivar hay que cambiar env y volver a construir o inyectar en runtime (si el host lo permite); menos flexible.

**Recomendación:** Enfoque A (Gate en MainLayout), con el flag obtenido por **endpoint en backend** (para poder activar/desactivar sin redeploy). Si en una primera fase no quieres tocar backend, se puede usar env (Enfoque C) y luego sustituir por la API.

---

## 3. Diseño en una página (feature: Modo mantenimiento)

### 3.1 Alcance

- **Una sola feature:** "Modo mantenimiento": cuando está activo, no-admin ve pantalla amigable; admin sigue trabajando.
- **Rutas:** No se añade una ruta obligatoria en el menú V3; opcionalmente una ruta `/en-mantenimiento` solo para mostrar la pantalla (acceso por redirección, no por menú).
- **Componentes a tocar o crear:**
  - **Nuevo:** `frontend/src/components/MaintenanceGate.tsx`: llama a la API (o lee env), usa `useAuth().isAdmin()`, si `maintenanceMode && !isAdmin()` renderiza la pantalla amigable, si no renderiza `children`.
  - **Nuevo (opcional):** `frontend/src/pages/MaintenanceModePage.tsx`: pantalla full-screen con mensaje, icono, posible hora estimada y estilo alineado con Login/DobackSoft.
  - **Modificar:** `frontend/src/components/Layout/MainLayout.tsx`: envolver el contenido actual en `<MaintenanceGate>{ ... }</MaintenanceGate>`.
- **Backend (opcional pero recomendado):** Endpoint `GET /api/system/maintenance` (o `/api/system/config`) que devuelva `{ maintenanceMode: boolean, message?: string, estimatedEnd?: string }`. Fuente del flag: variable de entorno en el servidor (ej. `MAINTENANCE_MODE=true`) o futura tabla/Redis. Middleware: sin auth o con auth; si es con auth, el backend puede no exigir org para esta ruta de sistema. Respuesta debe ser rápida (caché o solo lectura de env).

### 3.2 Flujo

1. Usuario ya autenticado entra en cualquier ruta protegida → se renderiza `MainLayout`.
2. `MainLayout` renderiza `MaintenanceGate`.
3. `MaintenanceGate`: (1) obtiene el flag (API o env), (2) lee `isAdmin()`. Si `maintenanceMode && !isAdmin()` → muestra `MaintenanceModePage` (pantalla amigable). Si no → renderiza `children` (resto del layout con navegación y `<Outlet />`).
4. Usuario ADMIN: siempre ve `children` aunque el modo mantenimiento esté activo.
5. Usuario no-admin con modo mantenimiento activo: solo ve la pantalla amigable (sin menú ni contenido de la app).

### 3.3 Contrato API (si se implementa backend)

- **Request:** `GET /api/system/maintenance`  
  Headers: opcional `Authorization` (si el endpoint es público para no autenticados, no hace falta; si quieres que solo usuarios autenticados vean el estado, usas auth). No requiere `organizationId` porque es configuración global del sistema.
- **Response 200:**  
  `{ "maintenanceMode": true | false, "message": "Mensaje opcional para mostrar", "estimatedEnd": "2026-02-08T20:00:00Z" }`  
  Si no hay mensaje/hora, el front usa textos por defecto.
- **Roles:** El endpoint no filtra por rol; el front decide quién ve la pantalla según `isAdmin()`. Solo ADMIN puede seguir usando la app cuando `maintenanceMode === true`.

### 3.4 Pantalla amigable (MaintenanceModePage)

- Contenido: icono (herramientas o reloj), título tipo "Sistema en mantenimiento", texto breve, opcional "Volveremos sobre las X" o "Tiempo estimado: …". Sin menú ni filtros. Opcional: botón "Cerrar sesión" que llame a logout y redirija a `/login`.
- Estilo: coherente con Login (colores, tipografía DobackSoft); full-screen, centrado.
- Sin dependencias de rutas internas; puede ser una ruta `/en-mantenimiento` a la que el Gate redirija o un componente que el Gate renderice directamente (Enfoque A puro = renderizar componente, no redirigir).

### 3.5 Criterios de aceptación

- Con modo mantenimiento activo y usuario no-admin: se muestra solo la pantalla amigable (sin acceso al resto de la app).
- Con modo mantenimiento activo y usuario ADMIN: la app funciona con normalidad (menú, dashboard, etc.).
- Con modo mantenimiento inactivo: todos los usuarios autenticados ven la app normal.
- Si la petición del flag falla (red/error): comportamiento definido (ej. considerar "modo mantenimiento inactivo" para no bloquear a nadie, o mostrar mensaje "No se pudo comprobar el estado"; recomendación: inactivo por defecto en error).
- Usa `config/api.ts` para la URL del endpoint si se usa API; usa `logger` en lugar de `console.log`.

---

## 4. Verificaciones en repo

| Verificación | Resultado |
|--------------|-----------|
| Rol ADMIN | `AuthContext`: `user.role`, `isAdmin()`; `UserRole.ADMIN` en `frontend/src/types/auth.ts`. |
| Punto de inyección | Todas las rutas protegidas pasan por `MainLayout`; es el lugar idóneo para el Gate. |
| Ruta `/maintenance` | Existe y corresponde al módulo Operaciones (MaintenanceManager); no se reutiliza para "modo mantenimiento". Se usa nombre distinto (p. ej. pantalla "en mantenimiento" o ruta `/en-mantenimiento`) para no confundir. |
| Endpoint sistema | No existe hoy `GET /api/system/maintenance`; hay que crearlo o usar solo env en front. |
| organizationId | No aplica al flag de modo mantenimiento (es global); el resto de la app sigue filtrando por organización. |

---

## 5. Implementación por slices

### Slice 1 (MVP sin backend)

- Añadir en `config/api.ts` (opcional) una constante para el futuro endpoint, o usar solo env `VITE_MAINTENANCE_MODE`.
- Crear `MaintenanceModePage.tsx` (pantalla amigable).
- Crear `MaintenanceGate.tsx`: si `import.meta.env.VITE_MAINTENANCE_MODE === 'true'` y `!isAdmin()` → mostrar `MaintenanceModePage`; si no → `children`.
- En `MainLayout.tsx`, envolver el contenido en `<MaintenanceGate>...</MaintenanceGate>`.
- Criterio: con `VITE_MAINTENANCE_MODE=true` y usuario MANAGER/VIEWER se ve solo la pantalla; con ADMIN se ve la app.

### Slice 2 (backend + front)

- Backend: `GET /api/system/maintenance` que lee `process.env.MAINTENANCE_MODE` (o similar) y devuelve `{ maintenanceMode, message?, estimatedEnd? }`. Sin auth o con auth; sin `organizationId`. Registrar ruta en `backend/src/routes/index.ts` (o módulo `system`).
- Front: en `MaintenanceGate`, usar `useQuery` o fetch a ese endpoint (URL desde `config/api.ts`); en loading mostrar spinner; en error considerar `maintenanceMode: false`. Mostrar `message` y `estimatedEnd` en `MaintenanceModePage` si vienen en la respuesta.

### Slice 3 (opcional)

- Panel admin para activar/desactivar modo mantenimiento (requiere persistencia: env reinicio, Redis o tabla y endpoint PATCH).
- Cache corto en front (ej. 60 s) para no llamar a la API en cada navegación.

---

## 6. Checklist V3

| Check | Estado | Motivo |
|-------|--------|--------|
| ¿Respeta modularidad? | ✅ | Un solo gate y una pantalla; no mezcla con módulo Operaciones. |
| ¿Módulo en menú oficial V3? | N/A | No es un módulo del menú; es estado global que condiciona la vista. |
| ¿Roles aplicados (ADMIN/MANAGER)? | ✅ | Solo ADMIN puede usar la app cuando el modo está activo. |
| ¿Usa `config/api.ts`? | ✅ | URL del endpoint de sistema en config. |
| ¿Usa `logger`? | ✅ | Logs en Gate (error de API, modo activo/inactivo). |
| ¿organizationId? | N/A | Endpoint de sistema global; no filtra por org. |
| ¿Compatible con `iniciar.ps1`? | ✅ | Sin cambios de puertos ni scripts. |

---

*Documento listo para implementación: se puede empezar por Slice 1 (env + Gate + pantalla) y luego añadir el endpoint en backend (Slice 2).*

---

## 7. Implementación Slice 1 (opción a) – Hecho

- **MaintenanceModePage.tsx:** Pantalla full-screen con mensaje "Sistema en mantenimiento", botón "Cerrar sesión". Estilo alineado con Login (fondo #f8fafc, acento #ef4444).
- **MaintenanceGate.tsx:** Lee `VITE_MAINTENANCE_MODE === 'true'` o `'1'`; si está activo y `!isAdmin()` → muestra `MaintenanceModePage`; si no → renderiza `children`.
- **MainLayout.tsx:** Contenido envuelto en `<MaintenanceGate>...</MaintenanceGate>`.

**Cómo activar el modo mantenimiento:** En el frontend, definir la variable de entorno antes del build o en el host (según cómo sirvas el front):
- Build: `VITE_MAINTENANCE_MODE=true npm run build` (o en `.env.production` / `.env.local`: `VITE_MAINTENANCE_MODE=true`).
- Para probar en desarrollo: en `frontend/.env` o `frontend/.env.local` añadir `VITE_MAINTENANCE_MODE=true`, reiniciar el dev server.

**Cómo desactivar:** Quitar la variable o poner `VITE_MAINTENANCE_MODE=false` y volver a construir o reiniciar el servidor de desarrollo.
