# 🚨 DISCREPANCIAS CRÍTICAS ENCONTRADAS

**Fecha:** 2025-11-18  
**Vehículo:** doback028 (57fb462e-129a-4d4b-b6d2-414deadc5ba6)  
**Período:** Octubre 2025

---

## 🔴 PROBLEMA CRÍTICO #1: Deduplicación de Eventos

### Descripción
El endpoint `/api/kpis/summary` está **deduplicando eventos** agrupándolos en ventanas de 10 segundos, lo que hace que se muestren **menos eventos de los que realmente existen**.

### Evidencia
- **Eventos en BD (crudos):** 34 eventos
- **Eventos después de deduplicación:** 12 eventos
- **Diferencia:** 22 eventos ocultos (64.7% de pérdida)

### Código Problemático
**Ubicación:** `backend/src/routes/kpis.ts` líneas 1009-1050

```typescript
// ❌ PROBLEMA: Deduplicación agresiva
ROW_NUMBER() OVER (
    PARTITION BY se."session_id", se.type, floor(EXTRACT(EPOCH FROM se."timestamp") / 10)
    ...
) AS rn
WHERE b.rn = 1  // Solo toma 1 evento por ventana de 10 segundos
```

### Impacto
- ❌ El frontend muestra **12 eventos leves** cuando debería mostrar **34**
- ❌ Se pierden **22 eventos reales** (64.7% de pérdida)
- ❌ Los usuarios no ven todos los eventos que ocurrieron

### Solución Propuesta
1. **Opción A:** Eliminar deduplicación para conteos de KPIs (mantener para listados detallados)
2. **Opción B:** Reducir ventana de deduplicación (de 10s a 1s o 2s)
3. **Opción C:** Mostrar ambos: total sin dedup y total con dedup

---

## 🔴 PROBLEMA CRÍTICO #2: Clasificación de Eventos por Severity

### Descripción
El método `calculateIncidents` en `KPICalculationService` estaba usando el campo `type` en lugar de `severity` para clasificar eventos.

### Estado
✅ **CORREGIDO** - Ahora usa campo `severity` correctamente

### Evidencia
- **Antes:** Buscaba 'LEVE', 'MODERADA', 'GRAVE' en campo `type`
- **Ahora:** Usa campo `severity` directamente con fallback a SI

---

## ⚠️ PROBLEMA #3: Segmentos Operacionales No Generados

### Descripción
Algunas sesiones tienen GPS pero no tienen segmentos operacionales generados.

### Evidencia
- Sesión `41dc08b7-d2ce-4e2a-8a1e-f255ffc7ad7d`: 2 puntos GPS, 0 segmentos

### Impacto
- ⚠️ Los KPIs de tiempos (Parque, Taller) no se pueden calcular para esas sesiones
- ⚠️ Puede afectar cálculos agregados

### Solución Propuesta
- Verificar por qué no se generan segmentos para sesiones con GPS válido
- Re-ejecutar generación de segmentos para sesiones afectadas

---

## 📊 RESUMEN DE DISCREPANCIAS

| Problema | Severidad | Estado | Impacto |
|----------|-----------|--------|---------|
| Deduplicación de eventos | 🔴 CRÍTICO | ⚠️ PENDIENTE | 64.7% de eventos ocultos |
| Clasificación por severity | 🔴 CRÍTICO | ✅ CORREGIDO | - |
| Segmentos no generados | ⚠️ MEDIO | ⚠️ PENDIENTE | Algunas sesiones sin KPIs |

---

## 🎯 ACCIONES REQUERIDAS

### Alta Prioridad
1. **Revisar deduplicación de eventos** en `/api/kpis/summary`
   - Decidir si se debe mantener para conteos de KPIs
   - Si se mantiene, documentar claramente
   - Considerar mostrar ambos valores (con y sin dedup)

2. **Validar generación de segmentos**
   - Verificar por qué algunas sesiones no tienen segmentos
   - Re-ejecutar generación si es necesario

### Media Prioridad
3. **Documentar lógica de deduplicación**
   - Explicar por qué se hace
   - Documentar ventana de tiempo (10 segundos)
   - Documentar criterios de selección (severity priority)

---

**Última actualización:** 2025-11-18

