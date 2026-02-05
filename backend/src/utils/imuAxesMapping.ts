/**
 * FASE 0: Mapping Canónico de Ejes IMU (ISM330DHCX)
 * 
 * FUENTE DE VERDAD: Firmware sur18
 * - Línea 1580: phi1 = atan(ax/az) para inclinación lateral
 * - Línea 1730: ax > 0 → derecha, ax < 0 → izquierda
 * - Línea 1690-1700: Integración de gy para roll
 * 
 * DECISIÓN TÉCNICA:
 * - Backend debe interpretar ejes EXACTAMENTE como firmware
 * - Esta tabla es la fuente única de verdad
 * - Cualquier discrepancia es un bug
 */

export interface IMUAxis {
    name: string;
    description: string;
    firmwareUsage: string;
    backendUsage: string[];
    direction: {
        positive: string;
        negative: string;
    };
    unit: string;
    range: [number, number];
    conversionFromFirmware: string;
    /** Nota adicional (ej. prioridad roll vs ax) */
    note?: string;
}

/**
 * EJES IMU ISM330DHCX - MAPEO CANÓNICO
 * 
 * Validado con:
 * - Firmware sur18 (análisis completo en FIRMWARE_DOBACK_ANALISIS_COMPLETO.md)
 * - Flujo de datos (FLUJO_DATOS_FIRMWARE_APP.md)
 * - EventDetectorWithGPS.ts (uso actual en backend)
 */
export const IMU_AXES_MAPPING: Record<string, IMUAxis> = {
    ax: {
        name: 'Aceleración Lateral',
        description: 'Componente lateral (perpendicular al eje longitudinal del vehículo)',
        firmwareUsage: 'phi1 = atan(ax/az) para SI lateral, ax > 0 = LED derecha (línea 1730)',
        backendUsage: [
            'calcularDireccionManiobra (turnDirection)',
            'detectar curvas',
            'calcular phi1 (inclinación lateral)'
        ],
        direction: {
            positive: 'Derecha (inclinación hacia derecha → riesgo vuelco derecha)',
            negative: 'Izquierda (inclinación hacia izquierda → riesgo vuelco izquierda)'
        },
        note: 'IMPORTANTE: El firmware usa ax como inclinación del vehículo, no como dirección de giro. ax > 0 significa que el vehículo está inclinado hacia la DERECHA, lo que indica riesgo de vuelco a la DERECHA. ACTUALIZACIÓN 2026-01-XX: Se usa roll como prioridad para calcular dirección, ax solo como fallback si roll no está disponible.',
        unit: 'm/s²',
        range: [-39.2, 39.2],  // ±4g con g=9.81
        conversionFromFirmware: 'mg / 100 = m/s²'
    },
    
    ay: {
        name: 'Aceleración Longitudinal',
        description: 'Componente en dirección de marcha (adelante/atrás)',
        firmwareUsage: 'phi1F = atan(ay/az) para vuelco frontal (SIF)',
        backendUsage: [
            'detectar frenadas (ay < -3.0)',
            'detectar aceleraciones (ay > 3.0)',
            'calcular pitchAngle'
        ],
        direction: {
            positive: 'Adelante (aceleración)',
            negative: 'Atrás (frenada/desaceleración)'
        },
        unit: 'm/s²',
        range: [-39.2, 39.2],
        conversionFromFirmware: 'mg / 100 = m/s²'
    },
    
    az: {
        name: 'Aceleración Vertical',
        description: 'Componente vertical (arriba/abajo)',
        firmwareUsage: 'Denominador en atan(ax/az) y atan(ay/az) para roll y pitch',
        backendUsage: [
            'detectar impactos/baches (|az| > 14.7 m/s²)',
            'calcular rollAngle: atan(-ax/az)',
            'calcular pitchAngle: atan(ay/az)',
            'magnitud aceleración total'
        ],
        direction: {
            positive: 'Arriba (contra gravedad)',
            negative: 'Abajo (con gravedad)'
        },
        unit: 'm/s²',
        range: [-39.2, 39.2],
        conversionFromFirmware: 'mg / 100 = m/s²'
    },
    
    gx: {
        name: 'Velocidad Angular Pitch',
        description: 'Velocidad de rotación sobre eje lateral (nariz arriba/abajo)',
        firmwareUsage: 'Integración para pitch (línea 1690): pitch += gx * cos(phi) - gz * sin(phi)',
        backendUsage: [
            'detectar deriva (DERIVA_PELIGROSA si |gx| > 45°/s)',
            'detectar vuelco inminente (|gx| > 30°/s)'
        ],
        direction: {
            positive: 'Nariz arriba (pitch up)',
            negative: 'Nariz abajo (pitch down)'
        },
        unit: '°/s',
        range: [-125, 125],  // ±125 dps del ISM330
        conversionFromFirmware: 'Directo (sin conversión)'
    },
    
    gy: {
        name: 'Velocidad Angular Roll',
        description: 'Velocidad de rotación sobre eje longitudinal (balanceo lateral)',
        firmwareUsage: 'Componente dinámico en SI: k2 * (gyavg / wcrit)² (línea 1580)',
        backendUsage: [
            'calcular SI (componente dinámico)',
            'integración para roll',
            'detectar transferencia de carga',
            'media móvil (10 muestras) para gyavg'
        ],
        direction: {
            positive: 'Lado derecho abajo (roll right)',
            negative: 'Lado izquierdo abajo (roll left)'
        },
        unit: '°/s',
        range: [-125, 125],
        conversionFromFirmware: 'Directo (sin conversión)'
    },
    
    gz: {
        name: 'Velocidad Angular Yaw',
        description: 'Velocidad de rotación sobre eje vertical (giro en plano horizontal)',
        firmwareUsage: 'Integración para yaw (línea 1688): yaw += gx * sin(phi)/cos(theta) + gz * cos(phi)/cos(theta)',
        backendUsage: [
            'detectar zona inestable',
            'integración para yaw',
            'detectar giros cerrados'
        ],
        direction: {
            positive: 'Giro a la derecha (clockwise visto desde arriba)',
            negative: 'Giro a la izquierda (counterclockwise)'
        },
        unit: '°/s',
        range: [-125, 125],
        conversionFromFirmware: 'Directo (sin conversión)'
    }
};

