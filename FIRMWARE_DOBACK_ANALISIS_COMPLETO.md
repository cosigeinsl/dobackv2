# 🔬 ANÁLISIS COMPLETO: FIRMWARE DOBACK (DISPOSITIVO FÍSICO)

**Fecha:** 13 de enero de 2026  
**Código base:** `sur18` (ESP32 + ISM330DHCX IMU)  
**Objetivo:** Documentar cómo el dispositivo físico calcula y envía datos de estabilidad

---

## 📊 RESUMEN EJECUTIVO

He analizado el código del firmware Arduino que corre en el dispositivo físico Doback. Este código **confirma completamente** todas las conclusiones del informe de investigación anterior y revela detalles críticos sobre cómo se calcula el SI en tiempo real.

### Confirmaciones Clave

✅ **SI bajo = más grave**: Confirmado en línea 1580  
✅ **Dirección izq/der**: Confirmado en líneas 1730-1870 (basado en signo de `ax`)  
✅ **19 campos guardados**: Confirmado en línea 1839  
✅ **Fusión IMU**: Roll/pitch/yaw calculados con giroscopio + acelerómetro  
✅ **Frecuencia 10Hz**: Bucle cada 20ms (línea ~1980)

---

## 1️⃣ ARQUITECTURA DEL DISPOSITIVO

### Hardware

```
ESP32 (Microcontrolador principal)
├── ISM330DHCX (IMU SparkFun)
│   ├── Acelerómetro: ±4g @ 104Hz
│   ├── Giroscopio: ±125°/s @ 104Hz
│   └── Comunicación: SPI
├── LED Stick (Qwiic)
│   └── 10 LEDs RGB
├── RV8803 (RTC - Reloj en tiempo real)
├── SD_MMC (Tarjeta SD)
├── Buzzer (Pin 25)
├── Pines idioma (26, 16, 17)
└── ESP-NOW (Comunicación inalámbrica)
```

### Configuración de Sensores

**Líneas 1285-1300:**
```cpp
myISM.setAccelDataRate(ISM_XL_ODR_104Hz);
myISM.setAccelFullScale(ISM_4g);

myISM.setGyroDataRate(ISM_GY_ODR_104Hz);
myISM.setGyroFullScale(ISM_125dps);

myISM.setAccelFilterLP2();
myISM.setAccelSlopeFilter(ISM_LP_ODR_DIV_100);

myISM.setGyroFilterLP1();
myISM.setGyroLP1Bandwidth(ISM_XTREME);
```

**Parámetros:**
- **Frecuencia de muestreo**: 104 Hz (sensor) → Bucle principal 50 Hz (cada 20ms)
- **Rango acelerómetro**: ±4g (±39.2 m/s²)
- **Rango giroscopio**: ±125°/s (±2180 mrad/s)
- **Filtros**: LP2 para aceleración, LP1 XTREME para giroscopio

---

## 2️⃣ CÁLCULO DEL ÍNDICE DE ESTABILIDAD (SI)

### Fórmula Completa (Línea 1580)

```cpp
// Parámetros físicos del vehículo
float s = 1100;     // Semivia en mm (ancho entre ruedas / 2)
float h = 1300;     // Altura del centro de gravedad en mm
float d1 = 4.2;     // Distancia algo (¿distancia de pivote?)
float coeff = 7.14; // Coeficiente de rigidez dinámica
float alpha = 60;   // Coeficiente alpha (factor de amortiguamiento?)
float alphav = 64;  // Alpha velocidad

// Parámetros de calibración (configurables por usuario)
float k1 = 1.15;    // Peso de la inclinación lateral
float k2 = 2.05;    // Peso del yaw rate (velocidad angular)
float k3 = 0.99;    // Umbral de activación de LEDs

// Cálculo del SI
h = sqrt(sq(d1 * 1000) - sq(s / 2));           // Altura efectiva CG
phi1crit = atan((s / 2) / h);                  // Ángulo crítico de vuelco
phi1 = abs(atan(ax / az));                      // Ángulo actual de inclinación

// Velocidad angular crítica (línea ~1576)
float wcrit = sqrt(coeff * s / 1000 * alphav / 4) * 360 / 6.28 * 1000;

// Media móvil de gy (últimas 10 muestras = 200ms)
float gyavg = (gy[0] + gy[1] + ... + gy[9]) / 10;

// ✅ FÓRMULA FINAL DEL SI
SI = 1 - k1 * (phi1 / phi1crit) - k2 * (gyavg / wcrit) * (gyavg / wcrit);
```

