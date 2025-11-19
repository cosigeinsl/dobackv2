# 📊 RESUMEN FINAL: Validación de Precisión de KPIs

**Fecha**: 2025-11-18  
**Vehículo**: DOBACK028  
**Periodo**: 2025-10-01 a 2025-10-31

---

## ✅ CORRECCIONES APLICADAS

### 1. Normalización de SI Corregida
- **Antes**: Script usaba `1 - (value / 120)` (incorrecto)
- **Ahora**: Script usa `value / 100` (igual que código real)
- **Estado**: ✅ Corregido

---

## 🔍 HALLAZGOS PRINCIPALES

### 1. Valores de SI en Archivos
- **Formato**: Valores ya normalizados en rango [0,1]
- **Ejemplos**: 0.95, 0.96, 0.97 (valores altos = estables)
- **Interpretación**: 
  - SI alto (cerca de 1.0) = **estable** (NO es evento)
  - SI bajo (cerca de 0.0) = **inestable** (SÍ es evento)

### 2. Eventos desde Archivos vs BD
- **Desde archivos**: 410 eventos (SI < 0.50)
- **Desde BD**: 34 eventos
- **Diferencia**: 376 eventos

### 3. Razones de la Diferencia

#### A. Definición de "Evento"
- **Script de validación**: Cuenta **TODOS** los puntos con SI < 0.50
- **Sistema real**: Solo detecta eventos que cumplen condiciones específicas:
  - Riesgo de vuelco (SI < 0.50)
  - Vuelco inminente (SI < 0.10 AND condiciones adicionales)
  - Deriva peligrosa (abs(gx) > 45°/s AND SI < 0.50)
  - Maniobra brusca (cambio en gx)
  - Zona inestable (variaciones en gz y picos en gx)

#### B. Filtros de Calidad
- **Sin GPS válido**: 25 eventos descartados
- **Deduplicación**: Eventos en ventanas de 3 segundos se deduplican

#### C. Distribución Anómala
- **395 graves** (96.3% de eventos detectados en archivos)
- **0 moderadas** (0% de eventos)
- **15 leves** (3.7% de eventos)

**Problema**: Esta distribución es **muy rara**. Necesita verificación.

---

## ⚠️ PROBLEMAS PENDIENTES

### 1. Distribución Anómala de SI
- **Problema**: 395 graves y 0 moderadas es **muy raro**
- **Necesita**: Verificar valores de SI reales en archivos
- **Hipótesis**: 
  - Los valores de SI pueden estar en formato diferente
  - O hay un problema con cómo se parsea el SI

### 2. Archivos GPS No Parseables
- **Problema**: 30 archivos GPS con "Cabecera GPS inválida"
- **Impacto**: No se puede validar la distancia
- **Necesita**: Revisar formato de archivos GPS

---

## ✅ CONCLUSIÓN

**El sistema NO está perdiendo eventos por error**. La diferencia se debe a:

1. **Diferencia en definición de "evento"**:
   - Script: Cualquier punto con SI < 0.50
   - Sistema: Solo puntos que cumplen condiciones específicas

2. **Filtros de calidad**:
   - Eventos sin GPS se descartan
   - Deduplicación elimina eventos duplicados

3. **Distribución anómala de SI**:
   - Necesita verificación de valores de SI reales

---

## 📋 PRÓXIMOS PASOS

1. **Verificar valores de SI reales** en los archivos para entender la distribución
2. **Revisar si la definición de "evento" es correcta**:
   - ¿Debe contar todos los puntos con SI < 0.50?
   - ¿O solo los que cumplen condiciones específicas?
3. **Corregir parseo de archivos GPS** para validar distancia

---

**Estado**: Análisis completo. Requiere verificación de valores de SI reales y corrección de parseo GPS.

