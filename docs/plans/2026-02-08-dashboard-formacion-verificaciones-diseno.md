# Plan de diseño: verificaciones en repo + feature elegida + checklist V3

**Fecha:** 2026-02-08  
**Objetivo:** Anclar análisis de rutas dashboard/formación a la verdad del repo y dejar una feature lista para implementar sin inventar (Cursor-ready).

---

## 1. Verificaciones obligatorias en repo

Resultados de búsqueda real en el código (no asumidos).

### 1.1 Rutas ↔ componentes

| Ruta | Componente (archivo real) | Permiso |
|------|---------------------------|---------|
| `/login` | `frontend/src/pages/Login.tsx` | Público |
| `/dashboard` | `frontend/src/pages/UnifiedDashboard.tsx` → tab 0 | `Permission.DASHBOARD_VIEW_MANAGER` |
| `/dashboard/puntos-negros` | `UnifiedDashboard.tsx` → `BlackSpotsTab` (`frontend/src/components/stability/BlackSpotsTab.tsx`) | `Permission.STABILITY_VIEW_BLACK_SPOTS` |
| `/dashboard/velocidad` | `UnifiedDashboard.tsx` → `SpeedAnalysisTab` (`frontend/src/components/speed/SpeedAnalysisTab.tsx`) | `Permission.STABILITY_VIEW_BLACK_SPOTS` |
| `/dashboard/sesiones` | `UnifiedDashboard.tsx` → `SessionsAndRoutesView` (`frontend/src/components/sessions/SessionsAndRoutesView.tsx`) | `Permission.SESSIONS_VIEW` |
| `/formacion/visor` | `frontend/src/pages/formacion/VisorFormacionPage.tsx` → `SessionsAndRoutesView` | Mismo menú; acceso según navegación |
| `/formacion/casos` | `frontend/src/pages/formacion/CasosEstudioPage.tsx` | `allowedRoles: [UserRole.ADMIN]` en `Navigation.tsx` |
| `/formacion/comparador` | `frontend/src/pages/formacion/ComparisonPage.tsx` | Menú Formación |

### 1.2 Endpoints usados (path exacto)

| Área | Endpoint | Uso | organizationId |
|------|----------|-----|----------------|
| Puntos negros | `GET /api/hotspots/critical-points` | `useBlackSpotsData` → `useUnifiedDataLoader.ts` (URL construida con params) | Query param desde `useGlobalFilters` → `getApiQuery()` |
| Puntos negros | `GET /api/hotspots/ranking` | Idem | Idem |
| Velocidad | `frontend/src/config/api.ts` → `SPEED_ENDPOINTS.SUMMARY`, `.VIOLATIONS`, `.CRITICAL_ZONES` | `useSpeedData` (useUnifiedDataLoader) | Headers vía `apiService` (interceptor `X-Organization-ID`) |
| Sesiones / visor | `GET /api/sessions/timeline?sessionIds=`, `GET /api/session-route/:sessionId`, etc. | `SessionsAndRoutesView`, `useSessionsTimeline`, `useSessionRoute` | `user?.organizationId` en hooks; header en `api.ts` |
| Casos de estudio | `GET/POST/PUT/DELETE /api/case-studies`, `POST /api/case-studies/:id/favorite` | `frontend/src/services/caseStudies.ts`, `CasosEstudioPage.tsx`, `SaveCaseStudyModal.tsx` | Backend: `requireOrg` + `user?.organizationId` en cada handler |
| Formación PDF | `POST /api/formacion/reports/generate` | `useFormacionReport.ts` (path hardcodeado) | Backend: `(req as any).orgId` vía `requireOrg` |
| Student exercises | `GET/POST /api/student-exercises`, `.../compare`, `.../review` | `StudentExerciseModal.tsx`, `ReviewExerciseModal.tsx` | Backend: `organizationId` en body/params |

**Hallazgo:** La URL de formación reports no está en `frontend/src/config/api.ts`; `useFormacionReport.ts` usa `apiService.post('/api/formacion/reports/generate', ...)`. La base viene de `API_CONFIG.BASE_URL` (api.ts), pero el path está hardcodeado. **Recomendación:** añadir `FORMATION_REPORT_ENDPOINTS.GENERATE` en `config/api.ts` y usarlo en el hook.

