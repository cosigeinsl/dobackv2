/**
 * GOLDEN TESTS — Validación matemática de cálculos de estabilidad
 *
 * Estos tests verifican que los cálculos producen resultados CORRECTOS
 * comparados con valores calculados a mano con las fórmulas conocidas.
 *
 * CONTEXTO JUDICIAL: Si estos tests fallan, los cálculos de estabilidad
 * no son fiables para uso como evidencia en investigaciones de accidentes.
 *
 * Cada test documenta:
 * - Input exacto (datos del sensor)
 * - Fórmula aplicada
 * - Resultado esperado (calculado a mano)
 * - Tolerancia de error aceptable
 *
 * @version 1.0.0 — 2026-04-03
 */

import { StabilityMeasurements } from '../../types/stability';
import { StabilityProcessor, VehicleStabilityParams } from '../StabilityProcessor';
import { sanitizeMeasurements, URBAN_TRANSPORT_LIMITS, HEAVY_VEHICLE_LIMITS } from '../stability/MeasurementSanitizer';

jest.mock('../../utils/logger', () => ({
    logger: { info: jest.fn(), error: jest.fn(), warn: jest.fn(), debug: jest.fn() },
    createLogger: jest.fn(() => ({ info: jest.fn(), error: jest.fn(), warn: jest.fn(), debug: jest.fn() })),
}));

function m(overrides: Partial<StabilityMeasurements> = {}): StabilityMeasurements {
    return {
        id: 'golden-test',
        timestamp: new Date('2026-01-15T10:00:00Z'),
        sessionId: 'golden-session',
        ax: 0, ay: 0, az: 9.81,
        gx: 0, gy: 0, gz: 0,
        roll: 0, pitch: 0, yaw: 0,
        usciclo1: 5000, usciclo2: 5000, usciclo3: 5000, usciclo4: 5000,
        si: 0.95, accmag: 0, microsds: 0, timeantwifi: 0,
        ...overrides,
    };
}

// =========================================================================
// SSF — Static Stability Factor
// Fórmula: SSF = trackWidth / (2 * cgHeight)
// =========================================================================
describe('Golden: SSF (Static Stability Factor)', () => {
    it('BRP Alcobendas: trackWidth=2.1m, cgHeight=1.6m → SSF=0.656', () => {
        const brp: VehicleStabilityParams = { trackWidth: 2.1, cgHeight: 1.6 };
        const proc = new StabilityProcessor(brp);
        // Manual: 2.1 / (2 * 1.6) = 2.1 / 3.2 = 0.65625
        expect(proc.calculateSSF()).toBeCloseTo(0.656, 2);
    });

    it('Forestal: trackWidth=1.95m, cgHeight=1.3m → SSF=0.75', () => {
        const forestal: VehicleStabilityParams = { trackWidth: 1.95, cgHeight: 1.3 };
        const proc = new StabilityProcessor(forestal);
        // Manual: 1.95 / (2 * 1.3) = 1.95 / 2.6 = 0.75
        expect(proc.calculateSSF()).toBeCloseTo(0.75, 2);
    });

    it('Escala: trackWidth=2.5m, cgHeight=1.4m → SSF=0.893', () => {
        const escala: VehicleStabilityParams = { trackWidth: 2.5, cgHeight: 1.4 };
        const proc = new StabilityProcessor(escala);
        // Manual: 2.5 / (2 * 1.4) = 2.5 / 2.8 = 0.8928...
        expect(proc.calculateSSF()).toBeCloseTo(0.893, 2);
    });
});

// =========================================================================
// LTR — Load Transfer Ratio
// Fórmula: LTR = |rightLoad - leftLoad| / totalLoad
// rightLoad = usciclo1 + usciclo2, leftLoad = usciclo3 + usciclo4
// =========================================================================
describe('Golden: LTR (Load Transfer Ratio)', () => {
    it('Equilibrado perfecto: right=left → LTR=0', () => {
        const proc = new StabilityProcessor();
        const result = proc.calculateLTR(m({ usciclo1: 5000, usciclo2: 5000, usciclo3: 5000, usciclo4: 5000 }));
        // Manual: |10000-10000| / 20000 = 0
        expect(result).toBe(0);
    });

    it('Desequilibrio 60/40: right=6000, left=4000 → LTR=0.2', () => {
        const proc = new StabilityProcessor();
        const result = proc.calculateLTR(m({ usciclo1: 3000, usciclo2: 3000, usciclo3: 2000, usciclo4: 2000 }));
        // Manual: |6000-4000| / 10000 = 2000/10000 = 0.2
        expect(result).toBeCloseTo(0.2, 4);
    });

    it('Desequilibrio crítico 90/10 → LTR=0.8', () => {
        const proc = new StabilityProcessor();
        const result = proc.calculateLTR(m({ usciclo1: 4500, usciclo2: 4500, usciclo3: 500, usciclo4: 500 }));
        // Manual: |9000-1000| / 10000 = 8000/10000 = 0.8
        expect(result).toBeCloseTo(0.8, 4);
    });

    it('Carga total cero → LTR=0 (no divide por cero)', () => {
        const proc = new StabilityProcessor();
        const result = proc.calculateLTR(m({ usciclo1: 0, usciclo2: 0, usciclo3: 0, usciclo4: 0 }));
        expect(result).toBe(0);
    });
});

