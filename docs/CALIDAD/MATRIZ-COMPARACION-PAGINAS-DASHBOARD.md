# Matriz de Comparación de Páginas del Dashboard

**Fecha:** Diciembre 2025  
**Versión:** 1.0

---

## Matriz de Comparación

| Característica | Panel Control | Puntos Negros | Velocidad | Sesiones |
|----------------|---------------|--------------|-----------|----------|
| **Hook de datos usado** | `useKPIsData` ✅ | `loadData` callback ❌ | `loadData` callback ❌ | `useAllSessions` ⚠️ |
| **Hook unificado** | ✅ Sí | ❌ No | ❌ No | ⚠️ Parcial |
| **React Query** | ✅ Sí | ❌ No | ❌ No | ⚠️ Parcial |
| **Llamadas API directas** | 1 (`fetchTimeDistribution`) | 2 (`loadData`) | 2 (`loadData`) | 11+ (múltiples funciones) |
| **Estados de loading** | `isLoading` (React Query) ✅ | `loading` (useState) ❌ | `loading` (useState) ❌ | `sessionsLoading` (React Query) + múltiples `useState` ⚠️ |
| **Estados de error** | `error` (React Query) ✅ | `error` (useState) ❌ | `error` (useState) ❌ | Múltiples `useState` ❌ |
| **Estados de datos** | `kpisData` (React Query) ✅ | `clusters`, `ranking` (useState) ❌ | `violations`, `criticalZones` (useState) ❌ | `sessions` (React Query) + múltiples `useState` ⚠️ |
| **Filtros globales** | `useGlobalFilters` ✅ | `useGlobalFilters` ✅ | `useGlobalFilters` ✅ | `useGlobalFilters` ✅ |
| **Filtros locales** | 0 ✅ | 5 (`severityFilter`, `minFrequency`, `rotativoFilter`, `clusterRadius`, `individualMode`) ❌ | 3 (`violationFilter`, `rotativoFilter`, `roadTypeFilter`) ❌ | 2 (`selectedVehicleId`, `selectedDay`) - duplicados ❌ |
| **Sincronización filtros** | No necesaria ✅ | Manual ⚠️ | Manual ⚠️ | `useEffect` manual ❌ |
| **Cache Frontend (React Query)** | ✅ Sí | ❌ No | ❌ No | ⚠️ Parcial |
| **Cache Backend** | ⚠️ Parcial | ✅ Sí (`unifiedCacheMiddleware`) | ✅ Sí (`unifiedCacheMiddleware`) | ⚠️ Parcial |
| **Transformaciones** | `normalizeStabilityMetrics` (centralizada) ✅ | Ninguna ✅ | `normalizeBackendViolations` (local) ❌ | Ninguna ✅ |
| **Paginación** | N/A | N/A | N/A | ❌ No (carga todo) |
| **Debounce** | N/A | `useDebouncedValue` manual ❌ | N/A | N/A |
| **Manejo de errores** | Consistente ✅ | Básico ⚠️ | Mejorado ✅ | Básico ⚠️ |
| **Exportación PDF** | ✅ Implementada | ✅ Implementada | ✅ Implementada | ✅ Implementada |

---

## Análisis de Inconsistencias

### 1. Flujos de Datos

**Panel Control:**
- ✅ Usa `useKPIsData` (hook unificado)
- ⚠️ Tiene 1 llamada API directa para `timeDistribution`
- ✅ React Query para datos principales

**Puntos Negros:**
- ❌ NO usa `useBlackSpotsData` (hook unificado disponible)
- ❌ Usa `loadData` callback manual
- ❌ 2 llamadas API directas
- ❌ No usa React Query

**Velocidad:**
- ❌ NO usa `useSpeedData` (hook unificado disponible)
- ❌ Usa `loadData` callback manual
- ❌ 2 llamadas API directas
- ❌ No usa React Query

**Sesiones:**
- ⚠️ Usa `useAllSessions` (React Query pero sin paginación)
- ❌ NO usa `useSessionsData` (hook unificado con paginación)
- ❌ 11+ llamadas API directas
- ❌ Carga todas las sesiones sin límite

**Conclusión:** Solo Panel Control está parcialmente unificado. Las otras 3 páginas necesitan migración completa.

### 2. Filtros

**Panel Control:**
- ✅ Solo usa `useGlobalFilters`
- ✅ No tiene filtros locales
- ✅ No necesita sincronización

**Puntos Negros:**
- ✅ Usa `useGlobalFilters` para filtros globales
- ❌ Tiene 5 filtros locales específicos
- ⚠️ Los filtros locales se combinan con los globales manualmente

**Velocidad:**
- ✅ Usa `useGlobalFilters` para filtros globales
- ❌ Tiene 3 filtros locales específicos
- ⚠️ Los filtros locales se combinan con los globales manualmente

**Sesiones:**
- ✅ Usa `useGlobalFilters` para filtros globales
- ❌ Tiene 2 estados locales que duplican filtros globales
- ❌ Usa `useEffect` para sincronizar manualmente

