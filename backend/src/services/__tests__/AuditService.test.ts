/**
 * Tests Unitarios para AuditService (mocked Prisma)
 */

// Mock del logger (must match createLogger pattern used in source)
jest.mock('../../utils/logger', () => ({
    createLogger: jest.fn(() => ({
        debug: jest.fn(),
        info: jest.fn(),
        warn: jest.fn(),
        error: jest.fn()
    }))
}));

// Mock de prisma - use inline jest.fn() to avoid hoisting issues
jest.mock('../../lib/prisma', () => ({
    prisma: {
        auditLog: {
            create: jest.fn(),
            findMany: jest.fn(),
            findUnique: jest.fn()
        }
    }
}));

import { logAudit, getAuditLogs, AuditDecisionTypes } from '../AuditService';
import { prisma } from '../../lib/prisma';

// Typed references for convenience
const mockCreate = prisma.auditLog.create as jest.Mock;
const mockFindMany = prisma.auditLog.findMany as jest.Mock;

describe('AuditService', () => {
    beforeEach(() => {
        jest.clearAllMocks();
    });

    describe('logAudit', () => {
        it('deberia registrar entrada de auditoria', async () => {
            const fakeId = 'audit-123';
            mockCreate.mockResolvedValue({
                id: fakeId,
                decision: AuditDecisionTypes.VALIDATE_SESSION,
                who: 'TEST_USER'
            });

            const auditId = await logAudit({
                decision: AuditDecisionTypes.VALIDATE_SESSION,
                who: 'TEST_USER',
                what: {
                    sessionId: 'session-1',
                    passed: true
                },
                why: 'Test audit log',
                confidence: 1.0,
                organizationId: 'org-1',
                sessionId: 'session-1'
            });

            expect(auditId).toBe(fakeId);
            expect(mockCreate).toHaveBeenCalledWith({
                data: expect.objectContaining({
                    decision: AuditDecisionTypes.VALIDATE_SESSION,
                    who: 'TEST_USER',
                    confidence: 1.0,
                    organizationId: 'org-1',
                    sessionId: 'session-1'
                })
            });
        });

        it('deberia usar "SYSTEM" como who por defecto', async () => {
            mockCreate.mockResolvedValue({
                id: 'audit-456',
                decision: AuditDecisionTypes.DETECT_EVENT,
                who: 'SYSTEM'
            });

            const auditId = await logAudit({
                decision: AuditDecisionTypes.DETECT_EVENT,
                what: {
                    eventsDetected: 5
                }
            });

            expect(auditId).toBe('audit-456');
            expect(mockCreate).toHaveBeenCalledWith({
                data: expect.objectContaining({
                    who: 'SYSTEM'
                })
            });
        });

        it('deberia manejar errores sin bloquear', async () => {
            mockCreate.mockRejectedValueOnce(new Error('DB Error'));

            const auditId = await logAudit({
                decision: AuditDecisionTypes.CALCULATE_KPI,
                what: { test: true }
            });

            // Should return empty string on error, not throw
            expect(auditId).toBe('');
        });
    });

    describe('getAuditLogs', () => {
        const mockLogs = [
            {
                id: 'log-1',
                decision: AuditDecisionTypes.VALIDATE_SESSION,
                who: 'SYSTEM',
                what: { sessionId: 'session-1', passed: true },
                organizationId: 'org-1',
                sessionId: 'session-1',
                when: new Date('2026-03-29T12:00:00Z')
            },
            {
                id: 'log-2',
                decision: AuditDecisionTypes.DETECT_EVENT,
                who: 'SYSTEM',
                what: { eventsDetected: 3 },
                organizationId: 'org-1',
                sessionId: 'session-1',
                when: new Date('2026-03-29T11:00:00Z')
            },
            {
                id: 'log-3',
                decision: AuditDecisionTypes.APPLY_OFFSET,
                who: 'SYSTEM',
                what: { applied: true },
                organizationId: 'org-1',
                sessionId: null,
                when: new Date('2026-03-29T10:00:00Z')
            }
        ];

        it('deberia filtrar por decision', async () => {
            const filtered = mockLogs.filter(l => l.decision === AuditDecisionTypes.VALIDATE_SESSION);
            mockFindMany.mockResolvedValue(filtered);

            const logs = await getAuditLogs({
                decision: AuditDecisionTypes.VALIDATE_SESSION
            });

            expect(logs.length).toBeGreaterThan(0);
            expect(logs.every((log: { decision: string }) => log.decision === AuditDecisionTypes.VALIDATE_SESSION)).toBe(true);
            expect(mockFindMany).toHaveBeenCalledWith(
                expect.objectContaining({
                    where: expect.objectContaining({ decision: AuditDecisionTypes.VALIDATE_SESSION })
                })
            );
        });

        it('deberia filtrar por organizationId', async () => {
            mockFindMany.mockResolvedValue(mockLogs);

            const logs = await getAuditLogs({
                organizationId: 'org-1'
            });

            expect(logs.length).toBeGreaterThan(0);
            expect(mockFindMany).toHaveBeenCalledWith(
                expect.objectContaining({
                    where: expect.objectContaining({ organizationId: 'org-1' })
                })
            );
        });

        it('deberia filtrar por sessionId', async () => {
            const filtered = mockLogs.filter(l => l.sessionId === 'session-1');
            mockFindMany.mockResolvedValue(filtered);

            const logs = await getAuditLogs({
                sessionId: 'session-1'
            });

            expect(logs.length).toBeGreaterThan(0);
            expect(mockFindMany).toHaveBeenCalledWith(
                expect.objectContaining({
                    where: expect.objectContaining({ sessionId: 'session-1' })
                })
            );
        });

        it('deberia filtrar por who', async () => {
            mockFindMany.mockResolvedValue(mockLogs);

            const logs = await getAuditLogs({
                who: 'SYSTEM'
            });

            expect(logs.length).toBeGreaterThan(0);
            expect(mockFindMany).toHaveBeenCalledWith(
                expect.objectContaining({
                    where: expect.objectContaining({ who: 'SYSTEM' })
                })
            );
        });

        it('deberia filtrar por rango de fechas', async () => {
            const startDate = new Date('2026-03-29T00:00:00Z');
            const endDate = new Date('2026-03-29T23:59:59Z');
            mockFindMany.mockResolvedValue(mockLogs);

            const logs = await getAuditLogs({
                startDate,
                endDate
            });

            expect(logs.length).toBeGreaterThan(0);
            expect(mockFindMany).toHaveBeenCalledWith(
                expect.objectContaining({
                    where: expect.objectContaining({
                        when: { gte: startDate, lte: endDate }
                    })
                })
            );
        });

        it('deberia limitar resultados', async () => {
            mockFindMany.mockResolvedValue(mockLogs.slice(0, 2));

            const logs = await getAuditLogs({
                limit: 2
            });

            expect(logs.length).toBeLessThanOrEqual(2);
            expect(mockFindMany).toHaveBeenCalledWith(
                expect.objectContaining({
                    take: 2
                })
            );
        });

        it('deberia ordenar por fecha descendente', async () => {
            mockFindMany.mockResolvedValue(mockLogs);

            await getAuditLogs({});

            expect(mockFindMany).toHaveBeenCalledWith(
                expect.objectContaining({
                    orderBy: { when: 'desc' }
                })
            );
        });
    });
});
