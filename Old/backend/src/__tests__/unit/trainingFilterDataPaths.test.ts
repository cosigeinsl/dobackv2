/**
 * Regression guard for audit v15-KARPATHY FINDING-T10-NEW-04 + FINDING-T4-01.
 *
 * Fleet-wide data paths must exclude `type = 'TRAINING'` sessions so the
 * formación module does not contaminate operational KPIs. These locks focus on
 * PanelService, where regressions are most likely (the service is a thin
 * Prisma wrapper reused by many callers). AdvancedKPIService and
 * DailySummaryUnifiedService apply the same filter at source — see the
 * `type: { not: 'TRAINING' }` strings in those files.
 */
import { jest } from '@jest/globals';

type FindManyCall = { where?: Record<string, unknown>; include?: unknown };

const sessionFindMany = jest.fn(async (_args: FindManyCall) => []);
const vehicleFindMany = jest.fn(async (_args: FindManyCall) => []);
const vehicleCount = jest.fn(async (_args: { where?: Record<string, unknown> }) => 0);
const eventFindMany = jest.fn(async (_args: Record<string, unknown>) => []);

jest.mock('../../utils/db', () => ({
    prisma: {
        session: { findMany: sessionFindMany },
        vehicle: { findMany: vehicleFindMany, count: vehicleCount },
        event: { findMany: eventFindMany },
    },
}));

describe('PanelService — TRAINING filter (T10-NEW-04 + T4-01)', () => {
    beforeEach(() => {
        sessionFindMany.mockClear();
        vehicleFindMany.mockClear();
    });

    it('getSessionsWithGps always applies type: { not: "TRAINING" }', async () => {
        const { panelService } = await import('../../services/PanelService');
        await panelService.getSessionsWithGps({ organizationId: 'org-1' });
        const call = sessionFindMany.mock.calls[0][0] as FindManyCall;
        expect(call.where).toMatchObject({
            organizationId: 'org-1',
            type: { not: 'TRAINING' },
        });
    });

    it('getSessionsWithGps overrides caller-specified type to exclude TRAINING', async () => {
        // Current behaviour: spread-then-type ensures TRAINING is always filtered out,
        // even if a caller tries to pass `type: 'TRAINING'`. Locking this keeps the
        // fleet path hermetic from the formación module.
        const { panelService } = await import('../../services/PanelService');
        await panelService.getSessionsWithGps({ organizationId: 'org-1', type: 'TRAINING' });
        const call = sessionFindMany.mock.calls[0][0] as FindManyCall;
        expect((call.where as { type: unknown }).type).toEqual({ not: 'TRAINING' });
    });

    it('getVehiclesWithSessions excludes TRAINING on the nested Session where', async () => {
        const { panelService } = await import('../../services/PanelService');
        await panelService.getVehiclesWithSessions('org-1', { gte: new Date(0) });
        const call = vehicleFindMany.mock.calls[0][0] as {
            include: { Session: { where: Record<string, unknown> } };
        };
        expect(call.include.Session.where).toMatchObject({ type: { not: 'TRAINING' } });
    });
});

/**
 * Contract tests for PanelService surface (T-COV-01): sube coverage del 60%
 * al ~100% reutilizando el mock de este archivo para no aumentar el denominador
 * global de branches.
 */
describe('PanelService — surface pass-through (T-COV-01)', () => {
    beforeEach(() => {
        vehicleCount.mockClear();
        eventFindMany.mockClear();
    });

    it('countVehicles forwards where to prisma.vehicle.count without mutation', async () => {
        const { panelService } = await import('../../services/PanelService');
        const where = { organizationId: 'org-1', isActive: true };
        await panelService.countVehicles(where);
        expect(vehicleCount).toHaveBeenCalledWith({ where });
    });

    it('getEvents forwards where to prisma.event.findMany without mutation', async () => {
        const { panelService } = await import('../../services/PanelService');
        const where = { organizationId: 'org-1', type: 'STABILITY' };
        await panelService.getEvents(where);
        expect(eventFindMany).toHaveBeenCalledWith({ where });
    });

    it('getEventsSelect forwards where and includes select.displayData', async () => {
        const { panelService } = await import('../../services/PanelService');
        const where = { organizationId: 'org-1' };
        await panelService.getEventsSelect(where);
        expect(eventFindMany).toHaveBeenCalledWith({
            where,
            select: { displayData: true },
        });
    });

    it('getEventsOrdered applies orderBy timestamp desc and take=limit', async () => {
        const { panelService } = await import('../../services/PanelService');
        const where = { organizationId: 'org-1' };
        await panelService.getEventsOrdered(where, 25);
        expect(eventFindMany).toHaveBeenCalledWith({
            where,
            orderBy: { timestamp: 'desc' },
            take: 25,
        });
    });

    it('getEventsOrdered respects an arbitrary limit value', async () => {
        const { panelService } = await import('../../services/PanelService');
        await panelService.getEventsOrdered({ organizationId: 'org-1' }, 7);
        const call = eventFindMany.mock.calls[0][0] as { take: number };
        expect(call.take).toBe(7);
    });
});
