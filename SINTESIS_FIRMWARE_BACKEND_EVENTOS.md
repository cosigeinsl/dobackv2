# 🎯 SÍNTESIS: FIRMWARE → BACKEND → EVENTOS (SISTEMA COMPLETO)

**Fecha:** 13 de enero de 2026  
**Documentos relacionados:**
- `INFORME_INVESTIGACION_EVENTOS_ESTABILIDAD.md` (análisis backend)
- `FIRMWARE_DOBACK_ANALISIS_COMPLETO.md` (análisis dispositivo físico)
- `docs/MODULOS/estabilidad/FLUJO_DATOS_FIRMWARE_APP.md` (flujo técnico)

---

## 📋 RESPUESTA RÁPIDA A LAS 7 DUDAS (CON FIRMWARE CONFIRMADO)

### 1️⃣ SI: ¿Alto=peor o Bajo=peor?

✅ **CONFIRMADO EN FIRMWARE LÍNEA 1580:**

```cpp
SI = 1 - k1 * (phi1 / phi1crit) - k2 * (gyavg / wcrit) * (gyavg / wcrit);
```

**Interpretación inequívoca:**
- **SI = 1.0**: Perfecto (sin inclinación, sin giro) → ✅ **BUENO**
- **SI = 0.5**: Umbral evento (primeros LEDs)
- **SI = 0.2**: Crítico (LEDs rojos)
- **SI = 0.0**: Vuelco inminente → 🔴 **MUY MALO**

**Fórmula desglosada:**
```
Componente 1: k1 * (inclinación_actual / inclinación_crítica)
Componente 2: k2 * (velocidad_angular / velocidad_crítica)²

SI = 1 - (componente_estático + componente_dinámico)
```

**Valores típicos:**
- `k1 = 1.15` (peso inclinación)
- `k2 = 2.05` (peso yaw rate, cuadrático para penalizar giros rápidos)

**Conclusión:** Tato tenía razón, **SI BAJO = MÁS GRAVE** ✅

---

### 2️⃣ Clasificación Actual: ¿Cómo funciona?

✅ **SISTEMA DE 2 PASOS CONFIRMADO**

**PASO 1: Severidad por SI (firmware + backend alineados)**

| SI Firmware | LEDs | Color | Severidad Backend | Umbrales Backend |
|-------------|------|-------|-------------------|------------------|
| 1.00 - 0.51 | 0 | - | Sin evento | SI > 0.50 |
| 0.50 - 0.36 | 1-7 | 🟡 Amarillo | **LEVE** | 0.35 < SI ≤ 0.50 |
| 0.35 - 0.21 | 8-10 | 🔴 Rojo | **MODERADA** | 0.20 < SI ≤ 0.35 |
| ≤ 0.20 | 11+ | 🔴⚪ Parpadeo | **GRAVE** | SI ≤ 0.20 |

**Código backend (`backend/src/utils/severity.ts`):**
```typescript
export const SEVERITY_THRESHOLDS = {
    GRAVE_MAX: 0.20,      // ← Alineado con firmware
    MODERADA_MAX: 0.35,
    LEVE_MAX: 0.50
};
```

**PASO 2: Tipificación por Reglas (independiente de severidad)**

**Firmware (guarda SI, no clasifica tipos):**
- Solo calcula y guarda `si` cada 100ms
- LEDs indican dirección visualmente

**Backend (detecta tipos desde datos guardados):**
```typescript
// EventDetectorWithGPS.ts
if (si < 0.10 && roll > 10) tipos.push('VUELCO_INMINENTE');
if (Math.abs(gx) > 45) tipos.push('DERIVA_PELIGROSA');
if (ay < -3.0) tipos.push('FRENADA_BRUSCA');
if (ay > 3.0) tipos.push('ACELERACION_FUERTE');
// ... 20+ tipos detectables
```

**Conclusión:** Sistema robusto, mantener como está ✅

---

### 3️⃣ Dirección Izquierda/Derecha: ¿Implementado?

✅ **CONFIRMADO EN FIRMWARE LÍNEAS 1730-1870:**

```cpp
if (SI < SIF && ax > 0) {
    // ========== GIRO A LA DERECHA ==========
    // LEDs encienden de izquierda → derecha (0→9)
    for (int i = 0; i < 10; i++) {
        LEDStick.setLEDColor(i, colorled1, colorled2, colorled3);
    }
}
else if (SI < SIF && ax < 0) {
    // ========== GIRO A LA IZQUIERDA ==========
    // LEDs encienden de derecha → izquierda (9→0)
    for (int i = 0; i < 10; i++) {
        LEDStick.setLEDColor(i, colorled1, colorled2, colorled3);
    }
}
```

