# Brainstorming: ideas de implementación que faltan (ancladas al repo)

**Rutas analizadas:** `/login`, `/dashboard`, `/dashboard/puntos-negros`, `/dashboard/velocidad`, `/dashboard/sesiones`, `/formacion/visor`, `/formacion/casos`, `/formacion/comparador`.  
**Anclaje:** cada idea incluye ruta exacta, componente(s), hook/service, endpoint(s) si aplica, organización/roles. Sin invención de endpoints sin verificar.

---

## Lo que ya existe (no proponer como “falta”)

- **Export PDF comparador:** `ComparisonPage.tsx` usa `FormacionReportButton` con `type="comparison"` → `POST /api/formacion/reports/generate`. ✅
- **Guardar como caso desde visor/sesiones:** `SessionsAndRoutesView.tsx` tiene `SaveCaseStudyModal` y `GlobalFiltersBar` con `onSaveCaseClick`; se guarda vía `POST /api/case-studies`. ✅
- **Filtro tipo de vía en Velocidad:** `SpeedAnalysisTab.tsx` tiene `roadTypeFilter` y `ROAD_TYPE_LABELS`; peticiones con `roadType` a `SPEED_ENDPOINTS`. ✅
- **Modo TV Wall:** Existe en `NewExecutiveKPIDashboard.tsx` y `ExecutiveDashboard.tsx` (“Modo TV Wall”). ✅
- **Manejo 401 / sesión expirada:** `frontend/src/services/api.ts` hace refresh de token y `redirectToLogin()`; `utils/errorMessages.ts` tiene mensaje “Credenciales incorrectas o sesión expirada” para 401/403. ✅
- **Sincronización reproducción en comparador:** `DualTimelineViewer.tsx` y `DualVisorComparison.tsx` tienen `syncPlayback` para reproducir A/B a la vez. ✅

---

## Ideas de implementación que SÍ faltan (con anclaje)

### 1. Login – Recuperación de contraseña

| Campo | Valor |
|-------|--------|
| **Ruta** | `/login` |
| **Componente** | `frontend/src/pages/Login.tsx` |
| **Hueco** | No hay enlace “¿Olvidaste tu contraseña?” ni flujo de reset. |
| **Backend** | **BLOQUEADO:** hay que confirmar si existe `POST /api/auth/forgot-password` o similar (buscar en `backend/src/routes/auth.ts`). Si no existe, diseño: endpoint que reciba email, valide organización si aplica, envíe enlace por correo; token de reset con expiración. |
| **Frontend** | En `Login.tsx` añadir enlace a ruta tipo `/login/recuperar` (o modal) que llame al endpoint de forgot-password; mensaje de éxito “Revisa tu correo”. Usar `frontend/src/config/api.ts` para la URL del endpoint (añadir si hace falta). |
| **organizationId** | En forgot-password: si el reset es por organización (ej. email dentro de org), el backend debe validar que el email pertenezca a la org; `organizationId` puede ir en body o derivarse del dominio. |
| **Roles** | Público (no autenticado). |

---

### 2. Login – Mensaje explícito “Sesión expirada” en pantalla de login

| Campo | Valor |
|-------|--------|
| **Ruta** | `/login` |
| **Componente** | `frontend/src/pages/Login.tsx` |
| **Hueco** | Cuando el usuario llega por redirección 401, no se muestra un mensaje tipo “Tu sesión ha expirado”. |
| **Reuso** | `useLocation().search` o `location.state` para detectar `?expired=1` (o similar) que el interceptor en `api.ts` puede setear al hacer `navigate('/login', { state: { sessionExpired: true } })` en lugar de solo `navigate('/login')`. |
| **Archivos** | `frontend/src/pages/Login.tsx`: leer `location.state?.sessionExpired` o query; mostrar `<Alert>Tu sesión ha expirado. Inicia sesión de nuevo.</Alert>`. `frontend/src/services/api.ts`: en `redirectToLogin()`, pasar state o query. |
| **Endpoints** | Ninguno. |
| **Roles** | Público. |

---

### 3. Dashboard – Breadcrumbs según ruta actual

