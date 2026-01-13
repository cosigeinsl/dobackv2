# 📊 Guía de Campos Nuevos - Sistema de Eventos

**Versión:** 1.0  
**Última actualización:** 13 de enero de 2026

---

## 📋 Resumen

Esta guía documenta los 5 campos nuevos añadidos al sistema de eventos de estabilidad en la tabla `stability_events`:

1. **turn_direction** - Dirección de la maniobra
2. **lateral_accel** - Aceleración lateral (ax)
3. **longitudinal_accel** - Aceleración longitudinal (ay)
4. **vertical_accel** - Aceleración vertical (az)
5. **angular_velocity** - Velocidad angular total

---

## 1️⃣ turn_direction

### Definición

Indica la dirección de la maniobra detectada basándose en las aceleraciones lateral (ax) y longitudinal (ay).

### Tipo de Dato

```typescript
turn_direction?: 'derecha' | 'izquierda' | 'frontal' | 'recto'
```

**Base de datos:** `VARCHAR(10)`

### Valores Posibles

| Valor | Significado | Condición |
|-------|-------------|-----------|
| `'derecha'` | Giro a la derecha | ax > 0.5 m/s² |
| `'izquierda'` | Giro a la izquierda | ax < -0.5 m/s² |
| `'frontal'` | Frenada o aceleración frontal | \|ay\| > 2.0 m/s² && \|ax\| ≤ 0.5 m/s² |
| `'recto'` | Sin maniobra significativa | \|ax\| ≤ 0.5 m/s² && \|ay\| ≤ 2.0 m/s² |

### Cálculo

```typescript
function calcularDireccionManiobra(ax: number, ay: number): 'derecha' | 'izquierda' | 'frontal' | 'recto' {
    const axAbs = Math.abs(ax);
    const ayAbs = Math.abs(ay);
    
    // Prioridad 1: Movimiento lateral significativo (curva)
    if (axAbs > 0.5) {  // m/s²
        return ax > 0 ? 'derecha' : 'izquierda';
    }
    
    // Prioridad 2: Movimiento longitudinal sin lateral (frenada/aceleración)
    if (ayAbs > 2.0 && axAbs <= 0.5) {
        return 'frontal';
    }
    
    // Sin movimiento significativo
    return 'recto';
}
```

### Origen (Firmware)

Del firmware Doback (línea 1758-1900):
- `ax > 0` → LEDs encienden izquierda→derecha (giro a DERECHA)
- `ax < 0` → LEDs encienden derecha→izquierda (giro a IZQUIERDA)
- Firmware usa `phi1 = atan(ax/az)` para inclinación lateral

### Visualización

**EventDetailsModal:**
```tsx
🔄 Giro: ⬅️ Izquierda
🔄 Giro: ➡️ Derecha
🔄 Giro: ⬆️ Frontal
```

**EventNarrative:**
```
"Curva peligrosa a la izquierda con alta aceleración lateral"
"Frenada brusca frontal en zona urbana"
```

### Ejemplos de Uso

**Filtrar eventos por dirección:**
```sql
SELECT * FROM stability_events 
WHERE turn_direction = 'derecha' 
  AND severity = 'GRAVE';
```

**Frontend - Filtro BlackSpots:**
```typescript
const filteredEvents = events.filter(e => 
  turnDirectionFilter === 'all' || e.turn_direction === turnDirectionFilter
);
```

---

## 2️⃣ lateral_accel

### Definición

Aceleración lateral del vehículo (eje X del IMU), perpendicular a la dirección de marcha.

### Tipo de Dato

```typescript
lateral_accel?: number  // m/s²
```

**Base de datos:** `DOUBLE PRECISION`

### Rango de Valores

| Rango | Interpretación |
|-------|----------------|
| `-39.2 a -5.0` | Curva cerrada a izquierda (alta g) |
| `-5.0 a -0.5` | Giro moderado a izquierda |
| `-0.5 a 0.5` | Movimiento recto/estable |
| `0.5 a 5.0` | Giro moderado a derecha |
| `5.0 a 39.2` | Curva cerrada a derecha (alta g) |

