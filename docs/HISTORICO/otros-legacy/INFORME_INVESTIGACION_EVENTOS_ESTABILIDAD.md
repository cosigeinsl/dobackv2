# 🔬 INFORME DE INVESTIGACIÓN: EVENTOS DE ESTABILIDAD EN DOBACKSOFT

**Fecha:** 13 de enero de 2026  
**Autor:** Análisis Técnico Cursor AI  
**Versión:** 1.0  
**Objetivo:** Investigar sistema actual de clasificación de eventos y proponer mejoras

---

## 📋 RESUMEN EJECUTIVO

Se realizó una auditoría completa del sistema de detección y clasificación de eventos de estabilidad en DobackSoft, respondiendo a las 7 dudas clave planteadas. Los hallazgos confirman un sistema robusto con oportunidades claras de mejora.

### Hallazgos Clave

✅ **SI (Stability Index)**: Confirmado que **SI bajo = más grave** (0.0 = inestable, 1.0 = estable)  
✅ **Clasificación en 2 pasos**: Severidad por SI + Tipificación por reglas (funciona bien)  
✅ **Conductores**: NO disponibles en producción (confirmado), pero SÍ factible en formación  
✅ **Dirección de giro**: YA implementado en BD (`turn_direction`) pero **poco usado en frontend**  
✅ **Inclinación (roll/pitch)**: Disponibles y usados parcialmente  
⚠️ **Oportunidad**: Múltiples eventos posibles con sensores actuales (no requieren hardware extra)

---

## 1️⃣ CONDUCTORES: PRODUCCIÓN VS FORMACIÓN

### ✅ CONFIRMADO EN CÓDIGO

#### Producción (DobackSoft actual)

**Archivos analizados:**
- `backend/prisma/schema.prisma` (líneas 832-886: model Session)
- `backend/prisma/schema.prisma` (líneas 1027-1067: model Vehicle)

**Hallazgos:**
```typescript
model Session {
  id           String   @id
  vehicleId    String   // ✅ Existe
  userId       String   // ✅ Existe (owner/manager)
  // ❌ NO existe: driverId, conductorId, pilotId
}

model Vehicle {
  id             String   @id
  organizationId String   // ✅ Organización
  userId         String?  // ✅ Usuario asignado (manager)
  // ❌ NO existe: assignedDriverId
}
```

**Referencias encontradas:**
- `backend/src/services/AIService.ts` (líneas 587, 749, 1013): Menciones genéricas a "conductor" en recomendaciones IA
- `backend/src/services/operationalCostsService.ts` (línea 604): Variable `costDrivers` (no relacionado con conductores)
- `backend/src/types/vehicle.ts` (línea 8): `driverId?: string` en interfaz TypeScript, **pero NO en BD**

**Conclusión:** ✅ **Confirmado: NO hay seguimiento de conductores en producción**

#### Formación (App nueva del visor)

**Implementación propuesta:**
```typescript
// Metadata de sesión para formación (NO identidad real)
interface SessionFormacionMetadata {
  perfilConductor: 'novato' | 'intermedio' | 'experto';
  etiquetaFormacion?: string; // "Conductor A", "Conductor B"
  contextoFormacion?: {
    tipoEjercicio: string;
    condicionesSimuladas: string[];
    observaciones?: string;
  };
}
```

**Archivos existentes:**
- `frontend/src/contexts/FormacionContext.tsx` (nuevo, preparado)
- `frontend/src/pages/formacion/VisorFormacionPage.tsx` (nuevo)
- `docs/VISION_FORMACION_VEHICULOS_EMERGENCIA.md` (especificación)

**Uso en formación:**
- ✅ Comparar sesiones con diferentes perfiles
- ✅ Justificar severidad con contexto pedagógico
- ✅ Evaluar progreso de formación
- ❌ NO para tracking de personas reales

---

## 2️⃣ CLASIFICACIÓN ACTUAL: SI + REGLAS (2 FILTROS)

### ✅ SISTEMA CONFIRMADO Y BIEN DOCUMENTADO

**Archivo fuente:** `backend/src/utils/severity.ts` (líneas 1-274)

### Paso 1: Severidad por SI (Baseline)

```typescript
// THRESHOLDS OFICIALES (líneas 34-41)
export const SEVERITY_THRESHOLDS = {
    GRAVE_MAX: 0.20,      // SI ≤ 0.20 → GRAVE
    MODERADA_MAX: 0.35,   // 0.20 < SI ≤ 0.35 → MODERADA
    LEVE_MAX: 0.50        // 0.35 < SI ≤ 0.50 → LEVE
} as const;

// SI > 0.50 → NO se genera evento (considerado estable)
```

**Interpretación del SI:**
- **SI = 1.0** (100%): Totalmente estable ✅ (bueno)
- **SI = 0.5** (50%): Límite evento/no-evento
- **SI = 0.2** (20%): Límite grave/moderada ⚠️
- **SI = 0.0** (0%): Totalmente inestable 🔴 (muy malo)

**Función canónica:**
```typescript
// backend/src/utils/severity.ts (líneas 123-140)
export function classifySeverityFromSI(
    si: number | null | undefined,
    fallbackSeverity?: string | null
): NormalizedSeverity {
    if (si !== null && si !== undefined && !isNaN(si) && si > 0) {
        if (si <= 0.20) return 'GRAVE';
        else if (si <= 0.35) return 'MODERADA';
        else return 'LEVE';
    }
    // Fallback: usar campo severity normalizado
    return normalizeSeverityUpper(fallbackSeverity);
}
```

### Paso 2: Tipificación por Reglas (Etiquetas)

**Archivo:** `backend/src/services/EventDetectorWithGPS.ts` (líneas 106-161)

