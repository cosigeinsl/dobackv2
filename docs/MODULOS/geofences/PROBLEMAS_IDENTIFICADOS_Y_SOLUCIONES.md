# 🚨 PROBLEMAS IDENTIFICADOS EN CÁLCULO DE CLAVES Y GEOFENCES

**Fecha:** 2025-01-XX  
**Objetivo:** Documentar problemas específicos encontrados y sus soluciones

---

## 📋 PROBLEMAS CRÍTICOS IDENTIFICADOS

### **1. PROBLEMA: Verificación de Geocercas Inconsistente**

#### **Ubicación:** `OperationalKeyCalculator.ts` líneas 1034-1094

#### **Problema:**
```typescript
// Función obtenerContextoGeocercas() usa dos métodos diferentes:
// 1. Si tiene polygonCoordinates → pointInPolygon() (en memoria)
// 2. Si NO tiene polygonCoordinates → radio (haversineDistance)

// PROBLEMA: Si polygonCoordinates no se extrae correctamente, siempre usa radio
```

#### **Causa Raíz:**
1. `normalizarGeocercas()` solo extrae `polygonCoordinates` si:
   ```typescript
   if (geometry && geometry.type === 'Polygon' && Array.isArray(geometry.coordinates) && geometry.coordinates.length > 0) {
       polygonCoordinates = geometry.coordinates[0];
   }
   ```
   
2. Si `geometry.type !== 'Polygon'` o `geometry.coordinates` está vacío, `polygonCoordinates` es `undefined`
3. Entonces siempre usa radio, que puede ser impreciso para polígonos irregulares

#### **Solución Propuesta:**
```typescript
// Usar PostGIS directamente en lugar de pointInPolygon en memoria
// Consultar geometry_postgis con ST_Contains() para verificación precisa
```

---

### **2. PROBLEMA: Algoritmo pointInPolygon Puede Tener Bugs**

#### **Ubicación:** `OperationalKeyCalculator.ts` líneas 1014-1032

#### **Problema:**
```typescript
function pointInPolygon(lat: number, lon: number, polygon: number[][]): boolean {
    // Ray casting algorithm
    const intersect = ((yi > lat) !== (yj > lat)) && (lon < (xj - xi) * (lat - yi) / ((yj - yi) + 1e-12) + xi);
    // ...
}
```

#### **Posibles Errores:**
1. **Orden de coordenadas:** GeoJSON usa `[lon, lat]` pero el algoritmo puede estar confundido
2. **Casos límite:** Puntos en el borde del polígono pueden dar resultados inconsistentes
3. **Polígonos complejos:** No maneja MultiPolygon o polígonos con agujeros

#### **Solución Propuesta:**
```typescript
// Usar PostGIS ST_Contains() que es más robusto y preciso
// O usar librería probada como @turf/boolean-point-in-polygon
```

---

### **3. PROBLEMA: Correlación de Rotativo con Ventana Temporal Fija**

#### **Ubicación:** `OperationalKeyCalculator.ts` líneas 434-441, 603-610

#### **Problema:**
```typescript
// Ventana temporal de validez:
const ROTATIVO_STATE_HOLD_MS_ON = 15 * 60 * 1000;  // 15 minutos
const ROTATIVO_STATE_HOLD_MS_OFF = 12 * 60 * 60 * 1000; // 12 horas

// Si el rotativo se apaga y vuelve a encender en < 15 min, puede no detectarse
// Si hay un gap grande en mediciones, se mantiene estado anterior por mucho tiempo
```

#### **Causa Raíz:**
- Si el rotativo se apaga a las 10:00 y la siguiente medición es a las 10:16, se mantiene ON hasta las 10:15
- Si hay un gap de 30 minutos sin mediciones, el estado anterior se mantiene por 15 minutos (ON) o 12 horas (OFF)

#### **Solución Propuesta:**
```typescript
// Interpolar entre estados conocidos en lugar de mantener estado fijo
// Si hay gap > 5 minutos, considerar estado desconocido (null)
```

---

