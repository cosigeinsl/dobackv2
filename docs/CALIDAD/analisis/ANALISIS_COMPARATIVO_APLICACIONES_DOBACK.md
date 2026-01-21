# Análisis Comparativo Exhaustivo: Aplicaciones DOBACK vs DobackSoft

**Objetivo**: Identificar discrepancias, mejoras y funcionalidades aprovechables de las 3 aplicaciones externas para DobackSoft.

---

## 1. DISCREPANCIAS CRÍTICAS ENCONTRADAS

### 1.1 Dirección de Giro (Izquierda/Derecha)

#### 🔴 PROBLEMA DETECTADO

**En cabina.txt (ESP32):**
```cpp
// Línea 1980: ax > 0 → LEDs 0-10 (izquierda→derecha)
} else if (SI < SIF && ax > 0) {  //***vuelco lateral******************* //del 0 al 10
    // LEDs se encienden de izquierda (LED 0) a derecha (LED 10)
    for (int i = 0; i < 10; i++) {
        if (leds_encender > i) {
            LEDStick.setLEDColor(i, colorled1, colorled2, colorled3);
        }
    }
}

// Línea 2258: ax < 0 → LEDs 10-0 (derecha→izquierda)
} else if (SI < SIF && ax < 0) {  //****************************************Vuelco lateral del 10 al 0.
    // LEDs se encienden de derecha (LED 10) a izquierda (LED 0)
    for (int i = 0; i < 10; i++) {
        if (leds_encenderC < i + 1) {  // leds_encenderC = (1 - leds) * numleds
            LEDStick.setLEDColor(i, colorled1, colorled2, colorled3);
        }
    }
}
```

**Interpretación física:**
- `ax > 0`: Aceleración lateral positiva → El vehículo se inclina hacia la DERECHA → LEDs se encienden de IZQUIERDA a DERECHA (mostrando el lado de riesgo)
- `ax < 0`: Aceleración lateral negativa → El vehículo se inclina hacia la IZQUIERDA → LEDs se encienden de DERECHA a IZQUIERDA (mostrando el lado de riesgo)

**En DobackSoft actual:**
```typescript
// backend/src/services/EventDetectorWithGPS.ts (línea 24-40)
function calcularDireccionManiobra(ax: number, ay: number): 'derecha' | 'izquierda' | 'frontal' | 'recto' {
    if (Math.abs(ax) > LATERAL_ACCEL_THRESHOLDS_MS2.MIN_TURN) {
        return ax > 0 ? 'derecha' : 'izquierda';  // ⚠️ ¿ESTO ES CORRECTO?
    }
    // ...
}
```

**⚠️ DISCREPANCIA:**
- **Firmware**: `ax > 0` = inclinación hacia DERECHA (riesgo de vuelco a la derecha)
- **DobackSoft**: `ax > 0` = giro a la DERECHA

**¿Cuál es correcto?**

**Análisis físico:**
- `ax` es aceleración lateral (eje X)
- En un giro a la DERECHA, la fuerza centrífuga empuja el vehículo hacia la IZQUIERDA
- Por lo tanto, `ax` debería ser NEGATIVA en un giro a la derecha
- Pero el firmware usa `ax > 0` para indicar riesgo de vuelco a la DERECHA

**Conclusión:**
El firmware parece usar `ax` como indicador de **inclinación del vehículo**, no de dirección de giro:
- `ax > 0`: Vehículo inclinado hacia la DERECHA → Riesgo de vuelco a la DERECHA
- `ax < 0`: Vehículo inclinado hacia la IZQUIERDA → Riesgo de vuelco a la IZQUIERDA

**Recomendación:**
- Verificar con datos reales si la lógica actual de DobackSoft es correcta
- Si el firmware usa `ax` como inclinación, DobackSoft debería hacer lo mismo
- Considerar usar `roll` (inclinación lateral) en lugar de `ax` para determinar dirección

### 1.2 Cálculo del Índice de Estabilidad (SI)

#### Comparación de Fórmulas

**En cabina.txt (ESP32) - Línea 1855:**
```cpp
SI = 1 - k1 * (phi1 / phi1crit) - k2 * (gyavg / wcrit) * (gyavg / wcrit);
```

