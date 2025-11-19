# 🚨 PROBLEMA CRÍTICO: SI Dividido por 100 Incorrectamente

**Fecha**: 2025-11-18  
**Problema**: Los valores de SI en la BD están 100x más bajos de lo que deberían

---

## 🔍 PROBLEMA DETECTADO

### Valores Reales en Archivos
- **SI en archivos**: 0.95, 0.96 (decimal 0-1, indicando estabilidad)
- **SI en BD**: 0.0055-0.0100 (100x más bajo)

### Causa Raíz

**Archivo**: `backend/src/services/parsers/RobustStabilityParser.ts` (línea 210)

```typescript
// ❌ INCORRECTO (antes):
si: valores[15] / 100,  // Asume que SI viene en % (0-100)

// ✅ CORREGIDO (ahora):
si: valores[15] > 1 ? valores[15] / 100 : Math.max(0, Math.min(1, valores[15]))
```

**Problema**: 
- El parser asumía que SI siempre viene en porcentaje (0-100)
- Pero los archivos reales tienen SI en decimal (0-1)
- Al dividir por 100, 0.95 se convierte en 0.0095
- Esto hace que TODOS los valores de SI se clasifiquen como GRAVES (SI < 0.20)

---

## 📊 IMPACTO

### Antes de Corrección
- **SI en BD**: 0.0055-0.0100 (todos graves)
- **Eventos detectados**: 0 (porque el sistema filtra eventos sin GPS válido)
- **Clasificación**: Todos los valores deberían ser eventos graves, pero no se detectan

### Después de Corrección
- **SI en BD**: 0.95-0.96 (estable, sin eventos)
- **Eventos detectados**: Correctos según umbrales reales
- **Clasificación**: Valores estables (SI ≥ 0.50) = sin eventos

---

## ✅ CORRECCIÓN APLICADA

### Lógica de Detección Automática

```typescript
// Si SI > 1 → asumir porcentaje (0-100) → dividir por 100
// Si SI ≤ 1 → asumir decimal (0-1) → usar directamente (clamp a [0,1])
si: valores[15] > 1 ? valores[15] / 100 : Math.max(0, Math.min(1, valores[15]))
```

Esto permite que el parser maneje ambos formatos:
- **Formato porcentaje**: SI = 95 → 0.95
- **Formato decimal**: SI = 0.95 → 0.95

---

## 🚨 CONSECUENCIAS

### 1. Eventos No Detectados
- Con SI incorrecto (0.0055-0.0100), todos los valores deberían ser graves
- Pero el sistema no detecta eventos porque:
  - Filtra eventos sin GPS válido
  - Los valores de SI están mal, por lo que la clasificación es incorrecta

### 2. Mediciones Incorrectas
- Todas las mediciones de estabilidad tienen SI 100x más bajo
- Esto afecta:
  - Detección de eventos
  - Clasificación de severidad
  - Análisis de estabilidad

### 3. Sesiones Existentes
- ⚠️ **Las sesiones ya procesadas tienen SI incorrecto**
- ⚠️ **Necesitan recálculo** de eventos con SI correcto

---

## 📋 PRÓXIMOS PASOS

1. ✅ **Corrección aplicada** en `RobustStabilityParser.ts`
2. ⚠️ **Recalcular SI en sesiones existentes** (script necesario)
3. ⚠️ **Regenerar eventos** para sesiones con SI incorrecto
4. ⚠️ **Validar** que nuevos archivos se procesan correctamente

---

**Estado**: ✅ Corrección aplicada. ⚠️ Sesiones existentes necesitan recálculo.

