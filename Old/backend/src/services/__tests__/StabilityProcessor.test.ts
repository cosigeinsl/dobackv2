import { StabilityMeasurements } from '../../types/stability';
import { StabilityProcessor } from '../StabilityProcessor';

jest.mock('../../utils/logger', () => ({
    logger: {
        info: jest.fn(),
        error: jest.fn(),
        warn: jest.fn(),
        debug: jest.fn()
    }
}));

function createMeasurement(overrides: Partial<StabilityMeasurements> = {}): StabilityMeasurements {
    return {
        id: 'test-id',
        timestamp: new Date(),
        sessionId: 'test-session',
        ax: 0.1,
        ay: 0.2,
        az: 9.81,
        gx: 0.01,
        gy: 0.02,
        gz: 0.03,
        roll: 2.0,
        pitch: 1.0,
        yaw: 0.5,
        usciclo1: 300,
        usciclo2: 300,
        usciclo3: 200,
        usciclo4: 200,
        si: 0.5,
        accmag: 0.1,
        microsds: 100,
        k3: 0,
        timeantwifi: 50,
        ...overrides
    };
}

describe('StabilityProcessor v2', () => {
    let processor: StabilityProcessor;

    beforeEach(() => {
        processor = new StabilityProcessor();
    });

    describe('processMeasurements', () => {
        it('should return metrics + metadata with traceability', () => {
            const measurements = [createMeasurement()];
            const result = processor.processMeasurements(measurements);

            // v2: returns { metrics, meta }
            expect(result.metrics).toBeDefined();
            expect(result.meta).toBeDefined();
            expect(result.meta.algorithmVersion).toBe('2.0.0');
            expect(result.meta.vehicleParams.trackWidth).toBe(1.8);
            expect(result.meta.vehicleParams.cgHeight).toBe(0.6);
            expect(result.meta.measurementsProcessed).toBe(1);
        });

        it('should process valid measurements correctly', () => {
            const measurements = [createMeasurement()];
            const { metrics } = processor.processMeasurements(measurements);

            expect(metrics.ltr).toBeCloseTo(0.2, 2);
            expect(metrics.ssf).toBeCloseTo(1.5, 2);
            expect(metrics.drs).toBeCloseTo(1.0, 1);
            expect(metrics.rsc).toBeCloseTo(1.2, 1);
            expect(metrics.rollAngle).toBeCloseTo(2.0, 2);
            expect(metrics.pitchAngle).toBeCloseTo(1.0, 2);
            expect(metrics.lateralAcceleration).toBeCloseTo(0.0204, 2);
            expect(metrics.loadTransfer).toBeCloseTo(0.2, 2);
        });

        it('should handle empty measurements as FAILED quality', () => {
            const result = processor.processMeasurements([]);

            expect(result.meta.quality).toBe('FAILED');
            expect(result.metrics.ltr).toBe(0);
            expect(result.metrics.drs).toBe(0);
        });

        it('should handle NaN values by returning 0 (not propagating NaN)', () => {
            const measurements = [createMeasurement({
                ax: NaN, ay: NaN, az: NaN,
                usciclo1: NaN, usciclo2: NaN, usciclo3: NaN, usciclo4: NaN,
                roll: NaN, pitch: NaN, yaw: NaN
            })];

            const { metrics } = processor.processMeasurements(measurements);

            // v2: NaN inputs produce 0 outputs, NOT propagated NaN
            expect(metrics.ltr).toBe(0);
            expect(metrics.drs).toBe(0);
            expect(metrics.rollAngle).toBe(0); // median filters NaN → empty → 0
        });

        it('should use windowed median for multiple measurements', () => {
            // 9 normal measurements + 1 outlier = median ignores the outlier
            const normal = Array.from({ length: 9 }, () => createMeasurement({ roll: 3.0 }));
            const outlier = createMeasurement({ roll: 50.0 }); // spike
            const measurements = [...normal, outlier];

            const { metrics } = processor.processMeasurements(measurements);

            // Median of [3,3,3,3,3,3,3,3,3,50] = 3.0 (outlier filtered by median)
            expect(metrics.rollAngle).toBeCloseTo(3.0, 1);
        });

        it('should flag DEGRADED quality when using default vehicle params', () => {
            const measurements = [createMeasurement()];
            const result = processor.processMeasurements(measurements);

            expect(result.meta.quality).toBe('DEGRADED');
            expect(result.meta.qualityNotes.some(n => n.includes('DEFAULT vehicle params'))).toBe(true);
        });
    });

    describe('with custom vehicle params', () => {
        it('should use vehicle-specific SSF', () => {
            const heavyTruck = new StabilityProcessor({
                trackWidth: 2.0,
                cgHeight: 1.2,
                vehicleId: 'heavy-truck-001'
            });

            // SSF = 2.0 / (2 * 1.2) = 0.833
            expect(heavyTruck.calculateSSF()).toBeCloseTo(0.833, 2);
        });
    });

    describe('calculateLTR', () => {
        it('should calculate Load Transfer Ratio correctly', () => {
            const result = processor.calculateLTR(createMeasurement());
            expect(result).toBeCloseTo(0.2, 2);
        });

        it('should return 0 for zero total load', () => {
            const result = processor.calculateLTR(createMeasurement({
                usciclo1: 0, usciclo2: 0, usciclo3: 0, usciclo4: 0
            }));
            expect(result).toBe(0);
        });
    });

    describe('calculateSSF', () => {
        it('should return trackWidth / (2 * cgHeight)', () => {
            expect(processor.calculateSSF()).toBeCloseTo(1.5, 2);
        });
    });

    describe('calculateDRS', () => {
        it('should return ~1.0 for small lateral acceleration', () => {
            const result = processor.calculateDRS(createMeasurement());
            expect(result).toBeCloseTo(1.0, 1);
        });

        it('should return 0 for NaN input', () => {
            const result = processor.calculateDRS(createMeasurement({ ay: NaN }));
            expect(result).toBe(0);
        });
    });
});