Donde:
- `phi1 = abs(atan(ax / az))` - Ángulo actual lateral
- `phi1crit = atan((s/2) / h)` - Ángulo crítico lateral
- `gyavg` - Media móvil de 10 muestras de gy
- `wcrit = sqrt(coeff * s/1000 * alphav / 4) * 360 / 6.28 * 1000`

**En DobackSoft:**
- El SI viene directamente del firmware (no se recalcula)
- Se valida y normaliza con `validateAndNormalizeSI()`

**✅ CORRECTO**: DobackSoft no recalcula SI, lo usa tal cual viene del firmware.

**Posible mejora:**
- Verificar que el SI recibido esté en rango 0-1
- Detectar valores RAW sin convertir (SI > 1 o SI < 0)

### 1.3 Índice de Estabilidad Frontal (SIF)

**En cabina.txt (ESP32) - Línea 1856:**
```cpp
SIF = 1 - k1 * (phi1F / phi1critF);
```

Donde:
- `phi1F = abs(atan(ay / az))` - Ángulo actual frontal
- `phi1critF = atan((k4/2) / h)` - Ángulo crítico frontal
- `k4` - Distancia entre ejes frontal (default 1100mm)

**En DobackSoft:**
- ❌ **NO se calcula ni almacena SIF**
- Solo se usa SI (lateral)

**Oportunidad:**
- Añadir cálculo de SIF en backend
- Almacenar SIF en mediciones de estabilidad
- Usar SIF para detectar eventos frontales (frenadas/choques)

---

## 2. FUNCIONALIDADES ÚTILES DE CABINA.TXT

### 2.1 Compensación de Drift de Giroscopios

**En cabina.txt (Líneas 1788-1810):**
```cpp
// Solo cuando la magnitud de aceleración está en rango normal (980-1030)
if (accmag < 1030 && accmag > 980) {
    diferencia = roll - rolla;  // rolla = -atan(ax/az) * 360/6.28
    if (diferencia > 60) diferencia = 60;
    if (diferencia < -60) diferencia = -60;
    roll = roll - 0.0015 * diferencia;  // Corrección suave
    
    diferenciap = pitch - pitcha;
    if (diferenciap > 60) diferenciap = 60;
    if (diferenciap < -60) diferenciap = -60;
    pitch = pitch - 0.0015 * diferenciap;
}
```

**Aplicación en DobackSoft:**
- ✅ Los datos ya vienen compensados del firmware
- ⚠️ Pero podríamos validar que `accmag` esté en rango normal (980-1030) para detectar datos corruptos

**Mejora propuesta:**
```typescript
function validateAccelerationMagnitude(ax: number, ay: number, az: number): boolean {
    const accmag = Math.sqrt(ax * ax + ay * ay + az * az);
    // Rango normal según firmware: 980-1030 (en unidades del firmware)
    // Convertir a m/s² si es necesario
    return accmag >= 9.6 && accmag <= 10.1;  // Aproximadamente 1g
}
```

### 2.2 Media Móvil de Velocidad Angular

**En cabina.txt (Líneas 1817-1829):**
```cpp
// Media móvil de 10 muestras de gy
valoresgy[contagy] = gy;
contagy++;
if (contagy > 9) contagy = 0;

float gyavg = 0;
for (int i = 0; i < 10; i++) {
    gyavg = gyavg + valoresgy[i];
}
gyavg = gyavg / 10;
```

**Uso en cálculo de SI:**
- El SI usa `gyavg` (media móvil) en lugar de `gy` instantáneo
- Esto suaviza el cálculo y reduce ruido

**Aplicación en DobackSoft:**
- Podríamos calcular media móvil de `gy` para análisis de tendencias
- Útil para detectar giros sostenidos vs cambios bruscos

### 2.3 Sistema de LEDs y Alertas

**Lógica de LEDs (Líneas 1894-1911):**
```cpp
leds = -SI * (1/k3) + 1;  // LEDs encendidos según SI
leds_encender = leds * numleds;  // Número de LEDs (0-11)
```

**Umbrales de color:**
- Verde (0-4 LEDs): Normal
- Amarillo (5-7 LEDs): Precaución
- Rojo (8-10 LEDs): Peligro
- Parpadeo rojo/blanco (10 LEDs): Crítico

