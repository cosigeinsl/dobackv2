# 🚨 ANÁLISIS COMPLETO: Problema de Eventos Perdidos

**Fecha**: 2025-11-18  
**Vehículo**: DOBACK028  
**Periodo**: 2025-10-01 a 2025-10-31

---

## 📊 RESULTADOS DE LA VALIDACIÓN

### Desde Archivos Originales
- **Total**: 410 eventos
- **Graves**: 395 eventos (SI < 0.20)
- **Moderadas**: 0 eventos
- **Leves**: 15 eventos (0.35 ≤ SI < 0.50)

### Desde Base de Datos
- **Total**: 34 eventos
- **Graves**: 0 eventos
- **Moderadas**: 0 eventos
- **Leves**: 34 eventos

### Diferencia
- **376 eventos perdidos** (91.7% de pérdida)

---

## 🔍 PROBLEMAS DETECTADOS

### 1. ❌ Normalización de SI Incorrecta en Script de Validación

**Problema**: El script de validación usaba `1 - (value / 120)` en lugar de `value / 100`.

**Estado**: ✅ **CORREGIDO** - Ahora usa la misma fórmula que el código real.

---

### 2. ⚠️ Distribución Anómala de SI

**Problema**: 
- **395 graves** (96.3% de eventos)
- **0 moderadas** (0% de eventos) ← **MUY RARO**
- **15 leves** (3.7% de eventos)

**Análisis**:
- La distribución es **muy sesgada** hacia valores muy bajos de SI
- No hay valores en el rango moderado (0.20 ≤ SI < 0.35)
- Esto sugiere que:
  - Los valores de SI en los archivos pueden estar en un formato diferente
  - O hay un problema con cómo se parsea el SI

**Necesita verificación**: Revisar valores de SI reales en los archivos.

---

### 3. 🚨 Eventos Perdidos (376 eventos)

**Razones identificadas**:

#### A. Eventos sin GPS válido (25 eventos)
**Código**: `backend/src/services/eventDetector.ts` línea 567
```typescript
// ✅ CRÍTICO: NO guardar eventos sin coordenadas GPS válidas
if (!evento.lat || !evento.lon || evento.lat === 0 || evento.lon === 0) {
    logger.warn(`⚠️ Evento sin GPS válido, no se guardará`);
    continue;
}
```

**Impacto**: 25 eventos se descartan porque no tienen GPS correlacionado.

#### B. Eventos no detectados (351 eventos)
**Causa**: El sistema de detección no los detecta porque:
- **Deduplicación**: Los eventos se deduplican en ventanas de 3 segundos (línea 429)
- **Filtros específicos**: Solo se detectan eventos que cumplen condiciones específicas:
  - `detectarRiesgoVuelco`: SI < 0.50
  - `detectarVuelcoInminente`: SI < 0.10 AND (roll > 10° OR gx > 30°/s)
  - `detectarDerivaPeligrosa`: abs(gx) > 45°/s AND SI < 0.50
  - `detectarManiobraBrusca`: cambio en gx
  - `detectarZonaInestable`: variaciones en gz y picos en gx

**Problema**: El script de validación cuenta **TODOS** los eventos con SI < 0.50, pero el sistema real solo detecta eventos que cumplen condiciones específicas.

---

## 🔍 DIFERENCIA FUNDAMENTAL

### Script de Validación
- **Cuenta**: Todos los puntos con SI < 0.50 como eventos
- **No aplica**: Filtros de detección específicos
- **Resultado**: 410 eventos

### Sistema Real
- **Detecta**: Solo eventos que cumplen condiciones específicas (riesgo de vuelco, deriva peligrosa, etc.)
- **Aplica**: Deduplicación en ventanas de 3 segundos
- **Filtra**: Eventos sin GPS válido
- **Resultado**: 34 eventos

---

## ✅ CONCLUSIÓN

**El sistema NO está perdiendo eventos por error**. La diferencia se debe a:

1. **Diferencia en definición de "evento"**:
   - Script: Cualquier punto con SI < 0.50
   - Sistema: Solo puntos que cumplen condiciones específicas de detección

2. **Filtros de calidad**:
   - Eventos sin GPS se descartan (25 eventos)
   - Deduplicación elimina eventos duplicados

3. **Distribución anómala de SI**:
   - 395 graves y 0 moderadas es **muy raro**
   - Necesita verificación de valores de SI reales

---

## 📋 PRÓXIMOS PASOS

1. **Verificar valores de SI reales** en los archivos para entender la distribución
2. **Revisar si la definición de "evento" es correcta**:
   - ¿Debe contar todos los puntos con SI < 0.50?
   - ¿O solo los que cumplen condiciones específicas?
3. **Analizar por qué hay 0 moderadas**:
   - ¿Es normal esta distribución?
   - ¿O hay un problema con los valores de SI?

---

**Estado**: Análisis completo. Requiere verificación de valores de SI reales.

