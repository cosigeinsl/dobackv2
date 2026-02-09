# Revisión: Dashboard, Puntos Negros, Velocidad, Sesiones, Formación (Visor, Casos, Comparador)

**Fecha:** 2026-02-08  
**Objetivo:** Revisión de rutas, componentes, APIs y flujos de las secciones indicadas.

---

## 1. Resumen de rutas y componentes

| Ruta | Componente | Permiso (Dashboard) / Rol (Formación) |
|------|------------|--------------------------------------|
| `/dashboard` | `UnifiedDashboard` → tab 0: **KPIsTab** | `Permission.DASHBOARD_VIEW_MANAGER` |
| `/dashboard/puntos-negros` | `UnifiedDashboard` → **BlackSpotsTab** | `Permission.STABILITY_VIEW_BLACK_SPOTS` |
| `/dashboard/velocidad` | `UnifiedDashboard` → **SpeedAnalysisTab** | `Permission.STABILITY_VIEW_BLACK_SPOTS` |
| `/dashboard/sesiones` | `UnifiedDashboard` → **SessionsSimpleView** | `Permission.SESSIONS_VIEW` |
| `/dashboard/visor-operativo` | `UnifiedDashboard` → **SessionsAndRoutesView** (solo ADMIN) | `Permission.SESSIONS_VIEW` |
| `/formacion/visor` | **VisorFormacionPage** → `SessionsAndRoutesView` | Menú Formación; acceso según navegación |
| `/formacion/casos` | **CasosEstudioPage** | ADMIN (Navigation.tsx) |
| `/formacion/comparador` | **ComparisonPage** | Menú Formación |

- Todas las rutas de dashboard comparten el mismo `UnifiedDashboard`; el tab activo se sincroniza con `location.pathname` vía `DASHBOARD_ROUTES`.
- Para **MANAGER** no se muestra la pestaña "Estados y Tiempos" (tab 1); los índices de tab se ajustan (`adjustedTabIndex`) para que Puntos Negros, Velocidad, Sesiones y Tendencias coincidan con las rutas amigables.

---

## 2. Flujos por sección

### 2.1 `/dashboard` (Panel de Control – KPIs)

- **Componente:** `KPIsTab` (`components/Dashboard/ExecutiveDashboard/tabs/KPIsTab.tsx`).
- **Datos:** `useKPIsData` y `useTimeDistribution` desde `useUnifiedDataLoader.ts`.
- **APIs:**
  - `GET /api/operational-keys/estados-summary` (estados y tiempos).
  - `GET /api/sessions/ranking` (ranking de sesiones).
  - KPIs desde hooks que pueden usar cache/executive-dashboard.
- **Filtros:** `useGlobalFilters()`; filtros aplicados vía `FilteredPageWrapper` y propagados a los hooks.
- **Observación:** Respeta `config/api.ts` y `apiService` (con `X-Organization-ID` en interceptors).

### 2.2 `/dashboard/puntos-negros`

- **Componente:** `BlackSpotsTab` (`components/stability/BlackSpotsTab.tsx`).
- **Datos:** `useBlackSpotsData` en `useUnifiedDataLoader.ts`.
- **APIs:**
  - `GET /api/hotspots/summary` (parámetros desde `useGlobalFilters`).
  - `GET /api/hotspots/critical-points` (clusters).
  - `GET /api/hotspots/ranking` (ranking).
- **Flujo:** Filtros globales (vehículo, fechas, etc.) → params en query → peticiones a hotspots → mapa + lista + export PDF.
- **Backend:** `backend/src/routes/hotspots.ts` (montado en `/api/hotspots`); usa `authenticate` y `requireOrg`; filtrado por `req.orgId`.

### 2.3 `/dashboard/velocidad`

- **Componente:** `SpeedAnalysisTab` (`components/speed/SpeedAnalysisTab.tsx`).
- **Datos:** `useSpeedData` en `useUnifiedDataLoader.ts`.
- **APIs:**
  - Bootstrap: `GET /api/speed/summary` (violations + stats + summary + criticalZones en una sola llamada).
  - Alternativas en `config/api.ts`: `SPEED_ENDPOINTS.VIOLATIONS`, `.CRITICAL_ZONES`, `.SUMMARY`.
- **Flujo:** Filtros globales → `useSpeedData` con params → mapa de violaciones + tablas + export PDF.
- **Backend:** `backend/src/routes/speedAnalysis.ts` (montado en `/api/speed`); con `authenticate` y `requireOrg`.