| Campo | Valor |
|-------|--------|
| **Ruta** | `/dashboard`, `/dashboard/puntos-negros`, `/dashboard/velocidad`, `/dashboard/sesiones` (y resto de tabs). |
| **Componente** | `frontend/src/pages/UnifiedDashboard.tsx` (o `MainLayout` si se quiere global). |
| **Hueco** | No hay breadcrumb tipo “Panel de Control > Velocidad”. |
| **Reuso** | Mapeo ya existente: `DASHBOARD_ROUTES` en `UnifiedDashboard.tsx` tiene path → tabIndex; se puede derivar etiqueta (ej. “Puntos Negros”) desde ahí o desde `DirectoryPage` DIRECTORY. |
| **Archivos** | `UnifiedDashboard.tsx`: encima del contenido del tab, renderizar breadcrumb (ej. Panel de Control > {nombreTab}) usando `location.pathname` y un mapa path → nombre. No toca APIs. |
| **Roles** | Mismos que cada tab (`DASHBOARD_VIEW_MANAGER`, `STABILITY_VIEW_BLACK_SPOTS`, `SESSIONS_VIEW`). |

---

### 4. Puntos negros – Botón “Abrir en visor” en popup/modal de evento

| Campo | Valor |
|-------|--------|
| **Ruta** | `/dashboard/puntos-negros` |
| **Componente** | `frontend/src/components/stability/BlackSpotsTab.tsx`; opcional `StabilityEventPopup.tsx` si se pasa el botón al popup. |
| **Hueco** | Los eventos no exponen `sessionId` en la respuesta y no hay botón para abrir la sesión en el visor. |
| **Backend** | `backend/src/routes/hotspots.ts`: en el objeto que se devuelve por cada evento (~líneas 2126–2146), añadir `sessionId: e.sessionId || e.Session?.id`. Sin endpoint nuevo. Filtrado por organización ya aplicado en la query. |
| **Frontend** | En el popup del marker (y en el modal de detalle de cluster) añadir botón “Abrir en visor” que navegue a `/formacion/visor?sessionId=${event.sessionId}`; mostrar solo si `event.sessionId` existe. `useNavigate()` de react-router-dom. |
| **Hook/Service** | Datos ya vienen de `useBlackSpotsData` → `GET /api/hotspots/critical-points`. Tras el cambio de backend, los eventos incluirán `sessionId`. |
| **organizationId** | Ya aplicado en hotspots (query con Session.organizationId). |
| **Roles** | `Permission.STABILITY_VIEW_BLACK_SPOTS`. |

*(Detalle completo en `docs/plans/2026-02-08-dashboard-formacion-verificaciones-diseno.md`.)*

---

### 5. Velocidad – Indicador de tendencia (esta semana vs anterior)

| Campo | Valor |
|-------|--------|
| **Ruta** | `/dashboard/velocidad` |
| **Componente** | `frontend/src/components/speed/SpeedAnalysisTab.tsx` |
| **Hueco** | No hay KPI o texto tipo “Excesos esta semana: X (↑/↓ Y % respecto a la semana anterior)”. |
| **Backend** | Verificar si `GET /api/speed/summary` o `SPEED_ENDPOINTS.SUMMARY` acepta dos rangos (esta semana / semana anterior) o si hay que hacer 2 llamadas. Si no hay agregación por periodo, opción: dos llamadas con `from/to` distintos y comparar en front. |
| **Frontend** | Calcular rangos “esta semana” y “semana anterior”; pedir datos (o reutilizar si el summary ya devuelve por periodo); mostrar tarjeta o línea con comparativa y variación %. Usar `SPEED_ENDPOINTS` desde `config/api.ts`; header `X-Organization-ID` ya lo aplica `apiService`. |
| **organizationId** | Incluido por interceptor en todas las peticiones. |
| **Roles** | `Permission.STABILITY_VIEW_BLACK_SPOTS`. |

---

### 6. Sesiones – Export de lista de sesiones (tabla) a Excel/PDF

| Campo | Valor |
|-------|--------|
| **Ruta** | `/dashboard/sesiones` |
| **Componente** | `frontend/src/components/sessions/SessionsAndRoutesView.tsx` (o `SessionsSimpleView` si aplica). |
| **Hueco** | Export actual está centrado en “ruta + eventos” (PDF/Word). No hay export explícito de la **tabla** de sesiones del día/filtro (columnas: vehículo, fecha, duración, km, nº eventos, etc.) a Excel o PDF. |
| **Reuso** | `useRouteExportFunction` y servicios en `usePDFExport.ts` (exportToExcel). Ver si se puede reutilizar para “lista de sesiones” con columnas fijas. |
| **Backend** | Si se prefiere Excel desde backend: verificar si existe algo tipo `GET /api/sessions/export?from=&to=&vehicleIds=` que devuelva CSV/Excel; si no, **BLOQUEADO** hasta definir contrato. Alternativa: generar Excel en front desde los datos ya cargados (sesiones del día en estado). |
| **Archivos** | Botón “Exportar lista a Excel” en la barra de sesiones; función que tome `sessions` (del estado o de `useSessionsData`), construya filas y use `pdfExportService.exportToExcel` o similar. |
| **organizationId** | Los datos de sesiones ya vienen filtrados por org (APIs de sesiones con header/query org). |
| **Roles** | `Permission.SESSIONS_VIEW`. |

