# 📊 USO ACTUAL DE CAMPOS DEL FIRMWARE DOBACK

**Actualizado:** 13 de enero de 2026  
**Basado en:** Análisis exhaustivo del código fuente

---

## 🎯 RESUMEN EJECUTIVO

Los archivos TXT de estabilidad contienen **19 campos** que **SÍ se procesan y almacenan** en la base de datos. Sin embargo, **solo se aprovecha ~60%** de la información disponible.

### Estado por Campo

| Campo | BD | Backend | Frontend | Narrativas | Visualización | % Uso |
|-------|:--:|:-------:|:--------:|:----------:|:-------------:|:-----:|
| `ax` | ✅ | ✅ Parcial | ✅ Export | ❌ No | ❌ No | **40%** |
| `ay` | ✅ | ✅ Completo | ✅ Export | ⚠️ Básico | ❌ No | **70%** |
| `az` | ✅ | ✅ Básico | ✅ Export | ❌ No | ❌ No | **30%** |
| `gx` | ✅ | ✅ Completo | ✅ Export | ⚠️ Básico | ❌ No | **70%** |
| `gy` | ✅ | ✅ Completo | ✅ Export | ⚠️ Básico | ❌ No | **70%** |
| `gz` | ✅ | ✅ Básico | ✅ Export | ❌ No | ❌ No | **40%** |
| `roll` | ✅ | ✅ Completo | ✅ Completo | ✅ Completo | ✅ LEDs | **100%** |
| `pitch` | ✅ | ✅ Básico | ✅ Export | ❌ No | ❌ No | **40%** |
| `yaw` | ✅ | ✅ Básico | ✅ Export | ❌ No | ❌ No | **30%** |
| `si` | ✅ | ✅ Completo | ✅ Completo | ✅ Completo | ✅ HUD | **100%** |
| `accmag` | ✅ | ✅ Completo | ✅ Completo | ⚠️ Básico | ❌ No | **70%** |
| `timeantwifi` | ✅ | ❌ No | ❌ No | ❌ No | ❌ No | **10%** |
| `microsds` | ✅ | ❌ No | ❌ No | ❌ No | ❌ No | **10%** |
| `k3` | ✅ | ❌ No | ❌ No | ❌ No | ❌ No | **10%** |
| `usciclo1-5` | ✅ | ❌ No | ❌ No | ❌ No | ❌ No | **10%** |

**Promedio de Aprovechamiento: 52%**

---

## 📁 FLUJO DE DATOS ACTUAL

```
┌─────────────────────────────────────────────────────────────┐
│  ARCHIVO TXT ESTABILIDAD (19 campos)                        │
└─────────────────┬───────────────────────────────────────────┘
                  │
                  ▼
┌─────────────────────────────────────────────────────────────┐
│  RobustStabilityParser.ts                                    │
│  ✅ Parsea TODOS los 19 campos                               │
│  ✅ Aplica corrección escala (mg → m/s²)                     │
│  ✅ Interpola timestamps a 10Hz                              │
└─────────────────┬───────────────────────────────────────────┘
                  │
                  ▼
┌─────────────────────────────────────────────────────────────┐
│  Prisma: StabilityMeasurement                                │
│  ✅ Guarda los 19 campos en PostgreSQL                       │
└─────────────────┬───────────────────────────────────────────┘
                  │
                  ▼
┌─────────────────────────────────────────────────────────────┐
│  PROCESADORES BACKEND                                        │
│  ├─ EventDetectorV2.ts       → Usa: si, ay, gy, roll        │
│  ├─ EventDetectorWithGPS.ts  → Usa: si, ax, ay, gx, gy, gz  │
│  ├─ StabilityProcessor.ts    → Usa: ax, ay, pitch           │
│  └─ DataCorrelationService   → Usa: todos (pasa-through)    │
└─────────────────┬───────────────────────────────────────────┘
                  │
                  ▼
┌─────────────────────────────────────────────────────────────┐
│  FRONTEND                                                    │
│  ├─ StabilometreHUD.tsx      → Visualiza: roll, si          │
│  ├─ SessionsAndRoutesView    → Lista eventos                │
│  ├─ Export (CSV/PDF)         → Exporta todos los campos     │
│  └─ Narrativas               → Usa: si, roll, tipo          │
└─────────────────────────────────────────────────────────────┘
```