```typescript
// Reglas de tipificación (independientes de severidad)
const tipos: string[] = [];

// Vuelco inminente
if (si < 0.10 && (Math.abs(roll) > 10 || Math.abs(gx) > 30)) {
    tipos.push('VUELCO_INMINENTE');
}

// Deriva peligrosa
if (Math.abs(gx) > 45) {
    tipos.push('DERIVA_PELIGROSA');
}

// Frenadas (basado en ay longitudinal)
if (ay < -3.0) {
    const severidadFrenada = ay < -5.0 ? 'SEVERA' : 'BRUSCA';
    tipos.push(`FRENADA_${severidadFrenada}`);
}

// Aceleraciones
if (ay > 3.0) {
    const severidadAcel = ay > 5.0 ? 'SEVERA' : 'FUERTE';
    tipos.push(`ACELERACION_${severidadAcel}`);
}

// Riesgo vuelco general
if (si < 0.30) {
    tipos.push('RIESGO_VUELCO');
}

// Zona inestable (giroscopio gz alto)
if (Math.abs(gz) > 1000) {
    tipos.push('ZONA_INESTABLE');
}

// Tipo final
const tipoFinal = tipos.length > 0 ? tipos.join(',') : 'ESTABILIDAD_BAJA';
```

**Detector Avanzado:** `backend/src/services/AdvancedEventDetector.ts` (líneas 17-508)

```typescript
// Eventos con multi-criterio y confianza calculada
export type EventType =
    | 'vuelco_inminente'              // 5 condiciones, requiere 3/5
    | 'transferencia_carga_critica'   // 4 condiciones, requiere 2/4
    | 'suspension_asimetrica'         // Asimetría > 70%
    | 'rebote_severo'                 // az > 1.5g o total > 2.0g
    | 'deriva_controlada'             // yaw rate > 30°/s
    | 'frenada_emergencia'            // ay < -0.7g
    | 'aceleracion_brusca'            // ay > 0.6g
    | 'curva_peligrosa';              // yaw + SI bajo

// Ejemplo: Vuelco inminente (líneas 56-110)
detectVuelcoInminente(metrics, speedKmh) {
    const conditions = [
        { name: 'LTR real > 0.80', met: Math.abs(metrics.ltrReal) > 0.80 },
        { name: 'Roll > 15°', met: Math.abs(metrics.rollAngle) > 15 },
        { name: 'Velocidad > 40 km/h', met: speedKmh > 40 },
        { name: 'Suspensión asimétrica > 70%', met: metrics.loadDistribution.asymmetry > 0.70 },
        { name: 'Riesgo vuelco > 0.75', met: metrics.rolloverRisk > 0.75 }
    ];
    
    // Requiere al menos 3 de 5 condiciones
    if (conditionsMet.length < 3) return null;
    
    // Confianza proporcional
    const confidence = conditionsMet.length / totalConditions;
    
    // Severidad escala con condiciones cumplidas
    const severity = conditionsMet.length >= 4 ? 'critico' : 'grave';
}
```

### ✅ Conclusión Paso 1+2

**El sistema actual es correcto y robusto:**
- ✅ Separación clara: severidad (cuánto) vs tipo (qué)
- ✅ Severidad objetiva basada en SI
- ✅ Tipos adaptativos según contexto
- ✅ Fallback a reglas cuando no hay SI

**Recomendación:** Mantener este sistema como base.

---

## 3️⃣ NUEVOS DATOS: DIRECCIÓN (IZQ/DER) + INCLINACIÓN (ROLL/PITCH)

### ✅ DIRECCIÓN DE GIRO: YA IMPLEMENTADO

**Tabla de BD:** `stability_events` (líneas 1305-1310 schema.prisma)

```sql
model stability_events {
  -- ... otros campos ...
  turn_direction     String?  @db.VarChar(10)  -- ✅ YA EXISTE
  lateral_accel      Float?                     -- ✅ YA EXISTE (ax)
  longitudinal_accel Float?                     -- ✅ YA EXISTE (ay)
  vertical_accel     Float?                     -- ✅ YA EXISTE (az)
  angular_velocity   Float?                     -- ✅ YA EXISTE
}
```

**Función de cálculo:** `backend/src/services/EventDetectorWithGPS.ts` (líneas 21-40)

```typescript
/**
 * Del firmware Doback (línea 1758-1900):
 * - ax > 0 → Giro a DERECHA (LEDs encienden izquierda→derecha)
 * - ax < 0 → Giro a IZQUIERDA (LEDs encienden derecha→izquierda)
 */
function calcularDireccionManiobra(ax: number, ay: number): 'derecha' | 'izquierda' | 'frontal' | 'recto' {
    const AX_THRESHOLD = 0.5;  // m/s² (~50 mg)
    const AY_THRESHOLD = 2.0;  // m/s² (~200 mg)
    
    // Prioridad 1: Movimiento lateral (curva)
    if (Math.abs(ax) > AX_THRESHOLD) {
        return ax > 0 ? 'derecha' : 'izquierda';
    }
    
    // Prioridad 2: Movimiento longitudinal (frenada/aceleración)
    if (Math.abs(ay) > AY_THRESHOLD) {
        return 'frontal';
    }
    
    return 'recto';
}
```

**Uso actual:**
- ✅ **Backend**: Se calcula y guarda en BD
- ✅ **API**: Se devuelve en endpoints (`/api/sessions/timeline`, `/api/hotspots`)
- ⚠️ **Frontend**: **Muy poco uso** (solo en algunos componentes avanzados)
- ⚠️ **Narrativas**: Parcialmente implementado

**Archivos que lo usan:**
- `backend/src/routes/hotspots.ts` (líneas 68, 142-143): Filtro por dirección
- `backend/src/services/TimelineGeneratorService.ts` (línea 1028): Incluye en timeline
- `frontend/src/components/debug/StabilometreHUD.tsx`: Visualización (componente debug)
- `docs/MODULOS/estabilidad/FLUJO_DATOS_FIRMWARE_APP.md`: Documentación técnica

### ✅ INCLINACIÓN: ROLL Y PITCH DISPONIBLES

**Datos disponibles:**

```typescript
// backend/src/types/stability.ts (líneas 30-38)
interface StabilityMeasurement {
    ax: number;   // Aceleración lateral (m/s²)
    ay: number;   // Aceleración longitudinal (m/s²)
    az: number;   // Aceleración vertical (m/s²)
    gx: number;   // Velocidad angular X (°/s)
    gy: number;   // Velocidad angular Y (°/s)
    gz: number;   // Velocidad angular Z (°/s)
    roll: number;  // ✅ Inclinación lateral (°)
    pitch: number; // ✅ Inclinación frontal (°)
    yaw: number;   // Orientación (°)
}
```