### 1.3 Roles y organizationId

- **Backend:** `backend/src/routes/caseStudies.ts` usa `router.use(authenticate); router.use(requireOrg);` y en cada handler `organizationId = user?.organizationId` (o `orgId` desde middleware).  
- **Frontend:** `frontend/src/services/api.ts` aplica `X-Organization-ID` cuando `currentUser?.organizationId` existe (líneas 94–119).  
- **Dashboard:** Permisos por tab en `UnifiedDashboard.tsx` (`DASHBOARD_ROUTES`) con `hasPermission(routeConfig.permission)`.

### 1.4 Comparador correcto (Estabilidad vs CAN/GPS)

- **Formación comparador** (`ComparisonPage.tsx`): compara dos **sesiones de estabilidad** (timeline, HUD estabilidad, mapa compartido). No mezcla CAN/GPS. ✅ Correcto según V3 (comparador solo entre sesiones de estabilidad).
- **Export PDF comparador:** ya existe: `FormacionReportButton` con `type="comparison"` y `sessionIds={[sessionA, sessionB]}` llama a `POST /api/formacion/reports/generate` con `type: 'comparison'` y 2 sessionIds. No es un hueco.

---

## 2. Feature elegida + diseño en 1 página

**ID:** DASH-PN-007  
**Nombre:** Abrir evento/cluster en visor desde Puntos Negros  
**Ruta:** `/dashboard/puntos-negros`

### 2.1 Hueco

En el popup de un marker (o en el detalle de un evento/cluster) no hay acción “Abrir en visor”. El usuario tiene que anotar sesión/vehículo y buscar manualmente en Sesiones o Visor.

### 2.2 Reuso

- **Destino:** `/formacion/visor?sessionId=<id>` o `/dashboard/sesiones` con sesión preseleccionada. Ambas vistas usan `SessionsAndRoutesView`; el visor acepta `?sessionId=` (y `?case=`).
- **Datos:** El backend de hotspots ya tiene `session_id` en los eventos (Prisma: `Session` asociado a cada evento). En la respuesta de `critical-points`, cada evento dentro de `cluster.events` se construye en `backend/src/routes/hotspots.ts` (aprox. líneas 2126–2146) desde el modelo con `e.Session` incluido, pero **no se expone `sessionId`** en el JSON devuelto al front.

### 2.3 Contratos

**Backend (cambio mínimo):**

- **Archivo:** `backend/src/routes/hotspots.ts`
- **Cambio:** En el objeto que se devuelve por cada evento (donde se hace `return { id, lat, lng, timestamp, vehicleId, vehicleName, ... }`), añadir `sessionId: e.sessionId || e.Session?.id`.
- **Respuesta actual (fragmento):** cada elemento de `cluster.events` tiene `id`, `vehicleId`, `vehicleName`, `timestamp`, `severity`, etc. Sin `sessionId`.
- **Respuesta deseada:** mismo esquema + `sessionId: string` (UUID de la sesión).

No se crea endpoint nuevo; solo se amplía el payload existente. El filtrado por organización ya se aplica en la query (JOIN con `Session` y `organizationId`).

**Frontend:**

- **Archivos a tocar:**
  - `frontend/src/components/stability/BlackSpotsTab.tsx`: en el popup del marker (y donde corresponda en el modal de detalle de evento/cluster), añadir botón “Abrir en visor” que:
    - Lea `event.sessionId` (o el primer `sessionId` del cluster si es un cluster).
    - Navegue a `navigate(\`/formacion/visor?sessionId=${sessionId}\`)` (o `/dashboard/sesiones` con query si se prefiere misma vista operativa).
  - Opcional: `frontend/src/components/stability/StabilityEventPopup.tsx` si el botón va en el popup reutilizado — pasar `sessionId` y mostrar botón solo si existe.
- **Servicios:** No se requiere nuevo servicio. Navegación con `useNavigate()` de react-router-dom.
- **Config API:** No necesario para esta feature (solo lectura de datos ya devueltos por critical-points).

### 2.4 Criterios de aceptación

