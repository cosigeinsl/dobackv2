# Análisis Detallado de Páginas del Dashboard

**Fecha:** Diciembre 2025  
**Versión:** 1.0  
**Estado:** Análisis Completo

---

## Objetivo

Análisis exhaustivo de las 4 páginas principales del dashboard para identificar todas las inconsistencias en flujos de datos, filtros, cache, transformaciones, estados y manejo de errores.

---

## 1. Panel de Control (KPIsTab)

**Archivo:** `frontend/src/components/Dashboard/ExecutiveDashboard/tabs/KPIsTab.tsx`

### 1.1 Flujo de Carga de Datos

**Estado:** ✅ Parcialmente Unificado

- ✅ Usa `useKPIsData` del sistema unificado
- ❌ Tiene llamada directa a `apiService.get` para `/api/operational-keys/estados-summary` (línea 452)
- ❌ Usa `useState` y `useEffect` para cargar `timeDistribution` manualmente (líneas 412, 426-468)

**Problemas identificados:**
1. **Llamada API directa:** `fetchTimeDistribution` usa `apiService.get` directamente en lugar de un hook unificado
2. **Estado manual:** `timeDistribution` se carga con `useState` y `useEffect` en lugar de React Query
3. **Sin cache:** La llamada a `/api/operational-keys/estados-summary` no usa cache

### 1.2 Manejo de Filtros

**Estado:** ✅ Correcto

- ✅ Usa `useGlobalFilters` correctamente
- ✅ Los filtros se aplican automáticamente a través de `useKPIsData`
- ✅ No tiene filtros locales duplicados

### 1.3 Transformaciones de Datos

**Estado:** ✅ Parcialmente Centralizado

- ✅ Usa `normalizeStabilityMetrics` de `utils/normalizeKPIs`
- ✅ Usa funciones de formato locales (`formatNumber`, `formatKm`, `formatPercent`)
- ⚠️ Las funciones de formato podrían estar centralizadas

### 1.4 Estados de Carga/Error

**Estado:** ✅ Mayormente Correcto

- ✅ Usa `isLoading` y `error` de `useKPIsData` (React Query)
- ❌ Tiene estado local `timeDistribution` que no usa React Query
- ✅ Manejo de errores consistente con otras páginas

### 1.5 Cache

**Estado:** ⚠️ Parcial

- ✅ `useKPIsData` usa React Query con cache
- ❌ `fetchTimeDistribution` no usa cache (llamada directa)
- ⚠️ No se verifica si el endpoint `/api/operational-keys/estados-summary` tiene `unifiedCacheMiddleware`

### 1.6 Exportación PDF

**Estado:** ✅ Correcto

- ✅ Usa `usePDFExport` y `usePDFExportContext`
- ✅ Función `buildKPIsExportData` bien estructurada
- ✅ Captura de gráficas implementada

### Checklist Panel de Control

- [x] Usa `useKPIsData` exclusivamente (principal)
- [ ] No tiene lógica de carga manual (tiene `fetchTimeDistribution`)
- [x] Los filtros se aplican correctamente
- [x] Los estados de loading/error son consistentes (principal)
- [x] Las transformaciones están centralizadas (principal)

**Prioridad de correcciones:**
- **P1:** Migrar `fetchTimeDistribution` a hook unificado con React Query
- **P2:** Centralizar funciones de formato

---

## 2. Puntos Negros (BlackSpotsTab)

**Archivo:** `frontend/src/components/stability/BlackSpotsTab.tsx`

### 2.1 Flujo de Carga de Datos

**Estado:** ❌ No Unificado

- ❌ NO usa `useBlackSpotsData` del sistema unificado
- ❌ Usa `loadData` callback manual (líneas 188-384)
- ❌ Usa `apiService.get` directamente (2 llamadas: líneas 262, 265)
- ❌ Usa `useDebouncedValue` para debounce manual (línea 185)