/**
 * ÁNGULOS CALCULADOS (derivados de aceleraciones + giroscopios)
 */
export const CALCULATED_ANGLES = {
    roll: {
        name: 'Ángulo de Balanceo (Roll)',
        description: 'Inclinación lateral del vehículo',
        firmwareFormula: 'atan(-ax/az) * 180/PI + integración de gy',
        firmwareCode: 'Línea 1692: roll = roll + gy * 1 + gx * sin(phi)*tan(theta) + gz * cos(phi)*tan(theta)',
        backendValidation: 'Debe coincidir con atan(-ax/az) dentro de ±30° si |ax| > 5 m/s²',
        unit: '°',
        range: [-90, 90]
    },
    
    pitch: {
        name: 'Ángulo de Cabeceo (Pitch)',
        description: 'Inclinación frontal del vehículo (nariz arriba/abajo)',
        firmwareFormula: 'atan(ay/az) * 180/PI + integración de gx',
        firmwareCode: 'Línea 1690: pitch = pitch + gx * cos(phi) - gz * sin(phi)',
        backendValidation: 'Debe coincidir con atan(ay/az) dentro de ±30° si |ay| > 5 m/s²',
        unit: '°',
        range: [-90, 90]
    },
    
    yaw: {
        name: 'Ángulo de Guiñada (Yaw)',
        description: 'Orientación del vehículo en plano horizontal',
        firmwareFormula: 'Integración pura de gz + gx + corrección',
        firmwareCode: 'Línea 1688: yaw = yaw + gx * sin(phi)/cos(theta) + gz * cos(phi)/cos(theta)',
        backendValidation: 'No validable directamente (deriva acumulativa)',
        unit: '°',
        range: [-180, 180]
    }
};