**Uso actual:**
- ✅ **Roll**: Ampliamente usado (vuelco, transferencia carga, LEDs visuales)
- ⚠️ **Pitch**: Poco usado (solo detección básica de pendientes)
- ⚠️ **Yaw**: Muy poco usado (deriva ocasional)

**Cobertura de uso:** (del `FLUJO_DATOS_FIRMWARE_APP.md`, líneas 233-246)

| Campo | Uso Backend | Uso Narrativas | Uso Frontend | % Uso |
|-------|-------------|----------------|--------------|-------|
| `roll` | ✅ Completo | ✅ Sí | ✅ LEDs | **100%** |
| `pitch` | ⚠️ Básico | ❌ No | ❌ No | **40%** |
| `yaw` | ⚠️ Básico | ❌ No | ❌ No | **30%** |
| `ax` | ✅ Dirección | ✅ Sí | ✅ Flecha | **90%** |
| `ay` | ✅ Frenadas | ✅ Sí | ✅ Filtros | **95%** |
| `az` | ⚠️ Básico | ❌ No | ❌ No | **30%** |

---

## 4️⃣ AUDITORÍA DE CÁLCULO DE EVENTOS

### Detectores Actuales en el Sistema

**3 detectores principales identificados:**

#### A) `eventDetector.ts` (Detector Base - Generador Informes)

**Archivo:** `backend/src/services/eventDetector.ts` (líneas 1-1880)

**Tipos de eventos:**
```typescript
export type TipoEvento =
    | 'INCLINACION_LATERAL_EXCESIVA'      // roll > 20° (tipo_vuelco)
    | 'CURVA_ALTA_VELOCIDAD'              // ay > 0.3g, roll < 20°
    | 'MANIOBRA_LATERAL_BRUSCA'          // roll_rate > 15°/s
    | 'IMPACTO_O_BACHE'                  // az > 1300 mg
    | 'PENDIENTE_O_CABECEO_BRUSCO'       // pitch > 12°
    | 'CARGA_DINAMICA_ELEVADA'           // accmag > 1300 mg
    | 'RIESGO_VUELCO_GENERAL';           // SI < 0.50
```

**Método:**
1. Filtrar mediciones donde `SI < 0.50`
2. Encontrar regiones contiguas de SI bajo
3. Detectar mínimos locales (prominence + distance)
4. Clasificar cada mínimo por tipo según valores sensor
5. Calcular severidad desde SI normalizado

**Umbrales:**
```typescript
const UMBRALES = {
    EVENTO_MAXIMO: 0.50,
    GRAVE: 0.20,
    MODERADA: 0.35,
    LEVE: 0.50
};
```

#### B) `EventDetectorWithGPS.ts` (Detector con Correlación GPS)

**Archivo:** `backend/src/services/EventDetectorWithGPS.ts` (líneas 1-279)

**Mejoras sobre detector base:**
- ✅ Correlaciona estabilidad + GPS (coordenadas reales)
- ✅ Calcula dirección de giro (derecha/izquierda/frontal/recto)
- ✅ Guarda métricas adicionales (lateral_accel, angular_velocity)
- ✅ Separa frenadas y aceleraciones por umbral ay

**Tipos adicionales:**
```typescript
'VUELCO_INMINENTE'     // si < 0.10 && (roll > 10° || gx > 30°/s)
'DERIVA_PELIGROSA'     // gx > 45°/s
'FRENADA_BRUSCA'       // ay < -3.0 m/s²
'FRENADA_SEVERA'       // ay < -5.0 m/s²
'ACELERACION_FUERTE'   // ay > 3.0 m/s²
'ACELERACION_SEVERA'   // ay > 5.0 m/s²
'RIESGO_VUELCO'        // si < 0.30
'ZONA_INESTABLE'       // gz > 1000°/s
```

#### C) `AdvancedEventDetector.ts` (Detector con Multi-Criterio)

**Archivo:** `backend/src/services/AdvancedEventDetector.ts` (líneas 1-515)

**Filosofía:** Detección basada en **confianza calculada** (0-1) y múltiples condiciones simultáneas.

**Ejemplo: Vuelco Inminente** (líneas 56-110)

```typescript
detectVuelcoInminente(metrics, speedKmh, location) {
    const conditions = [
        { name: 'LTR real > 0.80', met: Math.abs(ltrReal) > 0.80 },
        { name: 'Roll > 15°', met: Math.abs(rollAngle) > 15 },
        { name: 'Velocidad > 40 km/h', met: speedKmh > 40 },
        { name: 'Suspensión asimétrica > 70%', met: asymmetry > 0.70 },
        { name: 'Riesgo vuelco > 0.75', met: rolloverRisk > 0.75 }
    ];
    
    // Requiere 3/5 condiciones
    if (conditionsMet.length < 3) return null;
    
    // Confianza = condiciones cumplidas / total
    const confidence = conditionsMet.length / 5;
    
    // Severidad escala con condiciones
    const severity = conditionsMet.length >= 4 ? 'critico' : 'grave';
    
    return {
        type: 'vuelco_inminente',
        severity,
        confidence,
        conditions: conditionsMet.map(c => c.name),
        recommendation: 'REDUCIR VELOCIDAD INMEDIATAMENTE',
        priority: 5
    };
}
```

**Otros eventos avanzados:**
- `transferencia_carga_critica`: Load transfer > 60%, asimetría > 50%, LTR > 65%
- `suspension_asimetrica`: Asimetría > 70% (posible fallo mecánico)
- `rebote_severo`: az > 1.5g, giroscopio alto (bache/impacto)
- `deriva_controlada`: Yaw rate > 30°/s, SI bajo vs alto determina peligrosidad
- `frenada_emergencia`: ay < -0.7g
- `aceleracion_brusca`: ay > 0.6g

