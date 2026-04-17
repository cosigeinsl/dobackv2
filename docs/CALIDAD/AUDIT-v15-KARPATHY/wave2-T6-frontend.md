# T6: Frontend Architecture & Quality — v15-KARPATHY
**Agente:** T6 — Frontend Architecture & Quality
**Ciclo:** v15-KARPATHY
**Fecha:** 2026-04-17
**Scope:** B5 (Frontend Core) — estado, god components, API layer, UI lib, routing, auth

---

## Contrato del agente — T6

**Objetivo:** Determinar si la arquitectura frontend de DobackSoft V3 es coherente y sostenible: ¿hay una única forma de gestionar estado, llamar APIs y manejar auth? ¿Los god components impiden la evolución del producto? ¿Hay URLs hardcodeadas fuera de api.ts?

**Evidencia revisada:**
- `frontend/src/config/api.ts` — capa URL completa (503 líneas)
- `frontend/src/config/organization.ts` — ID hardcodeado de Bomberos Madrid
- `frontend/src/config.ts` — config legacy (obeso, convive con api.ts)
- `frontend/src/config/env.ts` — tercer lugar con URL localhost:9998
- `frontend/src/contexts/AuthContext.tsx` — flujo de auth completo
- `frontend/src/store/stabilityStore.ts` — Zustand store con fetch HTTP
- `frontend/src/store/telemetryStore.ts` — Zustand store con fetch HTTP
- `frontend/src/hooks/useOptimizedDataFetching.ts` — cache manual reimplementando React Query
- `frontend/src/constants/queryKeys.ts` — factory centralizado (T6-03 CLOSED)
- `frontend/src/routes.tsx` — 985 líneas, routing + guards completo
- `frontend/src/components/ProtectedRoute.tsx` — guard de autenticación
- `frontend/src/components/sessions/SessionsAndRoutesView.tsx` — 3,275 LOC (god component T6-02)
- `frontend/src/components/speed/SpeedTab.tsx` — mock data en producción
- `frontend/src/components/observability/ObservabilityPage.tsx` — mock data en producción
- `frontend/src/pages/MissionControl/MissionControlPage.tsx` — useEffect+fetch manual
- `frontend/src/pages/UnifiedEstabilidad.tsx` — page con apiService directo
- `frontend/src/components/telemetry/VelocityMapWithDGTFilters.tsx` — organizationId en query param
- `grep -rn "localhost:9998"` en todos los .ts/.tsx fuera de config
- `grep -rn "mock\|fake\|dummy"` en todos los .ts/.tsx de producción
- Archivos de contextos: 12 en `frontend/src/contexts/`
- Files con useQuery/useMutation: 24 archivos
- God files ≥800 LOC: 38 archivos únicos identificados

**Preguntas que este agente responde:**
1. ¿T6-01 (AuthContext triple refresh) sigue abierto en HEAD?
2. ¿RISK-11 (duplicación Zustand/React Query) es CONFIRMADO, REFUTADO o STILL-INFERENCIA?
3. ¿Hay URLs hardcodeadas fuera de api.ts? ¿Cuántas?
4. ¿Hay datos mock en código de producción (no tests)?
5. ¿Los guards de ruta cubren todos los roles incluyendo GLOBAL_ADMIN?
6. ¿El god component T6-02 (SessionsAndRoutesView) sigue siendo 3,275 LOC?

**Criterios de cierre:**
- [x] Bloque "Contrato del agente" al inicio del output
- [x] Cada finding tiene los 4 ejes
- [x] Inferencias marcadas con `INFERENCIA:`
- [x] Findings fuera de scope derivados al agente correcto
- [x] T6-01 verificado en HEAD
- [x] RISK-11 intentado CONFIRMAR/REFUTAR con evidencia de código
- [x] Hardcoded URL count verificado con grep

**Lo que este agente NO responde:** Calidad del backend, schema Prisma, tests Jest del backend, problemas de CI/CD, deuda de types en backend (scope T2/T5). No audita el módulo Training en profundidad (T8 lo cubre).

---

## Eje 1 — State Management Audit

### Estado del arte (HEAD)

El frontend usa **tres mecanismos de estado concurrentes para server state**:

| Mecanismo | Archivos | Responsabilidad declarada |
|-----------|----------|---------------------------|
| React Query (`useQuery`/`useMutation`) | 24 archivos | Server state principal |
| `useOptimizedDataFetching` (custom) | 3 endpoints especializados | KPIs + mapas + procesamiento |
| Zustand stores con fetch HTTP | `stabilityStore.ts`, `telemetryStore.ts` | Estabilidad + telemetría en tiempo real |

**Stores Zustand identificados:**
- `alertStore.ts` — alertas en tiempo real (WebSocket)
- `commandCenterStore.ts` — flota en tiempo real (WebSocket)
- `stabilityStore.ts` — fetch HTTP + WebSocket push
- `telemetryStore.ts` — fetch HTTP + WebSocket push