**Límite físico:** ±4g = ±39.2 m/s²

### Conversión desde Firmware

**Firmware:** Valor en miligramos (mg)  
**Backend:** Conversión a m/s²

```typescript
const ax_ms2 = ax_mg / 100;  // mg → m/s²
// Ejemplo: 250 mg → 2.50 m/s²
```

### Origen (Firmware)

- **Sensor:** ISM330DHCX (acelerómetro 3 ejes)
- **Rango:** ±4g (configurable)
- **Muestreo:** 10 Hz
- **Uso:** Cálculo de `phi1 = atan(ax/az)` para SI lateral

### Visualización

```tsx
{event.lateral_accel !== undefined && Math.abs(event.lateral_accel) > 0.1 && (
  <Typography variant="body2" color="text.secondary">
    ↔️ Acel. Lateral: {event.lateral_accel.toFixed(2)} m/s²
  </Typography>
)}
```

**Colores según magnitud:**
- Verde: |ax| < 2.0 m/s² (0.2g) - Normal
- Amarillo: 2.0 ≤ |ax| < 4.0 m/s² (0.4g) - Moderado
- Naranja: 4.0 ≤ |ax| < 6.0 m/s² (0.6g) - Alto
- Rojo: |ax| ≥ 6.0 m/s² (0.6g) - Crítico

### Ejemplos de Uso

**Detectar curvas peligrosas:**
```sql
SELECT * FROM stability_events 
WHERE ABS(lateral_accel) > 5.0  -- > 0.5g
  AND speed > 50  -- km/h
  AND severity IN ('GRAVE', 'MODERADA');
```

**Análisis estadístico:**
```typescript
const avgLateralAccel = events.reduce((sum, e) => 
  sum + Math.abs(e.lateral_accel || 0), 0
) / events.length;
```

---

## 3️⃣ longitudinal_accel

### Definición

Aceleración longitudinal del vehículo (eje Y del IMU), en la dirección de marcha.

### Tipo de Dato

```typescript
longitudinal_accel?: number  // m/s²
```

**Base de datos:** `DOUBLE PRECISION`

### Rango de Valores

| Rango | Interpretación |
|-------|----------------|
| `-39.2 a -5.0` | Frenada severa/emergencia |
| `-5.0 a -3.0` | Frenada brusca |
| `-3.0 a -1.0` | Desaceleración moderada |
| `-1.0 a 1.0` | Velocidad constante |
| `1.0 a 3.0` | Aceleración normal |
| `3.0 a 5.0` | Aceleración fuerte |
| `5.0 a 39.2` | Aceleración severa |

**Límite físico:** ±4g = ±39.2 m/s²

### Conversión desde Firmware

```typescript
const ay_ms2 = ay_mg / 100;  // mg → m/s²
// Ejemplo: -420 mg → -4.20 m/s² (frenada brusca)
```

### Origen (Firmware)

- **Sensor:** ISM330DHCX
- **Uso:** Cálculo de `phi1F = atan(ay/az)` para vuelco frontal (SIF)
- **Detección:** Frenadas y aceleraciones

### Tipos de Eventos Relacionados

```typescript
// Frenadas
if (ay < -3.0) {
  const severidad = ay < -5.0 ? 'SEVERA' : 'BRUSCA';
  tipos.push(`FRENADA_${severidad}`);
}

// Aceleraciones
if (ay > 3.0) {
  const severidad = ay > 5.0 ? 'SEVERA' : 'FUERTE';
  tipos.push(`ACELERACION_${severidad}`);
}
```

### Visualización

```tsx
{event.longitudinal_accel !== undefined && Math.abs(event.longitudinal_accel) > 0.1 && (
  <Typography variant="body2" color="text.secondary">
    ⬆️ Acel. Longitud.: {event.longitudinal_accel.toFixed(2)} m/s²
  </Typography>
)}
```

