# Product Audit — v15-KARPATHY

**Commit:** 8c579120 | **Fecha:** 2026-04-17

Para el owner que solo quiere saber *"¿funciona el producto?"*. Consolidación verbatim de las 3 capas producto-facing (T9 Integración + T10 Datos + T11 Experiencia).

---

## Veredicto rápido

**Funciona el núcleo, falla el borde.** Pipeline de ingesta + stability events + KPIs guardados + FleetMind = sólidos. Lo que rompe la experiencia del usuario hoy mismo:

- Panel operativo muestra coordenadas GPS random (`PanelController`)
- Observability page muestra CPU/memoria fake como fallback
- Editar vehículo escribe en usuario silenciosamente
- Exportar heatmap PDF devuelve texto como PDF
- 16/19 tests E2E no ejecutan (selector MUI incorrecto)
- KPI velocidad con fórmula EWMA no documentada que diverge 8-543% vs GPS raw

Todo cerrable en Sprint 1 (~17-22h).

---

## I. Functional Completeness (T9 — verbatim)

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


---

## II. Data Consistency (T10 — verbatim)

# Part X.5 — Data Consistency Audit
**Agente:** T10 | **Ciclo:** v15-KARPATHY | **HEAD:** 8c579120 | **Fecha:** 2026-04-17

---

## Contrato del agente — T10

**Objetivo:** Determinar si los números visibles al cliente (dashboard, KPIs, speed analysis) coinciden con los datos reales en PostgreSQL en HEAD `8c579120`; re-verificar los cierres de v14 (T10-01/02/04/06/07, T10-05); confirmar que Math.random no sirve datos reales en rutas accesibles; identificar filtros TRAINING ausentes en paths de datos que T4 no cubrió; verificar boundary de fecha Madrid.

**Evidencia revisada:**
- `backend/src/services/ExecutiveDashboardService.ts` — T10-07 FIX + T10-05 FIX verificados
- `backend/src/services/AdvancedKPIService.ts:272-303` — getSessionsInRange + getAllSessions (sin TRAINING filter)
- `backend/src/services/DailySummaryUnifiedService.ts:107-119` — getSessionsWithGps sin TRAINING filter
- `backend/src/services/PanelService.ts:8-13` — getSessionsWithGps sin TRAINING filter
- `backend/src/controllers/PanelController.ts:57-59, 195, 462-466, 500-508, 543-553` — Math.random activo en endpoints /panel
- `backend/src/services/emergencyReportsService.ts:136-444` — Math.random activo (T4-02 confirmado)
- `backend/src/services/riskZoneAnalysisService.ts:378-444` — Math.random activo (T4-07 confirmado)
- `backend/src/services/WebfleetReportDataService.ts:55-87` — TRAINING filter verificado (T10-06)
- `backend/src/services/KPIsCalculatorService.ts:255` — TRAINING filter verificado (T10-01/02)
- `backend/src/services/DashboardService.ts:45,326,343,408` — TRAINING filter verificado (T10-04)
- `backend/src/services/kpiCalculator.ts:564-566` — TRAINING filter verificado
- `backend/src/services/AdvancedKPICalculationService.ts:580-583` — speed violations filter por tipo
- `backend/src/utils/dateFormatters.ts:10-29` — getMadridDayBounds implementación
- `backend/src/routes/emergencyReports.ts:2-6` — comentario "retornan 501" vs realidad
- `backend/src/routes/modules/reports.routes.ts:42` — emergencyReports montado como `/reports/emergency`
- `backend/src/routes/registry/mountReportingUploadAdminStack.ts:40` — `/reports` montado
- `backend/src/routes/modules/dashboard.routes.ts:30` — `/dashboard/panel` montado
- `backend/src/routes/panel.ts` — `/dashboard/panel/time/stats`, `/speed/stats`, `/geofence/stats` activos
- Local DB `dobacksoft` via `docker exec dobacksoft-db-dev psql -U postgres -d dobacksoft`

**Queries ejecutadas (local DB):**
```sql
-- Counts base
SELECT COUNT(*) FROM "Session";                                 -- 109 filas
SELECT type, COUNT(*) FROM "Session" GROUP BY type;            -- 109 ROUTINE, 0 TRAINING
SELECT COUNT(*) FROM stability_events;                          -- 442
SELECT COUNT(*) FROM "Vehicle";                                 -- 15
SELECT COUNT(*) FROM "AdvancedVehicleKPI";                     -- 57 filas
SELECT status, COUNT(*) FROM "Session" GROUP BY status;         -- 108 ACTIVE, 1 ERROR (0 COMPLETED)
-- KPI vs raw comparison (DOBACK023)
SELECT DATE(kpi.date), kpi."velocidadPromedio", raw.raw_avg_speed, ... (ver FINDING-T10-NEW-01)
-- Speed violations vs KPI
SELECT kpi.date, kpi.total_excesos, sv.real_viol, sv.viol_by_type ... (ver FINDING-T10-NEW-02)
-- Sessions with 0 stability events: 60 out of 109 (55%)
-- Pipeline: 0 COMPLETED sessions sin GPS — sesiones están ACTIVE en local DB
```

**Preguntas que responde:**
1. ¿Los cierres de v14 (T10-01/02/04/06/07) se mantienen en HEAD?
2. ¿Hay Math.random activo en datos servidos a endpoints accesibles?
3. ¿Los boundaries de fecha Madrid están bien implementados?
4. ¿Hay nuevos paths de sesiones sin filtro TRAINING?
5. ¿Los KPIs almacenados coinciden con el recálculo desde raw data?
6. ¿Hay discrepancias en speed violations entre KPI stored y tabla real?
7. ¿Las sesiones del local DB tienen TRAINING contamination?

**Criterios de cierre:**
- [x] Bloque "Contrato del agente" al inicio
- [x] Re-verificación explícita de T10-01/02/04/06/07 con evidencia en HEAD
- [x] Re-verificación T10-05 Madrid TZ
- [x] Math.random en data paths: count total con evidencia
- [x] KPI vs raw con query local ejecutada y diff calculado
- [x] Findings con 4 ejes
- [x] Inferencias marcadas
- [x] Silencios del repo declarados
- [x] Checks que requieren producción declarados explícitamente

**Lo que este agente NO responde:** Seguridad de autenticación en endpoints (T3), calidad del frontend (T6/T11), tests de cobertura (T5), profundidad del módulo training (T8), corrección del código del pipeline de ingesta (T4).

---

## Re-verificación de cierres v14

### T10-01/02/04: TRAINING filters en KPIsCalculatorService, OperationalKeyCalculator, DashboardService — ✅ CONFIRMED CLOSED

**Evidencia en HEAD:**

```
backend/src/services/KPIsCalculatorService.ts:255        type: { not: 'TRAINING' }
backend/src/services/DashboardService.ts:45              type: { not: 'TRAINING' }
backend/src/services/DashboardService.ts:326             type: { not: 'TRAINING' }
backend/src/services/DashboardService.ts:343             type: { not: 'TRAINING' }
backend/src/services/DashboardService.ts:408             type: { not: 'TRAINING' }
backend/src/services/kpiCalculator.ts:564-566            type: { not: 'TRAINING' }
backend/src/services/OperationalKeyCalculator.ts         — no hace findMany de Session; recibe sessionId como param
backend/src/services/kpi/KPIEngine.ts:57                 type: { not: 'TRAINING' }
```

OperationalKeyCalculator no consulta Session directamente — opera sobre un sessionId dado, por lo que el filtro aplica al nivel de quien invoca. KPIEngine tiene el filtro en la query de entrada. ✅ Cerrado correctamente.

### T10-06: WebfleetReportDataService — ✅ CONFIRMED CLOSED

**Evidencia en HEAD:**

```ts
// WebfleetReportDataService.ts:63
type: { not: 'TRAINING' },
// línea 80 (getVehiclesWithSessions)
Session: { some: { type: { not: 'TRAINING' }, ... } }
// línea 84
_count: { select: { Session: { where: { type: { not: 'TRAINING' } } } } }
```