**Ventajas:**
- ✅ Prevención de falsos positivos (múltiples condiciones)
- ✅ Confianza cuantificable
- ✅ Recomendaciones accionables
- ✅ Deduplicación automática (ventana temporal)
- ✅ Priorización por severidad

### ✅ Conclusión: ¿Cómo se Detecta Cada Tipo?

#### Curva Peligrosa

**Método actual:** Combinación de múltiples señales

```typescript
// Criterios:
// 1. ay (aceleración lateral) > 0.3g
// 2. roll < 20° (no es vuelco)
// 3. roll_rate < 10°/s (no es maniobra brusca)
// 4. SI < 0.50 (inestabilidad)
// 5. Dirección: ax > 0 → derecha, ax < 0 → izquierda

// Severidad: basada en SI
if (si <= 0.20) severidad = 'GRAVE';
else if (si <= 0.35) severidad = 'MODERADA';
else severidad = 'LEVE';

// Tipo enriquecido:
tipo = 'CURVA_ALTA_VELOCIDAD,RIESGO_VUELCO';
turnDirection = ax > 0 ? 'derecha' : 'izquierda';
```

**Variables usadas:**
- ✅ `ay` (aceleración lateral)
- ✅ `roll` (inclinación)
- ✅ `roll_rate` (derivada de roll, calculada como `gy`)
- ✅ `ax` (dirección del giro)
- ✅ `si` (estabilidad)
- ⚠️ `speed` (si disponible, determina "alta velocidad")

**Ventanas temporales:**
- Detección frame a frame (100ms = 10Hz)
- Agrupación por regiones contiguas (mínimos locales)
- Merge si < 5 segundos entre eventos del mismo tipo

**Inicio/fin evento:**
- Inicio: SI cruza por debajo de 0.50
- Fin: SI vuelve por encima de 0.50
- Punto crítico: Mínimo local del SI en la región

#### Frenada Brusca

**Método actual:**

```typescript
// Criterio simple:
if (ay < -3.0) {  // Desaceleración > 3.0 m/s² (≈ 0.3g)
    const severidad = ay < -5.0 ? 'SEVERA' : 'BRUSCA';
    tipo = `FRENADA_${severidad}`;
}

// Detector avanzado (frenada emergencia):
if (ay < -0.7g) {  // Desaceleración > 0.7g
    tipo = 'frenada_emergencia';
    confidence = Math.min(Math.abs(ay) / 1.2, 1.0);
}
```

**Variables usadas:**
- ✅ `ay` (aceleración longitudinal, negativa = frenada)
- ⚠️ `speed` (cambio de velocidad si disponible)
- ⚠️ `pitch` (cabeceo por frenada, poco usado)

**Mejora detectada:** Detector avanzado también verifica cambio de velocidad:
```typescript
if (prevSpeedKmh !== undefined) {
    deltaV = prevSpeedKmh - speedKmh;
    if (deltaV > 20) {
        conditions.push(`ΔV: -${deltaV.toFixed(1)} km/h`);
    }
}
```

#### Aceleración Brusca

**Método actual:**

```typescript
// Simple:
if (ay > 3.0) {  // Aceleración > 3.0 m/s² (≈ 0.3g)
    const severidad = ay > 5.0 ? 'SEVERA' : 'FUERTE';
    tipo = `ACELERACION_${severidad}`;
}

// Avanzado:
if (ay > 0.6g) {
    tipo = 'aceleracion_brusca';
    severity = ay > 0.8 ? 'moderado' : 'leve';
}
```

**Variables usadas:**
- ✅ `ay` (aceleración longitudinal, positiva = aceleración)

#### Vuelco Inminente

**Método avanzado (5 condiciones):**

```typescript
const conditions = [
    { name: 'LTR real > 0.80', met: Math.abs(ltrReal) > 0.80 },
    { name: 'Roll > 15°', met: Math.abs(rollAngle) > 15 },
    { name: 'Velocidad > 40 km/h', met: speedKmh > 40 },
    { name: 'Suspensión asimétrica > 70%', met: asymmetry > 0.70 },
    { name: 'Riesgo vuelco > 0.75', met: rolloverRisk > 0.75 }
];

// Requiere 3/5 condiciones cumplidas
```

**Variables usadas:**
- ✅ `roll` (inclinación lateral)
- ✅ `ltrReal` (load transfer ratio, calculado)
- ✅ `rolloverRisk` (métrica compuesta)
- ✅ `loadDistribution.asymmetry` (distribución de carga)
- ✅ `speed` (velocidad GPS)

#### Otros Eventos

**Impacto/Bache:**
```typescript
// az (aceleración vertical) > 1.5g o aceleración total > 2.0g
if (Math.abs(verticalAccG) > 1.5 || totalAccG > 2.0) {
    tipo = 'rebote_severo';
}
```

**Deriva/Zona Inestable:**
```typescript
// gz (velocidad angular yaw) > 1000°/s
if (Math.abs(gz) > 1000) {
    tipo = 'ZONA_INESTABLE';
}

// Deriva controlada vs peligrosa
if (yawRate > 30 && siImproved < 0.85) {
    tipo = 'curva_peligrosa';  // Deriva peligrosa
}
```

---

## 5️⃣ SEÑALES DISPONIBLES Y EVENTOS POSIBLES

### Señales Disponibles en Logs (Hardware Actual)

**Firmware Doback - 19 campos** (del `FLUJO_DATOS_FIRMWARE_APP.md`):