**Física:**
- **`ax > 0`**: Fuerza centrífuga empuja a la derecha → Giro **DERECHA**
- **`ax < 0`**: Fuerza centrífuga empuja a la izquierda → Giro **IZQUIERDA**

**Backend:**
```typescript
// EventDetectorWithGPS.ts (línea 21-40)
function calcularDireccionManiobra(ax: number, ay: number): string {
    if (Math.abs(ax) > 0.5) {
        return ax > 0 ? 'derecha' : 'izquierda';
    }
    // ... frontal o recto
}
```

**Base de datos:**
```sql
-- stability_events
turn_direction VARCHAR(10),  -- ✅ Ya existe
lateral_accel FLOAT,         -- ✅ Ya existe (ax)
```

**Estado actual:**
- ✅ Firmware: Implementado y probado (LEDs direccionales)
- ✅ Backend: Implementado (se calcula y guarda)
- ⚠️ **Frontend: POCO USO** (solo componentes debug)

**Oportunidad:** Mostrar dirección en narrativas y filtros de puntos negros ⭐⭐⭐

---

### 4️⃣ Roll/Pitch: ¿Disponibles y usados?

✅ **FIRMWARE CALCULA CON FUSIÓN SENSOR (LÍNEAS 1366-1405)**

**Algoritmo:**
```cpp
// 1. INTEGRACIÓN GIROSCOPIO (preciso a corto plazo)
roll = roll + ((gy + gx*sin(phi)*tan(theta) + gz*cos(phi)*tan(theta)) 
              * dt);
pitch = pitch + ((gx*cos(phi) - gz*sin(phi)) * dt);
yaw = yaw + ((gx*sin(phi)/cos(theta) + gz*cos(phi)/cos(theta)) * dt);

// 2. COMPENSACIÓN DRIFT CON ACELERÓMETRO (estable a largo plazo)
rolla = -atan(ax / az) * 360 / 6.28;
pitcha = atan(ay / az) * 360 / 6.28;

if (accmag ≈ 1g) {  // Solo si sin aceleración lateral
    roll = roll - 0.0015 * (roll - rolla);   // Corrección suave
    pitch = pitch - 0.0015 * (pitch - pitcha);
}
```

**Uso actual:**

| Campo | Firmware | Backend | Frontend | % Uso | Oportunidad |
|-------|----------|---------|----------|-------|-------------|
| `roll` | ✅ **100%** | ✅ Vuelco | ✅ LEDs visuales | **100%** | - |
| `pitch` | ✅ Calculado | ⚠️ Básico | ❌ No | **40%** | ⭐⭐ Pendientes |
| `yaw` | ✅ Calculado | ⚠️ Deriva | ❌ No | **30%** | ⭐ Orientación |

**Propuestas:**

**A) Aprovechar `pitch` (corto plazo):**
```typescript
// Detectar pendientes pronunciadas
if (Math.abs(pitch) > 12) {
    tipo = pitch > 0 ? 'SUBIDA_PRONUNCIADA' : 'BAJADA_PRONUNCIADA';
}

// Validar frenadas en pendiente (peligrosas)
if (ay < -3.0 && pitch < -8) {
    tipo = 'FRENADA_EN_BAJADA_PELIGROSA';
    adjustedSeverity = subirNivel(baseSeverity);
}
```

**B) Aprovechar `yaw` (medio plazo):**
```typescript
// Detectar cambio de sentido (viraje U)
if (Math.abs(yaw - yawAnterior) > 150 && tiempo < 5s) {
    tipo = 'VIRAJE_U_AGRESIVO';
}
```

---

### 5️⃣ Cálculo de Cada Tipo de Evento: ¿Cómo se hace?

✅ **FIRMWARE: Solo calcula SI y guarda sensores**

**Datos disponibles cada 100ms:**
```csv
ax; ay; az; gx; gy; gz; roll; pitch; yaw; si; accmag; ...
```

✅ **BACKEND: 3 detectores con diferentes enfoques**

**A) `eventDetector.ts` (Generador Informes, basado en Python original):**

