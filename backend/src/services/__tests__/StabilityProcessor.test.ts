import { StabilityMeasurements } from '../../types/stability';
import { StabilityProcessor } from '../StabilityProcessor';

// Mock logger to avoid console noise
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

describe('StabilityProcessor', () => {
    let processor: StabilityProcessor;

    beforeEach(() => {
        processor = new StabilityProcessor();
    });

    describe('processMeasurements', () => {
        it('should process valid measurements', () => {
            // usciclo: right=300+300=600, left=200+200=400, total=1000
            // LTR = |600-400|/1000 = 0.2
            // SSF = 1.8/(2*0.6) = 1.5
            // DRS = 1.0 - |ay/GRAVITY| / (SSF * GRAVITY) = 1.0 - |(0.2/9.81)| / (1.5 * 9.81)
            //     = 1.0 - 0.02039 / 14.715 = 1.0 - 0.001386 ≈ 0.9986
            // RSC = SSF * (1 - |LTR|) = 1.5 * (1 - 0.2) = 1.2
            // loadTransfer = same as LTR = 0.2
            // rollAngle = measurement.roll = 2.0
            // pitchAngle = measurement.pitch = 1.0
            // lateralAcceleration = ay/GRAVITY = 0.2/9.81 ≈ 0.0204
            // longitudinalAcceleration = ax/GRAVITY = 0.1/9.81 ≈ 0.0102
            // verticalAcceleration = (az - GRAVITY)/GRAVITY = 0
            const measurements: StabilityMeasurements[] = [createMeasurement()];

            const result = processor.processMeasurements(measurements);

            expect(result).toBeDefined();
            expect(result.ltr).toBeCloseTo(0.2, 2);
            expect(result.ssf).toBeCloseTo(1.5, 2);
            expect(result.drs).toBeCloseTo(1.0, 1);
            expect(result.rsc).toBeCloseTo(1.2, 1);
            expect(result.rollAngle).toBeCloseTo(2.0, 2);
            expect(result.pitchAngle).toBeCloseTo(1.0, 2);
            expect(result.lateralAcceleration).toBeCloseTo(0.0204, 2);
            expect(result.longitudinalAcceleration).toBeCloseTo(0.0102, 2);
            expect(result.verticalAcceleration).toBeCloseTo(0, 2);
            expect(result.loadTransfer).toBeCloseTo(0.2, 2);
        });

        it('should handle empty measurements array', () => {
            const result = processor.processMeasurements([]);

            expect(result).toEqual({
                ltr: 0,
                ssf: 0,
                drs: 0,
                rsc: 0,
                rollAngle: 0,
                pitchAngle: 0,
                yawAngle: 0,
                speed: 0,
                lateralAcceleration: 0,
                longitudinalAcceleration: 0,
                verticalAcceleration: 0,
                loadTransfer: 0
            });
        });

        it('should handle invalid measurements (NaN values) by propagating NaN through calculations', () => {
            const measurements: StabilityMeasurements[] = [
                createMeasurement({
                    ax: NaN,
                    ay: NaN,
                    az: NaN,
                    usciclo1: NaN,
                    usciclo2: NaN,
                    usciclo3: NaN,
                    usciclo4: NaN,
                    roll: NaN,
                    pitch: NaN,
                    yaw: NaN
                })
            ];

            // NaN propagates through arithmetic; SSF is constant (1.5)
            const result = processor.processMeasurements(measurements);

            expect(result.ltr).toBeNaN();
            expect(result.ssf).toBeCloseTo(1.5, 2); // constant, no input dependency
            expect(result.drs).toBeNaN();
            expect(result.rsc).toBeNaN();
            expect(result.loadTransfer).toBeNaN();
            expect(result.rollAngle).toBeNaN();
            expect(result.pitchAngle).toBeNaN();
            expect(result.yawAngle).toBeNaN();
            expect(result.speed).toBe(0);
            expect(result.lateralAcceleration).toBeNaN();
            expect(result.longitudinalAcceleration).toBeNaN();
            expect(result.verticalAcceleration).toBeNaN();
        });
    });

    describe('calculateLTR', () => {
        it('should calculate Load Transfer Ratio correctly', () => {
            // right = 300+300 = 600, left = 200+200 = 400, total = 1000
            // LTR = |600-400|/1000 = 0.2
            const measurement = createMeasurement();

            const result = processor.calculateLTR(measurement);

            expect(result).toBeCloseTo(0.2, 2);
        });
    });

    describe('calculateSSF', () => {
        it('should calculate Static Stability Factor correctly', () => {
            // SSF = trackWidth / (2 * cgHeight) = 1.8 / (2 * 0.6) = 1.5
            const measurement = createMeasurement();

            const result = processor.calculateSSF(measurement);

            expect(result).toBeCloseTo(1.5, 2);
        });
    });

    describe('calculateDRS', () => {
        it('should calculate Dynamic Rollover Stability correctly', () => {
            // DRS = 1.0 - |lateralAcc / (SSF * GRAVITY)|
            // lateralAcc = ay / GRAVITY = 0.2 / 9.81 ≈ 0.02039
            // SSF * GRAVITY = 1.5 * 9.81 = 14.715
            // DRS = 1.0 - |0.02039 / 14.715| ≈ 1.0 - 0.001386 ≈ 0.9986
            const measurement = createMeasurement();

            const result = processor.calculateDRS(measurement);

            expect(result).toBeCloseTo(1.0, 1);
        });
    });

    describe('calculateRSC', () => {
        it('should calculate Rollover Stability Coefficient correctly', () => {
            // RSC = SSF * (1 - |LTR|) = 1.5 * (1 - 0.2) = 1.2
            const measurement = createMeasurement();

            const result = processor.calculateRSC(measurement);

            expect(result).toBeCloseTo(1.2, 1);
        });
    });

    describe('calculateLoadTransfer', () => {
        it('should calculate load transfer correctly', () => {
            // Same as LTR: |600-400|/1000 = 0.2
            const measurement = createMeasurement();

            const result = processor.calculateLoadTransfer(measurement);

            expect(result).toBeCloseTo(0.2, 2);
        });
    });
});
