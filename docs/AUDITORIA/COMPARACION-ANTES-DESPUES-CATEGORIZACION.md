# 📊 COMPARACIÓN: ANTES vs DESPUÉS - Categorización de Eventos

## 🔍 RESUMEN DE CAMBIOS

**Fecha**: 2026-01-16  
**Archivo modificado**: `backend/src/services/EventDetectorWithGPS.ts`

---

## ❌ ANTES (Código Anterior)

### Categorización Anterior

```typescript
// ❌ ANTES: Categorización genérica sin seguir lógica del firmware
const tipos: string[] = [];

// Vuelco inminente
if (muestra.si < 0.10 && (Math.abs(muestra.roll) > 10 || Math.abs(muestra.gx) > 30)) {
    tipos.push('VUELCO_INMINENTE');
}

// Deriva peligrosa
if (Math.abs(muestra.gx) > 45) {
    tipos.push('DERIVA_PELIGROSA');
}

// ❌ PROBLEMA: No seguía la lógica del firmware (SI > SIF vs SI < SIF)
if (muestra.sif !== null && muestra.sif !== undefined) {
    // Si SI > SIF, el vuelco frontal es el riesgo mayor
    if (muestra.si > muestra.sif) {
        tipos.push('RIESGO_VUELCO_FRONTAL'); // ❌ Nombre genérico
    }
    // Si SIF < 0.17, riesgo crítico
    if (isFrontalRolloverRisk(muestra.sif)) {
        tipos.push('VUELCO_FRONTAL_CRITICO');
    }
}

// ❌ PROBLEMA: No distinguía entre vuelco lateral derecha/izquierda
// Solo había tipos genéricos como RIESGO_VUELCO

// Riesgo de vuelco (general)
if (muestra.si < 0.30) {
    tipos.push('RIESGO_VUELCO'); // ❌ Genérico, sin dirección
}
```

### Detalles Específicos Anteriores

```typescript
// ❌ ANTES: Detalles limitados
if (tipos.includes('RIESGO_VUELCO_FRONTAL') || tipos.includes('VUELCO_FRONTAL_CRITICO')) {
    specifics.vuelco_frontal = {
        sif: muestra.sif,
        si: muestra.si,
        pitch: muestra.pitch,
        longitudinal_accel: muestra.ay,
        vertical_accel: muestra.az,
        diferencia_si_sif: muestra.sif !== null ? muestra.si - muestra.sif : null,
        riesgo: muestra.sif !== null && muestra.sif < 0.17 ? 'critico' : 'alto'
        // ❌ FALTABA: prioridad, tipo_leds
    };
}

// ❌ NO EXISTÍA: Detalles para vuelco lateral derecha/izquierda
// ❌ NO EXISTÍA: VUELCO_CRITICO (SI < 0.17)
```

### Problemas Identificados

1. ❌ **No seguía la lógica del firmware**: No distinguía entre `SI > SIF` (frontal) y `SI < SIF` (lateral)
2. ❌ **Nombres genéricos**: `RIESGO_VUELCO_FRONTAL` en lugar de `VUELCO_FRONTAL`
3. ❌ **Sin dirección explícita**: No había `VUELCO_LATERAL_DERECHA` ni `VUELCO_LATERAL_IZQUIERDA`
4. ❌ **Faltaba VUELCO_CRITICO**: No se detectaba el umbral `SI < 0.17` del firmware
5. ❌ **Detalles incompletos**: Faltaba información de LEDs, prioridad, lado de riesgo

---

## ✅ DESPUÉS (Código Nuevo)

### Categorización Nueva

