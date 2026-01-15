# Auditoría Completa: Estado Actual de DobackSoft

**Fecha de auditoría:** 2025-01-XX  
**Objetivo:** Documentar con precisión el estado actual del sistema antes de implementar mejoras basadas en las 3 aplicaciones externas.

---

## RESUMEN EJECUTIVO

### Hallazgos Principales

1. **Múltiples detectores activos:**
   - `EventDetectorWithGPS` (canónico) usado en `/api/generate-events/session/:id`
   - `generateStabilityEventsForSession` (legacy) usado en `/api/generate-events`
   - **25+ tipos de eventos diferentes** entre todos los detectores

2. **Discrepancia crítica en dirección de giro:**
   - Firmware: `ax > 0` = inclinación hacia DERECHA (riesgo vuelco DERECHA)
   - DobackSoft: `ax > 0` = giro a DERECHA
   - **Necesita verificación con datos reales**

3. **Inconsistencia de unidades:**
   - Migración backfill usa mg (50, 200)
   - Código actual usa m/s² (0.5, 2.0)
   - **Necesita unificación**

4. **Funcionalidades faltantes:**
   - ❌ SIF (Índice de Estabilidad Frontal)
   - ❌ Parámetros físicos del firmware (coeff, alpha, alphav, k1-k4)
   - ❌ Clasificación descriptiva de eventos (6 tipos del GENERADOR INFORMES)
   - ❌ Generación de Word (.docx)
   - ❌ Gráficas completas (roll/pitch, yaw rate)
   - ❌ Validación de accmag

5. **Reportes incompletos:**
   - Solo PDF (no Word)
   - Solo gráfica velocidad/SI (faltan SI vs tiempo, roll/pitch, yaw rate)
   - No hay análisis descriptivo ni recomendaciones

### Priorización de Acciones

**Alta Prioridad (1 semana):**
1. Verificar dirección de giro con datos reales
2. Unificar detectores
3. Corregir unidades en migración

**Media Prioridad (2 semanas):**
4. Añadir SIF
5. Añadir clasificación descriptiva
6. Añadir generación Word
7. Almacenar parámetros físicos

**Baja Prioridad (1 semana):**
8. Validación accmag
9. Gráficas mejoradas
10. Media móvil gy

---

## 1. ARQUITECTURA DE DETECCIÓN DE EVENTOS

### 1.1 Detectores Disponibles

DobackSoft tiene **múltiples detectores de eventos** implementados:

#### 1. EventDetectorWithGPS (CANÓNICO)

**Archivo:** `backend/src/services/EventDetectorWithGPS.ts`

**Estado:** ✅ **DETECTOR CANÓNICO** según `EventDetectorFactory`

**Características:**
- Correlaciona estabilidad + GPS + CAN
- Usa `validateAndNormalizeSI()` para validar SI
- Usa `classifySeverityFromSI()` para severidad
- Calcula `turnDirection` con `calcularDireccionManiobra()`
- Usa `upsert` con constraint único para prevenir duplicados
- Guarda campos: `turn_direction`, `lateral_accel`, `longitudinal_accel`, `vertical_accel`, `angular_velocity`

**Tipos de eventos detectados:**
- `VUELCO_INMINENTE`: SI < 0.10 y (|roll| > 10° o |gx| > 30°/s)
- `DERIVA_PELIGROSA`: |gx| > 45°/s
- `FRENADA_BRUSCA` / `FRENADA_SEVERA`: ay < -3.0 m/s² (severa si ay < -5.0)
- `ACELERACION_FUERTE` / `ACELERACION_SEVERA`: ay > 3.0 m/s² (severa si ay > 5.0)
- `MANIOBRA_BRUSCA`: |ay| > 300 (fallback para valores en mg)
- `RIESGO_VUELCO`: SI < 0.30
- `ZONA_INESTABLE`: |gz| > 1000
- `ESTABILIDAD_BAJA`: Default si no cumple ninguna condición

**Umbrales:**
- SI < 0.50 → Se genera evento
- SI < 0.20 → GRAVE
- 0.20 ≤ SI < 0.35 → MODERADA
- 0.35 ≤ SI < 0.50 → LEVE

**Método principal:**
```typescript
async detectarYGuardarEventos(sessionId: string): Promise<{ total: number; guardados: number }>
```

#### 2. eventDetector.ts (LEGACY/HÍBRIDO)

**Archivo:** `backend/src/services/eventDetector.ts`

**Estado:** ⚠️ **LEGACY** pero aún se usa en algunos lugares

**Características:**
- Sistema híbrido: Lógica del Generador de Informes + Datos DobackSoft
- Detecta regiones contiguas (como GENERADOR INFORMES)
- Encuentra mínimos locales
- Clasifica severidad con duración
- Diagnostica tipo de vuelco

**Tipos de eventos detectados:**
- `INCLINACION_LATERAL_EXCESIVA`: roll > 20°
- `CURVA_ALTA_VELOCIDAD`: ay > 0.3g, roll < 20°, roll_rate < 10°/s
- `MANIOBRA_LATERAL_BRUSCA`: roll_rate > 15°/s, roll < 10°
- `IMPACTO_O_BACHE`: az > 1300 mg
- `PENDIENTE_O_CABECEO_BRUSCO`: pitch > 12°
- `CARGA_DINAMICA_ELEVADA`: accmag > 1300 mg
- `RIESGO_VUELCO_GENERAL`: Default

**Método principal:**
```typescript
async function generateStabilityEventsForSession(
    sessionId: string,
    options?: { force?: boolean }
): Promise<EventoDetectado[]>
```

**Uso actual:**
- Se usa en `/api/generate-events` (generación masiva)
- Se usa en `UploadPostProcessor` después de subir archivos
- Se usa en `AutoSessionProcessor` y `BulkProcessingService`

#### 3. eventDetectorV2.ts

**Archivo:** `backend/src/services/eventDetectorV2.ts`

**Estado:** ⚠️ Versión alternativa, no es el canónico

**Características:**
- Sistema híbrido con ventanas temporales
- Detecta eventos por tipo físico
- Calcula dirección de maniobra
- Agrupa eventos por ventanas

**Tipos de eventos:**
- `MANIOBRA_BRUSCA`: |gy| alto, roll bajo
- `INCLINACION_LATERAL_EXCESIVA`: roll alto, dinámica baja
- `CURVA_VELOCIDAD_EXCESIVA`: ay alto, roll moderado
- `RIESGO_VUELCO`: Genérico

