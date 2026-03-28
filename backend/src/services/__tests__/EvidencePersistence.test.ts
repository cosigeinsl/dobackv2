/**
 * ✅ PLASMA: Tests Unitarios para Persistencia de Evidence
 */

import { setupTestDatabase, teardownTestDatabase, createCompleteTestData } from '../../test/utils/testDatabase';
import { createEvidence, createStabilityEvent, createGPSMeasurement } from '../../test/utils/testDataFactory';
import { getTestPrisma } from '../../test/utils/testDatabase';

describe('EvidencePersistence', () => {
    let testData: {
        organizationId: string;
        userId: string;
        vehicleId: string;
        sessionId: string;
        lensId: string;
    };

    beforeAll(async () => {
        await setupTestDatabase();
        testData = await createCompleteTestData();
    });

    afterAll(async () => {
        await teardownTestDatabase();
    });

    describe('Persistencia de offsetConfidence', () => {
        it('debería persistir Evidence de tipo TEMPORAL_CORRELATION', async () => {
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

            // Verificar que se guardó
            const prisma = getTestPrisma();
            const saved = await prisma.evidence.findUnique({
                where: { id: evidence.id }
            });

            expect(saved).toBeDefined();
            expect(saved?.type).toBe('TEMPORAL_CORRELATION');
            expect(saved?.confidence).toBe(0.85);
            expect(saved?.method).toBe('OFFSET_MEDIAN');
            expect((saved?.metadata as Record<string, unknown>).offsetMs).toBe(5000);
        });

        it('debería persistir metadata completo de offset', async () => {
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

            const prisma = getTestPrisma();
            const saved = await prisma.evidence.findUnique({
                where: { id: evidence.id }
            });

            expect((saved?.metadata as Record<string, unknown>).offsetMs).toBe(3000);
            expect((saved?.metadata as Record<string, unknown>).offsetSevero).toBe(true);
            expect((saved?.metadata as Record<string, unknown>).deltasCount).toBe(30);
        });
    });

    describe('Relaciones Evidence', () => {
        it('debería relacionar Evidence con Session', async () => {
            const evidence = await createEvidence({
                sessionId: testData.sessionId,
                type: 'GPS_QUALITY',
                confidence: 0.80,
                method: 'PERCENTAGE_VALID'
            });

            const prisma = getTestPrisma();
            const saved = await prisma.evidence.findUnique({
                where: { id: evidence.id },
                include: { Session: true }
            });

            expect(saved?.Session).toBeDefined();
            expect(saved?.Session?.id).toBe(testData.sessionId);
        });

        it('debería relacionar Evidence con Event', async () => {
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

            const prisma = getTestPrisma();
            const saved = await prisma.evidence.findUnique({
                where: { id: evidence.id },
                include: { stability_events: true }
            });

            expect(saved?.stability_events).toBeDefined();
            expect(saved?.eventId).toBe(event.id);
        });

        it('debería relacionar Evidence con GpsMeasurement', async () => {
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

            const prisma = getTestPrisma();
            const saved = await prisma.evidence.findUnique({
                where: { id: evidence.id },
                include: { GpsMeasurement: true }
            });

            expect(saved?.GpsMeasurement).toBeDefined();
            expect(saved?.gpsMeasurementId).toBe(gpsMeasurement.id);
        });

        it('debería relacionar Evidence con StabilityMeasurement', async () => {
            const stabilityMeasurement = await createStabilityMeasurement({
                sessionId: testData.sessionId,
                timestamp: new Date(),
                ax: 0.5,
                ay: 0.3,
                az: 9.81,
                gx: 10,
                gy: 5,
                gz: 2,
                si: 0.75
            });

            const evidence = await createEvidence({
                sessionId: testData.sessionId,
                stabilityMeasurementId: stabilityMeasurement.id,
                type: 'SI_VALIDATION',
                confidence: 0.90,
                method: 'RANGE_CHECK'
            });

            const prisma = getTestPrisma();
            const saved = await prisma.evidence.findUnique({
                where: { id: evidence.id },
                include: { StabilityMeasurement: true }
            });

            expect(saved?.StabilityMeasurement).toBeDefined();
            expect(saved?.stabilityMeasurementId).toBe(stabilityMeasurement.id);
        });
    });

    describe('Validación de tipos de evidencia', () => {
        it('debería aceptar tipo TEMPORAL_CORRELATION', async () => {
            const evidence = await createEvidence({
                sessionId: testData.sessionId,
                type: 'TEMPORAL_CORRELATION',
                confidence: 0.85,
                method: 'OFFSET_MEDIAN'
            });

            expect(evidence.id).toBeDefined();
        });

        it('debería aceptar tipo GPS_CORRELATION', async () => {
            const evidence = await createEvidence({
                sessionId: testData.sessionId,
                type: 'GPS_CORRELATION',
                confidence: 0.80,
                method: 'TEMPORAL_WINDOW'
            });

            expect(evidence.id).toBeDefined();
        });

        it('debería aceptar tipo GPS_QUALITY', async () => {
            const evidence = await createEvidence({
                sessionId: testData.sessionId,
                type: 'GPS_QUALITY',
                confidence: 0.75,
                method: 'PERCENTAGE_VALID'
            });

            expect(evidence.id).toBeDefined();
        });

        it('debería aceptar tipo SI_VALIDATION', async () => {
            const evidence = await createEvidence({
                sessionId: testData.sessionId,
                type: 'SI_VALIDATION',
                confidence: 0.90,
                method: 'RANGE_CHECK'
            });

            expect(evidence.id).toBeDefined();
        });
    });

    describe('Validación de confidence', () => {
        it('debería persistir confidence en rango [0.0, 1.0]', async () => {
            const evidence = await createEvidence({
                sessionId: testData.sessionId,
                type: 'TEMPORAL_CORRELATION',
                confidence: 0.95,
                method: 'OFFSET_MEDIAN'
            });

            const prisma = getTestPrisma();
            const saved = await prisma.evidence.findUnique({
                where: { id: evidence.id }
            });

            expect(saved?.confidence).toBeGreaterThanOrEqual(0.0);
            expect(saved?.confidence).toBeLessThanOrEqual(1.0);
        });
    });
});
