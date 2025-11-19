# 🚨 PROBLEMA CRÍTICO: Normalización de SI Incorrecta

**Fecha**: 2025-11-18  
**Problema**: El script de validación usa una fórmula de normalización diferente al código real

---

## 🔍 PROBLEMA DETECTADO

### ❌ Script de Validación (INCORRECTO)
```typescript
// backend/src/scripts/auditoria/validar-precision-kpis-desde-archivos.ts
function normalizeSi(rawSi: number | null | undefined): number | null {
    // Si SI está en rango 1-120, normalizar a 0-1
    if (value > 1 && value <= 120) {
        return 1 - (value / 120);  // ❌ INCORRECTO
    }
}
```

### ✅ Código Real (CORRECTO)
```typescript
// backend/src/services/eventDetector.ts
// backend/src/routes/kpis.ts
// backend/src/repositories/StabilityMeasurementRepository.ts
function normalizeMeasurementSi(rawSi: unknown): number {
    // Valores almacenados como porcentajes (90 → 0.9)
    if (value > 1 && value <= 120) {
        return Math.min(Math.max(value / 100, 0), 1);  // ✅ CORRECTO
    }
}
```

---

## 📊 IMPACTO DEL ERROR

### Ejemplo 1: SI = 20
- **Script (incorrecto)**: `1 - (20/120) = 0.833` → NO es grave (0.833 > 0.20)
- **Código real**: `20/100 = 0.20` → NO es grave (0.20 >= 0.20, umbral es < 0.20)

### Ejemplo 2: SI = 24
- **Script (incorrecto)**: `1 - (24/120) = 0.80` → NO es grave (0.80 > 0.20)
- **Código real**: `24/100 = 0.24` → NO es grave (0.24 > 0.20)

### Ejemplo 3: SI = 80
- **Script (incorrecto)**: `1 - (80/120) = 0.333` → MODERADA (0.20 ≤ 0.333 < 0.35)
- **Código real**: `80/100 = 0.80` → NO es evento (0.80 >= 0.50)

### Ejemplo 4: SI = 96
- **Script (incorrecto)**: `1 - (96/120) = 0.20` → GRAVE (0.20 < 0.20... espera, 0.20 NO es < 0.20)
- **Código real**: `96/100 = 0.96` → NO es evento (0.96 >= 0.50)

---

## 🔍 ANÁLISIS DEL PROBLEMA

El script está **invirtiendo** la normalización:
- **Script**: `1 - (value / 120)` → Valores altos (cerca de 120) se convierten en valores bajos (cerca de 0)
- **Código real**: `value / 100` → Valores altos (cerca de 120) se convierten en valores altos (cerca de 1.2, pero clamp a 1.0)

Esto explica por qué:
- **395 graves en archivos**: El script está clasificando incorrectamente eventos como graves
- **0 graves en BD**: El código real está clasificando correctamente (probablemente no hay eventos graves reales)

---

## ✅ SOLUCIÓN

Corregir la función de normalización en el script de validación para que use la misma fórmula que el código real:

```typescript
function normalizeSi(rawSi: number | null | undefined): number | null {
    if (rawSi === null || rawSi === undefined) return null;
    const value = Number(rawSi);
    if (!Number.isFinite(value)) return null;
    
    // Si SI está en rango 0-1, usarlo directamente
    if (value >= 0 && value <= 1) return value;
    
    // ✅ CORREGIDO: Valores almacenados como porcentajes (90 → 0.9)
    if (value > 1 && value <= 120) {
        return Math.min(Math.max(value / 100, 0), 1);
    }
    
    // Valores muy pequeños (0.009 → 0.9) se escalan cuando el resultado permanece bajo 1.2
    if (value > 0 && value < 0.2) {
        const scaled = value * 100;
        if (scaled <= 1.2) {
            return Math.min(Math.max(scaled, 0), 1);
        }
    }
    
    if (value < 0) return 0;
    
    return Math.min(Math.max(value, 0), 1);
}
```

---

## 📋 PRÓXIMOS PASOS

1. **Corregir el script de validación** con la fórmula correcta
2. **Re-ejecutar la validación** para obtener resultados correctos
3. **Analizar los resultados reales** después de la corrección

---

**Estado**: Error crítico detectado. Requiere corrección inmediata.

