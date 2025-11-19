# 🔍 PLAN DE AUDITORÍA COMPLETA - VERSIÓN MEJORADA

**Fecha:** 2025-01-XX  
**Versión:** 2.1 - Calidad ISO 9001/UNE 178104  
**Estado:** ✅ Listo para ejecución  
**Autoridad:** Arquitecto Total - Validación Profesional Completa

---

## 🚨 INSTRUCCIONES OBLIGATORIAS PARA CURSOR

**⚠️ ESTE DOCUMENTO ES OBLIGATORIO Y NO NEGOCIABLE ⚠️**

### **REGLAS ABSOLUTAS:**

1. **NO OMITIR** ningún punto de este plan
2. **NO SUAVIZAR** ninguna validación crítica
3. **NO INTERPRETAR** libremente - seguir exactamente lo especificado
4. **NO ASUMIR** que algo está correcto sin validarlo
5. **NO CONFÍAR** en datos previos, Excel, informes o frontend
6. **VALIDAR TODO** desde cero, desde datos crudos

### **ESTE ES EL ESTÁNDAR DE CALIDAD MÁXIMA DE DOBACKSOFT**

- ✅ Toda la auditoría debe realizarse según este documento
- ✅ Toda la auditoría se debe hacer desde cero
- ✅ Nada se da por hecho, todo se valida
- ✅ Este documento define la auditoría completa desde parsing hasta correcciones

### **ÁMBITO DE PRUEBA (OBLIGATORIO)**

**IMPORTANTE:** La auditoría debe hacerse primero sobre un **conjunto de vehículos/sesiones representativos** antes de generalizar.

**Fase 1 - Validación Representativa:**
- ✅ Seleccionar vehículos representativos (ej: DOBACK023, DOBACK027, DOBACK028)
- ✅ Seleccionar período completo (ej: mes completo de octubre 2025)
- ✅ Validar todas las fases (1-13) sobre este conjunto
- ✅ Documentar todos los errores y correcciones

**Fase 2 - Generalización:**
- ✅ Una vez validado el conjunto representativo, generalizar al resto
- ✅ Aplicar las mismas validaciones a todas las sesiones
- ✅ Comparar resultados con la fase 1

**❌ PROHIBIDO:** Probar "un día suelto" o "una sesión" y dar por válido todo el sistema.

**✅ OBLIGATORIO:** Probar conjunto representativo completo antes de generalizar.

### **ESTRUCTURA OBLIGATORIA:**

1. Parsing → Validación de timestamps, SI, rebotes GPS
2. Segmentos → Validación de tiempo muerto, coherencia, tiempos negativos
3. Eventos → Validación de SI válido, densidad mínima
4. Distancia → Homogeneización de cálculos, rebotes GPS
5. Velocidad → Validación con intervalo temporal
6. Tiempos → Validación de tiempos negativos
7. Rotativo → Separación conducción vs parado
8. Puntos negros → Tolerancia espacial correcta (15m o H3 nivel 12)
9. Frontend → Verificación de que no hace cálculos
10. End to end → Coherencia sesiones cargadas vs mostradas
11. Correcciones → Documentación antes/después con diffs
12. Validación final → Unidades, sesiones vacías, eventos imposibles

**CUALQUIER DESVIACIÓN DE ESTE PLAN REQUIERE CORRECCIÓN INMEDIATA**

---

## 🟢 REGLAS DE ORO (AUTORIDAD TOTAL)

### **Regla 1 — Nada se asume. Todo se prueba.**
- ❌ **PROHIBIDO** asumir valores como correctos
- ✅ **OBLIGATORIO** validar cada dato desde cero
- ✅ **OBLIGATORIO** comparar con datos crudos

### **Regla 2 — No confiar en datos previos**
- ❌ Excel ≠ verdad
- ❌ Informes previos ≠ verdad
- ❌ Frontend ≠ verdad
- ❌ Backups ≠ verdad
- ✅ **La verdad está en:**
  - Datos crudos
  - Código actual
  - Consultas SQL reales

### **Regla 3 — Validación por conteo**
Para cada fase debe validar:
- ✅ Cuántos entran
- ✅ Cuántos salen
- ✅ Cuántos se descartan (y por qué)
- ✅ Cuántos quedan al final
- ❌ Si no cuadra → hay fallo

### **Regla 4 — Auditoría incremental + documentación viva**
Cada vez que encuentre algo:
- ✅ Documentarlo
- ✅ Reproducirlo
- ✅ Corregirlo
- ✅ Validar después

---

## 🟦 FASE 1 — PARSING (Validación Crítica)

### **Objetivo:**
Validar que los parsers extraen datos correctamente y **NO introducen errores**.

### **Validaciones OBLIGATORIAS:**

#### **1.1. Timestamps (CRÍTICO)**
- ✅ **No existen timestamps duplicados**
  - Verificar que no haya dos mediciones con el mismo timestamp
  - Si hay duplicados → descartar o marcar como error
- ✅ **Timestamps ordenados**
  - Verificar que `timestamp[i] <= timestamp[i+1]`
  - Si hay inversión → marcar como error crítico
- ✅ **No hay saltos negativos**
  - Verificar que `timestamp[i+1] - timestamp[i] >= 0`
  - Si hay salto negativo → error crítico
- ✅ **No hay timestamps iguales con posiciones distintas**
  - Si mismo timestamp pero lat/lon diferentes → error crítico
- ✅ **Detectar gaps > 10 minutos**
  - Si `timestamp[i+1] - timestamp[i] > 600000 ms` → marcar gap
  - Documentar gaps para análisis posterior