**Método principal:**
```typescript
async function detectarEventosSesionV2(sessionId: string): Promise<EventoDetectadoV2[]>
```

#### 4. AdvancedEventDetector

**Archivo:** `backend/src/services/AdvancedEventDetector.ts`

**Estado:** ⚠️ Experimental, solo se usa con feature flag `USE_ADVANCED_DETECTOR=true`

**Características:**
- Detecta múltiples tipos de eventos simultáneamente
- Calcula confianza y prioridad
- Deduplica eventos por proximidad temporal

**Tipos de eventos:**
- `VUELCO_INMINENTE`
- `TRANSFERENCIA_CARGA`
- `SUSPENSION_ASIMETRICA`
- `REBOTE_SEVERO`
- `DERIVA_CONTROLADA`
- `FRENADA_EMERGENCIA`
- `ACELERACION_BRUSCA`

#### 5. StabilityEventService

**Archivo:** `backend/src/services/StabilityEventService.ts`

**Estado:** ⚠️ Servicio alternativo

**Características:**
- Detecta tipos según reglas M3
- Usa función `detectarTipoEventoM3()`

**Tipos de eventos:**
- `VUELCO_INMINENTE`: SI < 0.10 y (roll > 10° o gx > 30°/s)
- `DERIVA_PELIGROSA`: gx > 45°/s y SI < 0.50
- `MANIOBRA_BRUSCA`: ay > 3 m/s²
- `DERIVA_LATERAL_SIGNIFICATIVA`: yaw_rate - ay/v > 0.15 rad/s
- `CAMBIO_CARGA`: Δroll > 10° y Δsi > 10% y SI < 0.50
- `RIESGO_VUELCO`: SI < 0.50 (genérico)

### 1.2 Detector Activo por Defecto

**Según `EventDetectorFactory.ts`:**
- **Detector canónico:** `EventDetectorWithGPS`
- **Factory:** `EventDetectorFactory.createDetector()` devuelve `EventDetectorWithGPS` por defecto
- **Ruta `/api/generate-events/session/:id`:** Usa `eventDetector.detectarYGuardarEventos()` que es `EventDetectorWithGPS`
- **Ruta `/api/generate-events`:** Usa `generateStabilityEventsForSession()` de `eventDetector.ts` (LEGACY)

**⚠️ DISCREPANCIA ENCONTRADA:**
- Hay dos detectores diferentes usados en diferentes rutas
- `/api/generate-events/session/:id` → `EventDetectorWithGPS`
- `/api/generate-events` → `generateStabilityEventsForSession` (LEGACY)

### 1.3 Resumen de Tipos de Eventos

**Todos los tipos encontrados en el sistema:**

| Tipo de Evento | Detector(es) | Condición |
|----------------|--------------|-----------|
| `VUELCO_INMINENTE` | EventDetectorWithGPS, StabilityEventService | SI < 0.10 y (|roll| > 10° o |gx| > 30°/s) |
| `DERIVA_PELIGROSA` | EventDetectorWithGPS, StabilityEventService | |gx| > 45°/s |
| `FRENADA_BRUSCA` | EventDetectorWithGPS | ay < -3.0 m/s² |
| `FRENADA_SEVERA` | EventDetectorWithGPS | ay < -5.0 m/s² |
| `ACELERACION_FUERTE` | EventDetectorWithGPS | ay > 3.0 m/s² |
| `ACELERACION_SEVERA` | EventDetectorWithGPS | ay > 5.0 m/s² |
| `MANIOBRA_BRUSCA` | EventDetectorWithGPS, StabilityEventService | |ay| > 3 m/s² o |ay| > 300 (mg) |
| `RIESGO_VUELCO` | EventDetectorWithGPS, StabilityEventService | SI < 0.30 o SI < 0.50 |
| `ZONA_INESTABLE` | EventDetectorWithGPS | |gz| > 1000 |
| `ESTABILIDAD_BAJA` | EventDetectorWithGPS | Default |
| `INCLINACION_LATERAL_EXCESIVA` | eventDetector.ts | roll > 20° |
| `CURVA_ALTA_VELOCIDAD` | eventDetector.ts | ay > 0.3g, roll < 20°, roll_rate < 10°/s |
| `MANIOBRA_LATERAL_BRUSCA` | eventDetector.ts | roll_rate > 15°/s, roll < 10° |
| `IMPACTO_O_BACHE` | eventDetector.ts | az > 1300 mg |
| `PENDIENTE_O_CABECEO_BRUSCO` | eventDetector.ts | pitch > 12° |
| `CARGA_DINAMICA_ELEVADA` | eventDetector.ts | accmag > 1300 mg |
| `RIESGO_VUELCO_GENERAL` | eventDetector.ts | Default |
| `DERIVA_LATERAL_SIGNIFICATIVA` | StabilityEventService | yaw_rate - ay/v > 0.15 rad/s |
| `CAMBIO_CARGA` | StabilityEventService | Δroll > 10° y Δsi > 10% y SI < 0.50 |
| `TRANSFERENCIA_CARGA` | AdvancedEventDetector | Basado en métricas mejoradas |
| `SUSPENSION_ASIMETRICA` | AdvancedEventDetector | Basado en métricas mejoradas |
| `REBOTE_SEVERO` | AdvancedEventDetector | Basado en métricas mejoradas |
| `DERIVA_CONTROLADA` | AdvancedEventDetector | Basado en métricas mejoradas |
| `FRENADA_EMERGENCIA` | AdvancedEventDetector | Basado en métricas mejoradas |
| `ACELERACION_BRUSCA` | AdvancedEventDetector | Basado en métricas mejoradas |
| `PENDIENTE_PRONUNCIADA` | SlopeDetector | |pitch| > 12° |
| `FRENADA_BAJADA_PELIGROSA` | SlopeDetector | pitch < -8° + frenada |
| `ACELERACION_SUBIDA_EXCESIVA` | SlopeDetector | pitch > 12° + aceleración |

**Total: 25+ tipos de eventos diferentes**

---

## 2. CÁLCULO DE DIRECCIÓN DE GIRO

### 2.1 Función calcularDireccionManiobra

**Ubicación:** `backend/src/services/EventDetectorWithGPS.ts` (líneas 24-40)