| Campo | Tipo | Rango | Frecuencia | Uso Actual |
|-------|------|-------|------------|------------|
| `ax` | Float | ±20 m/s² | 10 Hz | ✅ **90%** (dirección, curvas) |
| `ay` | Float | ±20 m/s² | 10 Hz | ✅ **95%** (frenadas, aceleraciones) |
| `az` | Float | ±20 m/s² | 10 Hz | ⚠️ **30%** (impactos básicos) |
| `gx` | Float | ±2000°/s | 10 Hz | ⚠️ **70%** (deriva, roll rate) |
| `gy` | Float | ±2000°/s | 10 Hz | ✅ **85%** (maniobras, pitch rate) |
| `gz` | Float | ±2000°/s | 10 Hz | ⚠️ **70%** (yaw, inestabilidad) |
| `roll` | Float | ±180° | 10 Hz | ✅ **100%** (vuelco, LEDs) |
| `pitch` | Float | ±180° | 10 Hz | ⚠️ **40%** (pendientes) |
| `yaw` | Float | 0-360° | 10 Hz | ⚠️ **30%** (orientación) |
| `si` | Float | 0-1 | 10 Hz | ✅ **100%** (severidad) |
| `accmag` | Float | mg | 10 Hz | ✅ **85%** (magnitud aceleración) |
| `timeantwifi` | Int | μs | 10 Hz | ❌ **5%** (diagnóstico) |
| `microsds` | Int | μs | 10 Hz | ❌ **5%** (diagnóstico) |
| `usciclo1-5` | Int | μs | 10 Hz | ❌ **0%** (interno firmware) |
| `k3` | Float | - | 10 Hz | ❌ **10%** (interno) |

**Datos GPS correlacionados:**
- ✅ `latitude`, `longitude` (coordenadas)
- ✅ `speed` (velocidad GPS)
- ✅ `satellites` (número de satélites)
- ✅ `hdop` (precisión horizontal)
- ✅ `altitude` (altitud)

**Datos contextuales (calculados):**
- ✅ `rotativoState` (sirena/luces)
- ✅ `keyType` (estado operacional: parque, taller, calle, emergencia)
- ⚠️ `weather` (condiciones climáticas, si disponible)

### Eventos Posibles SIN Hardware Extra

#### ✅ Ya Implementados (uso parcial):

1. **Curva peligrosa** (ay, roll, si) - ✅ Implementado
2. **Frenada brusca** (ay negativo) - ✅ Implementado
3. **Aceleración fuerte** (ay positivo) - ✅ Implementado
4. **Vuelco inminente** (roll, si, multi-criterio) - ✅ Implementado
5. **Deriva peligrosa** (gx, gz) - ✅ Implementado
6. **Zona inestable** (gz alto) - ✅ Implementado

#### ⚠️ Parcialmente Implementados (mejorable):

7. **Impacto/Bache** (az vertical) - ⚠️ Básico
   - **Mejora posible:** Clasificar por intensidad, detectar patrón de badenes
   
8. **Pendiente pronunciada** (pitch) - ⚠️ Básico
   - **Mejora posible:** Distinguir subida/bajada, detectar cambio súbito
   
9. **Cabeceo por frenada** (pitch + ay) - ⚠️ Raro
   - **Mejora posible:** Correlacionar pitch con ay para validar frenada

#### ❌ NO Implementados (factibles con sensores actuales):

10. **Balanceo excesivo** (roll oscilante + frecuencia)
    - **Cálculo:** FFT de roll para detectar oscilaciones periódicas
    - **Uso:** Detectar suspensión dañada, carga mal distribuida
    
11. **Rotonda agresiva** (gz + ax + velocidad constante)
    - **Criterio:** Giro prolongado (gz > 30°/s) + velocidad alta
    - **Uso:** Comparar con rotondas normales
    
12. **Cambio de carril brusco** (ax puntual + yaw)
    - **Criterio:** Spike de ax + cambio yaw < 2s
    - **Uso:** Evaluar estilo de conducción
    
13. **Viraje en U agresivo** (yaw > 150° en < 5s + roll)
    - **Criterio:** Cambio de orientación grande + roll alto
    
14. **Salto/Peralte** (az + pitch simultáneos)
    - **Criterio:** az > 1.5g + pitch > 10° en ventana < 1s
    
15. **Zig-zag** (ax oscilante + frecuencia)
    - **Criterio:** Cambios de signo de ax con frecuencia 0.5-2 Hz
    
16. **Aceleración en curva** (ay + ax simultáneos altos)
    - **Criterio:** |ay| > 3 m/s² AND |ax| > 5 m/s²
    - **Uso:** Maniobra de alto riesgo en emergencias
    
17. **Frenada en curva** (ay negativo + ax alto)
    - **Criterio:** ay < -3 m/s² AND |ax| > 5 m/s²
    - **Uso:** Muy peligroso, riesgo vuelco

18. **Arranque progresivo vs arranque brusco** (ay inicial + duración)
    - **Criterio:** Comparar ay durante primeros 3 segundos de movimiento
    
19. **Parada suave vs parada brusca** (ay final + duración)
    - **Criterio:** Comparar ay durante últimos 3 segundos antes de parada

20. **Conducción errática** (variabilidad de speed, ax, ay)
    - **Criterio:** Desviación estándar alta en ventana de 60s
    
21. **Transferencia de carga dinámica** (roll_rate = gy)
    - **Criterio:** gy > 20°/s (velocidad angular de roll alta)
    - **Uso:** Detectar maniobras que generan transferencia lateral
    
22. **Suspensión asimétrica** (roll estático alto + az bajo)
    - **Criterio:** roll > 5° cuando speed < 5 km/h
    - **Uso:** Diagnóstico mecánico (suspensión, neumáticos)

### Eventos Que Requieren Datos Externos

**Requieren mapa/contexto de vía:**
- Velocidad excesiva en zona escolar (límite externo)
- Aproximación a cruce peligroso (base de datos)
- Curva conocida peligrosa (histórico)
- Paso por zona de baches recurrentes (crowdsourcing)

**Requieren hardware adicional:**
- ABS activado (señal CAN, si existe conexión)
- ESP activado (señal CAN)
- Presión de frenos (sensor adicional)
- Carga del vehículo (sensor de peso)

---

## 6️⃣ PROPUESTA DE EVOLUCIÓN SIN ROMPER COMPATIBILIDAD

### Filosofía: Ajuste Contextual sobre Sistema Actual

**Mantener:**
- ✅ Severidad baseline por SI (paso 1)
- ✅ Tipificación por reglas (paso 2)
- ✅ Estructura de BD existente
- ✅ APIs actuales

**Añadir:**
- ✅ Paso 2.5: **Ajuste Contextual** (sube/baja severidad)
- ✅ Nuevos campos opcionales en `details` (JSON)
- ✅ Nuevas métricas calculadas

