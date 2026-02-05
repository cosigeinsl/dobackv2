# Revisión Completa del Sistema de KPIs - 2026-01-23

## Resumen

Revisión exhaustiva del sistema de KPIs desde la consulta de sesiones hasta la visualización en el frontend, identificando y corrigiendo inconsistencias en filtrado de fechas, cálculo de duraciones y estructura de datos.

## Cambios Realizados

### 1. Filtrado de Sesiones (`backend/src/repositories/KPIsRepository.ts`)

**Estado anterior**: El filtro de sesiones ya estaba correctamente implementado para incluir sesiones que se solapan con el rango de fechas.

**Validación**: ✅ Confirmado que el filtro es correcto:
- Incluye sesiones que empiezan antes del rango pero terminan después del inicio
- Incluye sesiones sin fin (`endTime: null`)
- Incluye sesiones completamente dentro del rango

**Código**:
```typescript
if (filter.dateFrom && filter.dateToExclusive) {
    where.AND = [
        { startTime: { lt: filter.dateToExclusive } },
        {
            OR: [
                { endTime: null }, // Sesiones sin fin
                { endTime: { gt: filter.dateFrom } } // Sesiones que terminan después del inicio
            ]
        }
    ];
}
```

### 2. Filtrado de Segmentos Operacionales (`backend/src/repositories/KPIsRepository.ts`)

**Problema identificado**: El filtro de segmentos no manejaba correctamente segmentos con `endTime: null` (segmentos activos).

**Corrección aplicada**: 
- Modificado `fetchOperationalSegments` para incluir segmentos con `endTime: null` cuando se solapan con el rango
- Modificado `fetchOperationalSegmentsForTransitions` con la misma corrección

**Código corregido**:
```typescript
if (filter.dateFrom && filter.dateToExclusive) {
    where.AND = [
        { startTime: { lt: filter.dateToExclusive } },
        {
            OR: [
                { endTime: null }, // Segmentos activos (sin fin)
                { endTime: { gt: filter.dateFrom } } // Segmentos que terminan después del inicio del rango
            ]
        }
    ];
}
```

### 3. Cálculo de Duraciones (`backend/src/services/kpis/KPITimelineService.ts`)

**Problema identificado**: 
- En `buildTimelineAggregation`, se estaba convirtiendo `endTime: null` a `segment.startTime` antes de pasarlo a `clipDurationToRange`
- En `clipSegmentToBoundary`, se usaba `segment.endTime ?? segment.startTime` en lugar de usar el límite del rango

**Corrección aplicada**:
- Modificado para pasar `null` directamente a `clipDurationToRange`, que ya maneja correctamente el caso usando `new Date()` como límite
- Modificado `clipSegmentToBoundary` para usar el límite del rango cuando `endTime` es `null`

**Código corregido**:
```typescript
// Antes:
const segmentEnd = segment.endTime ?? segment.startTime;

// Después:
const segmentEnd = segment.endTime; // clipDurationToRange maneja null correctamente
```

```typescript
// clipSegmentToBoundary:
const segEndRaw = segment.endTime ?? end; // Usar límite del rango para segmentos activos
```

### 4. Estructura de Datos en Frontend (`frontend/src/components/Dashboard/DailyOperativeReportTab.tsx`)

**Problema identificado**: El componente accedía a `states.states` como si fuera un objeto con índices numéricos (`states.states?.[2]`), pero `states.states` es un array.

**Corrección aplicada**: Modificado para usar `.find()` en lugar de acceso por índice.

**Código corregido**:
```typescript
// Antes:
timeWithKey2 = (states.states?.[2]?.duration_seconds || 0);

// Después:
const stateIntervals = Array.isArray(states.states) ? states.states : [];
const clave2State = stateIntervals.find((s: any) => s.key === 2);
timeWithKey2 = clave2State?.duration_seconds || 0;
```

### 5. Logs de Validación

**Agregados en**:
- `backend/src/services/kpis/KPIsSummaryService.ts`: Validación de estructura de datos y verificación de cálculos
- `backend/src/repositories/KPIsRepository.ts`: Log de segmentos con `endTime: null`

**Logs agregados**:
- Validación de que `statesArray` es un array
- Validación de longitud de `statesArray`
- Verificación de que `time_outside_station` sea la suma de claves 2+3+5
- Log de segmentos con `endTime: null` encontrados

## Estructura de Datos

### Backend → Frontend

El backend siempre devuelve `states.states` como un **array**:

```typescript
{
    states: {
        states: Array<{
            key: number;
            name: string;
            duration_seconds: number;
            duration_formatted: string;
            count: number;
        }>;
        total_time_seconds: number;
        total_time_formatted: string;
        time_outside_station: number;
        time_outside_formatted: string;
    };
    // ... otros campos
}
```

### Frontend

Todos los componentes del frontend deben acceder a estados usando `.find()`:

```typescript
const stateIntervals = states?.states ?? [];
const clave2State = stateIntervals.find((s: any) => s.key === 2);
const duration = clave2State?.duration_seconds || 0;
```

## Lógica de Filtrado

### Sesiones

Una sesión se incluye si:
- `startTime < dateToExclusive` Y
- (`endTime` es `null` O `endTime > dateFrom`)

### Segmentos

Un segmento se incluye si:
- `startTime < dateToExclusive` Y
- (`endTime` es `null` O `endTime > dateFrom`)

### Cálculo de Duraciones

Para segmentos con `endTime: null`:
- `clipDurationToRange` usa `new Date()` como límite superior
- El segmento se recorta al rango de fechas especificado
- La duración se calcula desde `startTime` hasta `min(new Date(), dateToExclusive)`

## Validaciones Implementadas

1. **Estructura de datos**: Verificación de que `states.states` sea un array
2. **Longitud**: Verificación de que el array tenga la longitud correcta
3. **Cálculos**: Verificación de que `time_outside_station` sea la suma de claves 2+3+5
4. **Segmentos activos**: Log de segmentos con `endTime: null` encontrados

## Componentes Frontend Verificados

Todos los componentes que usan `states` han sido verificados y usan el formato correcto:

- ✅ `NewExecutiveKPIDashboard.tsx` - Usa `.find()`
- ✅ `EstadosTiemposTab.tsx` - Usa `.find()`
- ✅ `KPIsTab.tsx` - Usa `.find()`
- ✅ `KPIDocumentationTab.tsx` - Usa `.find()`
- ✅ `DailyOperativeReportTab.tsx` - **Corregido** para usar `.find()`
- ✅ `useKPIs.ts` - Usa `.find()`
- ✅ `kpiTransformers.ts` - Maneja arrays correctamente

## Casos Edge Manejados

1. ✅ Sesiones sin fin (`endTime: null`)
2. ✅ Segmentos activos (`endTime: null`)
3. ✅ Sesiones que empiezan antes del rango pero tienen segmentos dentro
4. ✅ Sesiones que terminan después del rango pero tienen segmentos dentro
5. ✅ Rangos de fechas de un solo día
6. ✅ Rangos de fechas de múltiples días

## Próximos Pasos Recomendados

1. **Testing**: Probar casos edge en entorno de desarrollo
2. **Monitoreo**: Observar logs en producción para detectar inconsistencias
3. **Optimización**: Considerar índices en base de datos para mejorar rendimiento de consultas
4. **Documentación**: Actualizar documentación de API si es necesario

## Notas Técnicas

- `clipDurationToRange` maneja correctamente `endTime: null` usando `segmentEnd ?? new Date()`
- El filtro de Prisma para `endTime: null` requiere usar `OR` con `{ endTime: null }`
- La estructura de datos `states.states` como array es consistente en todo el sistema