**Lógica actual:**
```typescript
function calcularDireccionManiobra(ax: number, ay: number): 'derecha' | 'izquierda' | 'frontal' | 'recto' {
    const axAbs = Math.abs(ax);
    const ayAbs = Math.abs(ay);
    
    // Prioridad 1: Movimiento lateral significativo (curva)
    if (axAbs > LATERAL_ACCEL_THRESHOLDS_MS2.MIN_TURN) {  // 0.5 m/s²
        return ax > 0 ? 'derecha' : 'izquierda';
    }
    
    // Prioridad 2: Movimiento longitudinal sin lateral (frenada/aceleración)
    if (ayAbs > LATERAL_ACCEL_THRESHOLDS_MS2.MIN_FRONTAL && axAbs <= LATERAL_ACCEL_THRESHOLDS_MS2.MIN_TURN) {  // 2.0 m/s²
        return 'frontal';
    }
    
    // Sin movimiento significativo
    return 'recto';
}
```

**Umbrales (unitsConfig.ts):**
- `MIN_TURN`: 0.5 m/s² (~50 mg)
- `MIN_FRONTAL`: 2.0 m/s² (~200 mg)

### 2.2 Comparación con Firmware (cabina.txt)

**Firmware (líneas 1980, 2258):**
```cpp
// ax > 0 → LEDs izquierda→derecha (riesgo vuelco DERECHA)
} else if (SI < SIF && ax > 0) {  //***vuelco lateral******************* //del 0 al 10
    // LEDs se encienden de izquierda (LED 0) a derecha (LED 10)
    for (int i = 0; i < 10; i++) {
        if (leds_encender > i) {
            LEDStick.setLEDColor(i, colorled1, colorled2, colorled3);
        }
    }
}

// ax < 0 → LEDs derecha→izquierda (riesgo vuelco IZQUIERDA)
} else if (SI < SIF && ax < 0) {  //****************************************Vuelco lateral del 10 al 0.
    // LEDs se encienden de derecha (LED 10) a izquierda (LED 0)
    for (int i = 0; i < 10; i++) {
        if (leds_encenderC < i + 1) {
            LEDStick.setLEDColor(i, colorled1, colorled2, colorled3);
        }
    }
}
```

**Interpretación del firmware:**
- `ax > 0`: Vehículo inclinado hacia la DERECHA → Riesgo de vuelco a la DERECHA → LEDs izquierda→derecha
- `ax < 0`: Vehículo inclinado hacia la IZQUIERDA → Riesgo de vuelco a la IZQUIERDA → LEDs derecha→izquierda

**Interpretación de DobackSoft:**
- `ax > 0`: Giro a la DERECHA
- `ax < 0`: Giro a la IZQUIERDA

**⚠️ DISCREPANCIA POTENCIAL:**
- El firmware parece usar `ax` como **inclinación del vehículo** (no dirección de giro)
- DobackSoft usa `ax` como **dirección de giro**
- **Necesita verificación con datos reales**

### 2.3 Uso de roll vs ax

**En firmware:**
- `phi1 = abs(atan(ax/az))` - Ángulo de inclinación lateral
- `roll` - Calculado por integración de giroscopios con compensación de drift

**En DobackSoft:**
- Se usa `ax` directamente para calcular dirección
- `roll` se usa para detectar `VUELCO_INMINENTE` (|roll| > 10°)

**Recomendación:**
- Considerar usar `roll` en lugar de `ax` para determinar dirección
- `roll > 0` = inclinación hacia derecha (más preciso que ax)

### 2.4 Almacenamiento en BD

**Schema:**
```prisma
model stability_events {
    turn_direction String? @db.VarChar(10)  // 'derecha' | 'izquierda' | 'frontal' | 'recto'
    lateral_accel Float?                   // ax
    longitudinal_accel Float?              // ay
    vertical_accel Float?                  // az
    angular_velocity Float?                 // sqrt(gx²+gy²+gz²)
}
```

**Migración backfill:**
- `database/migrations/009_add_turn_direction_fields.sql`
- Calcula dirección basándose en `details->>'ax'`
- Umbrales: ax > 50 → 'derecha', ax < -50 → 'izquierda' (⚠️ valores en mg, no m/s²)

**⚠️ DISCREPANCIA EN MIGRACIÓN:**
- Migración usa umbrales en mg (50, 200)
- Código actual usa umbrales en m/s² (0.5, 2.0)
- **Inconsistencia de unidades**

---

## 3. VALIDACIÓN DE SI (ÍNDICE DE ESTABILIDAD)

### 3.1 Función validateAndNormalizeSI

**Archivo:** `backend/src/utils/siValidator.ts`

**Lógica:**
```typescript
export function validateAndNormalizeSI(rawSi: unknown): SIValidationResult {
    const si_raw_original = Number(rawSi);
    let si_processed = si_raw_original;
    const warnings: string[] = [];
    
    // 1. Validar que es número finito
    if (!Number.isFinite(si_raw_original)) {
        return { si_raw: -999, si_clamped: 0, is_valid: false, warnings: ['SI no es numero valido'] };
    }
    
    // 2. Si SI > 1.5 → asumir porcentaje (SIN CAP 120)
    if (si_processed > 1.5) {
        si_processed = si_processed / 100;
        warnings.push(`SI convertido desde porcentaje: ${si_raw_original} → ${si_processed.toFixed(3)}`);
    }
    
    // 3. SI negativo → clampear a 0
    if (si_processed < 0) {
        warnings.push(`SI negativo. Clampeado a 0.`);
        return { si_raw: si_raw_original, si_clamped: 0, is_valid: true, warnings };
    }
    
    // 4. SI = 0 → válido (inclinación crítica)
    if (si_processed === 0) {
        warnings.push('SI = 0. Inclinacion critica.');
        return { si_raw: si_raw_original, si_clamped: 0, is_valid: true, warnings };
    }
    
    // 5. CLAMP [0, 1]
    const si_clamped = Math.min(Math.max(si_processed, 0), 1);
    
    if (si_processed > 1) {
        warnings.push(`SI > 1. Clampeado a 1.`);
    }
    
    return { si_raw: si_raw_original, si_clamped, is_valid: true, warnings };
}
```

**Casos manejados:**
- ✅ SI negativo → 0
- ✅ SI = 0 → válido
- ✅ SI en rango 0-1 → usar directamente
- ✅ SI > 1.5 → dividir por 100 (asume porcentaje)
- ✅ SI > 1 (tras conversión) → clampear a 1