### Propuesta Técnica: Sistema de 3 Pasos

#### Paso 1: Severidad Baseline (Actual)

```typescript
// backend/src/utils/severity.ts (SIN CAMBIOS)
baseSeverity = classifySeverityFromSI(si);
// GRAVE (si ≤ 0.20) | MODERADA (0.20-0.35) | LEVE (0.35-0.50)
```

#### Paso 2: Tipo de Evento (Actual + Ampliado)

```typescript
// backend/src/services/EventDetectorWithGPS.ts (COMPATIBLE)
const tipos: string[] = [];

// Tipos actuales (mantener)
if (si < 0.10 && roll > 10) tipos.push('VUELCO_INMINENTE');
if (Math.abs(gx) > 45) tipos.push('DERIVA_PELIGROSA');
if (ay < -3.0) tipos.push('FRENADA_BRUSCA');
// ... etc

// ✅ NUEVOS tipos (añadir)
if (esRotondaAgresiva(gz, ax, speed)) tipos.push('ROTONDA_AGRESIVA');
if (esBalanceoExcesivo(rollHistory)) tipos.push('BALANCEO_EXCESIVO');
if (esAceleracionEnCurva(ay, ax)) tipos.push('ACELERACION_EN_CURVA');
```

#### Paso 2.5: Ajuste Contextual (NUEVO)

```typescript
// ✅ NUEVA FUNCIÓN: backend/src/utils/contextualSeverityAdjuster.ts

interface ContextualFactors {
    // Dinámicos
    velocidad?: number;           // km/h
    tipoVehiculo?: 'ligero' | 'pesado' | 'articulado';
    pesoEstimado?: number;        // kg
    modoEmergencia?: boolean;     // rotativos encendidos
    
    // Ambientales
    condicionesVia?: 'seca' | 'mojada' | 'nieve' | 'hielo';
    visibilidad?: 'dia' | 'noche' | 'niebla';
    tipoVia?: 'urbano' | 'interurbano' | 'autopista';
    
    // Específicos del evento
    duracionEvento?: number;      // ms
    eventosSimilaresCercanos?: number;  // eventos previos en 10s
    ubicacionCritica?: boolean;   // cerca de zona sensible
}

export function adjustSeverityWithContext(
    baseSeverity: Severity,
    eventType: string,
    factors: ContextualFactors
): {
    adjustedSeverity: Severity;
    adjustmentReasons: string[];
    confidence: number;
} {
    const reasons: string[] = [];
    let adjustment = 0;  // -1 = bajar, +1 = subir
    let confidence = 0.8;  // Confianza base
    
    // REGLA 1: Velocidad alta aumenta gravedad
    if (factors.velocidad && factors.velocidad > 80) {
        adjustment += 1;
        reasons.push(`Velocidad alta (${factors.velocidad} km/h)`);
        confidence += 0.1;
    }
    
    // REGLA 2: Vehículo pesado aumenta gravedad
    if (factors.tipoVehiculo === 'pesado' || factors.tipoVehiculo === 'articulado') {
        if (eventType.includes('CURVA') || eventType.includes('VUELCO')) {
            adjustment += 1;
            reasons.push('Vehículo pesado en maniobra lateral');
            confidence += 0.1;
        }
    }
    
    // REGLA 3: Modo emergencia con rotativos aumenta contexto
    if (factors.modoEmergencia) {
        reasons.push('Modo emergencia activo');
        // NO aumenta severidad, pero añade contexto importante
    }
    
    // REGLA 4: Condiciones adversas aumentan gravedad
    if (factors.condicionesVia === 'mojada' || factors.condicionesVia === 'nieve') {
        adjustment += 1;
        reasons.push(`Vía ${factors.condicionesVia}`);
        confidence += 0.15;
    }
    
    // REGLA 5: Noche/niebla aumenta riesgo
    if (factors.visibilidad === 'noche' || factors.visibilidad === 'niebla') {
        adjustment += 1;
        reasons.push(`Visibilidad reducida (${factors.visibilidad})`);
    }
    
    // REGLA 6: Eventos repetidos indican zona peligrosa
    if (factors.eventosSimilaresCercanos && factors.eventosSimilaresCercanos > 3) {
        adjustment += 1;
        reasons.push(`Múltiples eventos en zona (${factors.eventosSimilaresCercanos})`);
    }
    
    // REGLA 7: Duración prolongada aumenta gravedad
    if (factors.duracionEvento && factors.duracionEvento > 5000) {
        adjustment += 1;
        reasons.push(`Evento prolongado (${(factors.duracionEvento / 1000).toFixed(1)}s)`);
    }
    
    // REGLA 8: Ubicación crítica (zona sensible)
    if (factors.ubicacionCritica) {
        adjustment += 1;
        reasons.push('Cerca de zona sensible');
    }
    
    // Aplicar ajuste
    let adjustedSeverity = baseSeverity;
    
    if (adjustment >= 2) {
        // Subir nivel de severidad
        if (baseSeverity === Severity.LEVE) {
            adjustedSeverity = Severity.MODERADA;
        } else if (baseSeverity === Severity.MODERADA) {
            adjustedSeverity = Severity.GRAVE;
        }
        // Si ya es GRAVE, mantener GRAVE (no hay nivel superior)
    }
    
    return {
        adjustedSeverity,
        adjustmentReasons: reasons,
        confidence: Math.min(confidence, 1.0)
    };
}
```

**Ejemplo de uso:**

```typescript
// En EventDetectorWithGPS.ts (o equivalente)
const baseSeverity = classifySeverityFromSI(si);  // "MODERADA"

const factors: ContextualFactors = {
    velocidad: 95,                    // Alta velocidad
    tipoVehiculo: 'pesado',           // Camión/ambulancia
    condicionesVia: 'mojada',         // Lloviendo
    visibilidad: 'noche',             // De noche
    modoEmergencia: rotativoState > 0 // Con sirena
};

const { adjustedSeverity, adjustmentReasons, confidence } = 
    adjustSeverityWithContext(baseSeverity, 'CURVA_ALTA_VELOCIDAD', factors);

// adjustedSeverity = "GRAVE" (subido desde MODERADA)
// adjustmentReasons = [
//   "Velocidad alta (95 km/h)",
//   "Vehículo pesado en maniobra lateral",
//   "Vía mojada",
//   "Visibilidad reducida (noche)"
// ]
// confidence = 1.0
```