**Implementación:**
```typescript
// Validación de timestamps en cada parser
function validateTimestamps(mediciones: Array<{timestamp: Date}>): {
  validas: typeof mediciones;
  errores: Array<{tipo: string; indice: number; descripcion: string}>;
} {
  const errores = [];
  const validas = [];
  let ultimoTimestamp: Date | null = null;
  
  for (let i = 0; i < mediciones.length; i++) {
    const actual = mediciones[i];
    
    // Validar duplicados
    if (ultimoTimestamp && actual.timestamp.getTime() === ultimoTimestamp.getTime()) {
      errores.push({
        tipo: 'TIMESTAMP_DUPLICADO',
        indice: i,
        descripcion: `Timestamp duplicado: ${actual.timestamp.toISOString()}`
      });
      continue;
    }
    
    // Validar orden
    if (ultimoTimestamp && actual.timestamp.getTime() < ultimoTimestamp.getTime()) {
      errores.push({
        tipo: 'TIMESTAMP_INVERSO',
        indice: i,
        descripcion: `Timestamp retrocede: ${ultimoTimestamp.toISOString()} → ${actual.timestamp.toISOString()}`
      });
      continue;
    }
    
    // Validar gaps
    if (ultimoTimestamp) {
      const gapMs = actual.timestamp.getTime() - ultimoTimestamp.getTime();
      if (gapMs > 600000) { // 10 minutos
        errores.push({
          tipo: 'GAP_TEMPORAL',
          indice: i,
          descripcion: `Gap de ${(gapMs / 60000).toFixed(1)} minutos detectado`
        });
        // No continuar - permitir pero marcar
      }
    }
    
    validas.push(actual);
    ultimoTimestamp = actual.timestamp;
  }
  
  return { validas, errores };
}
```

#### **1.2. GPS Parser**
- ✅ Coordenadas dentro de Madrid (40.15-40.80°N, -4.10 a -3.30°E)
- ✅ Velocidades < 200 km/h (filtrar datos corruptos)
- ✅ Saltos GPS > 10 km (filtrar)
- ✅ Satélites >= 4 o null
- ✅ **Validar timestamps** (duplicados, orden, gaps)
- ✅ **Validar rebotes GPS** (velocidad > 160 km/h → descartar incluso si salto < 10km)

**Conteo obligatorio:**
- Total líneas procesadas
- Líneas válidas
- Líneas descartadas (y motivo)
- Timestamps duplicados
- Timestamps inversos
- Gaps > 10 minutos
- Rebotes GPS (> 160 km/h)

#### **1.3. Estabilidad Parser**
- ✅ Escala 100x correcta (mg → m/s²)
- ✅ Validación física: az ≈ 9.81 m/s²
- ✅ **Validar SI ≠ NaN**
  - Si `si` es `null`, `NaN`, `undefined` → error crítico
  - Si `si` está fuera de rango [0, 1] → error crítico
- ✅ **Validar timestamps** (duplicados, orden, gaps)
- ✅ **Validar densidad mínima de SI**
  - Mínimo 100 muestras SI por sesión
  - O mínimo 5 minutos de datos
  - Si no cumple → marcar sesión como inválida

**Conteo obligatorio:**
- Total líneas procesadas
- Líneas válidas
- Líneas con SI inválido (NaN, null, undefined)
- Líneas con SI fuera de rango
- Timestamps duplicados
- Timestamps inversos
- Sesiones con densidad insuficiente

#### **1.4. Rotativo Parser**
- ✅ Estados válidos (0 o 1)
- ✅ **Validar timestamps** (duplicados, orden, gaps)
- ✅ **Validar coherencia rotativo + movimiento**
  - Si rotativo ON y velocidad = 0 por > 3 horas → marcar como "Rotativo ON parado"
  - Separar del rotativo durante conducción

**Conteo obligatorio:**
- Total líneas procesadas
- Líneas válidas
- Timestamps duplicados
- Timestamps inversos
- Casos "Rotativo ON parado"

---

## 🟦 FASE 2 — SEGMENTOS (Validación Crítica)

### **Objetivo:**
Validar que los segmentos operacionales se generan correctamente y cubren todo el tiempo.

### **Validaciones OBLIGATORIAS:**

#### **2.1. Validar "tiempo muerto" (CRÍTICO)**
- ✅ **Detectar tiempo NO cubierto por ningún segmento**
  - Calcular: `tiempoTotal = endTime - startTime` de la sesión
  - Calcular: `tiempoCubierto = suma(duracion_segmentos)`
  - Si `tiempoTotal - tiempoCubierto > 60 segundos` → ERROR
  - Documentar gaps no cubiertos

**Implementación:**
```typescript
function validateSegmentCoverage(
  sessionStart: Date,
  sessionEnd: Date,
  segments: Array<{startTime: Date; endTime: Date}>
): {
  tiempoTotal: number; // segundos
  tiempoCubierto: number; // segundos
  tiempoMuerto: number; // segundos
  gaps: Array<{start: Date; end: Date; duracion: number}>;
} {
  const tiempoTotal = (sessionEnd.getTime() - sessionStart.getTime()) / 1000;
  
  // Ordenar segmentos por startTime
  const ordenados = [...segments].sort((a, b) => 
    a.startTime.getTime() - b.startTime.getTime()
  );
  
  let tiempoCubierto = 0;
  const gaps = [];
  
  // Calcular tiempo cubierto y detectar gaps
  for (let i = 0; i < ordenados.length; i++) {
    const seg = ordenados[i];
    const duracion = (seg.endTime.getTime() - seg.startTime.getTime()) / 1000;
    tiempoCubierto += duracion;
    
    // Detectar gap con siguiente segmento
    if (i < ordenados.length - 1) {
      const siguiente = ordenados[i + 1];
      const gapStart = seg.endTime;
      const gapEnd = siguiente.startTime;
      const gapDuracion = (gapEnd.getTime() - gapStart.getTime()) / 1000;
      
      if (gapDuracion > 1) { // Más de 1 segundo
        gaps.push({
          start: gapStart,
          end: gapEnd,
          duracion: gapDuracion
        });
      }
    }
  }
  
  const tiempoMuerto = tiempoTotal - tiempoCubierto;
  
  return { tiempoTotal, tiempoCubierto, tiempoMuerto, gaps };
}
```

#### **2.2. Validar coherencia con datos reales (CRÍTICO)**
Un segmento no puede decir "clave 2 - moviendo" si:
- ✅ Velocidad = 0
- ✅ Rotativo = OFF
- ✅ No hay variación de posición (distancia < 10 metros)