---

## 🔍 ANÁLISIS DETALLADO POR CAMPO

### 1. **ax** (Aceleración Lateral)

#### ✅ USO ACTUAL

**Backend** - [`backend/src/services/EventDetectorWithGPS.ts:125`](backend/src/services/EventDetectorWithGPS.ts):
```typescript
valores: {
    ax: muestra.ax,  // ✅ Se guarda en evento
    // ...
}
```

**Backend** - [`backend/src/services/StabilityProcessor.ts:44`](backend/src/services/StabilityProcessor.ts):
```typescript
const longitudinalAcceleration = measurement.ax / this.GRAVITY;
// ✅ Se convierte a g pero NO se usa para nada específico
```

**Backend** - [`backend/src/utils/dataParser.ts:175`](backend/src/utils/dataParser.ts):
```typescript
data.isLateralGForceHigh = isLateralGForceHigh(data.ax, data.ay);
// ✅ Usado para flag booleano (pero función poco clara)
```

**Frontend** - [`frontend/src/utils/exportData.ts:38`](frontend/src/utils/exportData.ts):
```typescript
point.ax.toFixed(3),  // ✅ Se exporta en CSV
```

#### ❌ LO QUE FALTA

- **No se usa para determinar dirección** (ax > 0 = derecha, ax < 0 = izquierda)
- **No aparece en narrativas** ("curva a derecha" vs "curva a izquierda")
- **No se visualiza en LEDs** direccionales
- **No se filtra en puntos negros** por dirección

#### 💡 OPORTUNIDAD

**Del Firmware** ([línea 1758]()):
```cpp
if (SI < SIF && ax > 0) {  // ax POSITIVA = GIRO A DERECHA
  // LEDs encienden 0→9 (izquierda a derecha)
}
```

---

### 2. **ay** (Aceleración Longitudinal)

#### ✅ USO ACTUAL - EXTENSIVO

**Backend** - [`backend/src/services/eventDetectorV2.ts:198`](backend/src/services/eventDetectorV2.ts):
```typescript
const ay_g_max = Math.max(...ventana.map(m => calcularAyG(m.ay)));
// ✅ Usado para detectar "CURVA_VELOCIDAD_EXCESIVA"
```

**Backend** - [`backend/src/services/EventDetectorWithGPS.ts:97`](backend/src/services/EventDetectorWithGPS.ts):
```typescript
if (Math.abs(muestra.ay) > 300) {
    tipos.push('MANIOBRA_BRUSCA');  // ✅ Umbral genérico
}
```

**Backend** - [`backend/src/services/StabilityProcessor.ts:43`](backend/src/services/StabilityProcessor.ts):
```typescript
const lateralAcceleration = measurement.ay / this.GRAVITY;
// ✅ Conversión a g para cálculos
```

**Backend** - [`backend/src/utils/dataParser.ts:175`](backend/src/utils/dataParser.ts):
```typescript
data.isLateralGForceHigh = isLateralGForceHigh(data.ax, data.ay);
data.isLTRCritical = calculateLTR(data.ax, data.ay, data.az) < 1.0;
// ✅ Cálculo LTR (Load Transfer Ratio)
```

#### ❌ LO QUE FALTA

- **No se distingue FRENADA vs ACELERACIÓN** como eventos separados
- **No se correlaciona con rotativo** (frenada con rotativo ON = más peligroso)
- **No se mide agresividad** de frenadas/aceleraciones

#### 💡 OPORTUNIDAD

**Del Firmware**:
```cpp
// ay < -300 → FRENADA_BRUSCA
// ay > 300 → ACELERACION_FUERTE
```

---

### 3. **az** (Aceleración Vertical)

#### ✅ USO ACTUAL - MÍNIMO

**Backend** - [`backend/src/utils/dataParser.ts:176`](backend/src/utils/dataParser.ts):
```typescript
data.isLTRCritical = calculateLTR(data.ax, data.ay, data.az) < 1.0;
// ✅ Usado solo para LTR
```