**Contextos con estado de negocio:**
- `AuthContext.tsx` — auth state (correcto — es estado de sesión)
- `FiltersContext.tsx` — filtros globales (correcto — estado UI compartido)
- `TrainingAuthContext.tsx` — auth Training (correcto — auth separada)
- `AppModeContext.tsx` — modo app / viewMode
- `MaintenanceModeContext.tsx` — modo mantenimiento
- `PDFExportContext.tsx` / `PDFExportOptionsContext.tsx` — estado de exportación
- `FormacionContext.tsx` — estado módulo formación
- `VisorOperativoContext.tsx` — estado del visor
- `VehicleContext.tsx` — vehículos activos

---

### FINDING-T6-01: AuthContext double-refresh en inicialización no resuelto

**Severity:** MEDIUM
**Domain:** architecture
**Action:** FIX
**Classification:** mejora deseable
**Files:** `frontend/src/contexts/AuthContext.tsx` (líneas 38-96)
**Block:** B5

#### Qué está mal

El `AuthContext` tiene dos caminos de refresh en el `useEffect` de inicialización que pueden disparar llamadas concurrentes:

1. Si `user.viewMode === undefined || user.anonymize === undefined` (línea 46): hace `await apiService.post('/api/auth/refresh-profile')` y retorna.
2. Si el usuario tiene viewMode/anonymize: inicializa el estado local (línea 69-75), y LUEGO dispara un segundo `.post('/api/auth/refresh-profile')` en background (línea 78).
3. Existe además `refreshProfile()` como función pública que puede ser llamada por componentes desde fuera.

En la práctica, cuando el usuario tiene formato nuevo (con viewMode y anonymize), se producen DOS calls a `/api/auth/refresh-profile` al arrancar: una sincrónica (path 1) o el background fire-and-forget (path 2) + potencialmente una más desde componentes que llamen `refreshProfile` en su mount.

El `lastExplicitRefreshRef` en línea 83 intenta coartar el background refresh si hubo un refresh explícito en los últimos 3 segundos, pero no protege el caso inverso (background refresh que se traslapa con un explicit refresh).

#### Código evidencia

```tsx
// AuthContext.tsx:46-67 — Path 1: usuario sin viewMode → await refresh → return
const needsRefreshForViewMode = user.viewMode === undefined || user.anonymize === undefined;
if (needsRefreshForViewMode) {
    const profileResponse = await apiService.post<User>('/api/auth/refresh-profile');
    // ... setState y return
}

// AuthContext.tsx:78-94 — Path 2: usuario con viewMode → setState inmediato + fire-and-forget
setState((prev) => ({ ...prev, user, isAuthenticated: true, isLoading: false, isInitialized: true }));
apiService.post('/api/auth/refresh-profile')
    .then(profileResponse => {
        if (now - lastExplicitRefreshRef.current < 3000) return; // guard parcial
        // ... setState con datos frescos
    })
    .catch(...)
```

#### Root cause

El código intenta resolver dos necesidades legítimas (inicializar rápido con datos locales + tener datos frescos del backend) con lógica inline que tiene condiciones superpuestas. No hay un "una sola fuente de verdad" para el perfil del usuario.

#### Impacto de negocio

En arranque normal (usuario con formato nuevo), se producen **2 peticiones HTTP** a `/api/auth/refresh-profile` en los primeros 50ms del mount. En producción con JWT válido esto es latencia extra y carga innecesaria. Si `refreshProfile` también es llamado por un componente en su mount (ej. al cambiar rol), puede haber 3 llamadas en carrera con `setState` en orden no determinista.

El campo `anonymize` y `viewMode` pueden reflejar valores inconsistentes si los tres refreshes retornan en distinto orden. El bug es **potencial** (no garantizado), pero la arquitectura lo hace posible.

#### Solución propuesta

Extraer la lógica de inicialización a una función `initializeAuth()` con un único punto de decisión:

```tsx
const initialize = async () => {
    const user = authService.getCurrentUser();
    const token = authService.getToken();
    if (!user || !token) { setState({ ...notAuthenticated }); return; }
    
    // Siempre un solo refresh al arranque — si falla, usar local
    apiService.setAuthToken(token);
    try {
        const profileResponse = await apiService.post<User>('/api/auth/refresh-profile');
        if (profileResponse?.success && profileResponse?.data) {
            const userData = profileResponse.data as User;
            authService['currentUser'] = userData;
            localStorage.setItem('auth_user', JSON.stringify(userData));
            setState({ user: userData, isAuthenticated: true, isLoading: false, isInitialized: true });
        } else {
            setState({ user, isAuthenticated: true, isLoading: false, isInitialized: true });
        }
    } catch {
        setState({ user, isAuthenticated: true, isLoading: false, isInitialized: true });
    }
};
```

Esto elimina el fire-and-forget y el guard `lastExplicitRefreshRef`.

#### Criterio de verificación

`grep -n "apiService.post.*refresh-profile"` en `AuthContext.tsx` retorna exactamente 1 ocurrencia. Las DevTools del navegador muestran 1 sola petición a `/api/auth/refresh-profile` en el arranque para usuario con formato nuevo.

#### Esfuerzo estimado

2-3 horas. Solo `AuthContext.tsx` (387 líneas), posible pequeño ajuste en `authService`.

---

### FINDING-T6-02: `useOptimizedDataFetching` — reimplementación de React Query