**Iconos:**
- `⬆️` Aceleración positiva (hacia adelante)
- `⬇️` Aceleración negativa (frenada)

### Ejemplos de Uso

**Detectar frenadas bruscas:**
```sql
SELECT * FROM stability_events 
WHERE longitudinal_accel < -3.0  -- Frenada brusca
  AND rotativoState IN (2, 5)    -- Con rotativo
ORDER BY longitudinal_accel ASC;
```

**Análisis por conductor:**
```typescript
const frenadaBruscaCount = events.filter(e => 
  (e.longitudinal_accel || 0) < -3.0
).length;

const ratio = frenadaBruscaCount / events.length;
// Ratio alto = conducción agresiva
```

---

## 4️⃣ vertical_accel

### Definición

Aceleración vertical del vehículo (eje Z del IMU), perpendicular al suelo.

### Tipo de Dato

```typescript
vertical_accel?: number  // m/s²
```

**Base de datos:** `DOUBLE PRECISION`

### Rango de Valores

| Rango | Interpretación |
|-------|----------------|
| `< 5.0` | Caída libre / sensor defectuoso |
| `5.0 - 8.0` | Vehículo inclinado / bajada pronunciada |
| `8.0 - 11.0` | **Normal** (9.81 ± variación dinámica) |
| `11.0 - 14.7` | Compresión moderada / bache leve |
| `14.7 - 19.6` | Impacto moderado (1.5-2.0g) |
| `> 19.6` | Impacto severo (> 2.0g) |

**Valor en reposo:** ~9.81 m/s² (gravedad terrestre)

### Conversión desde Firmware

```typescript
const az_ms2 = az_mg / 100;  // mg → m/s²
// Ejemplo: 980 mg → 9.80 m/s² (reposo)
```

### Origen (Firmware)

- **Sensor:** ISM330DHCX
- **Uso:**
  - Denominador en `atan(ax/az)` y `atan(ay/az)` para roll/pitch
  - Validación física: az ≈ 9.81 m/s² en reposo
  - Detección de impactos verticales (baches)

### Detección de Impactos

```typescript
// Umbrales en m/s²
const IMPACT_THRESHOLDS = {
  LEVE: 14.7,      // 1.5g
  MODERADO: 19.6,  // 2.0g
  SEVERO: 24.5     // 2.5g
};

if (Math.abs(az) > IMPACT_THRESHOLDS.LEVE) {
  const severity = Math.abs(az) > IMPACT_THRESHOLDS.SEVERO ? 'SEVERO' :
                   Math.abs(az) > IMPACT_THRESHOLDS.MODERADO ? 'MODERADO' : 'LEVE';
  eventos.push({ type: `IMPACTO_${severity}`, az });
}
```

### Visualización

```tsx
{event.vertical_accel !== undefined && Math.abs(event.vertical_accel - 9.81) > 1 && (
  <Typography variant="body2" color="text.secondary">
    ⬇️ Acel. Vertical: {event.vertical_accel.toFixed(2)} m/s²
  </Typography>
)}
```

**Nota:** Solo se muestra si difiere significativamente de 9.81 m/s² (±1 m/s²)

### Ejemplos de Uso

**Detectar baches:**
```sql
SELECT 
  session_id,
  COUNT(*) as impacto_count,
  AVG(vertical_accel) as avg_az,
  MAX(vertical_accel) as max_az
FROM stability_events 
WHERE ABS(vertical_accel - 9.81) > 4.9  -- > 1.5g
GROUP BY session_id
ORDER BY impacto_count DESC;
```

**Validar calidad de datos:**
```typescript
// Verificar que az ≈ 9.81 m/s² en promedio
const avgAz = measurements.reduce((sum, m) => sum + m.az, 0) / measurements.length;
const isValid = Math.abs(avgAz - 9.81) < 2.0;

if (!isValid) {
  console.warn('Datos de aceleración vertical anómalos:', avgAz);
}
```

---

## 5️⃣ angular_velocity

### Definición

