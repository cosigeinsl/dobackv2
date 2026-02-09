# Análisis exhaustivo humano y técnico — DobackSoft (StabilSafe V3)

**Ubicación:** `docs/00-GENERAL/ANALISIS-EXHAUSTIVO-HUMANO-TECNICO.md`  
**Fecha:** 2026-02-08  
**Anclaje (líneas):** Commit `59ecce3`, rama `feature/formacion`. Las líneas citadas (L.xxx) corresponden a ese estado; si el repo avanza, re-ejecutar comandos de la sección "Checklist de regeneración".  
**Objetivo:** Análisis del frontend **desde cero** a partir solo de fuentes en repo (routes.tsx, Navigation.tsx, pages/) y de referencia de producto (reference.md, AGENTS.md). Cero afirmaciones sin evidencia. Si no está contrastado → **DESCONOCIDO** o **NO CONSTA**.

---

## 1. Resumen ejecutivo

Se ha construido el inventario de rutas, páginas y menú leyendo [frontend/src/routes.tsx](frontend/src/routes.tsx) y [frontend/src/components/Navigation.tsx](frontend/src/components/Navigation.tsx), y se ha contrastado con [.cursor/skills/dobacksoft-stabilsafe/reference.md](.cursor/skills/dobacksoft-stabilsafe/reference.md) y [AGENTS.md](AGENTS.md).

**Conclusiones principales:**

- **Inventario:** **57 rutas** con `path=` activas en routes.tsx (1 ruta comentada L.218; comando: `grep -n "path=" frontend/src/routes.tsx` y descontar comentarios). La ruta `/reports` monta **ReportesUnificadosPage** (no UnifiedReports). Varios componentes están importados en routes pero no usados como `element` de ninguna ruta (UnifiedGeofences, UnifiedIngestionPage, AutomatedReportsPage).
- **Menú:** ADMIN ve `navCategories` (filteredNavCategories); MANAGER ve `dashboardTabs`. Rutas ocultas: `HIDE_MENU_PATHS = ['/admin', '/ai', '/alerts', '/maintenance', '/reports']` (Navigation.tsx L.81).
- **Qué falta:** PDF en 1 clic en comparador de estabilidad e IA no verificado en este análisis (NO CONSTA). Módulos en HIDE_MENU_PATHS siguen ocultos; Formación existe en app pero no en menú oficial V3 (AGENTS). Roles: 4 en código (ADMIN, MANAGER, OPERATOR, VIEWER); producto define solo ADMIN/MANAGER.
- **Qué sobra:** Redirects (/automated-reports, /emergency-modules); /geofences-legacy duplicado; páginas en `pages/` no usadas como elemento de ninguna Route (evidencia por grep).
- **Mejoras prioritarias:** (1) Corregir inventario: /reports → ReportesUnificadosPage. (2) Quitar imports no usados (UnifiedGeofences, UnifiedIngestionPage, AutomatedReportsPage) o asignar rutas. (3) Decidir visibilidad de HIDE_MENU_PATHS. (4) Verificar PDF en 1 clic por pantalla (reference) y documentar. (5) Clasificar y deprecar o integrar páginas huérfanas.

---

## 2. Evidencia y convenciones

### 2.1 Rutas reales (routes.tsx)

Comando (evidencia reproducible):

```bash
grep -n "path=\|element=" frontend/src/routes.tsx
```

Mapeo **path → componente** obtenido por lectura directa del archivo (no de la tabla anterior del doc):