**Implementación:**
```typescript
function validateSegmentCoherence(
  segment: {clave: number; startTime: Date; endTime: Date},
  gpsData: Array<{timestamp: Date; latitude: number; longitude: number; speed: number}>,
  rotativoData: Array<{timestamp: Date; state: number}>
): {
  valido: boolean;
  errores: string[];
} {
  const errores = [];
  
  // Filtrar datos dentro del segmento
  const gpsEnSegmento = gpsData.filter(g => 
    g.timestamp >= segment.startTime && g.timestamp <= segment.endTime
  );
  const rotativoEnSegmento = rotativoData.filter(r =>
    r.timestamp >= segment.startTime && r.timestamp <= segment.endTime
  );
  
  if (segment.clave === 2) { // Emergencia en movimiento
    // Verificar velocidad
    const velocidades = gpsEnSegmento.map(g => g.speed || 0);
    const velocidadMax = Math.max(...velocidades, 0);
    if (velocidadMax === 0) {
      errores.push('Clave 2 con velocidad = 0');
    }
    
    // Verificar movimiento
    if (gpsEnSegmento.length >= 2) {
      const distanciaTotal = calcularDistanciaTotal(gpsEnSegmento);
      if (distanciaTotal < 10) {
        errores.push(`Clave 2 con movimiento < 10m (${distanciaTotal.toFixed(1)}m)`);
      }
    }
  }
  
  return {
    valido: errores.length === 0,
    errores
  };
}
```

#### **2.3. Validar tiempos negativos (CRÍTICO)**
- ✅ `segmento.endTime > segmento.startTime`
- ✅ Duración mínima 1 segundo
- ✅ Si no cumple → descartar segmento

**Conteo obligatorio:**
- Total segmentos generados
- Segmentos válidos
- Segmentos con tiempo negativo
- Segmentos con duración < 1 segundo
- Tiempo muerto total (segundos)
- Número de gaps no cubiertos
- Segmentos con incoherencia lógica

---

## 🟦 FASE 3 — EVENTOS DE ESTABILIDAD (Validación Crítica)

### **Objetivo:**
Validar que los eventos se detectan correctamente y tienen SI válido.

### **Validaciones OBLIGATORIAS:**

#### **3.1. Validar SI ≠ NaN (CRÍTICO)**
- ✅ Si `si` es `null`, `NaN`, `undefined` → ERROR
- ✅ Si `si` está fuera de rango [0, 1] → ERROR
- ✅ Si `si` no es número → ERROR

**Implementación:**
```typescript
function validateStabilityEvent(event: {
  si: number | null | undefined;
  details?: {si?: number};
}): {
  valido: boolean;
  siValido: number | null;
  errores: string[];
} {
  const errores = [];
  let siValido: number | null = null;
  
  // Intentar obtener SI desde event.si o event.details.si
  const rawSi = event.si ?? event.details?.si;
  
  if (rawSi === null || rawSi === undefined) {
    errores.push('SI es null o undefined');
  } else if (typeof rawSi !== 'number') {
    errores.push(`SI no es número: ${typeof rawSi}`);
  } else if (Number.isNaN(rawSi)) {
    errores.push('SI es NaN');
  } else if (!Number.isFinite(rawSi)) {
    errores.push('SI no es finito');
  } else if (rawSi < 0 || rawSi > 1) {
    errores.push(`SI fuera de rango [0,1]: ${rawSi}`);
  } else {
    siValido = rawSi;
  }
  
  return {
    valido: errores.length === 0,
    siValido,
    errores
  };
}
```

#### **3.2. Validar densidad mínima de SI**
- ✅ Mínimo 100 muestras SI por sesión
- ✅ O mínimo 5 minutos de datos
- ✅ Si no cumple → marcar sesión como inválida para eventos

**Conteo obligatorio:**
- Total eventos detectados
- Eventos con SI válido
- Eventos con SI inválido (NaN, null, undefined, fuera de rango)
- Sesiones con densidad insuficiente

---

## 🟦 FASE 4 — DISTANCIA (Validación Crítica)

### **Objetivo:**
Validar que la distancia se calcula correctamente y de forma homogénea en todo el sistema.

### **Validaciones OBLIGATORIAS:**

#### **4.1. Homogeneizar TODOS los cálculos (CRÍTICO)**
Hay cálculos diferentes en:
- ❌ `kpis.ts` (filtro Madrid, saltos > 10km)
- ❌ `telemetry-v2.ts` (filtro España completa, saltos > 10km)
- ❌ `RouteProcessorService.ts` (sin filtro específico)
- ❌ `geoprocessing` (diferentes fórmulas)

**OBLIGATORIO:** Unificar en una función única.