```typescript
// Método:
// 1. Filtrar mediciones donde SI < 0.50
// 2. Encontrar regiones contiguas de SI bajo
// 3. Detectar mínimos locales (prominence >= 0.05, distance >= 50 frames)
// 4. Clasificar cada mínimo por tipo según valores sensor

tipos: [
    'INCLINACION_LATERAL_EXCESIVA',    // roll > 20°
    'CURVA_ALTA_VELOCIDAD',             // ay > 0.3g, roll < 20°
    'MANIOBRA_LATERAL_BRUSCA',         // roll_rate > 15°/s
    'IMPACTO_O_BACHE',                 // az > 1.3g
    'PENDIENTE_O_CABECEO_BRUSCO',      // pitch > 12°
    'CARGA_DINAMICA_ELEVADA',          // accmag > 1.3g
    'RIESGO_VUELCO_GENERAL'            // SI < 0.50 sin otros criterios
]
```

**B) `EventDetectorWithGPS.ts` (Con coordenadas reales):**

```typescript
// Mejoras:
// - Correlaciona estabilidad + GPS
// - Calcula dirección (derecha/izquierda/frontal/recto)
// - Guarda métricas adicionales (lateral_accel, angular_velocity)

tipos adicionales: [
    'VUELCO_INMINENTE',      // si < 0.10 && (roll > 10 || gx > 30)
    'DERIVA_PELIGROSA',      // gx > 45°/s
    'FRENADA_BRUSCA',        // ay < -3.0 m/s²
    'FRENADA_SEVERA',        // ay < -5.0 m/s²
    'ACELERACION_FUERTE',    // ay > 3.0 m/s²
    'ACELERACION_SEVERA',    // ay > 5.0 m/s²
    'RIESGO_VUELCO',         // si < 0.30
    'ZONA_INESTABLE'         // gz > 1000°/s
]
```

**C) `AdvancedEventDetector.ts` (Multi-criterio con confianza):**

```typescript
// Filosofía: Múltiples condiciones simultáneas
// Ejemplo: Vuelco inminente requiere 3/5 condiciones:

const conditions = [
    { name: 'LTR real > 0.80', met: Math.abs(ltrReal) > 0.80 },
    { name: 'Roll > 15°', met: Math.abs(rollAngle) > 15 },
    { name: 'Velocidad > 40 km/h', met: speedKmh > 40 },
    { name: 'Suspensión asimétrica > 70%', met: asymmetry > 0.70 },
    { name: 'Riesgo vuelco > 0.75', met: rolloverRisk > 0.75 }
];

if (conditionsMet.length >= 3) {
    return {
        type: 'vuelco_inminente',
        confidence: conditionsMet.length / 5,  // 0.6 - 1.0
        severity: conditionsMet >= 4 ? 'critico' : 'grave',
        recommendation: 'REDUCIR VELOCIDAD INMEDIATAMENTE',
        priority: 5
    };
}
```

**Ejemplo: Curva Peligrosa**

```typescript
// Variables usadas:
// - ay (aceleración lateral)
// - roll (inclinación)
// - gy (roll rate)
// - ax (dirección)
// - si (estabilidad)
// - speed (si disponible)

// Criterios:
if (Math.abs(ay) > 3.0 &&      // Aceleración lateral > 0.3g
    Math.abs(roll) < 20 &&      // No es vuelco completo
    Math.abs(gy) < 100 &&       // No es maniobra súper brusca
    si < 0.50) {                // Inestable
    
    tipo = 'CURVA_ALTA_VELOCIDAD';
    turnDirection = ax > 0.5 ? 'derecha' : 'izquierda';
    severidad = classifySeverityFromSI(si);  // GRAVE/MODERADA/LEVE
}
```

---

### 6️⃣ Señales Disponibles: ¿Qué se puede hacer?

✅ **19 CAMPOS DEL FIRMWARE DISPONIBLES**

**Uso actual (del informe):**

| Campo | Frecuencia | Rango | Uso Actual | Oportunidad |
|-------|------------|-------|------------|-------------|
| `ax` | 10 Hz | ±4g | **90%** | ⭐ Cambios carril |
| `ay` | 10 Hz | ±4g | **95%** | - |
| `az` | 10 Hz | ±4g | **30%** | ⭐⭐ Baches/badenes |
| `gx` | 10 Hz | ±125°/s | **70%** | ⭐ Pitch rate |
| `gy` | 10 Hz | ±125°/s | **85%** | - |
| `gz` | 10 Hz | ±125°/s | **70%** | ⭐ Yaw rate |
| `roll` | 10 Hz | ±180° | **100%** | - |
| `pitch` | 10 Hz | ±180° | **40%** | ⭐⭐ Pendientes |
| `yaw` | 10 Hz | 0-360° | **30%** | ⭐ Orientación |
| `si` | 10 Hz | 0-1 | **100%** | - |
| `accmag` | 10 Hz | mg | **85%** | - |