3 ocurrencias del filtro en el mismo archivo. ✅ Cerrado correctamente.

### T10-07: avgResponseTime Math.random → null — ✅ CONFIRMED CLOSED

**Evidencia en HEAD:**

```ts
// ExecutiveDashboardService.ts:207-209
// T10-07 FIX: eliminado Math.random(). Devolver null hasta tener cálculo real
// (tiempo entre alarma y clave 2/5). Evita datos fabricados en producción.
const avgResponseTime: number | null = null;
```

La función `calculateFleetMetricsForPeriod` devuelve `avgResponseTime: null` en todos los casos. El tipo `FleetHealthMetrics` lo declara como `number | null`. La UI debe manejar `null`. ✅ Cerrado correctamente.

### T10-05: Madrid TZ en ExecutiveDashboardService — ✅ CONFIRMED CLOSED

**Evidencia en HEAD:**

```ts
// ExecutiveDashboardService.ts:53-60
// T10-05 FIX: day boundaries alineados a Europa/Madrid, no a TZ del servidor.
const madridDateStr = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Europe/Madrid',
    year: 'numeric', month: '2-digit', day: '2-digit'
}).format(now);
const { start: todayStart } = getMadridDayBounds(madridDateStr);
```

`getMadridDayBounds` (backend/src/utils/dateFormatters.ts:10-29) calcula el inicio del día en Europe/Madrid usando `noonUtc` y `Intl.DateTimeFormat`. Matemáticamente: para una fecha YYYY-MM-DD con CEST (UTC+2), produce `start = YYYY-MM-DD 00:00:00 CEST = YYYY-MM-DD-1 22:00:00 UTC`. El cálculo es correcto.

`DailySummaryUnifiedService` también usa `getMadridDayBounds` para `from`/`to`. ✅ Cerrado correctamente.

---

## Tabla comparativa — Métrica vs BD local

> **ADVERTENCIA:** El local DB tiene 109 sesiones (todas ROUTINE, 0 TRAINING) frente a las ~34.1M de mediciones de producción. La tabla siguiente compara lo que el código calcularía vs lo que está en la BD local. Los números absolutos NO son representativos de producción. La columna "Match?" evalúa la lógica del código, no los datos.

| Métrica | Qué hace el código | BD local | Match? | Nota |
|---------|-------------------|----------|--------|------|
| Total sesiones | `DashboardService:326` filtra `type != TRAINING` | 109 (0 TRAINING) | ✅ | Sin contaminación local |
| Vehículos activos | `prisma.vehicle.count(orgId)` | 15 | ✅ | Sin filtro de sesiones |
| Stability events total | `stability_events` table | 442 | ✅ | Tabla correcta |
| KPI velocidadPromedio DOBACK023 | Ver FINDING-T10-NEW-01 | Discrepancia >60% en 3 de 5 días | ⚠️ INFERENCIA | Ver finding |
| Speed violations KPI vs tabla | `excesosVelocidad*` no cuenta `SPEED_EXCESS_NO_EVIDENCE` | Discrepancia 1 registro (33%) | ⚠️ | Ver FINDING-T10-NEW-02 |
| Panel /time/stats | `PanelController:57-59` usa `Math.random()` | — | ❌ | Ver FINDING-T10-NEW-03 |
| Panel /speed/stats | `PanelController:500-508` usa `Math.random()` | — | ❌ | Ver FINDING-T10-NEW-03 |
| Panel /geofence/stats | `PanelController:543-553` usa `Math.random()` | — | ❌ | Ver FINDING-T10-NEW-03 |
| DailySummaryUnifiedService sessions | Sin filtro TRAINING | 109 (0 TRAINING local) | ⚠️ | Ver FINDING-T10-NEW-04 |

---

## FINDING-T10-NEW-01: KPI velocidadPromedio diverge significativamente del raw GPS para DOBACK023

**Severity:** MEDIUM
**Domain:** data-integrity
**Action:** FIX
**Classification:** mejora deseable
**Block:** B4
**Mode:** Direct DB (local — INFERENCIA sobre prod)

### Qué está mal

La `velocidadPromedio` almacenada en `AdvancedVehicleKPI` difiere del promedio de velocidad calculado desde `GpsMeasurement` directamente, en algunos días con diferencias >200%.

### Query de evidencia

```sql
SELECT 
  DATE(kpi.date) as kpi_date,
  CAST(kpi."velocidadPromedio" AS FLOAT) as kpi_stored_avg_speed,
  raw_fix1.avg_speed_fix1,
  raw_all.avg_speed_all,
  ROUND(CAST(ABS(CAST(kpi."velocidadPromedio" AS FLOAT) - raw_fix1.avg_speed_fix1) / NULLIF(raw_fix1.avg_speed_fix1, 0) * 100 AS NUMERIC), 2) as diff_pct_vs_fix1
FROM "AdvancedVehicleKPI" kpi
JOIN (
  SELECT DATE(s."startTime") as date, AVG(CASE WHEN gps.speed > 0 THEN gps.speed END) as avg_speed_fix1
  FROM "Session" s JOIN "GpsMeasurement" gps ON gps."sessionId" = s.id
  WHERE s."vehicleId" = 'd5cbbb4f-6d88-4eee-a789-6ddc15ff3e32' AND gps.fix = '1'
  GROUP BY DATE(s."startTime")
) raw_fix1 ON DATE(kpi.date) = raw_fix1.date
...
WHERE kpi."vehicleId" = 'd5cbbb4f-6d88-4eee-a789-6ddc15ff3e32'
ORDER BY kpi.date DESC LIMIT 5;
```

### Números reales

| kpi_date   | kpi_stored | raw_avg(fix=1) | diff_pct |
|------------|------------|----------------|----------|
| 2026-04-14 | 8.47       | 9.24           | 8.29%    |
| 2026-04-13 | 7.43       | 7.14           | 4.11%    |
| 2026-04-11 | 4.60       | 0.72           | 542.67%  |
| 2026-04-07 | 9.49       | 5.91           | 60.38%   |
| 2026-04-05 | 4.11       | 0.98           | 319.30%  |

### Root cause

INFERENCIA: `AdvancedKPICalculationService` calcula `velocidadPromedio` mediante promedio acumulado con smoothing sobre `vehicleStates` (líneas 496-498: `kpi.velocidadPromedio = (kpi.velocidadPromedio + current.speed) / 2`). Este es un **promedio exponencial deslizante** (running average dividing by 2 en cada paso), no un promedio aritmético. El resultado depende del orden de los puntos y converge hacia los últimos valores procesados — no es el promedio aritmético de todas las velocidades. Para sesiones cortas o con datos dispersos, el resultado puede divergir significativamente del promedio aritmético de GPS raw.

La query de raw usa `AVG(gps.speed WHERE speed > 0 AND fix = '1')` — promedio aritmético. Son métodos diferentes.

**Cómo verificar con el owner:** Confirmar si `velocidadPromedio` se presenta al cliente como "velocidad media" o como "velocidad promedio ponderada". Si el cliente lo lee como media aritmética, el algoritmo es incorrecto. Si la intención es una EWMA, debería documentarse.

### Impacto de negocio

Si `velocidadPromedio` se usa para comparación entre vehículos o para alertas de velocidad, vehículos con pocas sesiones o sesiones cortas tendrán un KPI sesgado hacia los últimos puntos GPS procesados. En el local DB (datos de prueba, 109 sesiones), las diferencias son >200% en 3 de 5 días comparados.

INFERENCIA: En producción con datos reales de Madrid (sesiones largas, alta frecuencia de muestreo), el EWMA podría converger mejor. No se puede determinar sin acceso al DB de producción.

**Pregunta abierta para el owner:** ¿Es intencional el algoritmo EWMA para `velocidadPromedio`? ¿O debería ser promedio aritmético de todas las velocidades > 0?

### Solución propuesta