**Implementación:**
```typescript
// Función única para cálculo de distancia
export function calculateDistanceHaversine(
  points: Array<{timestamp: Date; latitude: number; longitude: number; speed?: number; satellites?: number}>,
  options: {
    filterMadrid?: boolean; // true = solo Madrid, false = España completa
    maxJumpKm?: number; // default 10
    maxSpeedKmh?: number; // default 160 (rebotes GPS)
    minSatellites?: number; // default 4
    minIntervalSeconds?: number; // default 0 (sin mínimo)
    maxIntervalSeconds?: number; // default 600 (10 minutos)
  } = {}
): {
  distanceKm: number;
  validPoints: number;
  discardedPoints: number;
  reasons: {
    fueraMadrid?: number;
    fueraEspana?: number;
    saltoExcesivo?: number;
    reboteGPS?: number;
    satelitesInsuficientes?: number;
    intervaloExcesivo?: number;
  };
} {
  const {
    filterMadrid = true,
    maxJumpKm = 10,
    maxSpeedKmh = 160,
    minSatellites = 4,
    minIntervalSeconds = 0,
    maxIntervalSeconds = 600
  } = options;
  
  let distanceKm = 0;
  let validPoints = 0;
  let discardedPoints = 0;
  const reasons = {
    fueraMadrid: 0,
    fueraEspana: 0,
    saltoExcesivo: 0,
    reboteGPS: 0,
    satelitesInsuficientes: 0,
    intervaloExcesivo: 0
  };
  
  let ultimoPuntoValido: typeof points[0] | null = null;
  
  for (let i = 0; i < points.length; i++) {
    const punto = points[i];
    
    // Validar coordenadas
    if (punto.latitude === 0 && punto.longitude === 0) {
      discardedPoints++;
      continue;
    }
    
    // Validar satélites
    if (punto.satellites !== null && punto.satellites !== undefined && punto.satellites < minSatellites) {
      discardedPoints++;
      reasons.satelitesInsuficientes++;
      continue;
    }
    
    // Validar filtro geográfico
    if (filterMadrid) {
      if (punto.latitude < 40.15 || punto.latitude > 40.80 ||
          punto.longitude < -4.10 || punto.longitude > -3.30) {
        discardedPoints++;
        reasons.fueraMadrid++;
        continue;
      }
    } else {
      if (punto.latitude < 36 || punto.latitude > 44 ||
          punto.longitude < -10 || punto.longitude > 5) {
        discardedPoints++;
        reasons.fueraEspana++;
        continue;
      }
    }
    
    // Validar intervalo temporal
    if (ultimoPuntoValido) {
      const intervalo = (punto.timestamp.getTime() - ultimoPuntoValido.timestamp.getTime()) / 1000;
      if (intervalo < minIntervalSeconds || intervalo > maxIntervalSeconds) {
        discardedPoints++;
        reasons.intervaloExcesivo++;
        continue;
      }
    }
    
    // Validar salto GPS
    if (ultimoPuntoValido) {
      const distancia = haversineDistance(
        ultimoPuntoValido.latitude,
        ultimoPuntoValido.longitude,
        punto.latitude,
        punto.longitude
      ) / 1000; // km
      
      if (distancia > maxJumpKm) {
        discardedPoints++;
        reasons.saltoExcesivo++;
        continue;
      }
      
      // Validar rebote GPS (velocidad > 160 km/h)
      if (punto.speed !== null && punto.speed !== undefined) {
        const velocidadKmh = punto.speed * 3.6; // m/s → km/h
        if (velocidadKmh > maxSpeedKmh) {
          discardedPoints++;
          reasons.reboteGPS++;
          continue;
        }
      }
      
      // Calcular distancia
      distanceKm += distancia;
    }
    
    validPoints++;
    ultimoPuntoValido = punto;
  }
  
  return { distanceKm, validPoints, discardedPoints, reasons };
}
```

#### **4.2. Validar "rebotes GPS" (CRÍTICO)**
- ✅ Si velocidad > 160 km/h → descartar incluso si salto < 10km
- ✅ Validar coherencia: distancia / tiempo = velocidad razonable

**Conteo obligatorio:**
- Total puntos GPS
- Puntos válidos
- Puntos descartados (y motivo)
- Distancia total calculada
- Comparación entre diferentes servicios (debe ser igual)

---

## 🟦 FASE 5 — VELOCIDAD (Validación Crítica)

### **Objetivo:**
Validar que la velocidad se calcula correctamente considerando el intervalo entre muestras.

### **Validaciones OBLIGATORIAS:**

#### **5.1. Validar SIEMPRE velocidad con el tiempo entre muestras (CRÍTICO)**
- ✅ Si intervalo < 1 segundo → velocidad ok
- ✅ Si intervalo 1-10 segundos → velocidad ok
- ✅ Si intervalo 10-60 segundos → cuidado (marcar como menos fiable)
- ✅ Si intervalo > 60 segundos → velocidad no fiable (descartar)

**Implementación:**
```typescript
function validateSpeedCalculation(
  punto1: {timestamp: Date; latitude: number; longitude: number},
  punto2: {timestamp: Date; latitude: number; longitude: number}
): {
  velocidadKmh: number | null;
  valida: boolean;
  confiabilidad: 'alta' | 'media' | 'baja' | 'invalida';
  intervalo: number; // segundos
} {
  const intervalo = (punto2.timestamp.getTime() - punto1.timestamp.getTime()) / 1000;
  
  if (intervalo <= 0) {
    return {
      velocidadKmh: null,
      valida: false,
      confiabilidad: 'invalida',
      intervalo: 0
    };
  }
  
  const distancia = haversineDistance(
    punto1.latitude,
    punto1.longitude,
    punto2.latitude,
    punto2.longitude
  ) / 1000; // km
  
  const velocidadKmh = (distancia / intervalo) * 3600; // km/h
  
  let confiabilidad: 'alta' | 'media' | 'baja' | 'invalida';
  let valida: boolean;
  
  if (intervalo < 1) {
    confiabilidad = 'alta';
    valida = true;
  } else if (intervalo <= 10) {
    confiabilidad = 'alta';
    valida = true;
  } else if (intervalo <= 60) {
    confiabilidad = 'media';
    valida = true; // Permitir pero marcar
  } else {
    confiabilidad = 'invalida';
    valida = false; // Descartar
  }
  
  return { velocidadKmh, valida, confiabilidad, intervalo };
}
```

**Conteo obligatorio:**
- Total cálculos de velocidad
- Velocidades válidas (alta confiabilidad)
- Velocidades con confiabilidad media
- Velocidades inválidas (descartadas)
- Velocidades > 120 km/h (marcar como sospechosas)

---

## 🟦 FASE 6 — TIEMPOS (Validación Crítica)

### **Objetivo:**
Validar que los tiempos se calculan correctamente y no hay tiempos negativos.

### **Validaciones OBLIGATORIAS:**

#### **6.1. No contar tiempo negativo (CRÍTICO)**
- ✅ `segmento.endTime > segmento.startTime`
- ✅ Duración mínima 1 segundo
- ✅ Si no cumple → descartar segmento

**Conteo obligatorio:**
- Total segmentos
- Segmentos con tiempo válido
- Segmentos con tiempo negativo (descartados)
- Segmentos con duración < 1 segundo (descartados)

---

## 🟦 FASE 7 — ROTATIVO (Validación Crítica)

### **Objetivo:**
Validar que el porcentaje de rotativo se calcula correctamente y separar "Rotativo ON parado".

### **Validaciones OBLIGATORIAS:**

#### **7.1. Validar coherencia rotativo + movimiento (CRÍTICO)**
- ✅ Detectar "Rotativo ON parado"
  - Rotativo ON
  - Velocidad = 0
  - Tiempo > 3 horas