**⚠️ NO detecta valores RAW sin convertir:**
- No valida si SI > 10 (posible valor RAW)
- No valida magnitud de aceleración (accmag)

### 3.2 Comparación con GENERADOR INFORMES

**GENERADOR INFORMES:**
- Umbral configurable (default 70%)
- Detecta regiones contiguas
- Filtra eventos < 3 muestras

**DobackSoft:**
- Umbral fijo 50%
- Detecta regiones contiguas (en `generateStabilityEventsForSession`)
- Filtra outliers antes de procesar

**Diferencia clave:**
- GENERADOR: 70% (más estricto)
- DobackSoft: 50% (más permisivo)

---

## 4. ESTRUCTURA DE BASE DE DATOS

### 4.1 Tabla stability_events

**Schema completo:**
```prisma
model stability_events {
    id                 String   @id @default(dbgenerated("(gen_random_uuid())::text"))
    session_id         String
    timestamp          DateTime @db.Timestamptz(6)
    lat                Float?
    lon                Float?
    type               String
    details            Json?
    rotativoState      Int?
    speed              Float?
    severity           String?  @default("LEVE") @db.VarChar(20)
    keyType            Int?
    interpolatedGPS    Boolean? @default(false)
    
    // Campos de dirección y aceleraciones
    turn_direction     String?  @db.VarChar(10)
    lateral_accel      Float?
    longitudinal_accel Float?
    vertical_accel     Float?
    angular_velocity   Float?
    
    Session            Session  @relation(...)
    
    @@unique([session_id, timestamp, type], name: "unique_event_per_session")
    @@index([session_id, timestamp(sort: Desc)])
    @@index([type])
    @@index([severity, timestamp(sort: Desc)])
    // ... más índices
}
```

**Campos en `details` JSON:**
- `si`, `si_raw`, `si_warnings` (del siValidator)
- `ax`, `ay`, `az`, `gx`, `gy`, `gz`
- `roll`, `pitch`, `yaw`
- `accmag`
- `velocity`
- `cambioGx`
- `description`
- `rotativo`
- `turnDirection` (también en campo separado)

### 4.2 Tabla stability_measurements

**Schema:**
```prisma
model StabilityMeasurement {
    id                  String   @id
    timestamp           DateTime
    ax                  Float
    ay                  Float
    az                  Float
    gx                  Float
    gy                  Float
    gz                  Float
    roll                Float?
    pitch               Float?
    yaw                 Float?
    timeantwifi         Float?
    sessionId           String
    accmag              Float    @default(0)
    microsds            Float    @default(0)
    si                  Float    @default(0)
    usciclo1-8          Float    @default(0)
    // ... campos adicionales
}
```

**Campos disponibles:**
- ✅ Todos los campos del firmware (19 campos)
- ✅ `accmag` (magnitud de aceleración)
- ✅ `si` (índice de estabilidad)
- ❌ **NO hay campo `sif`** (Índice de Estabilidad Frontal)
- ❌ **NO hay parámetros físicos del vehículo** (d1, s, coeff, alpha, alphav, k1-k4)

### 4.3 Tabla Vehicle y VehicleConfiguration

**Schema Vehicle:**
```prisma
model Vehicle {
    id                    String
    name                  String
    model                 String
    licensePlate          String
    brand                 String?
    organizationId        String
    identifier            String
    type                  VehicleType
    status                VehicleStatus
    // ... relaciones
}
```

**Schema VehicleConfiguration:**
```prisma
model VehicleConfiguration {
    id                  String   @id
    vehicleId           String   @unique
    stabilityThresholds Json
    telemetryThresholds Json
    maintenanceSchedule Json
    cgHeight            Float?   @default(1.6)      // Altura centro de gravedad (m)
    mass                Float?   @default(12000)    // Masa (kg)
    maxSpeed            Float?   @default(120)      // Velocidad máxima (km/h)
    trackWidth          Float?   @default(2.1)     // Ancho de vía (m)
    wheelbase           Float?   @default(4.5)      // Distancia entre ejes (m)
    Vehicle             Vehicle  @relation(...)
}
```

**Parámetros físicos disponibles:**
- ✅ `cgHeight` (altura centro de gravedad) - Similar a `h` del firmware
- ✅ `trackWidth` (ancho de vía) - Similar a `s` (semivia) del firmware
- ✅ `wheelbase` (distancia entre ejes) - Similar a `d1` del firmware
- ✅ `mass` (masa) - No usado en firmware directamente

**Parámetros físicos FALTANTES:**
- ❌ `coeff` (coeficiente de estabilidad) - NO existe
- ❌ `alpha` (ángulo crítico lateral) - NO existe
- ❌ `alphav` (ángulo crítico vertical) - NO existe
- ❌ `k1`, `k2`, `k3`, `k4` (constantes de estabilidad) - NO existen
- ❌ `k4` específico (distancia entre ejes frontal) - NO existe

**Conclusión:**
- Algunos parámetros físicos básicos existen en `VehicleConfiguration`
- Faltan parámetros específicos del firmware (coeff, alpha, alphav, k1-k4)

---

## 5. GENERACIÓN DE REPORTES

### 5.1 Servicios de Reportes

**Archivos principales:**
- `backend/src/utils/report/reportBuilder.ts` - Constructor principal de PDF
- `backend/src/services/PDFService.ts` - Servicio de PDF
- `backend/src/services/PDFExportService.ts` - Exportación de PDF
- `backend/src/controllers/StabilityExportController.ts` - Controlador de exportación

### 5.2 Estructura de Reportes PDF

**Según `reportBuilder.ts`:**

1. **Datos obtenidos:**
   - Sesión con vehículo
   - Eventos de estabilidad (con filtros)
   - Eventos de overspeed (GPS)
   - Datos GPS (para gráficas)
   - Datos CAN (RPM)

2. **Contenido del PDF:**
   - Logo de organización (si existe)
   - Título: "Informe de sesión #{sessionNumber}"
   - Información del vehículo
   - Gráfica velocidad/SI (usando `createSpeedStabilityChart`)
   - Mapa estático del primer evento (usando `fetchMapboxStatic`)
   - Lista de eventos con detalles

3. **Gráficas incluidas:**
   - ✅ Gráfica velocidad vs SI
   - ❌ NO hay gráfica de SI vs tiempo
   - ❌ NO hay gráfica de roll/pitch
   - ❌ NO hay gráfica de velocidad angular