```typescript
// ✅ AHORA: Categorización exacta según firmware (cabina.txt líneas 1914-2258)
const tipos: string[] = [];

// ✅ CATEGORIZACIÓN PRINCIPAL SEGÚN FIRMWARE
if (muestra.sif !== null && muestra.sif !== undefined) {
    // Prioridad 1: Vuelco frontal (SI > SIF) - Firmware línea 1914
    if (muestra.si > muestra.sif) {
        tipos.push('VUELCO_FRONTAL'); // ✅ Nombre específico
        if (isFrontalRolloverRisk(muestra.sif)) {
            tipos.push('VUELCO_FRONTAL_CRITICO');
        }
    }
    // Prioridad 2: Vuelco lateral (SI < SIF) - Firmware líneas 1980, 2258
    else if (muestra.si < muestra.sif) {
        // ✅ Dirección explícita según signo de ax
        if (muestra.ax > 0) {
            tipos.push('VUELCO_LATERAL_DERECHA'); // ✅ Nuevo
        } else if (muestra.ax < 0) {
            tipos.push('VUELCO_LATERAL_IZQUIERDA'); // ✅ Nuevo
        } else {
            tipos.push('VUELCO_LATERAL');
        }
    }
}

// ✅ UMBRALES CRÍTICOS DEL FIRMWARE
// SI < 0.17 → Crítico (activa señales de voz, firmware línea 1955)
if (muestra.si < 0.17) {
    tipos.push('VUELCO_CRITICO'); // ✅ Nuevo
}
```

### Detalles Específicos Nuevos

```typescript
// ✅ AHORA: Detalles completos con información del firmware
if (tipos.includes('VUELCO_FRONTAL')) {
    specifics.vuelco_frontal = {
        sif: muestra.sif,
        si: muestra.si,
        pitch: muestra.pitch,
        longitudinal_accel: muestra.ay,
        vertical_accel: muestra.az,
        diferencia_si_sif: muestra.sif !== null ? muestra.si - muestra.sif : null,
        riesgo: muestra.sif !== null && muestra.sif < 0.17 ? 'critico' : 'alto',
        prioridad: 'frontal', // ✅ NUEVO: Indica que SI > SIF
        tipo_leds: 'centrales' // ✅ NUEVO: LEDs centrales según firmware
    };
}

// ✅ NUEVO: Detalles para vuelco lateral derecha
if (tipos.includes('VUELCO_LATERAL_DERECHA')) {
    specifics.vuelco_lateral_derecha = {
        si: muestra.si,
        sif: muestra.sif,
        ax: muestra.ax,
        roll: muestra.roll,
        gx: muestra.gx,
        gy: muestra.gy,
        lateral_accel: muestra.ax,
        angular_velocity: angularVelocity,
        diferencia_si_sif: muestra.sif !== null ? muestra.si - muestra.sif : null,
        tipo_leds: 'izquierda_derecha', // ✅ NUEVO: LEDs 0→10 según firmware
        lado_riesgo: 'derecha' // ✅ NUEVO: Lado de riesgo
    };
}

// ✅ NUEVO: Detalles para vuelco lateral izquierda
if (tipos.includes('VUELCO_LATERAL_IZQUIERDA')) {
    specifics.vuelco_lateral_izquierda = {
        // ... mismos campos pero con ax negativo
        tipo_leds: 'derecha_izquierda', // ✅ NUEVO: LEDs 10→0 según firmware
        lado_riesgo: 'izquierda' // ✅ NUEVO: Lado de riesgo
    };
}

// ✅ NUEVO: Detalles para vuelco crítico
if (tipos.includes('VUELCO_CRITICO')) {
    specifics.vuelco_critico = {
        si: muestra.si,
        umbral: 0.17, // ✅ Umbral crítico del firmware
        activa_voz: true, // ✅ Activa señales de voz según firmware
        nivel: muestra.si < 0.10 ? 'extremo' : 
               muestra.si < 0.15 ? 'muy_alto' : 'alto'
    };
}
```

---

## 📊 TABLA COMPARATIVA

| Aspecto | ❌ ANTES | ✅ DESPUÉS |
|---------|----------|------------|
| **Categorización principal** | Genérica, no seguía firmware | ✅ Exacta según firmware (SI > SIF vs SI < SIF) |
| **Vuelco frontal** | `RIESGO_VUELCO_FRONTAL` (genérico) | ✅ `VUELCO_FRONTAL` (específico) |
| **Vuelco lateral** | `RIESGO_VUELCO` (sin dirección) | ✅ `VUELCO_LATERAL_DERECHA` / `VUELCO_LATERAL_IZQUIERDA` |
| **Dirección explícita** | ❌ No | ✅ Sí (basada en signo de ax) |
| **VUELCO_CRITICO** | ❌ No existía | ✅ Implementado (SI < 0.17) |
| **Detalles específicos** | Limitados | ✅ Completos con LEDs, prioridad, lado de riesgo |
| **Información de LEDs** | ❌ No | ✅ Sí (tipo_leds: 'centrales', 'izquierda_derecha', etc.) |
| **Prioridad** | ❌ No | ✅ Sí (frontal vs lateral) |
| **Lado de riesgo** | ❌ No | ✅ Sí (derecha/izquierda) |
| **Coherencia con firmware** | ⚠️ Parcial | ✅ Total |