**Conclusión:** Panel Control es el único completamente unificado. Las otras páginas tienen filtros locales que deberían evaluarse si deben moverse a `useGlobalFilters` o mantenerse como específicos de la página.

### 3. Estados

**Panel Control:**
- ✅ Usa `isLoading` y `error` de React Query
- ⚠️ Tiene 1 estado local para `timeDistribution`
- ✅ Estructura de datos consistente

**Puntos Negros:**
- ❌ Usa `useState` para `loading`, `error`, `clusters`, `ranking`
- ❌ 6 estados locales diferentes
- ❌ No aprovecha estados de React Query

**Velocidad:**
- ❌ Usa `useState` para `loading`, `error`, `violations`, `criticalZones`
- ❌ 6 estados locales diferentes
- ❌ No aprovecha estados de React Query

**Sesiones:**
- ⚠️ Usa React Query para `sessionsLoading`
- ❌ Tiene 15+ estados locales diferentes
- ❌ Múltiples estados de loading/error separados
- ❌ Estados duplicados con filtros globales

**Conclusión:** Panel Control es el más consistente. Las otras páginas tienen demasiados estados locales que deberían eliminarse.

### 4. Cache

**Panel Control:**
- ✅ React Query con cache para datos principales
- ❌ `fetchTimeDistribution` no usa cache
- ⚠️ No se verifica cache del backend para `timeDistribution`

**Puntos Negros:**
- ❌ No usa React Query, por lo tanto no tiene cache frontend
- ✅ Backend tiene `unifiedCacheMiddleware`
- ❌ No aprovecha cache del frontend

**Velocidad:**
- ❌ No usa React Query, por lo tanto no tiene cache frontend
- ✅ Backend tiene `unifiedCacheMiddleware`
- ❌ No aprovecha cache del frontend

**Sesiones:**
- ⚠️ `useAllSessions` usa React Query con cache
- ❌ Las otras 11+ llamadas API no usan React Query
- ⚠️ Cache inconsistente

**Conclusión:** Solo Panel Control aprovecha bien el cache. Las otras páginas no usan cache del frontend consistentemente.

### 5. Transformaciones

**Panel Control:**
- ✅ Usa `normalizeStabilityMetrics` (centralizada)
- ✅ Funciones de formato locales (podrían centralizarse)

**Puntos Negros:**
- ✅ No tiene transformaciones complejas
- ✅ Datos vienen del backend en formato correcto

**Velocidad:**
- ❌ Tiene `normalizeBackendViolations` local
- ❌ Debería estar en `kpiTransformers.ts`

**Sesiones:**
- ✅ No tiene transformaciones complejas
- ✅ Datos vienen del backend en formato correcto

**Conclusión:** Solo Velocidad tiene una transformación que debería centralizarse.

---

## Priorización de Correcciones

### P0 (Crítico - Hacer Inmediatamente)

1. **Migrar Puntos Negros a `useBlackSpotsData`**
   - Eliminar `loadData` callback
   - Eliminar estados manuales
   - Usar datos de `useBlackSpotsData`

2. **Migrar Velocidad a `useSpeedData`**
   - Eliminar `loadData` callback
   - Eliminar estados manuales
   - Mover `normalizeBackendViolations` a `kpiTransformers.ts`
   - Usar datos de `useSpeedData`

3. **Migrar Sesiones a `useSessionsData` con paginación**
   - Reemplazar `useAllSessions` con `useSessionsData`
   - Eliminar estados `selectedVehicleId` y `selectedDay`
   - Eliminar `useEffect` de sincronización
   - Implementar paginación en UI

### P1 (Alto - Hacer Pronto)

4. **Migrar `fetchTimeDistribution` en Panel Control**
   - Crear hook unificado o usar React Query directamente
   - Eliminar `useState` y `useEffect` manual

5. **Migrar todas las llamadas API de Sesiones a hooks**
   - Crear hooks para cada endpoint
   - Usar React Query para todas las llamadas

6. **Eliminar `useDebouncedValue` en Puntos Negros**
   - React Query maneja el debounce automáticamente

### P2 (Medio - Hacer Después)

7. **Evaluar filtros locales**
   - Decidir si filtros locales deben moverse a `useGlobalFilters`
   - O mantenerlos como específicos de página pero documentados

8. **Centralizar funciones de formato**
   - Mover funciones de formato a archivo compartido

---

## Métricas de Unificación

**Antes de correcciones:**
- Páginas usando hooks unificados: 1/4 (25%)
- Llamadas API directas: 16+
- Estados manuales: 28+
- Filtros locales: 10
- Transformaciones no centralizadas: 1

**Después de correcciones (objetivo):**
- Páginas usando hooks unificados: 4/4 (100%)
- Llamadas API directas: 0
- Estados manuales: 0 (solo específicos de UI)
- Filtros locales: Solo los necesarios (documentados)
- Transformaciones no centralizadas: 0

---

## Plan de Acción

1. ✅ Análisis detallado completado
2. ✅ Matriz de comparación creada
3. ⏳ Implementar correcciones P0
4. ⏳ Implementar correcciones P1
5. ⏳ Implementar correcciones P2
6. ⏳ Verificar consistencia
7. ⏳ Documentar cambios

