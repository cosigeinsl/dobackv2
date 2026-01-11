# 🚨 Plan de Acción - Correcciones Críticas Post-Análisis

**Fecha:** Diciembre 2025  
**Prioridad:** CRÍTICA  
**Tiempo Estimado:** 1-2 semanas

---

## 📊 RESUMEN EJECUTIVO

Tras el análisis profundo, se identificaron **6 problemas críticos** que impiden alcanzar los objetivos de unificación:

1. **KPIsTab no usa sistema unificado** → Sin cache, sin normalización
2. **NewExecutiveKPIDashboard usa hook antiguo** → Duplicación de lógica
3. **Endpoints críticos sin cache** → Rendimiento subóptimo
4. **UnifiedTelemetria sin paginación** → Carga excesiva de datos
5. **UnifiedAI con fetch directo** → Sin cache, sin manejo de errores
6. **useDashboardMaps sin hooks unificados** → Duplicación

---

## 🎯 OBJETIVOS

- ✅ 100% de componentes críticos usando sistema unificado
- ✅ 90% de endpoints con cache unificado
- ✅ Cache hit rate >70%
- ✅ Eliminación de código duplicado

---

## 📋 TAREAS DETALLADAS

### TAREA 1: Migrar KPIsTab a useKPIsData

**Archivo:** `frontend/src/components/Dashboard/ExecutiveDashboard/tabs/KPIsTab.tsx`

**Cambios Requeridos:**

```typescript
// ❌ ELIMINAR
import { useKPIs } from '../../../../hooks/useKPIs';
const { kpis, loading, error } = useKPIs();

// ✅ AGREGAR
import { useKPIsData } from '../../../../hooks/useUnifiedDataLoader';
const { 
    data: kpis, 
    isLoading: loading, 
    error,
    refetch 
} = useKPIsData({
    enabled: !!user?.organizationId,
    onSuccess: (data) => {
        logger.info('KPIs loaded via unified system', data);
    }
});
```

**Adaptaciones Necesarias:**
- Transformar `kpis` del formato unificado al formato esperado por el componente
- Verificar que todas las propiedades usadas existan en el nuevo formato
- Mantener compatibilidad con componentes hijos

**Tests:**
- Verificar que KPIs se muestran correctamente
- Verificar que cache funciona
- Verificar que filtros globales se aplican

**Tiempo:** 2-3 horas  
**Prioridad:** 🔴 CRÍTICA

---

### TAREA 2: Migrar NewExecutiveKPIDashboard

**Archivo:** `frontend/src/components/kpi/NewExecutiveKPIDashboard.tsx`

**Cambios Requeridos:**

```typescript
// ❌ ELIMINAR
const {
    getStateDuration,
    states,
    activity,
    stability,
    quality
} = useKPIs();

// ✅ AGREGAR
import { useKPIsData } from '../../hooks/useUnifiedDataLoader';

const { data: kpisData, isLoading } = useKPIsData();

// Transformar datos
const states = useMemo(() => {
    if (!kpisData) return null;
    // Transformar kpisData.operationalKeys a formato states
    return transformOperationalKeys(kpisData.operationalKeys);
}, [kpisData]);

const activity = useMemo(() => {
    if (!kpisData) return null;
    return {
        totalKilometers: kpisData.totalKilometers,
        activeVehicles: kpisData.activeVehicles,
        // ... más transformaciones
    };
}, [kpisData]);
```

**Adaptaciones Necesarias:**
- Crear funciones de transformación de datos
- Mantener compatibilidad con TV Wall
- Verificar que todos los cálculos derivados funcionan

**Tests:**
- Verificar TV Wall muestra datos correctos
- Verificar cálculos de estados
- Verificar que cache mejora rendimiento

**Tiempo:** 3-4 horas  
**Prioridad:** 🔴 CRÍTICA

---

### TAREA 3: Aplicar Cache Unificado a Endpoints Críticos

**Archivos:**
- `backend/src/routes/kpiCalculation.ts`
- `backend/src/routes/hotspots.ts`
- `backend/src/routes/speedAnalysis.ts`
- `backend/src/routes/telemetry-v2.ts`