**Problemas identificados:**
1. **No usa hooks unificados:** Debería usar `useBlackSpotsData` en lugar de `loadData`
2. **Llamadas API directas:** 2 llamadas a `apiService.get` para `/api/hotspots/critical-points` y `/api/hotspots/ranking`
3. **Debounce manual:** `useDebouncedValue` es innecesario, React Query maneja esto automáticamente
4. **Sin cache de React Query:** No aprovecha el cache de React Query

### 2.2 Manejo de Filtros

**Estado:** ⚠️ Parcialmente Correcto

- ✅ Usa `useGlobalFilters` para filtros globales
- ❌ Tiene filtros locales: `severityFilter`, `minFrequency`, `rotativoFilter`, `clusterRadius`, `individualMode`
- ⚠️ Los filtros locales se sincronizan manualmente con los globales

**Filtros locales encontrados:**
- `severityFilter`: 'all' | 'grave' | 'moderada' | 'leve'
- `minFrequency`: number (default: 2)
- `rotativoFilter`: 'all' | 'on' | 'off'
- `clusterRadius`: number (default: 30)
- `individualMode`: boolean

### 2.3 Estados

**Estado:** ❌ No Unificado

- ❌ Usa `useState` para `loading` (línea 140)
- ❌ Usa `useState` para `error` (línea 141)
- ❌ Usa `useState` para `clusters` (línea 129)
- ❌ Usa `useState` para `ranking` (línea 130)
- ❌ Usa `useState` para `rankingStatistics` (línea 132)
- ❌ Usa `useState` para `apiTotals` (línea 139)

**Debería usar:**
- `isLoading` de React Query
- `error` de React Query
- `data` de `useBlackSpotsData`

### 2.4 Cache

**Estado:** ❌ No Usa Cache de React Query

- ❌ No usa React Query, por lo tanto no tiene cache automático
- ⚠️ Los endpoints tienen `unifiedCacheMiddleware` en el backend, pero no se aprovecha el cache del frontend

### 2.5 Transformaciones

**Estado:** ✅ Correcto

- ✅ No tiene transformaciones complejas
- ✅ Los datos vienen del backend en el formato correcto

### Checklist Puntos Negros

- [ ] ¿Migrar a `useBlackSpotsData` completamente?
- [ ] ¿Eliminar lógica de carga manual?
- [ ] ¿Unificar filtros locales con globales?
- [ ] ¿Eliminar estados de loading/error manuales?
- [ ] ¿Usar cache de React Query?

**Prioridad de correcciones:**
- **P0:** Migrar a `useBlackSpotsData` completamente
- **P0:** Eliminar `loadData` callback
- **P1:** Eliminar estados manuales
- **P1:** Eliminar `useDebouncedValue`
- **P2:** Evaluar si filtros locales deben moverse a `useGlobalFilters`

---

## 3. Velocidad (SpeedAnalysisTab)

**Archivo:** `frontend/src/components/speed/SpeedAnalysisTab.tsx`

### 3.1 Flujo de Carga de Datos

**Estado:** ❌ No Unificado

- ❌ NO usa `useSpeedData` del sistema unificado
- ❌ Usa `loadData` callback manual (líneas 255-347)
- ❌ Usa `apiService.get` directamente (2 llamadas: líneas 284, 302)
- ❌ No usa React Query

**Problemas identificados:**
1. **No usa hooks unificados:** Debería usar `useSpeedData` en lugar de `loadData`
2. **Llamadas API directas:** 2 llamadas a `apiService.get` para `/api/speed/violations` y `/api/speed/critical-zones`
3. **Sin cache de React Query:** No aprovecha el cache de React Query

### 3.2 Manejo de Filtros

**Estado:** ⚠️ Parcialmente Correcto

- ✅ Usa `useGlobalFilters` para filtros globales
- ❌ Tiene filtros locales: `violationFilter`, `rotativoFilter`, `roadTypeFilter`
- ⚠️ Los filtros locales se sincronizan manualmente con los globales

**Filtros locales encontrados:**
- `violationFilter`: 'all' | 'grave' | 'moderada' | 'leve'
- `rotativoFilter`: 'all' | 'on' | 'off'
- `roadTypeFilter`: string (tipo de vía)

