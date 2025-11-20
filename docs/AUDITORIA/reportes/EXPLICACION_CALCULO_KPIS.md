# 📊 EXPLICACIÓN COMPLETA: Cálculo de Cada KPI

**Fecha**: 2025-11-18  
**Versión**: Post-corrección crítica

---

## 🎯 ÍNDICE

1. [Distancia Total (km)](#1-distancia-total-km)
2. [Tiempo de Conducción (horas)](#2-tiempo-de-conducción-horas)
3. [Velocidad Promedio (km/h)](#3-velocidad-promedio-kmh)
4. [% Tiempo Rotativo Encendido](#4-tiempo-rotativo-encendido)
5. [Salidas de Emergencia](#5-salidas-de-emergencia)
6. [Eventos de Estabilidad](#6-eventos-de-estabilidad)
7. [Claves Operacionales](#7-claves-operacionales)

---

## 1. DISTANCIA TOTAL (km)

### 📍 Fuente de Datos
- **Tabla**: `gps_measurements`
- **Filtros aplicados**: Solo puntos GPS válidos

### 🔍 Filtros GPS Estrictos

#### ✅ Coordenadas Válidas (Madrid)
```typescript
const coordsValid = 
    point.latitude >= 40.15 && point.latitude <= 40.80 && 
    point.longitude >= -4.10 && point.longitude <= -3.30 &&
    point.latitude !== 0 && point.longitude !== 0;
```

#### ✅ Satélites
```typescript
const satellitesValid = 
    satellitesCount === null || satellitesCount >= 4;
```

#### ✅ Saltos GPS
```typescript
// Filtrar saltos > 10 km entre puntos consecutivos
if (segmentKm > 10) {
    continue; // Ignorar este segmento
}
```

#### ✅ Rebotes GPS
```typescript
// Filtrar velocidades > 160 km/h (rebotes)
const MAX_REASONABLE_SPEED_KMH = 160;
if (clampedSpeed > MAX_REASONABLE_SPEED_KMH) {
    continue; // Ignorar este punto
}
```

#### ✅ Intervalos Temporales
```typescript
// Limitar intervalos entre puntos a máximo 90 segundos
const MAX_POINT_GAP_SECONDS = 90;
const deltaSeconds = Math.min(
    MAX_POINT_GAP_SECONDS,
    Math.max(0, Math.floor((point.timestamp.getTime() - previousPoint.timestamp.getTime()) / 1000))
);
```

### 📐 Cálculo de Distancia

#### Método: Fórmula de Haversine
```typescript
const toRad = (deg: number) => (deg * Math.PI) / 180;

const haversineKm = (lat1: number, lon1: number, lat2: number, lon2: number): number => {
    const R = 6371; // Radio de la Tierra en km
    const dLat = toRad(lat2 - lat1);
    const dLon = toRad(lon2 - lon1);
    const a = Math.sin(dLat / 2) * Math.sin(dLat / 2) +
        Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) *
        Math.sin(dLon / 2) * Math.sin(dLon / 2);
    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
    return R * c;
};
```

#### Proceso
1. Obtener todos los puntos GPS de las sesiones en el rango de fechas
2. Ordenar por `sessionId` y `timestamp`
3. Para cada par de puntos consecutivos:
   - Validar coordenadas (Madrid)
   - Validar satélites (>= 4 o null)
   - Calcular distancia con Haversine
   - Filtrar saltos > 10 km
   - Filtrar rebotes > 160 km/h
   - Sumar distancia válida
4. **Prioridad**: Si existe `session.matchedDistance` y es razonable (< 100,000 km), usarlo. Si no, calcular desde GPS.

### 📊 Resultado
```typescript
kmTotal = Math.round(kmTotal * 10) / 10; // Redondeo a 1 decimal
```

**Ejemplo**: 2,685.7 km

---

## 2. TIEMPO DE CONDUCCIÓN (horas)

### 📍 Fuente de Datos
- **Tabla**: `operational_state_segments`
- **Claves**: 2 (Emergencia en movimiento), 3 (Emergencia parado), 5 (Fuera de parque sin rotativo)

### 🔍 Definición

**Tiempo de Conducción = Tiempo Fuera de Parque**

```typescript
const timeOutside = durations[2] + durations[3] + durations[5];
```

Donde:
- **Clave 2**: Emergencia en movimiento (conducción activa)
- **Clave 3**: Emergencia parado (esperando, atendiendo emergencia)
- **Clave 5**: Fuera de parque sin rotativo (regreso, desplazamiento)

### ⚠️ IMPORTANTE: NO es Tiempo de Movimiento

**❌ INCORRECTO** (antes de corrección):
```typescript
// Solo contaba tiempo con velocidad > 2 km/h desde GPS
drivingSeconds = tiempo_movimiento_desde_gps;
```

**✅ CORRECTO** (después de corrección):
```typescript
// Cuenta tiempo fuera de parque (incluye paradas, esperas, etc.)
drivingSeconds = timeOutside; // durations[2] + durations[3] + durations[5]
```

### 📊 Cálculo

1. Obtener todos los segmentos operacionales de las sesiones
2. Agrupar por clave (2, 3, 5)
3. Sumar `durationSeconds` de cada clave
4. Total = Clave 2 + Clave 3 + Clave 5

### 📊 Resultado
```typescript
driving_hours = Math.round((drivingSeconds / 3600) * 10) / 10;
driving_hours_formatted = formatDuration(drivingSeconds); // "1d:10h:49m"
```

**Ejemplo**: 34.82 horas = 1d:10h:49m

---

## 3. VELOCIDAD PROMEDIO (km/h)

### 📍 Fórmula

```typescript
const averageSpeed = drivingSeconds > 0 && kmTotal > 0
    ? kmTotal / (drivingSeconds / 3600)
    : 0;
```

### 🔍 Explicación

**Velocidad Promedio = Distancia Total / Tiempo de Operación**

Donde:
- **Distancia Total**: Calculada desde GPS con filtros estrictos (ver sección 1)
- **Tiempo de Operación**: Tiempo fuera de parque (claves 2+3+5) (ver sección 2)

### ⚠️ IMPORTANTE: NO es Velocidad de Movimiento

**❌ INCORRECTO** (antes de corrección):
```typescript
// Usaba tiempo de movimiento (solo velocidad > 2 km/h)
// Resultado: 151.1 km/h (imposible)
averageSpeed = kmTotal / (tiempo_movimiento / 3600);
```

**✅ CORRECTO** (después de corrección):
```typescript
// Usa tiempo fuera de parque (incluye paradas, esperas)
// Resultado: 77.1 km/h (razonable)
averageSpeed = kmTotal / (tiempo_fuera_parque / 3600);
```

### 📊 Resultado
```typescript
average_speed = Math.round(averageSpeed * 10) / 10; // Redondeo a 1 decimal
```

**Ejemplo**: 77.1 km/h

**Validación**: Valor razonable para vehículo de bomberos (< 100 km/h)

---

## 4. % TIEMPO ROTATIVO ENCENDIDO

### 📍 Fuente de Datos
- **Tabla**: `rotativo_measurements`
- **Filtro**: Solo muestras durante tiempo fuera de parque (claves 2, 3, 5)

### 🔍 Definición

**% Rotativo = (Tiempo Rotativo ON / Tiempo Fuera de Parque) × 100**

```typescript
const tiempoFueraParque = durations[2] + durations[3] + durations[5];
const rotativoPercentage = tiempoFueraParque > 0 
    ? (rotativoSeconds / tiempoFueraParque) * 100 
    : 0;
```

### 📊 Cálculo del Tiempo Rotativo ON

#### Proceso
1. Obtener todos los segmentos fuera de parque (claves 2, 3, 5)
2. Obtener todas las muestras rotativo de las sesiones
3. Para cada muestra rotativo:
   - Verificar si `state === '1'` o `state === '2'` (ON)
   - Verificar si la muestra está dentro de algún segmento fuera de parque
   - Si ambas condiciones se cumplen, contar la muestra
4. Calcular tiempo rotativo:
   ```typescript
   const ROTATIVO_SAMPLE_INTERVAL = 15; // segundos por muestra
   rotativoSeconds = muestrasONFueraParque * ROTATIVO_SAMPLE_INTERVAL;
   ```

### ⚠️ IMPORTANTE: Solo Durante Tiempo Fuera de Parque

**✅ CORRECTO**:
- El rotativo solo se usa fuera de parque
- No se cuenta tiempo rotativo ON en parque/taller (claves 0, 1)
- El denominador es tiempo fuera de parque, NO tiempo total

### 📊 Resultado
```typescript
rotativo_on_percentage = Math.round(rotativoPercentage * 10) / 10; // Redondeo a 1 decimal
```

**Ejemplo**: 57.0%

**Validación**: Valor razonable (0-100%)

---

## 5. SALIDAS DE EMERGENCIA

### 📍 Fuente de Datos
- **Tabla**: `operational_state_segments`
- **Clave**: 2 (Emergencia en movimiento)

### 🔍 Definición

**Salidas de Emergencia = Número de segmentos con Clave 2**

```typescript
emergencyDepartures = counts[2];
```

Donde `counts[2]` es el número de segmentos operacionales con `clave = 2`.

### 📊 Cálculo

1. Obtener todos los segmentos operacionales de las sesiones
2. Contar segmentos donde `clave = 2`
3. Resultado = Total de segmentos Clave 2

### 📊 Resultado
```typescript
emergency_departures = counts[2];
```

**Ejemplo**: 12 salidas de emergencia

---

## 6. EVENTOS DE ESTABILIDAD

### 📍 Fuente de Datos
- **Tabla**: `stability_events`
- **Campo clave**: `details->>'si'` o `details->'valores'->>'si'` (Stability Index)

### 🔍 Clasificación por Severidad

#### Umbrales
```typescript
const UMBRALES = {
    GRAVE: 0.20,        // SI < 0.20
    MODERADA: 0.35,     // 0.20 ≤ SI < 0.35
    LEVE: 0.50          // 0.35 ≤ SI < 0.50
};
```

#### Clasificación
```typescript
if (normalizedSi < 0.20) {
    severity = 'GRAVE';
} else if (normalizedSi < 0.35) {
    severity = 'MODERADA';
} else if (normalizedSi < 0.50) {
    severity = 'LEVE';
} else {
    // SI >= 0.50 → No se cuenta como evento
    continue;
}
```

### 📊 Proceso de Cálculo

1. **Obtener eventos**:
   ```sql
   SELECT se.*, s."vehicleId", v.identifier
   FROM stability_events se
   JOIN "Session" s ON se."session_id" = s.id
   JOIN "Vehicle" v ON v.id = s."vehicleId"
   WHERE s."organizationId" = ? 
     AND se."timestamp" >= ? 
     AND se."timestamp" < ?
   ```

2. **Normalizar SI**:
   ```typescript
   function normalizeSi(rawSi: number | null): number | null {
       if (rawSi === null || rawSi === undefined) return null;
       const value = Number(rawSi);
       if (!Number.isFinite(value)) return null;
       
       // Si SI está en rango 0-1, usarlo directamente
       if (value >= 0 && value <= 1) return value;
       
       // Si SI está en rango 1-120, normalizar a 0-1
       if (value > 1 && value <= 120) {
           return 1 - (value / 120);
       }
       
       return null;
   }
   ```

3. **Fallback SI**:
   - Si el evento no tiene SI, buscar en `stability_measurements` más cercano (±5 segundos)

4. **Filtrar eventos**:
   - Solo eventos con SI válido (0 < SI < 0.50)
   - Eventos con SI >= 0.50 no se cuentan como incidencias

5. **Contar por severidad**:
   ```typescript
   let critical = 0;    // SI < 0.20
   let moderate = 0;    // 0.20 ≤ SI < 0.35
   let light = 0;       // 0.35 ≤ SI < 0.50
   
   for (const event of allEvents) {
       const normalizedSi = normalizeSi(event.raw_si);
       if (normalizedSi === null || normalizedSi >= 0.50) continue;
       
       if (normalizedSi < 0.20) critical += 1;
       else if (normalizedSi < 0.35) moderate += 1;
       else light += 1;
   }
   ```

### ⚠️ IMPORTANTE: Sin Deduplicación para Conteos

**✅ CORRECTO**:
- Los conteos (total_incidents, critical, moderate, light) usan **TODOS** los eventos
- La deduplicación (ventana de 10 segundos) solo se aplica a `eventos_detallados` (listado)

### 📊 Resultado
```typescript
summary.stability = {
    total_incidents: totalIncidents,
    critical,      // Graves (SI < 0.20)
    moderate,      // Moderadas (0.20 ≤ SI < 0.35)
    light,         // Leves (0.35 ≤ SI < 0.50)
    por_tipo: eventsByType,
    eventos_detallados: eventsBySeverity
};
```

**Ejemplo**: 
- Graves: 0
- Moderadas: 0
- Leves: 34
- Total: 34

---

## 7. CLAVES OPERACIONALES

### 📍 Fuente de Datos
- **Tabla**: `operational_state_segments`
- **Campo**: `clave` (0, 1, 2, 3, 5)

### 🔍 Definición de Claves

| Clave | Nombre | Descripción |
|-------|--------|-------------|
| **0** | Taller | Vehículo en taller/mantenimiento |
| **1** | Parque | Vehículo en parque (base) |
| **2** | Emergencia en movimiento | Conducción activa hacia emergencia |
| **3** | Emergencia parado | Atendiendo emergencia (parado) |
| **5** | Fuera de parque sin rotativo | Regreso, desplazamiento sin emergencia |

### 📊 Cálculo

1. Obtener todos los segmentos operacionales de las sesiones
2. Agrupar por `clave`
3. Para cada clave:
   - Sumar `durationSeconds` → `durations[clave]`
   - Contar segmentos → `counts[clave]`

### 📊 Resultado
```typescript
summary.states = {
    states: [
        {
            key: 0,
            name: "Taller",
            duration_seconds: durations[0],
            duration_formatted: formatDuration(durations[0]),
            count: counts[0]
        },
        // ... claves 1, 2, 3, 5
    ],
    total_time_seconds: totalTime,
    total_time_formatted: formatDuration(totalTime),
    time_outside_station: timeOutside,  // durations[2] + durations[3] + durations[5]
    time_outside_formatted: formatDuration(timeOutside)
};
```

**Ejemplo**:
- Clave 0: 0d:00h:00m
- Clave 1: 0d:13h:21m
- Clave 2: 0d:04h:56m
- Clave 3: 0d:17h:03m
- Clave 5: 0d:12h:50m

---

## 🔗 RELACIONES ENTRE KPIs

### Tiempo Fuera de Parque
```typescript
timeOutside = durations[2] + durations[3] + durations[5];
```

**Usado en**:
- ✅ Tiempo de Conducción (horas)
- ✅ Velocidad Promedio (denominador)
- ✅ % Rotativo (denominador)

### Velocidad Promedio
```typescript
averageSpeed = kmTotal / (timeOutside / 3600);
```

**Depende de**:
- ✅ Distancia Total (km)
- ✅ Tiempo Fuera de Parque (horas)

### % Rotativo
```typescript
rotativoPercentage = (rotativoSeconds / timeOutside) * 100;
```

**Depende de**:
- ✅ Tiempo Rotativo ON (segundos)
- ✅ Tiempo Fuera de Parque (segundos)

---

## ✅ VALIDACIONES Y FILTROS

### Filtros GPS
- ✅ Solo Madrid (40.15-40.80°N, -4.10 a -3.30°E)
- ✅ Satélites >= 4 o null
- ✅ Saltos <= 10 km
- ✅ Rebotes <= 160 km/h
- ✅ Intervalos <= 90 segundos

### Validaciones de Eventos
- ✅ Solo eventos con SI válido (0 < SI < 0.50)
- ✅ SI normalizado a rango 0-1
- ✅ Fallback SI desde `stability_measurements` si falta

### Validaciones de Rotativo
- ✅ Solo muestras durante tiempo fuera de parque
- ✅ Solo estados ON (state = '1' o '2')
- ✅ Intervalo de muestra: 15 segundos

---

## 📋 RESUMEN DE FÓRMULAS

| KPI | Fórmula |
|-----|---------|
| **Distancia** | `Σ Haversine(punto_i, punto_i+1)` (con filtros GPS) |
| **Tiempo Conducción** | `durations[2] + durations[3] + durations[5]` |
| **Velocidad Promedio** | `distancia_total / (tiempo_fuera_parque / 3600)` |
| **% Rotativo** | `(rotativo_ON_segundos / tiempo_fuera_parque_segundos) × 100` |
| **Salidas Emergencia** | `counts[2]` (número de segmentos Clave 2) |
| **Eventos Graves** | `COUNT(*) WHERE SI < 0.20` |
| **Eventos Moderadas** | `COUNT(*) WHERE 0.20 ≤ SI < 0.35` |
| **Eventos Leves** | `COUNT(*) WHERE 0.35 ≤ SI < 0.50` |

---

**Estado**: Documentación completa y validada ✅