- ✅ Separar del rotativo durante conducción
- ✅ Calcular métricas separadas:
  - `rotativoConduccion` (rotativo ON + velocidad > 0)
  - `rotativoParado` (rotativo ON + velocidad = 0)

**Implementación:**
```typescript
function analyzeRotativo(
  rotativoData: Array<{timestamp: Date; state: number}>,
  gpsData: Array<{timestamp: Date; speed: number}>,
  segments: Array<{startTime: Date; endTime: Date; clave: number}>
): {
  rotativoTotal: number; // segundos
  rotativoConduccion: number; // segundos
  rotativoParado: number; // segundos
  porcentajeConduccion: number;
  porcentajeParado: number;
  casosParado: Array<{start: Date; end: Date; duracion: number}>;
} {
  let rotativoTotal = 0;
  let rotativoConduccion = 0;
  let rotativoParado = 0;
  const casosParado: Array<{start: Date; end: Date; duracion: number}> = [];
  
  // Correlacionar rotativo con GPS y segmentos
  for (const segment of segments) {
    if (segment.clave === 2 || segment.clave === 5) { // Emergencia o fuera de parque
      const rotativoEnSegmento = rotativoData.filter(r =>
        r.timestamp >= segment.startTime && r.timestamp <= segment.endTime && r.state === 1
      );
      const gpsEnSegmento = gpsData.filter(g =>
        g.timestamp >= segment.startTime && g.timestamp <= segment.endTime
      );
      
      // Agrupar períodos continuos de rotativo ON
      let periodoStart: Date | null = null;
      let ultimoTimestamp: Date | null = null;
      
      for (const rotativo of rotativoEnSegmento) {
        if (periodoStart === null) {
          periodoStart = rotativo.timestamp;
        }
        ultimoTimestamp = rotativo.timestamp;
      }
      
      if (periodoStart && ultimoTimestamp) {
        const duracion = (ultimoTimestamp.getTime() - periodoStart.getTime()) / 1000;
        rotativoTotal += duracion;
        
        // Verificar si hay movimiento
        const velocidades = gpsEnSegmento.map(g => g.speed || 0);
        const velocidadMax = Math.max(...velocidades, 0);
        
        if (velocidadMax === 0 && duracion > 10800) { // > 3 horas
          rotativoParado += duracion;
          casosParado.push({
            start: periodoStart,
            end: ultimoTimestamp,
            duracion
          });
        } else {
          rotativoConduccion += duracion;
        }
      }
    }
  }
  
  const tiempoTotal = rotativoTotal;
  const porcentajeConduccion = tiempoTotal > 0 ? (rotativoConduccion / tiempoTotal) * 100 : 0;
  const porcentajeParado = tiempoTotal > 0 ? (rotativoParado / tiempoTotal) * 100 : 0;
  
  return {
    rotativoTotal,
    rotativoConduccion,
    rotativoParado,
    porcentajeConduccion,
    porcentajeParado,
    casosParado
  };
}
```

**Conteo obligatorio:**
- Total tiempo rotativo ON
- Tiempo rotativo durante conducción
- Tiempo rotativo parado (> 3 horas)
- Casos de "Rotativo ON parado"

---

## 🟦 FASE 8 — EVENTOS DE ESTABILIDAD (Validación Crítica)

### **Objetivo:**
Validar que los eventos se detectan correctamente y tienen densidad suficiente.

### **Validaciones OBLIGATORIAS:**

#### **8.1. Validar densidad mínima de SI**
- ✅ Mínimo 100 muestras SI por sesión
- ✅ O mínimo 5 minutos de datos
- ✅ Si no cumple → marcar sesión como inválida para eventos

**Conteo obligatorio:**
- Total sesiones analizadas
- Sesiones con densidad suficiente
- Sesiones con densidad insuficiente (marcadas como inválidas)

---

## 🟦 FASE 9 — PUNTOS NEGROS (Validación Crítica)

### **Objetivo:**
Validar que la agrupación espacial es correcta y usa tolerancia estándar.

### **Validaciones OBLIGATORIAS:**

#### **9.1. Verificar EXACTAMENTE la tolerancia espacial (CRÍTICO)**
- ✅ **Estándar recomendado:** agrupación por "grilla hexagonal" de 15 metros (H3 nivel 12)
- ✅ Si se usa radio → verificar que es 15 metros (no 20, no 50, no 5)
- ✅ Documentar exactamente qué método se usa

**Implementación:**
```typescript
// Usar H3 para agrupación hexagonal
import { latLngToCell, cellToLatLng } from 'h3-js';

function clusterEventsH3(
  events: Array<{latitude: number; longitude: number}>,
  resolution: number = 12 // H3 nivel 12 ≈ 15 metros
): Map<string, Array<typeof events[0]>> {
  const clusters = new Map<string, Array<typeof events[0]>>();
  
  for (const event of events) {
    const h3Index = latLngToCell(event.latitude, event.longitude, resolution);
    
    if (!clusters.has(h3Index)) {
      clusters.set(h3Index, []);
    }
    clusters.get(h3Index)!.push(event);
  }
  
  return clusters;
}
```

**Conteo obligatorio:**
- Total eventos
- Clusters generados
- Radio/tolerancia usada (debe ser 15m o H3 nivel 12)

---

## 🟦 FASE 10 — FRONTEND (Validación Crítica)

### **Objetivo:**
Validar que el frontend muestra exactamente lo que devuelve el backend.

### **Validaciones OBLIGATORIAS:**

#### **10.1. El frontend NO puede "corregir" nada (CRÍTICO)**
- ❌ Ni distancias
- ❌ Ni velocidades
- ❌ Ni segmentos
- ❌ Ni KPIs
- ❌ Ni duración
- ❌ Ni redondeos complejos
- ✅ Toda corrección debe hacerse en backend

**Verificación:**
- Buscar en frontend cálculos de distancia, velocidad, KPIs
- Si hay cálculos → mover a backend
- Frontend solo debe mostrar lo que viene del backend

**Conteo obligatorio:**
- Cálculos encontrados en frontend (deben ser 0)
- Correcciones encontradas en frontend (deben ser 0)

---

