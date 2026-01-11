# Arquitectura Unificada de Páginas del Dashboard

**Fecha:** Diciembre 2025  
**Versión:** 2.0  
**Estado:** Implementado

---

## Objetivo

Todas las páginas del dashboard (Panel de Control, Puntos Negros, Velocidad, Sesiones y Recorridos) ahora siguen la misma arquitectura unificada, usando hooks centralizados con React Query para carga de datos, cache y manejo de estados.

---

## Arquitectura Unificada

### Diagrama de Flujo

```mermaid
graph TD
    A[Componente de Página] --> B[useGlobalFilters]
    A --> C[Hook Unificado Específico]
    B --> D[Filtros Globales]
    C --> E[React Query]
    E --> F[API Service]
    F --> G[Backend con Cache]
    C --> H[Transformaciones Centralizadas]
    H --> I[Datos Normalizados]
    I --> A
    
    style A fill:#e1f5ff
    style C fill:#c8e6c9
    style E fill:#fff9c4
    style H fill:#f3e5f5
```

### Flujo de Datos Unificado

1. **Componente** usa `useGlobalFilters()` para obtener filtros
2. **Componente** usa hook específico (`useKPIsData`, `useBlackSpotsData`, `useSpeedData`, `useSessionsData`)
3. **Hook unificado** construye parámetros desde `getApiQuery()` y `additionalParams`
4. **React Query** maneja cache, loading, error y refetch automáticamente
5. **Transformaciones** se aplican usando funciones centralizadas de `kpiTransformers.ts`
6. **Componente** recibe datos normalizados y listos para renderizar

---

## Hooks Unificados

### 1. `useKPIsData`

**Ubicación:** `frontend/src/hooks/useUnifiedDataLoader.ts`

**Uso:**
```typescript
const { data: kpisData, isLoading, error } = useKPIsData({
    enabled: !!user?.organizationId
});
```

**Retorna:**
- `data`: `KPIData` con `states`, `activity`, `stability`, `quality`
- `isLoading`: boolean
- `error`: Error | null
- `refetch`: función para recargar

**Cache:** 60 segundos (1 minuto)

**Usado en:**
- `KPIsTab.tsx`
- `NewExecutiveKPIDashboard.tsx`
- `KPIDocumentationTab.tsx`
- `useDashboardExport.ts`

### 2. `useBlackSpotsData`

**Ubicación:** `frontend/src/hooks/useUnifiedDataLoader.ts`

**Uso:**
```typescript
const {
    clusters,
    ranking,
    statistics,
    apiTotals,
    isLoading,
    error
} = useBlackSpotsData({
    enabled: !!user?.organizationId,
    additionalParams: {
        severity: 'all',
        minFrequency: '2',
        rotativoOn: 'all',
        clusterRadius: '30',
        mode: 'cluster'
    }
});
```

**Retorna:**
- `clusters`: Array de clusters de puntos negros
- `ranking`: Array de ranking de zonas críticas
- `statistics`: Estadísticas agregadas del backend
- `apiTotals`: Totales de eventos y clusters
- `isLoading`: boolean
- `error`: Error | null

**Cache:** 120 segundos (2 minutos)

**Usado en:**
- `BlackSpotsTab.tsx`
- `useDashboardMaps.ts`

**Endpoints:**
- `/api/hotspots/critical-points` (clusters)
- `/api/hotspots/ranking` (ranking)

### 3. `useSpeedData`

**Ubicación:** `frontend/src/hooks/useUnifiedDataLoader.ts`

**Uso:**
```typescript
const {
    violations,
    criticalZones,
    stats,
    summary,
    isLoading,
    error
} = useSpeedData({
    enabled: !!user?.organizationId,
    additionalParams: {
        rotativoOn: 'all',
        violationType: 'all',
        roadType: 'all'
    }
});
```

**Retorna:**
- `violations`: Array de violaciones de velocidad (normalizadas)
- `criticalZones`: Array de zonas críticas
- `stats`: Estadísticas del backend
- `summary`: Resumen del backend
- `isLoading`: boolean
- `error`: Error | null

**Cache:** 120 segundos (2 minutos)

**Usado en:**
- `SpeedAnalysisTab.tsx`
- `useDashboardMaps.ts`

**Endpoints:**
- `/api/speed/violations` (violaciones)
- `/api/speed/critical-zones` (zonas críticas)

### 4. `useSessionsData`

**Ubicación:** `frontend/src/hooks/useUnifiedDataLoader.ts`

**Uso:**
```typescript
const {
    data: sessions,
    pagination,
    hasMore,
    isLoading,
    error
} = useSessionsData({
    page: 1,
    limit: 50,
    enabled: !!user?.organizationId
});
```

**Retorna:**
- `data`: Array de sesiones (paginado)
- `pagination`: Objeto con información de paginación
- `hasMore`: boolean - indica si hay más páginas
- `isLoading`: boolean
- `error`: Error | null

**Cache:** 60 segundos (1 minuto)

**Usado en:**
- `SessionsAndRoutesView.tsx`