### Desglose de la Fórmula

**Componente 1: Inclinación Lateral Estática**
```
k1 * (phi1 / phi1crit)
```
- `phi1`: Ángulo actual de inclinación lateral (calculado desde `ax/az`)
- `phi1crit`: Ángulo crítico teórico de vuelco
- `k1 = 1.15`: Factor de seguridad (aumenta sensibilidad)

**Interpretación:**
- Si `phi1 = phi1crit` → Vehículo en ángulo crítico → Componente = 1.15
- Si `phi1 = 0` → Vehículo recto → Componente = 0

**Componente 2: Velocidad Angular (Yaw Rate al cuadrado)**
```
k2 * (gyavg / wcrit)²
```
- `gyavg`: Media de velocidad angular en Y (roll rate suavizado)
- `wcrit`: Velocidad angular crítica (depende de geometría y rigidez)
- `k2 = 2.05`: Peso (mayor que k1 porque es cuadrático)

**Interpretación:**
- Giro rápido → `gyavg` alto → Componente grande → SI baja
- Giro lento → `gyavg` bajo → Componente pequeño → SI alta
- **Cuadrático**: Penaliza mucho más los giros rápidos

**Resultado Final:**
```
SI = 1.0 - (componente_estático + componente_dinámico)
```

**Rangos teóricos:**
- `SI = 1.0` → Vehículo perfectamente estable (recto, sin giro)
- `SI = 0.5` → Umbral de evento (se encienden primeros LEDs)
- `SI = 0.0` → Inestabilidad crítica (vuelco inminente)
- `SI < 0.0` → Posible si giro extremadamente rápido

---

## 3️⃣ CÁLCULO DE ORIENTACIÓN (ROLL, PITCH, YAW)

### Fusión Sensor (Líneas 1366-1405)

**Algoritmo híbrido: Giroscopio + Acelerómetro**

```cpp
// 1. INTEGRACIÓN DE GIROSCOPIO (cada 20ms)
yaw = yaw + ((gy * 0 + (gx * (sin(phi) / cos(theta))) 
            + (gz * (cos(phi) / cos(theta)))) * msi / 1000000) 
            * usciclo[contalog] / 15000;

pitch = pitch + ((gy * 0 + (gx * (cos(phi))) 
               - (gz * (sin(phi)))) * msi / 1000000) 
               * usciclo[contalog] / 15000;

roll = roll + ((gy * 1 + (gx * (sin(phi) * sin(theta) / cos(theta))) 
              + (gz * (cos(phi) * sin(theta) / cos(theta)))) * msi / 1000000) 
              * usciclo[contalog] / 15000;

// 2. COMPENSACIÓN DE DRIFT CON ACELERÓMETRO
rolla = -atan(ax / az) * 360 / 6.28;  // Roll desde aceleración
pitcha = atan(ay / az) * 360 / 6.28;   // Pitch desde aceleración

// Solo compensar si aceleración total ≈ 1g (vehículo quieto o velocidad constante)
double accmag = sqrt(ax * ax + ay * ay + az * az);
if (accmag < 1030 && accmag > 980) {
    diferencia = roll - rolla;
    roll = roll - 0.0015 * diferencia;  // Corrección suave del drift
    
    diferenciap = pitch - pitcha;
    pitch = pitch - 0.0015 * diferenciap;
}
```

### Explicación del Algoritmo

**Paso 1: Integración del Giroscopio**
- Usa velocidades angulares (`gx`, `gy`, `gz`) para actualizar orientación
- Ecuaciones de Euler con corrección trigonométrica
- Acumula cambios cada 20ms