## 🟦 FASE 11 — END TO END (Validación Crítica)

### **Objetivo:**
Validar coherencia entre sesiones cargadas y sesiones mostradas.

### **Validaciones OBLIGATORIAS:**

#### **11.1. Validar coherencia entre sesiones cargadas y sesiones mostradas (CRÍTICO)**
- ✅ Si se cargan 12 sesiones → frontend debe mostrar 12
- ✅ Si se muestran 10 → ERROR (faltan 2)
- ✅ Verificar filtros aplicados (no deben ocultar sesiones válidas)

**Conteo obligatorio:**
- Sesiones cargadas en backend
- Sesiones mostradas en frontend
- Diferencia (debe ser 0)

---

## 🟦 FASE 12 — CORRECCIONES (Validación Crítica)

### **Objetivo:**
Documentar cada corrección con antes/después.

### **Validaciones OBLIGATORIAS:**

#### **12.1. Antes/después con diffs (CRÍTICO)**
Cada corrección debe tener:
- ✅ Antes (valor/código anterior)
- ✅ Después (valor/código nuevo)
- ✅ Impacto (qué KPIs/sesiones afecta)
- ✅ Sesiones afectadas (lista de IDs)
- ✅ KPIs afectados (lista de métricas)

**Formato:**
```markdown
## Corrección: [Nombre]

### Antes
- Valor: X
- Código: [código anterior]

### Después
- Valor: Y
- Código: [código nuevo]

### Impacto
- KPIs afectados: [lista]
- Sesiones afectadas: [lista de IDs]
- Diferencia: [X → Y]
```

---

## 📊 ENTREGABLES OBLIGATORIOS

### **1. Script de Auditoría Completa**
- ✅ Validar todas las fases
- ✅ Generar reporte con conteos
- ✅ Detectar discrepancias
- ✅ Marcar errores críticos

### **1.1. Formato de Salida de Scripts (OBLIGATORIO)**
Cada script de validación debe generar salida en formato JSON con la siguiente estructura:

```typescript
interface ValidationReport {
  summary: {
    totalChecked: number;
    valid: number;
    errors: number;
    warnings: number;
    sessionsChecked: string[]; // IDs de sesiones validadas
  };
  errors: Array<{
    fase: string;
    tipo: string;
    descripcion: string;
    severidad: 'ERROR' | 'WARNING';
    sessionId?: string;
    timestamp?: Date;
    valorAnterior?: any;
    valorNuevo?: any;
  }>;
  warnings: Array<{
    fase: string;
    tipo: string;
    descripcion: string;
    sessionId?: string;
    timestamp?: Date;
  }>;
  metadata: {
    fechaEjecucion: Date;
    version: string;
    ambito: string; // "vehiculos: DOBACK023,027,028 | periodo: 2025-10"
  };
}
```

**Ejemplo de salida:**
```json
{
  "summary": {
    "totalChecked": 45,
    "valid": 38,
    "errors": 5,
    "warnings": 2,
    "sessionsChecked": ["session-1", "session-2", ...]
  },
  "errors": [
    {
      "fase": "FASE 1 - Parsing",
      "tipo": "TIMESTAMP_DUPLICADO",
      "descripcion": "Timestamp duplicado en línea 1234",
      "severidad": "ERROR",
      "sessionId": "session-1",
      "timestamp": "2025-10-15T10:30:00Z"
    }
  ],
  "warnings": [
    {
      "fase": "FASE 13 - Validación Final",
      "tipo": "EVENTO_IMPOSIBLE",
      "descripcion": "Evento de estabilidad sin velocidad GPS asociada",
      "sessionId": "session-2",
      "timestamp": "2025-10-15T11:00:00Z"
    }
  ],
  "metadata": {
    "fechaEjecucion": "2025-01-XXT12:00:00Z",
    "version": "2.1",
    "ambito": "vehiculos: DOBACK023,027,028 | periodo: 2025-10"
  }
}
```

**Beneficios:**
- Permite comparar runs diferentes
- Facilita el almacenamiento y análisis histórico
- Estructura clara para procesamiento automático
- Trazabilidad completa de validaciones

### **1.2. Marca de Severidad (OBLIGATORIO)**
Cada error o warning debe tener una marca de severidad explícita:

#### **ERROR → Bloquea KPI / Requiere Corrección**
- ❌ Timestamps duplicados
- ❌ Tiempos negativos
- ❌ SI inválido (NaN, null, undefined)
- ❌ Tiempo muerto sin cubrir
- ❌ Segmentos incoherentes
- ❌ Unidades incorrectas
- ❌ Sesiones completamente vacías

**Acción:** Debe corregirse antes de considerar el KPI válido.

#### **WARNING → Se Documenta, No Bloquea, Pero Se Informa**
- ⚠️ Gaps temporales > 10 minutos
- ⚠️ Velocidad con confiabilidad media (intervalo 10-60s)
- ⚠️ Eventos imposibles (sin velocidad, clave 2 sin rotativo)
- ⚠️ Sesiones parcialmente vacías (sin GPS, sin rotativo, sin SI)
- ⚠️ Rotativo ON parado > 3 horas

**Acción:** Se documenta y se informa, pero no bloquea el KPI.

**Implementación:**
```typescript
enum Severity {
  ERROR = 'ERROR',      // Bloquea KPI / requiere corrección
  WARNING = 'WARNING'   // Se documenta, no bloquea, pero se informa
}

function classifyIssue(issue: ValidationIssue): Severity {
  // Errores críticos que bloquean KPIs
  if (issue.tipo.includes('DUPLICADO') || 
      issue.tipo.includes('NEGATIVO') || 
      issue.tipo.includes('INVALIDO') ||
      issue.tipo.includes('TIEMPO_MUERTO') ||
      issue.tipo.includes('INCOHERENTE') ||
      issue.tipo.includes('UNIDAD_INCORRECTA') ||
      issue.tipo.includes('SESION_VACIA')) {
    return Severity.ERROR;
  }
  
  // Warnings que no bloquean pero se documentan
  return Severity.WARNING;
}
```