Magnitud de la velocidad angular total del vehículo, calculada como la raíz cuadrada de la suma de cuadrados de las velocidades angulares en los tres ejes (gx, gy, gz).

### Tipo de Dato

```typescript
angular_velocity?: number  // °/s
```

**Base de datos:** `DOUBLE PRECISION`

### Rango de Valores

| Rango | Interpretación |
|-------|----------------|
| `0 - 5` | Movimiento estable / recto |
| `5 - 20` | Giro suave / cambio de carril |
| `20 - 45` | Giro moderado / curva normal |
| `45 - 80` | Giro cerrado / maniobra evasiva |
| `> 80` | Giro muy cerrado / deriva |

**Límite físico:** ±125 °/s (rango ISM330DHCX)

### Cálculo

```typescript
const angularVelocity = Math.sqrt(
  Math.pow(gx, 2) + 
  Math.pow(gy, 2) + 
  Math.pow(gz, 2)
);
```

**Ejemplo:**
- gx = 15.5 °/s (pitch)
- gy = 38.2 °/s (roll)
- gz = 8.1 °/s (yaw)
- angular_velocity = √(15.5² + 38.2² + 8.1²) = √(240.25 + 1459.24 + 65.61) = √1765.1 ≈ 42.0 °/s

### Origen (Firmware)

**Giroscopios individuales:**
- **gx:** Velocidad angular pitch (nariz arriba/abajo)
- **gy:** Velocidad angular roll (balanceo lateral) - Usado en SI dinámico
- **gz:** Velocidad angular yaw (giro horizontal)

**Uso en firmware:**
- Integración para calcular roll, pitch, yaw
- Componente dinámico del SI: `k2 * (gyavg / wcrit)²`

### Tipos de Eventos Relacionados

```typescript
// Deriva peligrosa
if (Math.abs(gx) > 45) {
  tipos.push('DERIVA_PELIGROSA');
}

// Vuelco inminente
if (si < 0.10 && Math.abs(gx) > 30) {
  tipos.push('VUELCO_INMINENTE');
}

// Zona inestable
if (Math.abs(gz) > 1000) {  // Valor anómalo
  tipos.push('ZONA_INESTABLE');
}
```

### Visualización

```tsx
{event.angular_velocity !== undefined && event.angular_velocity > 5 && (
  <Typography variant="body2" color="text.secondary">
    🔄 Vel. Angular: {event.angular_velocity.toFixed(1)} °/s
  </Typography>
)}
```

**Colores según magnitud:**
- Verde: < 20 °/s - Estable
- Amarillo: 20-45 °/s - Moderado
- Naranja: 45-80 °/s - Alto
- Rojo: > 80 °/s - Crítico

### Ejemplos de Uso

**Detectar maniobras evasivas:**
```sql
SELECT * FROM stability_events 
WHERE angular_velocity > 60  -- Giro muy cerrado
  AND speed > 40             -- A alta velocidad
  AND severity = 'GRAVE'
ORDER BY angular_velocity DESC;
```

**Análisis de conducción deportiva:**
```typescript
const highAngularVelocityEvents = events.filter(e => 
  (e.angular_velocity || 0) > 45
);

const sportDrivingScore = highAngularVelocityEvents.length / events.length;
// Score alto = conducción deportiva/agresiva
```

---

## 📊 Tabla Comparativa

| Campo | Tipo | Unidad | Rango | Origen | Uso Principal |
|-------|------|--------|-------|--------|---------------|
| `turn_direction` | String | - | 4 valores | Calculado | Dirección maniobra |
| `lateral_accel` | Number | m/s² | ±39.2 | ax (IMU) | Curvas, giros |
| `longitudinal_accel` | Number | m/s² | ±39.2 | ay (IMU) | Frenadas, aceleraciones |
| `vertical_accel` | Number | m/s² | ±39.2 | az (IMU) | Impactos, baches |
| `angular_velocity` | Number | °/s | 0-125 | √(gx²+gy²+gz²) | Maniobras, deriva |

---

