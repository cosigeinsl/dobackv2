/**
 * StabilityProcessor v2 — Cálculo de métricas de estabilidad vehicular
 *
 * CAMBIOS RESPECTO A v1 (audit B2-v1, 2026-04-03):
 * - SSF parametrizable por vehículo (era constante 1.5 para todos)
 * - Procesamiento por VENTANA temporal (era solo última medición)
 * - Validación NaN/Infinity en cada cálculo individual
 * - Trazabilidad: metadata con versión, parámetros, calidad
 * - Integración con MeasurementSanitizer para filtrado de spikes
 *
 * CONTEXTO LEGAL: Este sistema puede ser auditado judicialmente.
 * Cada resultado debe ser reproducible a partir de los datos de entrada
 * y los parámetros documentados.
 *
 * @version 2.0.0
 */

import { StabilityMeasurements, StabilityMetrics } from '../types/stability';
import { logger } from '../utils/logger';

// ---------------------------------------------------------------------------
// Parámetros del vehículo (antes hardcoded, ahora configurables)
// ---------------------------------------------------------------------------

export interface VehicleStabilityParams {
    /** Ancho de vía del vehículo en metros (distancia entre ruedas del mismo eje) */
    trackWidth: number;
    /** Altura del centro de gravedad en metros */
    cgHeight: number;
    /** Nombre/ID del vehículo (para trazabilidad) */
    vehicleId?: string;
}

/** Valores por defecto — DEBEN ser sobreescritos con datos reales del vehículo */
export const DEFAULT_VEHICLE_PARAMS: VehicleStabilityParams = {
    trackWidth: 1.8,
    cgHeight: 0.6,
};

// ---------------------------------------------------------------------------
// Metadata de trazabilidad
// ---------------------------------------------------------------------------

export interface StabilityProcessingMeta {
    algorithmVersion: string;
    vehicleParams: VehicleStabilityParams;
    windowSize: number;
    measurementsProcessed: number;
    quality: 'FULL' | 'DEGRADED' | 'FAILED';
    qualityNotes: string[];
}

// ---------------------------------------------------------------------------
// Resultado extendido con trazabilidad
// ---------------------------------------------------------------------------

export interface StabilityResult {
    metrics: StabilityMetrics;
    meta: StabilityProcessingMeta;
}

// ---------------------------------------------------------------------------
// Constantes
// ---------------------------------------------------------------------------

const GRAVITY = 9.81;
const ALGORITHM_VERSION = '2.0.0';

/**
 * Tamaño de ventana por defecto para cálculos estadísticos.
 * Usa las últimas N mediciones para calcular medianas y promedios.
 * A 10Hz, 10 muestras = 1 segundo de datos.
 */
const DEFAULT_WINDOW_SIZE = 10;

// ---------------------------------------------------------------------------
// Processor
// ---------------------------------------------------------------------------

export class StabilityProcessor {
    private readonly vehicleParams: VehicleStabilityParams;
    private readonly windowSize: number;

    constructor(
        vehicleParams: VehicleStabilityParams = DEFAULT_VEHICLE_PARAMS,
        windowSize: number = DEFAULT_WINDOW_SIZE
    ) {
        this.vehicleParams = vehicleParams;
        this.windowSize = windowSize;
    }