---

## 🎯 DIFERENCIAS CLAVE

### 1. Categorización Principal

**ANTES:**
- No distinguía entre vuelco frontal y lateral basándose en `SI > SIF`
- Tipos genéricos como `RIESGO_VUELCO_FRONTAL`

**DESPUÉS:**
- ✅ Sigue exactamente la lógica del firmware:
  - `SI > SIF` → `VUELCO_FRONTAL`
  - `SI < SIF && ax > 0` → `VUELCO_LATERAL_DERECHA`
  - `SI < SIF && ax < 0` → `VUELCO_LATERAL_IZQUIERDA`

### 2. Dirección Explícita

**ANTES:**
- ❌ No había tipos específicos para derecha/izquierda
- Solo `RIESGO_VUELCO` genérico

**DESPUÉS:**
- ✅ `VUELCO_LATERAL_DERECHA` (ax > 0)
- ✅ `VUELCO_LATERAL_IZQUIERDA` (ax < 0)
- ✅ Dirección incluida en el nombre del tipo

### 3. Umbrales Críticos

**ANTES:**
- ❌ No se detectaba `SI < 0.17` como crítico independiente

**DESPUÉS:**
- ✅ `VUELCO_CRITICO` cuando `SI < 0.17`
- ✅ Incluye `activa_voz: true` (según firmware)

### 4. Detalles Específicos

**ANTES:**
```json
{
  "vuelco_frontal": {
    "sif": 0.15,
    "si": 0.25,
    "riesgo": "alto"
    // ❌ Faltaba: prioridad, tipo_leds
  }
}
```

**DESPUÉS:**
```json
{
  "vuelco_frontal": {
    "sif": 0.15,
    "si": 0.25,
    "riesgo": "alto",
    "prioridad": "frontal", // ✅ NUEVO
    "tipo_leds": "centrales" // ✅ NUEVO
  },
  "vuelco_lateral_derecha": { // ✅ NUEVO
    "tipo_leds": "izquierda_derecha", // ✅ NUEVO
    "lado_riesgo": "derecha" // ✅ NUEVO
  },
  "vuelco_critico": { // ✅ NUEVO
    "umbral": 0.17,
    "activa_voz": true // ✅ NUEVO
  }
}
```

---

## 📋 EJEMPLOS DE TIPOS DE EVENTOS

### ANTES
```
RIESGO_VUELCO_FRONTAL,RIESGO_VUELCO,DERIVA_PELIGROSA
```
- ❌ No indica dirección
- ❌ No indica prioridad
- ❌ Nombres genéricos

### DESPUÉS
```
VUELCO_FRONTAL,VUELCO_FRONTAL_CRITICO,DERIVA_PELIGROSA
```
o
```
VUELCO_LATERAL_DERECHA,VUELCO_CRITICO,DERIVA_PELIGROSA,FRENADA_SEVERA
```
- ✅ Indica dirección (DERECHA/IZQUIERDA)
- ✅ Indica prioridad (FRONTAL vs LATERAL)
- ✅ Nombres específicos según firmware

---

## ✅ BENEFICIOS DE LOS CAMBIOS

1. **Coherencia total con firmware**: Backend y firmware usan la misma lógica
2. **Categorización precisa**: Dirección explícita en tipos de vuelco lateral
3. **Información completa**: Detalles específicos por categoría
4. **Trazabilidad**: Cada evento incluye información del firmware (LEDs, prioridad, etc.)
5. **Análisis mejorado**: Posibilidad de filtrar por tipo de vuelco y dirección
6. **Umbrales críticos**: Detección correcta de `SI < 0.17` y `SIF < 0.17`

---

**Fecha de comparación**: 2026-01-16