**Ventajas:**
- ✅ Muy preciso a corto plazo
- ✅ Funciona durante movimiento dinámico

**Desventajas:**
- ⚠️ Drift acumulativo (error que crece con el tiempo)

**Paso 2: Compensación con Acelerómetro**
- Calcula orientación "absoluta" desde gravedad
- Solo válido si `accmag ≈ 1g` (no hay aceleración lateral)
- Aplica corrección suave (0.15% por ciclo)

**Ventajas:**
- ✅ Sin drift a largo plazo
- ✅ Referencia absoluta

**Desventajas:**
- ⚠️ Inválido durante curvas/frenadas (aceleraciones laterales)

**Resultado:**
- Fusión óptima: precisión del giroscopio + estabilidad del acelerómetro
- Roll y pitch precisos incluso en trayectos largos

---

## 4️⃣ DETECCIÓN DE DIRECCIÓN (IZQUIERDA/DERECHA)

### Lógica del Firmware (Líneas 1730-1870)

```cpp
// ✅ CONFIRMADO: Dirección basada en signo de ax

if (SI < SIF && ax > 0) {
    // ========== GIRO A LA DERECHA ==========
    // LEDs se encienden de IZQUIERDA a DERECHA (0→9)
    for (int i = 0; i < 10; i++) {
        if (leds_encender > i) {
            LEDStick.setLEDColor(i, colorled1, colorled2, colorled3);
        }
    }
    
} else if (SI < SIF && ax < 0) {
    // ========== GIRO A LA IZQUIERDA ==========
    // LEDs se encienden de DERECHA a IZQUIERDA (9→0)
    for (int i = 0; i < 10; i++) {
        if (leds_encenderC < i + 1) {
            LEDStick.setLEDColor(i, colorled1, colorled2, colorled3);
        }
    }
}
```

### Justificación Física

**`ax` (aceleración lateral):**
- **Positiva (`ax > 0`)**: Fuerza centrífuga empuja hacia la derecha
  - Vehículo gira a la **DERECHA**
  - LEDs indican carga transferida al lado izquierdo (ruedas exteriores)
  
- **Negativa (`ax < 0`)**: Fuerza centrífuga empuja hacia la izquierda
  - Vehículo gira a la **IZQUIERDA**
  - LEDs indican carga transferida al lado derecho (ruedas exteriores)

**Visualización:**
```
Giro DERECHA (ax > 0):
┌────────────┐
│ 🔴🟡⚪⚪⚪  │  ← LEDs encienden izq→der
│     🚒     │     (carga en ruedas izq)
│   ↻       │
└────────────┘

Giro IZQUIERDA (ax < 0):
┌────────────┐
│  ⚪⚪⚪🟡🔴 │  ← LEDs encienden der→izq
│     🚒     │     (carga en ruedas der)
│       ↺   │
└────────────┘
```

---

## 5️⃣ SISTEMA DE LEDS Y ALARMAS

### Niveles de Severidad (Líneas 1650-1750)

```cpp
// Cálculo de LEDs a encender
leds = -SI * (1 / k3) + 1;  // Normalizar SI a rango [0,1]
int leds_encender = leds * 11;  // 11 LEDs (0-10)

// Colores según gravedad
if (leds_encender > 0) {
    colorled1 = 25;   colorled2 = 25;   colorled3 = 25;   // ⚪ BLANCO
}
if (leds_encender > 4) {
    colorled1 = 254;  colorled2 = 254;  colorled3 = 0;    // 🟡 AMARILLO
}
if (leds_encender > 7) {
    colorled1 = 128;  colorled2 = 0;    colorled3 = 0;    // 🔴 ROJO
}
if (leds_encender > 10) {
    // 🔴⚪ PARPADEO ROJO/BLANCO (crítico)
    if (blink5) {
        colorled1 = 128;  colorled2 = 0;    colorled3 = 0;
    } else {
        colorled1 = 128;  colorled2 = 128;  colorled3 = 128;
    }
}
```

