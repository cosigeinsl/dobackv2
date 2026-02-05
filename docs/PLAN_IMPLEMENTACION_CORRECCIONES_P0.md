# 🔧 Plan de Implementación - Correcciones P0

**Fecha:** 2026-01-23  
**Prioridad:** 🔴 CRÍTICA

---

## 📋 Resumen

Este documento detalla el plan de implementación para las correcciones críticas (P0) identificadas en el análisis de integración.

---

## 🎯 Corrección 1: Unificar Visor Operativo

### Situación Actual

- **`SessionsAndRoutesView`** (Dashboard): 2720 líneas, funcionalidad completa de selección de sesiones
- **`VisorOperativoPage`** (Formación): 374 líneas, usa `DualTimelineViewer` para timeline
- **Problema:** Código duplicado, dos implementaciones separadas

### Análisis

**SessionsAndRoutesView tiene:**
- ✅ Selección de sesiones con paginación
- ✅ Daily summaries
- ✅ Mapa básico con ruta
- ✅ Timeline simple (no animado)
- ✅ Exportación PDF
- ✅ Modales de formación (guardar caso, evaluar)

**VisorOperativoPage tiene:**
- ✅ Usa `DualTimelineViewer` (timeline animado)
- ✅ HUD 3D
- ✅ Controles de reproducción
- ✅ Exportación avanzada

**DualTimelineViewer ya es reutilizable:**
- ✅ Modo 'single' para un solo timeline
- ✅ Modo 'dual' para comparación
- ✅ Modo 'overlay' para rutas superpuestas

### Solución Propuesta

**Opción A: Integrar DualTimelineViewer en SessionsAndRoutesView (RECOMENDADA)**

Cuando el usuario selecciona una sesión específica en `SessionsAndRoutesView`, mostrar `DualTimelineViewer` en modo 'single' en lugar del mapa básico.

**Ventajas:**
- Reutiliza código existente
- Mantiene toda la funcionalidad de selección
- Añade timeline animado al dashboard
- No rompe funcionalidad existente

**Implementación:**

1. Modificar `SessionsAndRoutesView` para detectar cuando hay una sesión seleccionada
2. Mostrar `DualTimelineViewer` en modo 'single' cuando hay sesión seleccionada
3. Mantener el selector de sesiones y daily summaries
4. Opcional: Añadir toggle para elegir entre vista básica y avanzada

**Código:**

```typescript
// En SessionsAndRoutesView.tsx
import { DualTimelineViewer } from '../formacion/DualTimelineViewer';

// Cuando hay sesión seleccionada
{selectedSessionId && (
    <DualTimelineViewer
        mode="single"
        primaryVehicleId={selectedVehicleId}
        primaryDate={selectedDay}
        primarySessionId={selectedSessionId}
        comparisonSessionId={null}
        onComparisonSelect={() => {}}
    />
)}
```

### Plan de Implementación

1. ✅ Analizar código actual (COMPLETADO)
2. ⏳ Modificar `SessionsAndRoutesView` para usar `DualTimelineViewer`
3. ⏳ Añadir toggle vista básica/avanzada (opcional)
4. ⏳ Probar funcionalidad
5. ⏳ Eliminar código duplicado si es posible

**Tiempo estimado:** 3-4 horas

---

## 🎯 Corrección 2: Estandarizar Filtros

### Situación Actual

- ✅ La mayoría de componentes ya usan `useGlobalFilters()`
- ⚠️ Algunos componentes pueden tener lógica de normalización de fechas duplicada
- ⚠️ Inconsistencias en formato de fechas (DD/MM/YYYY vs YYYY-MM-DD)

### Análisis

**Componentes que SÍ usan `useGlobalFilters()`:**
- ✅ `NewExecutiveKPIDashboard`
- ✅ `BlackSpotsTab`
- ✅ `SpeedAnalysisTab`
- ✅ `SessionsAndRoutesView`
- ✅ `VisorOperativoPage`
- ✅ `GlobalFiltersBar`

**Problemas identificados:**

1. **Normalización de fechas duplicada:**
   - `VisorOperativoPage` tiene lógica para convertir DD/MM/YYYY → YYYY-MM-DD
   - `DualTimelineViewer` tiene la misma lógica
   - Debería usar `formatDateForAPI()` de `dateFormatters.ts`

2. **Algunos componentes pueden no reaccionar a cambios:**
   - Necesita auditoría completa

### Solución Propuesta

**1. Usar utilidad de fechas en todos los componentes**

Reemplazar lógica duplicada con `formatDateForAPI()`:

```typescript
// ANTES (en VisorOperativoPage)
const normalizedDate = selectedDate.includes('/') 
    ? selectedDate.split('/').reverse().join('-').replace(/(\d{2})-(\d{2})-(\d{4})/, '$3-$2-$1')
    : selectedDate;

// DESPUÉS
import { formatDateForAPI } from '../../utils/dateFormatters';
const normalizedDate = formatDateForAPI(selectedDate);
```

**2. Auditar componentes para asegurar reacción a filtros**

Verificar que todos los componentes que usan `useGlobalFilters()` reaccionan correctamente a cambios.

### Plan de Implementación

1. ✅ Crear utilidad `dateFormatters.ts` (COMPLETADO)
2. ⏳ Reemplazar lógica duplicada en `VisorOperativoPage`
3. ⏳ Reemplazar lógica duplicada en `DualTimelineViewer`
4. ⏳ Auditar otros componentes para normalización de fechas
5. ⏳ Verificar que todos reaccionan a cambios de filtros

**Tiempo estimado:** 2-3 horas

---

## 📝 Resumen de Implementación

### Corrección 1: Unificar Visor Operativo
- **Estado:** ⏳ PENDIENTE
- **Tiempo:** 3-4 horas
- **Prioridad:** 🔴 ALTA

### Corrección 2: Estandarizar Filtros
- **Estado:** ⏳ EN PROGRESO (utilidad creada)
- **Tiempo:** 2-3 horas
- **Prioridad:** 🔴 ALTA

### Tiempo Total Estimado
- **Total:** 5-7 horas
- **Con pruebas:** 6-8 horas

---

## ✅ Próximos Pasos

1. Implementar integración de `DualTimelineViewer` en `SessionsAndRoutesView`
2. Reemplazar lógica de fechas duplicada con `formatDateForAPI()`
3. Probar ambas correcciones
4. Documentar cambios

---

**Última actualización:** 2026-01-23
