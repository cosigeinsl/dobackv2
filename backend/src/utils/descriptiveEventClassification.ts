/**
 * Clasificación Descriptiva de Eventos
 *
 * Basado en el GENERADOR INFORMES (app.py líneas 110-140)
 * Clasifica eventos en 6 tipos descriptivos basándose en patrones dinámicos.
 *
 * FIX FÍSICO (2026-04-23): el campo antes llamado `gz` se renombró a
 * `yawRate` porque el yaw rate validado del sistema vive en `gy`, no en `gz`.
 * Los callers deben alimentar este campo desde `m[DYNAMIC_ROTATION_AXIS]`.
 */

export type DescriptiveEventType =
    | 'CURVA_RAPIDA'
    | 'PENDIENTE_LATERAL'
    | 'ROTONDA_GIRO_SOSTENIDO'
    | 'CONTRAMANILLAR_ZIGZAG'
    | 'BACHE_TERRENO_IRREGULAR'
    | 'COMBINACION_LEVE';

export interface EventWindow {
    /** Aceleración lateral (ay) en m/s². */
    ay: number[];
    /** Velocidad angular alrededor del eje vertical (yaw rate) en rad/s o °/s.
     * Validado: corresponde al campo físico `gy` del CSV. */
    yawRate: number[];
    /** Inclinación lateral (roll) en grados. */
    roll: number[];
    /** Duración en número de muestras. */
    duration: number;
}

export interface DescriptiveClassificationResult {
    /** Tipo descriptivo del evento */
    type: DescriptiveEventType;
    /** Descripción legible en español */
    description: string;
    /** Confianza de la clasificación (0-1) */
    confidence: number;
}

/**
 * Clasifica un evento descriptivamente basándose en patrones dinámicos
 * 
 * @param window Ventana de datos del evento
 * @returns Clasificación descriptiva
 */
export function classifyEventDescriptively(
    window: EventWindow
): DescriptiveClassificationResult {
    const { ay, yawRate: gz, roll, duration } = window;

    // Calcular estadísticas de la ventana
    const meanAy = Math.abs(ay.reduce((sum, v) => sum + Math.abs(v), 0) / ay.length);
    const meanGz = Math.abs(gz.reduce((sum, v) => sum + Math.abs(v), 0) / gz.length);
    const meanRoll = Math.abs(roll.reduce((sum, v) => sum + Math.abs(v), 0) / roll.length);
    const maxAy = Math.max(...ay.map(Math.abs));
    const maxRoll = Math.max(...roll.map(Math.abs));
    const yawRange = Math.max(...gz) - Math.min(...gz);

    // Convertir gz a rad/s si está en °/s (asumiendo que > 100 está en °/s)
    const gzThreshold = Math.max(...gz.map(Math.abs)) > 100 ? 8 * (Math.PI / 180) : 8; // 8 rad/s o 8°/s
    const meanGzNormalized = meanGz > 100 ? meanGz * (Math.PI / 180) : meanGz;

    // 1. Curva rápida (alto esfuerzo lateral)
    // Condición: mean_ay > 0.8 m/s² Y mean_gz > 8 rad/s
    if (meanAy > 0.8 && meanGzNormalized > gzThreshold) {
        return {
            type: 'CURVA_RAPIDA',
            description: 'Curva rápida (alto esfuerzo lateral)',
            confidence: Math.min(1.0, (meanAy / 0.8) * (meanGzNormalized / gzThreshold) * 0.5)
        };
    }

    // 2. Pendiente lateral / apoyo prolongado
    // Condición: mean_roll > 15° Y mean_gz < 5 rad/s
    const gzLowThreshold = meanGz > 100 ? 5 * (Math.PI / 180) : 5;
    if (meanRoll > 15 && meanGzNormalized < gzLowThreshold) {
        return {
            type: 'PENDIENTE_LATERAL',
            description: 'Pendiente lateral / apoyo prolongado',
            confidence: Math.min(1.0, (meanRoll / 15) * 0.6)
        };
    }

    // 3. Rotonda / giro sostenido
    // Condición: dur > 120 muestras Y mean_gz > 8 rad/s Y mean_roll > 10°
    if (duration > 120 && meanGzNormalized > gzThreshold && meanRoll > 10) {
        return {
            type: 'ROTONDA_GIRO_SOSTENIDO',
            description: 'Rotonda / giro sostenido',
            confidence: Math.min(1.0, (duration / 120) * 0.5 * (meanRoll / 10) * 0.5)
        };
    }

    // 4. Contramanillar / zigzag
    // Condición: max(|ay|) > 0.45 m/s² Y yaw_range > 20 rad/s Y dur < 120 muestras
    const yawRangeNormalized = yawRange > 100 ? yawRange * (Math.PI / 180) : yawRange;
    if (maxAy > 0.45 && yawRangeNormalized > 20 && duration < 120) {
        return {
            type: 'CONTRAMANILLAR_ZIGZAG',
            description: 'Contramanillar / zigzag',
            confidence: Math.min(1.0, (maxAy / 0.45) * (yawRangeNormalized / 20) * 0.5)
        };
    }

    // 5. Bache / terreno irregular
    // Condición: max(|roll|) > 10° Y mean_gz < 5 rad/s
    if (maxRoll > 10 && meanGzNormalized < gzLowThreshold) {
        return {
            type: 'BACHE_TERRENO_IRREGULAR',
            description: 'Bache / terreno irregular',
            confidence: Math.min(1.0, (maxRoll / 10) * 0.6)
        };
    }

    // 6. Combinación leve (default)
    return {
        type: 'COMBINACION_LEVE',
        description: 'Combinación leve',
        confidence: 0.5
    };
}

/**
 * Obtiene descripción legible del tipo descriptivo
 */
export function getDescriptiveTypeLabel(type: DescriptiveEventType): string {
    const labels: Record<DescriptiveEventType, string> = {
        CURVA_RAPIDA: 'Curva rápida (alto esfuerzo lateral)',
        PENDIENTE_LATERAL: 'Pendiente lateral / apoyo prolongado',
        ROTONDA_GIRO_SOSTENIDO: 'Rotonda / giro sostenido',
        CONTRAMANILLAR_ZIGZAG: 'Contramanillar / zigzag',
        BACHE_TERRENO_IRREGULAR: 'Bache / terreno irregular',
        COMBINACION_LEVE: 'Combinación leve'
    };
    return labels[type];
}
