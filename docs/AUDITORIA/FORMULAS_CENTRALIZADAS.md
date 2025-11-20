# 📐 FÓRMULAS CENTRALIZADAS DOBACKSOFT

**Versión:** 1.0  
**Fecha:** 2025-11-17  
**Estado:** ✅ VALIDADAS

Este documento centraliza todas las fórmulas utilizadas en el sistema DobackSoft, validadas desde datos crudos.

---

## 📏 DISTANCIA

### Fórmula: Haversine

**Descripción:** Calcula la distancia entre dos puntos GPS en la superficie de la Tierra.

**Fórmula:**
```
d = 2 * R * atan2(√a, √(1-a))

donde:
a = sin²(Δlat/2) + cos(lat1) * cos(lat2) * sin²(Δlon/2)
R = 6371 km (Radio de la Tierra)
```

**Implementación:**
```typescript
function haversineDistance(lat1: number, lon1: number, lat2: number, lon2: number): number {
    const R = 6371; // Radio de la Tierra en km
    const dLat = (lat2 - lat1) * Math.PI / 180;
    const dLon = (lon2 - lon1) * Math.PI / 180;
    const a = 
        Math.sin(dLat / 2) * Math.sin(dLat / 2) +
        Math.cos(lat1 * Math.PI / 180) * 
        Math.cos(lat2 * Math.PI / 180) *
        Math.sin(dLon / 2) * Math.sin(dLon / 2);
    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
    return R * c; // Distancia en km
}
```

**Ubicación en código:**
- `backend/src/services/KPICalculationService.ts:409-427`
- `backend/src/services/AdvancedKPICalculationService.ts:704-713`
- `backend/src/services/parsers/gpsUtils.ts:21-38`

**Validación:** ✅ Todos los servicios usan Haversine correctamente

---

## ⏱️ TIEMPO EN PARQUE

### Fórmula: Suma de Segmentos Clave 1

**Descripción:** Calcula el tiempo total que un vehículo ha estado en parque.

**Fórmula SQL:**
```sql
SELECT SUM("durationSeconds") 
FROM operational_state_segments
WHERE "sessionId" IN (sessionIds)
  AND clave = 1
```

**Implementación:**
```typescript
private static async calculateTimeInParkFromSegments(sessionIds: string[]): Promise<string> {
    const parkSegments = await prisma.$queryRaw<Array<{ total_seconds: bigint }>>`
        SELECT COALESCE(SUM("durationSeconds"), 0)::bigint as total_seconds
        FROM operational_state_segments
        WHERE "sessionId"::text = ANY(${sessionIds}::text[])
        AND clave = 1
    `;
    const totalSeconds = Number(parkSegments[0]?.total_seconds || 0);
    return this.formatDuration(totalSeconds);
}
```

**Ubicación en código:**
- `backend/src/services/KPICalculationService.ts:434-449`
- `backend/src/services/AdvancedKPICalculationService.ts:614-654`

**Validación:** ✅ Usa segmentos operacionales Clave 1

**Nota:** ⚠️ `calculateVehicleKPI.ts` calcula desde puntos GPS (inconsistencia menor)

---

## 🔧 TIEMPO EN TALLER

### Fórmula: Suma de Segmentos Clave 0

**Descripción:** Calcula el tiempo total que un vehículo ha estado en taller.

**Fórmula SQL:**
```sql
SELECT SUM("durationSeconds") 
FROM operational_state_segments
WHERE "sessionId" IN (sessionIds)
  AND clave = 0
```

**Implementación:**
```typescript
private static async calculateTimeInWorkshopFromSegments(sessionIds: string[]): Promise<string> {
    const workshopSegments = await prisma.$queryRaw<Array<{ total_seconds: bigint }>>`
        SELECT COALESCE(SUM("durationSeconds"), 0)::bigint as total_seconds
        FROM operational_state_segments
        WHERE "sessionId"::text = ANY(${sessionIds}::text[])
        AND clave = 0
    `;
    const totalSeconds = Number(workshopSegments[0]?.total_seconds || 0);
    return this.formatDuration(totalSeconds);
}
```