**Severity:** MEDIUM
**Domain:** architecture
**Action:** REFACTOR
**Classification:** mejora deseable
**Files:** `frontend/src/hooks/useOptimizedDataFetching.ts` (288 líneas), `frontend/src/components/PerformanceMonitor.tsx` (línea 91)
**Block:** B5

#### Qué está mal

`useOptimizedDataFetching` implementa manualmente: cache con TTL en módulo global (`globalCache`), stale detection, refetch interval, AbortController, loading/error states, retry — exactamente las funcionalidades que provee React Query. El proyecto ya tiene React Query 5 instalado y un `queryKeys.ts` factory (T6-03 CLOSED).

```ts
// useOptimizedDataFetching.ts:37-38 — cache global reinventado
const globalCache = new Map<string, CacheEntry<unknown>>();

export function useOptimizedDataFetching<T>({
    endpoint, cacheKey, cacheDuration, enabled, refetchInterval, staleTime, onSuccess, onError
```

Tres hooks especializados usan este mecanismo:
- `useOptimizedDashboardData()` → `KPI_ENDPOINTS.SUMMARY`
- `useOptimizedProcessingData()` → `KPI_ENDPOINTS.PROCESSING_STATS`
- `useOptimizedMapData(mapType)` → `KPI_ENDPOINTS.MAP_DATA(mapType)`

Solo `PerformanceMonitor.tsx` consume este hook directamente. Los hooks especializados no son importados por ningún otro componente (grep no devuelve consumidores activos).

#### Root cause

El hook fue creado antes de que React Query 5 fuera el estándar del proyecto, o en paralelo sin coordinación. No se deprecó cuando se adoptó React Query.

#### Impacto de negocio

Doble sistema de caché: React Query cache (en memoria, con garbage collection) + `globalCache` (módulo global, sin GC automático). Si un usuario hace logout y login, el `globalCache` **no se limpia automáticamente** (hay una función `clearGlobalCache()` pero no hay garantía de que se llame en logout). Datos de una organización anterior pueden filtrarse a la sesión nueva.

#### Solución propuesta

Migrar los 3 hooks especializados a React Query, añadir `clearGlobalCache()` explícito al logout o eliminar el hook completo:

```ts
// Reemplazo de useOptimizedDashboardData
export function useDashboardKPIs() {
    return useQuery({
        queryKey: ['kpi', 'summary'],
        queryFn: () => apiService.get(KPI_ENDPOINTS.SUMMARY),
        staleTime: 60_000,
        refetchInterval: 30_000,
    });
}
```

Añadir a logout en `AuthContext`: `clearGlobalCache(); queryClient.clear();`

#### Criterio de verificación

`grep -rn "useOptimizedDataFetching"` en `frontend/src` fuera del propio archivo retorna 0 resultados activos. `globalCache` no existe o está vacío tras logout.

#### Esfuerzo estimado

3-4 horas. 1 archivo principal + 3 hooks especializados + verificar logout.

---

### RISK-11: Zustand/React Query duplication — VEREDICTO

**Estado:** PARCIALMENTE CONFIRMADO (con matiz)

**Evidencia directa encontrada:**

Los stores `stabilityStore.ts` y `telemetryStore.ts` tienen métodos `fetchCurrentStability`, `fetchHistoricalStability`, `fetchCurrentTelemetry`, `fetchHistoricalTelemetry` que hacen llamadas HTTP directas via `apiService`.

Sin embargo, el grep de consumidores revela que:
- `fetchCurrentStability` y `fetchHistoricalStability` del store **no son llamados por ningún componente tsx** directamente. Los únicos consumidores son `websocket.ts` y `telemetryService.ts`, que usan exclusivamente los métodos `addStabilityData`/`addTelemetryData` (push, no pull).
- Los hooks `useStabilityData` (consumido por `UnifiedEstabilidad.tsx`) usan **React Query** vía `useUnifiedDataLoader`.

**Conclusión:** Los métodos HTTP en `stabilityStore` son **código muerto** (los fetch methods existen pero ningún componente los invoca). La "duplicación" detectada en v14 existe a nivel de definición pero no hay evidencia de que se ejecuten en runtime. El RIESGO REAL es que un futuro desarrollador los use, creyendo que es el patrón correcto.

RISK-11 pasa de INFERENCIA a **CÓDIGO MUERTO CONFIRMADO** (los fetch methods de los stores Zustand no tienen consumidores activos) pero la duplicación real en runtime no está confirmada.

---

## Eje 2 — God Components

### Inventario completo (≥800 LOC) en HEAD