## 🎯 Casos de Uso Combinados

### 1. Detectar Curva Peligrosa

```sql
SELECT * FROM stability_events 
WHERE turn_direction IN ('derecha', 'izquierda')
  AND ABS(lateral_accel) > 4.0
  AND angular_velocity > 40
  AND speed > 50
  AND severity = 'GRAVE';
```

### 2. Detectar Frenada de Emergencia en Curva

```sql
SELECT * FROM stability_events 
WHERE turn_direction IN ('derecha', 'izquierda')
  AND longitudinal_accel < -4.0  -- Frenada severa
  AND ABS(lateral_accel) > 2.0   -- En curva
  AND rotativoState IN (2, 5);   -- Con emergencia
```

### 3. Detectar Impacto con Movimiento Lateral

```sql
SELECT * FROM stability_events 
WHERE ABS(vertical_accel - 9.81) > 5.0  -- Impacto vertical
  AND ABS(lateral_accel) > 3.0          -- Con componente lateral
  AND angular_velocity > 30;            -- Y rotación
```

### 4. Dashboard de Métricas

```typescript
interface DriverMetrics {
  avgLateralAccel: number;
  avgLongitudinalAccel: number;
  maxAngularVelocity: number;
  turnDistribution: {
    derecha: number;
    izquierda: number;
    frontal: number;
    recto: number;
  };
  impactCount: number;
}

function calculateMetrics(events: Event[]): DriverMetrics {
  return {
    avgLateralAccel: avg(events.map(e => Math.abs(e.lateral_accel || 0))),
    avgLongitudinalAccel: avg(events.map(e => Math.abs(e.longitudinal_accel || 0))),
    maxAngularVelocity: Math.max(...events.map(e => e.angular_velocity || 0)),
    turnDistribution: {
      derecha: events.filter(e => e.turn_direction === 'derecha').length,
      izquierda: events.filter(e => e.turn_direction === 'izquierda').length,
      frontal: events.filter(e => e.turn_direction === 'frontal').length,
      recto: events.filter(e => e.turn_direction === 'recto').length
    },
    impactCount: events.filter(e => Math.abs((e.vertical_accel || 9.81) - 9.81) > 4.9).length
  };
}
```

---

## 🔍 Validación de Datos

### Validaciones Backend

```typescript
// 1. Rangos físicos
if (Math.abs(lateral_accel) > 40) {
  logger.warn('lateral_accel fuera de rango físico', { lateral_accel });
}

// 2. Coherencia turn_direction vs lateral_accel
if (turn_direction === 'derecha' && lateral_accel < 0) {
  logger.warn('Incoherencia: turn_direction=derecha pero lateral_accel negativo');
}

// 3. Vertical_accel promedio
const avgAz = measurements.reduce((sum, m) => sum + m.az, 0) / measurements.length;
if (Math.abs(avgAz - 9.81) > 2.0) {
  logger.warn('az promedio anómalo (debe ser ~9.81)', { avgAz });
}

// 4. Angular_velocity vs giroscopios individuales
const calculatedAngVel = Math.sqrt(gx**2 + gy**2 + gz**2);
if (Math.abs(calculatedAngVel - angular_velocity) > 0.1) {
  logger.warn('angular_velocity no coincide con cálculo', { 
    stored: angular_velocity, 
    calculated: calculatedAngVel 
  });
}
```

---

## 📚 Referencias

- [Flujo Completo del Sistema](FLUJO_COMPLETO_SISTEMA.md)
- [API de Upload](API_UPLOAD.md)
- [Testing Manual](TESTING_MANUAL.md)
- [Análisis Firmware Doback](../FIRMWARE_DOBACK_ANALISIS_COMPLETO.md)
- [Mapping Ejes IMU](../backend/src/utils/imuAxesMapping.ts)
- [Configuración Unidades](../backend/src/utils/unitsConfig.ts)

---

**Versión:** 1.0  
**Última actualización:** 13 de enero de 2026  
**Mantenido por:** Equipo DobackSoft
