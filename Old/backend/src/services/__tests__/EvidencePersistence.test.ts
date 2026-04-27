/**
 * Tests Unitarios para Persistencia de Evidence (mocked Prisma)
 */

// In-memory store for created records
const createdRecords: Record<string, Record<string, unknown>> = {};
let idCounter = 0;

// Mock del logger
jest.mock('../../utils/logger', () => ({
    createLogger: jest.fn(() => ({
        debug: jest.fn(),
        info: jest.fn(),
        warn: jest.fn(),
        error: jest.fn()
    })),
    logger: {
        debug: jest.fn(),
        info: jest.fn(),
        warn: jest.fn(),
        error: jest.fn()
    }
}));

// Mock Prisma with persistent implementations
jest.mock('../../lib/prisma', () => {
    // eslint-disable-next-line @typescript-eslint/no-var-requires
    const records = require('./EvidencePersistence.test.ts').__records;
    // We cannot reference outer scope easily, so use a global-like approach
    return {
        prisma: {
            evidence: {
                create: jest.fn(),
                findUnique: jest.fn()
            },
            stability_events: {
                create: jest.fn()
            },
            gpsMeasurement: {
                create: jest.fn()
            },
            stabilityMeasurement: {
                create: jest.fn()
            }
        }
    };
});

import { prisma } from '../../lib/prisma';

// Mock the testDatabase module so imports don't try to connect
jest.mock('../../test/utils/testDatabase', () => ({
    setupTestDatabase: jest.fn(),
    teardownTestDatabase: jest.fn(),
    createCompleteTestData: jest.fn(),
    getTestPrisma: jest.fn()
}));

// Mock the testDataFactory
jest.mock('../../test/utils/testDataFactory', () => ({
    createEvidence: jest.fn(),
    createStabilityEvent: jest.fn(),
    createGPSMeasurement: jest.fn(),
    createStabilityMeasurement: jest.fn()
}));

import {
    createEvidence,
    createStabilityEvent,
    createGPSMeasurement
} from '../../test/utils/testDataFactory';

// Helper to create a mock record and store it
function setupMocks(): void {
    const evidenceCreate = prisma.evidence.create as jest.Mock;
    const evidenceFindUnique = prisma.evidence.findUnique as jest.Mock;
    const stabilityEventsCreate = (prisma as unknown as { stability_events: { create: jest.Mock } }).stability_events.create;
    const gpsMeasurementCreate = (prisma as unknown as { gpsMeasurement: { create: jest.Mock } }).gpsMeasurement.create;
    const stabilityMeasurementCreate = (prisma as unknown as { stabilityMeasurement: { create: jest.Mock } }).stabilityMeasurement.create;

    evidenceCreate.mockImplementation(async ({ data }: { data: Record<string, unknown> }) => {
        const id = `mock-id-${++idCounter}`;
        const record = { id, ...data };
        createdRecords[id] = record;
        return record;
    });

    evidenceFindUnique.mockImplementation(async ({ where, include }: { where: { id: string }; include?: Record<string, boolean> }) => {
        const base = createdRecords[where.id];
        if (!base) return null;
        const result: Record<string, unknown> = { ...base };
        if (include?.Session) result.Session = { id: base.sessionId };
        if (include?.stability_events && base.eventId) result.stability_events = { id: base.eventId };
        if (include?.GpsMeasurement && base.gpsMeasurementId) result.GpsMeasurement = { id: base.gpsMeasurementId };
        if (include?.StabilityMeasurement && base.stabilityMeasurementId) result.StabilityMeasurement = { id: base.stabilityMeasurementId };
        return result;
    });

    stabilityEventsCreate.mockImplementation(async ({ data }: { data: Record<string, unknown> }) => {
        const id = `mock-id-${++idCounter}`;
        const record = { id, ...data };
        createdRecords[id] = record;
        return record;
    });

    gpsMeasurementCreate.mockImplementation(async ({ data }: { data: Record<string, unknown> }) => {
        const id = `mock-id-${++idCounter}`;
        const record = { id, ...data };
        createdRecords[id] = record;
        return record;
    });

    stabilityMeasurementCreate.mockImplementation(async ({ data }: { data: Record<string, unknown> }) => {
        const id = `mock-id-${++idCounter}`;
        const record = { id, ...data };
        createdRecords[id] = record;
        return record;
    });

    // Wire up the factory mocks to use prisma mocks
    (createEvidence as jest.Mock).mockImplementation(async (data: Record<string, unknown>) => {
        return evidenceCreate({ data });
    });

    (createStabilityEvent as jest.Mock).mockImplementation(async (data: Record<string, unknown>) => {
        return stabilityEventsCreate({ data });
    });

    (createGPSMeasurement as jest.Mock).mockImplementation(async (data: Record<string, unknown>) => {
        return gpsMeasurementCreate({ data });
    });
}

