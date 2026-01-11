# 📊 REFACTOR KPIs - Arquitectura y Uso

**Fecha**: 2026-01-05  
**Versión**: 2.0  
**Estado**: ✅ Completado

---

## 🎯 Objetivo del Refactor

Reducir `routes/kpis.ts` de **2,319 líneas** a **<350 líneas** mediante:
- ✅ Separación de responsabilidades (Repository → Service → Route)
- ✅ Eliminación de duplicidad (`/states` usa mismo código que `/summary`)
- ✅ Código testeable y mantenible
- ✅ Soporte para KPIs precomputados (performance)

---

## 📁 Estructura de Archivos

```
backend/src/
├── repositories/
│   └── KPIsRepository.ts              # Todas las queries Prisma/SQL
│
├── services/
│   ├── KPIsCalculatorService.ts       # Utilidades compartidas (constantes, helpers)
│   └── kpis/
│       ├── KPITimelineService.ts      # Estados operacionales (claves 0-5)
│       ├── KPIActivityService.ts      # Distancia, rotativo, emergencias
│       ├── KPIStabilityService.ts     # Eventos de estabilidad
│       ├── KPIQualityService.ts       # Índice SI promedio
│       ├── KPIsPrecomputedService.ts  # KPIs desde AdvancedVehicleKPI (opcional)
│       └── KPIsSummaryService.ts      # Facade que orquesta todo
│
└── routes/
    ├── kpis/
    │   └── helpers.ts                 # parseFilters, parseDates, getOrgId
    └── kpis.ts                        # Router (solo parse, validate, respond)
```

---

## 🔄 Flujo de Datos

### Endpoint `/api/kpis/summary`

```
1. Router (kpis.ts)
   ├─ parseFilters() → { from, to, vehicleIds }
   ├─ parseDates() → { dateFrom, dateToExclusive }
   └─ kpisRepository.fetchSessions() → sessionIds

2. KPIsSummaryService.getSummary()
   ├─ [OPCIONAL] kpisPrecomputedService.getSummaryFromStoredKPIs()
   │   └─ Si KPI_USE_PRECOMPUTED=true y hay datos → retorna inmediatamente ⚡
   │
   └─ [NORMAL] Calcular desde sesiones:
       ├─ kpiTimelineService.getOperationalTimelineAggregation()
       │   └─ kpisRepository.fetchOperationalSegments()
       │   └─ buildTimelineAggregation() → durations, counts
       │
       ├─ kpiActivityService.computeActivity()
       │   ├─ calculateDailySummariesForKPIs() → distancia desde GPS
       │   ├─ kpisRepository.fetchRotativoMeasurements() → rotativo
       │   └─ kpisRepository.fetchOperationalSegmentsForTransitions() → emergencias
       │
       ├─ kpiStabilityService.computeStability()
       │   └─ kpisRepository.fetchStabilityEventsForCounts() → eventos
       │
       └─ kpiQualityService.computeQuality()
           └─ kpisRepository.aggregateSI() → índice promedio

3. Router
   └─ kpiCacheService.set() → guardar en cache
   └─ res.json({ success: true, data: summary })
```

---

## 🚀 KPIs Precomputados (Modo Rápido)

### ¿Qué son?

KPIs calculados previamente y almacenados en la tabla `AdvancedVehicleKPI` (un registro por vehículo/día).

### Ventajas

- ⚡ **10-100x más rápido** que calcular desde sesiones
- 📊 **Escalable** para rangos grandes de fechas
- 💾 **Menor carga** en la base de datos

### Cuándo usar

- ✅ Rangos de fechas grandes (>30 días)
- ✅ Múltiples vehículos simultáneos
- ✅ Reportes históricos frecuentes

### Cómo habilitar

```bash
# En .env o variables de entorno
KPI_USE_PRECOMPUTED=true
```

### Comportamiento

1. **Si hay KPIs precomputados** → Retorna inmediatamente (muy rápido)
2. **Si NO hay KPIs precomputados** → Calcula desde sesiones (comportamiento normal)

**Transparente**: El router no cambia, solo es más rápido cuando hay datos.

---

## 📋 Endpoints Disponibles

| Endpoint | Método | Descripción | Usa Servicios |
|----------|--------|-------------|---------------|
| `/api/kpis/summary` | GET | Resumen completo de KPIs | `KPIsSummaryService` |
| `/api/kpis/states` | GET | Solo estados operacionales | `KPITimelineService` |
| `/api/kpis/activity` | GET | Solo métricas de actividad | `KPIsSummaryService` → `activity` |
| `/api/kpis/stability` | GET | Solo métricas de estabilidad | `KPIsSummaryService` → `stability` |
| `/api/kpis/ingestion-summary` | GET | Conteos de mediciones por sesión | `KPIsRepository` (groupBy) |

