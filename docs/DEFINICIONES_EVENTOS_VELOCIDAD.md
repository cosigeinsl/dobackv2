# 🚗 DEFINICIONES DE EVENTOS DE VELOCIDAD

> **Documento de auditoría** - Extraído del código real en `backend/src/services/speedAnalyzer.ts`
> **Última auditoría**: 2025-12-09

---

## 📋 PRINCIPIO FUNDAMENTAL: Límites para Camiones

Los vehículos de DobackSoft son **camiones de bomberos**. Por tanto, se aplican los **límites de velocidad para vehículos pesados** de España, NO los de turismos.

---

## 🚦 LÍMITES DE VELOCIDAD POR TIPO DE VÍA

Definidos en `LIMITES_CAMIONES`:

```typescript
export const LIMITES_CAMIONES = {
    AUTOPISTA_AUTOVIA: 90,                    // km/h
    CARRETERA_ARCEN_PAVIMENTADO: 80,          // arcén ≥1.50m o varios carriles
    RESTO_VIAS_FUERA_POBLADO: 70,             // Vías sin arcén amplio
    AUTOPISTA_URBANA: 90,
    CONVENCIONAL_SEPARACION_FISICA: 80,       // Con separación de sentidos
    CONVENCIONAL_SIN_SEPARACION: 80,
    VIA_SIN_PAVIMENTAR: 30                    // Caminos sin asfaltar
};
```

| Tipo de Vía | Límite Camión | Límite Turismo (referencia) |
|-------------|---------------|------------------------------|
| Autopista/Autovía | 90 km/h | 120 km/h |
| Carretera con arcén | 80 km/h | 100 km/h |
| Convencional | 70-80 km/h | 90 km/h |
| Vía sin pavimentar | 30 km/h | 30 km/h |

---

## 🗺️ OBTENCIÓN DEL LÍMITE DE VELOCIDAD

### Fuente Principal: TomTom API

```typescript
// TomTomSpeedLimitsService.ts
async obtenerLimiteVelocidad(lat: number, lon: number): Promise<SpeedLimitResult>
```

**Proceso**:
1. Consultar caché local (clave: `{lat.toFixed(4)}_{lon.toFixed(4)}`)
2. Si caché válida (< 7 días), usar
3. Si no, llamar a TomTom Snap to Roads API
4. Extraer `roadProperties.speedLimit`
5. Si falla TomTom, usar **fallback estático**

### Fallback Estático

Si TomTom no está disponible:
```typescript
private obtenerLimiteEstatico(lat: number, lon: number): SpeedLimitResult {
    return {
        lat, lon,
        speedLimit: 80,  // Convencional por defecto
        roadType: 'convencional',
        source: 'static',
        timestamp: new Date()
    };
}
```

### Heurística por Velocidad Observada

Si no hay límite disponible, se infiere el tipo de vía:

```typescript
function detectarTipoVia(velocidadObservada?: number): TipoVia {
    const v = Number(velocidadObservada) || 0;
    if (v >= 100) return 'AUTOPISTA_AUTOVIA';        // límite 90
    if (v >= 80) return 'CONVENCIONAL_SEPARACION_FISICA'; // límite 80
    if (v >= 60) return 'RESTO_VIAS_FUERA_POBLADO';  // límite 70
    return 'VIA_SIN_PAVIMENTAR';                      // límite 30
}
```

---

## 🚨 TOLERANCIA POR EMERGENCIA

```typescript
const TOLERANCIA_EMERGENCIA = 0;  // SIN TOLERANCIA
```

**⚠️ IMPORTANTE**: Aunque el vehículo tenga rotativo encendido, **NO hay tolerancia adicional**. Cualquier superación del límite de camiones es infracción.

---

## 🎨 CLASIFICACIÓN DE SEVERIDAD

La severidad se clasifica por **exceso absoluto** (no porcentaje):

| Severidad | Exceso | Descripción |
|-----------|--------|-------------|
| 🔴 GRAVE | > 20 km/h | Infracción muy grave |
| 🟠 MODERADA | 10-20 km/h | Infracción grave |
| 🟡 LEVE | 1-10 km/h | Infracción leve |

```typescript
// Código real:
let severidad: 'GRAVE' | 'MODERADA' | 'LEVE';
if (exceso > 20) severidad = 'GRAVE';
else if (exceso > 10) severidad = 'MODERADA';
else severidad = 'LEVE';
```

---

## 📊 ESTRUCTURA DE UN EXCESO

