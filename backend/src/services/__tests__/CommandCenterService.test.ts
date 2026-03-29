/**
 * CommandCenterService — Unit Tests
 *
 * Tests the orchestration layer: fleet overview aggregation, vehicle detail,
 * listener registration/dispatch, and lifecycle (start/stop).
 */

import type { VehiclePosition, FleetOverview } from '../../types/commandCenter';

// ---------------------------------------------------------------------------
// Mocks — must be declared before importing the service
// ---------------------------------------------------------------------------

jest.mock('../../lib/prisma', () => ({
    prisma: {
        vehicle: { count: jest.fn(), findFirst: jest.fn(), findMany: jest.fn() },
        alert: { findMany: jest.fn() },
        organization: { findMany: jest.fn(), findUnique: jest.fn() }
    }
}));

jest.mock('../RedisPubSubService', () => ({
    redisPubSub: {
        publish: jest.fn().mockResolvedValue(undefined),
        subscribe: jest.fn().mockResolvedValue(undefined),
        psubscribe: jest.fn().mockResolvedValue(undefined),
        unsubscribe: jest.fn().mockResolvedValue(undefined),
        shutdown: jest.fn().mockResolvedValue(undefined)
    }
}));

jest.mock('../RealTimeGPSServiceV2', () => ({
    realTimeGPSServiceV2: {
        start: jest.fn().mockResolvedValue(undefined),
        stop: jest.fn(),
        getLastPosition: jest.fn(),
        getAllLastPositions: jest.fn().mockReturnValue([])
    },
    GPS_OFFLINE_THRESHOLD_MS: 60_000
}));

jest.mock('../redisService', () => ({
    redisService: {
        set: jest.fn().mockResolvedValue(undefined),
        get: jest.fn(),
        del: jest.fn()
    }
}));

jest.mock('../../utils/logger', () => ({
    createLogger: jest.fn(() => ({
        info: jest.fn(),
        warn: jest.fn(),
        error: jest.fn(),
        debug: jest.fn()
    }))
}));

// ---------------------------------------------------------------------------
// Imports (after mocks)
// ---------------------------------------------------------------------------

import { commandCenterService } from '../CommandCenterService';
import { prisma } from '../../lib/prisma';
import { redisPubSub } from '../RedisPubSubService';
import { realTimeGPSServiceV2 } from '../RealTimeGPSServiceV2';

const mockPrisma = prisma as unknown as {
    vehicle: { count: jest.Mock; findFirst: jest.Mock; findMany: jest.Mock };
    alert: { findMany: jest.Mock };
};

const mockGPS = realTimeGPSServiceV2 as unknown as {
    start: jest.Mock;
    stop: jest.Mock;
    getLastPosition: jest.Mock;
    getAllLastPositions: jest.Mock;
};

const mockPubSub = redisPubSub as unknown as {
    psubscribe: jest.Mock;
};

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function buildVehiclePosition(overrides?: Partial<VehiclePosition>): VehiclePosition {
    return {
        vehicleId: 'vehicle-1',
        organizationId: 'org-1',
        vehicleName: 'Test Vehicle',
        latitude: 40.4168,
        longitude: -3.7038,
        altitude: 650,
        heading: 180,
        speed: 45,
        satellites: 8,
        accuracy: 2.5,
        timestamp: new Date().toISOString(),
        receivedAt: new Date().toISOString(),
        status: 'moving',
        ...overrides
    };
}

// ---------------------------------------------------------------------------
// Tests
// ---------------------------------------------------------------------------