---

### 7. Formación – Casos: carpetas o colecciones

| Campo | Valor |
|-------|--------|
| **Ruta** | `/formacion/casos` |
| **Componente** | `frontend/src/pages/formacion/CasosEstudioPage.tsx` |
| **Hueco** | No hay agrupación de casos en “carpetas” o “colecciones” (ej. “Curso 2025 – Frenadas”). |
| **Backend** | **BLOQUEADO:** confirmar si existe modelo o endpoint para “colección” o “folder” de casos. Buscar en `backend/src/routes/caseStudies.ts` y `CaseStudyService` / Prisma (tabla `CaseStudy`). Si no existe: diseño con tabla `case_study_collection` (id, organizationId, name, createdAt) y relación case_study → collection_id; CRUD de colecciones con `organizationId` y roles. |
| **Frontend** | Tras tener API: filtro o selector por colección; al crear/editar caso, asignar colección. Usar `frontend/src/services/caseStudies.ts`; añadir métodos para colecciones y URLs en `config/api.ts` si se crean. |
| **Roles** | Casos hoy solo ADMIN en navegación; colecciones mismo criterio. |

---

### 8. Formación – Comparador: sincronización por tiempo absoluto o % de recorrido

| Campo | Valor |
|-------|--------|
| **Ruta** | `/formacion/comparador` |
| **Componente** | `frontend/src/pages/formacion/ComparisonPage.tsx`; `DualTimelineViewer.tsx` o `DualVisorComparison.tsx`. |
| **Hueco** | Hoy la sincronización es “reproducción a la vez” (syncPlayback). No hay modo “mismo tiempo absoluto” (ej. ambas sesiones a las 10:32) ni “mismo % del recorrido” (ej. 50 % de la ruta A = 50 % de la ruta B). |
| **Reuso** | Timelines ya reciben `currentIdx` y datos de tiempo; añadir modo `syncMode: 'playback' | 'absolute_time' | 'progress_pct'` y, en los dos nuevos, calcular índices a partir de timestamps o de longitud acumulada. |
| **Backend** | No necesario; cálculo en front con datos ya cargados (timeline de cada sesión). |
| **Archivos** | `DualTimelineViewer` / componente que maneje los dos timelines: estado para `syncMode`; al cambiar, calcular índices A y B equivalentes y setear currentIdx de ambos. |
| **Roles** | Menú Formación (mismo que comparador). |

---

### 9. Centralizar URL de informes de formación en config

| Campo | Valor |
|-------|--------|
| **Ruta** | Afecta a cualquier vista que use informes de formación (visor, comparador). |
| **Componente** | `frontend/src/hooks/useFormacionReport.ts` |
| **Hueco** | El path `'/api/formacion/reports/generate'` está hardcodeado; las reglas V3 piden usar `config/api.ts`. |
| **Archivos** | En `frontend/src/config/api.ts` añadir p. ej. `FORMATION_REPORT_ENDPOINTS = { GENERATE: \`${API_BASE_URL}/api/formacion/reports/generate\` }`. En `useFormacionReport.ts` usar `FORMATION_REPORT_ENDPOINTS.GENERATE` en lugar del string. |
| **organizationId** | Sin cambio; backend ya usa `requireOrg`. |

---

## Explicación de cada idea y por qué implementarla

### 1. Login – Recuperación de contraseña

**Qué es:** Un enlace “¿Olvidaste tu contraseña?” en la pantalla de login que permite al usuario introducir su email y recibir un enlace para restablecer la contraseña (flujo clásico forgot-password).

**Por qué implementarlo:**
- **Experiencia de uso:** Evita que un usuario que olvidó la contraseña quede bloqueado y dependa de un administrador para resetearla. Es lo que cualquier usuario espera en una aplicación profesional.
- **Menos carga operativa:** Los administradores no tienen que hacer resets manuales ni compartir contraseñas temporales por otros canales.
- **Seguridad y cumplimiento:** Un flujo controlado (email + token con expiración) es más seguro que enviar contraseñas por correo o que el usuario reutilizar la misma contraseña indefinidamente.
- **Imagen del producto:** La ausencia de “recuperar contraseña” se percibe como producto incompleto o de bajo nivel.