### **2. Reporte de Auditoría**
- ✅ Qué se revisó exactamente
- ✅ Cálculos revalidados y fórmulas finales
- ✅ KPIs correctos vs KPIs que necesitan revisión
- ✅ Inconsistencias detectadas
- ✅ Propuestas de mejora
- ✅ Estado final de cada KPI: "100% validado" o "a revisar con negocio"

### **3. Documentación Actualizada**
- ✅ Definición y fórmula de cada KPI
- ✅ Flujos completos (subida → análisis → visualización → exportación)
- ✅ Descripción de endpoints y tablas utilizadas
- ✅ Validaciones implementadas

---

## 🟦 FASE 13 — VALIDACIÓN FINAL TRANSVERSAL (Calidad ISO 9001)

### **Objetivo:**
Validar coherencia de unidades, sesiones vacías y eventos imposibles.

### **Validaciones OBLIGATORIAS:**

#### **13.1. Revisión de UNIDADES (CRÍTICO)**
Confirmar que todos los valores usan la misma unidad:

- ✅ **SI → 0 a 1** (decimal, no porcentaje)
- ✅ **Velocidad → km/h** (no m/s, no mph)
- ✅ **Distancia → km** (no metros, no millas)
- ✅ **Aceleración → m/s²** (no mg, no g)
- ✅ **Tiempo → segundos** (no milisegundos, no minutos)

**Errores típicos a detectar:**
- ❌ km ↔ metros (multiplicar/dividir por 1000)
- ❌ segundos ↔ milisegundos (multiplicar/dividir por 1000)
- ❌ décimas ↔ enteros (multiplicar/dividir por 10)
- ❌ SI en porcentaje (0-100) vs decimal (0-1)

**Implementación:**
```typescript
function validateUnits(
  kpis: {
    si?: number;
    velocidad?: number;
    distancia?: number;
    aceleracion?: number;
    tiempo?: number;
  }
): {
  valido: boolean;
  errores: Array<{campo: string; valor: number; unidadEsperada: string; unidadDetectada: string}>;
} {
  const errores = [];
  
  // Validar SI (debe estar entre 0 y 1)
  if (kpis.si !== undefined) {
    if (kpis.si > 1 || kpis.si < 0) {
      errores.push({
        campo: 'SI',
        valor: kpis.si,
        unidadEsperada: '0-1 (decimal)',
        unidadDetectada: kpis.si > 1 ? '0-100 (porcentaje)' : 'fuera de rango'
      });
    }
  }
  
  // Validar velocidad (debe estar en km/h, típicamente 0-200)
  if (kpis.velocidad !== undefined) {
    if (kpis.velocidad > 300) {
      errores.push({
        campo: 'Velocidad',
        valor: kpis.velocidad,
        unidadEsperada: 'km/h',
        unidadDetectada: kpis.velocidad > 1000 ? 'm/s' : 'unidad incorrecta'
      });
    }
  }
  
  // Validar distancia (debe estar en km, típicamente 0-1000)
  if (kpis.distancia !== undefined) {
    if (kpis.distancia > 10000) {
      errores.push({
        campo: 'Distancia',
        valor: kpis.distancia,
        unidadEsperada: 'km',
        unidadDetectada: 'metros (multiplicado por 1000)'
      });
    }
  }
  
  // Validar aceleración (debe estar en m/s², típicamente 0-20)
  if (kpis.aceleracion !== undefined) {
    if (kpis.aceleracion > 200) {
      errores.push({
        campo: 'Aceleración',
        valor: kpis.aceleracion,
        unidadEsperada: 'm/s²',
        unidadDetectada: 'mg (multiplicado por 100)'
      });
    }
  }
  
  // Validar tiempo (debe estar en segundos, no milisegundos)
  if (kpis.tiempo !== undefined) {
    if (kpis.tiempo > 86400000) { // Más de 1 día en milisegundos
      errores.push({
        campo: 'Tiempo',
        valor: kpis.tiempo,
        unidadEsperada: 'segundos',
        unidadDetectada: 'milisegundos'
      });
    }
  }
  
  return {
    valido: errores.length === 0,
    errores
  };
}
```

**Conteo obligatorio:**
- Total KPIs validados
- KPIs con unidades correctas
- KPIs con unidades incorrectas (y tipo de error)

#### **13.2. Revisión de "Sesiones Vacías" (CRÍTICO)**
Marcar sesiones que NO tienen datos suficientes:

- ✅ **Si una sesión NO tiene GPS** → "Sesión no válida para KPIs de distancia/velocidad"
- ✅ **Si una sesión NO tiene rotativo** → "Sesión no válida para KPIs de rotativo"
- ✅ **Si una sesión NO tiene SI** → "Sesión no válida para KPIs de estabilidad"

**Implementación:**
```typescript
function validateSessionCompleteness(sessionId: string): {
  valida: boolean;
  tieneGPS: boolean;
  tieneRotativo: boolean;
  tieneSI: boolean;
  warnings: string[];
  kpisValidos: string[];
} {
  const warnings = [];
  const kpisValidos = [];
  
  // Verificar GPS
  const gpsCount = await prisma.gpsMeasurement.count({
    where: { sessionId }
  });
  const tieneGPS = gpsCount > 0;
  if (!tieneGPS) {
    warnings.push('Sesión sin GPS - no válida para KPIs de distancia/velocidad');
  } else {
    kpisValidos.push('distancia', 'velocidad', 'recorrido');
  }
  
  // Verificar Rotativo
  const rotativoCount = await prisma.rotativoMeasurement.count({
    where: { sessionId }
  });
  const tieneRotativo = rotativoCount > 0;
  if (!tieneRotativo) {
    warnings.push('Sesión sin rotativo - no válida para KPIs de rotativo');
  } else {
    kpisValidos.push('rotativo', 'tiempo_rotativo');
  }
  
  // Verificar SI
  const siCount = await prisma.stabilityMeasurement.count({
    where: { sessionId, si: { not: null } }
  });
  const tieneSI = siCount > 0;
  if (!tieneSI) {
    warnings.push('Sesión sin SI - no válida para KPIs de estabilidad');
  } else {
    kpisValidos.push('estabilidad', 'eventos_estabilidad', 'si_promedio');
  }
  
  const valida = tieneGPS || tieneRotativo || tieneSI;
  
  return {
    valida,
    tieneGPS,
    tieneRotativo,
    tieneSI,
    warnings,
    kpisValidos: [...new Set(kpisValidos)]
  };
}
```