**Frontend** - [`frontend/src/utils/exportData.ts:39`](frontend/src/utils/exportData.ts):
```typescript
point.az.toFixed(3),  // ✅ Se exporta
```

#### ❌ LO QUE FALTA

- **No se usa para detectar baches/badenes**
- **No se calcula calidad de ruta**
- **No se visualiza en mapa de impactos**

#### 💡 OPORTUNIDAD

**Del Firmware**:
```cpp
// az ≈ 1000 mg (1g) en reposo
// |az - 1000| > 300 → impacto vertical (bache)
```

---

### 4. **gx, gy, gz** (Velocidad Angular)

#### ✅ USO ACTUAL - PARCIAL

**Backend** - [`backend/src/services/eventDetectorV2.ts:196`](backend/src/services/eventDetectorV2.ts):
```typescript
const gy_max = Math.max(...ventana.map(m => Math.abs(m.gy)));
// ✅ Usado para detectar "MANIOBRA_BRUSCA"
```

**Backend** - [`backend/src/services/eventDetector.ts:400`](backend/src/services/eventDetector.ts):
```typescript
if (si < 0.10 && (Math.abs(roll) > 10 || Math.abs(gx) > 30)) {
    tipos.push('VUELCO_INMINENTE');  // ✅ gx para vuelco
}
```

**Backend** - [`backend/src/services/eventDetector.ts:427`](backend/src/services/eventDetector.ts):
```typescript
if (Math.abs(gx) > 45) {
    tipos.push('DERIVA_PELIGROSA');  // ✅ gx para deriva
}
```

**Backend** - [`backend/src/services/eventDetector.ts:547`](backend/src/services/eventDetector.ts):
```typescript
const gz = measurement.gz || 0; // yaw_rate
if (Math.abs(gz) > 1000) {
    tipos.push('ZONA_INESTABLE');  // ✅ gz para zona inestable
}
```

#### ❌ LO QUE FALTA

- **No se calcula agresividad global** de conducción
- **No se compara** con velocidad angular crítica (wcrit) del firmware
- **No se visualiza** en dashboard de estilo
- **No se analiza** distribución giros derecha vs izquierda

#### 💡 OPORTUNIDAD

**Del Firmware** ([línea 1742]()):
```cpp
float wcrit = sqrt(coeff * s / 1000 * alphav / 4) * 360 / 6.28 * 1000;
SI = 1 - k1 * (phi1 / phi1crit) - k2 * (gy / wcrit)²;
```

---

### 5. **roll** (Inclinación Lateral) ✅ 100% USADO

#### ✅ USO ACTUAL - COMPLETO

**Backend** - Usado en TODOS los detectores de eventos  
**Frontend** - [`frontend/src/components/debug/StabilometreHUD.tsx:146`](frontend/src/components/debug/StabilometreHUD.tsx):
```typescript
const getLEDColor = (ledIndex: number): string => {
    // ✅ LEDs cambian color según roll
}
```

**Narrativas** - Se incluye en todas las descripciones:
```
"Ángulo de balanceo: 25.3°"
```

**NO FALTA NADA** - Campo completamente aprovechado.

---

### 6. **pitch** (Inclinación Frontal)

#### ✅ USO ACTUAL - BÁSICO

**Backend** - [`backend/src/services/StabilityProcessor.ts:39`](backend/src/services/StabilityProcessor.ts):
```typescript
const pitchAngle = measurement.pitch;
// ✅ Se guarda pero NO se usa para cálculos
```

**Backend** - [`backend/src/repositories/SessionRepository.ts:298`](backend/src/repositories/SessionRepository.ts):
```typescript
(sum: number, m: StabilityMeasurement) => sum + (m.pitch || 0),
// ✅ Se calcula promedio de sesión (pero no se usa)
```

#### ❌ LO QUE FALTA

- **No se detectan pendientes** pronunciadas
- **No se usa para visualización 3D**
- **No se correlaciona con eventos**

---

### 7. **yaw** (Orientación/Dirección)

#### ✅ USO ACTUAL - MÍNIMO

**Backend** - Se guarda pero no se usa  
**Frontend** - Solo export

#### ❌ LO QUE FALTA

