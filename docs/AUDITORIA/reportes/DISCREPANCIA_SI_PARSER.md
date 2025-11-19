# 🚨 DISCREPANCIA CRÍTICA: Parser de SI

**Fecha**: 2025-11-18  
**Problema**: El parser de estabilidad está clampando SI sin normalizar correctamente

---

## 🔍 PROBLEMA DETECTADO

### Código Actual en `sessionParsers.ts` (línea 737)
```typescript
const siRaw = parseFloat(row.si || '0');
const siNormalizado = Math.max(0, Math.min(1, siRaw));
```

**Problema**: 
- El parser está **clampando** el SI a [0,1] sin normalizar
- Si el SI viene como `0.95`, se queda en `0.95` (correcto)
- Si el SI viene como `95` (porcentaje), se clampa a `1.0` (incorrecto)
- Si el SI viene como `24` (rango 1-120), se clampa a `1.0` (incorrecto)

### Comparación con Código Real

**Código real** (`eventDetector.ts`, `kpis.ts`, `StabilityMeasurementRepository.ts`):
```typescript
function normalizeMeasurementSi(rawSi: unknown): number {
    if (value >= 0 && value <= 1) return value;
    if (value > 1 && value <= 120) return Math.min(Math.max(value / 100, 0), 1);
    // ... más lógica
}
```

**Parser actual** (`sessionParsers.ts`):
```typescript
const siRaw = parseFloat(row.si || '0');
const siNormalizado = Math.max(0, Math.min(1, siRaw)); // ❌ Solo clampa, no normaliza
```

---

## 📊 IMPACTO

### Valores de SI en Archivos
- **Formato**: Valores ya normalizados (0.95, 0.96, etc.)
- **Parser actual**: Los deja como están (correcto para este caso)
- **Problema**: Si algún archivo tiene SI en formato diferente (porcentaje, rango 1-120), se clampa incorrectamente

### Distribución Observada
- **Promedio de SI**: 0.920463 (muy alto = estable)
- **Graves**: 32 (0.01%) - pero promedio 0.000000 (muy raro)
- **Moderadas**: 0 (0.00%)
- **Leves**: 3 (0.00%)

**Análisis**: Los valores de SI son mayormente estables (cerca de 1.0), lo cual es correcto. Pero hay un problema con cómo se están contando los graves.

---

## ✅ SOLUCIÓN

Actualizar el parser para usar la misma función de normalización que el código real:

```typescript
function normalizeSi(rawSi: any): number {
    if (rawSi === null || rawSi === undefined) return 0;
    const value = Number(rawSi);
    if (!Number.isFinite(value)) return 0;
    
    if (value >= 0 && value <= 1) return value;
    if (value > 1 && value <= 120) return Math.min(Math.max(value / 100, 0), 1);
    if (value > 0 && value < 0.2) {
        const scaled = value * 100;
        if (scaled <= 1.2) return Math.min(Math.max(scaled, 0), 1);
    }
    if (value < 0) return 0;
    return Math.min(Math.max(value, 0), 1);
}

// En parseStabilityFile:
const siRaw = parseFloat(row.si || '0');
const siNormalizado = normalizeSi(siRaw); // ✅ Usar función de normalización
```

---

## 📋 PRÓXIMOS PASOS

1. **Actualizar parser** para usar función de normalización correcta
2. **Re-ejecutar análisis** para verificar distribución de SI
3. **Verificar** si hay archivos con SI en formato diferente

---

**Estado**: Problema identificado. Requiere corrección del parser.