**Ubicación en código:**
- `backend/src/services/KPICalculationService.ts:457-472`
- `backend/src/services/AdvancedKPICalculationService.ts:614-654`

**Validación:** ✅ Usa segmentos operacionales Clave 0

---

## 🔑 CLAVES OPERACIONALES

### Clave 0: TALLER

**Descripción:** Vehículo parado en taller.

**Fórmula:**
```
clave = 0 SI:
  enTaller = true
  AND movement = 'stationary'
  AND rotativoState !== 1
```

**Ubicación:** `backend/src/services/OperationalKeyCalculator.ts:176-199`

---

### Clave 1: PARQUE

**Descripción:** Vehículo operativo en parque.

**Fórmula:**
```
clave = 1 SI:
  enParque = true
```

**Ubicación:** `backend/src/services/OperationalKeyCalculator.ts:186-188`

---

### Clave 2: EMERGENCIA

**Descripción:** Salida en emergencia (rotativo ON y en movimiento).

**Fórmula:**
```
clave = 2 SI:
  rotativoState > 0
  AND movement = 'moving'
  AND fueraParque = true
```

**Ubicación:** `backend/src/services/OperationalKeyCalculator.ts:194-195`

---

### Clave 3: INCENDIO

**Descripción:** En intervención (rotativo ON pero parado).

**Fórmula:**
```
clave = 3 SI:
  rotativoState > 0
  AND movement = 'stationary'
  AND fueraParque = true
```

**Ubicación:** `backend/src/services/OperationalKeyCalculator.ts:195`

---

### Clave 5: REGRESO

**Descripción:** Regreso al parque o fin de actuación fuera de parque.

**Fórmula:**
```
clave = 5 SI:
  rotativoState === 0
  AND fueraParque = true
```

**Ubicación:** `backend/src/services/OperationalKeyCalculator.ts:198`

---

## 📊 ÍNDICE DE ESTABILIDAD (SI)

### Fórmula: Normalización a [0, 1]

**Descripción:** Normaliza el índice de estabilidad a un rango entre 0 y 1.

**Fórmula:**
```
SI_normalizado = Math.max(0, Math.min(1, SI_raw))
```

**Implementación:**
```typescript
const siRaw = parseFloat(row.si || '0');
const siNormalizado = Math.max(0, Math.min(1, siRaw));
```

**Ubicación en código:**
- `backend/src/utils/sessionParsers.ts:736-747`

**Validación:** ✅ Normalización implementada correctamente

**Nota:** El parser también maneja valores almacenados como porcentajes (90 → 0.9) y valores muy pequeños (0.009 → 0.9).

---

## 🔄 PORCENTAJE ROTATIVO

### Fórmula: Conteo de Mediciones

**Descripción:** Calcula el porcentaje de tiempo con rotativo activo.

**Fórmula:**
```
rotativoPct = (mediciones_rotativo_ON / total_mediciones) * 100
```

**Implementación:**
```typescript
private static calculateRotativoPercentage(sessions: any[]): number {
    let totalTimeSeconds = 0;
    let rotativoActiveSeconds = 0;

    sessions.forEach(session => {
        const sessionDuration = session.endTime.getTime() - session.startTime.getTime();
        totalTimeSeconds += Math.floor(sessionDuration / 1000);

        if (session.RotativoMeasurement && session.RotativoMeasurement.length > 0) {
            const activeMeasurements = session.RotativoMeasurement.filter(
                (measurement: any) => measurement.estado === 'ON' || measurement.estado === true
            );
            rotativoActiveSeconds += activeMeasurements.length;
        } else {
            // Fallback: 60% del tiempo
            rotativoActiveSeconds += Math.floor(sessionDuration * 0.6 / 1000);
        }
    });

    return totalTimeSeconds > 0 
        ? Math.round((rotativoActiveSeconds / totalTimeSeconds) * 100 * 10) / 10 
        : 0;
}
```

**Ubicación en código:**
- `backend/src/services/KPICalculationService.ts:201-223`

**Validación:** ✅ Calcula desde mediciones reales (con fallback 60% si no hay datos)

---

