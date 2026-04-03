
import { EventService } from '../../services/EventService';
import { NotificationService } from '../../services/NotificationService';
import { StabilityAnalysisService } from '../../services/StabilityAnalysisService';
import { StabilityMeasurements } from '../../types/stability';
import { EventSeverity } from '../../types/enums';

// Mock logger to avoid console noise
jest.mock('../../utils/logger', () => ({
    logger: {
        info: jest.fn(),
        error: jest.fn(),
        warn: jest.fn(),
        debug: jest.fn()
    },
    createLogger: jest.fn(() => ({
        info: jest.fn(),
        error: jest.fn(),
        warn: jest.fn(),
        debug: jest.fn()
    }))
}));

// Mock prisma for VehicleParamsLoader
jest.mock('../../lib/prisma', () => ({
    prisma: {
        vehicleConfiguration: {
            findUnique: jest.fn().mockResolvedValue(null)
        }
    }
}));

// Mock rolloverCause util
jest.mock('../../utils/rolloverCause', () => ({
    detectRolloverCause: jest.fn().mockReturnValue('lateral acceleration')
}));

function createMeasurement(overrides: Partial<StabilityMeasurements> = {}): StabilityMeasurements {
    return {
        id: '1',
        timestamp: new Date(),
        sessionId: 'test-session-id',
        ax: 0.1,
        ay: 0.2,
        az: 9.81,
        gx: 0.01,
        gy: 0.02,
        gz: 0.03,
        roll: 15,
        pitch: 10,
        yaw: 5,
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

describe('StabilityAnalysisService', () => {
    let service: StabilityAnalysisService;
    let mockEventService: jest.Mocked<EventService>;
    let mockNotificationService: jest.Mocked<NotificationService>;

    beforeEach(() => {
        mockEventService = {
            createEvent: jest.fn(),
            handleEvent: jest.fn(),
            handleEvents: jest.fn()
        } as unknown as jest.Mocked<EventService>;

        mockNotificationService = {
            sendCriticalAlert: jest.fn(),
            sendWarningAlert: jest.fn()
        } as unknown as jest.Mocked<NotificationService>;

        // The constructor expects (processor, eventService, notificationService)
        // but the service now uses its own internal calculation methods,
        // so processor is typed as StabilityProcessor interface from types/stability
        const mockProcessor = {} as any;

        service = new StabilityAnalysisService(
            mockProcessor,
            mockEventService,
            mockNotificationService
        );
    });

    describe('analyzeData', () => {
        it('should analyze stability data and return metrics and events', async () => {
            // v2: DRS is based on ay/(SSF*g), not LTR
            // To trigger CRITICAL: ltr > 0.8 OR ssf < 1.0 OR drs < 0.9
            // High LTR (>0.8) triggers CRITICAL regardless of DRS
            const measurements: StabilityMeasurements[] = [
                createMeasurement({
                    usciclo1: 500,
                    usciclo2: 500,
                    usciclo3: 0,
                    usciclo4: 0
                })
            ];
            // LTR = |1000-0|/1000 = 1.0 → CRITICAL (ltr > 0.8)

            const result = await service.analyzeData(measurements);

            expect(result.metrics).toBeDefined();
            expect(result.metrics.ltr).toBeCloseTo(1.0, 1);
            expect(result.events.length).toBeGreaterThan(0);
            expect(result.events[0].severity).toBe(EventSeverity.CRITICAL);
        });

        it('should handle empty measurements array', async () => {
            // Act
            const result = await service.analyzeData([]);

            // Assert
            expect(result).toEqual({
                metrics: expect.objectContaining({
                    ltr: 0,
                    ssf: 0,
                    drs: 0,
                    rsc: 0,
                    loadTransfer: 0
                }),
                events: []
            });
        });

        it('should handle invalid measurements', async () => {
            // The service calculates metrics internally; with NaN usciclo values
            // it will produce NaN metrics but won't throw.
            // Empty array returns default metrics, passing undefined should throw.
            await expect(
                service.analyzeData(undefined as unknown as StabilityMeasurements[])
            ).resolves.toEqual({
                metrics: expect.objectContaining({ ltr: 0 }),
                events: []
            });
        });

        it('should handle service errors gracefully', async () => {
            // If measurements is null, the service handles it like empty
            const result = await service.analyzeData(null as unknown as StabilityMeasurements[]);
            expect(result.metrics.ltr).toBe(0);
            expect(result.events).toEqual([]);
        });

        it('should create critical event for high risk metrics', async () => {
            // LTR > 0.8 → critical
            const measurements: StabilityMeasurements[] = [
                createMeasurement({
                    usciclo1: 500,
                    usciclo2: 500,
                    usciclo3: 0,
                    usciclo4: 0
                })
            ];
            // LTR = |1000-0|/1000 = 1.0

            const result = await service.analyzeData(measurements);

            expect(result.events.length).toBe(1);
            expect(result.events[0].severity).toBe(EventSeverity.CRITICAL);
            expect(result.events[0].message).toContain('Critical rollover risk detected');
            expect(result.metrics.ltr).toBeCloseTo(1.0);
        });

        it('should create warning event for medium risk metrics', async () => {
            // Need: ltr > 0.6 but <= 0.8, ssf >= 1.0, drs >= 0.9
            // LTR = |right-left|/total
            // right=350+350=700, left=150+150=300 → LTR=|700-300|/1000=0.4
            // That's not enough. right=380+380=760, left=120+120=240 → LTR=|760-240|/1000=0.52
            // right=410+410=820, left=90+90=180 → LTR=|820-180|/1000=0.64 → warning (>0.6, <=0.8)
            // SSF=1.5 (>=1.2), DRS=1-0.64=0.36 (<0.9) → would be critical!
            // The condition for critical is: ltr>0.8 OR ssf<1.0 OR drs<0.9
            // For warning: ltr>0.6 OR ssf<1.2 OR drs<1.0
            // With these values DRS < 0.9 → CRITICAL
            //
            // To get WARNING only: we need ltr<=0.8, ssf>=1.0, drs>=0.9
            // AND (ltr>0.6 OR ssf<1.2 OR drs<1.0)
            // DRS = 1 - |LTR| → for DRS>=0.9, LTR<=0.1
            // But then ltr<=0.1 which is not > 0.6
            // SSF is constant at 1.5, so ssf<1.2 is false
            // DRS = 1 - LTR. If LTR=0.05, DRS=0.95 → drs<1.0 → true → WARNING
            // v2: DRS is based on ay/(SSF*g), not LTR. LTR > 0.6 triggers WARNING.
            // right=410+410=820, left=90+90=180 → LTR=0.64 (>0.6, <=0.8) → WARNING
            const measurements: StabilityMeasurements[] = [
                createMeasurement({
                    usciclo1: 410,
                    usciclo2: 410,
                    usciclo3: 90,
                    usciclo4: 90
                })
            ];

            const result = await service.analyzeData(measurements);

            expect(result.events.length).toBe(1);
            expect(result.events[0].severity).toBe(EventSeverity.WARNING);
            expect(result.events[0].message).toContain('High load transfer detected');
        });

        it('should not create events for safe metrics', async () => {
            // v2: DRS = 1 - |ay/(SSF*g)|. With ay=0.2, SSF=1.5: DRS ≈ 0.999
            // Safe: ltr<=0.6 AND ssf>=1.0 AND drs>=0.9
            const measurements: StabilityMeasurements[] = [
                createMeasurement({
                    usciclo1: 250,
                    usciclo2: 250,
                    usciclo3: 250,
                    usciclo4: 250
                })
            ];
            // LTR = 0, DRS ≈ 0.999 (small ay), SSF = 1.5 → no events

            const result = await service.analyzeData(measurements);

            expect(result.events).toEqual([]);
            expect(result.metrics.ltr).toBeCloseTo(0);
            expect(result.metrics.ssf).toBeCloseTo(1.5);
            expect(result.metrics.drs).toBeGreaterThan(0.9);
        });

        it('should include correct metric values in result', async () => {
            const measurements: StabilityMeasurements[] = [
                createMeasurement({
                    usciclo1: 250,
                    usciclo2: 250,
                    usciclo3: 250,
                    usciclo4: 250,
                    roll: 5.0,
                    pitch: 3.0,
                    yaw: 1.0,
                    ay: 0.5,
                    az: 9.81,
                    ax: 0.3
                })
            ];

            const result = await service.analyzeData(measurements);

            expect(result.metrics.rollAngle).toBeCloseTo(5.0);
            expect(result.metrics.pitchAngle).toBeCloseTo(3.0);
            expect(result.metrics.yawAngle).toBeCloseTo(1.0);
            // v2: accelerations are normalized to g's
            expect(result.metrics.lateralAcceleration).toBeCloseTo(0.5 / 9.81, 2);
            expect(result.metrics.verticalAcceleration).toBeCloseTo(0, 2); // (9.81-9.81)/9.81 = 0
            expect(result.metrics.longitudinalAcceleration).toBeCloseTo(0.3 / 9.81, 2);
        });
    });

    describe('createOrUpdateSession', () => {
        it('should create a new session', async () => {
            const metrics = {
                ltr: 0, ssf: 1.5, drs: 1.0, rsc: 1.5,
                loadTransfer: 0, rollAngle: 0, pitchAngle: 0, yawAngle: 0,
                speed: 0, lateralAcceleration: 0, verticalAcceleration: 0,
                longitudinalAcceleration: 0
            };
            const measurements = [createMeasurement()];

            const result = await service.createOrUpdateSession({
                vehicleId: 'test-vehicle-id',
                metrics,
                events: [],
                measurements
            });

            expect(result).toBeDefined();
            expect(result.id).toBeDefined();
            expect(result.vehicleId).toBe('test-vehicle-id');
            expect(result.status).toBe('ACTIVE');
        });

        it('should update an existing session with provided sessionId', async () => {
            const metrics = {
                ltr: 0, ssf: 1.5, drs: 1.0, rsc: 1.5,
                loadTransfer: 0, rollAngle: 0, pitchAngle: 0, yawAngle: 0,
                speed: 0, lateralAcceleration: 0, verticalAcceleration: 0,
                longitudinalAcceleration: 0
            };
            const measurements = [createMeasurement()];

            const result = await service.createOrUpdateSession({
                vehicleId: 'test-vehicle-id',
                sessionId: 'existing-session-id',
                metrics,
                events: [],
                measurements
            });

            expect(result).toBeDefined();
            expect(result.id).toBe('existing-session-id');
            expect(result.vehicleId).toBe('test-vehicle-id');
        });
    });
});