### **4. PROBLEMA: Lógica de Determinación de Clave Prioriza PARQUE sobre Rotativo**

#### **Ubicación:** `OperationalKeyCalculator.ts` líneas 220-223

#### **Problema:**
```typescript
// PRIORIDAD MÁXIMA: Si está en parque y parado → PARQUE (clave 1)
if (enParque && movement === 'stationary') {
    return 1; // PARQUE
}
// Esto fuerza PARQUE aunque rotativo esté ON
```

#### **Causa Raíz:**
- Si el vehículo está en parque con rotativo ON, debería ser clave 2 (EMERGENCIA) o 3 (INCENDIO)
- Pero la lógica actual fuerza clave 1 (PARQUE) si está parado
- Esto oculta emergencias dentro del parque

#### **Solución Propuesta:**
```typescript
// Revisar lógica: ¿rotativo ON en parque = emergencia local?
// Si rotativo ON, priorizar clave 2/3 sobre clave 1
```

---

### **5. PROBLEMA: Detección de Geofences Solo Usa LineString**

#### **Ubicación:** `GeofenceDetectorService.ts` líneas 30-54

#### **Problema:**
```typescript
// Solo busca geocercas que intersectan con el LineString completo
// Si hay gaps en puntos GPS, puede no detectar geocercas
const lineString = `LINESTRING(${coordinates})`;
const intersectedGeofences = await prisma.$queryRaw`
    WHERE ST_Intersects(g.geometry_postgis, ST_GeomFromText(${lineString}, 4326))
`;
```

#### **Causa Raíz:**
- Si hay un gap grande entre puntos GPS, el LineString puede no cubrir toda la ruta
- Geocercas pequeñas pueden no intersectar con el LineString aunque el vehículo pase por ellas
- Si `geometry_postgis` es NULL, la geocerca se ignora completamente

#### **Solución Propuesta:**
```typescript
// Verificar cada punto GPS individualmente contra todas las geocercas
// No solo las que intersectan con el LineString
// Usar ST_Contains() para cada punto
```

---

### **6. PROBLEMA: Detección de Transiciones Punto por Punto**

#### **Ubicación:** `GeofenceDetectorService.ts` líneas 91-129

#### **Problema:**
```typescript
// Solo detecta transiciones punto por punto
// Si hay saltos grandes, puede no detectar entradas/salidas
for (const p of points) {
    const isInside = booleanPointInPolygon(pt, geofencePolygon);
    if (isInside && !wasInside) {
        transitions.push({ type: 'ENTER', ... });
    }
}
```

#### **Causa Raíz:**
- Si el intervalo entre puntos GPS es grande (> 30 segundos), puede saltarse entradas/salidas
- Si el vehículo entra y sale muy rápido, puede no detectarse

#### **Solución Propuesta:**
```typescript
// Interpolar entre puntos si el gap es grande
// O usar PostGIS para detectar transiciones en el segmento completo
```

---

## ✅ SOLUCIONES PROPUESTAS

### **Solución 1: Usar PostGIS para Verificación de Geocercas**

**Archivo:** `OperationalKeyCalculator.ts`

**Cambio:**
```typescript
// ANTES: Usar pointInPolygon en memoria o radio
export function obtenerContextoGeocercas(...) {
    // pointInPolygon() o radio
}

// DESPUÉS: Usar PostGIS ST_Contains()
export async function obtenerContextoGeocercas(
    lat: number,
    lon: number,
    parques: NormalizedGeofence[],
    talleres: NormalizedGeofence[],
    organizationId: string
): Promise<GeofenceContext> {
    // Consultar PostGIS directamente
    const enParque = await prisma.$queryRaw<Array<{ is_inside: boolean }>>`
        SELECT EXISTS(
            SELECT 1 FROM "Geofence"
            WHERE "organizationId" = ${organizationId}
              AND enabled = true
              AND tag = 'PARQUE'
              AND geometry_postgis IS NOT NULL
              AND ST_Contains(
                  geometry_postgis,
                  ST_SetSRID(ST_MakePoint(${lon}, ${lat}), 4326)
              )
        ) as is_inside
    `;
    
    // Similar para talleres
}
```