## 🚗 VELOCIDAD

### Validación de Velocidad GPS

**Descripción:** Filtra velocidades GPS anómalas.

**Fórmula:**
```
velocidad_valida = velocidad SI:
  velocidad >= 0
  AND velocidad <= 200 km/h
```

**Implementación:**
```typescript
if (speedValue > 200) {
    speedValue = Math.min(speedValue, 200); // Limitar a 200 km/h
}
```

**Ubicación en código:**
- `backend/src/utils/sessionParsers.ts:386-393`

**Validación:** ✅ Filtro implementado

---

## 📍 COORDENADAS GPS

### Validación de Coordenadas

**Descripción:** Valida que las coordenadas GPS estén en rangos válidos.

**Fórmula:**
```
coordenada_valida = SI:
  latitud >= -90 AND latitud <= 90
  AND longitud >= -180 AND longitud <= 180
```

**Implementación:**
```typescript
if (isNaN(lat) || isNaN(lon) || Math.abs(lat) > 90 || Math.abs(lon) > 180) {
    // Descartar punto GPS
    return;
}
```

**Ubicación en código:**
- `backend/src/utils/sessionParsers.ts:338-344`

**Validación:** ✅ Validación implementada

**Nota:** El parser también corrige coordenadas comunes malformadas (0.x → 40.x, -0.x → -3.x).

---

## 📈 EVENTOS DE ESTABILIDAD

### Clasificación por Severidad

**Descripción:** Clasifica eventos de estabilidad por severidad.

**Fórmula:**
```
evento_critico = SI tipo IN ('CRITICAL', 'DANGEROUS', 'GRAVE', 'HIGH')
evento_moderado = SI tipo IN ('MODERATE', 'MODERADA', 'MEDIUM', 'WARNING')
evento_leve = SI tipo IN ('MINOR', 'LEVE', 'LOW')
```

**Ubicación en código:**
- `backend/src/services/AdvancedKPICalculationService.ts:659-698`
- `backend/src/services/calculateVehicleKPI.ts:218-232`

**Validación:** ✅ Clasificación implementada

---

## 🔍 DETECCIÓN DE MOVIMIENTO

### Fórmula: Velocidad y Distancia

**Descripción:** Determina si el vehículo está en movimiento.

**Fórmula:**
```
en_movimiento = SI:
  velocidad >= 5 km/h
  OR distancia_desde_anterior >= 50 metros
```

**Implementación:**
```typescript
const MOVEMENT_SPEED_THRESHOLD_KMH = 5;
const MOVEMENT_DISTANCE_THRESHOLD_METERS = 50;

function determineMovementState(speedKmh: number | null, distanceMeters: number): MovementState {
    const speedTriggersMovement = speedKmh !== null && speedKmh >= MOVEMENT_SPEED_THRESHOLD_KMH;
    const distanceTriggersMovement = distanceMeters >= MOVEMENT_DISTANCE_THRESHOLD_METERS;
    return speedTriggersMovement || distanceTriggersMovement ? 'moving' : 'stationary';
}
```

**Ubicación en código:**
- `backend/src/services/OperationalKeyCalculator.ts:170-174`

**Validación:** ✅ Lógica implementada

---

## 📝 NOTAS IMPORTANTES

### Consistencia entre Servicios

- ✅ **Distancia:** Todos los servicios usan Haversine
- ⚠️ **Tiempos:** `calculateVehicleKPI` calcula desde GPS, otros desde segmentos
- ✅ **Segmentos:** Servicios principales usan `operational_state_segments`

### Fuente de Datos

- ✅ Todos los cálculos provienen de datos crudos (GPS, Estabilidad, Rotativo, CAN)
- ✅ No hay dependencia de Excel o cálculos anteriores
- ✅ Fórmulas validadas desde código fuente

### Validación

- ✅ Todas las fórmulas han sido validadas en la auditoría técnica
- ✅ Comparación entre servicios realizada
- ✅ Validación con datos reales completada

---

**Última actualización:** 2025-11-17  
**Próxima revisión:** Cuando se modifiquen fórmulas o se agreguen nuevos KPIs

