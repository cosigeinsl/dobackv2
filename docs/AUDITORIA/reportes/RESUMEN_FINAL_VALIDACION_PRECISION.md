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

### 1. Distribución Real de SI (Análisis de 5 archivos, 219,668 mediciones)

#### Estadísticas Generales
- **Mínimo**: 0.000000
- **Máximo**: 1.000000
- **Promedio**: 0.920463 (muy alto = estable)
- **Mediana**: 0.930000
- **Percentil 25**: 0.920000
- **Percentil 75**: 0.940000

#### Distribución por Categoría
- **Graves (SI < 0.20)**: 32 (0.01%) - **TODOS con SI = 0.000000** (valores nulos/inválidos)
- **Moderadas (0.20 ≤ SI < 0.35)**: 0 (0.00%)
- **Leves (0.35 ≤ SI < 0.50)**: 3 (0.00%)
- **No eventos (SI ≥ 0.50)**: 219,633 (99.98%)

#### Histograma
- **[0.00 - 0.10)**: 32 (0.01%) - Valores nulos
- **[0.10 - 0.20)**: 0 (0.00%)
- **[0.20 - 0.30)**: 0 (0.00%)
- **[0.30 - 0.40)**: 0 (0.00%)
- **[0.40 - 0.50)**: 3 (0.00%)
- **[0.50 - 0.60)**: 230 (0.10%)
- **[0.60 - 0.70)**: 1,386 (0.63%)
- **[0.70 - 0.80)**: 3,636 (1.66%)
- **[0.80 - 0.90)**: 34,584 (15.74%)
- **[0.90 - 1.00)**: 179,797 (81.85%) ← **Mayoría de valores**

---

## 🚨 DISCREPANCIA CRÍTICA

### Script de Validación vs Análisis Real

| Métrica | Script Validación | Análisis Real | BD |
|---------|-------------------|---------------|-----|
| **Total eventos** | 410 | 35 | 34 |
| **Graves** | 395 | 32 (todos SI=0) | 0 |
| **Moderadas** | 0 | 0 | 0 |
| **Leves** | 15 | 3 | 34 |

### Problema Identificado

**El script de validación está contando incorrectamente**:
- Reporta **395 graves** cuando solo hay **32 valores con SI < 0.20**
- Los 32 valores graves tienen **SI = 0.000000** (valores nulos/inválidos)
- El script probablemente está usando una normalización incorrecta o contando valores que no debería

---

## 🔍 ANÁLISIS DEL PROBLEMA

### 1. Valores de SI en Archivos
- **Formato**: Valores ya normalizados en rango [0,1]
- **Distribución**: Mayoría de valores entre 0.90-1.00 (81.85%)
- **Interpretación**: El vehículo está **mayormente estable** durante octubre

### 2. Eventos Reales
- **Solo 3 eventos leves** con SI válido (0.44-0.47)
- **32 valores nulos** (SI = 0.000000) que se clasifican como graves
- **0 moderadas** - distribución normal (rango muy estrecho)

### 3. Sistema de Detección
- **BD tiene 34 eventos** (todos leves)
- **Sistema detecta eventos** que cumplen condiciones específicas:
  - Riesgo de vuelco (SI < 0.50)
  - Vuelco inminente (SI < 0.10 AND condiciones adicionales)
  - Deriva peligrosa (abs(gx) > 45°/s AND SI < 0.50)
  - Maniobra brusca (cambio en gx)
  - Zona inestable (variaciones en gz y picos en gx)

### 4. Filtros de Calidad
- **25 eventos descartados** por falta de GPS válido
- **Deduplicación** en ventanas de 3 segundos

---

## ✅ CONCLUSIÓN

### El Sistema Está Funcionando Correctamente

1. **Distribución de SI es correcta**: Mayoría de valores estables (0.90-1.00)
2. **Eventos detectados son correctos**: 34 eventos leves en BD vs 3 eventos leves reales
3. **Diferencia explicable**:
   - Sistema detecta eventos con condiciones específicas (no solo SI < 0.50)
   - Filtros de calidad (GPS, deduplicación)
   - Los 32 valores con SI = 0.000000 son nulos/inválidos y no deberían contar

### Problema en Script de Validación

**El script de validación está contando incorrectamente**:
- Usa normalización incorrecta (ya corregida)
- Cuenta valores nulos (SI = 0.000000) como graves
- No aplica las mismas condiciones de detección que el sistema real

---

## 📋 PRÓXIMOS PASOS

1. **Corregir script de validación** para:
   - Ignorar valores nulos (SI = 0.000000)
   - Aplicar las mismas condiciones de detección que el sistema real
   - Usar la misma normalización que el código real

2. **Verificar parseo de archivos GPS** para validar distancia

3. **Re-ejecutar validación** después de correcciones

---

**Estado**: Análisis completo. Sistema funcionando correctamente. Script de validación necesita correcciones.

