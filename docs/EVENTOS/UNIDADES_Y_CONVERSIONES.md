# Unidades y Conversiones: Firmware → Backend

**Última actualización:** 13 de enero de 2026  
**Fase:** 0 (Coherencia Firmware-Backend)

---

## 📊 Tabla de Referencia Completa

| Campo | Firmware | Parser | BD | Detectores | Conversión | Ejemplo |
|-------|----------|--------|----|-----------| -----------|---------|
| **ax, ay, az** | **mg** | `/100` | **m/s²** | m/s² o Gs | `mg / 100` | 1015.77 mg → 10.16 m/s² |
| **gx, gy, gz** | **°/s** | directo | **°/s** | °/s | Ninguna | 45.3 °/s → 45.3 °/s |
| **roll, pitch, yaw** | **°** | directo | **°** | ° | Ninguna | 12.5° → 12.5° |
| **si** | **[0,1]** | validar+clamp | **[0,1]** | [0,1] | clamp(si, 0, 1) | 0.85 → 0.85 |
| **speed** | **km/h** | directo | **km/h** | km/h | Ninguna | 65.0 → 65.0 |

---

## 🔴 REGLA CRÍTICA: Backend SIEMPRE en m/s² para Aceleraciones

### ✅ CORRECTO

```typescript
import { IMPACT_THRESHOLDS_MS2, toGs } from '../utils/unitsConfig';

// Comparar en m/s² (unidad canónica)
if (Math.abs(az) > IMPACT_THRESHOLDS_MS2.LEVE) {  // 14.7 m/s²
    // Convertir a g SOLO para logs
    const azGs = toGs(az);
    console.log(`Impacto: ${azGs.toFixed(2)}g`);
}
```

### ❌ INCORRECTO (Bug Silencioso)

```typescript
// ❌ Comparar directamente con 1.5 (¿es g o m/s²?)
if (Math.abs(az) > 1.5) {  // AMBIGUO
    // ...
}

// ❌ Convertir primero y perder unidad canónica
const azGs = az / 9.81;
if (azGs > 1.5) {  // Ahora en g, pero rompe principio
    // ...
}
```

---

## 📐 Flujo de Datos Detallado

### Aceleraciones (ax, ay, az)

#### 1. Firmware (ESP32)
```cpp
// Sensor ISM330DHCX devuelve en miligramos (mg)
ax = accelData.xData;  // Ejemplo: 1015.77 mg
```

**Almacenamiento en SD:**
```csv
timestamp,si,ax,ay,az,gx,gy,gz,roll,pitch,yaw
10:00:00,0.85,1015.77,250.50,983.20,12.5,-8.3,4.2,5.2,2.1,0.0
```

#### 2. Parser Backend (RobustStabilityParser.ts)

```typescript
// División por 100 para convertir mg → m/s²
const ax = parseFloat(campos[2]) / 100;  // 1015.77 / 100 = 10.16 m/s²
```

**Guardado en BD:**
```json
{
  "ax": 10.16,  // m/s²
  "ay": 2.51,   // m/s²
  "az": 9.83    // m/s²
}
```

#### 3. Detectores Backend

```typescript
// Opción A: Usar directamente en m/s² (RECOMENDADO)
if (Math.abs(ax) > LATERAL_ACCEL_THRESHOLDS_MS2.MIN_TURN) {  // 0.5 m/s²
    // ...
}

// Opción B: Convertir a g solo si legibilidad > precisión
const axGs = toGs(ax);  // 10.16 / 9.81 = 1.04g
if (axGs > 1.0) {
    // ...
}
```

---

### Velocidades Angulares (gx, gy, gz)

#### Firmware → Backend

```cpp
// Firmware: grados por segundo (directamente del sensor)
gy = gyroData.yData - gyzero;  // Ejemplo: 45.3 °/s
```

**Parser:**
```typescript
// SIN conversión (directo)
const gy = parseFloat(campos[6]);  // 45.3 °/s
```

**Uso en detectores:**
```typescript
// DERIVA_PELIGROSA si giro lateral muy rápido
if (Math.abs(gx) > 45) {  // °/s
    tipos.push('DERIVA_PELIGROSA');
}
```

---

### Stability Index (SI)

#### Firmware → Backend

**Firmware:**
```cpp
SI = 1 - k1 * (phi1 / phi1crit) - k2 * (gyavg / wcrit)²;
// Resultado: [0, 1] típico
// Casos especiales: puede ser < 0 o > 1
```