Si se requiere promedio aritmético:
```ts
// AdvancedKPICalculationService.ts — reemplazar el EWMA por sum+count
// En el loop: kpiSpeedSum += current.speed; kpiSpeedCount++;
// Al final: kpi.velocidadPromedio = kpiSpeedCount > 0 ? kpiSpeedSum / kpiSpeedCount : 0;
```

Si el EWMA es intencional, documentarlo en el campo de la interfaz:
```ts
velocidadPromedio: number; // EWMA de velocidades GPS — NO es promedio aritmético
```

### Criterio de verificación

Ejecutar el query de evidencia en producción (VPS) para DOBACK023 y DOBACK024. Si la diferencia es consistentemente > 20%, el algoritmo debe revisarse.

### Esfuerzo estimado

30 min (documentación) — 2h (cambio de algoritmo con tests).

---

## FINDING-T10-NEW-02: SPEED_EXCESS_NO_EVIDENCE no se cuenta en KPI excesosVelocidad*

**Severity:** LOW
**Domain:** data-integrity
**Action:** FIX
**Classification:** mejora deseable
**Block:** B4
**Mode:** Direct DB (local)

### Qué está mal

La tabla `speed_violations` contiene registros con `violationType = 'SPEED_EXCESS_NO_EVIDENCE'` (4 casos en local DB). Estos registros NO se cuentan en `AdvancedVehicleKPI.excesosVelocidad*` porque el código filtra explícitamente por `'leve'`, `'moderada'`, `'grave'`, `'critica'`/`'crítica'` (AdvancedKPICalculationService.ts:580-583).

### Query de evidencia

```sql
-- En DOBACK023, 2026-02-24: KPI = 2 excesos, tabla real = 3 violaciones
SELECT 
  kpi.date,
  kpi."excesosVelocidadLeves" + kpi."excesosVelocidadModerados" + kpi."excesosVelocidadGraves" + kpi."excesosVelocidadMuyGraves" as kpi_total,
  sv.real_viol,
  sv.viol_by_type
FROM "AdvancedVehicleKPI" kpi
JOIN (
  SELECT sv."vehicleId", DATE(sv.timestamp) as viol_date, COUNT(*) as real_viol,
         STRING_AGG(sv."violationType", ', ' ORDER BY sv."violationType") as viol_by_type
  FROM speed_violations sv GROUP BY sv."vehicleId", DATE(sv.timestamp)
) sv ON kpi."vehicleId" = sv."vehicleId" AND DATE(kpi.date) = sv.viol_date
WHERE kpi."vehicleId" = 'd5cbbb4f-6d88-4eee-a789-6ddc15ff3e32'
AND DATE(kpi.date) = '2026-02-24';
```

### Números reales

```
date       | kpi_total | real_viol | viol_by_type
2026-02-24 |         2 |         3 | grave, leve, SPEED_EXCESS_NO_EVIDENCE
```

El KPI muestra 2; la tabla tiene 3 (uno es `SPEED_EXCESS_NO_EVIDENCE`).

### Root cause

El filtro de tipo en `AdvancedKPICalculationService.ts:580-583` es explícito:
```ts
const leves = speedViolations.filter(v => v.violationType === 'leve').length;
const moderadas = speedViolations.filter(v => v.violationType === 'moderada').length;
const graves = speedViolations.filter(v => v.violationType === 'grave').length;
const criticas = speedViolations.filter(v => v.violationType === 'critica' || ...).length;
```
`SPEED_EXCESS_NO_EVIDENCE` no encaja en ningún filtro → no se cuenta. El nombre del tipo indica que no hay evidencia OSM del límite, por lo que podría ser intencional excluirlo.

### Impacto de negocio

El cliente ve menos infracciones de velocidad que las que el sistema detectó. Si `SPEED_EXCESS_NO_EVIDENCE` es una categoría válida (exceso sin límite OSM confirmado), su omisión en KPIs oculta comportamiento de velocidad. En local DB: 4 casos en DOBACK023. En producción con 34.1M mediciones y 385K vías OSM: sin datos para cuantificar.

**Pregunta abierta para el owner:** ¿Es intencional excluir `SPEED_EXCESS_NO_EVIDENCE` del KPI? Si sí, documentarlo. Si no, añadir la categoría al filtro como `leve` o crear una categoría nueva.

### Solución propuesta

Si la exclusión es intencional:
```ts
// Añadir comentario en AdvancedKPICalculationService.ts:580
// SPEED_EXCESS_NO_EVIDENCE excluido intencionalmente — sin límite OSM confirmado
```

Si debe incluirse, añadir al conteo de leves:
```ts
const leves = speedViolations.filter(v => 
    v.violationType === 'leve' || v.violationType === 'SPEED_EXCESS_NO_EVIDENCE'
).length;
```

### Criterio de verificación

```bash
grep -n "SPEED_EXCESS_NO_EVIDENCE\|leve.*grave\|critica.*leve" backend/src/services/AdvancedKPICalculationService.ts
# Debe mostrar comentario o clasificación explícita del tipo NO_EVIDENCE
```

### Esfuerzo estimado

15 min (documentación) — 30 min (si se añade al conteo).

---

## FINDING-T10-NEW-03: PanelController endpoints activos con Math.random() — tiempo, velocidad, geocercas

**Severity:** HIGH
**Domain:** data-integrity
**Action:** FIX
**Classification:** problema real
**Block:** B4
**Mode:** Static (código verificado + routing verificado)

### Qué está mal

`PanelController` tiene 4 endpoints activos bajo `/api/dashboard/panel/` que retornan datos generados con `Math.random()`:

| Endpoint | Handler | Math.random() |
|----------|---------|---------------|
| `GET /api/dashboard/panel/time/stats` | `getTimeStats` | `timeInYard`, `timeOutYard`, `timeInWorkshop`, `total` |
| `GET /api/dashboard/panel/speed/stats` | `getSpeedStats` | `totalViolations`, `avgViolationSpeed`, `maxViolationSpeed`, `topViolationZones` coords y counts |
| `GET /api/dashboard/panel/geofence/stats` | `getGeofenceStats` | `totalEntries`, `totalExits`, `totalViolations`, `entries`, `exits`, `violations` |
| `GET /api/dashboard/panel/kpis` (parcial) | `getKPIs` | `timeInYard`, `timeOutYard`, `timeInWorkshop` calculados con random (líneas 57-59) |

### Código evidencia

```ts
// PanelController.ts:57-59 — getKPIs
const timeInYard = Math.floor(Math.random() * 1000) + 500;
const timeOutYard = Math.floor(Math.random() * 2000) + 1000;
const timeInWorkshop = Math.floor(Math.random() * 200) + 100;

// PanelController.ts:462-466 — getTimeStats
const timeStats: TimeStats = {
    inYard: Math.floor(Math.random() * 1000) + 500,
    outYard: Math.floor(Math.random() * 2000) + 1000,
    inWorkshop: Math.floor(Math.random() * 200) + 100,
    total: Math.floor(Math.random() * 3000) + 1500
};

// PanelController.ts:500-508 — getSpeedStats
const speedStats: SpeedStats = {
    totalViolations: Math.floor(Math.random() * 100) + 50,
    avgViolationSpeed: Math.floor(Math.random() * 20) + 80,
    maxViolationSpeed: Math.floor(Math.random() * 30) + 120,
    topViolationZones: [{ lat: 40.4168 + (Math.random() - 0.5) * 0.1, ...count: Math.floor(Math.random() * 20) + 5 }]
};

// PanelController.ts:543-553 — getGeofenceStats
const geofenceStats: GeofenceStats = {
    totalEntries: Math.floor(Math.random() * 200) + 100,
    totalExits: Math.floor(Math.random() * 200) + 100,
    totalViolations: Math.floor(Math.random() * 50) + 20,
    mostActiveGeofences: [{ entries: Math.floor(Math.random() * 50) + 20, ... }]
};
```

**Routing confirmado:**
```
dashboard.routes.ts → router.use('/panel', panelRoutes)
index.ts → router.use('/dashboard', dashboardRoutes)
```
Resultado: `/api/dashboard/panel/time/stats`, `/api/dashboard/panel/speed/stats`, `/api/dashboard/panel/geofence/stats` son accesibles con `authenticate + requireOrg`.