**Aplicación en DobackSoft:**
- Podríamos usar esta lógica para visualización en frontend
- Barras de progreso con colores según SI
- Alertas visuales similares a los LEDs

### 2.4 Parámetros Configurables

**Parámetros físicos del vehículo (EEPROM):**
- `d1`: Distancia entre ejes (mm)
- `s`: Semivia (mm)
- `coeff`: Coeficiente de estabilidad
- `alpha`: Ángulo crítico lateral (°)
- `alphav`: Ángulo crítico vertical (°)

**Constantes de estabilidad:**
- `k1`: Factor de peso lateral (default 1.15)
- `k2`: Factor de peso velocidad angular (default 2.05)
- `k3`: Estabilidad remanente (default 0.99)
- `k4`: Distancia entre ejes frontal (default 1100mm)

**Aplicación en DobackSoft:**
- ❌ **NO se almacenan estos parámetros por vehículo**
- ✅ **OPORTUNIDAD**: Almacenar parámetros físicos del vehículo en base de datos
- Permitir ajuste de parámetros por vehículo
- Usar parámetros para cálculos personalizados

---

## 3. FUNCIONALIDADES ÚTILES DE FIRE-TRUCK

### 3.1 Validación Robusta de Datos

**En fire-truck (imu_acquirer.py):**
```python
def _parse_stabilometer_data(self, line: str) -> Optional[dict]:
    # 1. Filtra cabeceras (líneas no numéricas)
    try:
        float(values[0])
    except (ValueError, IndexError):
        return None  # Es cabecera, se ignora
    
    # 2. Valida exactamente 19 campos
    if len(values) != self.EXPECTED_VALUES:
        log.warning(f"Trama con número incorrecto de valores")
        return None
    
    # 3. Convierte todos a float
    for key, value_str in zip(self.DATA_KEYS, values):
        try:
            data_dict[key] = float(value_str)
        except ValueError:
            data_dict[key] = value_str  # Guarda como texto si no es numérico
```

**Aplicación en DobackSoft:**
- ✅ Ya se valida número de campos en el parser
- ⚠️ Podríamos mejorar el manejo de valores no numéricos
- Añadir logging más detallado de datos corruptos

### 3.2 Gestión de Sesiones

**En fire-truck (session_manager.py):**
- Incrementa número de sesión por día
- Formato de archivos: `{TIPO}_DOBACK{device_number}_{YYYYMMDD}.txt`
- Archivos RealTime: `{TIPO}_DOBACK{device_number}_RealTime.txt`
- Base de datos JSON para persistencia

**Aplicación en DobackSoft:**
- ✅ Ya existe gestión de sesiones
- ⚠️ Podríamos mejorar el formato de nombres de archivos
- Añadir archivos "RealTime" para visualización en vivo

### 3.3 Transmisión FTP con Reintentos

**En fire-truck (ftp_transmitter.py):**
- Subida periódica de archivos completos
- Subida de archivos RealTime
- Margen de seguridad (no sube archivos recién modificados)

**Aplicación en DobackSoft:**
- ❌ **NO hay transmisión FTP desde backend**
- ✅ **OPORTUNIDAD**: Añadir opción de exportar sesiones vía FTP
- Útil para integración con sistemas externos

---

## 4. FUNCIONALIDADES ÚTILES DEL GENERADOR INFORMES

### 4.1 Clasificación Descriptiva de Eventos

**6 tipos de eventos:**
1. **Curva rápida** (alto esfuerzo lateral)
2. **Pendiente lateral** / apoyo prolongado
3. **Rotonda** / giro sostenido
4. **Contramanillar** / zigzag
5. **Bache** / terreno irregular
6. **Combinación leve**

**Criterios:**
```python
# Curva rápida
if mean_ay > 0.8 and mean_gz > 8:
    return "Curva rápida (alto esfuerzo lateral)"

# Pendiente lateral
if mean_roll > 15 and mean_gz < 5:
    return "Pendiente lateral / apoyo prolongado"

# Rotonda
if dur > 120 and mean_gz > 8 and mean_roll > 10:
    return "Rotonda / giro sostenido"

# Contramanillar
if (max(|ay|) > 0.45) and yaw_range > 20 and dur < 120:
    return "Contramanillar / zigzag"

# Bache
if (max(|roll|) > 10) and (mean_gz < 5):
    return "Bache / terreno irregular"
```

