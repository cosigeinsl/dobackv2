/**
 * Cálculos de estabilidad basados en DobackSoft V2
 * Implementación TypeScript de los algoritmos de cálculo avanzados
 */

import { ALARM_THRESHOLDS, DANGER_WEIGHTS, GRAVITY } from '../config/stabilityConfig';
import type { Alarm, DangerInfo, StabilityMetrics, TrendInfo } from '../types/stability';

/** Datos de telemetría usados en cálculos de estabilidad (roll, lateral_acc, etc.) */
interface StabilityTelemetryInput {
    timestamp: string;
    roll_angle?: number;
    pitch_angle?: number;
    lateral_acc?: number;
    acceleration_x?: number;
    acceleration_z?: number;
    speed?: number;
    [key: string]: unknown;
}
import { logger } from '../utils/logger';

interface StabilityInput {
    lateral_acc?: number;
    roll_angle?: number;
    pitch_angle?: number;
    speed?: number;
    track_width: number;
    cg_height: number;
    wheelbase?: number;
    mass?: number;
}

/**
 * Calcula el Lateral Transfer Ratio (LTR)
 * Mide la transferencia lateral de carga que podría causar vuelco
 */
export function calculateLTR(input: StabilityInput): number {
    const {
        lateral_acc = 0,
        roll_angle = 0,
        track_width,
        cg_height
    } = input;

    if (!track_width || !cg_height) {
        throw new Error('track_width y cg_height son requeridos para calcular LTR');
    }

    // Validar rangos
    if (track_width <= 0 || track_width > 5.0) {
        throw new Error(`Ancho de vía inválido: ${track_width}`);
    }

    if (cg_height <= 0 || cg_height > 3.0) {
        throw new Error(`Altura del CG inválida: ${cg_height}`);
    }

    // Cálculo LTR según la fórmula actualizada
    let ltr = (2 * cg_height * lateral_acc) / (track_width * GRAVITY);
    ltr += Math.sin(roll_angle * Math.PI / 180); // Convertir grados a radianes

    return Math.min(Math.max(ltr, -1.0), 1.0); // Normalizar entre -1 y 1
}

/**
 * Calcula el Static Stability Factor (SSF)
 * Mide la estabilidad estática del vehículo, mayor es mejor
 */
export function calculateSSF(input: StabilityInput): number {
    const { track_width, cg_height } = input;

    if (!track_width || !cg_height) {
        throw new Error('track_width y cg_height son requeridos para calcular SSF');
    }

    if (cg_height === 0) return 10.0; // Evitar división por cero

    // Cálculo SSF
    return track_width / (2 * cg_height);
}

/**
 * Calcula el Dynamic Rollover Stability (DRS)
 * Mide la estabilidad dinámica ante vuelcos, mayor es mejor
 */
export function calculateDRS(input: StabilityInput): number {
    const {
        lateral_acc = 0,
        speed = 0,
        track_width,
        cg_height
    } = input;

    if (!track_width || !cg_height) {
        throw new Error('track_width y cg_height son requeridos para calcular DRS');
    }

    // Velocidad en m/s
    const speedMS = speed / 3.6;

    // Factor de corrección basado en la velocidad
    const velocityFactor = Math.min(Math.max(speedMS / 30, 0), 1);

    // Cálculo DRS
    const staticStability = track_width / (2 * cg_height);
    const dynamicFactor = 1 - (Math.abs(lateral_acc) / GRAVITY) * velocityFactor;

    return staticStability * dynamicFactor;
}

/**
 * Calcula el nivel general de peligrosidad
 * Devuelve un valor entre 0 y 1, donde 1 es máximo peligro
 */
export function calculateDangerLevel(
    ltr: number,
    ssf: number,
    drs: number
): number {
    // Normalizar valores
    const ltrNorm = Math.abs(ltr);
    const ssfNorm = Math.min(ssf / 2.0, 1.0);  // SSF típicamente entre 0 y 2
    const drsNorm = Math.min(Math.max(drs, 0), 1.0);

    // Calcular nivel de peligrosidad según pesos configurados
    const dangerLevel = (
        DANGER_WEIGHTS.ltr * ltrNorm +
        DANGER_WEIGHTS.ssf * (1 - ssfNorm) +  // Invertir SSF (menor es peor)
        DANGER_WEIGHTS.drs * (1 - drsNorm)    // Invertir DRS (menor es peor)
    );

    return Math.min(Math.max(dangerLevel, 0), 1.0);  // Normalizar entre 0 y 1
}