4. **Análisis incluido:**
   - ✅ Lista de eventos con timestamp, tipo, severidad
   - ✅ Coordenadas GPS de eventos
   - ✅ Datos CAN (velocidad, RPM) correlacionados
   - ❌ NO hay clasificación descriptiva de eventos
   - ❌ NO hay análisis por tipo de evento
   - ❌ NO hay recomendaciones
   - ❌ NO hay tabla de puntos críticos
   - ❌ NO hay resumen ejecutivo con métricas clave

### 5.3 Comparación con GENERADOR INFORMES

| Aspecto | GENERADOR INFORMES | DobackSoft Actual |
|---------|-------------------|-------------------|
| **Formato** | Word (.docx) | PDF |
| **Portada** | ✅ Con logo, título, cliente, vehículo | ✅ Con logo, título, vehículo |
| **Resumen** | ✅ Métricas clave | ⚠️ Básico |
| **Puntos críticos** | ✅ Tabla de N puntos | ❌ No |
| **Gráficas** | ✅ SI vs tiempo, roll/pitch, yaw rate | ⚠️ Solo velocidad/SI |
| **Análisis descriptivo** | ✅ Por evento | ❌ No |
| **Clasificación** | ✅ 6 tipos descriptivos | ❌ Solo tipos técnicos |
| **Recomendaciones** | ✅ Sí | ❌ No |

---

## 6. VISUALIZACIÓN EN FRONTEND

### 6.1 Componentes de Estabilidad

**Archivos encontrados:**
- `frontend/src/components/stability/EventNarrative.tsx` - Narrativas de eventos
- `frontend/src/components/stability/BlackSpotsTab.tsx` - Puntos negros
- `frontend/src/components/debug/StabilometreHUD.tsx` - HUD de estabilidad (debug)
- `frontend/src/components/EventDetailsModal.tsx` - Modal de detalles
- `frontend/src/components/StabilityChart.tsx` - Gráfica principal de estabilidad
- `frontend/src/pages/UnifiedEstabilidad.tsx` - Página principal de estabilidad
- `frontend/src/pages/Estabilidad.tsx` - Página legacy (vacía)

### 6.2 Uso de turn_direction

**Archivos que usan `turn_direction`:**
- `frontend/src/components/stability/EventNarrative.tsx` - Muestra icono y texto de dirección
- `frontend/src/components/debug/StabilometreHUD.tsx` - HUD muestra dirección
- `frontend/src/components/EventDetailsModal.tsx` - Modal muestra dirección
- `frontend/src/components/debug/OperationalTimelinePlayer.tsx` - Timeline muestra dirección

**Funciones en EventNarrative:**
- `DirectionIcon()` - Icono según dirección (ArrowTurnRightIcon, ArrowTurnLeftIcon, etc.)
- `getShortNarrative()` - Narrativa corta con dirección
- `getFullNarrative()` - Narrativa completa con dirección

### 6.3 Gráficas Disponibles

**Componente StabilityChart:**
- Usa Chart.js con react-chartjs-2
- Muestra variables seleccionables de `StabilityDataPoint`
- Variables disponibles: ax, ay, az, gx, gy, gz, roll, pitch, yaw, si, accmag, etc.
- Down-sampling a 3000 puntos máximo para rendimiento
- Zoom y pan habilitados

**Gráficas en reportes PDF:**
- ✅ Gráfica velocidad vs SI (usando `createSpeedStabilityChart`)
- ❌ NO hay gráfica de SI vs tiempo
- ❌ NO hay gráfica de roll/pitch
- ❌ NO hay gráfica de velocidad angular

**Visualizaciones en páginas:**
- `UnifiedEstabilidad.tsx`: Usa `StabilityChart` con variables seleccionables
- `formacion/VisorOperativoPage.tsx`: Timeline con reproducción, mapa GPS, HUD 3D
- `formacion/ComparisonPage.tsx`: Comparación entre sesiones

### 6.4 Resumen de Visualizaciones

**Gráficas disponibles:**
- ✅ Gráfica multi-variable (ax, ay, az, gx, gy, gz, roll, pitch, yaw, si)
- ✅ Gráfica velocidad vs SI (en reportes)
- ❌ NO hay gráfica dedicada de SI vs tiempo
- ❌ NO hay gráfica dedicada de roll/pitch
- ❌ NO hay gráfica dedicada de velocidad angular

**Componentes visuales:**
- ✅ StabilometreHUD (simula dispositivo físico con LEDs)
- ✅ StabilityHUD3D (visualización 3D del vehículo)
- ✅ OperationalTimelinePlayer (timeline con reproducción)
- ✅ GPSMap (mapa con eventos marcados)

---

## 7. COMPARACIÓN CON APLICACIONES EXTERNAS

### 7.1 Comparación con cabina.txt (Firmware)

| Aspecto | Firmware | DobackSoft | Estado |
|---------|----------|------------|--------|
| **Cálculo de SI** | `SI = 1 - k1*(phi1/phi1crit) - k2*(gyavg/wcrit)²` | Usa SI del firmware | ✅ Correcto |
| **Cálculo de SIF** | `SIF = 1 - k1*(phi1F/phi1critF)` | ❌ NO se calcula | ⚠️ Faltante |
| **Dirección (ax > 0)** | Inclinación DERECHA → Riesgo vuelco DERECHA | Giro a DERECHA | ⚠️ Discrepancia |
| **Validación accmag** | Rango 980-1030 | ❌ NO se valida | ⚠️ Faltante |
| **Parámetros físicos** | Almacenados en EEPROM (d1, s, coeff, etc.) | ❌ NO se almacenan | ⚠️ Faltante |
| **Media móvil gy** | Media de 10 muestras | ❌ NO se calcula | ⚠️ Faltante |
| **Compensación drift** | Usa accmag para corregir roll/pitch | ✅ Datos ya vienen compensados | ✅ Correcto |

### 7.2 Comparación con fire-truck

| Aspecto | fire-truck | DobackSoft | Estado |
|---------|-----------|------------|--------|
| **Validación datos** | Filtra cabeceras, valida 19 campos | ✅ Valida en parser | ✅ Correcto |
| **Formato archivos** | `ESTABILIDAD_DOBACK{XXX}_{YYYYMMDD}.txt` | Formato propio | ⚠️ Diferente |
| **Gestión sesiones** | Incrementa por día | ✅ Gestiona sesiones | ✅ Correcto |
| **Archivos RealTime** | `{TIPO}_DOBACK{XXX}_RealTime.txt` | ❌ NO hay | ⚠️ Faltante |
| **Transmisión FTP** | Subida automática | ❌ NO hay | ⚠️ Faltante |