Hay también `intensity: Math.random()` en el heatmap endpoint (línea 195) — velocidad de eventos mostrada como intensidad aleatoria en el mapa de calor.

### Root cause

`PanelController` tiene comentarios `// mock data por ahora` en cada bloque de datos aleatorios (líneas 56, 461, 498, 541). La intención era provisional pero no se reemplazó con datos reales. El servicio `PanelService.getSessionsWithGps` obtiene sesiones reales pero los KPIs derivados de localización (tiempo en parque, tiempo en taller) se fabrican.

**Distinción con T4-02 (emergencyReports):** T4-02 ya reportó `emergencyReports`. Este finding es distinto — cubre los endpoints de panel de operaciones (`/dashboard/panel`), que son parte del flujo principal del producto y probablemente más usados que los reportes de emergencia.

### Impacto de negocio

Un operador de flota que consulta `/api/dashboard/panel/time/stats` ve tiempos de estadía en parque/taller que varían en cada recarga de página (500-3500 minutos aleatorios). El endpoint de velocidad muestra 50-150 violaciones aleatorias. El endpoint de geocercas muestra 100-250 entradas/salidas aleatorias. Todo esto es operativo para Bomberos Madrid en su turno diario.

### Solución propuesta

**Opción A (FIX mínimo — 30 min):** Devolver datos reales donde están disponibles y 0 para los que no:
```ts
// getTimeStats: calcular desde OperationalKeyCalculator o AdvancedVehicleKPI
const timeStats = {
    inYard: kpiData?.tiempoEnParque ?? 0,   // real desde KPI
    outYard: kpiData?.tiempoFueraParque ?? 0,
    inWorkshop: kpiData?.tiempoEnTaller ?? 0,
    total: (kpiData?.totalTiempo ?? 0)
};
```

**Opción B (FIX completo — 1-2 días):** Reimplementar con queries reales desde `AdvancedVehicleKPI`, `speed_violations`, y `GeofenceEvent`.

**Acción inmediata:** marcar la respuesta con `_isMockData: true` o devolver 0 en vez de aleatorio — los 0 son menos dañinos que valores random distintos en cada request.

### Criterio de verificación

```bash
# Los endpoints no deben devolver valores diferentes en dos llamadas consecutivas
curl -s "http://localhost:9998/api/dashboard/panel/time/stats" -H "Authorization: Bearer $TOKEN" | jq '.data.inYard'
# Ejecutar 2 veces — deben retornar el mismo número
```

### Esfuerzo estimado

FIX mínimo (0 en lugar de random): 30 min. FIX completo: 1-2 días.

---

## FINDING-T10-NEW-04: DailySummaryUnifiedService y PanelService sin filtro TRAINING

**Severity:** MEDIUM
**Domain:** data-integrity
**Action:** FIX
**Classification:** problema real
**Block:** B4
**Mode:** Static

### Qué está mal

`DailySummaryUnifiedService.getDailySummaryUnified` (línea 107-119) obtiene sesiones sin filtrar `type != 'TRAINING'`. `PanelService.getSessionsWithGps` (línea 8-13) tampoco filtra. Estos servicios alimentan métricas del Panel y del Visor de sesiones.

### Código evidencia

```ts
// DailySummaryUnifiedService.ts:107-119
const sessions = await prisma.session.findMany({
    where: where as object,  // where construído desde params — SIN type filter
    include: { Vehicle: { select: { id: true, name: true, identifier: true } } },
    orderBy: { startTime: 'asc' }
});

// PanelService.ts:8-13
async getSessionsWithGps(where: Record<string, unknown>) {
    return prisma.session.findMany({
        where,            // where viene del caller — SIN type filter forzado
        include: { GpsMeasurement: true }
    });
}
```

**Contraste:** `KPIsCalculatorService:255`, `DashboardService:45`, `AdvancedKPICalculationService:232`, `kpiCalculator:564`, `ExecutiveDashboardService:71,90,112` — todos tienen `type: { not: 'TRAINING' }`.

### Root cause

`DailySummaryUnifiedService` es un servicio creado como "fuente única de verdad" (comentario línea 1-14) pero no tiene el guardia de TRAINING. `PanelService` es un wrapper genérico que pasa el `where` tal cual del caller — el caller (`PanelController`) no añade el filtro.

### Impacto de negocio

En clientes con sesiones de training activas, el panel de resumen diario y el visor de sesiones incluirán sesiones de entrenamiento en sus métricas de distancia, velocidad y eventos. El texto del `DailySummaryUnifiedService` afirma ser "fuente única de verdad" pero su consistencia con los otros servicios está rota por la omisión del filtro.

En local DB: 0 sesiones TRAINING, por lo que el impacto local es 0. En producción con el módulo training activo: impacto real.

**Relación con T4-01 (T4 report):** T4-01 reportó `AdvancedKPIService.getSessionsInRange/getAllSessions`. Este finding es distinto — cubre `DailySummaryUnifiedService` y `PanelService` que no se cubrieron en T4.

### Solución propuesta

```ts
// DailySummaryUnifiedService.ts:79 — añadir al objeto where
const where: Record<string, unknown> = {
    organizationId: orgId,
    type: { not: 'TRAINING' }  // ✅ ADD
};

// PanelController.ts:47 — forzar filtro antes de pasar a getSessionsWithGps
const sessions = await panelService.getSessionsWithGps({
    organizationId: orgId,
    type: { not: 'TRAINING' },  // ✅ ADD
    startTime: dateFilter,
    ...vehicleFilter
});
```

### Criterio de verificación

```bash
grep -n "type.*not.*TRAINING" backend/src/services/DailySummaryUnifiedService.ts
# Debe mostrar al menos 1 línea en la construcción del where
grep -n "type.*not.*TRAINING" backend/src/controllers/PanelController.ts
# O en PanelService.getSessionsWithGps
```

### Esfuerzo estimado

30 min — 2 archivos, 1-2 líneas cada uno.

---

## Verificación de Math.random en data paths — Resumen completo

| Archivo | Líneas | Endpoint accesible | Tipo Karpathy | Cubierto por |
|---------|--------|-------------------|---------------|-------------|
| `emergencyReportsService.ts` | 136-444 | ✅ `/api/reports/emergency/*` | problema real | T4-02 |
| `riskZoneAnalysisService.ts` | 378-444 | INFERENCIA — no encontrado en router | problema real (si expuesto) | T4-07 |
| `PanelController.ts` | 57-59, 195, 462-466, 500-508, 543-553 | ✅ `/api/dashboard/panel/*` | problema real | **FINDING-T10-NEW-03 (nuevo)** |
| `ExecutiveDashboardService.ts` | 207 (COMENTARIO) | — | FIX aplicado | T10-07 ✅ CLOSED |
| `pushNotificationService.ts` | 530, 533 | No está en router visible | INFERENCIA — demo/mock | Cross-ref T9 |
| `reports.ts` | 335 | ✅ `/api/reports` (template report generation) | problema real | Cross-ref T9 |
| `routeAnalysis.ts` | 125 | ✅ `/api/route-analysis` (efficiency field) | mejora deseable | Cross-ref T9 |

**Total Math.random() en data-serving paths confirmados como problema real: 3 servicios/controllers distintos.** (T4-02 emergencyReports + T10-NEW-03 PanelController + posiblemente routeAnalysis efficiency field).

---

## Step 4: Training Data Isolation — Estado completo