/**
 * Obtiene todas las métricas de estabilidad para un punto de datos
 */
export function getStabilityMetrics(
    telemetryData: StabilityTelemetryInput,
    vehicleConfig: { track_width: number; cg_height: number }
): StabilityMetrics & { ltr: number; ssf: number; drs: number; dangerLevel: number; timestamp: string } {
    // Calcular métricas individuales
    const ltr = calculateLTR({
        lateral_acc: telemetryData.lateral_acc,
        roll_angle: telemetryData.roll_angle,
        track_width: vehicleConfig.track_width,
        cg_height: vehicleConfig.cg_height
    });

    const ssf = calculateSSF({
        track_width: vehicleConfig.track_width,
        cg_height: vehicleConfig.cg_height
    });

    const drs = calculateDRS({
        lateral_acc: telemetryData.lateral_acc,
        speed: telemetryData.speed,
        track_width: vehicleConfig.track_width,
        cg_height: vehicleConfig.cg_height
    });

    // Calcular nivel de peligrosidad
    const dangerLevel = calculateDangerLevel(ltr, ssf, drs);

    return {
        ltr,
        ssf,
        drs,
        dangerLevel,
        timestamp: telemetryData.timestamp,
        overallStability: (1 - dangerLevel) * 100,
        lateralAcceleration: { max: Math.abs(telemetryData.lateral_acc ?? 0), avg: 0, std: 0 },
        longitudinalAcceleration: { max: Math.abs(telemetryData.acceleration_x ?? 0), avg: 0, std: 0 },
        verticalAcceleration: { max: Math.abs(telemetryData.acceleration_z ?? -1), avg: 0, std: 0 },
        stabilityIndex: (1 - dangerLevel) * 100,
        riskLevel: dangerLevel >= 0.9 ? 'critical' : dangerLevel >= 0.5 ? 'high' : 'low',
        instabilityCount: 0,
        criticalEventsCount: 0
    } as StabilityMetrics & { ltr: number; ssf: number; drs: number; dangerLevel: number; timestamp: string };
}

/**
 * Verifica condiciones de alarma en los datos de telemetría
 */