    /**
     * Procesa un array de mediciones y retorna métricas + metadata de trazabilidad.
     *
     * CAMBIO v2: Usa una ventana de las últimas N mediciones para calcular
     * medianas (robustas a outliers) en vez de solo la última muestra.
     */
    public processMeasurements(measurements: StabilityMeasurements[], gpsSpeed?: number): StabilityResult {
        const qualityNotes: string[] = [];

        if (!measurements || measurements.length === 0) {
            return {
                metrics: zeroMetrics(),
                meta: {
                    algorithmVersion: ALGORITHM_VERSION,
                    vehicleParams: this.vehicleParams,
                    windowSize: this.windowSize,
                    measurementsProcessed: 0,
                    quality: 'FAILED',
                    qualityNotes: ['No measurements provided'],
                },
            };
        }

        // Tomar ventana de las últimas N mediciones
        const window = measurements.slice(-this.windowSize);
        if (window.length < this.windowSize) {
            qualityNotes.push(`Window size ${window.length} < requested ${this.windowSize}`);
        }

        // Si params son default, advertir que no son específicos del vehículo
        if (this.vehicleParams === DEFAULT_VEHICLE_PARAMS) {
            qualityNotes.push('Using DEFAULT vehicle params (trackWidth=1.8m, cgHeight=0.6m) — not vehicle-specific');
        }

        try {
            // Calcular métricas usando medianas de la ventana (robustas a outliers)
            const ltr = this.calculateLTRWindowed(window);
            const ssf = this.calculateSSF();
            const drs = this.calculateDRSWindowed(window);
            const rsc = this.calculateRSCFromLTR(ltr);
            const loadTransfer = ltr; // LTR y loadTransfer son equivalentes

            // Ángulos: mediana de la ventana (filtra spikes residuales)
            const rollAngle = median(window.map(m => m.roll));
            const pitchAngle = median(window.map(m => m.pitch));
            const yawAngle = median(window.map(m => m.yaw));

            // Aceleraciones: mediana normalizada a g's
            const lateralAcceleration = median(window.map(m => m.ay)) / GRAVITY;
            const longitudinalAcceleration = median(window.map(m => m.ax)) / GRAVITY;
            const verticalAcceleration = (median(window.map(m => m.az)) - GRAVITY) / GRAVITY;

            const metrics: StabilityMetrics = {
                ltr: clamp01(ltr),
                ssf,
                drs: clamp01(drs),
                rsc: Math.max(0, rsc),
                rollAngle,
                pitchAngle,
                yawAngle,
                speed: gpsSpeed ?? 0,
                lateralAcceleration,
                longitudinalAcceleration,
                verticalAcceleration,
                loadTransfer: clamp01(loadTransfer),
            };

            return {
                metrics,
                meta: {
                    algorithmVersion: ALGORITHM_VERSION,
                    vehicleParams: this.vehicleParams,
                    windowSize: this.windowSize,
                    measurementsProcessed: window.length,
                    quality: qualityNotes.length === 0 ? 'FULL' : 'DEGRADED',
                    qualityNotes,
                },
            };
        } catch (error) {
            const msg = error instanceof Error ? error.message : String(error);
            logger.error('StabilityProcessor.processMeasurements FAILED', {
                error: msg,
                measurementCount: measurements.length,
                vehicleParams: this.vehicleParams,
            });

            return {
                metrics: zeroMetrics(),
                meta: {
                    algorithmVersion: ALGORITHM_VERSION,
                    vehicleParams: this.vehicleParams,
                    windowSize: this.windowSize,
                    measurementsProcessed: measurements.length,
                    quality: 'FAILED',
                    qualityNotes: [...qualityNotes, `Processing error: ${msg}`],
                },
            };
        }
    }

    // -----------------------------------------------------------------------
    // Cálculos individuales — ahora con validación y ventana
    // -----------------------------------------------------------------------

    /**
     * LTR (Load Transfer Ratio) — Mediana sobre la ventana.
     * LTR = |rightLoad - leftLoad| / totalLoad
     * Rango: [0, 1]. 0 = equilibrado, 1 = todo el peso en un lado (vuelco).
     */
    private calculateLTRWindowed(window: StabilityMeasurements[]): number {
        const ltrs = window.map(m => {
            const right = (m.usciclo1 || 0) + (m.usciclo2 || 0);
            const left = (m.usciclo3 || 0) + (m.usciclo4 || 0);
            const total = right + left;
            if (total === 0 || !isFinite(total)) return 0;
            const r = Math.abs((right - left) / total);
            return isFinite(r) ? r : 0;
        });
        return median(ltrs);
    }

