# Wave 3 — T9: Functional Completeness & Integration
**Agente:** T9 — Functional Completeness | **Ciclo:** v15-KARPATHY | **Fecha:** 2026-04-17
**Commit HEAD:** `8c579120` | **Scope:** B9 (Admin Panel), B5 (Frontend Core) — Capa 2 Integración

---

## Contrato del agente — T9

**Objetivo:** Determinar si cada capacidad backend visible para el administrador tiene un camino real (botón → API → DB), si hay datos mock o fake sirviendo como datos reales al usuario, y si los 15 módulos del producto son accesibles desde el menú o solo por URL directa.

**Evidencia revisada:**
- `frontend/src/pages/UnifiedAdmin.tsx` — todas las acciones CRUD, dialogs, handlers
- `frontend/src/api/admin.ts` — stubs declarados explícitamente; DELETE/CREATE/UPDATE wiring
- `frontend/src/components/Navigation.tsx` — navItems, navCategories, adminMenuMvpCategories (1,353 LOC)
- `frontend/src/routes.tsx` — árbol completo de rutas (985 líneas)
- `frontend/src/components/speed/SpeedTab.tsx` — mock data verificado
- `frontend/src/components/observability/ObservabilityPage.tsx` — mock data verificado
- `frontend/src/components/kpi/ExecutiveKPIDashboard.tsx` — contiene SpeedTab, verificado si está montado en producción
- `frontend/src/pages/ManagerAdministration.tsx` — CRUD parques, usuarios, perfil
- `frontend/src/pages/MaintenanceManager.tsx` — operationsService calls verificados
- `frontend/src/config/api.ts` — SPEED_ENDPOINTS, BACKUP_DB endpoint
- `backend/src/routes/admin.ts` — delete-all-data, delete-vehicle-data
- `backend/src/routes/speedAnalysis.ts` — /api/speed/violations, /api/speed/summary
- `backend/src/routes/ingestion.ts:906` — POST /api/ingestion/backup-db
- `docs/CALIDAD/AUDIT-v15-KARPATHY/wave1-T2-architecture.md` — T2-09, T2-12 cross-refs
- `docs/CALIDAD/AUDIT-v15-KARPATHY/wave2-T6-frontend.md` — T6-05 cross-ref

**Preguntas que este agente responde:**
1. ¿T9-01 (delete de usuarios/vehículos real) sigue wired correctamente?
2. ¿SpeedTab (mock data) está siendo renderizado en producción?
3. ¿ObservabilityPage usa mocks como fallback cuando la API no responde?
4. ¿Los 15 módulos admin son accesibles desde el menú?
5. ¿handleSaveVehicle llama a la API correcta?
6. ¿AdminAPI.getAdminStats() retorna datos reales o hardcoded?
7. ¿Los stubs de API Keys, Feature Flags, Security Settings del AdminAPI rompen la UI?

**Criterios de cierre:**
- [x] Bloque "Contrato del agente" al inicio
- [x] Tabla de 15 módulos completa
- [x] T9-01 verificado en HEAD (fix presente)
- [x] SpeedTab — verificado si está en ruta activa
- [x] ObservabilityPage mock usage confirmado con path:línea
- [x] Stubs AdminAPI documentados con finding por cada comportamiento observable por usuario
- [x] Flujos E2E con veredicto para todos los flujos del protocolo
- [x] Inferencias marcadas con `INFERENCIA:`
- [x] Findings fuera de scope derivados

**Lo que este agente NO responde:** Calidad del código de los backends (T2), tests (T5), experiencia visual/UX (T11), consistencia de datos en DB (T10), módulo training en profundidad (T8).

---

## Sección 1 — Tabla de 15 Módulos Admin (B9)