export function checkAlarms(
    telemetryData: StabilityTelemetryInput,
    vehicleConfig: { track_width: number; cg_height: number }
): Alarm[] {
    const alarms: Alarm[] = [];

    try {
        // Obtener métricas
        const metrics = getStabilityMetrics(telemetryData, vehicleConfig);
        const ltr = Math.abs(metrics.ltr);
        const _ssf = metrics.ssf;
        const _drs = metrics.drs;
        const roll_angle = Math.abs(telemetryData.roll_angle ?? 0);
        const lateral_acc = Math.abs(telemetryData.lateral_acc ?? 0);

        const toAlarm = (id: string, type: string, severity: 'low' | 'medium' | 'high' | 'critical', desc: string): Alarm => ({
            id,
            vehicleId: '',
            type,
            severity,
            message: desc,
            timestamp: telemetryData.timestamp,
            acknowledged: false,
            resolved: false
        });

        // Verificar LTR
        if (ltr >= ALARM_THRESHOLDS.ltr.critical) {
            alarms.push(toAlarm(`ltr-${telemetryData.timestamp}`, 'LTR', 'critical', 'LTR crítico - Riesgo de vuelco inminente'));
        } else if (ltr >= ALARM_THRESHOLDS.ltr.danger) {
            alarms.push(toAlarm(`ltr-${telemetryData.timestamp}`, 'LTR', 'high', 'LTR peligroso - Alta transferencia de carga'));
        } else if (ltr >= ALARM_THRESHOLDS.ltr.warning) {
            alarms.push(toAlarm(`ltr-${telemetryData.timestamp}`, 'LTR', 'medium', 'LTR elevado - Precaución recomendada'));
        }

        // Verificar ángulo de rolido (roll)
        if (roll_angle >= ALARM_THRESHOLDS.roll_angle.critical) {
            alarms.push(toAlarm(`roll-${telemetryData.timestamp}`, 'ROLL', 'critical', 'Ángulo de rolido crítico'));
        } else if (roll_angle >= ALARM_THRESHOLDS.roll_angle.danger) {
            alarms.push(toAlarm(`roll-${telemetryData.timestamp}`, 'ROLL', 'high', 'Ángulo de rolido peligroso'));
        } else if (roll_angle >= ALARM_THRESHOLDS.roll_angle.warning) {
            alarms.push(toAlarm(`roll-${telemetryData.timestamp}`, 'ROLL', 'medium', 'Ángulo de rolido elevado'));
        }

        // Verificar aceleración lateral
        if (lateral_acc >= ALARM_THRESHOLDS.lateral_acc.critical) {
            alarms.push(toAlarm(`lat_acc-${telemetryData.timestamp}`, 'LATERAL_ACC', 'critical', 'Aceleración lateral crítica'));
        } else if (lateral_acc >= ALARM_THRESHOLDS.lateral_acc.danger) {
            alarms.push(toAlarm(`lat_acc-${telemetryData.timestamp}`, 'LATERAL_ACC', 'high', 'Aceleración lateral peligrosa'));
        } else if (lateral_acc >= ALARM_THRESHOLDS.lateral_acc.warning) {
            alarms.push(toAlarm(`lat_acc-${telemetryData.timestamp}`, 'LATERAL_ACC', 'medium', 'Aceleración lateral elevada'));
        }

        return alarms;
    } catch (error) {
        logger.error('Error checking alarms:', error);
        return [];
    }
}

/**
 * Calcula la tendencia del nivel de peligrosidad
 */
export function calculateDangerTrend(
    telemetryData: StabilityTelemetryInput[],
    vehicleConfig: { track_width: number; cg_height: number }
): TrendInfo {
    if (telemetryData.length < 10) {
        return { direction: 'stable', magnitude: 0, confidence: 0 };
    }

    const recentData = telemetryData.slice(-10);
    const dangerLevels = recentData.map(data =>
        getStabilityMetrics(data, vehicleConfig).dangerLevel
    );

    let sumX = 0, sumY = 0, sumXY = 0, sumX2 = 0;
    const n = dangerLevels.length;
    for (let i = 0; i < n; i++) {
        sumX += i;
        sumY += dangerLevels[i];
        sumXY += i * dangerLevels[i];
        sumX2 += i * i;
    }

    const slope = (n * sumXY - sumX * sumY) / (n * sumX2 - sumX * sumX) || 0;
    const direction: 'up' | 'down' | 'stable' =
        Math.abs(slope) < 0.005 ? 'stable' : slope > 0 ? 'up' : 'down';

    return {
        direction,
        magnitude: Math.abs(slope),
        confidence: Math.min(1, Math.abs(slope) * 100)
    };
}

/**
 * Calcula información completa de peligrosidad
 */
export function calculateDangerInfo(
    telemetryData: StabilityTelemetryInput,
    vehicleConfig: { track_width: number; cg_height: number }
): DangerInfo {
    const metrics = getStabilityMetrics(telemetryData, vehicleConfig);

    let level: 'low' | 'medium' | 'high' | 'critical' = 'low';
    let message = 'Condiciones seguras';

    if (metrics.dangerLevel >= 0.9) {
        level = 'critical';
        message = 'Riesgo de vuelco crítico';
    } else if (metrics.dangerLevel >= 0.7) {
        level = 'high';
        message = 'Riesgo de vuelco peligroso';
    } else if (metrics.dangerLevel >= 0.5) {
        level = 'medium';
        message = 'Riesgo de vuelco moderado';
    }

    return {
        level,
        message,
        timestamp: metrics.timestamp
    };
}

export default {
    calculateLTR,
    calculateSSF,
    calculateDRS,
    calculateDangerLevel,
    getStabilityMetrics,
    checkAlarms,
    calculateDangerTrend,
    calculateDangerInfo
}; 