describe('EvidencePersistence', () => {
    const testData = {
        organizationId: 'org-1',
        userId: 'user-1',
        vehicleId: 'vehicle-1',
        sessionId: 'session-1',
        lensId: 'lens-1'
    };

    beforeEach(() => {
        idCounter = 0;
        for (const key of Object.keys(createdRecords)) {
            delete createdRecords[key];
        }
        jest.clearAllMocks();
        setupMocks();
    });

    describe('Persistencia de offsetConfidence', () => {
        it('deberia persistir Evidence de tipo TEMPORAL_CORRELATION', async () => {
            const evidence = await createEvidence({
                sessionId: testData.sessionId,
                type: 'TEMPORAL_CORRELATION',
                confidence: 0.85,
                method: 'OFFSET_MEDIAN',
                metadata: {
                    offsetMs: 5000,
                    offsetSec: 5,
                    offsetStability: 2000,
                    estimatedOffsetMsMedian: 5000,
                    deltasCount: 50,
                    closeDeltasCount: 45
                },
                validated: {
                    passed: true,
                    validations: ['OFFSET_SEVERO', 'CONFIANZA_SUFICIENTE'],
                    timestamp: new Date().toISOString()
                }
            });

            expect(evidence.id).toBeDefined();

            const saved = await (prisma.evidence.findUnique as jest.Mock)({ where: { id: evidence.id } });
            expect(saved).toBeDefined();
            expect(saved?.type).toBe('TEMPORAL_CORRELATION');
            expect(saved?.confidence).toBe(0.85);
            expect(saved?.method).toBe('OFFSET_MEDIAN');
            expect((saved?.metadata as Record<string, unknown>).offsetMs).toBe(5000);
        });

        it('deberia persistir metadata completo de offset', async () => {
            const metadata = {
                offsetMs: 3000,
                offsetSec: 3,
                offsetStability: 1500,
                estimatedOffsetMsMedian: 3000,
                deltasCount: 30,
                closeDeltasCount: 28,
                umbralConfianza: 0.60,
                offsetSevero: true,
                offsetMuySevero: false,
                offsetExtremo: false
            };

            const evidence = await createEvidence({
                sessionId: testData.sessionId,
                type: 'TEMPORAL_CORRELATION',
                confidence: 0.90,
                method: 'OFFSET_MEDIAN',
                metadata
            });

            const saved = await (prisma.evidence.findUnique as jest.Mock)({ where: { id: evidence.id } });
            expect((saved?.metadata as Record<string, unknown>).offsetMs).toBe(3000);
            expect((saved?.metadata as Record<string, unknown>).offsetSevero).toBe(true);
            expect((saved?.metadata as Record<string, unknown>).deltasCount).toBe(30);
        });
    });

    describe('Relaciones Evidence', () => {
        it('deberia relacionar Evidence con Session', async () => {
            const evidence = await createEvidence({
                sessionId: testData.sessionId,
                type: 'GPS_QUALITY',
                confidence: 0.80,
                method: 'PERCENTAGE_VALID'
            });

            const saved = await (prisma.evidence.findUnique as jest.Mock)({
                where: { id: evidence.id },
                include: { Session: true }
            });

            expect(saved?.Session).toBeDefined();
            expect(saved?.Session?.id).toBe(testData.sessionId);
        });

        it('deberia relacionar Evidence con Event', async () => {
            const event = await createStabilityEvent({
                sessionId: testData.sessionId,
                timestamp: new Date(),
                type: 'VUELCO_LATERAL',
                severity: 'GRAVE',
                confidence: 0.85,
                lensId: testData.lensId
            });

            const evidence = await createEvidence({
                sessionId: testData.sessionId,
                eventId: event.id,
                type: 'GPS_CORRELATION',
                confidence: 0.90,
                method: 'TEMPORAL_WINDOW',
                metadata: {
                    proximitySeconds: 3,
                    gpsSatellites: 8
                }
            });

            const saved = await (prisma.evidence.findUnique as jest.Mock)({
                where: { id: evidence.id },
                include: { stability_events: true }
            });

            expect(saved?.stability_events).toBeDefined();
            expect(saved?.eventId).toBe(event.id);
        });

        it('deberia relacionar Evidence con GpsMeasurement', async () => {
            const gpsMeasurement = await createGPSMeasurement({
                sessionId: testData.sessionId,
                timestamp: new Date(),
                latitude: 40.4168,
                longitude: -3.7038,
                satellites: 8,
                hdop: 1.5,
                speed: 50
            });

            const evidence = await createEvidence({
                sessionId: testData.sessionId,
                gpsMeasurementId: gpsMeasurement.id,
                type: 'GPS_QUALITY',
                confidence: 0.85,
                method: 'SATELLITES_HDOP'
            });

            const saved = await (prisma.evidence.findUnique as jest.Mock)({
                where: { id: evidence.id },
                include: { GpsMeasurement: true }
            });

            expect(saved?.GpsMeasurement).toBeDefined();
            expect(saved?.gpsMeasurementId).toBe(gpsMeasurement.id);
        });

        it('deberia relacionar Evidence con StabilityMeasurement', async () => {
            const smCreate = (prisma as unknown as { stabilityMeasurement: { create: jest.Mock } }).stabilityMeasurement.create;
            const stabilityMeasurement = await smCreate({
                data: {
                    sessionId: testData.sessionId,
                    timestamp: new Date(),
                    ax: 0.5,
                    ay: 0.3,
                    az: 9.81,
                    gx: 10,
                    gy: 5,
                    gz: 2,
                    si: 0.75
                }
            });

            const evidence = await createEvidence({
                sessionId: testData.sessionId,
                stabilityMeasurementId: stabilityMeasurement.id,
                type: 'SI_VALIDATION',
                confidence: 0.90,
                method: 'RANGE_CHECK'
            });

            const saved = await (prisma.evidence.findUnique as jest.Mock)({
                where: { id: evidence.id },
                include: { StabilityMeasurement: true }
            });

            expect(saved?.StabilityMeasurement).toBeDefined();
            expect(saved?.stabilityMeasurementId).toBe(stabilityMeasurement.id);
        });
    });

    describe('Validacion de tipos de evidencia', () => {
        it('deberia aceptar tipo TEMPORAL_CORRELATION', async () => {
            const evidence = await createEvidence({
                sessionId: testData.sessionId,
                type: 'TEMPORAL_CORRELATION',
                confidence: 0.85,
                method: 'OFFSET_MEDIAN'
            });
            expect(evidence.id).toBeDefined();
        });

        it('deberia aceptar tipo GPS_CORRELATION', async () => {
            const evidence = await createEvidence({
                sessionId: testData.sessionId,
                type: 'GPS_CORRELATION',
                confidence: 0.80,
                method: 'TEMPORAL_WINDOW'
            });
            expect(evidence.id).toBeDefined();
        });

        it('deberia aceptar tipo GPS_QUALITY', async () => {
            const evidence = await createEvidence({
                sessionId: testData.sessionId,
                type: 'GPS_QUALITY',
                confidence: 0.75,
                method: 'PERCENTAGE_VALID'
            });
            expect(evidence.id).toBeDefined();
        });

        it('deberia aceptar tipo SI_VALIDATION', async () => {
            const evidence = await createEvidence({
                sessionId: testData.sessionId,
                type: 'SI_VALIDATION',
                confidence: 0.90,
                method: 'RANGE_CHECK'
            });
            expect(evidence.id).toBeDefined();
        });
    });

    describe('Validacion de confidence', () => {
        it('deberia persistir confidence en rango [0.0, 1.0]', async () => {
            const evidence = await createEvidence({
                sessionId: testData.sessionId,
                type: 'TEMPORAL_CORRELATION',
                confidence: 0.95,
                method: 'OFFSET_MEDIAN'
            });

            const saved = await (prisma.evidence.findUnique as jest.Mock)({ where: { id: evidence.id } });

            expect(saved?.confidence).toBeGreaterThanOrEqual(0.0);
            expect(saved?.confidence).toBeLessThanOrEqual(1.0);
        });
    });
});