### 3.3 Estados

**Estado:** ❌ No Unificado

- ❌ Usa `useState` para `loading` (línea ~240)
- ❌ Usa `useState` para `error` (línea ~241)
- ❌ Usa `useState` para `violations` (línea ~238)
- ❌ Usa `useState` para `criticalZones` (línea ~239)
- ❌ Usa `useState` para `backendStats` (línea ~242)
- ❌ Usa `useState` para `backendSummary` (línea ~243)

**Debería usar:**
- `isLoading` de React Query
- `error` de React Query
- `data` de `useSpeedData`

### 3.4 Transformaciones

**Estado:** ❌ No Centralizado

- ❌ Tiene función `normalizeBackendViolations` local (línea ~120)
- ❌ Esta función debería estar en `kpiTransformers.ts`

**Función encontrada:**
```typescript
function normalizeBackendViolations(violations: BackendSpeedViolation[]): SpeedViolation[] {
    // Normalización local
}
```

### 3.5 Cache

**Estado:** ❌ No Usa Cache de React Query

- ❌ No usa React Query, por lo tanto no tiene cache automático
- ⚠️ Los endpoints tienen `unifiedCacheMiddleware` en el backend, pero no se aprovecha el cache del frontend

### Checklist Velocidad

- [ ] ¿Migrar a `useSpeedData` completamente?
- [ ] ¿Eliminar lógica de carga manual?
- [ ] ¿Unificar filtros locales con globales?
- [ ] ¿Eliminar estados de loading/error manuales?
- [ ] ¿Centralizar normalización de violaciones?

**Prioridad de correcciones:**
- **P0:** Migrar a `useSpeedData` completamente
- **P0:** Eliminar `loadData` callback
- **P0:** Mover `normalizeBackendViolations` a `kpiTransformers.ts`
- **P1:** Eliminar estados manuales
- **P2:** Evaluar si filtros locales deben moverse a `useGlobalFilters`

---

## 4. Sesiones y Recorridos (SessionsAndRoutesView)

**Archivo:** `frontend/src/components/sessions/SessionsAndRoutesView.tsx`

### 4.1 Flujo de Carga de Datos

**Estado:** ❌ No Unificado

- ❌ NO usa `useSessionsData` del sistema unificado (paginado)
- ❌ Usa `useAllSessions` que carga TODAS las sesiones sin paginación (línea 182)
- ❌ Tiene 11 llamadas directas a `apiService.get` en diferentes funciones
- ❌ No usa React Query para la mayoría de las llamadas

**Llamadas API directas encontradas:**
1. `/api/sessions/ranking` (línea 241)
2. `/api/speed/violations` (línea 474)
3. `/api/speed/critical-zones` (línea 498)
4. `/api/sessions/events-summary` (línea 607)
5. `/api/session-route/:id` (línea 980)
6. `/api/sessions/timeline` (línea 1173)
7. `/api/sessions/daily-report` (línea 1696)
8. `/api/session-route/:id` (línea 2008)
9. `/api/sessions/daily-report` (línea 2124)
10. Y más...

**Problemas identificados:**
1. **No usa hooks unificados:** Debería usar `useSessionsData` con paginación
2. **Carga todas las sesiones:** `useAllSessions` carga todo sin límite, puede ser muy lento
3. **Múltiples llamadas API directas:** 11+ llamadas a `apiService.get`
4. **Sin paginación:** No implementa paginación para sesiones
5. **Sin cache:** La mayoría de las llamadas no usan React Query

### 4.2 Manejo de Filtros

**Estado:** ❌ Duplicación de Estados

- ✅ Usa `useGlobalFilters` para filtros globales
- ❌ Tiene estados locales duplicados: `selectedVehicleId`, `selectedDay` (líneas 108, 130)
- ❌ Tiene `useEffect` para sincronizar filtros globales con locales (líneas 158-177)

**Estados locales duplicados:**
- `selectedVehicleId`: string (duplica `filters.vehicles[0]`)
- `selectedDay`: string (duplica `filters.dateRange?.start`)