**Cambios Requeridos:**

```typescript
// ❌ ELIMINAR (si existe)
import { dashboardCacheMiddleware } from '../middleware/optimization';
router.get('/summary', dashboardCacheMiddleware, handler);

// ✅ AGREGAR
import { unifiedCacheMiddleware } from '../middleware/optimization';
router.get('/summary', unifiedCacheMiddleware, handler);
```

**Endpoints a Migrar:**

1. **KPIs:**
   - `GET /api/kpis/summary` → `unifiedCacheMiddleware`
   - `GET /api/kpis/calculate` → `unifiedCacheMiddleware`

2. **Hotspots:**
   - `GET /api/hotspots/critical-points` → `unifiedCacheMiddleware`
   - `GET /api/hotspots/ranking` → `unifiedCacheMiddleware`

3. **Speed:**
   - `GET /api/speed/violations` → `unifiedCacheMiddleware`
   - `GET /api/speed/critical-zones` → `unifiedCacheMiddleware`

4. **Telemetry:**
   - `GET /api/telemetry-v2/sessions` → `unifiedCacheMiddleware`
   - `GET /api/telemetry-v2/sessions/daily-summary` → `unifiedCacheMiddleware`

**Tests:**
- Verificar headers X-Cache-Status
- Verificar TTL correcto
- Verificar invalidación funciona

**Tiempo:** 2 horas  
**Prioridad:** 🔴 CRÍTICA

---

### TAREA 4: Migrar UnifiedTelemetria a Paginación

**Archivo:** `frontend/src/pages/UnifiedTelemetria.tsx`

**Cambios Requeridos:**

```typescript
// ❌ ELIMINAR
const { useSessions } = useTelemetryData();
const { data: sessions = [] } = useSessions({
    vehicleId: selectedVehicle,
    from: dateRange.from,
    to: dateRange.to
});

// ✅ AGREGAR
import { useSessionsData } from '../hooks/useUnifiedDataLoader';

const [page, setPage] = useState(1);
const limit = 50;

const { 
    data: sessionsData, 
    isLoading: loadingSessions,
    meta 
} = useSessionsData({
    page,
    limit,
    additionalParams: {
        vehicleId: selectedVehicle,
        startDate: dateRange.from,
        endDate: dateRange.to
    }
});

const sessions = sessionsData?.sessions || [];
const hasMore = sessionsData?.pagination?.hasMore || false;
```

**Adaptaciones Necesarias:**
- Agregar controles de paginación en UI
- Manejar estado de carga
- Implementar "cargar más" o paginación numérica

**Tests:**
- Verificar que solo carga 50 sesiones inicialmente
- Verificar que paginación funciona
- Verificar que cache funciona

**Tiempo:** 4-5 horas  
**Prioridad:** 🟡 ALTA

---

### TAREA 5: Migrar UnifiedAI a apiService

**Archivo:** `frontend/src/pages/UnifiedAI.tsx`

**Cambios Requeridos:**

```typescript
// ❌ ELIMINAR
const explanationsRes = await fetch(`${AI_ENDPOINTS.EXPLANATIONS}?days=30`, {
    headers: {
        'Authorization': `Bearer ${localStorage.getItem('token')}`
    }
});

// ✅ AGREGAR
import { apiService } from '../services/api';
import { useQuery } from '@tanstack/react-query';

const { data: explanationsData } = useQuery({
    queryKey: ['ai', 'explanations', { days: 30 }],
    queryFn: async () => {
        const response = await apiService.get(AI_ENDPOINTS.EXPLANATIONS, {
            params: { days: 30 }
        });
        return response.data;
    },
    staleTime: 5 * 60 * 1000, // 5 minutos
    gcTime: 10 * 60 * 1000 // 10 minutos
});
```

**Adaptaciones Necesarias:**
- Reemplazar todos los fetch directos
- Agregar manejo de errores consistente
- Agregar cache con React Query

**Tests:**
- Verificar que datos se cargan correctamente
- Verificar que cache funciona
- Verificar manejo de errores