| Path | Componente real (element=) | Líneas |
|------|----------------------------|--------|
| /login, /login-simple | Login o Navigate | 106-109 |
| /register | Register o Navigate | 112 |
| /login-visor | Login o Navigate | 116 |
| /visor | VisorPage | 122-125 |
| /gestion-flota | ManagementDashboard | 132-136 |
| / | Navigate to /dashboard o /login | 137-140 |
| /inicio | DirectoryPage | 140-146 |
| /dashboard, /dashboard/panel, .../tendencias | UnifiedDashboard | 147-202 |
| /vehicles | UnifiedVehicles | 204-210 |
| /telemetry | UnifiedTelemetria | 211-217 |
| /ai | UnifiedAI | 223-229 |
| /admin | UnifiedAdmin | 230-236 |
| /ingestion | **IngestionDashboard** | 237-243 |
| /debug/daily | DebugDailyAnalysis | 244-250 |
| /data-consistency | DataConsistencyChecker | 251-257 |
| /administration | ManagerAdministration | 258-264 |
| /observability | ObservabilityPage (component) | 265-271 |
| /diagnostics | SystemDiagnostics | 272-278 |
| /stability | UnifiedEstabilidad | 279-285 |
| /reports | **ReportesUnificadosPage** | 286-292 |
| /settings | Settings | 293-299 |
| /profile, /perfil | Perfil | 300-312 |
| /notificaciones | NotificacionesPage | 314-320 |
| /automated-reports | **Navigate to /reports** | 321-325 |
| /upload-session | UploadData | 326-332 |
| /upload | UploadPage | 333-339 |
| /upload-single | SingleSessionUpload (component) | 340-346 |
| /geofences, /geofences-legacy | GeofencesManager | 347-363 |
| /emergency-modules | **Navigate to /dashboard** | 361-365 |
| /analytics | Analytics | 366-372 |
| /knowledge-base | KnowledgeBase | 373-379 |
| /system-status | SystemStatusPage | 380-386 |
| /events | Events | 387-393 |
| /operations | UnifiedOperations | 394-400 |
| /alerts | AlertsManager | 401-407 |
| /maintenance | MaintenanceManager | 408-414 |
| /route-analysis | RouteAnalysis | 415-422 |
| /formacion | FormacionRoutesWrapper (Outlet) | 424-466 |
| /formacion/visor | VisorFormacionPage | 430-434 |
| /formacion/casos | CasosEstudioPage | 435-439 |
| /formacion/evaluacion | EvaluacionPage | 440-444 |
| /formacion/estudiantes | EstudiantesPage | 445-449 |
| /formacion/visor-operativo | VisorOperativoPage | 450-454 |
| /formacion/comparador | ComparisonPage | 455-459 |
| /formacion/subida-manual | SubidaManualPage | 460-464 |
| /login-formacion | LoginFormacion o Navigate | 469-476 |
| * | Navigate to /dashboard o /login | 478-480 |

**Componentes importados en routes.tsx pero no usados como `element` de ninguna ruta:** UnifiedGeofences (L.19), UnifiedIngestionPage (L.35), AutomatedReportsPage (L.39), UnifiedReports (L.28). Evidencia: grep del nombre del componente en routes.tsx solo aparece en la línea de `lazy(() => import(...))`, no en ningún `<Route element={...}>`.

### 2.2 Menú (Navigation.tsx)

- **HIDE_MENU_PATHS** (L.81): `['/admin', '/ai', '/alerts', '/maintenance', '/reports']`. Esas rutas existen en routes pero no se muestran en menú (se filtran en L.484, 521, 574).
- **dashboardTabs** (L.300-356): menú para MANAGER (o demo no-ADMIN). Paths: /dashboard, /dashboard/puntos-negros, /dashboard/velocidad, /dashboard/sesiones, /formacion/visor, /formacion/casos, /formacion/comparador, /formacion/subida-manual.
- **navCategories** (L.359-471): menú por categorías para ADMIN (Inicio, Panel de Control, Análisis, IA, Geofences, Datos, Operaciones, Reportes, Formación, Sistema, Mi Cuenta). Cada ítem tiene path, allowedRoles y opcionalmente requiredPermission.
- **Relación:** `useDashboardMenu = isManager || (isDemoOrg && !isAdmin)` (L.480); si true se usa dashboardTabs; si false (ADMIN) se usa navItems para lista plana o filteredNavCategories para menú por categorías (L.584: useCategorizedMenu = isAdmin && filteredNavCategories.length > 0).

### 2.3 PDF / exportación

Comando:

```bash
grep -Rin "pdf\|PDF\|jspdf" frontend/src --include="*.tsx" --include="*.ts"
```

Coincidencias que soportan “Consta” export PDF en frontend:

- `frontend/src/pages/UnifiedTelemetria.tsx:386` — `format: 'CSV' | 'PDF'`
- `frontend/src/pages/UnifiedEstabilidad.tsx:886` — `onGeneratePDF`
- `frontend/src/components/sessions/SessionsAndRoutesView.tsx:22,32,388` — usePDFExportContext, pdfExportService, Ctrl+P exportar PDF

**NO CONSTA** en este análisis: que “PDF en 1 clic” esté o no en comparador de estabilidad, en IA o en todas las pantallas que exige reference/AGENTS → **DESCONOCIDO**. En UnifiedEstabilidad.tsx L.886: `onGeneratePDF` es noop → **CONSTA** handler; **NO CONSTA** implementación real.

### 2.4 Vocabulario (convenciones para etiquetar estado)

Para evitar "Vigente" ambiguo, se usan etiquetas comprobables:

