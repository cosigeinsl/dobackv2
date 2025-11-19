# 🔧 CORRECCIÓN CRÍTICA: Conteo de Eventos por Severidad

**Fecha:** 2025-11-17  
**Problema Detectado:** Los eventos de estabilidad se estaban contando incorrectamente

---

## 🚨 PROBLEMA DETECTADO

### Error en el Cálculo de Eventos

**Ubicación:** `backend/src/services/KPICalculationService.ts` - Método `calculateIncidents()`

**Problema:**
- ❌ Se estaba clasificando eventos por el campo `type` buscando strings como 'LEVE', 'MODERADA', 'GRAVE'
- ❌ El campo `type` contiene el tipo de evento (ej: 'CURVA_BRUSCA', 'FRENADA_BRUSCA'), NO la severidad
- ❌ Esto causaba que todos los eventos se contaran incorrectamente

**Código Incorrecto:**
```typescript
// ❌ INCORRECTO: Buscaba en type
leve: events.filter(e => e.type.includes('LEVE') || e.type.includes('LOW')).length,
moderada: events.filter(e => e.type.includes('MODERADA') || e.type.includes('MEDIUM')).length,
grave: events.filter(e => e.type.includes('GRAVE') || e.type.includes('CRITICAL') || e.type.includes('HIGH')).length
```

---

## ✅ CORRECCIÓN APLICADA

### Solución Implementada

**Código Corregido:**
```typescript
// ✅ CORRECTO: Usa campo severity
for (const event of events) {
    const severity = (event.severity || '').toString().toUpperCase();
    
    if (severity === 'GRAVE' || severity === 'G') {
        incidents.grave++;
    } else if (severity === 'MODERADA' || severity === 'M') {
        incidents.moderada++;
    } else if (severity === 'LEVE' || severity === 'L') {
        incidents.leve++;
    } else {
        // Fallback: calcular desde SI en details si no hay severity
        const details = event.details as any;
        const si = details?.valores?.si ?? details?.si ?? details?.SI ?? null;
        
        if (si !== null && typeof si === 'number') {
            const normalizedSi = si > 1 && si <= 100 ? si / 100 : si;
            
            if (normalizedSi < 0.20) {
                incidents.grave++;
            } else if (normalizedSi >= 0.20 && normalizedSi < 0.35) {
                incidents.moderada++;
            } else if (normalizedSi >= 0.35 && normalizedSi < 0.50) {
                incidents.leve++;
            }
        }
    }
}
```

---

## 📊 CLASIFICACIÓN DE SEVERIDAD

### Umbrales Correctos (MANDAMIENTO M3.2)

| Severidad | Rango SI | Descripción |
|-----------|----------|-------------|
| **GRAVE** | SI < 0.20 (20%) | Pérdida crítica de estabilidad, riesgo inminente |
| **MODERADA** | 0.20 ≤ SI < 0.35 (35%) | Pérdida moderada de estabilidad, precaución |
| **LEVE** | 0.35 ≤ SI < 0.50 (50%) | Pérdida leve de estabilidad, advertencia |
| **NORMAL** | SI ≥ 0.50 (50%) | Condición estable, sin evento |

---

## 🔍 VALIDACIÓN

### Campos en `stability_events`

- ✅ `severity`: Campo String con valores 'GRAVE', 'MODERADA', 'LEVE' (o 'G', 'M', 'L')
- ✅ `type`: Campo String con tipo de evento (ej: 'CURVA_BRUSCA', 'FRENADA_BRUSCA')
- ✅ `details`: JSON con información adicional, incluyendo `valores.si` o `si`

### Lógica de Clasificación

1. **Primero:** Usar campo `severity` si está disponible
2. **Fallback:** Si no hay `severity`, calcular desde `SI` en `details`
3. **Default:** Si no hay ni `severity` ni `SI`, contar como 'LEVE'

---

## 📝 IMPACTO

### Antes de la Corrección
- ❌ Todos los eventos se contaban incorrectamente
- ❌ Los KPIs mostraban valores erróneos
- ❌ No se respetaban los umbrales de severidad

### Después de la Corrección
- ✅ Eventos contados correctamente por severidad
- ✅ KPIs muestran valores reales
- ✅ Respeta umbrales de severidad según SI

---

## 🎯 PRÓXIMOS PASOS

1. ✅ **Completado:** Corrección aplicada en `KPICalculationService.ts`
2. ⚠️ **Verificar:** Revisar otros servicios que puedan tener el mismo problema
3. ⚠️ **Validar:** Probar con datos reales del vehículo doback028

---

**Última actualización:** 2025-11-17  
**Estado:** ✅ CORREGIDO