```typescript
export interface ExcesoVelocidad {
    lat: number;
    lon: number;
    velocidad: number;          // Velocidad medida (km/h)
    limite: number;             // Límite de la vía (km/h)
    exceso: number;             // velocidad - limite (km/h)
    porcentajeExceso: number;   // (exceso / limite) * 100
    tipoVia: TipoVia;
    rotativoOn: boolean;
    justificado: boolean;       // Siempre false (TOLERANCIA = 0)
    severidad: 'GRAVE' | 'MODERADA' | 'LEVE';
    timestamp: Date;
    vehicleId: string;
    sessionId: string;
}
```

---

## 🔄 AGRUPACIÓN POR EPISODIOS

Para evitar múltiples registros de la misma infracción, los excesos se agrupan en **episodios**:

```typescript
export interface EpisodioExceso {
    id: string;
    vehicleId: string;
    sessionId: string;
    startTime: Date;
    endTime: Date;
    durationSeconds: number;    // Duración del episodio
    lat: number;                // Del punto con máximo exceso
    lon: number;
    maxExcess: number;          // Máximo exceso en km/h
    maxSpeed: number;           // Velocidad máxima
    avgExcess: number;          // Exceso promedio
    avgSpeed: number;
    speedLimit: number;
    severidad: 'GRAVE' | 'MODERADA' | 'LEVE';
    rotativoOn: boolean;        // Mayoría del episodio
    totalViolations: number;    // Puntos GPS que excedieron
    distanceKm: number;         // Distancia durante el episodio
}
```

### Parámetros de Agrupación

```typescript
const timeWindowSeconds = 30;  // Pausa máxima entre excesos para mismo episodio
```

Si hay más de 30 segundos sin exceso, se inicia un nuevo episodio.

---

## 🔍 FILTROS DE CALIDAD

### Velocidad Válida

```typescript
function esVelocidadValida(speed: number): boolean {
    if (!isFinite(speed)) return false;
    if (speed <= 0) return false;
    if (speed > 160) return false;  // Descartar outliers
    return true;
}
```

### Deduplicación

- Ventana temporal: **3 segundos**
- Proximidad: **~50 metros**
- Si hay 2 excesos similares, se conserva el de **mayor exceso**

---

## 📡 SUAVIZADO DE SEÑAL

Antes de detectar excesos, se aplica **suavizado** para eliminar ruido:

```typescript
const {
    applySmoothing = true,
    smoothingMethod = 'mean',       // Promedio móvil
    smoothingWindowSeconds = 1.0    // Ventana de 1 segundo
} = options || {};
```

---

## 🛠️ CÁLCULO DE VELOCIDAD

Si el GPS no incluye velocidad, se calcula por **Haversine**:

```typescript
// Si no hay speed válido y hay punto previo:
const dtSec = (timestamp - prevTimestamp) / 1000;
if (dtSec > 0 && dtSec <= 120) {
    const dKm = haversineKm(prevLat, prevLon, lat, lon);
    const calcKmh = dKm * (3600 / dtSec);
    if (isFinite(calcKmh)) speed = calcKmh;
}
```

---

## 📁 ARCHIVOS FUENTE

| Archivo | Descripción |
|---------|-------------|
| `backend/src/services/speedAnalyzer.ts` | Lógica principal de detección |
| `backend/src/services/TomTomSpeedLimitsService.ts` | Consulta de límites TomTom |
| `backend/src/services/SignalProcessingService.ts` | Suavizado de señales |

---

## ⚠️ ADVERTENCIAS Y LIMITACIONES

1. **TomTom puede fallar**: Si hay error 404/403/5xx, se activa modo estático por 1 hora
2. **Límite fallback**: 80 km/h si no hay datos de la vía
3. **Sin distinción por emergencia**: El rotativo encendido NO añade tolerancia
4. **Velocidad > 160 km/h**: Se descarta como outlier/error de GPS

---

## 🔗 COMPARACIÓN: Analizador Diario vs Producción

| Aspecto | Producción (`speedAnalyzer.ts`) | Analizador Actual |
|---------|----------------------------------|-------------------|
| Límite de vía | TomTom + fallback 80 km/h | ❌ Umbrales fijos (50/80/100) |
| Severidad | Por exceso absoluto (>10/>20) | ❌ Por velocidad absoluta |
| Tolerancia emergencia | 0 km/h | ❌ No considerado |
| Agrupación episodios | Sí (30s ventana) | ❌ No |
| Suavizado | Sí | ❌ No |

**⚠️ EL ANALIZADOR DIARIO NO USA LA MISMA LÓGICA QUE PRODUCCIÓN**