**Endpoints:**
- `/api/telemetry-v2/sessions` (con paginación)

### 5. `useTimeDistribution`

**Ubicación:** `frontend/src/hooks/useUnifiedDataLoader.ts`

**Uso:**
```typescript
const { timeDistribution } = useTimeDistribution({
    enabled: !!user?.organizationId
});
```

**Retorna:**
- `timeDistribution`: Array de distribución temporal por día
- `isLoading`: boolean
- `error`: Error | null

**Cache:** 60 segundos (1 minuto)

**Usado en:**
- `KPIsTab.tsx`

**Endpoints:**
- `/api/operational-keys/estados-summary`

---

## Transformaciones Centralizadas

### Archivo: `frontend/src/utils/kpiTransformers.ts`

**Funciones disponibles:**
- `normalizeBackendViolations` - Normaliza violaciones de velocidad
- `transformKPIDataToCompleteSummary` - Transforma KPIData a CompleteSummary
- `transformOperationalKeys` - Transforma claves operacionales
- `transformActivity` - Extrae métricas de actividad
- `transformStability` - Extrae métricas de estabilidad
- `transformQuality` - Extrae métricas de calidad
- `createGetStateDuration` - Crea función getStateDuration

**Uso:**
```typescript
import { normalizeBackendViolations } from '../../utils/kpiTransformers';

const normalizedViolations = useMemo(() => {
    return normalizeBackendViolations(violationsData);
}, [violationsData]);
```

---

## Filtros Globales

### Hook: `useGlobalFilters`

**Ubicación:** `frontend/src/hooks/useGlobalFilters.ts`

**Proporciona:**
- `filters`: Objeto con todos los filtros actuales
- `vehicles`: Lista de vehículos disponibles
- `updateFilters`: Función para actualizar filtros
- `getApiQuery`: Función para obtener parámetros API estandarizados

**Filtros incluidos:**
- `vehicles`: Array de IDs de vehículos seleccionados
- `dateRange`: `{ start: string, end: string }`
- `rotativo`: 'all' | 'on' | 'off'
- `severity`: Array de severidades
- `roadType`: Array de tipos de vía
- `clave`: Array de claves operacionales

**Uso:**
```typescript
const { filters, updateFilters, getApiQuery } = useGlobalFilters();

// Los hooks unificados usan getApiQuery() automáticamente
// Para filtros específicos de página, usar additionalParams
```

---

## Patrón de Implementación

### Estructura Estándar de Componente

```typescript
export const MyTab: React.FC = () => {
    const { user } = useAuth();
    const { filters, getApiQuery } = useGlobalFilters();

    // 1. Usar hook unificado
    const {
        data,
        isLoading,
        error
    } = useMyDataHook({
        enabled: !!user?.organizationId,
        additionalParams: {
            // Filtros específicos de la página
        }
    });

    // 2. Transformar datos si es necesario
    const transformedData = useMemo(() => {
        if (!data) return null;
        return transformData(data);
    }, [data]);

    // 3. Renderizar con estados de React Query
    if (isLoading) return <LoadingSpinner />;
    if (error) return <ErrorMessage error={error} />;
    
    return <MyComponent data={transformedData} />;
};
```

### Reglas de Implementación

1. **NUNCA usar `apiService.get` directamente** - usar hooks unificados
2. **NUNCA usar `useState` para loading/error** - usar estados de React Query
3. **NUNCA duplicar filtros** - usar `useGlobalFilters` exclusivamente
4. **SIEMPRE usar transformaciones centralizadas** - de `kpiTransformers.ts`
5. **SIEMPRE usar cache de React Query** - configurar `staleTime` apropiado

---

## Cache Strategy

### Frontend (React Query)

| Tipo de Datos | staleTime | gcTime | Razón |
|---------------|-----------|--------|-------|
| KPIs | 60s | 5min | Cambian frecuentemente |
| Puntos Negros | 120s | 5min | Más estables |
| Velocidad | 120s | 5min | Más estables |
| Sesiones | 60s | 5min | Cambian frecuentemente |
| Time Distribution | 60s | 5min | Cambia frecuentemente |

### Backend (unifiedCacheMiddleware)

| Endpoint | TTL | Razón |
|----------|-----|-------|
| `/api/kpis/*` | 60s | Datos cambian frecuentemente |
| `/api/hotspots/*` | 120s | Más estables |
| `/api/speed/*` | 120s | Más estables |
| `/api/telemetry-v2/sessions` | 60s | Cambian frecuentemente |
| `/api/operational-keys/*` | 60s | Cambian frecuentemente |

---

## Manejo de Errores

### Patrón Estándar

```typescript
const { data, isLoading, error } = useMyDataHook();

if (isLoading) {
    return <LoadingSpinner />;
}

if (error) {
    return (
        <Alert severity="error" action={
            <Button onClick={() => refetch()}>Reintentar</Button>
        }>
            {error instanceof Error ? error.message : 'Error desconocido'}
        </Alert>
    );
}

// Renderizar datos
```

---

## Mejoras de Rendimiento