| Servicio | Filtro TRAINING | Estado |
|---------|----------------|--------|
| `DashboardService` | ✅ tipo `{ not: 'TRAINING' }` | CLOSED (v14 T10-04) |
| `KPIsCalculatorService` | ✅ tipo `{ not: 'TRAINING' }` | CLOSED (v14 T10-01) |
| `KPIEngine` | ✅ tipo `{ not: 'TRAINING' }` | CLOSED |
| `AdvancedKPICalculationService.getSessionsForDate` | ✅ tipo `{ not: 'TRAINING' }` | CLOSED |
| `kpiCalculator` | ✅ tipo `{ not: 'TRAINING' }` | CLOSED |
| `WebfleetReportDataService` | ✅ 3 ocurrencias | CLOSED (v14 T10-06) |
| `ExecutiveDashboardService` | ✅ 3 ocurrencias | CLOSED (v14 T10-05) |
| `PDFExportService` | ✅ 2 ocurrencias | CLOSED |
| `PDFExportDataService` | ✅ | CLOSED |
| `UnifiedMetricsService` | ✅ | CLOSED |
| `reportService` | ✅ | CLOSED |
| `CSVExportService` | ✅ | CLOSED |
| **`AdvancedKPIService.getSessionsInRange`** | ❌ AUSENTE | OPEN (T4-01) |
| **`AdvancedKPIService.getAllSessions`** | ❌ AUSENTE | OPEN (T4-01) |
| **`DailySummaryUnifiedService`** | ❌ AUSENTE | OPEN (T10-NEW-04) |
| **`PanelService.getSessionsWithGps`** (vía `PanelController`) | ❌ AUSENTE | OPEN (T10-NEW-04) |

**BD local — Verificación directa:**
```sql
SELECT type, COUNT(*) FROM "Session" GROUP BY type;
-- ROUTINE: 109, TRAINING: 0
-- Sin contamination en local DB (no hay sesiones TRAINING).
-- La contaminación solo es verificable en producción donde el módulo training está activo.
```

**Pregunta abierta para el owner:** ¿Hay sesiones con `type = 'TRAINING'` en producción? Si sí, los 4 paths abiertos arriba están contaminando KPIs operativos hoy.

---

## Step 5: Speed Analysis Consistency

**BD local:**
```sql
SELECT "violationType", COUNT(*) FROM speed_violations GROUP BY "violationType";
-- grave: 49, leve: 2, moderada: 41, SPEED_EXCESS_NO_EVIDENCE: 4
-- Total: 96 violaciones para 109 sesiones en 2 vehículos (DOBACK023 + DOBACK024)
```

El campo `confidence` existe en la tabla pero no se consulta en este análisis — no se usa en el KPI.

**Consistencia UI vs PDF vs API:** No verificable sin el stack completo levantado. Esta verificación requiere acceso a producción o al entorno con stack corriendo. **Pregunta abierta para el owner.**

---

## Step 6: Pipeline Integrity — Sesiones

**BD local:**
```
Total sesiones: 109 (108 ACTIVE, 1 ERROR)
Sesiones COMPLETED: 0 → 0 "COMPLETED sin GPS" (no aplica en local)
Sesiones ACTIVE sin stability_events: 60 de 109 (55%)
```

**Contexto:** El known gotcha documenta 516 sesiones legítimamente con 0 eventos en producción (SI baseline alto). En local DB, el 55% sin eventos es consistente con datos locales de prueba donde la mayoría de sesiones son de velocidad baja (vehículos de parque). No es un finding nuevo — es coherente con los datos de local.

**Pregunta abierta para el owner (RISK-14):** En producción con 34.1M mediciones, ¿cuál es el % de sesiones completadas sin eventos? Si es significativamente mayor al 56% del v14 baseline (516/~920 sesiones), podría indicar regresión en el detector.

La BD local no tiene sesiones `COMPLETED` — todas las sesiones están `ACTIVE`. Esto sugiere que la ingesta local no ha completado el pipeline para estas sesiones (no se procesaron con `EventDetectorWithGPS`).

---

## Step 7: Double-counting Detection

**Revisión estática de DailySummaryUnifiedService y DashboardService:**

- `DashboardService:45` usa `prisma.session.groupBy` con `_count` — no hay JOIN que infle.
- `DashboardService:326` usa `prisma.session.count` — directo, no hay join.
- `DailySummaryUnifiedService` agrupa por `getLocalDateKey(session.startTime)` — una entrada por sesión por día. No hay JOIN N×M.
- `kpiCalculator` usa `calcularDistancia` y `calcularVelocidades` — ambas usan `sessionId: { in: sessionIds }` sin JOIN adicional.

**0 findings de double-counting** en los paths revisados.

---

## Step 8: Cross-Channel Consistency (UI vs PDF vs API)

**No verificable en este ciclo.** Requiere:
1. Stack completo levantado con datos reales (no el local DB de prueba).
2. Acceso al frontend para comparar valores UI vs endpoint API.
3. Generación de PDF para el mismo rango de fechas.

**Pregunta abierta para el owner:** Ejecutar para DOBACK023 con fecha 2026-03-26 (el día con 13 eventos estabilidad):
- UI → Dashboard → KPIs del vehículo
- `GET /api/vehicles/{id}/kpi?from=2026-03-26&to=2026-03-26`
- Generar PDF report para mismo rango

Los 3 deben mostrar: 13 stability events, 4 speed violations, distancia ~0.36 km (basado en KPI stored).

---

## Áreas sin findings — justificación explícita

### getMadridDayBounds — CORRECTO

`getMadridDayBounds` (dateFormatters.ts:10-29) implementa correctamente el inicio del día en Europe/Madrid usando `noonUtc` como punto de referencia y `Intl.DateTimeFormat` para calcular el offset. El resultado es matemáticamente correcto para CEST (UTC+2) y CET (UTC+1). **0 findings.**

### KPI stability events vs stability_events table — COINCIDEN

```sql
-- DOBACK023: todos los días comparados muestran diff = 0
-- 2026-04-14: kpi=2, real=2 ✅
-- 2026-04-13: kpi=4, real=4 ✅
-- 2026-04-04: kpi=3, real=3 ✅
-- 2026-03-26: kpi=13, real=13 ✅
-- 2026-02-24: kpi=5, real=5 ✅
```

Los conteos de stability events en KPI coinciden exactamente con la tabla `stability_events`. **0 findings de SI consistency.**

### Training contamination en local DB — NO APLICA

Local DB tiene 0 sesiones TRAINING. La contaminación no es verificable localmente. Declarado como pregunta abierta para producción.

---

## Checks que requieren acceso a producción

Los siguientes checks NO se pueden completar desde la BD local:

1. **TRAINING contamination en AdvancedKPIService paths**: El local DB tiene 0 sesiones TRAINING. Solo verificable en producción con `SELECT COUNT(*) FROM "Session" WHERE type = 'TRAINING'` en VPS.
2. **KPI vs raw en producción (DOBACK023/DOBACK024 reales)**: La BD local es un subconjunto de prueba. Los datos de producción con 34.1M mediciones pueden tener comportamiento diferente.
3. **Cross-channel consistency (UI vs PDF vs API)**: Requiere stack completo.
4. **RISK-14 (local/VPS DB divergence — reingesta en curso)**: Solo verificable comparando conteos en VPS vs local.
5. **% sesiones COMPLETED sin eventos en producción**: Local DB no tiene sesiones COMPLETED.
6. **`riskZoneAnalysisService` expuesto en algún endpoint de producción**: El router no lo encontré en los archivos revisados, pero no revisé todos los routers. `Cómo verificar:` `grep -rn "riskZoneAnalysis" backend/src/routes/` en producción.
7. **Velocidad promedio DOBACK023 en producción**: Confirmar si la divergencia EWMA vs aritmético es sistémica en datos reales.

---

## Resumen de findings v15-T10

| ID | Severity | Domain | Action | Área | Estado |
|----|----------|--------|--------|------|--------|
| FINDING-T10-NEW-01 | MEDIUM | data-integrity | FIX | AdvancedKPICalculationService — EWMA vs aritmético para velocidadPromedio | OPEN (INFERENCIA parcial) |
| FINDING-T10-NEW-02 | LOW | data-integrity | FIX | AdvancedKPICalculationService — SPEED_EXCESS_NO_EVIDENCE no contado | OPEN |
| FINDING-T10-NEW-03 | HIGH | data-integrity | FIX | PanelController — Math.random() en /time/stats, /speed/stats, /geofence/stats | OPEN |
| FINDING-T10-NEW-04 | MEDIUM | data-integrity | FIX | DailySummaryUnifiedService + PanelService sin filtro TRAINING | OPEN |