**Backend (NUEVO - Fase 0):**
```typescript
import { validateAndNormalizeSI } from '../utils/siValidator';

const validation = validateAndNormalizeSI(details.si);
// validation.si_raw: original del firmware
// validation.si_clamped: clamp(si_raw, 0, 1)

// Clasificar SIEMPRE con si_clamped
const severity = classifySeverityFromSI(validation.si_clamped);
```

**Casos especiales manejados:**
- `SI < 0` → clampea a 0, clasifica GRAVE
- `SI = 0` → válido, clasifica GRAVE  
- `SI > 1.5` → asume porcentaje, divide por 100
- `SI > 1` (tras conversión) → clampea a 1

---

## 🔍 Ejemplos de Conversión Completos

### Ejemplo 1: Curva Peligrosa

**Firmware (CSV):**
```csv
10:00:15,0.18,850.60,-120.30,981.50,5.2,35.8,-2.1,8.5,1.2,0.0
```

**Parser:**
```typescript
{
    si: 0.18,          // Directo
    ax: 8.51,          // 850.60 / 100
    ay: -1.20,         // -120.30 / 100
    az: 9.82,          // 981.50 / 100
    gx: 5.2,           // Directo
    gy: 35.8,          // Directo
    gz: -2.1,          // Directo
    roll: 8.5,         // Directo
    pitch: 1.2,        // Directo
    yaw: 0.0           // Directo
}
```

**Detector:**
```typescript
// SI validation
const validation = validateAndNormalizeSI(0.18);
// → si_clamped = 0.18

// Clasificación
const severity = classifySeverityFromSI(0.18);
// → 0.18 <= 0.20 → 'GRAVE'

// Dirección
const direction = calcularDireccionManiobra(8.51, -1.20);
// → 8.51 > 0.5 → 'derecha'
```

---

### Ejemplo 2: Bache Severo

**Firmware (CSV):**
```csv
10:05:30,0.92,25.10,150.20,2650.40,2.1,8.5,1.2,0.8,0.5,0.0
```

**Parser:**
```typescript
{
    si: 0.92,
    ax: 0.25,          // 25.10 / 100 (trivial)
    ay: 1.50,          // 150.20 / 100
    az: 26.50,         // 2650.40 / 100 ← IMPACTO
    // ...
}
```

**Detector:**
```typescript
import { IMPACT_THRESHOLDS_MS2, toGs } from '../utils/unitsConfig';

const azAbs = Math.abs(az);  // 26.50 m/s²

// ✅ CORRECTO: Comparar en m/s² primero
if (azAbs > IMPACT_THRESHOLDS_MS2.LEVE) {  // 14.7 m/s²
    const azGs = toGs(azAbs);  // 26.50 / 9.81 = 2.70g
    
    // Clasificar
    if (azAbs > IMPACT_THRESHOLDS_MS2.SEVERO) {  // 24.5 m/s²
        tipo = 'IMPACTO_BACHE_SEVERO';
    }
    
    console.log(`Bache severo: ${azGs.toFixed(2)}g`);
}
```

---

### Ejemplo 3: SI Anómalo (Porcentaje)

**Firmware (CSV mal configurado):**
```csv
10:10:00,85,450.20,80.50,975.30,12.0,25.0,3.0,4.5,0.8,0.0
```

**Parser:**
```typescript
{
    si: 85,  // ← Debería ser 0.85 (porcentaje)
    ax: 4.50,
    // ...
}
```

**Detector con siValidator:**
```typescript
const validation = validateAndNormalizeSI(85);
// → si_raw: 85
// → si_clamped: 0.85 (85/100)
// → warnings: ['SI convertido desde porcentaje: 85 → 0.850']

const severity = classifySeverityFromSI(0.85);
// → 0.85 > 0.50 → NULL (sin evento)
```

---

## 🎯 UMBRALES CANÓNICOS DEFINIDOS

### Severity (SI)
```typescript
// backend/src/utils/severity.ts
SEVERITY_THRESHOLDS = {
    GRAVE_MAX: 0.20,      // SI <= 0.20
    MODERADA_MAX: 0.35,   // 0.20 < SI <= 0.35
    LEVE_MAX: 0.50        // 0.35 < SI <= 0.50
}
```

### Impactos (az)
```typescript
// backend/src/utils/unitsConfig.ts
IMPACT_THRESHOLDS_MS2 = {
    LEVE: 14.7,      // 1.5g
    MODERADO: 19.6,  // 2.0g
    SEVERO: 24.5     // 2.5g
}
```

### Dirección (ax)
```typescript
LATERAL_ACCEL_THRESHOLDS_MS2 = {
    MIN_TURN: 0.5,     // |ax| >= 0.5 → derecha/izquierda
    MIN_FRONTAL: 2.0   // |ay| >= 2.0 → frontal (si ax < 0.5)
}
```