**Ventajas:**
- ✅ Precisión máxima (usa geometría real de PostGIS)
- ✅ Maneja polígonos complejos, MultiPolygon, agujeros
- ✅ No depende de extracción manual de coordenadas

**Desventajas:**
- ⚠️ Requiere consulta a BD (más lento, pero aceptable)
- ⚠️ Requiere que todas las geocercas tengan `geometry_postgis`

---

### **Solución 2: Mejorar Correlación de Rotativo**

**Archivo:** `OperationalKeyCalculator.ts`

**Cambio:**
```typescript
// ANTES: Mantener estado por ventana temporal fija
let rotativoState: number | null = null;
if (lastRotativoState) {
    const diffMs = gpsPoint.timestamp.getTime() - lastRotativoState.timestamp.getTime();
    const holdMs = lastRotativoState.state > 0 ? ROTATIVO_STATE_HOLD_MS_ON : ROTATIVO_STATE_HOLD_MS_OFF;
    if (diffMs <= holdMs && diffMs >= 0) {
        rotativoState = lastRotativoState.state;
    }
}

// DESPUÉS: Interpolar entre estados conocidos
let rotativoState: number | null = null;
if (lastRotativoState && nextRotativoState) {
    // Interpolar entre estados
    const timeDiff = nextRotativoState.timestamp.getTime() - lastRotativoState.timestamp.getTime();
    const pointTime = gpsPoint.timestamp.getTime();
    if (pointTime >= lastRotativoState.timestamp.getTime() && pointTime <= nextRotativoState.timestamp.getTime()) {
        // Usar estado más cercano
        rotativoState = (pointTime - lastRotativoState.timestamp.getTime()) < (nextRotativoState.timestamp.getTime() - pointTime)
            ? lastRotativoState.state
            : nextRotativoState.state;
    }
} else if (lastRotativoState) {
    // Si solo hay estado anterior, usar con límite de tiempo
    const diffMs = gpsPoint.timestamp.getTime() - lastRotativoState.timestamp.getTime();
    const maxHoldMs = 5 * 60 * 1000; // 5 minutos máximo
    if (diffMs <= maxHoldMs && diffMs >= 0) {
        rotativoState = lastRotativoState.state;
    }
}
```

**Ventajas:**
- ✅ Detecta cambios de estado más rápido
- ✅ Maneja gaps en mediciones mejor
- ✅ Más preciso

---

### **Solución 3: Ajustar Lógica de Determinación de Clave**

**Archivo:** `OperationalKeyCalculator.ts`

**Cambio:**
```typescript
// ANTES: Priorizar PARQUE sobre rotativo
if (enParque && movement === 'stationary') {
    return 1; // PARQUE
}

// DESPUÉS: Priorizar rotativo sobre ubicación
export function determineOperationalKeyFromContext(params: {
    enParque: boolean;
    enTaller: boolean;
    movement: MovementState;
    rotativoState: number | null;
}): OperationalKey | null {
    // 1. Si rotativo está ON, es emergencia o incendio (prioridad máxima)
    if (params.rotativoState === 1 || params.rotativoState === 2) {
        return params.movement === 'moving' ? 2 : 3; // 2=EMERGENCIA, 3=INCENDIO
    }
    
    // 2. Si está en taller y parado sin rotativo → TALLER
    if (params.enTaller && params.movement === 'stationary' && params.rotativoState !== 1) {
        return 0; // TALLER
    }
    
    // 3. Si está en parque → PARQUE
    if (params.enParque) {
        return 1; // PARQUE
    }
    
    // 4. Si rotativo es null o OFF → REGRESO
    if (params.rotativoState === null || params.rotativoState === 0) {
        return 5; // REGRESO
    }
    
    return null;
}
```

**Ventajas:**
- ✅ Detecta emergencias dentro del parque
- ✅ Prioriza rotativo sobre ubicación (más lógico)