    /**
     * SSF (Static Stability Factor) — Depende de la geometría del vehículo.
     * SSF = trackWidth / (2 * cgHeight)
     * Valor típico: 1.0-1.5 para turismos, 0.8-1.2 para SUVs, 0.6-0.9 para camiones.
     */
    public calculateSSF(): number {
        const { trackWidth, cgHeight } = this.vehicleParams;
        if (cgHeight <= 0 || !isFinite(cgHeight) || !isFinite(trackWidth)) {
            logger.warn('Invalid vehicle params for SSF', { trackWidth, cgHeight });
            return 1.5; // Fallback conservador
        }
        return trackWidth / (2 * cgHeight);
    }

    /**
     * DRS (Dynamic Rollover Stability) — Mediana sobre la ventana.
     * DRS = 1 - |lateralAcc / (SSF * g)|
     * Rango: [0, 1]. 1 = estable, 0 = en el límite de vuelco.
     */
    private calculateDRSWindowed(window: StabilityMeasurements[]): number {
        const ssf = this.calculateSSF();
        const denominator = ssf * GRAVITY;
        if (denominator === 0) return 0;

        const drss = window.map(m => {
            if (!isFinite(m.ay)) return 0; // Sin dato válido → no se puede calcular → 0
            const latAcc = m.ay / GRAVITY;
            const r = 1.0 - Math.abs(latAcc / denominator);
            return isFinite(r) ? r : 0;
        });
        return median(drss);
    }

    /**
     * RSC (Rollover Stability Coefficient).
     * RSC = SSF * (1 - |LTR|)
     */
    private calculateRSCFromLTR(ltr: number): number {
        const ssf = this.calculateSSF();
        const result = ssf * (1.0 - Math.abs(ltr));
        return isFinite(result) ? Math.max(0, result) : 0;
    }

    // -----------------------------------------------------------------------
    // Backward compatibility — métodos públicos que existían antes
    // -----------------------------------------------------------------------

    public calculateLTR(measurement: StabilityMeasurements): number {
        const right = (measurement.usciclo1 || 0) + (measurement.usciclo2 || 0);
        const left = (measurement.usciclo3 || 0) + (measurement.usciclo4 || 0);
        const total = right + left;
        if (total === 0 || !isFinite(total)) return 0;
        const result = Math.abs((right - left) / total);
        return isFinite(result) ? clamp01(result) : 0;
    }

    public calculateDRS(measurement: StabilityMeasurements): number {
        if (!isFinite(measurement.ay)) return 0;
        const latAcc = measurement.ay / GRAVITY;
        const ssf = this.calculateSSF();
        const result = 1.0 - Math.abs(latAcc / (ssf * GRAVITY));
        return isFinite(result) ? clamp01(result) : 0;
    }

    public calculateRSC(measurement: StabilityMeasurements): number {
        const ssf = this.calculateSSF();
        const ltr = this.calculateLTR(measurement);
        const result = ssf * (1.0 - Math.abs(ltr));
        return isFinite(result) ? Math.max(0, result) : 0;
    }

    public calculateLoadTransfer(measurement: StabilityMeasurements): number {
        return this.calculateLTR(measurement);
    }
}

// ---------------------------------------------------------------------------
// Utilidades matemáticas
// ---------------------------------------------------------------------------

/** Mediana de un array — robusta a outliers, O(n log n). Filtra NaN antes de calcular. */
function median(values: number[]): number {
    const finite = values.filter(v => isFinite(v));
    if (finite.length === 0) return 0;
    const sorted = finite.sort((a, b) => a - b);
    const mid = Math.floor(sorted.length / 2);
    if (sorted.length % 2 !== 0) {
        return sorted[mid] ?? 0;
    }
    return ((sorted[mid - 1] ?? 0) + (sorted[mid] ?? 0)) / 2;
}

/** Clamp a [0, 1] */
function clamp01(v: number): number {
    return Math.max(0, Math.min(1, v));
}

/** Retorna métricas en cero (para error/vacío) */
function zeroMetrics(): StabilityMetrics {
    return {
        ltr: 0, ssf: 0, drs: 0, rsc: 0,
        rollAngle: 0, pitchAngle: 0, yawAngle: 0,
        speed: 0,
        lateralAcceleration: 0, longitudinalAcceleration: 0, verticalAcceleration: 0,
        loadTransfer: 0,
    };
}