| Etiqueta | Significado | Cómo comprobarlo |
|----------|-------------|-------------------|
| **MONTADA** | Existe en `<Route path=... element=...>` en routes.tsx | `grep -n "path=\|element=" frontend/src/routes.tsx` |
| **VISIBLE** | Aparece en menú (Navigation) y no está en HIDE_MENU_PATHS | Navigation.tsx navCategories / dashboardTabs; filtro L.484, 521, 574 |
| **ACCESIBLE** | Pasa guards de ruta (ProtectedRoute) y/o filtro por rol/permiso en menú | ProtectedRoute en routes; allowedRoles/requiredPermission en Navigation |
| **USADA** | Importada o instanciada desde otra pantalla o componente | `grep -Rin "from '.*NombreComponente'" frontend/src` |
| **DEPRECABLE** | No MONTADA + no USADA (ningún import desde otros archivos) | Prueba de orfandad (sección 8 y 10) |

En el documento se evita "Vigente"; se usan estas etiquetas o **EVIDENCIA** / **INFERENCIA** / **NO CONSTA** en descripciones.

### 2.5 Guards, roles y permisos por ruta

Comandos de evidencia (reproducibles):

```bash
grep -Rin "ProtectedRoute\|allowedRoles\|requiredPermission\|hasPermission" frontend/src --include="*.tsx"
```

**Resultado resumido:**

| Qué | Dónde | Evidencia |
|-----|--------|-----------|
| **ProtectedRoute** | routes.tsx L.5 (import), L.123–413: envuelve todas las rutas protegidas salvo login/register/visor públicos | CONSTA: toda ruta bajo MainLayout exige auth. |
| **allowedRoles en Route** | routes.tsx L.259, L.266: solo **/administration** y **/observability** tienen `<ProtectedRoute allowedRoles={['ADMIN']}>` | CONSTA: 2 rutas con guard explícito por rol a nivel Route. |
| **allowedRoles en menú** | Navigation.tsx L.68–69 (tipos), L.175–471 (navCategories/dashboardTabs): cada ítem tiene allowedRoles y opcionalmente requiredPermission | CONSTA: visibilidad en menú filtrada por rol y permiso (L.487–496, 522–523, 575–576). |
| **hasPermission** | Navigation.tsx L.94, 487–488, 503–504, 522–523, 575–576; UnifiedDashboard.tsx L.83, 138, 141, 208, 236–239 | CONSTA: filtro por permiso además de rol. |
| **ProtectedRoute y allowedRoles** | ProtectedRoute.tsx: la interfaz **no** declara `allowedRoles`; solo `children` (L.7–9) | DELTA: routes pasan `allowedRoles={['ADMIN']}` pero el componente no usa esa prop → **NO CONSTA** que el guard por rol se aplique a nivel ruta; el control efectivo es vía menú (Navigation). |

**Conclusión:** **ACCESIBLE** en la práctica viene determinado por (1) estar autenticado (ProtectedRoute) y (2) que el ítem aparezca en el menú para tu rol/permiso (Navigation). Rutas con URL directa sin ítem en menú son accesibles si el usuario escribe la URL (no hay guard por rol a nivel Route salvo en /administration y /observability, y solo si ProtectedRoute llegara a leer allowedRoles en el futuro).

### 2.6 Convención de archivo

- **DailyOperativeReportTab:** componente **frontend** en `frontend/src/components/Dashboard/DailyOperativeReportTab.tsx`. No existe en backend. Referencia en UnifiedDashboard y Navigation está comentada.

---

## 3. Inventario de rutas (tabla)