---

## 🧪 Testing

### Tests Unitarios

```bash
# Ejecutar tests de servicios KPIs
npx jest --config jest.unit.config.ts --testPathPattern="KPIs.*test"
```

**Archivos de test**:
- `tests/services/KPIsRepository.test.ts` - Repository (mocks de Prisma)
- `tests/services/KPIsServices.test.ts` - Todos los servicios

### Cobertura Esperada

- ✅ Repository: queries Prisma/SQL
- ✅ Services: lógica de cálculo
- ✅ Router: parse, validate, respond

---

## 🔧 Mantenimiento

### Agregar Nueva Métrica

1. **Si requiere query nueva** → Agregar método en `KPIsRepository`
2. **Si requiere cálculo** → Agregar método en servicio correspondiente
3. **Si requiere agregación** → Actualizar `KPIsSummaryService.getSummary()`

### Ejemplo: Agregar "Tiempo en Zona Sensible"

```typescript
// 1. Repository
async fetchTimeInSensitiveZones(sessionIds: string[]): Promise<number> {
    // Query a geofences + GPS
}

// 2. Service (nuevo o existente)
async computeSensitiveZones(params): Promise<number> {
    const zones = await kpisRepository.fetchTimeInSensitiveZones(params.sessionIds);
    return zones;
}

// 3. Summary Service
const sensitiveZones = await kpiZonesService.computeSensitiveZones(params);
summary.activity.time_in_sensitive_zones = sensitiveZones;
```

---

## 📊 Métricas de Performance

### Antes del Refactor

- `routes/kpis.ts`: **2,319 líneas**
- `/summary`: **~1,200 líneas** de lógica mezclada
- `/states`: **~400 líneas** duplicadas
- Tiempo de respuesta: **2-5 segundos** (rango grande)

### Después del Refactor

- `routes/kpis.ts`: **317 líneas** (-86%)
- `/summary`: **~75 líneas** (solo orquestación)
- `/states`: **~35 líneas** (reutiliza timeline)
- Tiempo de respuesta:
  - **Con precomputados**: **50-200ms** ⚡
  - **Sin precomputados**: **2-5 segundos** (igual que antes)

---

## 🚨 Reglas Críticas

### 1. Router NO debe tocar Prisma

❌ **MAL**:
```typescript
router.get('/summary', async (req, res) => {
    const sessions = await prisma.session.findMany(...); // ❌
});
```

✅ **BIEN**:
```typescript
router.get('/summary', async (req, res) => {
    const sessions = await kpisRepository.fetchSessions(...); // ✅
});
```

### 2. Services NO deben hacer queries directas

❌ **MAL**:
```typescript
class KPIActivityService {
    async computeActivity() {
        const sessions = await prisma.session.findMany(...); // ❌
    }
}
```

✅ **BIEN**:
```typescript
class KPIActivityService {
    async computeActivity() {
        const sessions = await kpisRepository.fetchSessions(...); // ✅
    }
}
```

### 3. Cache solo en Router

Los servicios son **stateless** y no manejan cache. El router es responsable de:
- Verificar cache antes de llamar al servicio
- Guardar resultado en cache después

---

## 🔍 Debugging

### Logs por Servicio

Cada servicio tiene su propio logger:

```typescript
const logger = createLogger('KPITimelineService');
logger.info('🔑 Calculando estados operacionales', { sessionIdsCount: 10 });
```

### Verificar Precomputados

```sql
-- Verificar si hay KPIs precomputados para una organización
SELECT COUNT(*) 
FROM "AdvancedVehicleKPI" 
WHERE "organizationId" = 'org-id' 
  AND "isValid" = true
  AND "date" >= '2026-01-01'
  AND "date" < '2026-01-31';
```

### Forzar Recalculo

```bash
# En la request
GET /api/kpis/summary?from=2026-01-01&to=2026-01-31&force=true
```

---

## 📚 Referencias

- **Repository Pattern**: `repositories/KPIsRepository.ts`
- **Service Layer**: `services/kpis/*.ts`
- **Cache Strategy**: `services/KPICacheService.ts`
- **Tests**: `tests/services/KPIs*.test.ts`

---

**Última actualización**: 2026-01-05