### 7.3 Comparación con GENERADOR INFORMES

| Aspecto | GENERADOR INFORMES | DobackSoft | Estado |
|---------|-------------------|------------|--------|
| **Umbral eventos** | 70% (configurable) | 50% (fijo) | ⚠️ Diferente |
| **Clasificación** | 6 tipos descriptivos | Tipos técnicos | ⚠️ Faltante |
| **Detección** | Regiones contiguas + mínimos locales | Regiones contiguas | ✅ Similar |
| **Duración mínima** | < 3 muestras | Filtra outliers | ✅ Similar |
| **Generación Word** | ✅ .docx con gráficas | ❌ Solo PDF | ⚠️ Faltante |
| **Gráficas** | SI, roll/pitch, yaw rate | Solo velocidad/SI | ⚠️ Incompleto |
| **Análisis descriptivo** | ✅ Por evento | ❌ No | ⚠️ Faltante |

---

## 8. DISCREPANCIAS Y PROBLEMAS ENCONTRADOS

### 8.1 Discrepancias Críticas

1. **Dirección de giro:**
   - Firmware: `ax > 0` = inclinación hacia DERECHA
   - DobackSoft: `ax > 0` = giro a DERECHA
   - **Necesita verificación con datos reales**

2. **Múltiples detectores activos:**
   - `EventDetectorWithGPS` (canónico)
   - `generateStabilityEventsForSession` (legacy, pero aún usado)
   - **Inconsistencia en tipos de eventos generados**

3. **Umbrales en migración:**
   - Migración backfill usa mg (50, 200)
   - Código actual usa m/s² (0.5, 2.0)
   - **Inconsistencia de unidades**

### 8.2 Funcionalidades Faltantes

1. **Índice de Estabilidad Frontal (SIF):**
   - Firmware lo calcula
   - DobackSoft no lo calcula ni almacena

2. **Parámetros físicos del vehículo:**
   - Firmware almacena d1, s, coeff, alpha, alphav, k1-k4
   - DobackSoft no los almacena

3. **Validación de magnitud de aceleración:**
   - Firmware valida accmag en rango 980-1030
   - DobackSoft no valida

4. **Clasificación descriptiva:**
   - GENERADOR INFORMES tiene 6 tipos descriptivos
   - DobackSoft solo tiene tipos técnicos

5. **Generación de Word:**
   - GENERADOR INFORMES genera .docx
   - DobackSoft solo genera PDF

6. **Gráficas completas:**
   - GENERADOR INFORMES tiene SI, roll/pitch, yaw rate
   - DobackSoft solo tiene velocidad/SI

---

## 9. TESTS Y VALIDACIONES

### 9.1 Tests de EventDetectorWithGPS

**Archivo:** `backend/src/services/EventDetectorWithGPS.test.ts`

**Cobertura:**
- ✅ Tests de integración con siValidator
- ✅ Tests de idempotencia (upsert)
- ✅ Tests de turnDirection (giro derecha/izquierda/frontal/recto)
- ✅ Tests de clasificación de severidad (GRAVE, MODERADA, LEVE)
- ✅ Tests de tipos de eventos (FRENADA, ACELERACION, etc.)

**Tests de turnDirection:**
- ✅ `ax > 0.5` → 'derecha'
- ✅ `ax < -0.5` → 'izquierda'
- ✅ `|ay| > 2.0 && |ax| <= 0.5` → 'frontal'
- ✅ `|ax| <= 0.5 && |ay| <= 2.0` → 'recto'

**Gaps identificados:**
- ❌ NO hay tests que verifiquen interpretación física (ax vs roll)
- ❌ NO hay tests con datos reales del firmware
- ❌ NO hay tests de coherencia entre ax y roll

### 9.2 Tests de siValidator

**Archivo:** `backend/src/utils/siValidator.test.ts`

**Cobertura:**
- ✅ SI válido en rango [0, 1]
- ✅ SI = 0 (inclinación crítica)
- ✅ SI negativo (clampeado a 0)
- ✅ Conversión desde porcentaje (85, 150, 200)
- ✅ SI > 1 (clampeado a 1)

**Gaps identificados:**
- ❌ NO hay tests de valores RAW sin convertir (> 10)
- ❌ NO hay tests de validación de accmag
- ❌ NO hay tests de coherencia con firmware

### 9.3 Tests de Otros Detectores

**Tests encontrados:**
- `backend/src/services/ImpactDetector.test.ts`
- `backend/src/services/SlopeDetector.test.ts`
- `backend/src/services/CompoundEventDetector.test.ts`
- `backend/src/services/EventDetectorFactory.test.ts`

**Gaps identificados:**
- ❌ NO hay tests de `generateStabilityEventsForSession` (legacy)
- ❌ NO hay tests de `eventDetectorV2`
- ❌ NO hay tests comparativos entre detectores

### 9.4 Validaciones en Producción

**Validaciones actuales:**
- ✅ Parser valida formato de archivos
- ✅ siValidator valida y normaliza SI
- ✅ DataCorrelationService valida correlación GPS
- ✅ EventDetectorWithGPS valida datos antes de guardar

**Validaciones faltantes:**
- ❌ NO se valida accmag en rango 980-1030
- ❌ NO se valida coherencia entre ax y roll
- ❌ NO se valida coherencia entre ay y pitch
- ❌ NO se detectan valores RAW sin convertir

---

## 10. FLUJO DE DATOS ACTUAL

### 9.1 Flujo: Upload → Eventos → Reportes

```
[Upload de archivo]
    ↓
[Parser (RobustStabilityParser)]
    ↓ (Valida y parsea)
[StabilityMeasurement en BD]
    ↓
[DataCorrelationService]
    ↓ (Correlaciona con GPS/CAN)
[EventDetectorWithGPS o generateStabilityEventsForSession]
    ↓ (Detecta eventos)
[stability_events en BD]
    ↓
[reportBuilder.ts]
    ↓ (Genera PDF)
[Reporte PDF]
```

### 9.2 Puntos de Procesamiento

1. **Parser:**
   - `backend/src/services/parsers/RobustStabilityParser.ts`
   - Valida formato
   - Normaliza SI
   - Detecta sesiones múltiples

2. **Correlación:**
   - `backend/src/services/DataCorrelationService.ts`
   - Correlaciona estabilidad + GPS + CAN
   - Interpola GPS si es necesario