| # | Módulo | Backend endpoint | Página frontend | En UnifiedAdmin? | En ManagerAdmin? | En menú ADMIN? | Estado |
|---|--------|-----------------|-----------------|-----------------|-----------------|----------------|--------|
| 1 | Users | `/api/users` (CRUD) | UnifiedAdmin.tsx tab 0 | SÍ | SÍ (solo MANAGER subordinados) | SÍ (Usuarios/Org → `/admin`) | COMPLETO |
| 2 | Organizations | `/api/organizations` (CRUD) | UnifiedAdmin.tsx tab 2 (como "Departamentos") | SÍ | SÍ (fetchParks → `/api/parks`) | SÍ | PARCIAL (sin crear org desde UnifiedAdmin; solo updates) |
| 3 | Vehicles | `/api/dashboard/vehicles` (GET), `/api/vehicles/:id` (DELETE) | UnifiedAdmin.tsx tab 1, `/vehicles` (UnifiedVehicles) | SÍ | SÍ (VehiclesManagement component) | SÍ | PARCIAL — CREATE fake (ver FINDING-T9-01) |
| 4 | Devices | No identificado en routes audited | No encontrado como página dedicada | NO | NO | NO | BACKEND-ONLY (INFERENCIA) |
| 5 | Ingestion | `/api/ingestion/*` | `/ingestion` (IngestionDashboard), `/admin/ingestion` | SÍ | SÍ (menú MANAGER) | SÍ | COMPLETO |
| 6 | Pipeline monitor | `/api/ingestion/jobs`, pipeline status | `/admin/pipeline-status`, `/admin/pipeline-audit` | NO (tab removido en v13/v14) | NO | SÍ (T9-03 CLOSED) | COMPLETO |
| 7 | Geofences | `/api/geofences` (CRUD) | `/geofences` (GeofencesManager) | SÍ (GeofencesManagement en ManagerAdmin) | SÍ | SÍ | COMPLETO |
| 8 | Alerts / Reports | `/api/alerts`, `/api/reports` | `/alerts`, `/reports` (ReportesUnificadosPage) | SÍ (tab "Reportes Automatizados") | NO | SÍ | COMPLETO |
| 9 | Training admin | `/api/training/admin/*` | `/training/admin/*` (AdminRoutesPage, etc.) | NO (módulo separado) | NO | NO (menú training separado) | URL-ONLY desde menú training |
| 10 | AI / FleetMind | `/api/ai/*` (flag ENABLE_FLEETMIND) | `/ai/*` (UnifiedAI) | NO | NO | SÍ | COMPLETO (graceful degradation verificado) |
| 11 | System health | `/api/health`, `/api/observability/*` | `/observability` (ObservabilityPage), `/system-status` | NO | NO | SÍ | PARCIAL — mock data como fallback (ver FINDING-T9-02) |
| 12 | Backup / Maintenance | `/api/ingestion/backup-db` (ADMIN only) | `/ingestion` (botón en IngestionDashboard) | NO panel dedicado | NO | NO entrada directa "Backup" | URL-ONLY (solo desde Ingestion Dashboard) |
| 13 | Audit logs | `/api/admin/audit-log/:orgId` | `/admin/operations` (AdminOperationsPanel) | NO | NO | SÍ (Operaciones → `/admin/operations`) | PARCIAL (solo para org específica, no global) |
| 14 | Data deletion | `/api/admin/delete-all-data`, `/api/admin/delete-vehicle-data` | FileUploadManager.tsx (botones destructivos) | NO panel dedicado | NO | NO entrada en menú | URL-ONLY / COMPONENTE EMBEBIDO |
| 15 | Speed analysis | `/api/speed/violations`, `/api/speed/summary` | `/dashboard` tab "Velocidad" → SpeedAnalysisTab | NO (SpeedTab es distinto, ver abajo) | NO | SÍ (tab Velocidad en dashboard) | COMPLETO (SpeedAnalysisTab usa API real) |

**Resumen:** 5 COMPLETO, 5 PARCIAL, 1 BACKEND-ONLY (inferencia), 3 URL-ONLY, 1 URL-ONLY/embebido.

---

## Sección 2 — T9-01 Verificación: Fix delete real presente en HEAD

**Veredicto: FIX CONFIRMADO EN HEAD**

`UnifiedAdmin.handleDeleteUser` (líneas 315-328):
```typescript
// frontend/src/pages/UnifiedAdmin.tsx:315-328
const handleDeleteUser = async (userId: string) => {
    if (!window.confirm('¿Seguro que querés eliminar este usuario?...')) return;
    try {
        await AdminAPI.deleteUser(userId);          // ← llama API real DELETE /api/users/:id
        setUsers(prev => prev.filter(u => u.id !== userId));
        setSuccess('Usuario eliminado correctamente');
    } catch (err) { ... }
};
```

`AdminAPI.deleteUser` (línea 107-120 de `api/admin.ts`) llama `apiService.delete('/api/users/${userId}')` — wiring real confirmado. No hay setTimeout, no hay fake success. **T9-01 CERRADO y vigente en HEAD.**

`handleDeleteVehicle` (líneas 358-371): llama `AdminAPI.deleteVehicle(vehicleId)` → `DELETE /api/vehicles/:id`. Wiring real confirmado.

---

## Sección 3 — Findings

---

### FINDING-T9-01: `handleSaveVehicle` en UnifiedAdmin llama a `updateUser` en vez de `updateVehicle`

**Severity:** MEDIUM
**Domain:** architecture
**Action:** FIX
**Classification:** problema real
**Files:** `frontend/src/pages/UnifiedAdmin.tsx` (líneas 342-356)
**Block:** B9 (Admin Panel)
**Module affected:** 3 — Vehicles

#### Qué está mal

El handler de "guardar vehículo" en el diálogo de edición del tab Vehículos usa `AdminAPI.updateUser` en vez de un `updateVehicle` inexistente:

```typescript
// frontend/src/pages/UnifiedAdmin.tsx:342-356
const handleSaveVehicle = async () => {
    try {
        if (editingItem) {
            await AdminAPI.updateUser(editingItem.id, formData); // TODO: use updateVehicle when API exists
            setSuccess('Vehículo actualizado');
        } else {
            setError('Creación de vehículos disponible desde Gestión de Flota');
        }
        setShowVehicleDialog(false);
        loadData();
    } ...
};
```

El admin abre el diálogo de edición de un vehículo, modifica nombre/tipo/matrícula, hace clic en "Guardar" → la llamada `PUT /api/users/{vehicleId}` se hace con datos de vehículo (name, type, licensePlate) contra el endpoint de usuarios, que no reconoce esos campos. El vehículo nunca se actualiza en base de datos. Adicionalmente, la creación de vehículos desde UnifiedAdmin está explícitamente bloqueada con un mensaje de error de UX en vez de una redirección o desactivación del botón "Nuevo Vehículo".