| Path | Componente | En menú | Evidencia |
|------|------------|---------|-----------|
| /login, /login-simple, /login-visor | Login (o Navigate) | No (público) | routes L.106-116 |
| /register | Register (o Navigate) | No | routes L.112 |
| /visor | VisorPage | No | routes L.122 |
| /gestion-flota | ManagementDashboard | No | routes L.132 |
| / | Navigate | No | routes L.137 |
| /inicio | DirectoryPage | Sí (ADMIN, Inicio) | navCategories L.364 |
| /dashboard, /dashboard/panel, .../tendencias | UnifiedDashboard | Sí | routes L.147-197; navCategories L.373-380; dashboardTabs L.302-346 |
| /vehicles | UnifiedVehicles | Sí (ADMIN, Análisis) | routes L.204; navCategories L.384 |
| /telemetry | UnifiedTelemetria | Sí (ADMIN, Análisis) | routes L.211; navCategories L.383 |
| /ai | UnifiedAI | Sí pero oculto | routes L.223; HIDE_MENU_PATHS L.81 |
| /admin | UnifiedAdmin | Sí pero oculto | routes L.230; HIDE_MENU_PATHS L.81 |
| /ingestion | IngestionDashboard | Sí (Datos) | routes L.237; navCategories L.415 |
| /debug/daily | DebugDailyAnalysis | No | routes L.244 |
| /data-consistency | DataConsistencyChecker | No | routes L.251 |
| /administration | ManagerAdministration | Sí (Sistema) | routes L.258; navCategories L.361 |
| /observability | ObservabilityPage | Sí (Sistema) | routes L.265; navCategories L.364 |
| /diagnostics | SystemDiagnostics | Sí (Sistema) | routes L.272; navCategories L.363 |
| /stability | UnifiedEstabilidad | Sí (Análisis) | routes L.279; navCategories L.382 |
| /reports | **ReportesUnificadosPage** | Sí pero oculto | routes L.286; HIDE_MENU_PATHS L.81 |
| /settings | Settings | No en sidebar | routes L.293 |
| /profile, /perfil | Perfil | Sí (Mi Cuenta) | routes L.300, L.307; navCategories L.469 |
| /notificaciones | NotificacionesPage | No en sidebar | routes L.314 |
| /automated-reports | Navigate → /reports | No | routes L.321 |
| /upload-session | UploadData | No | routes L.326 |
| /upload | UploadPage | Sí (Datos) | routes L.333; navCategories L.414 |
| /upload-single | SingleSessionUpload | No | routes L.340 |
| /geofences, /geofences-legacy | GeofencesManager | Sí (Geofences) / No | routes L.347, L.354; navCategories L.410 |
| /emergency-modules | Navigate → /dashboard | No | routes L.361 |
| /analytics | Analytics | Sí (Reportes) | routes L.366; navCategories L.341 |
| /knowledge-base | KnowledgeBase | Sí (Sistema) | routes L.373; navCategories L.362 |
| /system-status | SystemStatusPage | Sí (Sistema) | routes L.380; navCategories L.365 |
| /events | Events | Sí (Operaciones) | routes L.387; navCategories L.425 |
| /operations | UnifiedOperations | Sí (Operaciones) | routes L.394; navCategories L.423 |
| /alerts | AlertsManager | Sí pero oculto | routes L.401; HIDE_MENU_PATHS L.81 |
| /maintenance | MaintenanceManager | Sí pero oculto | routes L.408; HIDE_MENU_PATHS L.81 |
| /route-analysis | RouteAnalysis | Sí (Operaciones) | routes L.415; navCategories L.426 |
| /formacion/* | Varios (Ver tabla rutas) | Sí | routes L.424-465; navCategories L.444-456; dashboardTabs L.325-346 |
| /login-formacion | LoginFormacion o Navigate | No (público) | routes L.469 |
| * | Navigate | No | routes L.478 |

---

## 4. Rutas en menú MANAGER (dashboardTabs)

Origen: [frontend/src/components/Navigation.tsx](frontend/src/components/Navigation.tsx) L.300-356. MANAGER (o demo no-ADMIN) ve solo estos ítems cuando `useDashboardMenu === true`.  
**Accesibilidad por URL / ProtectedRoute:** Ver sección 2.5 (Guards, roles y permisos). CONSTA: ProtectedRoute exige auth; control por rol/permiso efectivo vía menú (Navigation).

| Ruta |
|------|
| /dashboard |
| /dashboard/puntos-negros |
| /dashboard/velocidad |
| /dashboard/sesiones |
| /formacion/visor |
| /formacion/casos |
| /formacion/comparador |
| /formacion/subida-manual |

---

## 5. Qué hace cada página (resumido)

Descripción con etiqueta de evidencia: **EVIDENCIA** = cita de líneas/archivos; **INFERENCIA** = deducido por nombre/imports, no verificado en UI; **NO CONSTA** = no revisado.

- **Login, Register:** Inicio de sesión o registro; redirección si ya autenticado. Público. **EVIDENCIA:** routes L.106–112, AuthLayout.
- **VisorPage (/visor):** **INFERENCIA:** visor fuera de MainLayout (routes L.122: no anidado en ruta con MainLayout como /dashboard). **EVIDENCIA:** routes L.123 envuelve /visor en ProtectedRoute (solo auth). "Legacy" → **INFERENCIA** por nombre y ruta separada.
- **ManagementDashboard (/gestion-flota):** **EVIDENCIA:** routes L.132; no aparece en navCategories/dashboardTabs → no en menú.
- **DirectoryPage (/inicio):** **EVIDENCIA:** navCategories L.364 "Directorio"; routes L.140. **INFERENCIA:** "enlaces a Panel, Estabilidad…" por nombre Directory; NO CONSTA strings exactos en UI.
- **UnifiedDashboard (/dashboard y subrutas):** **EVIDENCIA:** routes L.147–202; UnifiedDashboard.tsx DASHBOARD_ROUTES y hasPermission (L.83, 138, 236). **INFERENCIA:** "pestañas (KPIs, Estados…)" por nombres de rutas en routes. MONTADA, VISIBLE (menú), ACCESIBLE (auth + permisos en componente).
- **UnifiedVehicles (/vehicles):** **EVIDENCIA:** routes L.204; navCategories L.390. MONTADA, VISIBLE. Rol ADMIN en menú (Navigation L.390).
- **UnifiedTelemetria (/telemetry):** **EVIDENCIA:** routes L.211; format CSV/PDF en UnifiedTelemetria.tsx L.386. MONTADA, VISIBLE. **INFERENCIA:** "pestañas" por estructura; NO CONSTA lista exacta en UI.
- **UnifiedAI (/ai):** **EVIDENCIA:** routes L.223; HIDE_MENU_PATHS L.81; navCategories L.398. **INFERENCIA:** "Copiloto IA (chat, patrones, recomendaciones)" por nombre y referencia reference.md; NO CONSTA verificación en UI. MONTADA, no VISIBLE (oculto).
- **UnifiedAdmin (/admin):** **EVIDENCIA:** routes L.230; HIDE_MENU_PATHS L.81; navCategories L.459. **INFERENCIA:** "usuarios, organizaciones, reportes" por reference/AGENTS. MONTADA, no VISIBLE (oculto).
- **IngestionDashboard (/ingestion):** **EVIDENCIA:** routes L.237 (IngestionDashboard, no UnifiedIngestionPage); navCategories L.414–415 allowedRoles ADMIN, MANAGER. MONTADA, VISIBLE.
- **DebugDailyAnalysis, DataConsistencyChecker:** **EVIDENCIA:** routes L.244, L.251. No en menú. MONTADA, no VISIBLE.
- **ManagerAdministration (/administration):** **EVIDENCIA:** routes L.258–263, ProtectedRoute allowedRoles={['ADMIN']}; navCategories L.458. **INFERENCIA:** "pestañas" por nombre ManagerAdministration; NO CONSTA pestañas en código en este análisis. MONTADA, VISIBLE (Sistema).
- **ObservabilityPage (/observability):** **EVIDENCIA:** routes L.265–270, ProtectedRoute allowedRoles={['ADMIN']}; navCategories L.460. MONTADA, VISIBLE.
- **SystemDiagnostics, SystemStatusPage:** **EVIDENCIA:** routes L.272, L.380; navCategories L.462–463. MONTADA, VISIBLE.
- **UnifiedEstabilidad (/stability):** **EVIDENCIA:** routes L.279; navCategories L.388; onGeneratePDF noop L.886. MONTADA, VISIBLE. **NO CONSTA** "PDF en 1 clic" funcional (handler vacío).
- **ReportesUnificadosPage (/reports):** **EVIDENCIA:** routes L.286; HIDE_MENU_PATHS L.81. MONTADA, no VISIBLE (oculto).
- **Settings, Perfil, NotificacionesPage:** **EVIDENCIA:** routes L.293, L.300/307, L.314. Perfil en navCategories L.471. MONTADA; Settings/Notificaciones no en sidebar (NO CONSTA enlace en menú).
- **UploadPage, UploadData:** **EVIDENCIA:** routes L.333 (/upload), L.326 (/upload-session). navCategories L.414–415. **INFERENCIA:** "solapamiento" por dos rutas de subida. MONTADA, VISIBLE.
- **SingleSessionUpload (/upload-single):** **EVIDENCIA:** routes L.340. No en navCategories/dashboardTabs. MONTADA, no VISIBLE.
- **GeofencesManager (/geofences, /geofences-legacy):** **EVIDENCIA:** routes L.347, L.354 (mismo componente); navCategories L.406. MONTADA, VISIBLE (/geofences).
- **Analytics, KnowledgeBase, Events, UnifiedOperations, AlertsManager, MaintenanceManager, RouteAnalysis:** **EVIDENCIA:** routes y navCategories (sección 3). Alerts y Maintenance en HIDE_MENU_PATHS. MONTADA; visibilidad según menú/ocultos.
- **Formación (subrutas):** **EVIDENCIA:** routes L.424–465; navCategories L.444–450; dashboardTabs L.325–346. MONTADA, VISIBLE (ADMIN y subconjunto MANAGER).
- **LoginFormacion (/login-formacion):** **EVIDENCIA:** routes L.469; redirección a /formacion/visor si autenticado (INFERENCIA por nombre). Público.
- **Redirects:** **EVIDENCIA:** /automated-reports → /reports (L.321); /emergency-modules → /dashboard (L.361). No muestran contenido propio.

---

## 6. Qué hace cada módulo (intención vs realidad)

Fuente intención: reference.md y AGENTS.md. Realidad: rutas y componentes del inventario (sección 3).

| Módulo | Intención (reference / AGENTS) | Realidad |
|--------|---------------------------------|----------|
| **Inicio** | Punto de entrada ADMIN | /inicio → DirectoryPage. Coherente. |
| **Panel de Control** | KPIs protagonistas; TV Wall; bloques mantenimiento, alertas, tendencias | UnifiedDashboard con pestañas. Modo TV Wall: NO CONSTA. |
| **Análisis** | Estabilidad, Telemetría, Vehículos | /stability, /telemetry, /vehicles. Coherente. |
| **IA** | Copiloto; Chat, patrones, recomendaciones; PDF con IA | /ai → UnifiedAI. Oculto en menú. |
| **Geofences** | CRUD zonas; eventos; integración mapa Telemetría; alertas | /geofences → GeofencesManager. Coherente. |
| **Datos** | Subida (formulario/FTP); ingesta; errores claros | /upload, /ingestion; /upload-session solapa. Errores claros: NO CONSTA. |
| **Operaciones** | Unifica Eventos, Alertas, Mantenimiento | /operations + /events, /alerts, /maintenance, /route-analysis. Alertas y mantenimiento ocultos. |
| **Reportes** | Reportes y exportación | /reports → ReportesUnificadosPage; /analytics. /reports oculto. |
| **Formación** | No en menú oficial V3 (AGENTS) | Presente en app (navCategories + dashboardTabs). Delta. |
| **Sistema** | Administración, config, observabilidad, conocimiento, diagnósticos | /administration, /admin (oculto), /observability, /knowledge-base, /diagnostics, /system-status. |
| **Mi Cuenta** | Perfil | /profile, /perfil. Coherente. |

---

## 7. DELTA StabilSafe (producto vs código)

Diferencias entre lo que declara el producto (reference.md, AGENTS.md) y lo que hace el código. Formato: fuente producto → fuente código → riesgo → acción sugerida.

| Delta | Fuente producto | Fuente código | Riesgo | Acción |
|-------|------------------|----------------|--------|--------|
| Formación en menú | AGENTS: menú V3 no incluye Formación | navCategories + dashboardTabs incluyen /formacion/* | Confusión; producto dice una cosa, UI otra | Documentar o alinear: incluir Formación en menú oficial o quitarla de UI |
| Roles | reference/AGENTS: solo ADMIN / MANAGER | Navigation.tsx: UserRole.ADMIN, MANAGER, OPERATOR, VIEWER (L.175, 182, 291, etc.) | OPERATOR/VIEWER sin definición en producto | Definir en producto o restringir en código a ADMIN/MANAGER |
| Módulos ocultos | AGENTS: módulos fijos listados | HIDE_MENU_PATHS oculta /admin, /ai, /alerts, /maintenance, /reports | Usuarios no ven rutas existentes | Decidir: hacer visibles o documentar como "ocultos por diseño" |
| ProtectedRoute y allowedRoles | routes pasan allowedRoles={['ADMIN']} a 2 rutas | ProtectedRoute.tsx no declara ni usa allowedRoles | Guard por rol a nivel ruta no efectivo | Implementar allowedRoles en ProtectedRoute o quitar props en routes |
| PDF en 1 clic (estabilidad) | reference: exportación PDF en 1 clic | UnifiedEstabilidad.tsx L.886: onGeneratePDF noop | Funcionalidad declarada no implementada | Implementar handler o bajar claim en producto |

---

## 8. Lo que falta

Fuente: reference.md, AGENTS.md. Estado: verificado con grep o **NO CONSTA**.

| Ítem | Referencia | Estado | Prioridad |
|-----|------------|--------|-----------|
| PDF en 1 clic en comparador de estabilidad | reference (Exportación) | NO CONSTA (no verificado por pantalla) | P0 |
| PDF en 1 clic desde sesiones / Panel | reference | Consta en SessionsAndRoutesView; resto NO CONSTA | P1 |
| PDF en 1 clic desde IA | reference | NO CONSTA | P1 |
| Modo TV Wall en Panel | reference (Panel) | NO CONSTA | P2 |
| Módulos HIDE_MENU_PATHS visibles o documentados | AGENTS | Consta lista L.81; decisión pendiente | P1 |
| Formación en menú oficial V3 | AGENTS (no incluye Formación) | Implementada en app; delta a documentar | P2 |
| Roles: solo ADMIN/MANAGER | reference | Código usa 4 roles (OPERATOR, VIEWER); delta pendiente | P2 |
| Errores claros en subida (sin ID, duplicados, corruptos) | reference (Subida) | NO CONSTA (no revisado FileUploadManager) | P2 |

---

## 9. Lo que sobra / Candidatos a deprecación

Evidencia por ítem (grep o línea en routes/Navigation).

**Prueba de orfandad (comando):** `grep -Rin "from ['\"].*AdministrationPage\|DailyIngestionSummary\|AlertsPage\|IngestionStatusPage\|ExecutiveDashboardPage\|ObservabilityDashboard" frontend/src` → sin coincidencias para esos componentes (no importados desde otros archivos). Por tanto: **NO MONTADA + NO IMPORTADA** = candidata fuerte a deprecación. **EmergencyDashboard:** importado por `useEmergencyDashboard.ts` y por sí mismo (EmergencyDashboard.tsx); no es huérfano pero no está montado como ruta → candidata débil (puede ser uso futuro o modal).

| Ruta / Página | Evidencia | Recomendación |
|---------------|-----------|----------------|
| /automated-reports | routes L.321: `<Navigate to="/reports" replace />` | Mantener redirect o eliminar ruta. |
| /emergency-modules | routes L.361-364: redirect a /dashboard | Mantener redirect o eliminar. |
| /geofences-legacy | routes L.354: mismo componente que /geofences (GeofencesManager) | Candidato a eliminar ruta. |
| UnifiedGeofences | Import routes L.19; ninguna Route usa este componente como element | Candidato: quitar import o cambiar ruta a UnifiedGeofences. |
| UnifiedIngestionPage | Import routes L.35; /ingestion usa IngestionDashboard (L.237-242) | Candidato: quitar import o unificar. |
| AutomatedReportsPage | Import routes L.39; /automated-reports es redirect (L.321) | Candidato: quitar import. |
| UnifiedReports | Import routes L.28; /reports usa ReportesUnificadosPage (L.286-291) | Candidato: quitar import. |
| AdministrationPage.tsx | No en routes; grep: ningún import desde otros archivos | **NO MONTADA + NO USADA** → candidata fuerte. |
| DailyIngestionSummary.tsx | No en routes; grep: ningún import desde otros archivos | **NO MONTADA + NO USADA** → candidata fuerte. |
| EmergencyDashboard.tsx | No en routes; useEmergencyDashboard.ts + EmergencyDashboard.tsx lo usan | **NO MONTADA + USADA** (hook/página) → candidata débil. |
| AlertsPage.tsx | No en routes; /alerts usa AlertsManager; grep: ningún import desde otros | **NO MONTADA + NO USADA** → candidata fuerte. |
| IngestionStatusPage.tsx | No en routes; grep: ningún import desde otros archivos | **NO MONTADA + NO USADA** → candidata fuerte. |
| ExecutiveDashboardPage.tsx | No en routes; grep: ningún import desde otros archivos | **NO MONTADA + NO USADA** → candidata fuerte. |
| ObservabilityDashboard.tsx | No en routes; /observability usa ObservabilityPage (components); grep: ningún import | **NO MONTADA + NO USADA** → candidata fuerte. |
| Dashboard.tsx, Estabilidad.tsx, Vehiculos.tsx | No como Route element en routes.tsx (sí UnifiedDashboard, UnifiedEstabilidad, UnifiedVehicles) | Candidato a deprecación (confirmar imports). |
| SubirSesion | routes L.218-220: ruta comentada; solo aparece dentro del comentario | No montada. Candidato a deprecación. |
| TelemetryDashboard.tsx, KPI7.tsx, AdminSystem.tsx, Alerts.tsx, EmergencyModules.tsx | NO CONSTA (no ejecutado grep de import/uso en este análisis) | Requiere confirmar referencias con grep. |
| UploadData vs UploadPage | Ambas montadas (/upload-session, /upload) | Consolidar o redirigir; confirmar con producto. |

---

## 10. Mejoras recomendadas (por tipo)

- **Navegación y menú:** Decidir visibilidad de HIDE_MENU_PATHS; incluir o no Formación en menú oficial V3; eliminar o no enlazar /geofences-legacy; unificar subida (una ruta/componente).
- **Permisos y roles:** Documentar estado real (4 roles en Navigation) vs objetivo (ADMIN/MANAGER); cerrar delta.
- **Consolidación:** Resolver candidatos sección 9 (quitar imports no usados o unificar componentes); deprecar páginas no montadas tras confirmar referencias (prueba de orfandad en 9).
- **UX y documentación:** Revisar copy; documentar en AGENTS/reference decisiones sobre Formación y módulos ocultos.
- **Evidencia:** Mantener comandos grep y números de línea en futuras actualizaciones del doc.

---

## 11. Anexo: páginas en `frontend/src/pages/` (clasificación)

Clasificación obtenida por: (1) búsqueda del nombre de componente o archivo en routes.tsx como elemento de Route; (2) grep de import desde otros archivos.

| Archivo | Clasificación | Evidencia |
|---------|----------------|-----------|
| AdministrationPage.tsx | No usada como Route element | No aparece en routes.tsx en ningún element= |
| DailyIngestionSummary.tsx | No usada como Route element | No en routes.tsx |
| EmergencyDashboard.tsx | No usada como Route element | No en routes.tsx; useEmergencyDashboard usado en hooks |
| UnifiedGeofences.tsx | Importada; no usada como element | routes L.19 lazy; /geofences usa GeofencesManager |
| UnifiedIngestionPage.tsx | Importada; no usada como element | routes L.35; /ingestion usa IngestionDashboard |
| AutomatedReportsPage.tsx | Importada; ruta es redirect | routes L.39; /automated-reports → Navigate |
| AlertsPage.tsx | No usada como Route element | /alerts usa AlertsManager |
| IngestionStatusPage.tsx | No usada como Route element | No en routes.tsx |
| ExecutiveDashboardPage.tsx | No usada como Route element | No en routes.tsx |
| ObservabilityDashboard.tsx | No usada como Route element | /observability usa ObservabilityPage (components) |
| Dashboard.tsx, Estabilidad.tsx, Vehiculos.tsx | No usadas como Route element | Rutas usan UnifiedDashboard, UnifiedEstabilidad, UnifiedVehicles |
| SubirSesion.tsx | Referenciada en routes en bloque comentado (L.220) | No montada |
| MaintenanceModePage.tsx | Solo importada (MaintenanceGate.tsx) | No es ruta; usada por MaintenanceGate |
| NotFound.tsx (pages/) | No usada como Route element (* usa Navigate) | Mantener o unificar con components/common/NotFound |
| EnhancedLogin.tsx (auth/) | No en routes.tsx | Candidato a deprecación (confirmar imports) |
| Login.tsx (pages/), Register (auth/), formacion/*, etc. | Usados en routes o como hijos | Mantener |

---

## 12. Checklist de regeneración (actualizar documento)

Para que el documento siga siendo fuente operativa fiable tras cambios en el repo, re-ejecutar y actualizar:

| Paso | Comando o acción | Dónde actualizar |
|------|------------------|-------------------|
| 1 | `grep -n "path=" frontend/src/routes.tsx` (contar líneas; descontar comentarios) | Resumen ejecutivo: número exacto de rutas; tabla 2.1 |
| 2 | `grep -n "path=\|element=" frontend/src/routes.tsx` | Sección 2.1 y tabla path → componente (líneas) |
| 3 | Comprobar `HIDE_MENU_PATHS` en Navigation.tsx | Sección 2.2, resumen, tabla 3 |
| 4 | `grep -Rin "ProtectedRoute\|allowedRoles\|requiredPermission\|hasPermission" frontend/src --include="*.tsx"` | Sección 2.5 (Guards) |
| 5 | `grep -Rin "pdf\|PDF\|jspdf" frontend/src --include="*.tsx" --include="*.ts"` | Sección 2.3 (PDF); verificar noop en UnifiedEstabilidad si aplica |
| 6 | `grep -Rin "from ['\"].*AdministrationPage\|DailyIngestionSummary\|AlertsPage\|..." frontend/src` (prueba orfandad) | Sección 9 (candidatos deprecación) y anexo 11 |
| 7 | Anclar commit y rama: `git rev-parse --short HEAD` y `git branch --show-current` | Cabecera del documento (Anclaje) |

Si las líneas citadas (L.xxx) cambian, actualizar todas las referencias en el doc o indicar **NO CONSTA commit exacto** si no se re-ancla.

---

*Documento generado desde cero a partir de [frontend/src/routes.tsx](frontend/src/routes.tsx), [frontend/src/components/Navigation.tsx](frontend/src/components/Navigation.tsx), [frontend/src/pages](frontend/src/pages), reference.md y AGENTS.md. Para detalle técnico backend y flujos: [PROYECTO-REVISION-100.md](docs/00-GENERAL/PROYECTO-REVISION-100.md).*