#### Paso 3: Guardar en BD (Compatible)

```typescript
// stability_events (tabla existente)
await prisma.stability_events.create({
    data: {
        session_id: sessionId,
        timestamp,
        type: tipos.join(','),
        severity: baseSeverity,  // ✅ Mantener severidad base
        turn_direction,
        lateral_accel: ax,
        // ... otros campos existentes ...
        
        details: {
            // ✅ Campos actuales (mantener)
            si, ax, ay, az, gx, gy, gz, roll, pitch, yaw, accmag,
            
            // ✅ NUEVOS campos en details (JSON)
            context: {
                baseSeverity,              // Severidad original
                adjustedSeverity,          // Severidad ajustada
                adjustmentReasons,         // Por qué se ajustó
                confidence,                // Confianza del ajuste
                factors: {
                    velocidad,
                    tipoVehiculo,
                    modoEmergencia,
                    // ... otros factores ...
                }
            }
        }
    }
});
```

### Contratos de API Actualizados

#### GET /api/stability-events

**Response actual (mantener):**
```json
{
  "id": "abc123",
  "type": "CURVA_ALTA_VELOCIDAD",
  "severity": "MODERADA",
  "turnDirection": "derecha",
  "details": {
    "si": 0.28,
    "ax": 8.5
  }
}
```

**Response ampliado (compatible):**
```json
{
  "id": "abc123",
  "type": "CURVA_ALTA_VELOCIDAD,RIESGO_VUELCO",
  "severity": "MODERADA",
  "turnDirection": "derecha",
  "details": {
    // ✅ Campos actuales (mantener)
    "si": 0.28,
    "ax": 8.5,
    "ay": 2.1,
    "roll": 12.3,
    
    // ✅ NUEVO: Contexto (opcional)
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

### Frontend: Mostrar Severidad Ajustada (Opcional)

```tsx
// frontend/src/components/EventCard.tsx (ejemplo)
interface EventCardProps {
    event: StabilityEvent;
}

export const EventCard: React.FC<EventCardProps> = ({ event }) => {
    const baseSeverity = event.severity;  // "MODERADA"
    const context = event.details?.context;
    const adjustedSeverity = context?.adjustedSeverity || baseSeverity;
    
    return (
        <Card>
            <Typography>Tipo: {event.type}</Typography>
            
            {/* Severidad base */}
            <Chip 
                label={`Severidad: ${baseSeverity}`} 
                color={getSeverityColor(baseSeverity)}
            />
            
            {/* ✅ NUEVO: Severidad ajustada (si existe) */}
            {context && context.adjustedSeverity !== baseSeverity && (
                <Box>
                    <Chip 
                        label={`Ajustada: ${adjustedSeverity}`}
                        color={getSeverityColor(adjustedSeverity)}
                        icon={<WarningIcon />}
                    />
                    <Tooltip title={context.adjustmentReasons.join(', ')}>
                        <InfoIcon />
                    </Tooltip>
                </Box>
            )}
            
            {/* Dirección (ya existe) */}
            {event.turnDirection && (
                <Typography>Dirección: {event.turnDirection}</Typography>
            )}
        </Card>
    );
};
```

### Beneficios del Sistema de 3 Pasos

✅ **Compatibilidad total**:
- Código existente funciona sin cambios
- Frontend puede ignorar `context` si no lo necesita
- Severidad base siempre disponible

✅ **Mejora progresiva**:
- Añadir factores contextuales según disponibilidad
- Empezar con factores simples (velocidad, tipo vehículo)
- Expandir con tiempo (clima, ubicación, histórico)

✅ **Explicabilidad**:
- Cada ajuste tiene razones claras
- Confianza cuantificable
- Auditoría completa

✅ **Flexibilidad**:
- Reglas de ajuste configurables
- Pesos ajustables por tipo de evento
- A/B testing posible (base vs ajustado)

---

## 7️⃣ RESUMEN Y RECOMENDACIONES FINALES

### ✅ Confirmaciones

1. **SI**: Bajo = grave ✅ (0.0 = muy malo, 1.0 = muy bueno)
2. **Clasificación 2 pasos**: Funciona correctamente ✅
3. **Conductores**: NO en producción ✅, SÍ factible en formación ✅
4. **Dirección**: Implementado en BD ✅, pero **poco usado en frontend** ⚠️
5. **Roll/Pitch**: Disponibles ✅, roll usado 100%, pitch solo 40% ⚠️

### ⚠️ Oportunidades Detectadas

1. **Aprovechamiento de campos**:
   - `pitch`: Solo 40% uso → Detectar pendientes, subidas/bajadas
   - `az`: Solo 30% uso → Clasificar baches por intensidad
   - `turnDirection`: Calculado pero poco visible → Mejorar UI/narrativas

2. **Eventos nuevos factibles**:
   - 16 tipos adicionales posibles sin hardware extra
   - Solo requieren análisis avanzado de señales existentes

3. **Ajuste contextual**:
   - Velocidad, tipo vehículo, condiciones vía
   - Mejora precisión sin romper sistema actual

### 🎯 Recomendaciones Prioritarias

#### Corto Plazo (1-2 sprints)

**1. Completar uso de `turnDirection` en frontend** ⭐⭐⭐
- Añadir flechas direccionales en narrativas
- Filtros por dirección en análisis de puntos negros
- Comparadores "eventos derecha vs izquierda"

**2. Mejorar detección de pendientes con `pitch`** ⭐⭐
- Detectar subida vs bajada
- Combinar con `ay` para validar frenadas en pendiente
- Alertas de "frenada en bajada pronunciada"

**3. Clasificar baches por intensidad con `az`** ⭐⭐
- "Bache leve" (1.5-2.0g) vs "Bache severo" (>2.5g)
- Mapa de calidad de ruta
- Histórico de zonas con baches recurrentes

#### Medio Plazo (3-6 sprints)

**4. Implementar ajuste contextual (Sistema de 3 pasos)** ⭐⭐⭐
- Empezar con factores simples: velocidad, tipo vehículo
- Añadir rotativo/emergencia (ya disponible)
- Expandir con clima y ubicación

**5. Detectar eventos compuestos** ⭐⭐
- Aceleración en curva (ay + ax simultáneos)
- Frenada en curva (peligrosísimo)
- Balanceo excesivo (roll oscilante)
- Conducción errática (variabilidad alta)

**6. Modo formación con perfiles conductores** ⭐⭐⭐
- Metadata de sesión (no identidad)
- Comparadores pedagógicos
- Evaluación de progreso

#### Largo Plazo (6+ sprints)

**7. Machine Learning para detección avanzada** ⭐
- Entrenar modelo con eventos etiquetados
- Features: todas las señales + derivadas
- Explainability obligatoria (SHAP values)

**8. Integración de datos externos** ⭐⭐
- Límites de velocidad (mapa)
- Tipo de vía (urbano/interurbano)
- Condiciones climáticas (API)

**9. Crowdsourcing de zonas peligrosas** ⭐
- Detección automática de "puntos negros nuevos"
- Validación cruzada entre vehículos
- Alertas preventivas

### 📊 Métricas de Éxito

**Antes (actual):**
- Uso de campos firmware: 52%
- Eventos detectados: 6-8 tipos
- Narrativas: Genéricas

**Objetivo (corto plazo):**
- Uso de campos firmware: 78% (+26%)
- Eventos detectados: 12-15 tipos
- Narrativas: Con dirección y contexto

**Objetivo (medio plazo):**
- Uso de campos firmware: 90% (+38%)
- Eventos detectados: 20+ tipos
- Ajuste contextual: 85% eventos
- Falsos positivos: -30%

---

## 📚 ANEXOS

### A) Archivos Clave Analizados

**Backend:**
- `backend/src/utils/severity.ts` (clasificación)
- `backend/src/services/EventDetectorWithGPS.ts` (detección con GPS)
- `backend/src/services/AdvancedEventDetector.ts` (multi-criterio)
- `backend/src/services/eventDetector.ts` (base)
- `backend/prisma/schema.prisma` (modelo BD)

**Frontend:**
- `frontend/src/components/debug/StabilometreHUD.tsx` (visualización)
- `frontend/src/contexts/FormacionContext.tsx` (formación)

**Documentación:**
- `docs/MODULOS/estabilidad/FLUJO_DATOS_FIRMWARE_APP.md`
- `docs/MODULOS/estabilidad/USO_ACTUAL_CAMPOS_FIRMWARE.md`

### B) Umbrales Confirmados

```typescript
// backend/src/utils/severity.ts
SEVERITY_THRESHOLDS = {
    GRAVE_MAX: 0.20,      // SI ≤ 20%
    MODERADA_MAX: 0.35,   // 20% < SI ≤ 35%
    LEVE_MAX: 0.50        // 35% < SI ≤ 50%
}