// =========================================================================
// DRS — Dynamic Rollover Stability
// Fórmula: DRS = 1 - |ay/g| / (SSF * g)
// =========================================================================
describe('Golden: DRS (Dynamic Rollover Stability)', () => {
    it('Sin aceleración lateral → DRS≈1.0 (máxima estabilidad)', () => {
        const brp: VehicleStabilityParams = { trackWidth: 2.1, cgHeight: 1.6 };
        const proc = new StabilityProcessor(brp);
        const result = proc.calculateDRS(m({ ay: 0 }));
        // Manual: 1 - |0/9.81| / (0.656 * 9.81) = 1 - 0 = 1.0
        expect(result).toBeCloseTo(1.0, 2);
    });

    it('BRP con ay=3.0 m/s² (curva fuerte) → DRS≈0.953', () => {
        const brp: VehicleStabilityParams = { trackWidth: 2.1, cgHeight: 1.6 };
        const proc = new StabilityProcessor(brp);
        const result = proc.calculateDRS(m({ ay: 3.0 }));
        // Manual: SSF = 0.65625
        // DRS = 1 - |3.0/9.81| / (0.65625 * 9.81) = 1 - 0.3058 / 6.4378 = 1 - 0.0475 = 0.9525
        expect(result).toBeCloseTo(0.953, 2);
    });

    it('BRP con ay=6.0 m/s² (curva peligrosa) → DRS≈0.907', () => {
        const brp: VehicleStabilityParams = { trackWidth: 2.1, cgHeight: 1.6 };
        const proc = new StabilityProcessor(brp);
        const result = proc.calculateDRS(m({ ay: 6.0 }));
        // Manual: 1 - |6.0/9.81| / (0.65625 * 9.81) = 1 - 0.6116 / 6.4378 = 1 - 0.095 = 0.905
        expect(result).toBeCloseTo(0.905, 2);
    });

    it('NaN input → DRS=0 (no propagate NaN)', () => {
        const proc = new StabilityProcessor();
        const result = proc.calculateDRS(m({ ay: NaN }));
        expect(result).toBe(0);
    });
});

// =========================================================================
// Windowed Processing — mediana filtra outliers
// =========================================================================
describe('Golden: Windowed Median Processing', () => {
    it('9 valores normales + 1 spike → mediana ignora el spike', () => {
        const normal = Array.from({ length: 9 }, () => m({ roll: 5.0, ay: 0.5 }));
        const spike = m({ roll: 89.0, ay: 15.0 }); // Imposible sin vuelco
        const measurements = [...normal, spike];

        const proc = new StabilityProcessor({ trackWidth: 2.1, cgHeight: 1.6 });
        const result = proc.processMeasurements(measurements);

        // Mediana de [5,5,5,5,5,5,5,5,5,89] = 5.0 (ignora outlier)
        expect(result.metrics.rollAngle).toBeCloseTo(5.0, 0);
    });

    it('Ventana de 1 medición → usa esa medición directamente', () => {
        const proc = new StabilityProcessor({ trackWidth: 2.1, cgHeight: 1.6 });
        const result = proc.processMeasurements([m({ roll: 7.5 })]);
        expect(result.metrics.rollAngle).toBeCloseTo(7.5, 1);
        expect(result.meta.quality).toBe('DEGRADED'); // Window < 10
    });
});