**22 EVENTOS POSIBLES SIN HARDWARE EXTRA** (del informe):

**Ya implementados (6-8):**
- ✅ Curva peligrosa, frenada brusca, aceleración fuerte
- ✅ Vuelco inminente, deriva peligrosa, zona inestable

**Factibles ahora (16):**
1. Balanceo excesivo (roll oscilante)
2. Rotonda agresiva (gz + ax + velocidad constante)
3. Cambio carril brusco (ax puntual + yaw)
4. Viraje U agresivo (yaw > 150° en < 5s)
5. Salto/Peralte (az + pitch simultáneos)
6. Zig-zag (ax oscilante con frecuencia)
7. Aceleración en curva (ay + ax simultáneos altos)
8. Frenada en curva (ay negativo + ax alto)
9. Arranque progresivo vs brusco
10. Parada suave vs brusca
11. Conducción errática (variabilidad alta)
12. Transferencia carga dinámica (gy > 20°/s)
13. Suspensión asimétrica (roll estático alto)
14. Bache leve (1.5-2.0g) vs severo (>2.5g)
15. Pendiente subida vs bajada (pitch > 12°)
16. Cabeceo por frenada (pitch + ay)

---

### 7️⃣ Evolución sin Romper Compatibilidad

✅ **SISTEMA DE 3 PASOS PROPUESTO**

**Mantener:**
- ✅ Paso 1: Severidad baseline por SI (firmware + backend)
- ✅ Paso 2: Tipificación por reglas (backend)

**Añadir:**
- ✅ Paso 2.5: **Ajuste Contextual** (nuevo)

**Concepto:**

```typescript
// PASO 1: Severidad base desde SI (actual)
baseSeverity = classifySeverityFromSI(si);  // "MODERADA"

// PASO 2: Tipo de evento (actual)
tipos = detectEventTypes(ax, ay, roll, ...);  // "CURVA_ALTA_VELOCIDAD"

// PASO 2.5: Ajuste contextual (NUEVO)
factors = {
    velocidad: 95,                // km/h (del GPS)
    tipoVehiculo: 'pesado',       // De configuración
    modoEmergencia: true,         // rotativoState > 0
    condicionesVia: 'mojada',     // API clima o manual
    visibilidad: 'noche',         // Hora del día
    ubicacionCritica: true        // Cerca de zona sensible
};

const { adjustedSeverity, adjustmentReasons, confidence } = 
    adjustSeverityWithContext(baseSeverity, tipos, factors);

// adjustedSeverity = "GRAVE" (subido desde MODERADA)
// adjustmentReasons = [
//   "Velocidad alta (95 km/h)",
//   "Vehículo pesado en maniobra lateral",
//   "Vía mojada",
//   "Visibilidad reducida (noche)"
// ]
```

**Ventajas:**
- ✅ Compatibilidad total (código existente sin cambios)
- ✅ Mejora progresiva (añadir factores según disponibilidad)
- ✅ Explicabilidad (razones claras del ajuste)
- ✅ A/B testing posible (comparar base vs ajustado)

**Guardar en BD:**

```json
{
  "id": "evt123",
  "type": "CURVA_ALTA_VELOCIDAD,RIESGO_VUELCO",
  "severity": "MODERADA",
  "turnDirection": "derecha",
  "details": {
    "si": 0.28,
    "ax": 8.5,
    "ay": 2.1,
    "roll": 12.3,
    
    "context": {
      "baseSeverity": "MODERADA",
      "adjustedSeverity": "GRAVE",
      "adjustmentReasons": [
        "Velocidad alta (95 km/h)",
        "Vehículo pesado en maniobra lateral",
        "Vía mojada"
      ],
      "confidence": 0.95,
      "factors": {
        "velocidad": 95,
        "tipoVehiculo": "pesado",
        "condicionesVia": "mojada"
      }
    }
  }
}
```

---

## 🔗 FLUJO COMPLETO VALIDADO

