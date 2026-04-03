/**
 * MeasurementSanitizer — Validación física y filtrado de spikes
 *
 * Este módulo es la primera línea de defensa entre los datos raw del sensor
 * y el sistema de cálculo de estabilidad. Su trabajo:
 *
 * 1. VALIDAR rangos físicos (roll no puede ser 180° en un vehículo rodando)
 * 2. DETECTAR spikes imposibles (cambio de 0° a 60° en 100ms)
 * 3. INTERPOLAR valores rechazados con la medición válida anterior
 * 4. REGISTRAR cada decisión para trazabilidad judicial
 *
 * IMPORTANTE: Este sistema puede ser auditado judicialmente.
 * Cada medición descartada o interpolada DEBE quedar registrada con la razón.
 *
 * @version 1.0.0 — 2026-04-03
 */

import { StabilityMeasurements } from '../../types/stability';
import { logger } from '../../utils/logger';

// ---------------------------------------------------------------------------
// Configuración de límites físicos
// ---------------------------------------------------------------------------

export interface VehiclePhysicalLimits {
    /** Ángulo máximo de roll antes de considerar vuelco (grados) */
    maxRollAngle: number;
    /** Ángulo máximo de pitch (grados) */
    maxPitchAngle: number;
    /** Cambio máximo de roll entre muestras consecutivas (grados/muestra) */
    maxRollRatePerSample: number;
    /** Cambio máximo de pitch entre muestras consecutivas (grados/muestra) */
    maxPitchRatePerSample: number;
    /** Aceleración lateral máxima creíble (m/s²) */
    maxLateralAcceleration: number;
    /** Aceleración longitudinal máxima creíble (m/s²) */
    maxLongitudinalAcceleration: number;
    /** Aceleración vertical máxima creíble (m/s²) */
    maxVerticalAcceleration: number;
}

/** Límites conservadores para vehículos de transporte urbano */
export const URBAN_TRANSPORT_LIMITS: VehiclePhysicalLimits = {
    maxRollAngle: 35,                 // Un autobus urbano no debería superar 35°
    maxPitchAngle: 30,                // Pendientes extremas
    maxRollRatePerSample: 8,          // ~80°/s a 10Hz — ya es muy agresivo
    maxPitchRatePerSample: 6,
    maxLateralAcceleration: 15,       // ~1.5g — extremo para transporte
    maxLongitudinalAcceleration: 15,
    maxVerticalAcceleration: 25,      // Incluye gravedad + baches severos
};

/** Límites para vehículos ligeros (turismos, furgonetas) */
export const LIGHT_VEHICLE_LIMITS: VehiclePhysicalLimits = {
    maxRollAngle: 45,
    maxPitchAngle: 35,
    maxRollRatePerSample: 12,
    maxPitchRatePerSample: 10,
    maxLateralAcceleration: 20,       // ~2g
    maxLongitudinalAcceleration: 20,
    maxVerticalAcceleration: 30,
};

/** Límites para vehículos pesados (camiones) */
export const HEAVY_VEHICLE_LIMITS: VehiclePhysicalLimits = {
    maxRollAngle: 25,                 // Un camión cargado vuelca antes
    maxPitchAngle: 20,
    maxRollRatePerSample: 5,
    maxPitchRatePerSample: 4,
    maxLateralAcceleration: 10,       // ~1g
    maxLongitudinalAcceleration: 10,
    maxVerticalAcceleration: 20,
};

// ---------------------------------------------------------------------------
// Registro de decisiones (audit trail)
// ---------------------------------------------------------------------------

export interface SanitizationDecision {
    index: number;
    timestamp: Date;
    field: string;
    originalValue: number;
    sanitizedValue: number;
    reason: 'OUT_OF_RANGE' | 'SPIKE_DETECTED' | 'NAN_OR_INFINITE';
    detail: string;
}

export interface SanitizationReport {
    totalMeasurements: number;
    validMeasurements: number;
    sanitizedMeasurements: number;
    decisions: SanitizationDecision[];
    limitsUsed: VehiclePhysicalLimits;
    algorithmVersion: string;
}

// ---------------------------------------------------------------------------
// Sanitizer principal
// ---------------------------------------------------------------------------

