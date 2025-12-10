# 📊 DEFINICIONES DE CÁLCULOS DIARIOS

> **Documento de auditoría** - Extraído del código real
> **Última auditoría**: 2025-12-09

---

## 🔑 CLAVES OPERATIVAS

Las claves definen el estado operativo del vehículo en cada momento.

### Definición de Claves

| Clave | Nombre | Descripción | Condiciones |
|-------|--------|-------------|-------------|
| 0 | TALLER | Parado en taller | Dentro de geocerca TALLER, parado, rotativo OFF |
| 1 | PARQUE | Operativo en parque | Dentro de geocerca PARQUE |
| 2 | EMERGENCIA | Salida en emergencia | Rotativo ON + en movimiento |
| 3 | INCENDIO | En intervención | Rotativo ON + parado + fuera de parque |
| 5 | REGRESO | Regreso al parque | Rotativo OFF + movimiento hacia parque |

### Lógica de Determinación (código real)

```typescript
// OperationalKeyCalculator.ts
function determineOperationalKeyFromContext(params: {
    enParque: boolean;
    enTaller: boolean;
    movement: MovementState;      // 'moving' | 'stationary'
    rotativoState: number | null; // 0=OFF, 1=ON, 2=ON, null=desconocido
}): OperationalKey | null {
    
    // ✅ PRIORIDAD 1: Rotativo ON
    if (params.rotativoState === 1 || params.rotativoState === 2) {
        return params.movement === 'moving' ? 2 : 3;  // Emergencia vs Incendio
    }

    // ✅ PRIORIDAD 2: Taller (parado, sin rotativo)
    if (params.enTaller && params.movement === 'stationary' && params.rotativoState !== 1) {
        return 0;  // TALLER
    }

    // ✅ PRIORIDAD 3: Parque (rotativo OFF o null)
    if (params.enParque) {
        return 1;  // PARQUE
    }

    // ✅ PRIORIDAD 4: Fuera de parque sin rotativo
    if (params.rotativoState === null || params.rotativoState === 0) {
        return 5;  // REGRESO
    }

    return null;  // Fallback
}
```

### Umbrales de Movimiento

```typescript
const MOVEMENT_SPEED_THRESHOLD_KMH = 5;        // Velocidad para considerar "en movimiento"
const MOVEMENT_DISTANCE_THRESHOLD_METERS = 50; // Distancia mínima para detectar movimiento
const INCENDIO_STOP_THRESHOLD_SECONDS = 180;   // 3 min parado para clave 3
```

### Hold del Estado de Rotativo

```typescript
const ROTATIVO_STATE_HOLD_MS_ON = 15 * 60 * 1000;   // 15 minutos si estaba ON
const ROTATIVO_STATE_HOLD_MS_OFF = 12 * 60 * 60 * 1000; // 12 horas si estaba OFF
```

**Esto significa**: Si el rotativo estaba ON y no hay medición reciente, se mantiene como ON durante 15 minutos.

---

## 📍 SESIONES

### Definición de Sesión

Una **sesión** es un período continuo de actividad del vehículo, detectado por la presencia de datos.

### Detección de Sesiones (SessionDetectorV2)

```typescript
// Parámetros de detección
const SESSION_GAP_THRESHOLD_SECONDS = 600;  // 10 minutos sin datos = nueva sesión
const MIN_SESSION_DURATION_SECONDS = 30;    // Sesión mínima: 30 segundos
```

### Correlación de Sesiones (TemporalCorrelator)

Las sesiones de GPS, Estabilidad y Rotativo se **correlacionan temporalmente**:

1. Se toma la sesión de **Estabilidad** como referencia (tiene más mediciones)
2. Se busca **solapamiento temporal** con sesiones GPS y Rotativo
3. Tolerancia de correlación: **±60 segundos**

### Validación de Sesiones (SessionValidator)

Una sesión es **válida** si:
- Tiene GPS con distancia > 500 metros O velocidad máxima > 8 km/h
- Tiene mediciones de estabilidad

```typescript
const DISTANCIA_MINIMA_METROS = 500;
const VELOCIDAD_MINIMA_KMH = 8;
```

Si no cumple estos filtros, la sesión se **rechaza**.

---

## 📈 KPIs DIARIOS

### Distancia Total

```typescript
// Se calcula sumando distancias Haversine entre puntos GPS consecutivos
for (let i = 1; i < puntos.length; i++) {
    const prev = puntos[i - 1];
    const curr = puntos[i];
    
    // Filtrar saltos > 10 km (errores GPS)
    const distanciaKm = haversineDistance(prev, curr);
    if (distanciaKm <= 10) {
        distanciaTotal += distanciaKm;
    }
}
```

### Velocidad Máxima

```typescript
velocidadMaxima = puntos.reduce((max, p) => Math.max(max, p.speed || 0), 0);
```

### Velocidad Media