**v14 closures re-verificados:**

| Finding v14 | Estado en HEAD |
|-------------|----------------|
| T10-01 (TRAINING KPIsCalculatorService) | ✅ CLOSED |
| T10-02 (TRAINING operationalKeys) | ✅ CLOSED |
| T10-04 (TRAINING DashboardService) | ✅ CLOSED |
| T10-06 (TRAINING WebfleetReportDataService) | ✅ CLOSED |
| T10-07 (avgResponseTime Math.random → null) | ✅ CLOSED |
| T10-05 (Madrid TZ ExecutiveDashboard) | ✅ CLOSED |

---

## Cross-refs para otros agentes

- **T4 (Data Pipeline):** FINDING-T10-NEW-03 (PanelController Math.random) complementa T4-02 (emergencyReports Math.random). Ambos deben cerrarse en el mismo sprint. T4-01 (AdvancedKPIService TRAINING) es separado de T10-NEW-04 (DailySummaryUnifiedService TRAINING).
- **T9 (Functional Completeness):** `reports.ts:335` usa `Math.random()` para `sizeBytes` de un reporte generado — se persiste en DB. `routeAnalysis.ts:125` usa `Math.random()` para `efficiency` de rutas — se sirve al cliente. Ambos son findings de T9 (feature incompleta).
- **T11 (Product Experience):** Los endpoints de panel con Math.random() afectan directamente la experiencia en el panel de operaciones. Los números aleatorios son visibles al usuario en los widgets de estadísticas.
- **T3 (Security):** Los endpoints del PanelController tienen `authenticate + requireOrg` (panel.ts:11-12). El problema es de data quality, no de auth.
- **RISK-14 (active):** La reingesta en curso puede alterar conteos. Los findings de T10 sobre TRAINING y velocidadPromedio solo son verificables en producción post-reingesta.

---

*Auditoría T10 — v15-KARPATHY — 2026-04-17*


---

## III. Product Experience (T11 — verbatim, Playwright ejecutado)

# T11: Product Experience — v15-KARPATHY
**Agente:** T11 — Product Experience (Capa 4 Producto)
**Ciclo:** v15-KARPATHY
**Fecha:** 2026-04-17T02:49:17
**Scope:** B5 (Frontend Core) + Responsive / Admin Panel / Navigation / UX flows / MUI+Tailwind

---

## Contrato del agente — T11

**Objetivo:** Determinar si la app DobackSoft V3 es utilizable en los 3 viewports del cliente real (mobile 375px / laptop 1512px / desktop 1920px). ¿Hay layouts rotos, tablas sin scroll visible, modales fuera de pantalla, o flujos críticos bloqueados?

**Evidencia revisada:**
- Playwright ejecutado en `2026-04-17T02:49:17` con `npx playwright test --config=playwright.audit.config.ts`
- 3 viewports definidos en spec: mobile (375×812), laptop14 (1512×982), desktop (1920×1080)
- Screenshots generados en `tests/e2e/screenshots/` (login-mobile.png, login-laptop14.png, login-desktop.png)
- Screenshots de failures en `test-results/` (18 directorios de runs)
- Código: `frontend/src/pages/Login.tsx` (280 LOC)
- Código: `frontend/src/components/Navigation.tsx` (1,353 LOC) — full read
- Código: `frontend/src/components/sessions/EventsSummaryTab.tsx` líneas 340-360
- Código: `frontend/src/pages/UnifiedAdmin.tsx` líneas 315-370
- Código: `frontend/src/routes.tsx` líneas 604-612 (data-consistency guard)
- Código: `frontend/src/components/Header.tsx` (legacy, no usado)
- Static: grep de `overflow-x-auto`, hardcoded heights, `grid-cols-*`, `!important`, `truncate`, mock data
- T6 report (`wave2-T6-frontend.md`) — cross-refs absorbidos

**Preguntas que este agente responde:**
1. ¿Los 3 viewports tienen horizontal overflow en la login page?
2. ¿El flujo login → dashboard → data visible funciona en Playwright?
3. ¿T11-01 (EventsSummaryTab h-500 responsive), T11-06 (delete confirmation), T11-07 (/data-consistency role guard) siguen cerrados?
4. ¿Hay layouts rotos en componentes críticos verificables con análisis estático?
5. ¿El selector Playwright `input[type="email"]` encuentra el campo del formulario de login?
6. ¿Hay conflictos MUI + Tailwind con `!important` en producción?

**Criterios de cierre:**
- [x] Bloque "Contrato del agente" al inicio
- [x] Declaración explícita del modo Playwright (ejecutado, con timestamp y resultado)
- [x] Verificación de T11-01, T11-06, T11-07
- [x] Findings con 4 ejes
- [x] Inferencias marcadas con `INFERENCIA:`
- [x] Hallazgos fuera de scope derivados, no reportados como propios

**Lo que este agente NO responde:** Performance de carga, accesibilidad WCAG completa, animaciones, internacionalización avanzada, calidad de datos en dashboard (scope T10), seguridad de endpoints (scope T3).

---

## Modo de ejecución

**Playwright fue ejecutado en:** `2026-04-17T02:49:17`

**Comando:**
```
npx playwright test --config=playwright.audit.config.ts
```

**Resultado general:**
- 19 tests ejecutados
- 3 PASS (todos los tests de login page sin auth)
- 16 FAIL (todos los tests que requieren `login()` helper)

**Causa raíz del fallo masivo:** El helper `login()` usa el selector `input[type="email"], input[name="email"]`. El componente `Login.tsx` (el que sirve `/login`) usa MUI `TextField` sin `type="email"` explícito en el campo de correo — el input subyacente renderiza como `<input type="text">` (MUI TextField no pasa `type` al input nativo a menos que se especifique en `inputProps`). El selector falla con timeout en los 3 viewports.

**Resultado por viewport y test:**

| Test | mobile (375x812) | laptop14 (1512x982) | desktop (1920x1080) |
|------|-----------------|---------------------|---------------------|
| login page — no horizontal overflow | PASS | PASS | PASS |
| dashboard renders — no horizontal overflow | FAIL (auth) | FAIL (auth) | FAIL (auth) |
| navigation is usable | FAIL (auth) | FAIL (auth) | FAIL (auth) |
| admin page requires ADMIN role | — | FAIL (auth) | — |
| all admin tabs are clickable | — | FAIL (auth) | — |
| vehicle delete calls API | — | FAIL (auth) | — |
| admin menu has links to all critical pages | — | FAIL (auth) | — |
| dashboard shows real data | — | FAIL (auth) | — |
| snapshot: dashboard | — | FAIL (auth) | — |
| snapshot: vehicles | — | FAIL (auth) | — |
| snapshot: stability | — | FAIL (auth) | — |
| snapshot: admin | — | FAIL (auth) | — |
| snapshot: geofences | — | FAIL (auth) | — |

**Viewports testeados:** mobile 375×812, laptop14 1512×982, desktop 1920×1080

---

## Resultados Playwright — PASS (evidencia directa)

### Login page — 3 viewports: CLEAN

Los 3 screenshots de login (`tests/e2e/screenshots/login-{viewport}.png`) verificados visualmente:

- **Mobile (375×812):** formulario centrado, no hay overflow horizontal, campos visibles, botón "INICIAR SESIÓN" accesible. PASS.
- **Laptop14 (1512×982):** Card centrada con `max-width: sm`, espaciado correcto, no overflow. PASS.
- **Desktop (1920×1080):** Idéntico al laptop, Card centrada, no overflow. PASS.

El test `scrollWidth <= clientWidth + 5` pasa en los 3 viewports — la login page no tiene problemas responsive.

---

## FINDING-T11-01: Playwright `login()` helper — selector `input[type="email"]` no matchea el MUI TextField del login