**Conteo obligatorio:**
- Total sesiones analizadas
- Sesiones válidas (tienen al menos GPS, rotativo o SI)
- Sesiones sin GPS
- Sesiones sin rotativo
- Sesiones sin SI
- Sesiones completamente vacías

#### **13.3. Marcar "Eventos Imposibles" (Diagnóstico)**
Detectar eventos que no deberían existir según la lógica del sistema:

- ✅ **Evento de estabilidad sin velocidad** → Warning diagnóstico
- ✅ **Clave 2 (Emergencia en movimiento) sin rotativo** → Warning diagnóstico
- ✅ **Rotativo ON sin movimiento durante emergencia** → Warning diagnóstico

**Estos casos NO deben romper KPIs, pero deben dejar "warning diagnostics".**

**Implementación:**
```typescript
function detectImpossibleEvents(sessionId: string): {
  eventosImposibles: Array<{
    tipo: string;
    descripcion: string;
    timestamp: Date;
    severidad: 'warning' | 'error';
  }>;
} {
  const eventosImposibles = [];
  
  // Obtener eventos de estabilidad
  const eventos = await prisma.stabilityEvent.findMany({
    where: { session_id: sessionId },
    include: {
      Session: {
        include: {
          GpsMeasurement: {
            where: {
              timestamp: {
                gte: Prisma.sql`se.timestamp - INTERVAL '10 seconds'`,
                lte: Prisma.sql`se.timestamp + INTERVAL '10 seconds'`
              }
            },
            take: 1
          }
        }
      }
    }
  });
  
  for (const evento of eventos) {
    // Evento de estabilidad sin velocidad
    const gpsCercano = evento.Session?.GpsMeasurement?.[0];
    if (!gpsCercano || gpsCercano.speed === null || gpsCercano.speed === 0) {
      eventosImposibles.push({
        tipo: 'EVENTO_SIN_VELOCIDAD',
        descripcion: 'Evento de estabilidad detectado sin velocidad GPS asociada',
        timestamp: evento.timestamp,
        severidad: 'warning'
      });
    }
    
    // Clave 2 sin rotativo
    const segmentos = await prisma.operational_state_segments.findMany({
      where: {
        sessionId,
        clave: 2,
        startTime: { lte: evento.timestamp },
        endTime: { gte: evento.timestamp }
      }
    });
    
    if (segmentos.length > 0) {
      const rotativoCercano = await prisma.rotativoMeasurement.findFirst({
        where: {
          sessionId,
          timestamp: {
            gte: new Date(evento.timestamp.getTime() - 60000),
            lte: new Date(evento.timestamp.getTime() + 60000)
          },
          state: 1
        }
      });
      
      if (!rotativoCercano) {
        eventosImposibles.push({
          tipo: 'CLAVE_2_SIN_ROTATIVO',
          descripcion: 'Clave 2 (Emergencia en movimiento) sin rotativo ON',
          timestamp: evento.timestamp,
          severidad: 'warning'
        });
      }
    }
  }
  
  return { eventosImposibles };
}
```

**Conteo obligatorio:**
- Total eventos analizados
- Eventos imposibles detectados (por tipo)
- Warnings generados
- Errores generados

---

## 🚨 CHECKLIST FINAL

Antes de dar por terminada la auditoría, verificar:

### **Validaciones Básicas:**
- [ ] Todas las fases validadas (1-13)
- [ ] Todos los conteos cuadran
- [ ] No hay timestamps duplicados
- [ ] No hay tiempos negativos
- [ ] No hay SI inválidos (NaN, null, undefined)
- [ ] No hay tiempo muerto sin cubrir
- [ ] No hay segmentos incoherentes
- [ ] Distancia calculada de forma homogénea
- [ ] Velocidad validada con intervalo temporal
- [ ] Rotativo separado (conducción vs parado)
- [ ] Puntos negros con tolerancia correcta (15m o H3 nivel 12)
- [ ] Frontend no hace cálculos
- [ ] Sesiones cargadas = sesiones mostradas
- [ ] Todas las correcciones documentadas con antes/después

### **Validaciones Transversales (FASE 13):**
- [ ] Unidades validadas (SI 0-1, velocidad km/h, distancia km, aceleración m/s², tiempo segundos)
- [ ] Sesiones vacías identificadas y marcadas
- [ ] Eventos imposibles detectados y documentados como warnings

### **Documentación:**
- [ ] Reporte de auditoría completo generado
- [ ] Todas las discrepancias documentadas
- [ ] Todas las correcciones con antes/después
- [ ] Estado final de cada KPI marcado ("100% validado" o "a revisar con negocio")

---

## 📋 RESUMEN EJECUTIVO

Este plan de auditoría garantiza que:

1. ✅ **Todos los datos se validan desde cero** (sin confiar en datos previos)
2. ✅ **Todos los cálculos son correctos y homogéneos** (función única para distancia)
3. ✅ **Todos los timestamps son válidos** (sin duplicados, ordenados, sin gaps)
4. ✅ **Todos los segmentos son coherentes** (sin tiempo muerto, sin incoherencias)
5. ✅ **Todos los eventos tienen SI válido** (sin NaN, con densidad suficiente)
6. ✅ **Todas las unidades son correctas** (SI 0-1, velocidad km/h, distancia km)
7. ✅ **Todas las sesiones vacías están marcadas** (sin GPS, sin rotativo, sin SI)
8. ✅ **Todos los eventos imposibles están documentados** (warnings diagnósticos)
9. ✅ **El frontend no hace cálculos** (solo muestra lo que viene del backend)
10. ✅ **Todas las correcciones están documentadas** (antes/después con diffs)

**Este es el estándar de calidad MÁXIMA de DobackSoft (Calidad ISO 9001/UNE 178104).**

---

**ESTE PLAN ES OBLIGATORIO Y NO NEGOCIABLE**

**CUALQUIER DESVIACIÓN REQUIERE CORRECCIÓN INMEDIATA**

