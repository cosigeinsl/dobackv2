/**
 * ✅ PLASMA: Calculadores de Confianza
 * 
 * Funciones puras para calcular confianza de eventos y mediciones.
 * Extraídas para facilitar testing.
 */

export interface EventConfidenceParams {
    gpsQuality: number;              // Porcentaje GPS válido (0-100)
    gpsProximitySeconds: number | null; // Diferencia temporal con GPS (segundos)
    siQuality: 'validated' | 'raw';
    gpsSatellites?: number | null;
    gpsHdop?: number | null;
    interpolatedGPS?: boolean;
}

/**
 * Calcula la confianza de un evento basado en calidad de datos
 */
export function calculateEventConfidence(params: EventConfidenceParams): number {
    let confidence = 0.7; // Base de confianza
    
    // GPS quality (0-1) - máximo 15% de confianza
    if (params.gpsQuality > 0) {
        confidence += (params.gpsQuality / 100) * 0.15;
    } else {
        // Sin GPS: confianza base más baja
        confidence = 0.6;
    }
    
    // GPS proximity - más cercano = más confianza
    if (params.gpsProximitySeconds !== null) {
        if (params.gpsProximitySeconds <= 5) {
            confidence += 0.1; // GPS muy cercano (≤5s)
        } else if (params.gpsProximitySeconds <= 15) {
            confidence += 0.05; // GPS cercano (≤15s)
        } else if (params.gpsProximitySeconds <= 30) {
            confidence += 0.02; // GPS en ventana (≤30s)
        }
    }
    
    // SI quality - validado es más confiable
    if (params.siQuality === 'validated') {
        confidence += 0.05;
    }
    
    // GPS quality indicators (si disponibles)
    if (params.gpsSatellites !== null && params.gpsSatellites !== undefined) {
        if (params.gpsSatellites >= 8) confidence += 0.03;
        else if (params.gpsSatellites >= 6) confidence += 0.02;
        else if (params.gpsSatellites >= 4) confidence += 0.01;
    }
    
    if (params.gpsHdop !== null && params.gpsHdop !== undefined) {
        if (params.gpsHdop < 1.0) confidence += 0.02;
        else if (params.gpsHdop < 2.0) confidence += 0.01;
    }
    
    // Penalizar si GPS es interpolado
    if (params.interpolatedGPS) {
        confidence -= 0.05;
    }
    
    // Asegurar rango [0, 1]
    return Math.max(0.0, Math.min(1.0, confidence));
}

/**
 * Calcula la confianza de una medición GPS
 */
export function calculateGPSConfidence(
    satellites: number,
    hdop: number,
    speed: number
): number {
    let confidence = 0.5; // Base
    
    // Satélites: más = mejor (máximo 0.3)
    if (satellites >= 8) confidence += 0.3;
    else if (satellites >= 6) confidence += 0.2;
    else if (satellites >= 4) confidence += 0.1;
    else if (satellites < 4) confidence -= 0.1; // Penalizar si < 4 satélites
    
    // HDOP: menor = mejor (máximo 0.15)
    if (hdop < 1.0) confidence += 0.15;
    else if (hdop < 2.0) confidence += 0.1;
    else if (hdop < 3.0) confidence += 0.05;
    else if (hdop >= 5.0) confidence -= 0.1; // Penalizar si HDOP muy alto
    
    // Velocidad razonable (máximo 0.05)
    if (speed >= 0 && speed <= 200) confidence += 0.05;
    else if (speed > 200) confidence -= 0.2; // Penalizar velocidades imposibles
    
    // Asegurar rango [0, 1]
    return Math.max(0.0, Math.min(1.0, confidence));
}

/**
 * Calcula la confianza de una medición de estabilidad
 */
export function calculateStabilityConfidence(
    si: number,
    siValidated: boolean
): number {
    let confidence = 0.7; // Base
    
    // SI válido (0-1) y validado
    if (siValidated && si >= 0 && si <= 1) {
        confidence += 0.2; // SI validado es más confiable
    } else if (si >= 0 && si <= 1) {
        confidence += 0.1; // SI en rango pero no validado
    } else {
        confidence -= 0.2; // SI fuera de rango
    }
    
    // SI en rango típico (0.5-1.0) aumenta confianza
    if (si >= 0.5 && si <= 1.0) {
        confidence += 0.1;
    }
    
    // Asegurar rango [0, 1]
    return Math.max(0.0, Math.min(1.0, confidence));
}