**Severity:** HIGH
**Domain:** operations (testing)
**Action:** FIX
**Classification:** problema real
**Viewport affected:** ALL
**Files:** `tests/e2e/product-audit.spec.ts` (línea 30), `frontend/src/pages/Login.tsx` (líneas 200-222)
**Block:** B5 (Frontend Core)
**Mode:** Playwright (evidencia directa de 16 FAIL en 3 viewports)

### Qué está mal

El helper `login()` del spec usa el selector:
```ts
await page.fill('input[type="email"], input[name="email"]', ADMIN_EMAIL);
```

El `Login.tsx` que sirve `/login` usa MUI `TextField` para el campo de email:
```tsx
// Login.tsx:200-222
<TextField
    fullWidth
    label="Correo electrónico"
    autoComplete="off"
    value={loginData.email}
    onChange={handleEmailChange}
    // ... NO tiene type="email" ni inputProps={{ name: "email" }}
/>
```

MUI TextField sin `type` explícito renderiza `<input type="text">`. El selector `input[type="email"]` no encuentra el campo. El fallback `input[name="email"]` tampoco lo encuentra (no hay `name` ni en `inputProps`). Playwright espera 30 segundos y falla con timeout.

### Evidencia (screenshot + error)

```
Error: page.fill: Test timeout of 30000ms exceeded.
Call log:
  - waiting for locator('input[type="email"], input[name="email"]')

# test-results/product-audit-Responsive-m-ce987-without-horizontal-overflow/test-failed-1.png
# → Login page visible, email field visible, pero selector no lo encuentra
```

El screenshot `test-failed-1.png` muestra la login page renderizada correctamente (no hay layout issue), el campo tiene foco visual — confirma que el problema es el selector, no el rendering.

### Root cause

El `Login.tsx` canónico (servido en `/login`) usa MUI TextField. El spec fue escrito esperando `<input type="email">` estándar HTML. El spec no se actualizó cuando se migró al `Login.tsx` con MUI.

### Impacto de negocio

**16 de 19 tests de Playwright fallan** — toda la cobertura E2E post-login es BLIND. RISK-09 (0 E2E tests reales) sigue activo en la práctica: los tests existen pero no pueden ejecutarse sin credenciales configuradas. Ningún regresión en dashboard, admin, navigation, ni flujos de datos es detectada automáticamente.

### Solución propuesta

**Opción A (recomendada): Añadir `inputProps` al TextField:**
```tsx
// Login.tsx:200-222 — añadir inputProps
<TextField
    fullWidth
    label="Correo electrónico"
    inputProps={{ type: 'email', name: 'email' }}
    // ... resto igual
/>
```
Esto hace que el input nativo tenga `type="email"` y `name="email"` — el selector Playwright funciona sin cambios.

**Opción B: Añadir `data-testid` y actualizar el spec:**
```tsx
// Login.tsx
<TextField inputProps={{ 'data-testid': 'email-input' }} />
// spec
await page.fill('[data-testid="email-input"]', ADMIN_EMAIL);
```

**Para que el spec también pueda ejecutarse:** configurar `TEST_ADMIN_PASSWORD` como env var o en un `.env.test` local. El spec actual usa `ADMIN_PASSWORD = ''` cuando no está configurado — incluso con el selector corregido, la autenticación fallaría con password vacío.

### Criterio de verificación

```
npx playwright test --config=playwright.audit.config.ts
```
Retorna ≥ 15 PASS (los que requieren auth correcta con password configurado). El login page test sigue PASS en los 3 viewports.

### Esfuerzo estimado

1-2 horas. `Login.tsx` (1 change) + `playwright.audit.config.ts` / `.env.test` para configurar credenciales.

---

## Verificación v14 Closures

### T11-01 — EventsSummaryTab `h-500` responsive: CONFIRMED CLOSED

**Evidencia:**
```tsx
// EventsSummaryTab.tsx:343
className={`${isFullscreen ? 'fixed inset-0 z-[9999]' : 'h-[300px] lg:h-[500px]'} rounded-lg border border-slate-300 overflow-hidden`}
```

La altura hardcodeada `h-[500px]` fue reemplazada por `h-[300px] lg:h-[500px]`. En laptop 1366px (< lg breakpoint que suele ser 1024px en Tailwind), el mapa usa `h-[300px]`, luego crece a `h-[500px]` en viewports mayores. El mismo patrón se aplicó en `SpeedAnalysisTab.tsx:1252` y `BlackSpotsTab.tsx:1633`. **CERRADO.**

### T11-06 — Delete confirmation dialogs: CONFIRMED CLOSED

**Evidencia:**
```tsx
// UnifiedAdmin.tsx:315-327 — handleDeleteUser
if (!window.confirm('¿Seguro que querés eliminar este usuario? Esta acción no se puede deshacer.')) {
    return;
}

// UnifiedAdmin.tsx:358-369 — handleDeleteVehicle  
if (!window.confirm('¿Seguro que querés eliminar este vehículo? Esta acción no se puede deshacer.')) {
    return;
}
```

Ambas operaciones destructivas tienen confirmación antes de llamar a la API. **CERRADO.**

Nota: se usa `window.confirm()` nativo (navegador) en lugar de un Dialog MUI. Funcionalmente correcto — es método estándar de confirmación. La UX podría ser más consistente con el resto de la app (MUI Dialog), pero eso sería REFACTOR cosmético, no FIX urgente.

### T11-07 — `/data-consistency` role guard: CONFIRMED CLOSED

**Evidencia:**
```tsx
// routes.tsx:606-612
<Route path="/data-consistency" element={
    <ProtectedRoute allowedRoles={['ADMIN']}>
        <Suspense fallback={<PageLoadingSpinner />}>
            <DataConsistencyChecker />
        </Suspense>
    </ProtectedRoute>
} />
```

La ruta `/data-consistency` tiene `allowedRoles={['ADMIN']}`. Un MANAGER o VIEWER que intente acceder directamente a esa URL es redirigido por `ProtectedRoute` a `/dashboard`. **CERRADO.**

---

## Análisis Estático — Capa 4 (fallback parcial para lo que Playwright no ejecutó)

> Nota: todos los findings de esta sección son `INFERENCIA` por ser análisis estático. El runtime no fue observado directamente para estas páginas.

### B.1 Responsive — Hardcoded heights

**Resultado:** No hay `min-h-[6XX/7XX/8XX/9XX]px` ni `h-[6XX/7XX/8XX/9XX]px` con altura hardcodeada problemática en `frontend/src/`. El patrón `h-[300px] lg:h-[500px]` encontrado en EventsSummaryTab, SpeedAnalysisTab y BlackSpotsTab es el patrón responsivo correcto.

**0 nuevos findings en hardcoded heights.**

### B.2 Typography — Tamaño de fuente pequeño

El grep de `text-xs|font-size: [8-11]px` devuelve 30 archivos. `text-xs` en Tailwind 4 es `0.75rem` (12px) — el límite mínimo de legibilidad. Los archivos que usan `text-xs` son en su mayoría badges, labels secundarios e indicadores de estado — no texto principal de formularios ni tablas de datos críticos.

**0 findings de legibilidad CRITICAL.** El uso de `text-xs` en badges es `detalle cosmético`, fuera del scope según la regla crítica de T11 (reportar lo que ROMPE, no lo que "podría mejorarse").

### B.3 UI Library conflicts — MUI + Tailwind

No se encontró uso de `!important` en ningún archivo `.css`, `.scss`, `.tsx`, `.ts` del frontend (grep vacío).

Los archivos que usan `sx={}` de MUI: 50+ archivos. Los archivos que usan `overflow-x-auto` de Tailwind en components: 11 archivos (Table.tsx, Modal.tsx, ObservabilityPage.tsx, EstadosTiemposTab.tsx, NewExecutiveKPIDashboard.tsx, KPIDocumentationTab.tsx, ComparisonModal.tsx, TVWallOverlay.tsx, KPIsTab.tsx, GeofencesReportTab.tsx, ExecutiveDashboard/index.tsx).