### Antes de Unificación

- ❌ Cada página tenía su propia lógica de carga
- ❌ Sin cache consistente
- ❌ Múltiples llamadas API duplicadas
- ❌ Estados manuales de loading/error
- ❌ Sin paginación en Sesiones

### Después de Unificación

- ✅ Lógica de carga centralizada
- ✅ Cache consistente con React Query
- ✅ Llamadas API optimizadas (paralelas donde es posible)
- ✅ Estados automáticos de loading/error
- ✅ Paginación implementada en Sesiones
- ✅ Debounce automático
- ✅ Invalidación de cache inteligente

---

## Guía de Migración

### Para Migrar un Componente Existente

1. **Identificar llamadas API directas**
   ```typescript
   // ❌ ANTES
   const response = await apiService.get('/api/endpoint');
   ```

2. **Crear o usar hook unificado**
   ```typescript
   // ✅ DESPUÉS
   const { data } = useMyDataHook();
   ```

3. **Eliminar estados manuales**
   ```typescript
   // ❌ ANTES
   const [loading, setLoading] = useState(true);
   const [error, setError] = useState(null);
   const [data, setData] = useState([]);
   
   // ✅ DESPUÉS
   const { data, isLoading, error } = useMyDataHook();
   ```

4. **Eliminar callbacks de carga**
   ```typescript
   // ❌ ANTES
   const loadData = useCallback(async () => {
       setLoading(true);
       try {
           const response = await apiService.get('/api/endpoint');
           setData(response.data);
       } catch (err) {
           setError(err);
       } finally {
           setLoading(false);
       }
   }, [deps]);
   
   useEffect(() => {
       loadData();
   }, [loadData]);
   
   // ✅ DESPUÉS
   // React Query maneja todo automáticamente
   const { data, isLoading, error } = useMyDataHook();
   ```

5. **Usar transformaciones centralizadas**
   ```typescript
   // ❌ ANTES
   const normalized = data.map(item => ({
       ...item,
       type: item.type === 'moderado' ? 'moderada' : item.type
   }));
   
   // ✅ DESPUÉS
   import { normalizeBackendViolations } from '../../utils/kpiTransformers';
   const normalized = normalizeBackendViolations(data);
   ```

---

## Checklist de Verificación

Al crear o migrar un componente, verificar:

- [ ] ¿Usa hook unificado en lugar de `apiService.get` directo?
- [ ] ¿Usa `isLoading` y `error` de React Query en lugar de estados manuales?
- [ ] ¿Usa `useGlobalFilters` para filtros?
- [ ] ¿Usa transformaciones centralizadas?
- [ ] ¿Tiene cache configurado apropiadamente?
- [ ] ¿Maneja errores de forma consistente?
- [ ] ¿No tiene estados duplicados con filtros globales?

---

## Ejemplos de Uso

### Ejemplo 1: Página Simple con KPIs

```typescript
export const MyKPIsPage: React.FC = () => {
    const { user } = useAuth();
    const { filters } = useGlobalFilters();
    
    const { data: kpisData, isLoading, error } = useKPIsData({
        enabled: !!user?.organizationId
    });
    
    if (isLoading) return <LoadingSpinner />;
    if (error) return <ErrorMessage error={error} />;
    
    return <KPIsDisplay data={kpisData} />;
};
```

### Ejemplo 2: Página con Filtros Locales

```typescript
export const MyFilteredPage: React.FC = () => {
    const { user } = useAuth();
    const { filters } = useGlobalFilters();
    
    // Filtros locales específicos de la página
    const [localFilter, setLocalFilter] = useState('all');
    
    const { data, isLoading } = useMyDataHook({
        enabled: !!user?.organizationId,
        additionalParams: {
            localFilter // Se combina con filtros globales
        }
    });
    
    return <MyComponent data={data} />;
};
```

### Ejemplo 3: Página con Paginación

```typescript
export const MyPaginatedPage: React.FC = () => {
    const { user } = useAuth();
    const [page, setPage] = useState(1);
    
    const { data, pagination, hasMore, isLoading } = useSessionsData({
        page,
        limit: 50,
        enabled: !!user?.organizationId
    });
    
    return (
        <>
            <DataList data={data} />
            <Pagination 
                page={page} 
                onChange={setPage}
                hasMore={hasMore}
            />
        </>
    );
};
```

---

## Beneficios de la Arquitectura Unificada

1. **Consistencia**: Todas las páginas funcionan igual
2. **Mantenibilidad**: Cambios en un lugar afectan a todas las páginas
3. **Rendimiento**: Cache inteligente reduce llamadas API
4. **UX**: Loading y errores manejados consistentemente
5. **Desarrollo**: Patrón claro para nuevos componentes
6. **Testing**: Más fácil de testear con hooks centralizados

---

## Próximos Pasos

1. Migrar llamadas API secundarias de Sesiones (opcional)
2. Añadir más hooks unificados según necesidad
3. Optimizar cache TTLs basado en uso real
4. Añadir métricas de rendimiento
5. Documentar patrones avanzados