```typescript
const puntosConVelocidad = puntos.filter(p => p.speed > 0);
velocidadMedia = puntosConVelocidad.reduce((sum, p) => sum + p.speed, 0) / puntosConVelocidad.length;
```

### Tiempo en Movimiento vs Parado

```typescript
const UMBRAL_MOVIMIENTO = 5; // km/h

for (let i = 1; i < puntos.length; i++) {
    const deltaTime = (puntos[i].timestamp - puntos[i-1].timestamp) / 1000;
    
    if (puntos[i].speed > UMBRAL_MOVIMIENTO) {
        tiempoEnMovimiento += deltaTime;
    } else {
        tiempoParado += deltaTime;
    }
}
```

### Tiempo por Clave

```typescript
// Se suma la duración de todos los segmentos de cada clave
const tiempoPorClave = {
    clave0: segmentos.filter(s => s.clave === 0).reduce((sum, s) => sum + s.duracionSegundos, 0),
    clave1: segmentos.filter(s => s.clave === 1).reduce((sum, s) => sum + s.duracionSegundos, 0),
    clave2: segmentos.filter(s => s.clave === 2).reduce((sum, s) => sum + s.duracionSegundos, 0),
    clave3: segmentos.filter(s => s.clave === 3).reduce((sum, s) => sum + s.duracionSegundos, 0),
    clave5: segmentos.filter(s => s.clave === 5).reduce((sum, s) => sum + s.duracionSegundos, 0),
};
```

### Porcentaje de Rotativo ON

```typescript
const rotativoMediciones = rotativo.filter(r => r.state === '1' || r.state === 'ON');
const rotativoPercentage = (rotativoMediciones.length / totalMediciones) * 100;
```

---

## 🗺️ GEOCERCAS

Las geocercas se usan para determinar si el vehículo está en PARQUE o TALLER.

### Estructura

```typescript
interface NormalizedGeofence {
    id: string;
    name: string;
    tag: string | null;    // 'PARQUE' | 'TALLER' | null
    centerLat: number;
    centerLon: number;
    radiusMeters: number;
}
```

### Detección de Posición

```typescript
function obtenerContextoGeocercas(lat, lon, parques, talleres): GeofenceContext {
    let enParque = false;
    let enTaller = false;
    
    for (const parque of parques) {
        const distancia = haversineDistance(lat, lon, parque.centerLat, parque.centerLon);
        if (distancia <= parque.radiusMeters) {
            enParque = true;
        }
    }
    
    for (const taller of talleres) {
        const distancia = haversineDistance(lat, lon, taller.centerLat, taller.centerLon);
        if (distancia <= taller.radiusMeters) {
            enTaller = true;
        }
    }
    
    return { enParque, enTaller };
}
```

---

## 🔄 NORMALIZACIÓN DEL SI (Stability Index)

```typescript
function normalizeMeasurementSi(rawSi: unknown): number {
    if (rawSi === null || rawSi === undefined) return 0;
    const value = Number(rawSi);
    
    if (!Number.isFinite(value)) return 0;
    
    // Si es porcentaje (1-120), convertir a decimal
    if (value > 1 && value <= 120) {
        return Math.min(Math.max(value / 100, 0), 1);
    }
    
    // Si es > 120, valor inválido, retornar máximo
    if (value > 120) return 1;
    
    // Si está en [0, 1], ya está normalizado
    if (value >= 0 && value <= 1) return value;
    
    // Si es negativo, retornar 0
    if (value < 0) return 0;
    
    return Math.min(Math.max(value, 0), 1);
}
```

---

## 📁 ARCHIVOS FUENTE

| Archivo | Descripción |
|---------|-------------|
| `backend/src/services/OperationalKeyCalculator.ts` | Cálculo de claves operativas |
| `backend/src/services/upload/SessionDetectorV2.ts` | Detección de sesiones |
| `backend/src/services/upload/TemporalCorrelator.ts` | Correlación temporal |
| `backend/src/services/upload/validators/SessionValidator.ts` | Validación de sesiones |
| `backend/src/services/kpiCalculator.ts` | Cálculo de KPIs |

---

## ⚠️ PROBLEMAS CONOCIDOS

1. **Inferencia de Clave 3 (Incendio)**: Si hay hueco entre Clave 2 y Clave 5 (< 4 horas), se infiere Clave 3 automáticamente.

2. **Hold de rotativo**: El estado de rotativo se mantiene hasta 15 minutos si estaba ON, lo que puede asignar Clave 2/3 cuando ya no hay emergencia.

3. **Geocercas requeridas**: Si no hay geocercas configuradas, el sistema no puede detectar PARQUE/TALLER correctamente.

4. **Sesiones cortas**: Sesiones < 30 segundos se descartan.

5. **Mediciones sin GPS**: Los eventos de estabilidad sin GPS correlacionado se descartan.


