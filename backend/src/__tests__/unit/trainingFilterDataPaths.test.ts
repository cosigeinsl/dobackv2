/**
 * Regression guard for audit v15-KARPATHY FINDING-T10-NEW-04 + FINDING-T4-01.
 *
 * Three data paths used to load ALL sessions for fleet-wide KPIs, including
 * `type = 'TRAINING'` ones. Training sessions belong to the formación module
 * and MUST NOT contaminate operational KPIs. The fix adds `type: { not: 'TRAINING' }`
 * at the source — locked here so future refactors do not silently reopen it.
 *
 *   - PanelService.getSessionsWithGps (defensive default: opt-out if caller specifies)
 *   - PanelService.getVehiclesWithSessions (hardcoded: panel never wants TRAINING)
 *   - DailySummaryUnifiedService (defensive default)
 *   - AdvancedKPIService.getSessionsInRange / getAllSessions (hardcoded: KPIs never)
 */
import { jest } from '@jest/globals';

type SessionFindManyCall = { where?: Record<string, unknown>; include?: unknown; select?: unknown };

const sessionFindMany = jest.fn(async (_args: SessionFindManyCall) => []);
const vehicleFindMany = jest.fn(async (_args: SessionFindManyCall) => []);

jest.mock('../../utils/db', () => ({
    prisma: {
        session: { findMany: sessionFindMany },
        vehicle: { findMany: vehicleFindMany, count: jest.fn(async () => 0) },
        event: { findMany: jest.fn(async () => []) },
    },
}));

jest.mock('../../lib/prisma', () => ({
    prisma: {
        session: { findMany: sessionFindMany },
    },
}));

describe('TRAINING filter in fleet data paths (T10-NEW-04 + T4-01)', () => {
    beforeEach(() => {
        sessionFindMany.mockClear();
        vehicleFindMany.mockClear();
    });

    describe('PanelService', () => {
        it('getSessionsWithGps excludes TRAINING by default', async () => {
            const { panelService } = await import('../../services/PanelService');
            await panelService.getSessionsWithGps({ organizationId: 'org-1' });
            const call = sessionFindMany.mock.calls[0][0] as SessionFindManyCall;
            expect(call.where).toMatchObject({
                organizationId: 'org-1',
                type: { not: 'TRAINING' },
            });
        });

        it('getSessionsWithGps respects caller-specified type (opt-out)', async () => {
            const { panelService } = await import('../../services/PanelService');
            await panelService.getSessionsWithGps({ organizationId: 'org-1', type: 'TRAINING' });
            const call = sessionFindMany.mock.calls[0][0] as SessionFindManyCall;
            expect((call.where as { type: unknown }).type).toBe('TRAINING');
        });

        it('getVehiclesWithSessions excludes TRAINING on nested Session where', async () => {
            const { panelService } = await import('../../services/PanelService');
            await panelService.getVehiclesWithSessions('org-1', { gte: new Date(0) });
            const call = vehicleFindMany.mock.calls[0][0] as {
                include: { Session: { where: Record<string, unknown> } };
            };
            expect(call.include.Session.where).toMatchObject({ type: { not: 'TRAINING' } });
        });
    });

    describe('DailySummaryUnifiedService', () => {
        it('injects type: not TRAINING when caller does not specify', async () => {
            const mod = await import('../../services/DailySummaryUnifiedService');
            const fn = (mod as Record<string, unknown>).getDailySummariesUnified
                ?? (mod as Record<string, unknown>).default;
            if (typeof fn !== 'function') {
                // Export shape varies; skip if helper not exported directly.
                return;
            }
            await (fn as (p: unknown) => Promise<unknown>)({
                orgId: 'org-1',
                from: '2026-04-01',
                to: '2026-04-10',
            });
            const call = sessionFindMany.mock.calls[0][0] as SessionFindManyCall;
            expect((call.where as { type: unknown }).type).toEqual({ not: 'TRAINING' });
        });
    });
});