**Aplicación en DobackSoft:**
- ❌ **NO existe clasificación descriptiva**
- ✅ **OPORTUNIDAD**: Añadir campo `classification` descriptivo a eventos
- Mantener tipos técnicos actuales
- Añadir descripción más comprensible

### 4.2 Detección de Regiones Contiguas

**En GENERADOR INFORMES:**
```python
def contiguous_regions(mask_bool: np.ndarray):
    """Devuelve [(start,end), ...] de índices contiguos True"""
    idx = np.where(mask_bool)[0]
    splits = np.where(np.diff(idx) > 1)[0]
    starts = np.insert(idx[splits + 1], 0, idx[0])
    ends = np.append(idx[splits], idx[-1])
    return list(zip(starts, ends))
```

**Aplicación en DobackSoft:**
- ✅ Ya se agrupan eventos por regiones contiguas
- ⚠️ Podríamos mejorar el algoritmo para ser más eficiente
- Añadir validación de duración mínima (como en GENERADOR INFORMES: < 3 muestras)

### 4.3 Generación de Informes Word

**Estructura del informe:**
1. Portada con logo
2. Resumen con métricas clave
3. Tabla de puntos críticos
4. Gráficas incrustadas (estabilidad, inclinaciones, velocidad angular)
5. Análisis descriptivo de cada evento

**Aplicación en DobackSoft:**
- ❌ **Solo genera PDF**
- ✅ **OPORTUNIDAD**: Añadir generación de Word (.docx)
- Usar estructura similar al GENERADOR INFORMES
- Incluir gráficas y análisis descriptivo

### 4.4 Visualización con Múltiples Ejes

**Gráficas del GENERADOR INFORMES:**
- Gráfica superior: Estabilidad vs tiempo
- Gráfica inferior: Roll/Pitch/Yaw rate (configurable)
- Eje X compartido (tiempo)
- Formato profesional con anotaciones

**Aplicación en DobackSoft:**
- ⚠️ Gráficas básicas en frontend
- ✅ **OPORTUNIDAD**: Mejorar visualización con múltiples ejes
- Añadir gráficas de roll/pitch/yaw rate
- Mejorar diseño y profesionalismo

---

## 5. MEJORAS PROPUESTAS PARA DOBACKSOFT

### 5.1 Corrección de Dirección de Giro

**Problema**: Discrepancia entre firmware y DobackSoft

**Solución propuesta:**
1. Verificar con datos reales la lógica actual
2. Si el firmware usa `ax` como inclinación:
   - `ax > 0` = inclinación hacia DERECHA → Riesgo de vuelco a DERECHA
   - `ax < 0` = inclinación hacia IZQUIERDA → Riesgo de vuelco a IZQUIERDA
3. Considerar usar `roll` en lugar de `ax` para determinar dirección
4. Documentar claramente qué representa cada valor

**Implementación:**
```typescript
// Opción 1: Usar roll (más preciso)
function calcularDireccionPorRoll(roll: number): 'derecha' | 'izquierda' | 'recto' {
    if (Math.abs(roll) < 1) return 'recto';
    return roll > 0 ? 'derecha' : 'izquierda';  // roll positivo = inclinación a derecha
}

// Opción 2: Mantener ax pero documentar mejor
function calcularDireccionPorAx(ax: number): 'derecha' | 'izquierda' | 'recto' {
    // ax > 0 = inclinación hacia derecha (según firmware)
    if (Math.abs(ax) < 0.5) return 'recto';
    return ax > 0 ? 'derecha' : 'izquierda';
}
```

### 5.2 Añadir Índice de Estabilidad Frontal (SIF)

**Implementación:**
```typescript
interface StabilityMeasurement {
    si: number;      // Índice de estabilidad lateral (existente)
    sif?: number;    // Índice de estabilidad frontal (NUEVO)
    // ... otros campos
}

function calcularSIF(ay: number, az: number, k1: number, k4: number, h: number): number {
    const phi1F = Math.abs(Math.atan(ay / az));
    const phi1critF = Math.atan((k4 / 2) / h);
    return 1 - k1 * (phi1F / phi1critF);
}
```