// =========================================================================
// MeasurementSanitizer — Validación física
// =========================================================================
describe('Golden: MeasurementSanitizer', () => {
    it('Roll > maxRollAngle → reemplazado con valor anterior', () => {
        const measurements = [
            m({ roll: 5.0 }),
            m({ roll: 50.0 }),  // > 35° para URBAN_TRANSPORT
            m({ roll: 6.0 }),
        ];

        const { cleaned, report } = sanitizeMeasurements(measurements, URBAN_TRANSPORT_LIMITS);

        expect(cleaned[1]!.roll).toBe(5.0); // Reemplazado con anterior
        expect(cleaned[2]!.roll).toBe(6.0); // Este es válido
        expect(report.sanitizedMeasurements).toBe(1);
        expect(report.decisions[0]!.reason).toBe('OUT_OF_RANGE');
    });

    it('Spike detection: cambio de roll > maxRollRatePerSample', () => {
        const measurements = [
            m({ roll: 5.0 }),
            m({ roll: 20.0 }), // Δ=15° > 8°/sample para URBAN
            m({ roll: 5.5 }),
        ];

        const { cleaned, report } = sanitizeMeasurements(measurements, URBAN_TRANSPORT_LIMITS);

        expect(cleaned[1]!.roll).toBe(5.0); // Spike filtrado
        expect(report.decisions.some(d => d.reason === 'SPIKE_DETECTED')).toBe(true);
    });

    it('HEAVY_VEHICLE limits son más estrictos que URBAN', () => {
        // Start near 28° to avoid spike detection (delta < maxRollRatePerSample)
        const measurements = [
            m({ roll: 24.0 }),
            m({ roll: 28.0 }), // Δ=4° (within spike limit). > 25° HEAVY, < 35° URBAN
        ];

        const heavy = sanitizeMeasurements(measurements, HEAVY_VEHICLE_LIMITS);
        const urban = sanitizeMeasurements(measurements, URBAN_TRANSPORT_LIMITS);

        // HEAVY rechaza 28° (> 25° limit), URBAN acepta (< 35° limit)
        expect(heavy.report.sanitizedMeasurements).toBe(1);
        expect(urban.report.sanitizedMeasurements).toBe(0);
    });

    it('NaN en campo crítico → reemplazado con último válido', () => {
        const measurements = [
            m({ ay: 0.5 }),
            m({ ay: NaN }),
            m({ ay: 0.6 }),
        ];

        const { cleaned, report } = sanitizeMeasurements(measurements);

        expect(cleaned[1]!.ay).toBe(0.5); // Reemplazado con anterior
        expect(report.decisions[0]!.reason).toBe('NAN_OR_INFINITE');
    });

    it('Audit trail completo con todos los campos requeridos', () => {
        const measurements = [m({ roll: 5.0 }), m({ roll: 50.0 })];
        const { report } = sanitizeMeasurements(measurements, URBAN_TRANSPORT_LIMITS);

        const decision = report.decisions[0]!;
        expect(decision.index).toBe(1);
        expect(decision.timestamp).toBeDefined();
        expect(decision.field).toBe('roll');
        expect(decision.originalValue).toBe(50.0);
        expect(decision.sanitizedValue).toBe(5.0);
        expect(decision.reason).toBeDefined();
        expect(decision.detail).toContain('exceeds max');
        expect(report.algorithmVersion).toBe('1.0.0');
        expect(report.limitsUsed).toBeDefined();
    });
});

// =========================================================================
// Traceability — metadata del procesamiento
// =========================================================================
describe('Golden: Traceability Metadata', () => {
    it('Result includes algorithm version and vehicle params', () => {
        const params: VehicleStabilityParams = { trackWidth: 2.1, cgHeight: 1.6, vehicleId: 'DOBACK024' };
        const proc = new StabilityProcessor(params);
        const result = proc.processMeasurements([m()]);

        expect(result.meta.algorithmVersion).toBe('2.0.0');
        expect(result.meta.vehicleParams.trackWidth).toBe(2.1);
        expect(result.meta.vehicleParams.cgHeight).toBe(1.6);
        expect(result.meta.vehicleParams.vehicleId).toBe('DOBACK024');
    });

    it('Default params flagged as DEGRADED quality', () => {
        const proc = new StabilityProcessor();
        const result = proc.processMeasurements([m()]);
        expect(result.meta.quality).toBe('DEGRADED');
        expect(result.meta.qualityNotes.some(n => n.includes('DEFAULT'))).toBe(true);
    });

    it('Vehicle-specific params = DEGRADED only for window size', () => {
        const proc = new StabilityProcessor({ trackWidth: 2.1, cgHeight: 1.6 });
        const result = proc.processMeasurements([m()]);
        // DEGRADED because window < 10, but NOT because of default params
        expect(result.meta.quality).toBe('DEGRADED');
        expect(result.meta.qualityNotes.some(n => n.includes('DEFAULT'))).toBe(false);
    });

    it('Full window + specific params = FULL quality', () => {
        const proc = new StabilityProcessor({ trackWidth: 2.1, cgHeight: 1.6 });
        const measurements = Array.from({ length: 10 }, () => m());
        const result = proc.processMeasurements(measurements);
        expect(result.meta.quality).toBe('FULL');
    });
});
