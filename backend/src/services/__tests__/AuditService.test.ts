/**
 * ✅ PLASMA: Tests Unitarios para AuditService
 */

import { logAudit, getAuditLogs, AuditDecisionTypes } from '../AuditService';
import { setupTestDatabase, teardownTestDatabase, createTestOrganization, createTestSession, createTestUser, createTestVehicle } from '../../test/utils/testDatabase';
import { getTestPrisma } from '../../test/utils/testDatabase';

// Mock del logger
jest.mock('../../utils/logger', () => ({
    createLogger: jest.fn(() => ({
        debug: jest.fn(),
        info: jest.fn(),
        warn: jest.fn(),
        error: jest.fn()
    }))
}));

describe('AuditService', () => {
    let organizationId: string;
    let sessionId: string;

    beforeAll(async () => {
        await setupTestDatabase();
        const org = await createTestOrganization();
        organizationId = org.id;
        const user = await createTestUser(org.id);
        const vehicle = await createTestVehicle(org.id);
        const session = await createTestSession(org.id, user.id, vehicle.id);
        sessionId = session.id;
    });

    afterAll(async () => {
        await teardownTestDatabase();
    });

    describe('logAudit', () => {
        it('debería registrar entrada de auditoría', async () => {
            const auditId = await logAudit({
                decision: AuditDecisionTypes.VALIDATE_SESSION,
                who: 'TEST_USER',
                what: {
                    sessionId,
                    passed: true
                },
                why: 'Test audit log',
                confidence: 1.0,
                organizationId,
                sessionId
            });

            expect(auditId).toBeDefined();
            expect(auditId).not.toBe('');

            // Verificar que se guardó
            const prisma = getTestPrisma();
            const saved = await prisma.auditLog.findUnique({
                where: { id: auditId }
            });

            expect(saved).toBeDefined();
            expect(saved?.decision).toBe(AuditDecisionTypes.VALIDATE_SESSION);
            expect(saved?.who).toBe('TEST_USER');
        });

        it('debería usar "SYSTEM" como who por defecto', async () => {
            const auditId = await logAudit({
                decision: AuditDecisionTypes.DETECT_EVENT,
                what: {
                    eventsDetected: 5
                }
            });

            const prisma = getTestPrisma();
            const saved = await prisma.auditLog.findUnique({
                where: { id: auditId }
            });

            expect(saved?.who).toBe('SYSTEM');
        });

        it('debería manejar errores sin bloquear', async () => {
            // Intentar crear con datos inválidos (debería fallar pero no bloquear)
            const prisma = getTestPrisma();
            const originalCreate = prisma.auditLog.create;
            
            // Mock para simular error
            jest.spyOn(prisma.auditLog, 'create').mockRejectedValueOnce(new Error('DB Error'));

            // Debería retornar string vacío pero no lanzar error
            const auditId = await logAudit({
                decision: AuditDecisionTypes.CALCULATE_KPI,
                what: { test: true }
            });

            expect(auditId).toBe('');
            
            // Restaurar
            jest.restoreAllMocks();
        });
    });

    describe('getAuditLogs', () => {
        beforeEach(async () => {
            // Crear algunos logs de prueba
            await logAudit({
                decision: AuditDecisionTypes.VALIDATE_SESSION,
                what: { sessionId, passed: true },
                organizationId,
                sessionId
            });

            await logAudit({
                decision: AuditDecisionTypes.DETECT_EVENT,
                what: { eventsDetected: 3 },
                organizationId,
                sessionId
            });

            await logAudit({
                decision: AuditDecisionTypes.APPLY_OFFSET,
                what: { applied: true },
                organizationId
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
                organizationId
            });

            expect(logs.length).toBeGreaterThan(0);
            expect(logs.every(log => log.organizationId === organizationId)).toBe(true);
        });

        it('debería filtrar por sessionId', async () => {
            const logs = await getAuditLogs({
                sessionId
            });

            expect(logs.length).toBeGreaterThan(0);
            expect(logs.every(log => log.sessionId === sessionId)).toBe(true);
        });

        it('debería filtrar por who', async () => {
            const logs = await getAuditLogs({
                who: 'SYSTEM'
            });

            expect(logs.length).toBeGreaterThan(0);
            expect(logs.every(log => log.who === 'SYSTEM')).toBe(true);
        });

        it('debería filtrar por rango de fechas', async () => {
            const startDate = new Date(Date.now() - 24 * 60 * 60 * 1000); // Hace 24 horas
            const endDate = new Date();

            const logs = await getAuditLogs({
                startDate,
                endDate
            });

            expect(logs.length).toBeGreaterThan(0);
            logs.forEach(log => {
                expect(log.when >= startDate).toBe(true);
                expect(log.when <= endDate).toBe(true);
            });
        });

        it('debería limitar resultados', async () => {
            const logs = await getAuditLogs({
                limit: 2
            });

            expect(logs.length).toBeLessThanOrEqual(2);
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