### 2.4 `/dashboard/sesiones`

- **Componente:** `SessionsSimpleView` (`components/sessions/SessionsSimpleView.tsx`).
- **APIs:**
  - `GET /api/sessions` (lista de sesiones con `vehicleIds`, `start`, `end`, `page`).
  - `GET /api/sessions/summary-by-session` (resumen por sesión: estabilidad + velocidad).
  - Al seleccionar sesión: `GET /api/session-route/:id`, `GET /api/speed/violations?...`.
- **Flujo:** Selector de vehículo/fechas (desde filtros globales o propios) → lista paginada de sesiones → al elegir una, detalle (ruta, eventos, violaciones).
- **Backend:** Rutas en `backend/src/routes/index.ts`: `/api/sessions`, `/api/sessions/summary-by-session`, `/api/session-route/:id`, `/api/speed/...`; todas con `authenticate`, `requireOrg` y filtrado por organización.

### 2.5 `/dashboard/visor-operativo` (solo ADMIN)

- **Componente:** `SessionsAndRoutesView` (`components/sessions/SessionsAndRoutesView.tsx`).
- **APIs:** Mismo bloque que el visor de formación: `GET /api/sessions/timeline`, `GET /api/session-route/:id`, `GET /api/speed/violations`, `GET /api/sessions/daily-report`, y uso de `TelemetryAPI` (telemetry-v2) para puntos GPS cuando aplica.
- **Flujo:** Selector vehículo/sesión → timeline operativo + mapa + HUD estabilidad; export PDF vía reportes.

### 2.6 `/formacion/visor`

- **Componente:** `VisorFormacionPage` → solo renderiza `SessionsAndRoutesView` (misma implementación que el visor operativo del dashboard).
- **Flujo:** Igual que visor operativo; puede abrir con query `?sessionId=...` o `?case=...` (caso de estudio). Los datos vienen de los mismos endpoints (`/api/sessions`, `/api/session-route/:id`, etc.).
- **Contexto:** Ruta bajo `FormacionRoutesWrapper` (FormacionProvider); menú principal sin cambiar.

### 2.7 `/formacion/casos`

- **Componente:** `CasosEstudioPage` (`pages/formacion/CasosEstudioPage.tsx`).
- **APIs:**
  - `GET /api/case-studies` (lista con params: type, vehicleId, isFavorite, tags, searchQuery, limit, offset).
  - `POST /api/case-studies/:id/favorite` (toggle favorito).
  - `DELETE /api/case-studies/:id` (eliminar).
- **Flujo:** Carga lista de casos → filtros/búsqueda → abrir caso en visor (`/formacion/visor?case=:id`) o editar (`/formacion/visor?session=...&editCase=:id`). Crear/editar caso se hace desde el visor (guardar caso).
- **Backend:** `backend/src/routes/caseStudies.ts`; `authenticate` + `requireOrg`; handlers usan `user?.organizationId` (ver nota en sección 4).

### 2.8 `/formacion/comparador`

- **Componente:** `ComparisonPage` (`pages/formacion/ComparisonPage.tsx`).
- **APIs:**
  - `GET /api/stability/session/:sessionId/data` (datos de sesión para timeline/HUD por sesión).
  - Vehículos/sesiones: mismo patrón que el visor (VehicleSessionSelector → `/api/dashboard/vehicles`, `/api/sessions`).
- **Flujo:** Selector sesión A y sesión B → dos columnas con timeline + HUD estabilidad + mapa compartido; comparación entre dos sesiones de estabilidad (no CAN/GPS). Export PDF vía `FormacionReportButton` con `type="comparison"` y dos `sessionIds`.
- **Backend:** `GET /api/stability/session/:id/data` en `backend/src/routes/stability.ts` (`StabilityController.getSessionData`); con `authenticate` y `requireOrg`.

---

## 3. Endpoints backend implicados (resumen)