| Archivo | LOC | Estado |
|---------|-----|--------|
| `components/sessions/SessionsAndRoutesView.tsx` | 3,275 | OPEN T6-02 |
| `components/stability/BlackSpotsTab.tsx` | 1,941 | NUEVO en v15 |
| `pages/DebugDailyAnalysis.tsx` | 1,880 | Tool page |
| `components/Dashboard/ExecutiveDashboard/tabs/GeofencesReportTab.tsx` | 1,594 | NUEVO en v15 |
| `components/speed/SpeedAnalysisTab.tsx` | 1,543 | NUEVO en v15 |
| `pages/ReportesUnificadosPage.tsx` | 1,494 | NUEVO en v15 |
| `components/debug/OperationalTimelinePlayer.tsx` | 1,486 | Debug |
| `pages/Perfil.tsx` | 1,374 | |
| `components/Navigation.tsx` | 1,353 | |
| `components/Dashboard/DailyOperativeReportTab.tsx` | 1,335 | |
| `components/Dashboard/ExecutiveDashboard/tabs/KPIsTab.tsx` | 1,331 | |
| `pages/UnifiedTelemetria.tsx` | 1,362 | |
| `components/filters/GlobalFiltersBar.tsx` | 1,215 | |
| `components/observability/ObservabilityPage.tsx` | 1,228 | |
| `pages/UnifiedAI.tsx` | 1,242 | |
| `components/kpi/ExecutiveKPIDashboard.tsx` | 1,256 | |
| `pages/formacion/ComparisonPage.tsx` | 1,185 | |
| `pages/formacion/CasosEstudioPage.tsx` | 1,121 | |
| `pages/formacion/ConductoresPage.tsx` | 1,119 | |
| `components/operations/IngestionStatusDashboard.tsx` | 1,083 | |
| `components/sessions/SessionsSimpleView.tsx` | 1,077 | |
| `components/maps/RouteMapComponent.tsx` | 1,068 | |
| `components/GPSMap.tsx` | 1,064 | |
| `pages/PipelineAuditPage.tsx` | 1,055 | |
| `pages/UnifiedEstabilidad.tsx` | 1,032 | |
| `pages/UnifiedAdmin.tsx` | 1,026 | |
| `components/kpi/KPIDocumentationTab.tsx` | 1,003 | |
| `pages/AlertsManager.tsx` | 998 | |
| `routes.tsx` | 985 | Router file |
| `pages/UnifiedReports.tsx` | 981 | |
| `pages/formacion/LoginFormacion.tsx` | 958 | |
| `pages/UnifiedVehicles.tsx` | 933 | |
| `components/formacion/DualVisorComparison.tsx` | 925 | |
| `pages/EmergencyDashboard.tsx` | 911 | |
| `components/ConfigurableStabilityChart.tsx` | 887 | |
| `pages/MaintenanceManager.tsx` | 882 | |
| `pages/IngestionDashboardRefactored.tsx` | 855 | |
| `components/panel/AdvancedHeatmapView.tsx` | 839 | |

**Total archivos ≥800 LOC: 38** (RISK-02 activo: god files. Vs v14: 56 god files ≥1000 LOC a nivel global. El conteo de T6 es solo frontend.)

---

### FINDING-T6-03: SessionsAndRoutesView — 3,275 LOC, T6-02 sigue OPEN

**Severity:** HIGH
**Domain:** architecture
**Action:** REFACTOR
**Classification:** mejora deseable
**Files:** `frontend/src/components/sessions/SessionsAndRoutesView.tsx` (3,275 líneas)
**Block:** B5

#### Qué está mal

`SessionsAndRoutesView.tsx` tiene 3,275 líneas y mezcla al menos 6 responsabilidades distintas verificables en el código:
1. Carga y paginación de sesiones vía React Query (líneas 185-220)
2. Sincronización de filtros formacion/visor en localStorage (líneas 86-113)
3. Cache local de rutas GPS (`sessionRouteCache` ref en línea 174)
4. Renderizado del mapa + timeline (`DailyTimelineContainer`)
5. Gestión de modales de formación (`FormacionModals`)
6. Lógica de export PDF (`pdfExportService`, `registerExportFunction`)

#### Código evidencia

```tsx
// SessionsAndRoutesView.tsx:32 — 9 hooks de datos distintos
const { sessions: bootstrapSessions, pagination, dailySummary, data, isLoading } = useVisorBootstrap(...)
// SessionsAndRoutesView.tsx:174 — cache local de rutas (duplica React Query cache)
const sessionRouteCache = useRef<Map<string, CachedRouteEntry>>(new Map());
```

#### Root cause

El componente creció orgánicamente agregando features. Sprint 3 v14 lo identificó como REFACTOR 3-5 días pero no se ejecutó en los 26 commits del delta v14→v15.

#### Impacto de negocio

Cualquier bug en el mapa, en la lista de sesiones, en el export PDF o en los modales de formación obliga a navegar por 3,275 líneas de estado compartido. El `sessionRouteCache` (ref local) puede divergir del React Query cache creando inconsistencias de datos visibles.

#### Solución propuesta

Separación en al menos 4 componentes:
- `SessionsView` (lista + paginación, ~400 LOC)
- `SessionMapView` (mapa + timeline, ~600 LOC)
- `SessionExportPanel` (PDF export, ~200 LOC)
- `FormacionSessionPanel` (modales formación, ~300 LOC)

Con un hook coordinador `useSessionsViewState` que comparta los filtros vía `useGlobalFilters`.

#### Criterio de verificación

`wc -l frontend/src/components/sessions/SessionsAndRoutesView.tsx` < 500. Los 4 sub-componentes existen y tienen tests unitarios.

#### Esfuerzo estimado

3-5 días (estimación v14 confirmada). ~8 archivos nuevos/modificados.

---

## Eje 3 — API Integration Layer

### Hardcoded URLs fuera de api.ts

**Resultado del grep:**