---

### 2. Login – Mensaje “Sesión expirada” en pantalla de login

**Qué es:** Cuando el usuario es redirigido al login porque su sesión ha caducado (401), mostrar un mensaje claro tipo “Tu sesión ha expirado. Inicia sesión de nuevo.” en lugar de solo la pantalla de login sin explicación.

**Por qué implementarlo:**
- **Claridad:** El usuario entiende por qué está otra vez en login (no piensa que ha fallado la contraseña ni que hay un error del sistema).
- **Confianza:** Reduce la sensación de “me han echado sin avisar” y evita reintentos innecesarios con la contraseña.
- **Esfuerzo mínimo:** Solo pasar un flag (state o query) al hacer `redirectToLogin()` y mostrar un Alert condicional en `Login.tsx`; no requiere backend ni nuevos endpoints.

---

### 3. Dashboard – Breadcrumbs (Panel de Control > [tab actual])

**Qué es:** Una línea de navegación encima del contenido del dashboard, por ejemplo “Panel de Control > Velocidad” o “Panel de Control > Puntos Negros”, que refleja la ruta actual.

**Por qué implementarlo:**
- **Orientación:** En un panel con muchas pestañas (KPIs, Estados, Puntos Negros, Velocidad, Sesiones, Visor, Tendencias) el usuario sabe en todo momento dónde está, sobre todo si llega por enlace directo o tras guardar favoritos.
- **Coherencia con el resto del producto:** Si otras áreas usan breadcrumbs o rutas profundas, el dashboard no queda como excepción.
- **Accesibilidad y usabilidad:** Mejora la navegación para todos y ayuda a lectores de pantalla. No requiere APIs nuevas; basta con el mapeo path → nombre que ya tienes en `DASHBOARD_ROUTES` o en el directorio.

---

### 4. Puntos negros – Botón “Abrir en visor”

**Qué es:** En el popup o modal de un evento (o cluster) del mapa de Puntos Negros, un botón “Abrir en visor” que abre esa misma sesión en el visor de formación (`/formacion/visor?sessionId=...`), con el contexto del evento/sesión ya cargado.

**Por qué implementarlo:**
- **Cierre del flujo análisis → acción:** El usuario ve un punto negro, quiere revisar qué pasó en esa sesión (timeline, mapa, eventos). Hoy tiene que anotar vehículo/fecha/sesión e ir a Sesiones o Visor a buscar manualmente. Con el botón va directo al contexto correcto.
- **Uso en formación:** Un formador puede localizar un evento crítico en el mapa y, en un clic, usarlo en clase en el visor sin cambiar de contexto mental.
- **Impacto técnico acotado:** Backend solo añade `sessionId` al payload que ya construye; front añade un botón y una navegación. El diseño ya está descrito en el plan anterior.

---

### 5. Velocidad – Indicador de tendencia (esta semana vs anterior)

**Qué es:** Un pequeño KPI o bloque de texto en la vista de Velocidad que diga algo como “Excesos esta semana: 12 (↓ 20 % respecto a la semana anterior)” o “↑ 15 %”, para ver si la flota mejora o empeora.

**Por qué implementarlo:**
- **Toma de decisiones:** Los responsables quieren saber si las medidas (formación, recordatorios, geocercas) están teniendo efecto. Un número absoluto (“12 excesos”) no lo dice; la comparación con la semana anterior sí.
- **Comunicación interna:** Facilita informes tipo “esta semana hemos reducido un X % los excesos” sin tener que exportar datos y calcular a mano.
- **Encaje en el Panel de Control:** Refuerza la idea de “panel de control” con indicadores de evolución, no solo fotos fijas.

---

### 6. Sesiones – Export de lista de sesiones a Excel/PDF

**Qué es:** Un botón (por ejemplo “Exportar lista”) que exporte la **tabla** de sesiones del día o del filtro actual (vehículo, fecha, etc.) a Excel o PDF: columnas como vehículo, fecha, duración, km, número de eventos, etc., no el detalle de rutas/eventos que ya exportas con el PDF/Word actual.

**Por qué implementarlo:**
- **Informes y auditoría:** Necesidad de “listado de todas las sesiones del día/mes” para reuniones, auditorías o cumplimiento, en un formato que se pueda abrir en Excel o adjuntar en PDF.
- **Completar la oferta de exportación:** Ya existe export de “contenido de sesión” (ruta + eventos); falta el “índice” de sesiones (qué sesiones hay y sus métricas resumidas). Son dos necesidades distintas.
- **Reutilización:** Puedes apoyarte en `exportToExcel` o en los datos de sesiones que ya cargas; la lógica puede ser solo front o complementarse con un endpoint de export si lo definís.