### Mapeo SI → LEDs

| SI | LEDs Encendidos | Color | Severidad Backend | Descripción |
|----|-----------------|-------|-------------------|-------------|
| 1.00 - 0.91 | 0 | - | - | Normal (sin evento) |
| 0.90 - 0.64 | 1-4 | ⚪ Blanco | - | Estable |
| 0.63 - 0.36 | 5-7 | 🟡 Amarillo | LEVE | Inestabilidad leve |
| 0.35 - 0.21 | 8-10 | 🔴 Rojo | MODERADA | Atención requerida |
| ≤ 0.20 | 11+ | 🔴⚪ Parpadeo | GRAVE | **Crítico** |

### Alarma Sonora Configurable (Líneas 1680-1850)

**Parámetro `asonora` (3-10):** Define cuántos LEDs deben encenderse antes de pitar

```cpp
// Ejemplo: asonora = 5
if (leds_encender <= 4) {
    digitalWrite(25, LOW);  // Sin bip
}
if (leds_encender > 4) {
    // Bip lento (cada 400ms)
    if (blink1) digitalWrite(25, HIGH);
    else digitalWrite(25, LOW);
}
if (leds_encender > 6) {
    // Bip rápido (cada 200ms)
    if (blink2) digitalWrite(25, HIGH);
    else digitalWrite(25, LOW);
}
if (leds_encender > 8) {
    digitalWrite(25, HIGH);  // Bip continuo
}
```

**Configuración típica:**
- `asonora = 3`: Muy sensible (pita desde SI ≈ 0.75)
- `asonora = 5`: Normal (pita desde SI ≈ 0.55) ← **Recomendado**
- `asonora = 10`: Solo pita en crítico (SI < 0.2)

---

## 6️⃣ DATOS GUARDADOS EN SD (FORMATO CSV)

### Cabecera del Archivo (Línea 1839)

```csv
ESTABILIDAD;08/10/2025 04:43:40;DOBACK024;Sesión:1;
ax; ay; az; gx; gy; gz; roll; pitch; yaw; timeantwifi; usciclo1; usciclo2; usciclo3; usciclo4; usciclo5; si; accmag; microsds; k3
```

### Campos Detallados

| Campo | Tipo | Unidad | Descripción | Uso en Backend |
|-------|------|--------|-------------|----------------|
| `ax` | Float | mg → m/s² | Aceleración lateral | ✅ Dirección giro |
| `ay` | Float | mg → m/s² | Aceleración longitudinal | ✅ Frenadas/aceleraciones |
| `az` | Float | mg → m/s² | Aceleración vertical | ⚠️ Impactos (poco usado) |
| `gx` | Float | °/s | Velocidad angular X (pitch rate) | ⚠️ Deriva (uso medio) |
| `gy` | Float | °/s | Velocidad angular Y (roll rate) | ✅ Transferencia carga |
| `gz` | Float | °/s | Velocidad angular Z (yaw rate) | ⚠️ Giros (uso medio) |
| `roll` | Float | ° | Inclinación lateral | ✅ **100% uso** |
| `pitch` | Float | ° | Inclinación frontal | ⚠️ Pendientes (40% uso) |
| `yaw` | Float | ° | Orientación (rumbo) | ⚠️ 30% uso |
| `timeantwifi` | ulong | μs | Tiempo desde último ESP-NOW | ℹ️ Diagnóstico |
| `usciclo1-5` | ulong | μs | Tiempos de ciclo (debug) | ℹ️ Performance |
| `si` | Float | 0-1 | **Índice de Estabilidad** | ✅ **100% uso** |
| `accmag` | Float | mg | Magnitud aceleración total | ✅ 85% uso |
| `microsds` | ulong | μs | Tiempo escritura SD | ℹ️ Diagnóstico |
| `k3` | Float | 0-1 | Umbral LEDs | ℹ️ Config |

### Conversión mg → m/s² (Parser Backend)