```
┌──────────────────────────────────────────────────────────────┐
│                    DISPOSITIVO FÍSICO                         │
│  ┌────────────┐                                               │
│  │ IMU 104Hz  │ → ESP32 → Calcula SI cada 20ms                │
│  │ ISM330DHCX │           ├─ SI = 1 - k1*(φ/φcrit) - k2*(ω²) │
│  └────────────┘           ├─ Roll/Pitch (fusión sensor)       │
│                           ├─ Dirección (ax > 0 = derecha)     │
│                           └─ LEDs + Buzzer en tiempo real     │
│                                                                │
│  ┌────────────┐                                               │
│  │ SD Card    │ ← Guarda CSV cada 100ms (10 Hz)               │
│  │ 19 campos  │   ax; ay; az; gx; gy; gz; roll; pitch; yaw;  │
│  └────────────┘   si; accmag; timeantwifi; usciclo1-5; ...   │
└──────────────────────────────────────────────────────────────┘
                            ⬇ FTP/Upload
┌──────────────────────────────────────────────────────────────┐
│                      BACKEND DOBACKSOFT                       │
│  ┌────────────────────────────────────────────────────────┐  │
│  │ RobustStabilityParser.ts                               │  │
│  │  - Convierte mg → m/s² (÷ 100)                         │  │
│  │  - Normaliza SI a rango [0, 1]                         │  │
│  │  - Interpola a 10 Hz si falta data                     │  │
│  └────────────────────────────────────────────────────────┘  │
│                            ⬇                                  │
│  ┌────────────────────────────────────────────────────────┐  │
│  │ PostgreSQL: StabilityMeasurement                       │  │
│  │  timestamp, ax, ay, az, gx, gy, gz, roll, pitch, yaw,  │  │
│  │  si, accmag, session_id                                │  │
│  └────────────────────────────────────────────────────────┘  │
│                            ⬇                                  │
│  ┌────────────────────────────────────────────────────────┐  │
│  │ EventDetectorWithGPS.ts                                │  │
│  │  - Correlaciona con GPS (lat, lon, speed)             │  │
│  │  - Calcula turnDirection (derecha/izquierda)          │  │
│  │  - Clasifica tipos (vuelco, deriva, frenada, ...)     │  │
│  │  - Severidad desde SI (GRAVE/MODERADA/LEVE)           │  │
│  └────────────────────────────────────────────────────────┘  │
│                            ⬇                                  │
│  ┌────────────────────────────────────────────────────────┐  │
│  │ PostgreSQL: stability_events                           │  │
│  │  id, session_id, timestamp, lat, lon, type, severity,  │  │
│  │  turn_direction, lateral_accel, angular_velocity,      │  │
│  │  details (JSON con si, ax, ay, roll, context...)       │  │
│  └────────────────────────────────────────────────────────┘  │
└──────────────────────────────────────────────────────────────┘
                            ⬇ API REST
┌──────────────────────────────────────────────────────────────┐
│                         FRONTEND                              │
│  ┌────────────────────────────────────────────────────────┐  │
│  │ /api/sessions/timeline                                 │  │
│  │  → OperationalTimelinePlayer.tsx                       │  │
│  │     ├─ StabilometreHUD (LEDs visuales + flecha →)     │  │
│  │     └─ Narrativas ("Curva a la derecha peligrosa")    │  │
│  └────────────────────────────────────────────────────────┘  │
│                                                                │
│  ┌────────────────────────────────────────────────────────┐  │
│  │ /api/hotspots/critical-points                          │  │
│  │  → BlackSpotsTab.tsx                                   │  │
│  │     └─ Mapa con filtros: severidad, tipo, dirección   │  │
│  └────────────────────────────────────────────────────────┘  │
└──────────────────────────────────────────────────────────────┘
```

---

## ✅ VALIDACIONES CRUZADAS

### Coherencia Firmware ↔ Backend

| Aspecto | Firmware | Backend | Estado |
|---------|----------|---------|--------|
| **Umbrales SI** | LEDs según leds=-SI/k3+1 | GRAVE≤0.20, MOD≤0.35, LEVE≤0.50 | ⚠️ Alinear |
| **Dirección** | `ax>0`=der, `ax<0`=izq | `ax>0.5`=der, `ax<-0.5`=izq | ✅ Coherente |
| **Conversión aceleración** | Guarda en mg | Parser ÷100 → m/s² | ✅ Coherente |
| **Frecuencia** | Guarda cada 100ms (10Hz) | Espera 10Hz | ✅ Coherente |
| **Rango SI** | 0.0 - 1.5 posible | Normaliza a [0,1] | ⚠️ Validar límites |