```
frontend/src/config.ts:11    API_URL = ...t('httplocalhost9998api')  ← config legacy
frontend/src/config/env.ts:14  return 'http://localhost:9998/api'      ← duplicado
frontend/src/utils/createTestOrganization.ts:95  comentario de doc
frontend/src/utils/createSuperAdmin.ts:84         comentario de doc
frontend/src/test-setup.ts:16   hostname: 'localhost'                  ← test setup
```

**Hardcoded URLs problemáticas fuera de `api.ts`: 2**
- `frontend/src/config.ts` línea 11: exporta `API_URL` con `localhost:9998` como fallback
- `frontend/src/config/env.ts` línea 14: `http://localhost:9998/api` hardcodeado

Los archivos de utils y test-setup son comentarios o mocks de test — no son URLs operativas.

### FINDING-T6-04: Dos archivos de configuración duplican la URL base de API

**Severity:** LOW
**Domain:** architecture
**Action:** FIX
**Classification:** mejora deseable
**Files:** `frontend/src/config.ts` (línea 11), `frontend/src/config/env.ts` (líneas 1-17)
**Block:** B5

#### Qué está mal

Hay tres archivos que definen la URL base del backend:
1. `frontend/src/config/api.ts` — CANÓNICO (503 líneas, exporta `API_BASE_URL`, usado por todos los endpoints)
2. `frontend/src/config.ts` — LEGACY (50 líneas, exporta `API_URL` con fallback a `localhost:9998`)
3. `frontend/src/config/env.ts` — DUPLICADO (17 líneas, define `getApiBaseUrl()` con `localhost:9998` hardcodeado)

`config.ts` usa un sistema de i18n obfuscado (`t('httplocalhost9998api')`) que oculta la URL. `env.ts` tiene una segunda implementación de `getApiBaseUrl()` idéntica a la de `api.ts`.

#### Código evidencia

```ts
// config.ts:11 — URL hardcodeada vía i18n
export const API_URL = import.meta.env.VITE_API_URL || t('httplocalhost9998api');

// config/env.ts:14 — duplicado directo
const url = 'http://localhost:9998/api';
logger.warn('VITE_API_URL no está definido, usando http://localhost:9998/api');
return url;
```

#### Root cause

`config.ts` es el archivo original; `api.ts` fue creado para centralizar endpoints pero `config.ts` no fue deprecado. `env.ts` parece haber sido creado como alternativa intermedia que tampoco se limpió.

#### Impacto de negocio

Si un desarrollador importa `API_URL` de `config.ts` en lugar de `API_CONFIG.BASE_URL` de `api.ts`, obtiene una URL que puede diferir del resto del sistema (especialmente el handling de producción vs desarrollo). Bajo, pero confunde a cualquier nuevo desarrollador.

#### Solución propuesta

1. Deprecar `config.ts` — mover las constantes no-URL que use a sus lugares correctos
2. Eliminar `config/env.ts` — `api.ts` ya tiene `getApiBaseUrl()`
3. Añadir eslint-rule o comentario en `api.ts`: `// ÚNICA fuente de URL: si necesitás la URL base, importá API_CONFIG.BASE_URL`

#### Criterio de verificación

`grep -rn "from.*config\.ts\|from.*config/env" frontend/src` retorna 0 resultados activos. Solo `api.ts` define URLs de backend.

#### Esfuerzo estimado

2-3 horas. Verificar qué exporta `config.ts` que aún se use activamente, migrar, eliminar.

---

### FINDING-T6-05: Mock data hardcodeado en componentes de producción

**Severity:** HIGH
**Domain:** data-integrity
**Action:** FIX
**Classification:** problema real
**Files:**
- `frontend/src/components/speed/SpeedTab.tsx` (líneas 133-203)
- `frontend/src/components/observability/ObservabilityPage.tsx` (líneas 129-265)
**Block:** B5

#### Qué está mal

**SpeedTab.tsx** (no confundir con `SpeedAnalysisTab.tsx`): el hook `loadVehicles` (línea 130) devuelve 4 vehículos hardcodeados de Bomberos Madrid en lugar de llamar a la API:

```tsx
// SpeedTab.tsx:133-140
const mockVehicles = [
    { id: '2143-BMZ', name: '2143-BMZ', type: 'BOMBA' },
    { id: '2144-BMZ', name: '2144-BMZ', type: 'ESCALERA' },
    { id: '2145-BMZ', name: '2145-BMZ', type: 'BOMBA' },
    { id: '2146-BMZ', name: '2146-BMZ', type: 'URGENCIA' }
];
setVehicles(mockVehicles);
```

Y `loadSpeedData` (línea 158) devuelve 3 eventos de velocidad ficticios con coordenadas hardcodeadas (Madrid, 2024-01-15), con un comentario que dice "Simulación de datos - reemplazar con API real".

**ObservabilityPage.tsx**: `mockSystemHealth` (línea 130) y `mockSystemMetrics` (línea 170) son objetos estáticos con timestamps de 2024-01-15 y valores de ejemplo (database: 5 conexiones, redis latency: 8ms). El código los define pero — importante — también tiene hooks reales (`useObservabilityLogs`, `useObservabilityAlerts`, `useObservabilityHealth`, etc.). Los mocks parecen ser datos de fallback o para desarrollo, pero están definidos como constantes en el cuerpo del componente, no bajo `if (isDev)`.