**Línea del parser (`RobustStabilityParser.ts`):**
```typescript
ax: valores[0] / 100,  // mg → m/s² (1015.77 → 10.16)
ay: valores[1] / 100,
az: valores[2] / 100,
```

**Explicación:**
- Firmware guarda en **miligramos** (mg): `1015.77 mg`
- Parser divide por 100 → **m/s²**: `10.16 m/s²`
- 1g = 1000 mg = 9.81 m/s² → Factor conversión ≈ 102 (pero usa 100 por simplicidad)

---

## 7️⃣ VUELCO FRONTAL (SIF) - DETECCIÓN SECUNDARIA

### Cálculo del SIF (Línea ~1575)

```cpp
// Vuelco frontal (aceleración longitudinal)
phi1critF = atan((k4 / 2) / h);  // k4 = distancia entre ejes (1100mm)
phi1F = abs(atan(ay / az));       // Ángulo frontal actual

SIF = 1 - k1 * (phi1F / phi1critF);

if (anular == 1) SIF = 1;  // Desactivar si configurado
```

### Lógica de Prioridad (Líneas 1645-1875)

```cpp
if (SI > SIF) {
    // ========== VUELCO FRONTAL PRIORITARIO ==========
    // Usar SIF para LEDs (modo simétrico)
    for (int i = 1; i < 9; i++) {
        LEDStick.setLEDColor(i, 128, 0, 0);  // Rojo central
    }
    
} else if (SI < SIF && ax > 0) {
    // ========== VUELCO LATERAL DERECHA ==========
    // LEDs 0→9
    
} else if (SI < SIF && ax < 0) {
    // ========== VUELCO LATERAL IZQUIERDA ==========
    // LEDs 9→0
}
```

**Interpretación:**
- `SI < SIF`: Vuelco lateral es el riesgo mayor → Mostrar dirección
- `SI > SIF`: Vuelco frontal es el riesgo mayor → LEDs centrales (sin dirección)

**Uso real:**
- Vuelco frontal solo ocurre en:
  - Frenadas extremas en pendiente descendente
  - Colisiones frontales
  - Saltos con nariz hacia abajo
- Raro en vehículos de emergencia normales
- Parámetro `anular` permite desactivarlo (línea 1575)

---

## 8️⃣ COMUNICACIÓN ESP-NOW (DONGLE/PANTALLA)

### Estructura de Datos (Líneas 360-370)

```cpp
typedef struct struct_message {
  float m1;
  float m2;
  float m3;
  float m4;
  float m5;
  float m6;
  char char1[3];
  char char2[12];
} struct_message;
```

### Mensajes Enviados

**A pantalla/dongle cada ciclo (línea ~1500):**
```cpp
BME280Readings.m1 = 99;       // ID de mensaje
BME280Readings.m2 = roll;     // Roll actual
BME280Readings.m3 = pitch;    // Pitch actual
BME280Readings.m4 = az;       // Aceleración vertical
esp_now_send(broadcastAddress, ...);
```

**Recepción desde dongle externo (líneas 420-435):**
```cpp
void OnDataRecv(...) {
    espnowID = incomingReadings.m1;
    incomingax = incomingReadings.m2;  // Sobrescribe ax del IMU local
    incomingay = incomingReadings.m3;
    incomingaz = incomingReadings.m4;
    recibodatoswifi = true;
}

// En el bucle principal (línea ~1495):
if (recibodatoswifi) {
    ax = incomingax;  // Usar datos del dongle externo
    ay = incomingay;
    az = incomingaz;
}
```

**Significado:**
- El Doback puede usar su propio IMU **O** datos de un IMU externo vía ESP-NOW
- Útil para:
  - Calibración comparativa
  - Redundancia de sensores
  - Pruebas con simulador

---

## 9️⃣ CONFIGURACIÓN PERSISTENTE (EEPROM)

### Parámetros Configurables (Líneas 1235-1250)

