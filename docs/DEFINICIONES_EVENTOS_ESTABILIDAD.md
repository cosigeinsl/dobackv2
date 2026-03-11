# 📊 DEFINICIONES DE EVENTOS DE ESTABILIDAD

> **Documento de auditoría** - Extraído del código real en `backend/src/services/eventDetector.ts`
> **Última auditoría**: 2025-12-09

---

## 📋 REGLA FUNDAMENTAL: SI < 50%

**MANDAMIENTO M3.1**: Solo se genera un evento de estabilidad cuando el **SI (Stability Index) es inferior al 50%** (0.50 en escala [0,1]).

Si SI ≥ 50%, **no se genera ningún evento** independientemente de los valores de otras variables.

---

## 🎨 CLASIFICACIÓN DE SEVERIDAD

La severidad se clasifica automáticamente según el valor del SI (definido en `types/severity.ts`):

| Severidad   | Rango SI          | Color  | Descripción                    |
|-------------|-------------------|--------|--------------------------------|
| 🔴 GRAVE    | SI < 20%          | Rojo   | Pérdida crítica de estabilidad |
| 🟠 MODERADA | 20% ≤ SI < 35%    | Naranja| Estabilidad comprometida       |
| 🟡 LEVE     | 35% ≤ SI < 50%    | Amarillo| Alerta de estabilidad         |
| 🟢 SIN EVENTO| SI ≥ 50%         | Verde  | Estabilidad aceptable          |

### Función de clasificación (código real):

```typescript
// types/severity.ts
export const clasificarSeveridadPorSI = (si: number): Severity | null => {
  if (si >= 0.50) return null; // Sin evento
  if (si < 0.20) return Severity.GRAVE;
  if (si < 0.35) return Severity.MODERADA;
  return Severity.LEVE;
};
```

---

## 🚨 TIPOS DE EVENTOS Y SUS CONDICIONES

### 1. RIESGO_VUELCO

**Descripción**: Pérdida general de estabilidad

**Condición**:
```
SI < 0.50
```

**Severidad**: Según SI (GRAVE/MODERADA/LEVE)

**Código real**:
```typescript
function detectarRiesgoVuelco(measurement: any): EventoDetectado | null {
    const si = normalizeMeasurementSi(measurement.si);
    const severidad = clasificarSeveridadPorSI(si);
    if (!severidad) return null; // SI ≥ 0.50 → sin evento

    return {
        tipo: 'RIESGO_VUELCO',
        severidad,
        timestamp: measurement.timestamp,
        valores: { si },
        descripcion: `Pérdida general de estabilidad (SI=${(si * 100).toFixed(1)}%)`
    };
}
```

---

### 2. VUELCO_INMINENTE ⚠️

**Descripción**: Situación crítica de vuelco inminente

**Condición**:
```
SI < 10% AND (|roll| > 10° OR |gx| > 30°/s)
```

**Severidad**: 🔴 GRAVE (forzado, independiente del SI)

**Código real**:
```typescript
function detectarVuelcoInminente(measurement: any): EventoDetectado | null {
    const si = normalizeMeasurementSi(measurement.si);
    const roll = measurement.roll || 0;
    const gx = measurement.gx || 0;

    if (si < 0.10 && (Math.abs(roll) > 10 || Math.abs(gx) > 30)) {
        return {
            tipo: 'VUELCO_INMINENTE',
            severidad: 'GRAVE', // Forzado
            timestamp: measurement.timestamp,
            valores: { si, roll, gx },
            descripcion: `⚠️ VUELCO INMINENTE: SI=${(si * 100).toFixed(1)}%, Roll=${roll.toFixed(1)}°, gx=${gx.toFixed(1)}°/s`
        };
    }
    return null;
}
```

---

### 3. DERIVA_PELIGROSA

**Descripción**: Sobreviraje o pérdida de tracción lateral

**Condición**:
```
|gx| > 45°/s AND SI < 50%
```

**Severidad**: Según SI (o GRAVE si sostenido >2s)

**Código real**:
```typescript
function detectarDerivaPeligrosa(measurement: any, sostenido: boolean = false): EventoDetectado | null {
    const gx = measurement.gx || 0;
    const si = normalizeMeasurementSi(measurement.si);

    if (Math.abs(gx) > 45) {
        let severidad = sostenido ? 'GRAVE' : clasificarSeveridadPorSI(si);
        if (!severidad) return null; // SI ≥ 0.50 → sin evento

        return {
            tipo: 'DERIVA_PELIGROSA',
            severidad,
            timestamp: measurement.timestamp,
            valores: { gx, si },
            descripcion: `Sobreviraje o pérdida de tracción: gx=${gx.toFixed(1)}°/s, SI=${(si * 100).toFixed(1)}%`
        };
    }
    return null;
}
```