---

### 7. Formación – Casos: carpetas o colecciones

**Qué es:** Poder agrupar casos de estudio en colecciones o carpetas (por ejemplo “Curso 2025 – Frenadas”, “Errores comunes en glorietas”), filtrar por colección y asignar un caso a una colección al crearlo o editarlo.

**Por qué implementarlo:**
- **Organización a medida que crece la biblioteca:** Con muchos casos, una lista plana se vuelve difícil de usar. Las colecciones permiten preparar “bloques” para un curso o un tema sin mezclar todo.
- **Mejor uso en clase:** El formador puede abrir “solo los casos de esta unidad” o “casos críticos de este mes” en lugar de buscar uno a uno.
- **Escalabilidad del módulo de formación:** Sin agrupación, el módulo de casos se queda limitado a pocos ejemplos; con colecciones se puede crecer de forma ordenada.

---

### 8. Comparador – Sincronización por tiempo absoluto o % de recorrido

**Qué es:** Además de “reproducir las dos sesiones a la vez” (que ya existe), poder elegir:
- **Mismo tiempo absoluto:** Por ejemplo ver ambas sesiones en el instante “10:32” de cada una (útil si quieres comparar “qué hacía cada conductor a la misma hora”).
- **Mismo % del recorrido:** Por ejemplo 50 % de la ruta A y 50 % de la ruta B (útil para comparar “mitad del trayecto” aunque las duraciones sean distintas).

**Por qué implementarlo:**
- **Comparaciones más útiles para formación:** Comparar “misma hora del día” ayuda a ver patrones horarios; comparar “mismo tramo del recorrido” (por %) ayuda a ver diferencias en un tramo concreto (glorieta, salida de parque, etc.).
- **Solo front:** No requiere cambios de backend; los datos de timeline ya están cargados; es añadir modos de cálculo de índices y actualizar `currentIdx` de ambos reproductores.
- **Diferenciación:** Pocos sistemas ofrecen comparación por % de recorrido; es un detalle que los formadores valoran.

---

### 9. Centralizar URL de informes de formación en config

**Qué es:** Definir en `frontend/src/config/api.ts` la URL del endpoint de generación de informes de formación (por ejemplo `FORMATION_REPORT_ENDPOINTS.GENERATE`) y usar esa constante en `useFormacionReport.ts` en lugar del string `'/api/formacion/reports/generate'` hardcodeado.

**Por qué implementarlo:**
- **Cumplimiento de las reglas V3:** Las reglas del proyecto exigen no hardcodear URLs y usar `config/api.ts`. Es una deuda técnica explícita en el plan.
- **Mantenimiento y entornos:** Si cambia la ruta del API o se usan distintos backends (staging, producción), se cambia en un solo sitio.
- **Consistencia:** El resto de módulos ya usan `config/api.ts`; formación queda alineado con el resto y se evitan errores al copiar/pegar URLs en otros sitios.
- **Esfuerzo muy bajo:** Un par de líneas en `api.ts` y una en el hook.

---

## Resumen priorizable

| ID | Idea | Esfuerzo | Dependencias |
|----|------|----------|--------------|
| DASH-PN-007 | Puntos negros: “Abrir en visor” (sessionId en API + botón) | Bajo | Ninguna; diseño ya en plan anterior. |
| CONFIG | Formación reports en `config/api.ts` | Muy bajo | Ninguna. |
| LOGIN-EXPIRED | Mensaje “Sesión expirada” en login | Bajo | Cambio en `api.ts` redirect + estado en Login. |
| BREADCRUMB | Breadcrumbs en dashboard | Bajo | Ninguna. |
| VEL-TREND | Velocidad: tendencia semana vs anterior | Medio | Confirmar si summary admite dos rangos o 2 llamadas. |
| SES-EXPORT | Sesiones: export lista a Excel/PDF | Medio | Decidir backend vs solo front. |
| LOGIN-FORGOT | Recuperación de contraseña | Alto | Confirmar/auth backend; flujo email. |
| CASOS-COLL | Casos: colecciones/carpetas | Alto | Diseño backend (modelo + API). |
| COMP-SYNC | Comparador: sync por tiempo o % | Medio | Solo front; lógica de índices. |

---

*Documento para uso por IA ejecutora: no proponer endpoints nuevos sin verificar en repo; todas las llamadas API deben poder pasar por `config/api.ts`; todo cambio debe respetar `organizationId` y roles.*