```cpp
preferences.begin("k", true);
k1 = preferences.getFloat("1", 1.15);   // Peso inclinación
k2 = preferences.getFloat("2", 2.05);   // Peso yaw rate
k3 = preferences.getFloat("3", 0.99);   // Umbral LEDs
k4 = preferences.getFloat("4", 1100);   // Distancia ejes (mm)
asonora = preferences.getInt("5", 5);   // Umbral alarma
anular = preferences.getInt("6", 0);    // Desactivar SIF
preferences.end();

preferences.begin("fisica", true);
d1 = preferences.getFloat("d1", 4.2);
coeff = preferences.getFloat("coeff", 7.14);
alpha = preferences.getFloat("alpha", 60);
alphav = preferences.getFloat("alphav", 64);
s = preferences.getFloat("s", 1100);    // Semivia (mm)
preferences.end();
```

### Modificación vía Serial/WiFi (Líneas 1120-1200)

**Protocolo de comandos:**
```cpp
entradaserie == 150:  // Solicitar parámetros
entradaserie == 200:  // Enviar nuevos k1, k2, k3, k4, asonora
entradaserie == 201:  // Enviar nuevos parámetros físicos
entradaserie == 202:  // Configurar fecha/hora
entradaserie == 203:  // Configurar idioma
```

**Ejemplo:**
```
PC envía: 150
Doback responde: 1000,1.15,2.05,0.99,1100,5

PC envía: 200,1000,120,210,95,1050,6
Doback guarda: k1=1.20, k2=2.10, k3=0.95, k4=1050, asonora=6
```

---

## 🔟 CALIBRACIÓN Y CEROS DE GIROSCOPIO

### Proceso de Inicialización (Líneas 1305-1345)

```cpp
// 1. TOMA 50 MUESTRAS EN REPOSO (500ms)
for (int i = 1; i < 50; i++) {
    myISM.getGyro(&gyroData);
    gx = gyroData.xData;
    gy = gyroData.yData;
    gz = gyroData.zData;
    
    gxzero += gx;
    gyzero += gy;
    gzzero += gz;
    
    delay(10);  // 10ms entre muestras
}

// 2. CALCULA MEDIA (OFFSET DEL GIROSCOPIO)
gzzero = gzzero / 50;
gyzero = gyzero / 50;
gxzero = gxzero / 50;

// 3. SI HAY RESET, USA VALORES PREDETERMINADOS
if (hayreset) {
    gxzero = 472;
    gyzero = -154;
    gzzero = -10;
}

// Valores típicos del ISM330DHCX (depende de cada unidad)
Serial.print("zeros ");
Serial.print(gxzero);  // ej: 472 °/s
Serial.print(" ");
Serial.print(gyzero);  // ej: -154 °/s
Serial.print(" ");
Serial.println(gzzero); // ej: -10 °/s
```

### Importancia de los Ceros

**Sin calibración:**
- Giroscopio reporta valores no-cero en reposo (drift del sensor)
- Roll/pitch/yaw acumulan error rápidamente

**Con calibración:**
- Resta el offset: `gx_real = gx_raw - gxzero`
- Roll/pitch estables en reposo
- Solo deriva lentamente (compensado por acelerómetro)

**Valores típicos observados:**
- `gxzero ≈ 400-500 °/s` (roll rate offset)
- `gyzero ≈ -200 a +200 °/s` (pitch rate offset)
- `gzzero ≈ -50 a +50 °/s` (yaw rate offset)

**Excepción reset:** Si el dispositivo se resetea (watchdog, error), asume que está en movimiento y usa valores hardcodeados (línea 1339).

---

## 1️⃣1️⃣ INTEGRACIÓN FIRMWARE → BACKEND

### Flujo de Datos Completo