**Sincronización manual:**
```typescript
useEffect(() => {
    if (filters.vehicles && filters.vehicles.length > 0) {
        const firstVehicleId = filters.vehicles[0];
        if (firstVehicleId !== selectedVehicleId) {
            setSelectedVehicleId(firstVehicleId);
        }
    }
}, [filters.vehicles, selectedVehicleId]);
```

### 4.3 Estados

**Estado:** ❌ Muy Desorganizado

- ❌ Tiene 15+ estados locales diferentes
- ❌ Estados de loading separados para cada operación
- ❌ Estados de error separados para cada operación

**Estados encontrados:**
- `sessions`, `selectedSession`, `selectedVehicleId`, `selectedSessionId`
- `routeData`, `loadingRoute`
- `timelineData`, `loadingTimeline`
- `selectedDay`, `calendarDate`
- `dailySummaries`, `dailyMissions`, `loadingDailyReport`, `dailyReportError`
- `ranking`, `loadingRanking`
- `mapEvents`, `mapEventsLoading`, `mapEventsError`
- Y más...

### 4.4 Paginación

**Estado:** ❌ No Implementada

- ❌ `useAllSessions` carga todas las sesiones sin límite
- ❌ No hay controles de paginación
- ❌ Puede causar problemas de rendimiento con muchas sesiones

**Debería usar:**
- `useSessionsData` con `page` y `limit`
- Controles de paginación en la UI

### 4.5 Cache

**Estado:** ❌ No Usa Cache Consistente

- ⚠️ `useAllSessions` usa React Query pero con `staleTime` de 5 minutos
- ❌ Las otras 11 llamadas API no usan React Query
- ❌ No hay cache para la mayoría de las operaciones

### Checklist Sesiones

- [ ] ¿Migrar a `useSessionsData` con paginación?
- [ ] ¿Eliminar estados locales duplicados?
- [ ] ¿Eliminar sincronización manual de filtros?
- [ ] ¿Unificar todas las llamadas API en hooks?
- [ ] ¿Usar cache de React Query?

**Prioridad de correcciones:**
- **P0:** Migrar a `useSessionsData` con paginación
- **P0:** Eliminar estados `selectedVehicleId` y `selectedDay`
- **P0:** Eliminar `useEffect` de sincronización
- **P1:** Migrar todas las llamadas API a hooks con React Query
- **P1:** Implementar paginación en la UI

---

## Resumen de Inconsistencias

### Por Tipo de Problema

| Problema | Panel Control | Puntos Negros | Velocidad | Sesiones |
|----------|--------------|---------------|-----------|----------|
| No usa hooks unificados | ⚠️ Parcial | ❌ No | ❌ No | ❌ No |
| Llamadas API directas | 1 | 2 | 2 | 11+ |
| Estados manuales | 1 | 6 | 6 | 15+ |
| Filtros locales | 0 | 5 | 3 | 2 (duplicados) |
| Sin cache React Query | 1 función | Todo | Todo | Mayoría |
| Transformaciones no centralizadas | 0 | 0 | 1 | 0 |
| Sin paginación | N/A | N/A | N/A | ❌ |

### Por Prioridad

**P0 (Crítico):**
- Migrar Puntos Negros a `useBlackSpotsData`
- Migrar Velocidad a `useSpeedData`
- Migrar Sesiones a `useSessionsData` con paginación
- Eliminar estados duplicados en Sesiones
- Mover `normalizeBackendViolations` a `kpiTransformers.ts`

**P1 (Alto):**
- Eliminar `loadData` callbacks
- Eliminar estados manuales de loading/error
- Migrar `fetchTimeDistribution` a hook unificado
- Migrar todas las llamadas API de Sesiones a hooks

**P2 (Medio):**
- Evaluar si filtros locales deben moverse a `useGlobalFilters`
- Centralizar funciones de formato

---

## Próximos Pasos

1. Crear matriz de comparación detallada
2. Implementar correcciones P0
3. Implementar correcciones P1
4. Implementar correcciones P2
5. Verificar consistencia
6. Documentar cambios