**Uso:**
- Detectar eventos frontales (frenadas/choques)
- Comparar riesgo lateral vs frontal
- Mejorar análisis de estabilidad

### 5.3 Almacenar Parámetros Físicos del Vehículo

**Schema Prisma:**
```prisma
model Vehicle {
    // ... campos existentes ...
    
    // Parámetros físicos (del firmware)
    wheelbase_mm          Int?     // d1: Distancia entre ejes (mm)
    track_width_mm        Int?     // s: Semivia (mm)
    stability_coefficient  Float?   // coeff: Coeficiente de estabilidad
    critical_angle_lateral Float?   // alpha: Ángulo crítico lateral (°)
    critical_angle_vertical Float?  // alphav: Ángulo crítico vertical (°)
    
    // Constantes de estabilidad
    k1_lateral_weight     Float?   // k1: Factor de peso lateral
    k2_angular_weight     Float?   // k2: Factor de peso velocidad angular
    k3_remanence          Float?   // k3: Estabilidad remanente
    k4_frontal_wheelbase  Int?     // k4: Distancia entre ejes frontal (mm)
}
```

**Beneficios:**
- Cálculos personalizados por vehículo
- Ajuste de parámetros sin modificar código
- Mejor precisión en detección de eventos

### 5.4 Clasificación Descriptiva de Eventos

**Implementación:**
```typescript
// backend/src/services/eventClassification.ts
export function classifyEventDescriptively(
    segment: StabilityMeasurement[]
): string {
    const ay = segment.map(m => Math.abs(m.ay));
    const gz = segment.map(m => Math.abs(m.gz));
    const roll = segment.map(m => Math.abs(m.roll));
    
    const mean_ay = ay.reduce((a, b) => a + b, 0) / ay.length;
    const mean_gz = gz.reduce((a, b) => a + b, 0) / gz.length;
    const mean_roll = roll.reduce((a, b) => a + b, 0) / roll.length;
    const yaw_range = Math.max(...gz) - Math.min(...gz);
    const dur = segment.length;
    
    // Curva rápida
    if (mean_ay > 0.8 && mean_gz > 8) {
        return "Curva rápida (alto esfuerzo lateral)";
    }
    
    // Pendiente lateral
    if (mean_roll > 15 && mean_gz < 5) {
        return "Pendiente lateral / apoyo prolongado";
    }
    
    // Rotonda
    if (dur > 120 && mean_gz > 8 && mean_roll > 10) {
        return "Rotonda / giro sostenido";
    }
    
    // Contramanillar
    if (Math.max(...ay) > 0.45 && yaw_range > 20 && dur < 120) {
        return "Contramanillar / zigzag";
    }
    
    // Bache
    if (Math.max(...roll) > 10 && mean_gz < 5) {
        return "Bache / terreno irregular";
    }
    
    return "Combinación leve";
}
```

**Schema Prisma:**
```prisma
model stability_events {
    // ... campos existentes ...
    classification String?  // Clasificación descriptiva (NUEVO)
}
```

### 5.5 Validación de Magnitud de Aceleración

**Implementación:**
```typescript
function validateAccelerationMagnitude(
    ax: number, 
    ay: number, 
    az: number
): { valid: boolean; accmag: number; reason?: string } {
    const accmag = Math.sqrt(ax * ax + ay * ay + az * az);
    
    // Rango normal según firmware: 980-1030 (en unidades del firmware)
    // En m/s²: aproximadamente 9.6-10.1 m/s² (1g)
    const MIN_ACC = 9.6;  // m/s²
    const MAX_ACC = 10.1; // m/s²
    
    if (accmag < MIN_ACC || accmag > MAX_ACC) {
        return {
            valid: false,
            accmag,
            reason: `Magnitud de aceleración fuera de rango normal: ${accmag.toFixed(2)} m/s² (esperado: ${MIN_ACC}-${MAX_ACC} m/s²)`
        };
    }
    
    return { valid: true, accmag };
}
```

**Uso:**
- Detectar datos corruptos
- Filtrar mediciones inválidas
- Mejorar calidad de datos

### 5.6 Media Móvil de Velocidad Angular