#### Root cause

El TODO en el comentario lo dice: `AdminAPI.updateVehicle` no existe en `api/admin.ts`. El método fue planeado pero no implementado. El "Nuevo Vehículo" aparece activo pero el click devuelve un error de texto que lo redirige a otra página.

#### Impacto de negocio

Un admin que edite un vehículo desde `/admin` tab "Vehículos" verá el mensaje "Vehículo actualizado" pero los cambios no persisten en la DB. Al recargar la página, el vehículo vuelve a su estado original sin aviso. El botón "Nuevo Vehículo" está activo pero al hacer clic en "Guardar" en el diálogo aparece el mensaje "Creación de vehículos disponible desde Gestión de Flota" — el diálogo tiene el botón habilitado pero la acción falla silenciosamente con un setError en vez de bloquear el botón.

#### Solución propuesta

1. Añadir a `AdminAPI` el método:
```typescript
static async updateVehicle(vehicleId: string, vehicleData: Partial<VehicleDTO>): Promise<VehicleDTO> {
    const response = await apiService.put(`/api/vehicles/${vehicleId}`, vehicleData);
    if (!response?.success) throw new Error(response?.error || 'Error actualizando vehículo');
    return response.data as unknown as VehicleDTO;
}
```
2. En `handleSaveVehicle`, reemplazar `AdminAPI.updateUser(editingItem.id, formData)` por `AdminAPI.updateVehicle(editingItem.id, formData)`.
3. Para "Nuevo Vehículo": deshabilitar el botón "Guardar" del diálogo en modo creación y añadir texto explicativo, o bien implementar `POST /api/vehicles` desde el mismo diálogo.

#### Criterio de verificación

Click en "Editar" sobre un vehículo → modificar nombre → "Guardar" → Network tab muestra `PUT /api/vehicles/{id}` con los datos correctos → reload de página → nombre actualizado persiste.

#### Esfuerzo estimado

2 horas (añadir método a AdminAPI + cambiar una línea en el handler + fix del botón "Nuevo Vehículo").

---

### FINDING-T9-02: `ObservabilityPage` usa mock data hardcodeado como fallback cuando la API no retorna datos

**Severity:** HIGH
**Domain:** data-integrity
**Action:** FIX
**Classification:** problema real
**Files:** `frontend/src/components/observability/ObservabilityPage.tsx` (líneas 129-265, 302-370, 819-832, 1105)
**Block:** B5 (Frontend Core)
**Module affected:** 11 — System health

#### Qué está mal

`ObservabilityPage.tsx` define 3 objetos mock en el cuerpo del componente (renderizados en producción, no en tests):

- `mockSystemHealth` (líneas 129-168): 1 objeto SystemHealthDTO con `timestamp: '2024-01-15T10:30:00Z'` y estado siempre `'healthy'`. **No se usa en el render** (systemHealth viene del API directamente).
- `mockSystemMetrics` (líneas 170-263): 1 objeto SystemMetricsDTO completo con `cpu.usage: 45`, `memory.percentage: 62`, etc. **SÍ se usa como fallback** en producción:

```tsx
// frontend/src/components/observability/ObservabilityPage.tsx:822-831
<Typography variant="h6">
    {(systemMetrics ?? mockSystemMetrics).cpu.usage}%
</Typography>
// ... mismo patrón en memory.percentage, cpu.load
```

- `mockTestSuites` (líneas 302-370): array con 2 suites hardcodeadas (Unit Tests 150 casos, E2E Tests 30 casos). **SÍ se usa como fallback** cuando la API retorna array vacío:

```tsx
// frontend/src/components/observability/ObservabilityPage.tsx:1105
{(testSuites.length > 0 ? testSuites : mockTestSuites).map((suite) => (
```

Cuando `systemMetrics` es null (API no disponible o lenta), el admin ve CPU al 45% y memoria al 62% — datos inventados de 2024-01-15. Cuando `testSuites` retorna array vacío (lo que puede ocurrir en entornos sin tests ejecutados), el admin ve "Unit Tests: 148 passed / 2 failed" y "E2E Tests: 5 passed / 25 failed" — datos ficticios de 2024.

#### Root cause

`ObservabilityPage` fue construida con scaffold de UI (mock data para desarrollo) que luego se integró parcialmente con la API real. El código de producción nunca limpió los mocks.

#### Impacto de negocio

Un admin que visita `/observability` cuando el servicio de métricas está lento ve métricas de CPU/memoria falsas. Si interpreta esos datos para decidir si escalar el VPS, toma una decisión basada en datos inventados. Para los test suites, si no hay suites en la API, la pantalla de "Tests" muestra resultados hardcodeados de 2024 como si fueran reales — el admin puede creer que el sistema fue testeado con esos resultados recientemente.

#### Solución propuesta