El uso de `overflow-x-auto` en tablas de datos (NewExecutiveKPIDashboard, KPIsTab, GeofencesReportTab) es el patrón correcto para tablas anchas — el usuario puede scrollear horizontalmente para ver columnas ocultas. No hay evidencia de conflicto con `sx` de MUI que cause pérdida de padding o layout break.

**0 findings de conflicto MUI/Tailwind basados en evidencia directa.** (RISK-04 activo pero sin new finding.)

### B.4 Navigation completeness

**Evidencia directa del código de Navigation.tsx:**

La navegación tiene 3 modos:
1. **ADMIN:** `navCategories` (14 categorías con ~60+ ítems)
2. **MANAGER (CMA / Formación):** `dashboardTabs` (19 ítems, incluye formacion, estabilidad, telemetría)
3. **DEMO/Formación:** mismo `dashboardTabs`

Rutas críticas verificadas en `navCategories` ADMIN:
- `/dashboard` → sí (categoría 'panel')
- `/vehicles` → sí (categoría 'analisis')
- `/estabilidad` → NO está en categorías. La ruta usada es `/stability` (categoría 'analisis'). El spec busca `/estabilidad` en `admin menu` — INFERENCIA: si el link en el menú usa `/stability` pero el spec busca `/estabilidad`, el navigation test habría fallado también por este motivo (además del fallo de auth).
- `/admin` → sí (categoría 'sistema')
- `/admin/ingestion` → sí (categoría 'admin-ingestion')
- `/admin/mission-control` → NO encontrado en ninguna categoría de navCategories. El spec lo busca como critical path.

INFERENCIA: El path `/admin/mission-control` no aparece en `navCategories` de Navigation.tsx. Si el test de "admin menu has links to all critical pages" hubiera podido ejecutarse (sin el fallo de auth), habría reportado `MISSING in navigation: /admin/mission-control` para el ADMIN. El spec imprime `console.warn` en estos casos pero no falla el test (es informativo). No es un FAIL de Playwright.

Cross-ref: T9 (Functional Completeness) debe verificar si `/admin/mission-control` es una ruta activa o fue renombrada/consolidada.

### B.5 UX Flows — páginas críticas

| Página | Loading state | Error state | Empty state | Delete confirm |
|--------|--------------|-------------|-------------|----------------|
| `/dashboard` (UnifiedDashboard.tsx) | ✅ Skeleton via OptimizedLoadingSpinner | INFERENCIA: Suspense boundary | INFERENCIA: no verificado | N/A |
| `/vehicles` (UnifiedVehicles.tsx) | INFERENCIA: no verificado directamente | INFERENCIA | INFERENCIA | INFERENCIA |
| `/admin` (UnifiedAdmin.tsx) | ✅ `isLoading` state observable en código | ✅ `setError()` pattern | INFERENCIA | ✅ `window.confirm()` CERRADO |
| `/geofences` (GeofencesManager.tsx) | INFERENCIA | INFERENCIA | INFERENCIA | INFERENCIA |
| `/reports` | INFERENCIA | INFERENCIA | INFERENCIA | N/A |

`UnifiedDashboard.tsx` tiene `<Suspense fallback={<OptimizedLoadingSpinner variant="skeleton">}>` para cada tab — loading state correcto. `UnifiedAdmin.tsx` tiene pattern `error`/`success` state con `setError()`/`setSuccess()`.

**0 findings de UX flow** basados en evidencia directa. Las páginas marcadas INFERENCIA requieren verificación runtime.

### B.6 Accessibility quick-scan

Grep de `<img ` retorna 0 resultados — no hay `<img>` tags en el frontend (MUI usa SVG para iconos, Leaflet gestiona tiles internamente).

Grep de `<button[^>]*>\s*<(svg|Icon)` no es ejecutable directamente con las herramientas disponibles (los MUI IconButton usan JSX, no SVG inline estándar).

INFERENCIA: Los `IconButton` de MUI para notificaciones, perfil de usuario y menú móvil en Navigation.tsx usan MUI's Tooltip wrapper (visible en código: `<Tooltip>` importado y usado en líneas 400+). Los tooltips proveen context para screen readers. No se detectan icon-only buttons sin labeling.

**0 findings de accesibilidad básica con evidencia directa.**

---

## Header.tsx — Cross-ref T6 verificado

T6 reportó `Header.tsx:34` con `{t('ultimo_analisis_05032025')}` y `{t('doback003_sesion_2_activa')}` como datos hardcodeados.

**Verificación:** `Header.tsx` no tiene ningún `import` activo desde ningún componente de la app (grep de `import.*Header` en `frontend/src` retorna 0 coincidencias con `components/Header`). El componente es **dead code** — no se renderiza en producción. El issue de T6 es válido arquitecturalmente (debt) pero no impacta UX real.

**Cross-ref para T6:** Confirmar que `Header.tsx` puede eliminarse. Si se elimina, el issue de T6 sobre la fecha hardcodeada desaparece.

---

## Findings Summary — ordenados por severity

| ID | Título | Severity | Domain | Action | Classification | Viewport |
|----|--------|----------|--------|--------|----------------|---------|
| T11-01 | Playwright login() helper — selector type="email" no matchea MUI TextField | HIGH | operations (testing) | FIX | problema real | ALL |

**Closures verificados:**
- T11-01 (v14, EventsSummaryTab h-500 responsive) → **CONFIRMED CLOSED** — `h-[300px] lg:h-[500px]` aplicado
- T11-06 (v14, delete confirmation dialogs) → **CONFIRMED CLOSED** — `window.confirm()` en user y vehicle delete
- T11-07 (v14, /data-consistency role guard) → **CONFIRMED CLOSED** — `allowedRoles={['ADMIN']}` en route

**0 findings nuevos de layout / responsive / MUI+Tailwind / typography** basados en evidencia directa.

**Inferencias declaradas:**
- INFERENCIA: `/admin/mission-control` no aparece en `navCategories` de Navigation.tsx — Cross-ref T9
- INFERENCIA: Empty/error states en `/vehicles`, `/geofences`, `/reports` no verificados en runtime
- INFERENCIA: `window.confirm()` en deletes funciona pero no es consistente con el MUI Dialog del resto de la app

---

## RISK Register — Actualizaciones

| ID | Estado anterior | Cambio |
|----|----------------|--------|
| RISK-09 | Active — 0 real E2E tests | **AGRAVADO**: Los 16 tests que requieren auth siguen CIEGOS por el selector incorrecto del helper `login()`. El spec existe pero no ejecuta. La corrección de T11-01 (1-2 horas) es prerequisito para que RISK-09 pueda mitigarse. |

---

## Cross-refs para otros agentes

- **T6:** `Header.tsx` es dead code. Si se elimina, el issue de fechas hardcodeadas desaparece.
- **T9 (Functional Completeness):** Verificar si `/admin/mission-control` existe como ruta activa o fue consolidada — no aparece en la navegación de ADMIN.
- **T5 (Testing & CI):** El fix de T11-01 (`inputProps: { type: 'email', name: 'email' }` en Login.tsx + configuración de credenciales en `.env.test`) es el prerequisito para que RISK-09 baje de criticidad. Sin esto, el `product-audit.spec.ts` es structurally broken.

---

*T11 — Product Experience — v15-KARPATHY — 2026-04-17*


---

## IV. Consolidated Product Risks

- **Math.random en 3 endpoints operativos** (T2-09 + T4-02 + T10-NEW-03 triangulados) → datos inventados a flotas de emergencia
- **ObservabilityPage fallback con mocks** (T9-02) → admin toma decisiones con CPU/memoria ficticios
- **handleSaveVehicle → updateUser** (T9-01) → edit roto silencioso, feature nueva
- **exportHeatmapPDF text/PDF mismatch** (T2-12) → usuario descarga archivo corrupto
- **Playwright login selector MUI** (T11-01) → 16 tests E2E ciegos, RISK-09 activo