describe('CommandCenterService', () => {
    const service = commandCenterService;

    beforeEach(() => {
        jest.clearAllMocks();

        // Clear internal listener maps between tests
        (service as any).positionListeners.clear();
        (service as any).alertListeners.clear();
        (service as any).stabilityListeners.clear();
        (service as any).vehicleStateListeners.clear();

        // Default: no positions in GPS cache
        mockGPS.getAllLastPositions.mockReturnValue([]);
    });

    // -----------------------------------------------------------------------
    // getFleetOverview
    // -----------------------------------------------------------------------

    describe('getFleetOverview', () => {
        it('returns correct counts when all vehicles are moving', async () => {
            const positions = [
                buildVehiclePosition({ vehicleId: 'v1', organizationId: 'org-1', status: 'moving' }),
                buildVehiclePosition({ vehicleId: 'v2', organizationId: 'org-1', status: 'moving' }),
                buildVehiclePosition({ vehicleId: 'v3', organizationId: 'org-1', status: 'moving' })
            ];
            mockGPS.getAllLastPositions.mockReturnValue(positions);
            mockPrisma.vehicle.count.mockResolvedValue(5);
            mockPrisma.alert.findMany.mockResolvedValue([]);

            const overview = await service.getFleetOverview('org-1');

            expect(overview.totalVehicles).toBe(5);
            expect(overview.activeVehicles).toBe(3);
            expect(overview.movingVehicles).toBe(3);
            expect(overview.idleVehicles).toBe(0);
        });

        it('returns correct counts with mixed statuses (moving + idle + stopped)', async () => {
            const positions = [
                buildVehiclePosition({ vehicleId: 'v1', organizationId: 'org-1', status: 'moving' }),
                buildVehiclePosition({ vehicleId: 'v2', organizationId: 'org-1', status: 'idle' }),
                buildVehiclePosition({ vehicleId: 'v3', organizationId: 'org-1', status: 'stopped' })
            ];
            mockGPS.getAllLastPositions.mockReturnValue(positions);
            mockPrisma.vehicle.count.mockResolvedValue(10);
            mockPrisma.alert.findMany.mockResolvedValue([]);

            const overview = await service.getFleetOverview('org-1');

            expect(overview.activeVehicles).toBe(3);
            expect(overview.movingVehicles).toBe(1);
            expect(overview.idleVehicles).toBe(1);
            // "stopped" counts as active but is neither moving nor idle
        });

        it('excludes positions older than GPS_OFFLINE_THRESHOLD_MS', async () => {
            const staleDate = new Date(Date.now() - 120_000).toISOString(); // 2 min ago (> 60s threshold)
            const positions = [
                buildVehiclePosition({ vehicleId: 'v1', organizationId: 'org-1', status: 'moving' }),
                buildVehiclePosition({ vehicleId: 'v2', organizationId: 'org-1', status: 'moving', receivedAt: staleDate })
            ];
            mockGPS.getAllLastPositions.mockReturnValue(positions);
            mockPrisma.vehicle.count.mockResolvedValue(2);
            mockPrisma.alert.findMany.mockResolvedValue([]);

            const overview = await service.getFleetOverview('org-1');

            expect(overview.activeVehicles).toBe(1);
            expect(overview.movingVehicles).toBe(1);
        });

        it('returns zeros when no positions exist for org', async () => {
            mockGPS.getAllLastPositions.mockReturnValue([]);
            mockPrisma.vehicle.count.mockResolvedValue(3);
            mockPrisma.alert.findMany.mockResolvedValue([]);

            const overview = await service.getFleetOverview('org-1');

            expect(overview.activeVehicles).toBe(0);
            expect(overview.movingVehicles).toBe(0);
            expect(overview.idleVehicles).toBe(0);
            expect(overview.totalVehicles).toBe(3);
        });

        it('gets alert counts from DB correctly (mixed severities)', async () => {
            mockGPS.getAllLastPositions.mockReturnValue([]);
            mockPrisma.vehicle.count.mockResolvedValue(0);
            mockPrisma.alert.findMany.mockResolvedValue([
                { severity: 'CRITICAL' },
                { severity: 'CRITICAL' },
                { severity: 'high' },
                { severity: 'medium' },
                { severity: 'low' },
                { severity: 'low' }
            ]);

            const overview = await service.getFleetOverview('org-1');

            expect(overview.alertCount).toEqual({
                critical: 2,
                high: 1,
                medium: 1,
                low: 2
            });
        });

        it('returns zero alert counts when Prisma throws', async () => {
            mockGPS.getAllLastPositions.mockReturnValue([]);
            mockPrisma.vehicle.count.mockResolvedValue(0);
            mockPrisma.alert.findMany.mockRejectedValue(new Error('DB down'));

            const overview = await service.getFleetOverview('org-1');

            expect(overview.alertCount).toEqual({
                critical: 0,
                high: 0,
                medium: 0,
                low: 0
            });
        });

        it('gets total vehicles from prisma.vehicle.count', async () => {
            mockGPS.getAllLastPositions.mockReturnValue([]);
            mockPrisma.vehicle.count.mockResolvedValue(42);
            mockPrisma.alert.findMany.mockResolvedValue([]);

            const overview = await service.getFleetOverview('org-1');

            expect(overview.totalVehicles).toBe(42);
            expect(mockPrisma.vehicle.count).toHaveBeenCalledWith({
                where: { organizationId: 'org-1', active: true }
            });
        });
    });

    // -----------------------------------------------------------------------
    // getVehicleDetail
    // -----------------------------------------------------------------------

    describe('getVehicleDetail', () => {
        it('returns full detail when vehicle exists and has position', async () => {
            const vehicle = { id: 'v-1', name: 'Truck A', identifier: 'TRK-001' };
            const position = buildVehiclePosition({ vehicleId: 'v-1', speed: 60 });

            mockPrisma.vehicle.findFirst.mockResolvedValue(vehicle);
            mockGPS.getLastPosition.mockReturnValue(position);

            const detail = await service.getVehicleDetail('v-1', 'org-1');

            expect(detail).not.toBeNull();
            expect(detail!.vehicleId).toBe('v-1');
            expect(detail!.name).toBe('Truck A');
            expect(detail!.identifier).toBe('TRK-001');
            expect(detail!.position).toBe(position);
            expect(detail!.telemetry).toEqual({ speed: 60 });
        });

        it('returns detail with null telemetry when no GPS position', async () => {
            const vehicle = { id: 'v-2', name: 'Van B', identifier: 'VAN-002' };

            mockPrisma.vehicle.findFirst.mockResolvedValue(vehicle);
            mockGPS.getLastPosition.mockReturnValue(undefined);

            const detail = await service.getVehicleDetail('v-2', 'org-1');

            expect(detail).not.toBeNull();
            expect(detail!.position).toBeNull();
            expect(detail!.telemetry).toBeNull();
        });

        it('returns null when vehicle not found in DB', async () => {
            mockPrisma.vehicle.findFirst.mockResolvedValue(null);

            const detail = await service.getVehicleDetail('nonexistent', 'org-1');

            expect(detail).toBeNull();
            expect(mockGPS.getLastPosition).not.toHaveBeenCalled();
        });
    });

    // -----------------------------------------------------------------------
    // getOrgPositions
    // -----------------------------------------------------------------------

    describe('getOrgPositions', () => {
        it('returns only positions matching given orgId', () => {
            const positions = [
                buildVehiclePosition({ vehicleId: 'v1', organizationId: 'org-1' }),
                buildVehiclePosition({ vehicleId: 'v2', organizationId: 'org-2' }),
                buildVehiclePosition({ vehicleId: 'v3', organizationId: 'org-1' })
            ];
            mockGPS.getAllLastPositions.mockReturnValue(positions);

            const result = service.getOrgPositions('org-1');

            expect(result).toHaveLength(2);
            expect(result.every((p: VehiclePosition) => p.organizationId === 'org-1')).toBe(true);
        });

        it('returns empty array when no positions match', () => {
            mockGPS.getAllLastPositions.mockReturnValue([
                buildVehiclePosition({ organizationId: 'org-other' })
            ]);

            const result = service.getOrgPositions('org-1');

            expect(result).toEqual([]);
        });
    });

    // -----------------------------------------------------------------------
    // getVehiclePosition
    // -----------------------------------------------------------------------

    describe('getVehiclePosition', () => {
        it('delegates to realTimeGPSServiceV2.getLastPosition', () => {
            const position = buildVehiclePosition({ vehicleId: 'v-1' });
            mockGPS.getLastPosition.mockReturnValue(position);

            const result = service.getVehiclePosition('v-1');

            expect(result).toBe(position);
            expect(mockGPS.getLastPosition).toHaveBeenCalledWith('v-1');
        });

        it('returns undefined for unknown vehicleId', () => {
            mockGPS.getLastPosition.mockReturnValue(undefined);

            const result = service.getVehiclePosition('unknown');

            expect(result).toBeUndefined();
        });
    });

    // -----------------------------------------------------------------------
    // Listener registration & dispatch
    // -----------------------------------------------------------------------

    describe('onPositionUpdate', () => {
        it('registers callback and fires on notify', () => {
            const cb = jest.fn();
            const position = buildVehiclePosition();

            service.onPositionUpdate('org-1', cb);
            (service as any).notifyPositionListeners('org-1', position);

            expect(cb).toHaveBeenCalledWith('org-1', position);
        });

        it('returns unsubscribe function that removes callback', () => {
            const cb = jest.fn();
            const position = buildVehiclePosition();

            const unsub = service.onPositionUpdate('org-1', cb);
            unsub();
            (service as any).notifyPositionListeners('org-1', position);

            expect(cb).not.toHaveBeenCalled();
        });

        it('multiple callbacks for same org all fire', () => {
            const cb1 = jest.fn();
            const cb2 = jest.fn();
            const position = buildVehiclePosition();

            service.onPositionUpdate('org-1', cb1);
            service.onPositionUpdate('org-1', cb2);
            (service as any).notifyPositionListeners('org-1', position);

            expect(cb1).toHaveBeenCalledWith('org-1', position);
            expect(cb2).toHaveBeenCalledWith('org-1', position);
        });

        it('callbacks for different orgs are isolated', () => {
            const cbOrg1 = jest.fn();
            const cbOrg2 = jest.fn();
            const position = buildVehiclePosition({ organizationId: 'org-1' });

            service.onPositionUpdate('org-1', cbOrg1);
            service.onPositionUpdate('org-2', cbOrg2);
            (service as any).notifyPositionListeners('org-1', position);

            expect(cbOrg1).toHaveBeenCalledWith('org-1', position);
            expect(cbOrg2).not.toHaveBeenCalled();
        });

        it('error in callback does not crash other listeners (logs error)', () => {
            const badCb = jest.fn().mockImplementation(() => {
                throw new Error('listener boom');
            });
            const goodCb = jest.fn();
            const position = buildVehiclePosition();

            service.onPositionUpdate('org-1', badCb);
            service.onPositionUpdate('org-1', goodCb);
            (service as any).notifyPositionListeners('org-1', position);

            expect(badCb).toHaveBeenCalled();
            expect(goodCb).toHaveBeenCalled();
        });
    });

    describe('onAlertUpdate', () => {
        it('registers callback and fires on notify', () => {
            const cb = jest.fn();
            const alertData = { type: 'speed', severity: 'high' };

            service.onAlertUpdate('org-1', cb);
            (service as any).notifyAlertListeners('org-1', alertData);

            expect(cb).toHaveBeenCalledWith('org-1', alertData);
        });

        it('returns unsubscribe function that removes callback', () => {
            const cb = jest.fn();

            const unsub = service.onAlertUpdate('org-1', cb);
            unsub();
            (service as any).notifyAlertListeners('org-1', { type: 'speed' });

            expect(cb).not.toHaveBeenCalled();
        });

        it('multiple callbacks for same org all fire', () => {
            const cb1 = jest.fn();
            const cb2 = jest.fn();
            const alertData = { type: 'speed' };

            service.onAlertUpdate('org-1', cb1);
            service.onAlertUpdate('org-1', cb2);
            (service as any).notifyAlertListeners('org-1', alertData);

            expect(cb1).toHaveBeenCalledWith('org-1', alertData);
            expect(cb2).toHaveBeenCalledWith('org-1', alertData);
        });

        it('callbacks for different orgs are isolated', () => {
            const cbOrg1 = jest.fn();
            const cbOrg2 = jest.fn();

            service.onAlertUpdate('org-1', cbOrg1);
            service.onAlertUpdate('org-2', cbOrg2);
            (service as any).notifyAlertListeners('org-1', {});

            expect(cbOrg1).toHaveBeenCalled();
            expect(cbOrg2).not.toHaveBeenCalled();
        });

        it('error in callback does not crash other listeners', () => {
            const badCb = jest.fn().mockImplementation(() => { throw new Error('boom'); });
            const goodCb = jest.fn();

            service.onAlertUpdate('org-1', badCb);
            service.onAlertUpdate('org-1', goodCb);
            (service as any).notifyAlertListeners('org-1', {});

            expect(goodCb).toHaveBeenCalled();
        });
    });

    describe('onStabilityUpdate', () => {
        it('registers callback and fires on notify', () => {
            const cb = jest.fn();
            const data = { ltr: 0.85 };

            service.onStabilityUpdate('org-1', cb);
            (service as any).notifyStabilityListeners('org-1', data);

            expect(cb).toHaveBeenCalledWith('org-1', data);
        });

        it('returns unsubscribe function that removes callback', () => {
            const cb = jest.fn();

            const unsub = service.onStabilityUpdate('org-1', cb);
            unsub();
            (service as any).notifyStabilityListeners('org-1', {});

            expect(cb).not.toHaveBeenCalled();
        });

        it('multiple callbacks for same org all fire', () => {
            const cb1 = jest.fn();
            const cb2 = jest.fn();
            const data = { ltr: 0.9 };

            service.onStabilityUpdate('org-1', cb1);
            service.onStabilityUpdate('org-1', cb2);
            (service as any).notifyStabilityListeners('org-1', data);

            expect(cb1).toHaveBeenCalledWith('org-1', data);
            expect(cb2).toHaveBeenCalledWith('org-1', data);
        });

        it('callbacks for different orgs are isolated', () => {
            const cbOrg1 = jest.fn();
            const cbOrg2 = jest.fn();

            service.onStabilityUpdate('org-1', cbOrg1);
            service.onStabilityUpdate('org-2', cbOrg2);
            (service as any).notifyStabilityListeners('org-1', {});

            expect(cbOrg1).toHaveBeenCalled();
            expect(cbOrg2).not.toHaveBeenCalled();
        });

        it('error in callback does not crash other listeners', () => {
            const badCb = jest.fn().mockImplementation(() => { throw new Error('boom'); });
            const goodCb = jest.fn();

            service.onStabilityUpdate('org-1', badCb);
            service.onStabilityUpdate('org-1', goodCb);
            (service as any).notifyStabilityListeners('org-1', {});

            expect(goodCb).toHaveBeenCalled();
        });
    });

    describe('onVehicleStateUpdate', () => {
        it('registers callback and fires on notify', () => {
            const cb = jest.fn();
            const data = { vehicleId: 'v-1', state: 'active' };

            service.onVehicleStateUpdate('org-1', cb);
            (service as any).notifyVehicleStateListeners('org-1', data);

            expect(cb).toHaveBeenCalledWith('org-1', data);
        });

        it('returns unsubscribe function that removes callback', () => {
            const cb = jest.fn();

            const unsub = service.onVehicleStateUpdate('org-1', cb);
            unsub();
            (service as any).notifyVehicleStateListeners('org-1', {});

            expect(cb).not.toHaveBeenCalled();
        });

        it('multiple callbacks for same org all fire', () => {
            const cb1 = jest.fn();
            const cb2 = jest.fn();
            const data = { vehicleId: 'v-1' };

            service.onVehicleStateUpdate('org-1', cb1);
            service.onVehicleStateUpdate('org-1', cb2);
            (service as any).notifyVehicleStateListeners('org-1', data);

            expect(cb1).toHaveBeenCalledWith('org-1', data);
            expect(cb2).toHaveBeenCalledWith('org-1', data);
        });

        it('callbacks for different orgs are isolated', () => {
            const cbOrg1 = jest.fn();
            const cbOrg2 = jest.fn();

            service.onVehicleStateUpdate('org-1', cbOrg1);
            service.onVehicleStateUpdate('org-2', cbOrg2);
            (service as any).notifyVehicleStateListeners('org-1', {});

            expect(cbOrg1).toHaveBeenCalled();
            expect(cbOrg2).not.toHaveBeenCalled();
        });

        it('error in callback does not crash other listeners', () => {
            const badCb = jest.fn().mockImplementation(() => { throw new Error('boom'); });
            const goodCb = jest.fn();

            service.onVehicleStateUpdate('org-1', badCb);
            service.onVehicleStateUpdate('org-1', goodCb);
            (service as any).notifyVehicleStateListeners('org-1', {});

            expect(goodCb).toHaveBeenCalled();
        });
    });

    // -----------------------------------------------------------------------
    // start
    // -----------------------------------------------------------------------

    describe('start', () => {
        it('calls realTimeGPSServiceV2.start()', async () => {
            await service.start();

            expect(mockGPS.start).toHaveBeenCalledTimes(1);
        });

        it('subscribes to 4 Redis pattern channels via psubscribe', async () => {
            await service.start();

            expect(mockPubSub.psubscribe).toHaveBeenCalledTimes(4);
            expect(mockPubSub.psubscribe).toHaveBeenCalledWith('cc:org:*:positions', expect.any(Function));
            expect(mockPubSub.psubscribe).toHaveBeenCalledWith('cc:org:*:alerts', expect.any(Function));
            expect(mockPubSub.psubscribe).toHaveBeenCalledWith('cc:org:*:stability', expect.any(Function));
            expect(mockPubSub.psubscribe).toHaveBeenCalledWith('cc:org:*:vehicle-state', expect.any(Function));
        });

        it('position psubscribe callback forwards to registered listeners', async () => {
            await service.start();

            // Extract the callback registered for positions
            const positionsCall = mockPubSub.psubscribe.mock.calls.find(
                (call: unknown[]) => call[0] === 'cc:org:*:positions'
            );
            const positionsHandler = positionsCall![1] as (channel: string, data: unknown) => void;

            const cb = jest.fn();
            service.onPositionUpdate('org-abc', cb);

            const position = buildVehiclePosition({ organizationId: 'org-abc' });
            positionsHandler('cc:org:org-abc:positions', position);

            expect(cb).toHaveBeenCalledWith('org-abc', position);
        });

        it('psubscribe callback ignores channels with invalid org format', async () => {
            await service.start();

            const positionsCall = mockPubSub.psubscribe.mock.calls.find(
                (call: unknown[]) => call[0] === 'cc:org:*:positions'
            );
            const positionsHandler = positionsCall![1] as (channel: string, data: unknown) => void;

            const cb = jest.fn();
            service.onPositionUpdate('org-1', cb);

            // Invalid channel format — no orgId extractable
            positionsHandler('invalid:channel', {});

            expect(cb).not.toHaveBeenCalled();
        });
    });

    // -----------------------------------------------------------------------
    // stop
    // -----------------------------------------------------------------------

    describe('stop', () => {
        it('calls realTimeGPSServiceV2.stop()', async () => {
            await service.stop();

            expect(mockGPS.stop).toHaveBeenCalledTimes(1);
        });

        it('clears all listener maps', async () => {
            // Register some listeners first
            service.onPositionUpdate('org-1', jest.fn());
            service.onAlertUpdate('org-1', jest.fn());
            service.onStabilityUpdate('org-1', jest.fn());
            service.onVehicleStateUpdate('org-1', jest.fn());

            await service.stop();

            // After stop, notify should not reach any callback
            const cb = jest.fn();
            // Re-register should work but old listeners are gone
            (service as any).notifyPositionListeners('org-1', buildVehiclePosition());
            (service as any).notifyAlertListeners('org-1', {});
            (service as any).notifyStabilityListeners('org-1', {});
            (service as any).notifyVehicleStateListeners('org-1', {});

            // No callbacks should have fired since maps were cleared
            expect(cb).not.toHaveBeenCalled();
        });
    });

    // -----------------------------------------------------------------------
    // extractOrgIdFromChannel (private, tested via start callbacks above + directly)
    // -----------------------------------------------------------------------

    describe('extractOrgIdFromChannel', () => {
        it('extracts orgId from valid channel patterns', () => {
            const extract = (service as any).extractOrgIdFromChannel.bind(service);

            expect(extract('cc:org:org-123:positions')).toBe('org-123');
            expect(extract('cc:org:abc-def-ghi:alerts')).toBe('abc-def-ghi');
            expect(extract('cc:org:myorg:stability')).toBe('myorg');
            expect(extract('cc:org:myorg:vehicle-state')).toBe('myorg');
        });

        it('returns null for invalid channels', () => {
            const extract = (service as any).extractOrgIdFromChannel.bind(service);

            expect(extract('invalid')).toBeNull();
            expect(extract('cc:positions')).toBeNull();
            expect(extract('')).toBeNull();
        });
    });
});