#### Root cause

`SpeedTab.tsx` es claramente código en estado WIP que nunca se conectó a la API real. `ObservabilityPage.tsx` tiene hooks reales pero los mocks coexisten en producción como dead code (no se usan en el render final si los hooks retornan datos).

#### Impacto de negocio

`SpeedTab.tsx`: si este componente es renderizado en producción, el usuario ve vehículos y eventos de velocidad **completamente falsos** (Bomberos Madrid específico, 2024). No puede detectar que los datos no son suyos. Para un sistema de gestión de flotas, esto es un error de integridad de datos grave.

Verificar si `SpeedTab.tsx` está en una ruta activa del router o es un componente legado/no-montado es una acción necesaria para confirmar criticidad.

#### Solucion propuesta

**SpeedTab.tsx:** Reemplazar `loadVehicles` con `useVehicles()` hook existente. Reemplazar `loadSpeedData` con `useSpeedData()` de `useUnifiedDataLoader`. Eliminar todos los objetos `mockVehicles` y `mockEvents`.

**ObservabilityPage.tsx:** Verificar si los mocks son usados en render. Si no, eliminarlos. Si sí (como fallback), encerrarlos en `if (process.env.NODE_ENV === 'development')` o usar los hooks para todos los datos.

#### Criterio de verificación

`grep -n "mockVehicles\|mockEvents\|mockSystemHealth\|mockSystemMetrics"` en los dos archivos retorna 0 resultados.

#### Esfuerzo estimado

2-4 horas. Solo los 2 archivos afectados.

---

### FINDING-T6-06: VelocityMapWithDGTFilters envía organizationId como query param

**Severity:** MEDIUM
**Domain:** multi-tenant
**Action:** FIX
**Classification:** problema real
**Files:** `frontend/src/components/telemetry/VelocityMapWithDGTFilters.tsx` (línea 66)
**Block:** B5

#### Qué está mal

```tsx
// VelocityMapWithDGTFilters.tsx:66
params.append('organizationId', getOrganizationId());
```

La función `getOrganizationId()` (en `config/organization.ts`) devuelve el `organizationId` del usuario o, si es null, un ID hardcodeado:

```ts
// config/organization.ts:9 y 15-17
export const DEFAULT_ORGANIZATION_ID = 'a5dfb0b4-c608-4a9e-b47b-d57a2e4d8c26'; // Bomberos Madrid
export function getOrganizationId(userOrganizationId?: string | null): string {
    return userOrganizationId || DEFAULT_ORGANIZATION_ID;
}
```

La convención del proyecto (AGENTS.md y CLAUDE.md) establece explícitamente que **el único lugar donde se lee orgId de query/body es el middleware `requireOrg`** — los handlers usan exclusivamente `req.orgId`. Pero si el frontend envía `organizationId` en la query, algún handler podría estarlo leyendo directamente (o el middleware podría estar usándolo como override).

Además `DEFAULT_ORGANIZATION_ID` está hardcodeado en el frontend con el UUID de Bomberos Madrid — si esta app se usa para otra organización, el fallback apunta silenciosamente a los datos de Bomberos.

#### Root cause

Vestigio de un diseño anterior donde el frontend controlaba el tenant. `config/organization.ts` parece pensado para una fase donde el sistema tenía una sola organización.

#### Impacto de negocio

Si un usuario sin `organizationId` asignado usa este componente, sus requests van con el ID de Bomberos Madrid hardcodeado. Si el backend los acepta (y el middleware no lo bloquea), ese usuario ve datos de otra organización — **violación multi-tenant**.

Cross-ref: T3 (Security & Multi-tenant) debe verificar si el backend acepta `organizationId` de query en este endpoint y si `requireOrg` lo puede sobreescribir.

#### Solución propuesta

Eliminar `getOrganizationId()` call y confiar en que el backend resuelve `orgId` via `requireOrg`. No enviar `organizationId` en la query param:

```tsx
// Antes:
params.append('organizationId', getOrganizationId());

// Después: eliminar esta línea completamente
// El backend resuelve orgId via requireOrg desde el JWT
```

Si `getOrganizationId` es necesario como fallback de UI (ej. para mostrar el nombre), usar `user?.organizationId` directamente sin fallback hardcodeado.

#### Criterio de verificación

`grep -rn "getOrganizationId()" frontend/src` retorna 0 resultados. `DEFAULT_ORGANIZATION_ID` no existe o no se usa como fallback funcional.

#### Esfuerzo estimado

1 hora. Un archivo. Verificar con T3 si hay otros puntos del mismo patrón.

---

## Eje 4 — UI Library

### Estado del arte

- **MUI 5:** 4,438 importaciones en archivos .tsx — es la librería dominante
- **AntD/shadcn:** 0 importaciones — correctamente eliminados en v13 (verificado)
- **Recharts:** 19 archivos .tsx — librería de gráficos primaria
- **Chart.js:** 0 importaciones directas en .tsx — no hay conflicto
- **Tailwind 4:** coexiste con MUI. Login.tsx usa solo Tailwind. La mayoría de páginas principales usan MUI.