### Pendientes (pitch)
```typescript
SLOPE_THRESHOLDS_DEG = {
    PRONUNCIADA: 12,        // |pitch| > 12°
    BAJADA_PELIGROSA: -8,   // pitch < -8° + frenada
    FRENADA_FUERTE: -3.0    // ay < -3.0 m/s²
}
```

---

## ⚠️ ERRORES COMUNES A EVITAR

### 1. Mezclar unidades en comparaciones

```typescript
// ❌ MAL
if (az > 1.5) {  // ¿Es g o m/s²? AMBIGUO
    // ...
}

// ✅ BIEN
if (az > 14.7) {  // Claramente m/s² (1.5g)
    const azGs = az / 9.81;  // Conversión explícita para logs
}
```

### 2. Olvidar conversión del parser

```typescript
// ❌ MAL (si lees CSV directamente)
const ax = parseFloat(campos[2]);  // En mg
if (ax > 0.5) {  // Comparando mg con m/s² !!!
    // ...
}

// ✅ BIEN
const ax = parseFloat(campos[2]) / 100;  // mg → m/s²
if (ax > 0.5) {  // Ahora sí en m/s²
    // ...
}
```

### 3. Asumir az siempre ~9.81

```typescript
// ⚠️ CUIDADO
// az NO es siempre 9.81 m/s²
// En curva: az puede variar (centrífuga)
// En bache: az puede ser >>9.81 o <<9.81

// ✅ BIEN: Usar accmag para detectar reposo
const accmag = Math.sqrt(ax² + ay² + az²);
if (accmag > 9.5 && accmag < 10.2) {
    // Probablemente en reposo o movimiento uniforme
}
```

---

## 📚 Referencias

- **Firmware:** Ver `FIRMWARE_DOBACK_ANALISIS_COMPLETO.md`
- **Flujo datos:** Ver `docs/MODULOS/estabilidad/FLUJO_DATOS_FIRMWARE_APP.md`
- **Mapping ejes:** Ver `backend/src/utils/imuAxesMapping.ts`
- **Umbrales:** Ver `backend/src/utils/unitsConfig.ts`
- **SI Validator:** Ver `backend/src/utils/siValidator.ts`

---

## ✅ CHECKLIST DE COHERENCIA

Antes de implementar cualquier detector nuevo, verificar:

- [ ] Umbrales definidos en m/s² (no g)
- [ ] Conversión mg→m/s² aplicada en parser
- [ ] Comparaciones usan constantes de `unitsConfig.ts`
- [ ] Conversión a g solo para logs (con `toGs()`)
- [ ] Ejes interpretados según `imuAxesMapping.ts`
- [ ] SI validado con `validateAndNormalizeSI()`
- [ ] Tests con valores en unidades correctas

---

## 🔍 Debugging

### Verificar unidad de un valor

```typescript
// Si tienes dudas si un valor está en mg o m/s²:

// Método 1: Rango físico
if (Math.abs(valor) > 50) {
    // Probablemente mg (50 m/s² = 5g es extremo)
    // 1000 mg = 1g = 9.81 m/s²
} else {
    // Probablemente m/s²
}

// Método 2: Comparar con gravedad
const ratio = valor / 9.81;
if (ratio < 0.1 || ratio > 10) {
    console.warn('Unidad sospechosa');
}
```

---

## 📊 Tabla de Conversión Rápida

| Gs | m/s² | mg |
|----|------|----|
| 0.1 | 0.98 | 98 |
| 0.5 | 4.91 | 491 |
| 1.0 | 9.81 | 981 |
| 1.5 | 14.7 | 1471 |
| 2.0 | 19.6 | 1962 |
| 2.5 | 24.5 | 2452 |
| 3.0 | 29.4 | 2943 |
| 4.0 | 39.2 | 3924 |

**Uso:**
```typescript
// ✅ Threshold en m/s²: 14.7
// ✅ Threshold en g: 1.5
// ✅ Threshold en mg (firmware): 1471
```

---

## ✅ RESUMEN

**Unidad canónica backend:** **m/s²** para aceleraciones  
**Conversión firmware:** `mg / 100 = m/s²`  
**Conversión a g:** Solo para logs (`value / 9.81`)  
**Umbrales:** Definidos en `unitsConfig.ts` (m/s² primero)  
**Validación:** Script `validate-firmware-backend-coherence.ts`

**⚠️ NUNCA comparar con 1.5 sin especificar unidad explícitamente**
