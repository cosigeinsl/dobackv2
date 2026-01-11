# Guía de Migración al Sistema Unificado

**Fecha:** Diciembre 2025  
**Versión:** 1.0

---

## Objetivo

Esta guía explica cómo migrar componentes existentes al sistema unificado de carga de datos.

---

## Pasos de Migración

### Paso 1: Identificar el Tipo de Datos

Determina qué tipo de datos carga tu componente:
- **KPIs**: Usar `useKPIsData`
- **Puntos Negros**: Usar `useBlackSpotsData`
- **Velocidad**: Usar `useSpeedData`
- **Sesiones**: Usar `useSessionsData`
- **Otros**: Crear nuevo hook en `useUnifiedDataLoader.ts`

### Paso 2: Reemplazar Hook o Llamada API

#### Antes (usando hook antiguo):
```typescript
import { useKPIs } from '../../hooks/useKPIs';

const { kpis, loading, error } = useKPIs();
```

#### Después (usando hook unificado):
```typescript
import { useKPIsData } from '../../hooks/useUnifiedDataLoader';

const { data: kpisData, isLoading: loading, error } = useKPIsData({
    enabled: !!user?.organizationId
});

const kpis = kpisData; // Ya está en formato CompleteSummary
```

### Paso 3: Actualizar Referencias a Datos

Si el componente espera un formato específico, usar funciones de transformación:

```typescript
import { transformKPIDataToCompleteSummary } from '../../utils/kpiTransformers';

const kpis = useMemo(() => {
    if (!kpisData) return null;
    return transformKPIDataToCompleteSummary(kpisData);
}, [kpisData]);
```

### Paso 4: Eliminar Lógica de Carga Manual

Eliminar:
- Estados de loading manuales
- Funciones `loadData`, `fetchData`
- `useEffect` que cargan datos
- Manejo manual de errores

React Query maneja todo automáticamente.

### Paso 5: Actualizar Manejo de Errores

#### Antes:
```typescript
if (error) {
    setError(error);
    // ...
}
```

#### Después:
```typescript
const error = queryError 
    ? (queryError instanceof Error ? queryError.message : 'Error desconocido')
    : null;
```

---

## Ejemplos de Migración

### Ejemplo 1: Migrar Componente con KPIs

**Antes:**
```typescript
const { kpis, loading, error, reload } = useKPIs();
const states = kpis?.states;
const activity = kpis?.activity;
```

**Después:**
```typescript
const { data: kpisData, isLoading: loading, error, refetch: reload } = useKPIsData();
const states = kpisData?.states;
const activity = kpisData?.activity;
```

### Ejemplo 2: Migrar Componente con Fetch Directo

**Antes:**
```typescript
const [data, setData] = useState(null);
const [loading, setLoading] = useState(false);

useEffect(() => {
    const loadData = async () => {
        setLoading(true);
        const response = await fetch('/api/endpoint');
        const json = await response.json();
        setData(json.data);
        setLoading(false);
    };
    loadData();
}, []);
```

**Después:**
```typescript
import { useQuery } from '@tanstack/react-query';
import { apiService } from '../services/api';

const { data, isLoading: loading } = useQuery({
    queryKey: ['endpoint', filters],
    queryFn: async () => {
        const response = await apiService.get('/api/endpoint');
        return response.data;
    },
    staleTime: 60 * 1000
});
```

### Ejemplo 3: Migrar con Paginación

**Antes:**
```typescript
const [sessions, setSessions] = useState([]);
const [page, setPage] = useState(1);

useEffect(() => {
    const loadSessions = async () => {
        const response = await apiService.get(`/api/sessions?page=${page}`);
        setSessions(response.data);
    };
    loadSessions();
}, [page]);
```

**Después:**
```typescript
import { useSessionsData } from '../../hooks/useUnifiedDataLoader';

const [page, setPage] = useState(1);
const { data: sessions, pagination, hasMore } = useSessionsData({
    page,
    limit: 50
});
```

---

## Checklist de Migración

- [ ] Identificar tipo de datos
- [ ] Reemplazar hook o llamada API
- [ ] Actualizar referencias a datos
- [ ] Eliminar lógica de carga manual
- [ ] Actualizar manejo de errores
- [ ] Probar que los datos se cargan correctamente
- [ ] Verificar que el cache funciona (headers X-Cache-Status)
- [ ] Verificar que los filtros globales se aplican
- [ ] Eliminar código no usado

---

## Troubleshooting

### Problema: Datos no se cargan

**Solución:**
- Verificar que `enabled` está configurado correctamente
- Verificar que `organizationId` está disponible
- Revisar logs del navegador para errores de API

### Problema: Cache no funciona

**Solución:**
- Verificar headers `X-Cache-Status` en respuesta
- Verificar que el endpoint usa `unifiedCacheMiddleware`
- Revisar logs del backend para cache hits/misses

### Problema: Filtros no se aplican

**Solución:**
- Verificar que el componente usa `useGlobalFilters`
- Verificar que `getApiQuery()` incluye los filtros correctos
- Revisar que los parámetros se envían correctamente al backend

---

## Recursos

- `frontend/src/services/unifiedDataService.ts` - Servicio unificado
- `frontend/src/hooks/useUnifiedDataLoader.ts` - Hooks React Query
- `frontend/src/utils/kpiTransformers.ts` - Funciones de transformación
- `backend/src/middleware/optimization.ts` - Middleware de cache