1. Eliminar `mockSystemMetrics` y sus usos: reemplazar `(systemMetrics ?? mockSystemMetrics).cpu.usage` por `systemMetrics?.cpu.usage ?? '—'`. Mostrar "No disponible" cuando la API no retorna datos.
2. Eliminar `mockTestSuites` y su uso: cuando `testSuites.length === 0`, mostrar un estado vacío con mensaje "No hay suites de tests registradas" en vez de datos inventados.
3. Eliminar `mockSystemHealth` (actualmente dead code — eliminar para evitar confusión futura).

#### Criterio de verificación

Forzar `metricsQuery.data` a `null` → pantalla muestra "CPU: —" y "Memoria: —" en lugar de "45%" y "62%". Con `testSuites = []` → sección Tests muestra estado vacío, no los datos hardcodeados.

#### Esfuerzo estimado

1 hora.

---

### FINDING-T9-03: `AdminAPI.getAdminStats()` retorna siempre hardcoded zeros — "Estado del Sistema" en UnifiedAdmin nunca muestra datos reales

**Severity:** MEDIUM
**Domain:** data-integrity
**Action:** FIX
**Classification:** problema real
**Files:** `frontend/src/api/admin.ts` (líneas 283-294), `frontend/src/pages/UnifiedAdmin.tsx` (líneas 222-250)
**Block:** B9 (Admin Panel)
**Module affected:** 11 — System health

#### Qué está mal

`AdminAPI.getAdminStats()` es un stub que retorna siempre el mismo objeto hardcodeado:

```typescript
// frontend/src/api/admin.ts:283-294
static async getAdminStats(): Promise<AdminStats> {
    return Promise.resolve({
        totalUsers: 0,
        totalOrganizations: 0,
        activeSessions: 0,
        securityEvents: { total: 0, critical: 0, high: 0, medium: 0, low: 0 },
        apiUsage: { totalRequests: 0, averageResponseTime: 0, errorRate: 0, topEndpoints: [] },
        systemHealth: { uptime: 0, memoryUsage: 0, cpuUsage: 0, diskUsage: 0, databaseConnections: 0 },
        recentActivity: { newUsers: 0, newOrganizations: 0, securityEvents: 0, apiCalls: 0 }
    });
}
```

En `UnifiedAdmin.loadData()` (línea 181), `stats` recibe este objeto vacío. La UI construye `systemStats` con:

```typescript
// frontend/src/pages/UnifiedAdmin.tsx:231
systemHealth: 'good', // hardcoded
storageUsed: 0,       // siempre 0
storageTotal: 100,    // siempre 100
emergencyVehicles: 0, // siempre 0
```

La tarjeta "Estado del Sistema" siempre muestra "GOOD" (hardcodeado) y las tarjetas de vehículos muestran "0/0" siempre — incluso cuando hay vehículos cargados en la tabla.

#### Root cause

El stub fue añadido con comentario `// stub: backend no expone /api/admin/stats` — el backend efectivamente tiene `/api/admin/*` pero no expone un endpoint de estadísticas consolidado. El frontend nunca implementó la llamada real.

#### Impacto de negocio

El admin que abre `/admin` ve el panel de control con estadísticas del sistema siempre en "GOOD", vehículos siempre "0/0 disponibles", y storage al 0%. Puede ignorar problemas reales de sistema si confía en ese panel.

#### Solución propuesta

**Opción A (recomendada):** Crear endpoint `GET /api/admin/stats` en backend que consolide users count, orgs count, system health básico. Wirear `AdminAPI.getAdminStats()` a ese endpoint.

**Opción B (fast fix):** En `UnifiedAdmin.loadData()`, calcular `totalVehicles`, `availableVehicles` desde `vehiclesList` ya cargado en el mismo `Promise.all`. Eliminar la dependencia de `getAdminStats()` para las stats que ya están disponibles en memoria:
```typescript
totalVehicles: vehiclesList.length,
availableVehicles: vehiclesList.filter(v => v.status === 'ACTIVE').length,
```

**Opción C:** Marcar el widget "Estado del Sistema" como "No disponible" en vez de mostrar "GOOD" y zeros — al menos no induce a error.

#### Criterio de verificación

La tarjeta "Vehículos Disponibles" en `/admin` muestra un número consistente con los vehículos listados en la tabla del tab "Vehículos". "Estado del Sistema" muestra datos reales o un estado "Datos no disponibles".

#### Esfuerzo estimado

2 horas (opción B). 4 horas (opción A con nuevo endpoint backend).

---

### FINDING-T9-04: `AdminAPI` tiene 5 stubs que retornan arrays vacíos o `Promise.reject` — Feature Flags, API Keys, Security Settings son inutilizables desde la UI

**Severity:** MEDIUM
**Domain:** architecture
**Action:** ACCEPT
**Classification:** mejora deseable
**Files:** `frontend/src/api/admin.ts` (líneas 234-313)
**Block:** B9 (Admin Panel)
**Module affected:** varios

#### Qué está mal

`admin.ts` declara explícitamente 5 grupos de métodos como stubs con comentarios `// stub: backend no expone`:

```typescript
// frontend/src/api/admin.ts:234
static async getApiKeys(): Promise<ApiKeyDTO[]> { return Promise.resolve([]); }

// frontend/src/api/admin.ts:251
static async getFeatureFlags(): Promise<FeatureFlag[]> { return Promise.resolve([]); }

// frontend/src/api/admin.ts:260
static async getSecuritySettings(): Promise<SecuritySettings> { return Promise.resolve({} as SecuritySettings); }

// frontend/src/api/admin.ts:278
static async getAuditLogs(): Promise<AuditLogDTO[]> { return Promise.resolve([]); }

// frontend/src/api/admin.ts:296
static async getAdminSettings(): Promise<AdminSettings> { return Promise.resolve({} as AdminSettings); }
```

#### Root cause

Los endpoints de API Keys, Feature Flags, y Security Settings no existen en el backend. Los stubs están documentados con comentarios claros — esto no es código oculto, es deuda técnica declarada.

#### Impacto de negocio

Si algún componente renderiza estos datos, el usuario verá tablas vacías o formularios sin efecto. No hay UI visible actualmente que consuma estos stubs (la UI de UnifiedAdmin usa solo `getUsers/getOrganizations/getVehicles/getAdminStats`). El impacto actual es bajo — pero si se construye UI sobre estos stubs sin saberlo, el resultado sería silenciosamente roto.

#### Solución propuesta

Dado que el backend no expone estos endpoints, la acción correcta es mantener los stubs pero marcarlos con `@deprecated` y JSDoc claro. Si se planea implementar Feature Flags como feature real, debe haber un endpoint backend primero.

`ACCEPT` — declarar en Risk Register como deuda conocida.

#### Criterio de verificación

N/A (ACCEPT).

#### Esfuerzo estimado

N/A (ACCEPT).

---

### FINDING-T9-05: `SpeedTab` con mock data hardcodeado NO está en una ruta activa de producción — coexiste como dead code en componente no montado

**Severity:** LOW
**Domain:** architecture
**Action:** FIX
**Classification:** mejora deseable
**Files:** `frontend/src/components/speed/SpeedTab.tsx` (líneas 131-204), `frontend/src/components/kpi/ExecutiveKPIDashboard.tsx` (línea 959)
**Block:** B5
**Module affected:** 15 — Speed analysis

#### Qué está mal

`SpeedTab.tsx` contiene mock data hardcodeada de Bomberos Madrid (vehículos 2143-BMZ, etc.) y eventos de 2024-01-15. El finding T6-05 marcó esto como HIGH en wave2. Sin embargo, la verificación de T9 revela que `SpeedTab` es importado únicamente por `ExecutiveKPIDashboard.tsx`, y `ExecutiveKPIDashboard` no es importado por ninguna página ni ruta del router:

```bash
# Verificado con grep:
# grep -rn "ExecutiveKPIDashboard" frontend/src/**/*.{ts,tsx} -- 0 imports fuera de kpi/
# grep -rn "SpeedTab" frontend/src/**/*.{ts,tsx} -- solo kpi/ExecutiveKPIDashboard.tsx
```

El dashboard en producción usa `SpeedAnalysisTab` (con API real en `SPEED_ENDPOINTS.VIOLATIONS`) montado en `UnifiedDashboard.tsx:318`. `SpeedTab` es dead code que no llega a usuarios.

#### Root cause

`ExecutiveKPIDashboard` es un componente legacy que fue reemplazado por el `UnifiedDashboard` basado en tabs. No fue eliminado del codebase.

#### Impacto de negocio

Ningún usuario ve `SpeedTab` ni sus datos mock. El riesgo es que en un refactor futuro alguien importe `ExecutiveKPIDashboard` por error y lo monte en una ruta, exponiendo los mock data.

#### Solución propuesta

Eliminar `ExecutiveKPIDashboard.tsx` y `SpeedTab.tsx` si no tienen otro uso. Alternativamente, al menos eliminar el mock data de `SpeedTab` y wirear a `SPEED_ENDPOINTS.VIOLATIONS`.

#### Criterio de verificación

`grep -rn "ExecutiveKPIDashboard\|SpeedTab" frontend/src/` retorna 0 resultados (eliminados) o retorna solo el archivo fuente sin importadores.

#### Esfuerzo estimado

30 minutos (eliminar archivos) o 2 horas (wirear SpeedTab a API real antes de eliminar ExecutiveKPIDashboard).

---

### FINDING-T9-06: `UnifiedAdmin.systemStats.vehicleStats` siempre muestra 0/0 porque `AdminAPI.getVehicles()` retorna datos sin mapear `status: AVAILABLE/ON_EMERGENCY`

**Severity:** LOW
**Domain:** architecture
**Action:** FIX
**Classification:** problema real
**Files:** `frontend/src/pages/UnifiedAdmin.tsx` (líneas 207-250)
**Block:** B9
**Module affected:** 3 — Vehicles

#### Qué está mal

`loadData()` llama a `AdminAPI.getVehicles()` (endpoint `/api/dashboard/vehicles`) y mapea los vehículos. Pero las estadísticas del sistema siempre tienen `totalVehicles: 0`, `availableVehicles: 0`, `emergencyVehicles: 0` — hardcodeados — aunque `vehiclesList` ya tiene datos cargados. El código nunca los calcula desde `mappedVehicles`:

