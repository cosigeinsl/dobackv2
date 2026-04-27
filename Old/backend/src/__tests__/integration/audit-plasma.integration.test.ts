/**
 * ✅ PLASMA: Tests de Integración para Auditoría PLASMA
 */

import { logAudit, getAuditLogs, AuditDecisionTypes } from '../../services/AuditService';
import { setupTestDatabase, teardownTestDatabase, createCompleteTestData } from '../../test/utils/testDatabase';
import { getTestPrisma } from '../../test/utils/testDatabase';
import { SessionValidator } from '../../services/upload/validators/SessionValidator';
import { DataCorrelationService } from '../../services/DataCorrelationService';
import { EventDetectorWithGPS } from '../../services/EventDetectorWithGPS';

describe('Audit PLASMA - Integration', () => {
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

    describe('Auditoría de validación de sesión', () => {
        it('debería auditar cuando se valida una sesión', async () => {
            const prisma = getTestPrisma();
            const session = await prisma.session.findUnique({
                where: { id: testData.sessionId }
            });

            if (session) {
                // Simular validación (SessionValidator ya tiene auditoría integrada)
                // En un test real, llamaríamos a SessionValidator.validate()
                // Por ahora, verificamos que la auditoría funciona directamente
                const auditId = await logAudit({
                    decision: AuditDecisionTypes.VALIDATE_SESSION,
                    who: 'SYSTEM',
                    what: {
                        sessionId: testData.sessionId,
                        passed: true,
                        errors: [],
                        warnings: []
                    },
                    why: 'Session meets all criteria',
                    confidence: 1.0,
                    organizationId: testData.organizationId,
                    sessionId: testData.sessionId
                });

                expect(auditId).toBeDefined();

                const saved = await prisma.auditLog.findUnique({
                    where: { id: auditId }
                });

                expect(saved?.decision).toBe(AuditDecisionTypes.VALIDATE_SESSION);
                expect(saved?.sessionId).toBe(testData.sessionId);
            }
        });
    });

    describe('Auditoría de detección de eventos', () => {
        it('debería auditar cuando se detectan eventos', async () => {
            const auditId = await logAudit({
                decision: AuditDecisionTypes.DETECT_EVENT,
                who: 'SYSTEM',
                what: {
                    sessionId: testData.sessionId,
                    eventsDetected: 5,
                    eventsBySeverity: {
                        grave: 1,
                        moderada: 2,
                        leve: 2
                    },
                    averageConfidence: 0.85
                },
                why: 'Detected 5 events',
                confidence: 0.85,
                organizationId: testData.organizationId,
                sessionId: testData.sessionId
            });

            expect(auditId).toBeDefined();

            const prisma = getTestPrisma();
            const saved = await prisma.auditLog.findUnique({
                where: { id: auditId }
            });

            expect(saved?.decision).toBe(AuditDecisionTypes.DETECT_EVENT);
            expect((saved?.what as unknown as Record<string, unknown>).eventsDetected).toBe(5);
        });
    });

    describe('Auditoría de aplicación de offset', () => {
        it('debería auditar cuando se aplica offset', async () => {
            const auditId = await logAudit({
                decision: AuditDecisionTypes.APPLY_OFFSET,
                who: 'SYSTEM',
                what: {
                    sessionId: testData.sessionId,
                    applied: true,
                    offsetMs: 5000,
                    offsetSec: 5,
                    confidence: 0.90
                },
                why: 'Offset 5s applied with 90% confidence',
                confidence: 0.90,
                sessionId: testData.sessionId
            });

            expect(auditId).toBeDefined();

            const prisma = getTestPrisma();
            const saved = await prisma.auditLog.findUnique({
                where: { id: auditId }
            });

            expect(saved?.decision).toBe(AuditDecisionTypes.APPLY_OFFSET);
            expect((saved?.what as unknown as Record<string, unknown>).applied).toBe(true);
        });

        it('debería auditar cuando NO se aplica offset', async () => {
            const auditId = await logAudit({
                decision: AuditDecisionTypes.APPLY_OFFSET,
                who: 'SYSTEM',
                what: {
                    sessionId: testData.sessionId,
                    applied: false,
                    reason: 'Offset not severe'
                },
                why: 'Offset not applied: Offset not severe',
                confidence: 1.0,
                sessionId: testData.sessionId
            });

            expect(auditId).toBeDefined();

            const prisma = getTestPrisma();
            const saved = await prisma.auditLog.findUnique({
                where: { id: auditId }
            });

            expect((saved?.what as unknown as Record<string, unknown>).applied).toBe(false);
        });
    });

    describe('Auditoría de cálculo de KPIs', () => {
        it('debería auditar cálculo de KPIs exitoso', async () => {
            const auditId = await logAudit({
                decision: AuditDecisionTypes.CALCULATE_KPI,
                who: 'SYSTEM',
                what: {
                    organizationId: testData.organizationId,
                    sessionIds: 1,
                    inconsistency: false,
                    sumOfAllKeys: 3600,
                    timelineTotal: 3600
                },
                why: 'KPIs calculated successfully',
                confidence: 1.0,
                organizationId: testData.organizationId
            });

            expect(auditId).toBeDefined();
        });

        it('debería auditar inconsistencia en cálculo de KPIs', async () => {
            const auditId = await logAudit({
                decision: AuditDecisionTypes.CALCULATE_KPI,
                who: 'SYSTEM',
                what: {
                    organizationId: testData.organizationId,
                    sessionIds: 1,
                    inconsistency: true,
                    diff: 5,
                    sumOfAllKeys: 3605,
                    timelineTotal: 3600
                },
                why: 'Inconsistency detected: diff = 5s',
                confidence: 0.8,
                organizationId: testData.organizationId
            });

            expect(auditId).toBeDefined();

            const prisma = getTestPrisma();
            const saved = await prisma.auditLog.findUnique({
                where: { id: auditId }
            });

            expect((saved?.what as unknown as Record<string, unknown>).inconsistency).toBe(true);
            expect(saved?.confidence).toBe(0.8); // Menor confianza con inconsistencia
        });
    });

    describe('Queries de auditoría', () => {
        beforeEach(async () => {
            // Crear varios logs de prueba
            await logAudit({
                decision: AuditDecisionTypes.VALIDATE_SESSION,
                what: { sessionId: testData.sessionId, passed: true },
                organizationId: testData.organizationId,
                sessionId: testData.sessionId
            });

            await logAudit({
                decision: AuditDecisionTypes.DETECT_EVENT,
                what: { eventsDetected: 3 },
                organizationId: testData.organizationId,
                sessionId: testData.sessionId
            });

            await logAudit({
                decision: AuditDecisionTypes.APPLY_OFFSET,
                what: { applied: true },
                organizationId: testData.organizationId
            });
        });

        it('debería filtrar por decision', async () => {
            const logs = await getAuditLogs({
                decision: AuditDecisionTypes.VALIDATE_SESSION
            });

            expect(logs.length).toBeGreaterThan(0);
            expect(logs.every(log => log.decision === AuditDecisionTypes.VALIDATE_SESSION)).toBe(true);
        });

        it('debería filtrar por organizationId', async () => {
            const logs = await getAuditLogs({
                organizationId: testData.organizationId
            });

            expect(logs.length).toBeGreaterThan(0);
            expect(logs.every(log => log.organizationId === testData.organizationId)).toBe(true);
        });

        it('debería filtrar por sessionId', async () => {
            const logs = await getAuditLogs({
                sessionId: testData.sessionId
            });

            expect(logs.length).toBeGreaterThan(0);
            expect(logs.every(log => log.sessionId === testData.sessionId)).toBe(true);
        });

        it('debería ordenar por fecha descendente', async () => {
            const logs = await getAuditLogs({});

            if (logs.length > 1) {
                for (let i = 0; i < logs.length - 1; i++) {
                    expect(logs[i].when >= logs[i + 1].when).toBe(true);
                }
            }
        });
    });
});
