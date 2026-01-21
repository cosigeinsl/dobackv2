# ✅ CATEGORIZACIÓN DE EVENTOS BASADA EN FIRMWARE - 16 de Enero 2026

## 📊 RESUMEN

Se ha implementado la categorización de eventos siguiendo **exactamente la lógica del firmware** (cabina.txt), asegurando coherencia total entre hardware y software.

---

## 🎯 CATEGORIZACIÓN PRINCIPAL DEL FIRMWARE

### Lógica del Firmware (cabina.txt líneas 1914-2258)

```cpp
// Prioridad 1: Vuelco frontal (SI > SIF)
if (SI > SIF) {
    // LEDs centrales (1-9)
    // Vuelco frontal prioritario
}

// Prioridad 2: Vuelco lateral derecha (SI < SIF && ax > 0)
else if (SI < SIF && ax > 0) {
    // LEDs 0→10 (izquierda→derecha)
    // Riesgo de vuelco a la DERECHA
}

// Prioridad 3: Vuelco lateral izquierda (SI < SIF && ax < 0)
else if (SI < SIF && ax < 0) {
    // LEDs 10→0 (derecha→izquierda)
    // Riesgo de vuelco a la IZQUIERDA
}
```

### Implementación en Backend

```typescript
// ✅ CATEGORIZACIÓN PRINCIPAL SEGÚN FIRMWARE
if (muestra.sif !== null && muestra.sif !== undefined) {
    // Prioridad 1: Vuelco frontal (SI > SIF)
    if (muestra.si > muestra.sif) {
        tipos.push('VUELCO_FRONTAL');
        if (isFrontalRolloverRisk(muestra.sif)) {
            tipos.push('VUELCO_FRONTAL_CRITICO');
        }
    }
    // Prioridad 2: Vuelco lateral (SI < SIF)
    else if (muestra.si < muestra.sif) {
        if (muestra.ax > 0) {
            tipos.push('VUELCO_LATERAL_DERECHA');
        } else if (muestra.ax < 0) {
            tipos.push('VUELCO_LATERAL_IZQUIERDA');
        }
    }
}
```

---

## 📋 TIPOS DE EVENTOS IMPLEMENTADOS

### 1. VUELCO_FRONTAL
- **Condición**: `SI > SIF`
- **Descripción**: Vuelco frontal prioritario (LEDs centrales)
- **Detalles específicos**:
  - `sif`, `si`, `pitch`, `longitudinal_accel`, `vertical_accel`
  - `diferencia_si_sif`, `riesgo`, `prioridad`, `tipo_leds`

### 2. VUELCO_FRONTAL_CRITICO
- **Condición**: `SI > SIF && SIF < 0.17`
- **Descripción**: Vuelco frontal crítico (umbral firmware línea 1955)
- **Detalles específicos**: Mismos que VUELCO_FRONTAL + `riesgo: 'critico'`

### 3. VUELCO_LATERAL_DERECHA
- **Condición**: `SI < SIF && ax > 0`
- **Descripción**: Vuelco lateral hacia la derecha (LEDs 0→10)
- **Detalles específicos**:
  - `si`, `sif`, `ax`, `roll`, `gx`, `gy`
  - `lateral_accel`, `angular_velocity`
  - `tipo_leds: 'izquierda_derecha'`, `lado_riesgo: 'derecha'`

### 4. VUELCO_LATERAL_IZQUIERDA
- **Condición**: `SI < SIF && ax < 0`
- **Descripción**: Vuelco lateral hacia la izquierda (LEDs 10→0)
- **Detalles específicos**:
  - `si`, `sif`, `ax`, `roll`, `gx`, `gy`
  - `lateral_accel`, `angular_velocity`
  - `tipo_leds: 'derecha_izquierda'`, `lado_riesgo: 'izquierda'`

### 5. VUELCO_CRITICO
- **Condición**: `SI < 0.17`
- **Descripción**: Umbral crítico que activa señales de voz (firmware línea 1955)
- **Detalles específicos**:
  - `si`, `umbral: 0.17`, `activa_voz: true`
  - `nivel: 'extremo' | 'muy_alto' | 'alto'`

### 6. VUELCO_INMINENTE
- **Condición**: `SI < 0.10 && (|roll| > 10 || |gx| > 30)`
- **Descripción**: Vuelco inminente detectado
- **Detalles específicos**:
  - `si`, `roll`, `gx`, `lateral_accel`, `angular_velocity`
  - `critico`, `direccion`

### 7. DERIVA_PELIGROSA
- **Condición**: `|gx| > 45` °/s
- **Descripción**: Alta velocidad angular lateral
- **Detalles específicos**:
  - `gx`, `gy`, `gz`, `roll`, `angular_velocity`
  - `magnitud`, `direccion`

### 8. FRENADA_SEVERA / FRENADA_BRUSCA
- **Condición**: `ay < -3.0` m/s² (SEVERA: `ay < -5.0`)
- **Descripción**: Frenada detectada
- **Detalles específicos**:
  - `longitudinal_accel`, `vertical_accel`, `pitch`
  - `magnitud`, `umbral_superado`, `con_emergencia`