**Tiempo:** 2-3 horas  
**Prioridad:** 🟡 ALTA

---

### TAREA 6: Migrar useDashboardMaps

**Archivo:** `frontend/src/components/Dashboard/ExecutiveDashboard/hooks/useDashboardMaps.ts`

**Cambios Requeridos:**

```typescript
// ❌ ELIMINAR
const loadBlackSpotsData = useCallback(async () => {
    const response = await apiService.get('/api/stability/black-spots', {
        params: filters
    });
    setBlackSpotsData(response.data.data);
}, [filters]);

// ✅ AGREGAR
import { useBlackSpotsData } from '../../../../hooks/useUnifiedDataLoader';

const { 
    data: blackSpotsData, 
    isLoading: loadingBlackSpots 
} = useBlackSpotsData({
    enabled: !!filters.organizationId
});
```

**Adaptaciones Necesarias:**
- Usar hooks unificados para todos los datos
- Eliminar lógica de carga manual
- Mantener compatibilidad con componentes que usan este hook

**Tests:**
- Verificar que datos se cargan
- Verificar que cache funciona
- Verificar que filtros se aplican

**Tiempo:** 2-3 horas  
**Prioridad:** 🟡 ALTA

---

## 📅 CRONOGRAMA

### Semana 1: Críticas

**Día 1-2:**
- ✅ TAREA 1: Migrar KPIsTab
- ✅ TAREA 3: Aplicar cache a endpoints

**Día 3-4:**
- ✅ TAREA 2: Migrar NewExecutiveKPIDashboard

**Día 5:**
- ✅ Testing y validación
- ✅ Documentación

### Semana 2: Altas

**Día 1-2:**
- ✅ TAREA 4: Migrar UnifiedTelemetria

**Día 3:**
- ✅ TAREA 5: Migrar UnifiedAI

**Día 4:**
- ✅ TAREA 6: Migrar useDashboardMaps

**Día 5:**
- ✅ Testing completo
- ✅ Optimizaciones finales

---

## ✅ CRITERIOS DE ACEPTACIÓN

### Para Cada Tarea:

1. ✅ Componente usa hook unificado
2. ✅ Cache funciona (verificar headers)
3. ✅ Filtros globales se aplican correctamente
4. ✅ No hay regresiones visuales
5. ✅ Rendimiento mejorado (medir tiempos)
6. ✅ Tests pasan

### Globales:

1. ✅ Cache hit rate >70%
2. ✅ 90% endpoints con cache unificado
3. ✅ 100% componentes críticos migrados
4. ✅ Código duplicado <5%

---

## 🧪 PLAN DE TESTING

### Tests Unitarios

- Verificar transformación de datos
- Verificar hooks unificados
- Verificar cache

### Tests de Integración

- Verificar flujo completo de carga
- Verificar invalidación de cache
- Verificar filtros globales

### Tests de Rendimiento

- Medir tiempos de carga antes/después
- Medir cache hit rate
- Medir uso de memoria

---

## 📊 MÉTRICAS DE SEGUIMIENTO

| Métrica | Antes | Objetivo | Actual |
|---------|-------|----------|--------|
| Componentes migrados | 40% | 100% | ? |
| Cache hit rate | ~40% | >70% | ? |
| Endpoints con cache | 30% | 90% | ? |
| Tiempo carga KPIs | ? | <1.5s | ? |
| Tiempo carga Sesiones | ? | <2s | ? |

**Actualizar semanalmente durante implementación**

---

## 🚨 RIESGOS Y MITIGACIONES

### Riesgo 1: Regresiones en KPIs
**Mitigación:** Tests exhaustivos, migración gradual

### Riesgo 2: Cache no funciona
**Mitigación:** Verificar headers, logs de cache

### Riesgo 3: Rendimiento peor
**Mitigación:** Medir antes/después, rollback plan

---

## 📝 NOTAS

- Priorizar tareas críticas primero
- Hacer commits pequeños y frecuentes
- Documentar cambios en cada tarea
- Comunicar progreso diariamente

---

**Última actualización:** Diciembre 2025