---

### **Solución 4: Mejorar Detección de Geofences**

**Archivo:** `GeofenceDetectorService.ts`

**Cambio:**
```typescript
// ANTES: Filtrar geocercas con LineString
const intersectedGeofences = await prisma.$queryRaw`
    WHERE ST_Intersects(g.geometry_postgis, ST_GeomFromText(${lineString}, 4326))
`;

// DESPUÉS: Verificar cada punto individualmente
async detectGeofenceEvents(sessionId: string, points: Array<{ lat: number; lon: number; timestamp: Date }>): Promise<GeofenceEvent[]> {
    // 1. Obtener todas las geocercas habilitadas (sin filtrar por LineString)
    const geofences = await prisma.$queryRaw<Array<{
        id: string;
        name: string;
        type: string;
        geometry: any;
    }>>`
        SELECT DISTINCT
            g.id,
            g.name,
            g.type,
            ST_AsGeoJSON(g.geometry_postgis)::jsonb as geometry
        FROM "Geofence" g
        WHERE g."organizationId" = ${organizationId}
          AND g.enabled = true
          AND g.geometry_postgis IS NOT NULL
    `;
    
    // 2. Para cada punto GPS, verificar contra todas las geocercas
    const events: GeofenceEvent[] = [];
    for (const geofence of geofences) {
        let wasInside = false;
        for (const p of points) {
            // Usar PostGIS para verificación precisa
            const isInside = await prisma.$queryRaw<Array<{ is_inside: boolean }>>`
                SELECT ST_Contains(
                    ST_SetSRID(ST_GeomFromGeoJSON(${JSON.stringify(geofence.geometry)}), 4326),
                    ST_SetSRID(ST_MakePoint(${p.lon}, ${p.lat}), 4326)
                ) as is_inside
            `;
            
            if (isInside[0]?.is_inside && !wasInside) {
                events.push({ type: 'ENTER', ... });
            }
            if (!isInside[0]?.is_inside && wasInside) {
                events.push({ type: 'EXIT', ... });
            }
            wasInside = isInside[0]?.is_inside;
        }
    }
    
    return events;
}
```

**Ventajas:**
- ✅ Detecta todas las geocercas, no solo las que intersectan con LineString
- ✅ Más preciso (usa PostGIS directamente)
- ✅ Maneja gaps en puntos GPS mejor

**Desventajas:**
- ⚠️ Más consultas a BD (optimizar con batch queries)

---

## 📊 PRIORIZACIÓN DE SOLUCIONES

### **Alta Prioridad:**
1. ✅ **Solución 1:** Usar PostGIS para verificación de geocercas
2. ✅ **Solución 3:** Ajustar lógica de determinación de clave

### **Media Prioridad:**
3. ✅ **Solución 2:** Mejorar correlación de rotativo
4. ✅ **Solución 4:** Mejorar detección de geofences

### **Baja Prioridad:**
5. ⚠️ Revisar algoritmo pointInPolygon (si no se usa PostGIS)

---

## 🔧 PLAN DE IMPLEMENTACIÓN

### **Fase 1: Verificación de Geocercas (PostGIS)**
1. Modificar `obtenerContextoGeocercas()` para usar PostGIS
2. Verificar que todas las geocercas tengan `geometry_postgis`
3. Migrar geocercas sin `geometry_postgis` si es necesario

### **Fase 2: Ajustar Lógica de Claves**
1. Modificar `determineOperationalKeyFromContext()` para priorizar rotativo
2. Probar con datos reales
3. Validar que detecta emergencias dentro del parque

### **Fase 3: Mejorar Correlación de Rotativo**
1. Implementar interpolación entre estados
2. Ajustar límites temporales
3. Probar con gaps en mediciones

### **Fase 4: Mejorar Detección de Geofences**
1. Modificar `GeofenceDetectorService` para verificar cada punto
2. Optimizar con batch queries
3. Probar con datos reales

---

**Documento creado para identificar y solucionar problemas en cálculo de claves y detección de geofences.**

