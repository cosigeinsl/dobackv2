# Arquitectura del Sistema Unificado de Datos

**Fecha:** Diciembre 2025  
**Versión:** 1.0  
**Estado:** Implementado

---

## Objetivo

El sistema unificado de datos centraliza la lógica de carga, transformación y cacheo de datos del dashboard, eliminando duplicación de código y mejorando el rendimiento mediante cache unificado.

---

## Componentes Principales

### 1. Servicio Unificado (`unifiedDataService.ts`)

**Ubicación:** `frontend/src/services/unifiedDataService.ts`

**Responsabilidades:**
- Construir parámetros de query estandarizados
- Normalizar nombres de severidad
- Cargar datos desde endpoints unificados
- Transformar datos entre formatos

**Funciones principales:**
- `buildApiQuery()`: Construye parámetros de query estandarizados
- `normalizeSeverity()`: Normaliza nombres de severidad
- `loadKPIData()`: Carga datos de KPIs desde endpoint unificado
- `transformKPIDataToCompleteSummary()`: Transforma formato unificado a CompleteSummary

### 2. Hook Unificado (`useUnifiedDataLoader.ts`)

**Ubicación:** `frontend/src/hooks/useUnifiedDataLoader.ts`

**Responsabilidades:**
- Proporcionar hooks React Query para cargar datos
- Gestionar cache automático
- Reaccionar a cambios en filtros globales
- Proporcionar estados de carga y error

**Hooks disponibles:**
- `useKPIsData()`: Carga datos de KPIs
- `useBlackSpotsData()`: Carga datos de puntos negros
- `useSpeedData()`: Carga datos de velocidad
- `useSessionsData()`: Carga datos de sesiones con paginación

### 3. Middleware de Cache Unificado (`unifiedCacheMiddleware`)

**Ubicación:** `backend/src/middleware/optimization.ts`

**Responsabilidades:**
- Cachear respuestas GET automáticamente
- Aplicar TTL según tipo de endpoint
- Proporcionar headers de cache para debugging
- Invalidar cache cuando sea necesario

**Configuración de TTL:**
- KPIs: 60 segundos
- Hotspots: 120 segundos
- Speed: 120 segundos
- Sessions: 60 segundos
- AI: 5 minutos
- Geofences: 10 minutos
- Processing: 30 segundos

---

## Flujo de Datos

```
┌─────────────────┐
│  Componente UI  │
└────────┬────────┘
         │
         ▼
┌─────────────────────┐
│ useUnifiedDataLoader│
│  (React Query)      │
└────────┬────────────┘
         │
         ▼
┌─────────────────────┐
│ unifiedDataService   │
│  (Transformación)   │
└────────┬────────────┘
         │
         ▼
┌─────────────────────┐
│   apiService        │
│  (HTTP Client)      │
└────────┬────────────┘
         │
         ▼
┌─────────────────────┐
│  Backend API        │
│  unifiedCache       │
└─────────────────────┘
```

---

## Transformaciones de Datos

### KPIData → CompleteSummary

El formato unificado `KPIData` se transforma al formato `CompleteSummary` esperado por los componentes mediante `transformKPIDataToCompleteSummary()`.

**Estructura KPIData:**
```typescript
{
    states: StatesSummary;
    activity: ActivityMetrics;
    stability: StabilityMetrics;
    quality?: QualityMetrics;
}
```

**Estructura CompleteSummary:**
```typescript
{
    states: StatesSummary;
    activity: ActivityMetrics;
    stability: StabilityMetrics;
    quality?: QualityMetrics;
    metadata?: CompleteSummaryMetadata;
}
```

---

## Cache Strategy

### Frontend (React Query)

- **staleTime**: Tiempo antes de considerar datos obsoletos
- **gcTime**: Tiempo antes de eliminar datos del cache
- **Retry**: 2 intentos con delay de 1 segundo

### Backend (unifiedCacheMiddleware)

- **TTL por tipo**: Configurado según tipo de endpoint
- **Headers**: `X-Cache-Status`, `X-Cache-TTL`, `X-Cache-Timestamp`
- **Invalidación**: Automática en POST/PUT/PATCH/DELETE

---

## Componentes Migrados

### ✅ Completados

1. **KPIsTab** → `useKPIsData`
2. **NewExecutiveKPIDashboard** → `useKPIsData`
3. **UnifiedTelemetria** → `useSessionsData` (con paginación)
4. **UnifiedAI** → `apiService` + React Query
5. **useDashboardMaps** → `useBlackSpotsData`, `useSpeedData`

---

## Beneficios

1. **Rendimiento**: Cache unificado reduce llamadas API
2. **Consistencia**: Datos normalizados en todo el sistema
3. **Mantenibilidad**: Lógica centralizada, fácil de actualizar
4. **Escalabilidad**: Fácil agregar nuevos tipos de datos
5. **Debugging**: Headers de cache facilitan diagnóstico

---

## Próximos Pasos

1. Migrar componentes restantes que usan llamadas API directas
2. Implementar cache warming para datos frecuentes
3. Agregar métricas de cache hit rate
4. Optimizar TTL basado en métricas reales