| Prefijo / ruta | Uso principal | Auth/Org |
|----------------|----------------|----------|
| `GET /api/dashboard/vehicles` | Selectores de vehículo (visor, comparador, sesiones) | Sí |
| `GET /api/dashboard/stats` | Dashboard general | Sí |
| `GET /api/hotspots/summary`, `/critical-points`, `/ranking` | Puntos negros | Sí |
| `GET /api/speed/summary`, `/violations`, `/critical-zones` | Velocidad | Sí |
| `GET /api/sessions` | Lista sesiones (SessionsSimpleView, visor, selector) | Sí |
| `GET /api/sessions/summary-by-session` | Resumen por sesión (estabilidad + velocidad) | Sí |
| `GET /api/sessions/timeline` | Timeline operativo (visor) | Sí |
| `GET /api/session-route/:id` | Ruta + eventos de una sesión | Sí |
| `GET /api/sessions/daily-report` | Informe diario (visor) | Sí |
| `GET /api/stability/session/:id/data` | Datos completos sesión (comparador) | Sí |
| `GET/POST/PUT/DELETE /api/case-studies`, `POST .../favorite` | Casos de estudio | Sí |
| `POST /api/formacion/reports/generate` | PDF formación (visor/comparador) | Sí |

Todos los anteriores están o deben estar protegidos con `authenticate` y `requireOrg` y filtrados por organización.

---

## 4. Hallazgos y recomendaciones

### 4.1 Consistencia organizationId en case-studies ✅ Aplicado

- **Hallazgo:** En `backend/src/routes/caseStudies.ts` todos los handlers usaban `organizationId = user?.organizationId`. Las reglas del proyecto indican usar **solo** `req.orgId` (asignado por `requireOrg`) en handlers.
- **Cambio aplicado (2026-02-08):** Todos los handlers de case-studies usan ahora `(req as any).orgId` para organización. Donde se sigue necesitando `user` (ej. `userId` en POST, `userRole` en DELETE) se mantiene `const user = (req as any).user` y solo `organizationId` viene de `req.orgId`.

### 4.2 Formación report URL en config ✅ Ya cumplido

- El hook `useFormacionReport.ts` ya importa y usa `FORMATION_REPORT_ENDPOINTS.GENERATE` desde `frontend/src/config/api.ts`. No requiere cambio.

### 4.3 Sesiones: SessionsSimpleView vs SessionsAndRoutesView

- **Aclaración:** En el plan de diseño anterior, para `/dashboard/sesiones` se citaba por error `SessionsAndRoutesView`. La implementación correcta es **SessionsSimpleView** para la pestaña Sesiones y **SessionsAndRoutesView** para la pestaña Visor Operativo (y para `/formacion/visor`). Este documento corrige esa referencia.

### 4.4 Puntos negros → Visor (DASH-PN-007)

- El plan `2026-02-08-dashboard-formacion-verificaciones-diseno.md` describe la feature "Abrir evento/cluster en visor desde Puntos Negros": que el backend exponga `sessionId` en los eventos de `critical-points` y que el front añada una acción "Abrir en visor" hacia `/formacion/visor?sessionId=...` o `/dashboard/sesiones` con sesión preseleccionada. No implementado aún; pendiente si se prioriza.

### 4.5 Comparador (Estabilidad)

- El comparador de formación compara dos **sesiones de estabilidad** (timeline, HUD, mapa). No mezcla con CAN/GPS. Correcto según reglas V3 (comparador solo entre sesiones de estabilidad).

---

## 5. Checklist rápido

- [x] Rutas dashboard y formación definidas en `routes.tsx` y mapeadas a componentes correctos.
- [x] Dashboard usa `DASHBOARD_ROUTES` y permisos por tab; MANAGER sin tab Estados y Tiempos ni Visor Operativo.
- [x] APIs usan `apiService` con base URL desde config y header `X-Organization-ID` cuando hay usuario.
- [x] Backend: rutas relevantes con `authenticate` y `requireOrg`; filtrado por organización.
- [x] Case-studies: usar `req.orgId` en lugar de `user?.organizationId` (aplicado 2026-02-08).
- [x] Formación report: hook ya usa `FORMATION_REPORT_ENDPOINTS.GENERATE` desde `config/api.ts`.
- [x] Documento de diseño previo corregido en la referencia a Sesiones (SessionsSimpleView).

---

**Conclusión:** Los flujos de `/dashboard`, `/dashboard/puntos-negros`, `/dashboard/velocidad`, `/dashboard/sesiones`, `/formacion/visor`, `/formacion/casos` y `/formacion/comparador` están bien enlazados (rutas → componentes → APIs). Las mejoras sugeridas son de consistencia (orgId en case-studies, centralizar URL de informe formación) y la feature opcional DASH-PN-007 (abrir en visor desde puntos negros).