- En Puntos Negros, al abrir el popup de un evento (o el detalle de un cluster), si el evento tiene `sessionId`, se muestra el botón “Abrir en visor”.
- Al pulsar, se navega a `/formacion/visor?sessionId=<id>` y el visor muestra esa sesión (comportamiento ya existente cuando se pasa `sessionId` por URL).
- Si el backend no envía `sessionId` (eventos antiguos o fallback), el botón no se muestra o se deshabilita.

### 2.5 Riesgos y mitigación

- **Eventos sin sesión:** Algunos eventos podrían no tener sesión en BD. Backend ya filtra por sesión de la organización; no exponer `sessionId` si no existe (undefined/null) y en front no mostrar botón.
- **Comparador:** Esta feature es solo Estabilidad (visor de sesión). No toca CAN/GPS. ✅ V3 respetado.

---

## 3. Checklist V3 pasada

Para la feature DASH-PN-007 y para el estado actual del repo según este plan:

| Check | Estado | Motivo |
|-------|--------|--------|
| ¿Respeta modularidad? | ✅ | Cambio solo en Puntos Negros + reuso de Visor existente. |
| ¿Módulo en menú oficial V3? | ✅ | Panel de Control → Puntos Negros; Formación → Visor. |
| ¿Scroll solo donde es necesario? | ✅ | No se modifica layout. |
| ¿Comparadores correctos (Estabilidad vs CAN/GPS)? | ✅ | Visor y comparador formación son solo estabilidad. |
| ¿Roles aplicados (ADMIN/MANAGER)? | ✅ | Puntos negros ya usa `STABILITY_VIEW_BLACK_SPOTS`; visor/formación según menú. |
| ¿Flujo Subida→Exportación respetado? | ✅ | No se toca. |
| ¿Exportación PDF en 1 clic disponible? | ✅ | Ya existe en Puntos Negros (y en comparador). |
| ¿Usa `config/api.ts` para URLs? | ⚠️ | Hotspots se llama con URL construida en hook (`/api/hotspots/...`); base sí viene de API_CONFIG. Formación reports: path hardcodeado en hook — **mejora:** mover a api.ts. |
| ¿Usa `logger` en lugar de `console.log`? | ✅ | Repo usa logger en los archivos revisados. |
| ¿Incluye filtro `organizationId`? | ✅ | Backend hotspots y case-studies filtran por organización; front envía header. |
| ¿Compatible con `iniciar.ps1`? | ✅ | Sin cambios de puertos ni scripts. |

**Resumen:** Un único punto de mejora transversal: centralizar en `config/api.ts` el path de `POST /api/formacion/reports/generate` y usarlo en `useFormacionReport.ts`.

---

## 4. Implementación por slices (DASH-PN-007)

- **Slice 1 (MVP):** Backend: añadir `sessionId` al payload de cada evento en `critical-points`. Front: en el popup de un **evento individual** en BlackSpotsTab, botón “Abrir en visor” que navegue a `/formacion/visor?sessionId=...` si `event.sessionId` existe. 1–2 commits.
- **Slice 2:** Mostrar el mismo botón en el modal de detalle de evento (EventDetailsModal / cluster “Ver todos”). Asegurar que los eventos que vienen del cluster tengan `sessionId` (ya vendrá del mismo payload).
- **Slice 3 (opcional):** En la tabla/ranking de puntos negros, si hay una fila que abre detalle de sesión, enlazar también “Abrir en visor” con el primer `sessionId` del conjunto.

---

## 5. Tests mínimos

- **Backend:** Test unitario o de integración que verifique que la respuesta de `GET /api/hotspots/critical-points` (con filtros mínimos) incluye al menos un evento con `sessionId` cuando la BD tiene sesiones con eventos.
- **Front:** Test e2e o manual: en Puntos Negros, abrir popup de un evento → ver botón “Abrir en visor” → clic → URL contiene `sessionId=` y la vista del visor carga la sesión correcta.
- **No regresión:** Export PDF desde Puntos Negros sigue funcionando; filtros globales y permisos sin cambios.

---

*Documento generado para anclar análisis a la verdad del repo y permitir implementación Cursor-ready sin inventar endpoints ni salirse del menú V3.*