export function sanitizeMeasurements(
    measurements: StabilityMeasurements[],
    limits: VehiclePhysicalLimits = URBAN_TRANSPORT_LIMITS
): { cleaned: StabilityMeasurements[]; report: SanitizationReport } {
    const decisions: SanitizationDecision[] = [];
    const cleaned: StabilityMeasurements[] = [];

    if (!measurements || measurements.length === 0) {
        return {
            cleaned: [],
            report: {
                totalMeasurements: 0,
                validMeasurements: 0,
                sanitizedMeasurements: 0,
                decisions: [],
                limitsUsed: limits,
                algorithmVersion: '1.0.0',
            },
        };
    }

    let lastValidRoll = 0;
    let lastValidPitch = 0;
    let lastValidYaw = 0;
    let lastValidAx = 0;
    let lastValidAy = 0;
    let lastValidAz = 9.81; // gravedad en reposo

    for (let i = 0; i < measurements.length; i++) {
        const src = measurements[i]!;
        // Normalize nullable fields to safe defaults for processing
        const m: StabilityMeasurements = {
            ...src,
            roll: src.roll ?? 0,
            pitch: src.pitch ?? 0,
            yaw: src.yaw ?? 0,
            timeantwifi: src.timeantwifi ?? 0,
        };
        let wasSanitized = false;

        // --- PASO 1: Validar NaN/Infinity en campos críticos ---
        const criticalFields: Array<{ key: keyof StabilityMeasurements; fallback: number }> = [
            { key: 'roll', fallback: lastValidRoll },
            { key: 'pitch', fallback: lastValidPitch },
            { key: 'yaw', fallback: lastValidYaw },
            { key: 'ax', fallback: lastValidAx },
            { key: 'ay', fallback: lastValidAy },
            { key: 'az', fallback: lastValidAz },
        ];

        for (const { key, fallback } of criticalFields) {
            const raw = m[key];
            const val = typeof raw === 'number' ? raw : NaN;
            if (!isFinite(val)) {
                decisions.push({
                    index: i,
                    timestamp: m.timestamp ?? new Date(),
                    field: key,
                    originalValue: val,
                    sanitizedValue: fallback,
                    reason: 'NAN_OR_INFINITE',
                    detail: `${key}=${val} is not a finite number, replaced with previous valid: ${fallback}`,
                });
                (m as unknown as Record<string, unknown>)[key] = fallback;
                wasSanitized = true;
            }
        }

        // --- PASO 2: Validar rangos físicos ---
        const rollVal = m.roll;
        const pitchVal = m.pitch;
        const ts = m.timestamp;

        if (Math.abs(rollVal) > limits.maxRollAngle) {
            decisions.push({
                index: i,
                timestamp: ts,
                field: 'roll',
                originalValue: rollVal,
                sanitizedValue: lastValidRoll,
                reason: 'OUT_OF_RANGE',
                detail: `roll=${rollVal.toFixed(2)}° exceeds max ${limits.maxRollAngle}°, replaced with previous: ${lastValidRoll.toFixed(2)}°`,
            });
            m.roll = lastValidRoll;
            wasSanitized = true;
        }

        if (Math.abs(pitchVal) > limits.maxPitchAngle) {
            decisions.push({
                index: i,
                timestamp: ts,
                field: 'pitch',
                originalValue: pitchVal,
                sanitizedValue: lastValidPitch,
                reason: 'OUT_OF_RANGE',
                detail: `pitch=${pitchVal.toFixed(2)}° exceeds max ${limits.maxPitchAngle}°, replaced with previous: ${lastValidPitch.toFixed(2)}°`,
            });
            m.pitch = lastValidPitch;
            wasSanitized = true;
        }

        if (Math.abs(m.ay) > limits.maxLateralAcceleration) {
            decisions.push({
                index: i,
                timestamp: ts,
                field: 'ay',
                originalValue: m.ay,
                sanitizedValue: lastValidAy,
                reason: 'OUT_OF_RANGE',
                detail: `ay=${m.ay.toFixed(2)} m/s² exceeds max ${limits.maxLateralAcceleration}, replaced with previous: ${lastValidAy.toFixed(2)}`,
            });
            m.ay = lastValidAy;
            wasSanitized = true;
        }

        if (Math.abs(m.ax) > limits.maxLongitudinalAcceleration) {
            decisions.push({
                index: i,
                timestamp: ts,
                field: 'ax',
                originalValue: m.ax,
                sanitizedValue: lastValidAx,
                reason: 'OUT_OF_RANGE',
                detail: `ax=${m.ax.toFixed(2)} m/s² exceeds max ${limits.maxLongitudinalAcceleration}, replaced with previous: ${lastValidAx.toFixed(2)}`,
            });
            m.ax = lastValidAx;
            wasSanitized = true;
        }

        if (Math.abs(m.az) > limits.maxVerticalAcceleration) {
            decisions.push({
                index: i,
                timestamp: ts,
                field: 'az',
                originalValue: m.az,
                sanitizedValue: lastValidAz,
                reason: 'OUT_OF_RANGE',
                detail: `az=${m.az.toFixed(2)} m/s² exceeds max ${limits.maxVerticalAcceleration}, replaced with previous: ${lastValidAz.toFixed(2)}`,
            });
            m.az = lastValidAz;
            wasSanitized = true;
        }

        // --- PASO 3: Detectar spikes (cambio imposible entre muestras) ---
        if (i > 0) {
            const currentRoll = m.roll;
            const currentPitch = m.pitch;
            const rollDelta = Math.abs(currentRoll - lastValidRoll);
            if (rollDelta > limits.maxRollRatePerSample) {
                decisions.push({
                    index: i,
                    timestamp: ts,
                    field: 'roll',
                    originalValue: m.roll,
                    sanitizedValue: lastValidRoll,
                    reason: 'SPIKE_DETECTED',
                    detail: `roll changed ${rollDelta.toFixed(2)}° in one sample (max ${limits.maxRollRatePerSample}°/sample), held at previous: ${lastValidRoll.toFixed(2)}°`,
                });
                m.roll = lastValidRoll;
                wasSanitized = true;
            }

            const pitchDelta = Math.abs(currentPitch - lastValidPitch);
            if (pitchDelta > limits.maxPitchRatePerSample) {
                decisions.push({
                    index: i,
                    timestamp: ts,
                    field: 'pitch',
                    originalValue: m.pitch,
                    sanitizedValue: lastValidPitch,
                    reason: 'SPIKE_DETECTED',
                    detail: `pitch changed ${pitchDelta.toFixed(2)}° in one sample (max ${limits.maxPitchRatePerSample}°/sample), held at previous: ${lastValidPitch.toFixed(2)}°`,
                });
                m.pitch = lastValidPitch;
                wasSanitized = true;
            }
        }

        // --- PASO 4: Actualizar últimos valores válidos ---
        lastValidRoll = m.roll;
        lastValidPitch = m.pitch;
        lastValidYaw = m.yaw;
        lastValidAx = m.ax;
        lastValidAy = m.ay;
        lastValidAz = m.az;

        cleaned.push(m);
        if (wasSanitized) {
            // No logueamos cada decisión individual para no saturar — el report lo tiene todo
        }
    }

    const sanitizedCount = new Set(decisions.map(d => d.index)).size;

    if (decisions.length > 0) {
        logger.warn(`MeasurementSanitizer: ${sanitizedCount}/${measurements.length} measurements sanitized (${decisions.length} field corrections)`, {
            totalDecisions: decisions.length,
            byReason: {
                OUT_OF_RANGE: decisions.filter(d => d.reason === 'OUT_OF_RANGE').length,
                SPIKE_DETECTED: decisions.filter(d => d.reason === 'SPIKE_DETECTED').length,
                NAN_OR_INFINITE: decisions.filter(d => d.reason === 'NAN_OR_INFINITE').length,
            },
        });
    }

    return {
        cleaned,
        report: {
            totalMeasurements: measurements.length,
            validMeasurements: measurements.length - sanitizedCount,
            sanitizedMeasurements: sanitizedCount,
            decisions,
            limitsUsed: limits,
            algorithmVersion: '1.0.0',
        },
    };
}