3. **Detección:**
   - `EventDetectorWithGPS` o `generateStabilityEventsForSession`
   - Detecta eventos
   - Calcula dirección
   - Guarda en BD

4. **Reportes:**
   - `reportBuilder.ts`
   - Genera PDF
   - Incluye gráficas y eventos

---

## 11. RECOMENDACIONES PRIORIZADAS

### Alta Prioridad

1. **Verificar dirección de giro:**
   - **Problema**: Discrepancia entre firmware y DobackSoft
   - **Firmware**: `ax > 0` = inclinación hacia DERECHA (riesgo vuelco DERECHA)
   - **DobackSoft**: `ax > 0` = giro a DERECHA
   - **Acción**: Comparar con datos reales, decidir si usar `ax` o `roll`, documentar interpretación correcta
   - **Impacto**: Alto (afecta interpretación de eventos)
   - **Esfuerzo**: Bajo (1-2 días para verificación)

2. **Unificar detectores:**
   - **Problema**: Múltiples detectores activos en diferentes rutas
   - **Ruta `/api/generate-events/session/:id`**: Usa `EventDetectorWithGPS`
   - **Ruta `/api/generate-events`**: Usa `generateStabilityEventsForSession` (LEGACY)
   - **Acción**: Decidir cuál usar por defecto, deprecar legacy, documentar claramente
   - **Impacto**: Alto (inconsistencia en tipos de eventos)
   - **Esfuerzo**: Medio (2-3 días)

3. **Corregir unidades en migración:**
   - **Problema**: Migración backfill usa umbrales en mg (50, 200), código actual usa m/s² (0.5, 2.0)
   - **Acción**: Unificar unidades, corregir migración o documentar conversión
   - **Impacto**: Medio (afecta eventos antiguos)
   - **Esfuerzo**: Bajo (1 día)

### Media Prioridad

4. **Añadir SIF (Índice de Estabilidad Frontal):**
   - **Problema**: Firmware calcula SIF, DobackSoft no
   - **Fórmula**: `SIF = 1 - k1 * (phi1F/phi1critF)` donde `phi1F = abs(atan(ay/az))`
   - **Acción**: Calcular SIF, almacenar en mediciones, usar para detectar eventos frontales
   - **Impacto**: Medio (nueva funcionalidad)
   - **Esfuerzo**: Medio (2-3 días)

5. **Añadir clasificación descriptiva:**
   - **Problema**: GENERADOR INFORMES tiene 6 tipos descriptivos, DobackSoft solo técnicos
   - **Acción**: Implementar `classifyEventDescriptively()` del GENERADOR INFORMES, añadir campo `classification`
   - **Impacto**: Alto (mejora comprensión)
   - **Esfuerzo**: Medio (2-3 días)

6. **Añadir generación Word:**
   - **Problema**: Solo se genera PDF, GENERADOR INFORMES genera Word
   - **Acción**: Usar biblioteca `docx`, incluir gráficas incrustadas, estructura similar
   - **Impacto**: Alto (mejora profesionalismo)
   - **Esfuerzo**: Medio (4-5 días)

7. **Almacenar parámetros físicos del firmware:**
   - **Problema**: Firmware almacena d1, s, coeff, alpha, alphav, k1-k4, DobackSoft no
   - **Acción**: Añadir campos a `VehicleConfiguration`, permitir configuración por vehículo
   - **Impacto**: Medio (permite personalización)
   - **Esfuerzo**: Medio (2-3 días)

### Baja Prioridad

8. **Validación de accmag:**
   - **Problema**: Firmware valida accmag en rango 980-1030, DobackSoft no
   - **Acción**: Validar rango, filtrar datos corruptos, alertar sobre valores anómalos
   - **Impacto**: Bajo (mejora calidad de datos)
   - **Esfuerzo**: Bajo (1 día)

9. **Gráficas mejoradas:**
   - **Problema**: Faltan gráficas de SI vs tiempo, roll/pitch, velocidad angular
   - **Acción**: Añadir gráficas en frontend y reportes
   - **Impacto**: Medio (mejora visualización)
   - **Esfuerzo**: Medio (3-4 días)

10. **Media móvil de velocidad angular:**
    - **Problema**: Firmware usa media móvil de 10 muestras de gy, DobackSoft no
    - **Acción**: Calcular gyavg para análisis de tendencias
    - **Impacto**: Bajo (mejora análisis)
    - **Esfuerzo**: Bajo (1 día)

---

## 12. TABLA COMPARATIVA EXHAUSTIVA

### 11.1 Comparación: DobackSoft vs cabina.txt (Firmware)

| Funcionalidad | Firmware | DobackSoft | Estado | Prioridad |
|---------------|----------|------------|--------|-----------|
| **Cálculo SI** | `SI = 1 - k1*(phi1/phi1crit) - k2*(gyavg/wcrit)²` | Usa SI del firmware | ✅ Correcto | - |
| **Cálculo SIF** | `SIF = 1 - k1*(phi1F/phi1critF)` | ❌ NO se calcula | ⚠️ Faltante | Media |
| **Dirección (ax > 0)** | Inclinación DERECHA → Riesgo vuelco DERECHA | Giro a DERECHA | ⚠️ Discrepancia | Alta |
| **Validación accmag** | Rango 980-1030 | ❌ NO se valida | ⚠️ Faltante | Baja |
| **Parámetros físicos** | d1, s, coeff, alpha, alphav, k1-k4 en EEPROM | ❌ NO se almacenan | ⚠️ Faltante | Media |
| **Media móvil gy** | Media de 10 muestras | ❌ NO se calcula | ⚠️ Faltante | Baja |
| **Compensación drift** | Usa accmag para corregir | ✅ Datos ya vienen compensados | ✅ Correcto | - |

### 11.2 Comparación: DobackSoft vs fire-truck

| Funcionalidad | fire-truck | DobackSoft | Estado | Prioridad |
|---------------|-----------|------------|--------|-----------|
| **Validación datos** | Filtra cabeceras, valida 19 campos | ✅ Valida en parser | ✅ Correcto | - |
| **Formato archivos** | `ESTABILIDAD_DOBACK{XXX}_{YYYYMMDD}.txt` | Formato propio | ⚠️ Diferente | Baja |
| **Gestión sesiones** | Incrementa por día | ✅ Gestiona sesiones | ✅ Correcto | - |
| **Archivos RealTime** | `{TIPO}_DOBACK{XXX}_RealTime.txt` | ❌ NO hay | ⚠️ Faltante | Baja |
| **Transmisión FTP** | Subida automática | ❌ NO hay | ⚠️ Faltante | Baja |