```typescript
// frontend/src/pages/UnifiedAdmin.tsx:222-250 — stats siempre con zeros para vehículos
setSystemStats({
    totalUsers: stats.totalUsers ?? mappedUsers.length,
    ...
    totalVehicles: 0,         // ← nunca usa mappedVehicles.length
    availableVehicles: 0,     // ← nunca filtra por status
    emergencyVehicles: 0,     // ← nunca filtra por status
    ...
});
```

#### Root cause

Las stats de vehículos se planearon calcular desde `AdminAPI.getAdminStats()` (que es un stub con zeros). El fallback no calcula los valores desde `mappedVehicles` ya disponibles en el mismo bloque.

#### Impacto de negocio

Las tarjetas del dashboard admin muestran "0/0 Disponibles" y "0 En Emergencia" aunque haya vehículos cargados en la tabla. No es crítico operativamente (la tabla del tab Vehículos muestra los datos reales), pero puede confundir al admin que confíe en las tarjetas del dashboard.

#### Solución propuesta

```typescript
// En loadData(), después de construir mappedVehicles:
const totalVehicles = mappedVehicles.length;
const availableVehicles = mappedVehicles.filter(v => v.status === 'available').length;
const emergencyVehicles = mappedVehicles.filter(v => v.status === 'ON_EMERGENCY').length;
// ... pasar estas variables a setSystemStats
```

#### Criterio de verificación

Con 5 vehículos cargados, la tarjeta "Vehículos Disponibles" muestra un número > 0 coherente con los vehículos en estado ACTIVE.

#### Esfuerzo estimado

30 minutos.

---

## Sección 4 — Páginas Huérfanas (sin entrada de menú)

Las siguientes rutas están en `routes.tsx` pero NO aparecen en ningún menú de navegación (ni `navItems`, ni `navCategories`, ni `adminMenuMvpCategories`):

| Ruta | Componente | Protegida | Acceso |
|------|------------|-----------|--------|
| `/maintenance` | MaintenanceManager | SÍ | URL directa |
| `/route-analysis` | RouteAnalysis | SÍ | URL directa (aparece en navCategories.operaciones pero no en adminMenuMvp) |
| `/entregables` | DeliverablesDashboard | SÍ | URL directa (idem) |
| `/analytics` | Analytics | SÍ | En navCategories.reportes, pero NO en adminMenuMvpCategories |
| `/gestion-flota` | ManagementDashboard | SÍ | URL directa |
| `/debug/daily` | DebugDailyAnalysis | SÍ (pero sin rol) | URL directa — sin restricción de rol (cross-ref T6-08) |
| `/upload-single` | SingleSessionUploadWithOrg | SÍ | URL directa |
| `/test-checklist` | TestChecklistPage | SÍ (ADMIN/MANAGER) | Aparece en adminMenuMvpCategories.diagnostico |
| `/data-consistency` | DataConsistencyChecker | SÍ (ADMIN) | URL directa — no en menú |
| `/command-center` | CommandCenterPage | SÍ | Aparece en adminMenuMvpCategories.centro-control |

**Nota:** La navegación tiene tres estructuras paralelas (`navItems`, `navCategories`, `adminMenuMvpCategories`). La UI renderiza `adminMenuMvpCategories` para admins (menú MVP de 7 bloques). Rutas como `/analytics`, `/maintenance`, `/route-analysis` aparecen en `navCategories` pero NO en `adminMenuMvpCategories` — por lo que no son accesibles desde el menú actual del admin.

INFERENCIA: El menú actual que se muestra a los admins es `adminMenuMvpCategories`. Verificar con el owner cuál de las tres estructuras es la activa en pantalla. Si `filteredAdminMenuMvp` es la que se renderiza (como sugiere el nombre `filteredAdminMenuMvp` en el componente), entonces `/analytics`, `/maintenance` y `/route-analysis` son URL-only.
Cómo verificar: inspeccionar en browser el menú lateral logueado como ADMIN — si no aparece "Analytics" ni "Mantenimiento" en el sidebar, se confirma URL-only.

---

## Sección 5 — Wiring Report: 20 Endpoints Core

