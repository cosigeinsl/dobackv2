# Cálculos Restantes en Dashboard

**Fecha**: 2025-11-18  
**Objetivo**: Documentar todos los cálculos restantes encontrados en el Dashboard y clasificarlos.

## Resumen

- **Total de cálculos encontrados**: 3
- **✅ PERMITIDOS**: 1
- **⚠️ TEMPORALES**: 2

---

## Cálculos Detallados

### 1. useDashboardExport.ts:455 - Rotativo en Excesos de Velocidad

**Archivo**: `frontend/src/components/Dashboard/ExecutiveDashboard/hooks/useDashboardExport.ts`  
**Línea**: 455  
**Código**:
```typescript
// ✅ FASE 10.6: Para excesos de velocidad, el porcentaje de rotativo debería venir del backend
// Por ahora usamos un cálculo temporal basado en los datos disponibles
// TODO: Backend debe proporcionar rotativoPercentage en el endpoint de excesos de velocidad
const rotativoRatio = total > 0 ? (withRotativo / total) * 100 : 0;
```

**Tipo**: ⚠️ TEMPORAL  
**Contexto**: Exportación de tab de análisis de velocidad  
**Justificación**: 
- Cálculo simple de porcentaje basado en datos ya disponibles
- Marcado con TODO para implementación futura del backend
- Aceptable hasta que el backend proporcione el campo

**Acción**: Esperar implementación del backend (endpoint de excesos de velocidad debe devolver `rotativoPercentage`)

---

### 2. useDashboardExport.ts:778 - Agregación de Duración

**Archivo**: `frontend/src/components/Dashboard/ExecutiveDashboard/hooks/useDashboardExport.ts`  
**Línea**: 778  
**Código**:
```typescript
const duration = resumen.reduce((acc, entry) => acc + (entry.duracionSegundos ?? 0), 0);
```

**Tipo**: ✅ PERMITIDO  
**Contexto**: Exportación de tab de geocercas (agregación por vehículo)  
**Justificación**: 
- Es agregación visual de duraciones ya calculadas por el backend
- No es cálculo desde timestamps
- Similar a sumar KPIs para mostrar totales
- Los valores `duracionSegundos` vienen del backend

**Acción**: Ninguna, es permitido

---

### 3. useDashboardExport.ts:848 - Rotativo por Clave (Fallback)

**Archivo**: `frontend/src/components/Dashboard/ExecutiveDashboard/hooks/useDashboardExport.ts`  
**Línea**: 848  
**Código**:
```typescript
// Fallback temporal: calcular desde agregados si no hay datos del backend
// TODO: Backend debe proporcionar rotativoMeasuredPercentageByKey agregado
rotativoRatio = aggregate.samples > 0 ? (aggregate.rotativoOn / aggregate.samples) * 100 : 0;
```

**Tipo**: ⚠️ TEMPORAL  
**Contexto**: Exportación de tab de geocercas (rotativo por clave operacional)  
**Justificación**: 
- Solo se usa cuando no hay datos del backend (`vehicleRotativoByKey` está vacío)
- Marcado con TODO para implementación futura del backend
- Aceptable hasta que el backend proporcione el campo agregado

**Acción**: Esperar implementación del backend (geofences report debe devolver `rotativoMeasuredPercentageByKey` agregado a nivel vehículo)

---

### 4. GeofencesReportTab.tsx:912 - Fallback Legacy Rotativo Missing

**Archivo**: `frontend/src/components/Dashboard/ExecutiveDashboard/tabs/GeofencesReportTab.tsx`  
**Línea**: 912  
**Código**:
```typescript
{selectedSession.rotativoMissingPercentage !== undefined
    ? `${selectedSession.rotativoMissingPercentage.toFixed(1)}%`
    : selectedSession.rotativoMissingRatio !== undefined
        ? `${(selectedSession.rotativoMissingRatio * 100).toFixed(1)}%` // Fallback legacy
        : '0.0%'
}
```

**Tipo**: ⚠️ TEMPORAL  
**Contexto**: Visualización de rotativo faltante por sesión  
**Justificación**: 
- Solo se usa cuando falta el campo nuevo `rotativoMissingPercentage`
- Aceptable hasta que todos los JSONs de geofences se regeneren con el campo nuevo
- El campo nuevo ya está implementado en el generador (FASE 10.5)

**Acción**: Regenerar todos los JSONs de geofences para incluir `rotativoMissingPercentage`

---

## Clasificación Final

### ✅ PERMITIDOS (1)

1. **useDashboardExport.ts:778** - Agregación de duración (visual)

### ⚠️ TEMPORALES (3)

1. **useDashboardExport.ts:455** - Rotativo en excesos de velocidad
2. **useDashboardExport.ts:848** - Rotativo por clave (fallback)
3. **GeofencesReportTab.tsx:912** - Rotativo missing (fallback legacy)

---

## Recomendaciones

### Prioridad ALTA
- Ninguna

### Prioridad MEDIA
1. **Regenerar JSONs de geofences**: Eliminar fallback legacy en GeofencesReportTab
2. **Implementar rotativoPercentage en excesos de velocidad**: Backend debe devolver este campo

### Prioridad BAJA
1. **Implementar rotativoMeasuredPercentageByKey agregado**: Backend debe devolver este campo a nivel vehículo en geofences report

---

## Conclusión

Todos los cálculos restantes están bien documentados y son aceptables temporalmente. No hay cálculos prohibidos que deban eliminarse inmediatamente. Los cálculos temporales están marcados con TODO y tienen justificación clara.