### 9. ACELERACION_SEVERA / ACELERACION_FUERTE
- **Condición**: `ay > 3.0` m/s² (SEVERA: `ay > 5.0`)
- **Descripción**: Aceleración detectada
- **Detalles específicos**:
  - `longitudinal_accel`, `vertical_accel`, `pitch`
  - `magnitud`, `umbral_superado`

### 10. RIESGO_VUELCO
- **Condición**: `SI < 0.30`
- **Descripción**: Riesgo de vuelco general
- **Detalles específicos**:
  - `si`, `roll`, `gx`, `gy`, `lateral_accel`, `angular_velocity`
  - `inclinacion`

### 11. ZONA_INESTABLE
- **Condición**: `|gz| > 1000` °/s
- **Descripción**: Alta variación vertical
- **Detalles específicos**:
  - `gz`, `angular_velocity`, `roll`, `pitch`, `variacion_total`

---

## 🔍 INTERPRETACIÓN FÍSICA DEL FIRMWARE

### Dirección de Vuelco

**Firmware (líneas 1980, 2258):**
- `ax > 0`: Vehículo **inclinado hacia la DERECHA** → Riesgo de vuelco a la **DERECHA**
- `ax < 0`: Vehículo **inclinado hacia la IZQUIERDA** → Riesgo de vuelco a la **IZQUIERDA**

**Nota importante:**
- `ax` representa **inclinación del vehículo**, no dirección de giro
- `phi1 = abs(atan(ax/az))` es el ángulo de inclinación lateral
- Los LEDs se encienden del lado **opuesto** al riesgo (mostrando el lado de carga)

### Prioridad de Categorización

1. **Vuelco frontal** (`SI > SIF`): Prioridad máxima cuando el riesgo frontal es mayor
2. **Vuelco lateral** (`SI < SIF`): Prioridad cuando el riesgo lateral es mayor
   - Dirección determinada por signo de `ax`

---

## 📊 DETALLES ESPECÍFICOS POR CATEGORÍA

### VUELCO_FRONTAL
```json
{
  "vuelco_frontal": {
    "sif": 0.15,
    "si": 0.25,
    "pitch": 5.2,
    "longitudinal_accel": -4.5,
    "vertical_accel": 8.2,
    "diferencia_si_sif": 0.10,
    "riesgo": "alto",
    "prioridad": "frontal",
    "tipo_leds": "centrales"
  }
}
```

### VUELCO_LATERAL_DERECHA
```json
{
  "vuelco_lateral_derecha": {
    "si": 0.25,
    "sif": 0.30,
    "ax": 3.2,
    "roll": 8.5,
    "gx": 35.2,
    "gy": 12.3,
    "lateral_accel": 3.2,
    "angular_velocity": 45.2,
    "diferencia_si_sif": -0.05,
    "tipo_leds": "izquierda_derecha",
    "lado_riesgo": "derecha"
  }
}
```

### VUELCO_LATERAL_IZQUIERDA
```json
{
  "vuelco_lateral_izquierda": {
    "si": 0.25,
    "sif": 0.30,
    "ax": -3.2,
    "roll": -8.5,
    "gx": -35.2,
    "gy": -12.3,
    "lateral_accel": -3.2,
    "angular_velocity": 45.2,
    "diferencia_si_sif": -0.05,
    "tipo_leds": "derecha_izquierda",
    "lado_riesgo": "izquierda"
  }
}
```

### VUELCO_CRITICO
```json
{
  "vuelco_critico": {
    "si": 0.15,
    "umbral": 0.17,
    "activa_voz": true,
    "nivel": "alto"
  }
}
```

---

## ✅ VERIFICACIÓN DE COHERENCIA

### Comparación Firmware vs Backend

| Aspecto | Firmware | Backend | Estado |
|---------|----------|---------|--------|
| **Categorización principal** | `SI > SIF` → Frontal<br>`SI < SIF && ax > 0` → Lateral DERECHA<br>`SI < SIF && ax < 0` → Lateral IZQUIERDA | ✅ Implementado | ✅ Coherente |
| **Umbral crítico SI** | `SI < 0.17` → Activa voz | ✅ Implementado | ✅ Coherente |
| **Umbral crítico SIF** | `SIF < 0.17` → Frontal crítico | ✅ Implementado | ✅ Coherente |
| **Dirección ax** | `ax > 0` → DERECHA<br>`ax < 0` → IZQUIERDA | ✅ Implementado | ✅ Coherente |
| **Deriva peligrosa** | `|gx| > 45` °/s | ✅ Implementado | ✅ Coherente |
| **Frenadas/Aceleraciones** | `|ay| > 3.0` m/s² | ✅ Implementado | ✅ Coherente |

---

## 🎯 BENEFICIOS

1. **Coherencia total**: Backend y firmware usan la misma lógica
2. **Categorización precisa**: Dirección explícita en tipos de vuelco lateral
3. **Detalles completos**: Información específica por categoría
4. **Trazabilidad**: Cada evento incluye información del firmware
5. **Análisis mejorado**: Posibilidad de analizar por tipo de vuelco y dirección

---

**Fecha de implementación**: 2026-01-16  
**Archivo modificado**: `backend/src/services/EventDetectorWithGPS.ts`  
**Referencia firmware**: `cabina.txt` líneas 1914-2258