/**
 * VALIDACIÓN DE COHERENCIA EJES
 * 
 * Verifica que roll/pitch calculados coinciden con aceleraciones medidas
 */
export interface AxesCoherenceResult {
    isValid: boolean;
    errors: string[];
    warnings: string[];
}

export function validateAxesCoherence(measurement: {
    ax: number;
    ay: number;
    az: number;
    roll: number;
    pitch: number;
}): AxesCoherenceResult {
    const errors: string[] = [];
    const warnings: string[] = [];
    
    // 1. Validar rangos físicos
    if (Math.abs(measurement.ax) > 40) {
        errors.push(`ax fuera de rango físico: ${measurement.ax} m/s² (máx ±39.2)`);
    }
    
    if (Math.abs(measurement.ay) > 40) {
        errors.push(`ay fuera de rango físico: ${measurement.ay} m/s² (máx ±39.2)`);
    }
    
    if (Math.abs(measurement.az) > 40) {
        errors.push(`az fuera de rango físico: ${measurement.az} m/s² (máx ±39.2)`);
    }
    
    // 2. Validar coherencia roll vs ax/az
    // roll = atan(-ax/az) (en estática)
    if (Math.abs(measurement.az) > 5) {  // Evitar división por cero
        const rollFromAccel = Math.atan2(-measurement.ax, measurement.az) * 180 / Math.PI;
        const rollDiff = Math.abs(rollFromAccel - measurement.roll);
        
        // Si ax es significativo y roll no coincide (>30°), advertir
        if (Math.abs(measurement.ax) > 5 && rollDiff > 30) {
            warnings.push(
                `Incoherencia roll: medido=${measurement.roll.toFixed(1)}° ` +
                `vs calculado=${rollFromAccel.toFixed(1)}° (diff=${rollDiff.toFixed(1)}°)`
            );
        }
    }
    
    // 3. Validar coherencia pitch vs ay/az
    if (Math.abs(measurement.az) > 5) {
        const pitchFromAccel = Math.atan2(measurement.ay, measurement.az) * 180 / Math.PI;
        const pitchDiff = Math.abs(pitchFromAccel - measurement.pitch);
        
        if (Math.abs(measurement.ay) > 5 && pitchDiff > 30) {
            warnings.push(
                `Incoherencia pitch: medido=${measurement.pitch.toFixed(1)}° ` +
                `vs calculado=${pitchFromAccel.toFixed(1)}° (diff=${pitchDiff.toFixed(1)}°)`
            );
        }
    }
    
    // 4. Validar magnitud total aceleración
    const accmag = Math.sqrt(
        measurement.ax ** 2 + 
        measurement.ay ** 2 + 
        measurement.az ** 2
    );
    
    // En reposo o movimiento uniforme, |accmag| debería estar cerca de g (9.81 m/s²)
    if (accmag < 5 || accmag > 50) {
        warnings.push(`Magnitud aceleración anómala: ${accmag.toFixed(1)} m/s² (esperado ~9.8)`);
    }
    
    return {
        isValid: errors.length === 0,
        errors,
        warnings
    };
}

/**
 * HELPERS DE CONVERSIÓN
 */

/**
 * Calcula roll desde aceleraciones (método estático)
 * Útil para validar coherencia
 */
export function calculateRollFromAccel(ax: number, az: number): number {
    return Math.atan2(-ax, az) * 180 / Math.PI;
}

/**
 * Calcula pitch desde aceleraciones (método estático)
 */
export function calculatePitchFromAccel(ay: number, az: number): number {
    return Math.atan2(ay, az) * 180 / Math.PI;
}

/**
 * Calcula magnitud total de aceleración
 */
export function calculateAccelMagnitude(ax: number, ay: number, az: number): number {
    return Math.sqrt(ax ** 2 + ay ** 2 + az ** 2);
}