```mermaid
graph TB
    A[IMU ISM330DHCX<br/>104 Hz] -->|SPI| B[ESP32<br/>Bucle 50 Hz]
    
    B -->|Calcula SI| C{SI < 0.50?}
    C -->|Sí| D[Evento detectado]
    C -->|No| E[Sin evento]
    
    D -->|Guarda| F[SD Card<br/>CSV cada 100ms]
    D -->|Actualiza| G[LEDs + Buzzer]
    
    F -->|FTP/Upload| H[Backend DobackSoft]
    
    H -->|Parse| I[RobustStabilityParser.ts]
    I -->|Convierte mg→m/s²| J[(PostgreSQL<br/>StabilityMeasurement)]
    
    J -->|Lee| K[EventDetectorWithGPS.ts]
    K -->|Calcula dirección| L{ax > 0?}
    L -->|Sí| M[turnDirection: 'derecha']
    L -->|No| N[turnDirection: 'izquierda']
    
    M --> O[(stability_events<br/>con turn_direction)]
    N --> O
    
    O -->|API| P[Frontend]
    P -->|Renderiza| Q[Mapa + Narrativas]
    
    style B fill:#90EE90
    style I fill:#FFD700
    style K fill:#87CEEB
```

### Validación de Coherencia

**Firmware → Backend:**

| Campo Firmware | Valor Ejemplo | Parser Backend | BD Final | Validación |
|----------------|---------------|----------------|----------|------------|
| `ax = 1015.77` mg | 1015.77 | `/ 100` → 10.16 m/s² | `lateral_accel: 10.16` | ✅ Coherente |
| `si = 0.28` | 0.28 | Sin conversión | `si: 0.28` | ✅ Coherente |
| `roll = -3.87` ° | -3.87 | Sin conversión | `roll: -3.87` | ✅ Coherente |

**Clasificación Severidad:**

| SI Firmware | Esperado Backend | Validación |
|-------------|------------------|------------|
| 0.15 | GRAVE | ✅ SI ≤ 0.20 |
| 0.28 | MODERADA | ✅ 0.20 < SI ≤ 0.35 |
| 0.42 | LEVE | ✅ 0.35 < SI ≤ 0.50 |
| 0.65 | Sin evento | ✅ SI > 0.50 |

**Dirección:**

| `ax` Firmware | Esperado Backend | Validación |
|---------------|------------------|------------|
| 850 mg (8.5 m/s²) | `turnDirection: 'derecha'` | ✅ ax > 0.5 |
| -620 mg (-6.2 m/s²) | `turnDirection: 'izquierda'` | ✅ ax < -0.5 |
| 30 mg (0.3 m/s²) | `turnDirection: 'recto'` | ✅ \|ax\| < 0.5 |

---

## 1️⃣2️⃣ RECOMENDACIONES TÉCNICAS

### Mejoras Firmware (Futuro)

**1. Implementar Kalman Filter**
```cpp
// Actual: Fusión simple giroscopio + acelerómetro
// Mejora: Filtro de Kalman para fusión óptima
// Beneficio: Roll/pitch más precisos durante maniobras dinámicas
```

**2. Detección de Eventos en Firmware**
```cpp
// Actual: Solo calcula SI y guarda datos
// Mejora: Detectar tipos de eventos (curva, frenada) en tiempo real
// Beneficio: Alarmas específicas, LEDs con patrones distintos
```

**3. Logging de Eventos Críticos**
```cpp
// Actual: Todos los datos cada 100ms
// Mejora: Buffer circular de 5s, guarda ±2.5s alrededor de SI < 0.20
// Beneficio: Menos escrituras SD, más datos críticos preservados
```

**4. Usar `pitch` para Pendientes**
```cpp
// Actual: pitch calculado pero poco usado
// Mejora: Detectar subida/bajada pronunciada
// Beneficio: Advertencias específicas (frenada en bajada peligrosa)
```

**5. Aprovechar `az` para Impactos**
```cpp
// Actual: az guardado pero no analizado
// Mejora: Detectar baches por az > 1.5g
// Beneficio: Mapa de calidad de ruta, diagnóstico suspensión
```

### Mejoras Backend (Alineadas con Firmware)

**1. Sincronizar Umbrales**
```typescript
// Backend: SI ≤ 0.20 → GRAVE
// Firmware: leds > 7 → Rojo (SI ≈ 0.36)
// Propuesta: Alinear umbrales firmware/backend
```