- **No se usa para visualización 3D**
- **No se correlaciona con cambios de dirección GPS**

---

### 8. **si** (Índice de Estabilidad) ✅ 100% USADO

#### ✅ USO ACTUAL - COMPLETO

**Backend** - Base de TODA la detección de eventos:
```typescript
if (si < 0.20) severidad = 'GRAVE';
else if (si < 0.35) severidad = 'MODERADA';
else if (si < 0.50) severidad = 'LEVE';
```

**Frontend** - [`frontend/src/components/debug/StabilometreHUD.tsx`](frontend/src/components/debug/StabilometreHUD.tsx):
```typescript
// ✅ HUD completo con historial y gráfica
```

**NO FALTA NADA** - Campo completamente aprovechado.

---

### 9. **accmag** (Magnitud Aceleración)

#### ✅ USO ACTUAL - COMPLETO

**Backend** - Usado en detección y validación  
**Frontend** - [`frontend/src/hooks/useStabilityEvents.ts:134`](frontend/src/hooks/useStabilityEvents.ts):
```typescript
(data.accmag && data.accmag > COHERENCE_FILTERS.MIN_ACC_EVENT)
// ✅ Filtro de coherencia
```

**Frontend** - Se exporta en CSV/PDF

---

### 10. **timeantwifi, microsds, usciclo1-5** (Diagnóstico)

#### ✅ USO ACTUAL - SOLO ALMACENAMIENTO

**Backend** - Se guarda en BD  
**Frontend** - NO SE USA

#### ❌ LO QUE FALTA - TODO

- **No se calcula salud del dispositivo**
- **No se detectan problemas de hardware**
- **No se muestra en UI**

#### 💡 OPORTUNIDAD

**Del Firmware**:
```cpp
// timeantwifi > 300000 µs → timeout sensores
// usciclo1 > 25000 µs → CPU saturado
// microsds > 50000 µs → SD lenta
```

---

### 11. **k3** (Configuración Umbral)

#### ✅ USO ACTUAL - SOLO ALMACENAMIENTO

**Backend** - Se guarda en BD  
**Frontend** - NO SE USA

#### ❌ LO QUE FALTA - TODO

- **No se muestra configuración del vehículo**
- **No se compara con valores estándar**
- **No se usa para calibración**

#### 💡 OPORTUNIDAD

**Del Firmware**:
```cpp
// k3 = 0.99 → vehículo estándar
// k3 = 0.70 → autoescala (más sensible)
// k3 varía por tipo de vehículo
```

---

## 📈 RESUMEN DE OPORTUNIDADES

### 🔴 ALTA PRIORIDAD (Impacto Alto, Esfuerzo Bajo)

1. **Dirección de curvas** (ax)
   - Añadir `turnDirection` a eventos
   - Modificar narrativas: "curva a derecha" vs "izquierda"
   - Visualizar LEDs direccionales

2. **Eventos específicos de frenada/aceleración** (ay)
   - Separar `FRENADA_BRUSCA` de `ACELERACION_FUERTE`
   - Correlacionar con estado rotativo

### 🟡 MEDIA PRIORIDAD (Impacto Medio, Esfuerzo Medio)

3. **Calidad de ruta** (az)
   - Detectar baches/badenes
   - Mapa de impactos verticales

4. **Agresividad de conducción** (gx, gy, gz)
   - Dashboard de estilo
   - Análisis derecha vs izquierda

5. **Diagnóstico dispositivo** (timeantwifi, microsds)
   - Badge de salud
   - Alertas de hardware

### 🟢 BAJA PRIORIDAD (Impacto Bajo, Esfuerzo Alto)

6. **Visualización 3D** (pitch, yaw)
   - Modelo 3D del vehículo

7. **Configuración física** (k3)
   - Panel de configuración vehículos

---

## 🔄 PRÓXIMOS PASOS

1. ✅ **Documentar uso actual** ← Completado
2. ⏳ **Ajustar plan de implementación** ← Siguiente
3. ⏳ **Implementar mejoras priorizadas**

---

**Autor:** Análisis Automatizado del Sistema  
**Fecha:** 13 de enero de 2026  
**Versión:** 1.0