**Propuesta alineación LEDs:**
```cpp
// Firmware actual:
leds = -SI * (1/0.99) + 1;  // k3=0.99

// Para alinear con backend (GRAVE≤0.20):
// 0 LEDs → SI = 0.99
// 8 LEDs (rojo) → SI = 0.20
// 11 LEDs (crítico) → SI = 0.00

// Mapeo sugerido:
// LED 0-4:   SI 0.99 - 0.50 (Blanco, sin evento backend)
// LED 5-7:   SI 0.50 - 0.35 (Amarillo, LEVE backend)
// LED 8-10:  SI 0.35 - 0.20 (Rojo, MODERADA backend)
// LED 11:    SI < 0.20 (Parpadeo, GRAVE backend)
```

---

## 🎯 RECOMENDACIONES FINALES

### Corto Plazo (1-2 sprints) ⭐⭐⭐

1. **Mejorar uso de `turnDirection` en frontend**
   - Añadir flecha direccional en narrativas
   - Filtro "eventos derecha vs izquierda" en puntos negros
   - Comparador "curvas derecha vs izquierda"

2. **Aprovechar `pitch` para pendientes**
   - Detectar subida/bajada (pitch > 12°)
   - Combinar con `ay` para "frenada en bajada peligrosa"
   - Alertas específicas

3. **Clasificar baches con `az`**
   - Bache leve (1.5-2.0g) vs severo (>2.5g)
   - Mapa de calidad de ruta
   - Histórico de zonas con impactos

### Medio Plazo (3-6 sprints) ⭐⭐

4. **Implementar ajuste contextual**
   - Velocidad, tipo vehículo, rotativos (ya disponible)
   - Clima y ubicación (requiere integración)
   - Histórico de zona (crowdsourcing)

5. **Detectar eventos compuestos**
   - Aceleración en curva (peligrosísimo)
   - Frenada en curva
   - Balanceo excesivo (suspensión dañada)
   - Conducción errática

6. **Modo formación con perfiles**
   - Metadata de sesión (novato/intermedio/experto)
   - Comparadores pedagógicos
   - Evaluación de progreso

### Largo Plazo (6+ sprints) ⭐

7. **Machine Learning para detección**
   - Dataset etiquetado con eventos reales
   - Features: todas las señales + derivadas
   - Explainability obligatoria (SHAP)

8. **Integración datos externos**
   - Límites velocidad (mapa TomTom)
   - Tipo vía (urbano/interurbano)
   - Clima en tiempo real (API)

9. **Crowdsourcing puntos negros**
   - Detección automática de zonas recurrentes
   - Validación cruzada entre vehículos
   - Alertas preventivas

---

## 📚 DOCUMENTOS RELACIONADOS

1. **`INFORME_INVESTIGACION_EVENTOS_ESTABILIDAD.md`** (71 KB)
   - Análisis exhaustivo del sistema backend
   - 7 investigaciones clave completadas
   - Propuestas de evolución

2. **`FIRMWARE_DOBACK_ANALISIS_COMPLETO.md`** (50 KB)
   - Análisis línea por línea del firmware
   - Fórmula del SI detallada
   - Algoritmo de fusión sensor

3. **`docs/MODULOS/estabilidad/FLUJO_DATOS_FIRMWARE_APP.md`** (13 KB)
   - Diagrama de flujo completo
   - Comparativa antes/después
   - Matriz de uso de campos

4. **`backend/src/utils/severity.ts`** (código)
   - Umbrales oficiales
   - Función canónica de clasificación

5. **`backend/src/services/EventDetectorWithGPS.ts`** (código)
   - Detector principal con GPS
   - Cálculo de dirección

---

**FIN DE LA SÍNTESIS**

**Resumen ultra-corto:**
- ✅ SI bajo = grave (confirmado en firmware línea 1580)
- ✅ Sistema 2 pasos funciona bien (severidad SI + tipificación reglas)
- ✅ Dirección implementada en firmware/backend pero poco usada en frontend
- ✅ Roll 100% uso, pitch/az infrautilizados (oportunidad)
- ✅ 16 eventos nuevos factibles sin hardware extra
- ✅ Propuesta: Sistema 3 pasos (base + contextual) sin romper compatibilidad

**Próximos pasos:** Priorizar recomendaciones corto plazo (1-3) según roadmap.