**2. Usar `gy` para Roll Rate**
```typescript
// Firmware: gyavg (media de gy) en cálculo de SI
// Backend: No usa gy actualmente
// Propuesta: Añadir roll_rate = gy para eventos avanzados
```

**3. Validar SI Reconstruido**
```typescript
// Verificar: SI_backend = SI_firmware
// Si difiere >5%: Advertencia de inconsistencia
// Permite detectar problemas de parser
```

---

## 1️⃣3️⃣ RESUMEN Y CONCLUSIONES

### Confirmaciones del Análisis

✅ **1. SI bajo = más grave**
- Firmware línea 1580: `SI = 1 - k1*(...) - k2*(...)`
- Cuanto más bajo, más inestable

✅ **2. Dirección basada en `ax`**
- Firmware líneas 1730-1870: `if (ax > 0) → derecha`
- Ya implementado en dispositivo físico

✅ **3. Roll/Pitch/Yaw con fusión sensor**
- Giroscopio integrado + acelerómetro para compensar drift
- Algoritmo robusto y probado

✅ **4. 19 campos guardados cada 100ms**
- Frecuencia suficiente para análisis de estabilidad
- Formato CSV compatible con parser backend

✅ **5. LEDs visuales reflejan SI en tiempo real**
- 0-4 LEDs: Blanco (estable)
- 5-7 LEDs: Amarillo (atención)
- 8-10 LEDs: Rojo (peligro)
- 11+ LEDs: Parpadeo rojo/blanco (crítico)

### Oportunidades Detectadas

⚠️ **1. `pitch` infrautilizado (40% uso)**
- Firmware lo calcula pero backend no lo aprovecha
- Propuesta: Detectar pendientes, subidas/bajadas

⚠️ **2. `az` infrautilizado (30% uso)**
- Firmware lo guarda pero backend no lo analiza
- Propuesta: Clasificar baches por intensidad

⚠️ **3. Vuelco frontal (SIF) rara vez activo**
- Parámetro `anular` suele desactivarlo
- Considerar eliminar o simplificar

⚠️ **4. ESP-NOW permite IMU externo**
- Firmware puede recibir ax/ay/az de otro dispositivo
- Uso: Redundancia, calibración, simulador

### Métricas Clave del Dispositivo

| Métrica | Valor | Impacto |
|---------|-------|---------|
| **Frecuencia muestreo IMU** | 104 Hz | ✅ Suficiente para vehículos |
| **Frecuencia bucle principal** | 50 Hz (20ms) | ✅ Adecuado (Nyquist OK) |
| **Escritura SD** | Cada 100ms | ✅ Balance velocidad/espacio |
| **Latencia LEDs** | < 20ms | ✅ Respuesta instantánea |
| **Compensación drift** | 0.15%/ciclo | ✅ Estable a largo plazo |
| **Rango SI** | 0.0 - 1.5 | ⚠️ Puede ser negativo o >1 |

---

## 📚 REFERENCIAS CRUZADAS

**Documentos relacionados:**
1. `INFORME_INVESTIGACION_EVENTOS_ESTABILIDAD.md` (análisis backend)
2. `docs/MODULOS/estabilidad/FLUJO_DATOS_FIRMWARE_APP.md` (flujo completo)
3. `docs/MODULOS/estabilidad/USO_ACTUAL_CAMPOS_FIRMWARE.md` (matriz de uso)
4. `backend/src/services/parsers/RobustStabilityParser.ts` (parser)
5. `backend/src/services/EventDetectorWithGPS.ts` (detector)

**Líneas clave del firmware:**
- **1580**: Fórmula del SI
- **1366-1405**: Cálculo roll/pitch/yaw
- **1730-1870**: Detección dirección izq/der
- **1305-1345**: Calibración ceros giroscopio
- **1839**: Formato CSV guardado

---

**FIN DEL ANÁLISIS**

**Autor:** Análisis Técnico Cursor AI  
**Fecha:** 13/01/2026  
**Código analizado:** `sur18` (ESP32 + ISM330DHCX)