### 11.3 Comparación: DobackSoft vs GENERADOR INFORMES

| Funcionalidad | GENERADOR INFORMES | DobackSoft | Estado | Prioridad |
|---------------|-------------------|------------|--------|-----------|
| **Umbral eventos** | 70% (configurable) | 50% (fijo) | ⚠️ Diferente | Media |
| **Clasificación** | 6 tipos descriptivos | Tipos técnicos | ⚠️ Faltante | Media |
| **Detección** | Regiones contiguas + mínimos locales | Regiones contiguas | ✅ Similar | - |
| **Duración mínima** | < 3 muestras | Filtra outliers | ✅ Similar | - |
| **Generación Word** | ✅ .docx con gráficas | ❌ Solo PDF | ⚠️ Faltante | Media |
| **Gráficas** | SI, roll/pitch, yaw rate | Solo velocidad/SI | ⚠️ Incompleto | Media |
| **Análisis descriptivo** | ✅ Por evento | ❌ No | ⚠️ Faltante | Media |
| **Puntos críticos** | ✅ Tabla de N puntos | ❌ No | ⚠️ Faltante | Media |
| **Recomendaciones** | ✅ Sí | ❌ No | ⚠️ Faltante | Baja |

---

## 13. DISCREPANCIAS CRÍTICAS DETALLADAS

### 12.1 Dirección de Giro - Análisis Físico

**Firmware (cabina.txt líneas 1840, 1980, 2258):**
```cpp
phi1 = abs(atan(ax / az));  // Ángulo de inclinación lateral

// ax > 0 → LEDs izquierda→derecha (riesgo vuelco DERECHA)
if (SI < SIF && ax > 0) {
    // LEDs 0-10 (izquierda→derecha)
}

// ax < 0 → LEDs derecha→izquierda (riesgo vuelco IZQUIERDA)
if (SI < SIF && ax < 0) {
    // LEDs 10-0 (derecha→izquierda)
}
```

**Interpretación física del firmware:**
- `phi1 = abs(atan(ax/az))` es el **ángulo de inclinación lateral**
- `ax > 0` significa que el vehículo está **inclinado hacia la DERECHA**
- Cuando el vehículo se inclina hacia la DERECHA, el riesgo de vuelco es a la DERECHA
- Los LEDs se encienden de IZQUIERDA a DERECHA para mostrar el lado de riesgo

**DobackSoft actual:**
```typescript
// ax > 0 → 'derecha' (interpretado como giro a la derecha)
if (axAbs > 0.5) {
    return ax > 0 ? 'derecha' : 'izquierda';
}
```

**Análisis:**
- En un giro a la DERECHA, la fuerza centrífuga empuja el vehículo hacia la IZQUIERDA
- Por lo tanto, `ax` debería ser NEGATIVA en un giro a la derecha (física pura)
- PERO el firmware usa `ax > 0` para indicar inclinación hacia DERECHA (no dirección de giro)
- **Conclusión**: El firmware usa `ax` como **inclinación**, no como **dirección de giro**

**Recomendación:**
- Usar `roll` (inclinación lateral) en lugar de `ax` para determinar dirección
- `roll > 0` = inclinación hacia derecha → Riesgo vuelco a derecha
- `roll < 0` = inclinación hacia izquierda → Riesgo vuelco a izquierda
- O mantener `ax` pero documentar claramente que representa inclinación, no dirección de giro

### 12.2 Inconsistencia de Unidades en Migración

**Migración 009 (backfill):**
```sql
WHEN (details->>'ax')::FLOAT > 50 THEN 'derecha'
WHEN (details->>'ax')::FLOAT < -50 THEN 'izquierda'
WHEN ABS((details->>'ax')::FLOAT) < 50 AND ABS((details->>'ay')::FLOAT) > 200 THEN 'frontal'
```

**Código actual:**
```typescript
const AX_THRESHOLD = 0.5;  // m/s²
const AY_THRESHOLD = 2.0;  // m/s²
```

**Problema:**
- Migración usa umbrales en **mg** (50 mg = 0.5 m/s², 200 mg = 2.0 m/s²)
- Código actual usa umbrales en **m/s²** (0.5, 2.0)
- Si `details->>'ax'` está en m/s², la migración fallará (50 m/s² es imposible)
- Si `details->>'ax'` está en mg, la migración funcionará pero es inconsistente

**Solución:**
- Verificar en qué unidades está `details->>'ax'` en BD
- Corregir migración o documentar conversión
- Unificar unidades en todo el sistema

---

## 14. CONCLUSIÓN Y PRÓXIMOS PASOS

### 13.1 Estado Actual Resumido

**Fortalezas:**
- ✅ Sistema funcional con detección de eventos
- ✅ Múltiples detectores implementados
- ✅ Validación de SI robusta
- ✅ Correlación de datos (estabilidad + GPS + CAN)
- ✅ Generación de reportes PDF
- ✅ Visualizaciones en frontend

**Debilidades:**
- ⚠️ Múltiples detectores activos (inconsistencia)
- ⚠️ Discrepancia en dirección de giro
- ⚠️ Faltan funcionalidades del GENERADOR INFORMES
- ⚠️ Faltan parámetros físicos del firmware
- ⚠️ Reportes incompletos comparado con GENERADOR INFORMES

### 13.2 Acciones Inmediatas Recomendadas

1. **Verificar dirección de giro con datos reales** (1-2 días)
2. **Unificar detectores** - Decidir cuál usar (2-3 días)
3. **Corregir unidades en migración** (1 día)
4. **Añadir clasificación descriptiva** (2-3 días)
5. **Añadir generación Word** (4-5 días)

### 13.3 Plan de Mejoras

**Fase 1 - Correcciones Críticas (1 semana):**
- Verificar dirección de giro
- Unificar detectores
- Corregir unidades

**Fase 2 - Funcionalidades Faltantes (2 semanas):**
- Añadir SIF
- Añadir clasificación descriptiva
- Añadir generación Word
- Almacenar parámetros físicos

**Fase 3 - Mejoras (1 semana):**
- Validación accmag
- Gráficas mejoradas
- Media móvil gy

---

**Fin de la auditoría completa**