---

### 4. MANIOBRA_BRUSCA

**Descripción**: Frenazo, aceleración o cambio de dirección violento

**Condición**:
```
(cambioGx > 100°/s²) OR (|ay| > 3.0 m/s²)
```

**Variables**:
- `cambioGx`: Cambio en velocidad angular lateral respecto a medición anterior
- `ay`: Aceleración lateral (m/s²)

**Severidad**: Según SI

**Código real**:
```typescript
function detectarManiobraBrusca(measurement: any, gxAnterior?: number): EventoDetectado | null {
    const ay = measurement.ay || 0;
    const gx = measurement.gx || 0;
    const si = normalizeMeasurementSi(measurement.si);

    const cambioGx = gxAnterior !== undefined ? Math.abs(gx - gxAnterior) : 0;
    const aceleracionAlta = Math.abs(ay) > 3.0; // 3.0 m/s²

    if (cambioGx > 100 || aceleracionAlta) {
        const severidad = clasificarSeveridadPorSI(si);
        if (!severidad) return null;

        return {
            tipo: 'MANIOBRA_BRUSCA',
            severidad,
            timestamp: measurement.timestamp,
            valores: { ay, gx, si },
            descripcion: `Frenazo o cambio violento: ay=${ay.toFixed(0)}mg, Δgx=${cambioGx.toFixed(0)}°/s²`
        };
    }
    return null;
}
```

---

### 5. CURVA_ESTABLE ✅

**Descripción**: Maniobra controlada y segura (positivo)

**Condición**:
```
|ay| > 2.0 m/s² AND SI > 60% AND |roll| < 8°
```

**Severidad**: 🟢 NORMAL

**Nota**: Este evento NO se incluye en la lista de problemas porque indica conducción correcta.

---

### 6. CAMBIO_CARGA

**Descripción**: Modificación del centro de gravedad

**Condición**:
```
Δroll > 10% AND ΔSI > 10% AND SI < 50%
```

**Variables**:
- `Δroll`: Cambio porcentual en roll respecto a medición anterior
- `ΔSI`: Cambio porcentual en SI respecto a medición anterior

**Severidad**: 
- MODERADA si ΔSI > 20%
- LEVE si ΔSI ≤ 20%

---

### 7. DERIVA_LATERAL_SIGNIFICATIVA

**Descripción**: Deslizamiento lateral detectado por diferencia entre yaw rate real y esperado

**Condición**:
```
|gz - (ay / v)| > 0.15 AND SI < 50% AND v ≥ 5 km/h
```

**Variables**:
- `gz`: Velocidad angular en Z (yaw rate real)
- `ay`: Aceleración lateral (m/s²)
- `v`: Velocidad (km/h convertida a m/s)
- Fórmula: yaw_esperado = ay / v_ms

**Severidad**: Según SI

---

### 8. ZONA_INESTABLE

**Descripción**: Terreno irregular o vibraciones intensas

**Condición** (EventDetectorWithGPS, umbral corregido 2026-03):
```
|gz| > 50 °/s AND SI < 50%
```
Nota: gz en °/s (parser divide por 100). Legacy eventDetector usa maxVariacionGz > 50°/s en ventana de 5 puntos.

**Severidad**: 🟡 LEVE (siempre)

---

## 🔄 DEDUPLICACIÓN DE EVENTOS

Los eventos se deduplican para evitar saturación:

1. **Ventana temporal**: 3 segundos
2. **Regla**: Si hay 2 eventos del mismo tipo en ≤3s, se mantiene el de mayor severidad
3. **Prioridad de detección**:
   - VUELCO_INMINENTE (máxima prioridad)
   - RIESGO_VUELCO GRAVE
   - DERIVA_PELIGROSA
   - MANIOBRA_BRUSCA
   - CAMBIO_CARGA
   - ZONA_INESTABLE

---

## 📍 CORRELACIÓN CON GPS

Todo evento requiere correlación GPS (ventana ±30 segundos):
- Si no hay GPS correlacionado, el evento se **descarta**
- Se añade `lat`, `lon` y `velocity` del punto GPS más cercano

---

## 📁 ARCHIVOS FUENTE

| Archivo | Descripción |
|---------|-------------|
| `backend/src/services/eventDetector.ts` | Lógica principal de detección |
| `backend/src/types/severity.ts` | Enum y clasificación de severidad |
| `backend/src/services/StabilityEventService.ts` | Wrapper para post-procesamiento |

---

## ⚠️ ADVERTENCIAS

1. El SI viene normalizado del parser en escala [0,1]
2. Si llega como porcentaje (1-100), se divide entre 100
3. Los valores de aceleración (ay) vienen en m/s² (ya no en mg)
4. Los eventos sin GPS válido NO se guardan en BD