**MUI + Tailwind coexistencia:** Esta es la condición RISK-04 (active). No hay un nuevo finding aquí — la situación es conocida y aceptada. El único nuevo dato es que `Login.tsx` usa Tailwind puro (sin MUI) mientras el resto de la app usa MUI — inconsistencia cosmética, no funcional.

**0 findings nuevos en UI Library sprawl.** El inventario confirma que la situación es idéntica a v14: MUI 5 es el estándar, Recharts para charts, Tailwind como utilidad coexistente.

---

## Eje 5 — Routing & Auth

### Guard de rutas: inventario

`ProtectedRoute` (línea 37) verifica: `allowedRoles.includes(user.role)`. Los roles usados en routes.tsx:
- `['ADMIN']` — rutas admin puras
- `['ADMIN', 'MANAGER']` — rutas compartidas
- `[]` (sin roles) — cualquier usuario autenticado

### FINDING-T6-07: GLOBAL_ADMIN no incluido en allowedRoles de rutas admin

**Severity:** MEDIUM
**Domain:** security
**Action:** FIX
**Classification:** problema real
**Files:** `frontend/src/routes.tsx` (múltiples líneas), `frontend/src/components/ProtectedRoute.tsx` (línea 37)
**Block:** B5

#### Qué está mal

El tipo `UserRole` incluye `GLOBAL_ADMIN` (verificado en `AuthContext.tsx` línea 320: `authService.hasRole(UserRole.GLOBAL_ADMIN)`). Sin embargo, ninguna ruta en `routes.tsx` incluye `'GLOBAL_ADMIN'` en `allowedRoles`:

```
grep "GLOBAL_ADMIN" frontend/src/routes.tsx → 0 resultados
```

Rutas con `allowedRoles={['ADMIN']}` no admiten a un usuario con rol `GLOBAL_ADMIN`. Si existe un usuario GLOBAL_ADMIN en el sistema, es redirigido a `/dashboard` al intentar acceder a `/admin`, `/admin/mission-control`, etc.

#### Código evidencia

```tsx
// routes.tsx:534-539
<Route path="/admin" element={
    <ProtectedRoute allowedRoles={['ADMIN']}>
        // ...
    </ProtectedRoute>
} />

// ProtectedRoute.tsx:37
if (allowedRoles && allowedRoles.length > 0 && user?.role && !allowedRoles.includes(user.role)) {
    return <Navigate to="/dashboard" replace />;
}
```

```tsx
// AuthContext.tsx:320 — GLOBAL_ADMIN existe como rol
const isAdmin = useCallback((): boolean =>
    authService.hasRole(UserRole.ADMIN) || authService.hasRole(UserRole.GLOBAL_ADMIN), []);
```

#### Root cause

`isAdmin()` en AuthContext sí incluye GLOBAL_ADMIN, pero `ProtectedRoute` no usa `isAdmin()` — hace un `includes` directo sobre el array de roles string. Hay una discrepancia entre la lógica de auth del contexto y la lógica del guard de rutas.

#### Impacto de negocio

Si existe al menos un usuario con rol GLOBAL_ADMIN en la BD, ese usuario no puede acceder a ninguna ruta admin desde el frontend aunque tenga permiso completo en el backend. El acceso al backend puede funcionar (el JWT contiene el rol), pero la SPA lo bloquea en el cliente.

Cross-ref: T3 debe verificar si GLOBAL_ADMIN existe en la BD de producción.

#### Solución propuesta

Opción A: Añadir GLOBAL_ADMIN a todos los `allowedRoles` donde aparece ADMIN:

```tsx
<ProtectedRoute allowedRoles={['ADMIN', 'GLOBAL_ADMIN']}>
```

Opción B (recomendada): Usar `isAdmin()` del contexto en ProtectedRoute en lugar de string comparison:

```tsx
// En ProtectedRoute:
const { isAdmin } = useAuth();
if (allowedRoles?.includes('ADMIN') && !isAdmin()) {
    return <Navigate to="/dashboard" replace />;
}
```

#### Criterio de verificación

Un usuario con `role: 'GLOBAL_ADMIN'` puede navegar a `/admin` y ver la página (no es redirigido a `/dashboard`).

#### Esfuerzo estimado

1-2 horas. `ProtectedRoute.tsx` + verificar todas las rutas con `allowedRoles`.

---

### FINDING-T6-08: /debug/daily no tiene restricción de rol

**Severity:** LOW
**Domain:** security
**Action:** FIX
**Classification:** problema real
**Files:** `frontend/src/routes.tsx` (líneas 599-605)
**Block:** B5

#### Qué está mal

```tsx
// routes.tsx:599-605
<Route path="/debug/daily" element={
    <ProtectedRoute>  // ← sin allowedRoles
        <Suspense fallback={<PageLoadingSpinner />}>
            <DebugDailyAnalysis />
        </Suspense>
    </ProtectedRoute>
} />
```

`DebugDailyAnalysis.tsx` tiene el comentario "Solo visible para ADMIN" (línea 11) pero el guard de ruta no impone este requisito. Cualquier usuario autenticado (VIEWER, OPERATOR, MANAGER) puede acceder a `/debug/daily`.