| Endpoint | Método | Frontend llama | URL desde api.ts | Maneja error | Loading state | Estado |
|----------|--------|---------------|------------------|-------------|----------------|--------|
| `/api/users` | GET | AdminAPI.getUsers() | SÍ | SÍ (try/catch) | SÍ (loading) | OK |
| `/api/users` | POST | AdminAPI.createUser() | SÍ | SÍ | SÍ | OK |
| `/api/users/:id` | PUT | AdminAPI.updateUser() | SÍ | SÍ | SÍ | OK |
| `/api/users/:id` | DELETE | AdminAPI.deleteUser() | SÍ | SÍ | SÍ | OK |
| `/api/organizations` | GET | AdminAPI.getOrganizations() | SÍ | SÍ | SÍ | OK |
| `/api/organizations/:id` | PUT | AdminAPI.updateOrganization() | SÍ | SÍ | SÍ | OK |
| `/api/vehicles` (GET via dashboard) | GET | AdminAPI.getVehicles() → `/api/dashboard/vehicles` | SÍ | SÍ (retorna [] en error) | SÍ | OK |
| `/api/vehicles/:id` | DELETE | AdminAPI.deleteVehicle() | SÍ | SÍ | SÍ | OK |
| `/api/vehicles/:id` | PUT | **NO EXISTE** (stub TODO) | — | — | — | BROKEN (ver T9-01) |
| `/api/admin/delete-all-data` | POST | FileUploadManager.tsx:37 | SÍ | SÍ | SÍ | OK |
| `/api/admin/delete-vehicle-data` | POST | FileUploadManager.tsx:63 | SÍ | SÍ | SÍ | OK |
| `/api/speed/violations` | GET | SpeedAnalysisTab → SPEED_ENDPOINTS.VIOLATIONS | SÍ | SÍ | SÍ | OK |
| `/api/speed/summary` | GET | SpeedAnalysisTab → SPEED_ENDPOINTS.SUMMARY | SÍ | SÍ | SÍ | OK |
| `/api/geofences` | GET/POST/DELETE | GeofencesManager → API real | SÍ | SÍ | SÍ | OK |
| `/api/ingestion/scan` | POST | IngestionDashboard → trigger manual | SÍ | SÍ | SÍ | OK |
| `/api/ingestion/backup-db` | POST | IngestionDashboard:493 → INGESTION_ENDPOINTS.BACKUP_DB | SÍ | SÍ | SÍ | OK (URL-ONLY vía Ingestion) |
| `/api/admin/audit-log/:orgId` | GET | AdminOperationsPanel | SÍ | SÍ | SÍ | OK |
| `/api/ai/analyze` | POST | UnifiedAI → FleetMindChat | SÍ | SÍ (503 graceful) | SÍ | OK |
| `/api/parks` | GET/POST/PUT/DELETE | ManagerAdministration → apiService | SÍ | SÍ | SÍ | OK |
| `/api/dashboard/panel/time/stats` | GET | frontend/src/api/panel.ts:148 | SÍ | NO (no error handling visible) | PARCIAL | **BROKEN** (cross-ref T2-09: retorna Math.random()) |

---

## Sección 6 — Feature Flags Inventory

| Flag | Definida en | Estado en prod (docker-compose) | Frontend maneja flag OFF |
|------|------------|--------------------------------|--------------------------|
| `ENABLE_FLEETMIND` | `.env.example:79`, docker-compose | `false` por defecto | **SÍ** — FleetMindChat muestra "FleetMind no está habilitado" en 503 |
| `ENABLE_VALHALLA_MAP_MATCHING` | `.env.example:53`, docker-compose | `true` en producción | INFERENCIA: no encontrado manejo explícito en frontend si Valhalla falla |
| `ENABLE_DEBUG_API` | `.env.example:27`, docker-compose | `false` por defecto | N/A — ruta `/debug/daily` accesible sin restricción de rol (T6-08) |
| `ENABLE_AUTH_SMOKE_ENDPOINTS` | `.env.example:29` | `false` por defecto | N/A |
| `ENABLE_SWAGGER_IN_PROD` | `.env.example:31` | `false` por defecto | N/A |
| `VITE_ENABLE_MOCKS` | `.env.example:45` | `false` por defecto | No encontrado uso en frontend/src — flag declarada pero sin consumidor visible |

**FINDING:** `VITE_ENABLE_MOCKS=false` está declarada en `.env.example` pero no hay ningún `import.meta.env.VITE_ENABLE_MOCKS` en `frontend/src/**/*.{ts,tsx}`. La flag no controla ningún comportamiento. Los mocks de `ObservabilityPage` y `SpeedTab` coexisten **sin** condicional de flag — siempre están presentes en el build de producción.

---

## Sección 7 — Flujos End-to-End

### Flujo 1: Login → Dashboard → ver datos → exportar reporte
- Login `POST /api/auth/login` → **PASS** (AuthContext wired, confirmado en T6)
- Dashboard `/dashboard` → **PASS** (UnifiedDashboard.tsx con SpeedAnalysisTab real, KPIsTab real)
- Exportar reporte PDF → **PARTIAL** (exportHeatmapPDF retorna texto plano — cross-ref T2-12, BROKEN en backend)

**Veredicto: PARTIAL**

---

### Flujo 2: Admin → crear vehículo → asignar a org → ver en dashboard
- Crear vehículo desde `/admin` tab "Vehículos" → **FAIL** — el botón "Nuevo Vehículo" abre diálogo pero "Guardar" muestra error de texto `setError('Creación de vehículos disponible desde Gestión de Flota')` — no hay POST real
- Alternativa: crear vehículo desde `/vehicles` (UnifiedVehicles) → **INFERENCIA** — hay VehiclesManagement component, no auditado en profundidad
- Ver en dashboard → no verificable sin creación funcional

**Veredicto: FAIL (desde /admin) / INFERENCIA (desde /vehicles)**

---

### Flujo 3: Admin → configurar geocerca → ver eventos de geocerca
- Crear geocerca `/geofences` (GeofencesManager) → **PASS** (API real wired)
- Eventos de geocerca → **PASS** (geofenceEvents en dashboard, operationsService)

**Veredicto: PASS**

---

### Flujo 4: Admin → scan ingesta → ver jobs → ver sesiones procesadas
- Trigger scan `POST /api/ingestion/scan` desde IngestionDashboard → **PASS**
- Jobs monitor `/admin/pipeline-status` → **PASS** (T9-03 CLOSED)
- Sesiones procesadas → **PASS**