**Implementación:**
```typescript
function calculateMovingAverage(
    values: number[], 
    window: number = 10
): number[] {
    const result: number[] = [];
    
    for (let i = 0; i < values.length; i++) {
        const start = Math.max(0, i - window + 1);
        const end = i + 1;
        const windowValues = values.slice(start, end);
        const avg = windowValues.reduce((a, b) => a + b, 0) / windowValues.length;
        result.push(avg);
    }
    
    return result;
}

// Aplicar a velocidad angular Y (gy)
const gyValues = measurements.map(m => m.gy);
const gyMovingAvg = calculateMovingAverage(gyValues, 10);
```

**Uso:**
- Suavizar datos para análisis de tendencias
- Detectar giros sostenidos vs cambios bruscos
- Mejorar visualización de gráficas

### 5.7 Generación de Informes Word

**Dependencias:**
```json
{
  "docx": "^8.5.0"
}
```

**Implementación:**
```typescript
// backend/src/services/wordReportService.ts
import { Document, Packer, Paragraph, Table, Image } from 'docx';

export class WordReportService {
    async generateStabilityReport(sessionId: string): Promise<Buffer> {
        const doc = new Document({
            sections: [{
                children: [
                    // Portada
                    this.createTitlePage(session),
                    
                    // Resumen
                    this.createSummarySection(session),
                    
                    // Puntos críticos
                    this.createCriticalPointsTable(events),
                    
                    // Gráficas
                    ...await this.createCharts(session),
                    
                    // Análisis de eventos
                    this.createEventsAnalysis(events),
                ]
            }]
        });
        
        return await Packer.toBuffer(doc);
    }
}
```

---

## 6. PRIORIZACIÓN DE MEJORAS

### Alta Prioridad (Correcciones Críticas)

1. **Verificar y corregir dirección de giro** ⚠️
   - Impacto: Alto (afecta interpretación de eventos)
   - Esfuerzo: Bajo (1-2 días)
   - Riesgo: Medio (necesita validación con datos reales)

2. **Añadir validación de magnitud de aceleración** ✅
   - Impacto: Medio (mejora calidad de datos)
   - Esfuerzo: Bajo (1 día)
   - Riesgo: Bajo

### Media Prioridad (Mejoras Funcionales)

3. **Añadir clasificación descriptiva de eventos** ✅
   - Impacto: Alto (mejora comprensión)
   - Esfuerzo: Medio (2-3 días)
   - Riesgo: Bajo

4. **Añadir Índice de Estabilidad Frontal (SIF)** ✅
   - Impacto: Medio (nueva funcionalidad)
   - Esfuerzo: Medio (2-3 días)
   - Riesgo: Bajo

5. **Generación de informes Word** ✅
   - Impacto: Alto (mejora profesionalismo)
   - Esfuerzo: Medio (4-5 días)
   - Riesgo: Bajo

### Baja Prioridad (Optimizaciones)

6. **Almacenar parámetros físicos del vehículo** ✅
   - Impacto: Medio (permite personalización)
   - Esfuerzo: Medio (2-3 días)
   - Riesgo: Bajo

7. **Media móvil de velocidad angular** ✅
   - Impacto: Bajo (mejora visualización)
   - Esfuerzo: Bajo (1 día)
   - Riesgo: Bajo

8. **Mejorar visualización con múltiples ejes** ✅
   - Impacto: Medio (mejora UX)
   - Esfuerzo: Medio (3-4 días)
   - Riesgo: Bajo

---

## 7. CONCLUSIÓN

Las 3 aplicaciones externas ofrecen funcionalidades valiosas que pueden mejorar significativamente DobackSoft:

1. **cabina.txt**: Lógica de cálculo, compensación de drift, sistema de alertas
2. **fire-truck**: Validación robusta, gestión de sesiones, transmisión FTP
3. **GENERADOR INFORMES**: Clasificación descriptiva, generación de informes, visualización mejorada

**Acciones inmediatas recomendadas:**
1. Verificar lógica de dirección de giro con datos reales
2. Añadir validación de magnitud de aceleración
3. Implementar clasificación descriptiva de eventos
4. Añadir generación de informes Word

**Sin modificar las aplicaciones originales**, podemos extraer y adaptar estas funcionalidades para mejorar DobackSoft.

---

**Fin del análisis**