// backend/src/services/EventDetectorWithGPS.ts
AX_THRESHOLD = 0.5;   // m/s² para dirección lateral
AY_THRESHOLD = 2.0;   // m/s² para frenada/aceleración
FRENADA_BRUSCA = -3.0;   // m/s²
ACELERACION_FUERTE = 3.0; // m/s²

// backend/src/services/AdvancedEventDetector.ts
VUELCO_LTR = 0.80;           // Load Transfer Ratio
VUELCO_ROLL = 15;            // grados
VUELCO_SPEED = 40;           // km/h
VUELCO_ASYMMETRY = 0.70;     // 70% asimetría
```

### C) Esquema de Datos Ampliado

```typescript
// Propuesta de actualización (compatible)
interface StabilityEventEnriched extends StabilityEvent {
    // ✅ Campos actuales (mantener)
    id: string;
    sessionId: string;
    timestamp: Date;
    type: string;
    severity: 'GRAVE' | 'MODERADA' | 'LEVE';
    si: number;
    lat: number;
    lon: number;
    speed: number;
    turnDirection?: 'derecha' | 'izquierda' | 'frontal' | 'recto';
    lateralAccel?: number;
    longitudinalAccel?: number;
    verticalAccel?: number;
    angularVelocity?: number;
    
    // ✅ NUEVOS campos (opcional en details JSON)
    details?: {
        // Valores sensores (actual)
        ax, ay, az, gx, gy, gz, roll, pitch, yaw, si, accmag;
        
        // ✅ NUEVO: Contexto
        context?: {
            baseSeverity: string;
            adjustedSeverity: string;
            adjustmentReasons: string[];
            confidence: number;
            factors: ContextualFactors;
        };
        
        // ✅ NUEVO: Métricas derivadas
        metrics?: {
            rollRate?: number;        // gy (velocidad angular roll)
            pitchRate?: number;       // gx (velocidad angular pitch)
            yawRate?: number;         // gz (velocidad angular yaw)
            totalAcceleration?: number; // sqrt(ax² + ay² + az²)
            lateralForce?: number;    // ax * mass (si disponible)
        };
        
        // ✅ NUEVO: Detección avanzada
        advanced?: {
            eventSubtype?: string;    // 'curva_cerrada' | 'curva_abierta' | ...
            dangerLevel?: number;     // 0-10
            recommendations?: string[];
            similarEventsNearby?: number;
            historicalSeverity?: string;  // Severidad histórica en esta ubicación
        };
    };
}
```

---

**FIN DEL INFORME**

---

## 📞 PRÓXIMOS PASOS

1. ✅ Revisar este informe con el equipo
2. ✅ Priorizar recomendaciones según roadmap
3. ✅ Crear tickets en backlog con estimaciones
4. ✅ Diseñar prototipos de UI para dirección/contexto
5. ✅ Planificar implementación incremental

**Contacto:** Para dudas o ampliaciones, revisar el código fuente referenciado o consultar documentación técnica en `docs/MODULOS/estabilidad/`.