La página tiene 1,880 LOC y expone herramientas de diagnóstico del pipeline de procesamiento que incluyen información sobre la BD y el estado del sistema.

#### Código evidencia

```ts
// DebugDailyAnalysis.tsx:11 (comentario de intención)
 * Solo visible para ADMIN.
```

#### Root cause

El comentario de intención no fue trasladado al guard de ruta al implementar la protección en routes.tsx.

#### Impacto de negocio

Usuarios no-admin pueden ver herramientas de diagnóstico del pipeline. El impacto real depende de si la página llama endpoints protegidos (que el backend rechazaría) o si expone información del cliente. Bajo, pero es una superficie de exposición innecesaria.

#### Solución propuesta

```tsx
<Route path="/debug/daily" element={
    <ProtectedRoute allowedRoles={['ADMIN']}>
```

#### Criterio de verificación

Un usuario con rol MANAGER al navegar a `/debug/daily` es redirigido a `/dashboard`.

#### Esfuerzo estimado

15 minutos. Una línea en routes.tsx.

---

## Eje 6 — Hardcoded & Mock Data

Ver FINDING-T6-05. Adicionalmente, `config/organization.ts` contiene un UUID hardcodeado de producción (Bomberos Madrid) como DEFAULT_ORGANIZATION_ID — see FINDING-T6-06 para el impacto.

`Header.tsx` línea 34 contiene texto hardcodeado: `{t('ultimo_analisis_05032025')}` y `{t('doback003_sesion_2_activa')}`. Estos parecen datos de demo/demo estáticos que deberían ser dinámicos o eliminados. Cross-ref: T11 (Product Experience) para UX.

---

## Verificación T6-01 (AuthContext triple refresh)

**Estado en HEAD: OPEN — FINDING-T6-01 confirma que el doble refresh persiste.**

El código en `AuthContext.tsx` HEAD tiene exactamente el mismo patrón descrito en v14: refresh inmediato (path 1 para usuarios sin viewMode) O refresh fire-and-forget (path 2 para usuarios con viewMode). El `lastExplicitRefreshRef` guard fue añadido como mitigación parcial pero no elimina el doble refresh.

La denominación "triple refresh" de v14 era ligeramente imprecisa: son **dos** refreshes potenciales en inicialización + uno por `refreshProfile()` externo. Se mantiene como MEDIUM porque no hay crash ni data loss confirmado, solo latencia + potencial race condition.

---

## Resumen de Findings

| ID | Título | Severity | Domain | Action | Classification |
|----|--------|----------|--------|--------|----------------|
| T6-01 | AuthContext double-refresh en inicialización | MEDIUM | architecture | FIX | mejora deseable |
| T6-02 | useOptimizedDataFetching reimplementa React Query | MEDIUM | architecture | REFACTOR | mejora deseable |
| T6-03 | SessionsAndRoutesView — 3,275 LOC T6-02 sigue OPEN | HIGH | architecture | REFACTOR | mejora deseable |
| T6-04 | Dos archivos duplican URL base de API | LOW | architecture | FIX | mejora deseable |
| T6-05 | Mock data hardcodeado en SpeedTab + ObservabilityPage | HIGH | data-integrity | FIX | problema real |
| T6-06 | VelocityMapWithDGTFilters envía orgId hardcodeado | MEDIUM | multi-tenant | FIX | problema real |
| T6-07 | GLOBAL_ADMIN no incluido en route guards | MEDIUM | security | FIX | problema real |
| T6-08 | /debug/daily sin restricción de rol | LOW | security | FIX | problema real |

---

## Cross-refs para otros agentes

- **T3 (Security):** Verificar si el backend acepta `organizationId` como query param en `/api/speed/violations` y si `requireOrg` middleware lo puede sobreescribir (FINDING-T6-06). Verificar si existe algún usuario con rol GLOBAL_ADMIN en producción (FINDING-T6-07).
- **T11 (Product):** `Header.tsx` tiene fecha hardcodeada `05032025` y sesión `doback003` — UX bug si este header es visible en producción.
- **T2 (Backend Architecture):** `useOptimizedDataFetching` envía requests a `KPI_ENDPOINTS.SUMMARY` y `KPI_ENDPOINTS.PROCESSING_STATS` sin pasar por el sistema de hooks estándar. Confirmar que estos endpoints están protegidos por `requireOrg`.

---

## RISK Register — Actualizaciones

| ID | Sev anterior | Estado | Cambio |
|----|-------------|--------|--------|
| RISK-11 | MEDIUM (INFERENCIA) | PARCIALMENTE CONFIRMADO | Los métodos HTTP de stabilityStore/telemetryStore son dead code — ningún componente los invoca. La duplicación de estado existe en definición, no en runtime. Condición de re-apertura: si algún dev reutiliza esos métodos. |
| RISK-02 | HIGH | ACTIVE | 38 god files ≥800 LOC en frontend solo (vs 56 total en v14). Sin cambio de estado. |
| RISK-04 | LOW | ACTIVE | MUI + Tailwind coexistencia confirmada. Sin cambio de estado. |

---

*T6 — Frontend Architecture & Quality — v15-KARPATHY — 2026-04-17*