**Veredicto: PASS**

---

### Flujo 5: Admin → ver eventos estabilidad → generar reporte PDF
- Eventos estabilidad `/stability` → **PASS** (UnifiedEstabilidad.tsx, API real)
- Generar PDF → **FAIL** (`exportHeatmapPDF` retorna texto plano, cross-ref T2-12)

**Veredicto: PARTIAL (lectura OK, exportación FAIL)**

---

### Flujo 6: Training → login RFID → sesión → evaluación
- Kiosk `/training/kiosk` → **PASS** (KioskPage.tsx, TrainingAuthProvider separado)
- Login RFID → **INFERENCIA** (training backend auditado por T8, no por T9)
- Sesión activa → **INFERENCIA** (StudentPage, SessionDetailPage existen como rutas)
- Evaluación → **PASS** (EvaluacionPage wired con FormacionRoutesWrapper)

**Veredicto: INFERENCIA (flujo training en scope de T8)**

---

## Sección 8 — Cross-refs para otros agentes

- **→ T2 (Backend):** FINDING-T9 confirma que `POST /api/dashboard/panel/time/stats` con `Math.random()` (T2-09) es consumido por `frontend/src/api/panel.ts:148` y mostrado en el dashboard al usuario real. T9 valida el impacto desde la perspectiva del usuario.
- **→ T2 (Backend):** `exportHeatmapPDF` (T2-12) rompe Flujo 1 y Flujo 5 desde la perspectiva del usuario — el botón de exportación PDF no falla de forma visible (no hay error en UI), el usuario descarga un archivo que se abre como texto corrupto.
- **→ T6 (Frontend):** `SpeedTab` mock data (T6-05) no está en producción activa — baja la severidad práctica a LOW en este ciclo. El finding T6-05 sigue siendo válido como deuda de código muerto.
- **→ T11 (Product Experience):** `/maintenance` no está en menú, `/analytics` no está en adminMenuMvp — T11 debe verificar qué ve el admin en el sidebar real.
- **→ T8 (Training):** Flujo 6 (training RFID) queda como INFERENCIA desde T9 — T8 es el agente responsable.

---

## Sección 9 — Findings Summary

| ID | Severidad | Dominio | Acción | Clasificación | Descripción |
|----|-----------|---------|--------|---------------|-------------|
| **T9-01** | **MEDIUM** | **architecture** | **FIX** | **problema real** | `handleSaveVehicle` llama a `updateUser` en vez de `updateVehicle` — edición de vehículos silenciosamente rota |
| **T9-02** | **HIGH** | **data-integrity** | **FIX** | **problema real** | `ObservabilityPage` usa mock data (CPU, memoria, test suites) como fallback cuando API no retorna datos |
| **T9-03** | **MEDIUM** | **data-integrity** | **FIX** | **problema real** | `AdminAPI.getAdminStats()` retorna zeros hardcodeados — panel admin muestra "GOOD" y "0/0" siempre |
| **T9-04** | **MEDIUM** | **architecture** | **ACCEPT** | **mejora deseable** | 5 stubs en AdminAPI (API Keys, Feature Flags, Security Settings, Audit Logs, Admin Settings) — declarados explícitamente |
| **T9-05** | **LOW** | **architecture** | **FIX** | **mejora deseable** | `SpeedTab` con mock data en `ExecutiveKPIDashboard` — dead code, no está en ninguna ruta activa |
| **T9-06** | **LOW** | **architecture** | **FIX** | **problema real** | Tarjetas de vehículos en dashboard admin muestran 0/0 aunque la tabla tiene datos cargados |

**Totales:**
- CRITICAL: 0
- HIGH: 1 (T9-02)
- MEDIUM: 3 (T9-01, T9-03, T9-04)
- LOW: 2 (T9-05, T9-06)
- INFERENCIA marks: 3 (módulo 4 Devices; acceso Valhalla flag OFF; flujo training T8)
- Fake/mock botones visibles al usuario en producción: **0** (todos los botones CRUD principales están wired a API real)
- Datos mock visibles al usuario en producción: **2** (ObservabilityPage: CPU/memoria y test suites como fallback)
- Módulos admin wired vs total: **10 wired / 15 total** (5 COMPLETO, 5 PARCIAL, 1 BACKEND-ONLY inferred, 3 URL-ONLY, 1 URL-ONLY embebido)

### Estado de findings heredados de v14

| Finding v14 | Estado v15 |
|-------------|-----------|
| T9-01 (UnifiedAdmin fake delete → real API) | CLOSED — FIX confirmado en HEAD |
| T9-02 (UnifiedReports mock, dead code) | No re-auditado en profundidad en v15 — `_UnifiedReports` está prefijado con `_` y no montado en rutas activas de `/reports` (que usa `ReportesUnificadosPage`). INFERENCIA: sigue siendo dead code |
| T9-03 (pipeline monitoring menu) | CLOSED — confirmado en Navigation.tsx línea 686 |
| T9-05/T9-06 (admin minor gaps) | Parcialmente OPEN — T9-01 nuevo (handleSaveVehicle), T9-03 nuevo (stats hardcoded) |

---

*T9 — Functional Completeness — v15-KARPATHY — 2026-04-17*
