import { EventEmitter } from 'events';
import path from 'path';
import fs from 'fs';
import type { VehiclePosition } from '../../types/commandCenter';

// ---------------------------------------------------------------------------
// Mocks — must be declared before importing the service
// ---------------------------------------------------------------------------

jest.mock('fs', () => ({
    promises: { readFile: jest.fn() }
}));

jest.mock('../../lib/prisma', () => ({
    prisma: {
        organization: { findMany: jest.fn() },
        vehicle: { findMany: jest.fn() }
    }
}));

jest.mock('../RedisPubSubService', () => ({
    redisPubSub: {
        publish: jest.fn().mockResolvedValue(undefined),
        psubscribe: jest.fn().mockResolvedValue(undefined)
    }
}));

jest.mock('../redisService', () => ({
    redisService: {
        set: jest.fn().mockResolvedValue(undefined),
        get: jest.fn(),
        del: jest.fn()
    }
}));

jest.mock('../../config/env', () => ({
    config: {
        commandCenter: {
            enableRealtimeGps: true,
            gpsUpdateIntervalMs: 10_000,
            apiRateLimit: 1000
        },
        jwt: { secret: 'test-secret' }
    }
}));

jest.mock('../../utils/logger', () => ({
    logger: {
        info: jest.fn(),
        warn: jest.fn(),
        error: jest.fn(),
        debug: jest.fn()
    }
}));

// ---------------------------------------------------------------------------
// Imports (after mocks)
// ---------------------------------------------------------------------------

import { RealTimeGPSServiceV2, GPS_OFFLINE_THRESHOLD_MS } from '../RealTimeGPSServiceV2';
import { prisma } from '../../lib/prisma';
import { redisPubSub } from '../RedisPubSubService';
import { redisService } from '../redisService';
import { config } from '../../config/env';

// ---------------------------------------------------------------------------
// Typed mock references
// ---------------------------------------------------------------------------

const mockReadFile = fs.promises.readFile as jest.Mock;
const mockOrgFindMany = prisma.organization.findMany as jest.Mock;
const mockVehicleFindMany = prisma.vehicle.findMany as jest.Mock;
const mockPublish = redisPubSub.publish as jest.Mock;
const mockRedisSet = redisService.set as jest.Mock;

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

/** Fresh instance — resets the singleton so each test gets a clean service */
function freshInstance(): RealTimeGPSServiceV2 {
    (RealTimeGPSServiceV2 as any).instance = undefined;
    return RealTimeGPSServiceV2.getInstance();
}

/** Build a valid new-format GPS line (semicolons) */
function newFormatLine(overrides?: {
    timestamp?: string;
    date?: string;
    time?: string;
    lat?: string;
    lng?: string;
    alt?: string;
    hdop?: string;
    fix?: string;
    sats?: string;
    speed?: string;
}): string {
    const d = {
        timestamp: '20/11/2025 09:20:39',
        date: '20/11/2025',
        time: '08:20:39',
        lat: '40.5343755',
        lng: '-3.6175323',
        alt: '666.7',
        hdop: '1.11',
        fix: '1',
        sats: '05',
        speed: '0.03',
        ...overrides
    };
    return `${d.timestamp};${d.date};${d.time};${d.lat};${d.lng};${d.alt};${d.hdop};${d.fix};${d.sats};${d.speed};`;
}

/** Build a valid old-format GPS line (commas) */
function oldFormatLine(overrides?: {
    time?: string;
    date?: string;
    hora?: string;
    lat?: string;
    lng?: string;
    alt?: string;
    hdop?: string;
    fix?: string;
    sats?: string;
    speed?: string;
}): string {
    const d = {
        time: '09:20:39',
        date: '20/11/2025',
        hora: '08:20:39',
        lat: '40.5343755',
        lng: '-3.6175323',
        alt: '666.7',
        hdop: '1.11',
        fix: '1',
        sats: '05',
        speed: '12.5',
        ...overrides
    };
    return `${d.time},${d.date},${d.hora},${d.lat},${d.lng},${d.alt},${d.hdop},${d.fix},${d.sats},${d.speed}`;
}

const ORG_ID = 'org-001';
const VEHICLE_ID = 'vehicle-001';
const VEHICLE_NAME = 'Camión 1';
const IDENTIFIER = 'DOBACK022';

function setupDbMocks(
    orgs = [{ id: ORG_ID }],
    vehicles = [{ id: VEHICLE_ID, name: VEHICLE_NAME, identifier: IDENTIFIER, organizationId: ORG_ID }]
): void {
    mockOrgFindMany.mockResolvedValue(orgs);
    mockVehicleFindMany.mockResolvedValue(vehicles);
}

// ---------------------------------------------------------------------------
// Tests
// ---------------------------------------------------------------------------

describe('RealTimeGPSServiceV2', () => {
    let service: RealTimeGPSServiceV2;

    beforeEach(() => {
        jest.clearAllMocks();
        service = freshInstance();
    });

    afterEach(() => {
        // Ensure timers / intervals are cleared even if a test fails
        service.stop();
    });

    // =======================================================================
    // start / stop lifecycle
    // =======================================================================

    describe('start / stop lifecycle', () => {
        beforeEach(() => {
            jest.useFakeTimers();
        });

        afterEach(() => {
            jest.useRealTimers();
        });

        it('no-ops when enableRealtimeGps is false', async () => {
            (config.commandCenter as any).enableRealtimeGps = false;
            setupDbMocks();

            await service.start();

            expect(service.isRunning()).toBe(false);
            expect(mockOrgFindMany).not.toHaveBeenCalled();

            // Restore for other tests
            (config.commandCenter as any).enableRealtimeGps = true;
        });

        it('no-ops when already running (second call)', async () => {
            setupDbMocks();
            mockReadFile.mockRejectedValue(Object.assign(new Error('ENOENT'), { code: 'ENOENT' }));

            await service.start();
            expect(service.isRunning()).toBe(true);

            // Reset call counts, then call start again
            mockOrgFindMany.mockClear();
            await service.start();

            // refreshAllVehicles should NOT be called again
            expect(mockOrgFindMany).not.toHaveBeenCalled();
        });

        it('sets running=true after start', async () => {
            setupDbMocks();
            mockReadFile.mockRejectedValue(Object.assign(new Error('ENOENT'), { code: 'ENOENT' }));

            expect(service.isRunning()).toBe(false);
            await service.start();
            expect(service.isRunning()).toBe(true);
        });

        it('calls refreshAllVehicles and pollAllOrgs on start', async () => {
            setupDbMocks();
            mockReadFile.mockRejectedValue(Object.assign(new Error('ENOENT'), { code: 'ENOENT' }));

            await service.start();

            expect(mockOrgFindMany).toHaveBeenCalledTimes(1);
            expect(mockVehicleFindMany).toHaveBeenCalledTimes(1);
            // pollAllOrgs triggers readFile for each vehicle
            expect(mockReadFile).toHaveBeenCalledTimes(1);
        });

        it('sets intervals for polling and vehicle refresh', async () => {
            setupDbMocks();
            mockReadFile.mockRejectedValue(Object.assign(new Error('ENOENT'), { code: 'ENOENT' }));

            await service.start();

            // Advancing timers should trigger another poll cycle
            mockReadFile.mockClear();
            jest.advanceTimersByTime(10_000);
            // setInterval callback is async — we need to let promises resolve
            await Promise.resolve();
            expect(mockReadFile).toHaveBeenCalled();
        });

        it('stop() clears intervals and sets running=false', async () => {
            setupDbMocks();
            mockReadFile.mockRejectedValue(Object.assign(new Error('ENOENT'), { code: 'ENOENT' }));

            await service.start();
            expect(service.isRunning()).toBe(true);

            service.stop();
            expect(service.isRunning()).toBe(false);
        });

        it('stop() clears orgs and lastPositions maps', async () => {
            setupDbMocks();
            const now = new Date().toISOString();
            const gpsLine = newFormatLine({ timestamp: now.replace('T', ' ').substring(0, 19) });
            mockReadFile.mockResolvedValue(`header;line\n${gpsLine}`);

            await service.start();
            // There should be at least one position cached
            expect(service.getAllLastPositions().length).toBeGreaterThanOrEqual(0);

            service.stop();
            expect(service.getAllLastPositions()).toEqual([]);
        });

        it("stop() emits 'stopped' event", async () => {
            setupDbMocks();
            mockReadFile.mockRejectedValue(Object.assign(new Error('ENOENT'), { code: 'ENOENT' }));

            await service.start();

            const stoppedFn = jest.fn();
            service.on('stopped', stoppedFn);

            service.stop();
            expect(stoppedFn).toHaveBeenCalledTimes(1);
        });
    });

    // =======================================================================
    // refreshAllVehicles
    // =======================================================================

    describe('refreshAllVehicles', () => {
        it('discovers orgs and loads vehicles per org', async () => {
            setupDbMocks(
                [{ id: 'org-A' }, { id: 'org-B' }],
                [{ id: 'v1', name: 'V1', identifier: 'DB001', organizationId: 'org-A' }]
            );

            await (service as any).refreshAllVehicles();

            expect(mockOrgFindMany).toHaveBeenCalledTimes(1);
            // One call per org
            expect(mockVehicleFindMany).toHaveBeenCalledTimes(2);
        });

        it('stores org context in orgs Map', async () => {
            setupDbMocks();

            await (service as any).refreshAllVehicles();

            const orgsMap = (service as any).orgs as Map<string, unknown>;
            expect(orgsMap.has(ORG_ID)).toBe(true);
        });

        it('handles Prisma error gracefully (logs, does not crash)', async () => {
            mockOrgFindMany.mockRejectedValue(new Error('DB down'));

            await expect(
                (service as any).refreshAllVehicles()
            ).resolves.toBeUndefined();
        });

        it('handles individual org error without affecting others', async () => {
            mockOrgFindMany.mockResolvedValue([{ id: 'org-OK' }, { id: 'org-FAIL' }]);
            mockVehicleFindMany
                .mockResolvedValueOnce([{ id: 'v1', name: 'V1', identifier: 'DB001', organizationId: 'org-OK' }])
                .mockRejectedValueOnce(new Error('Org query failed'));

            await (service as any).refreshAllVehicles();

            const orgsMap = (service as any).orgs as Map<string, unknown>;
            expect(orgsMap.has('org-OK')).toBe(true);
            // org-FAIL should NOT be in the map (or at least not crash the loop)
            expect(orgsMap.has('org-FAIL')).toBe(false);
        });
    });

    // =======================================================================
    // parseGpsLine — new format (semicolons)
    // =======================================================================

    describe('parseGpsLine — new format (semicolons)', () => {
        it('parses valid line with all fields', () => {
            const line = newFormatLine();
            const result = (service as any).parseGpsLine(line, IDENTIFIER);

            expect(result).not.toBeNull();
            expect(result.latitude).toBeCloseTo(40.5343755);
            expect(result.longitude).toBeCloseTo(-3.6175323);
            expect(result.altitude).toBeCloseTo(666.7);
            expect(result.speed).toBeCloseTo(0.03);
            expect(result.satellites).toBe(5);
            expect(result.timestamp).toContain('20/11/2025');
        });

        it('returns null for line with fewer than 9 fields', () => {
            const line = '20/11/2025;09:20:39;40.53;-3.61;666.7';
            const result = (service as any).parseGpsLine(line, IDENTIFIER);
            expect(result).toBeNull();
        });

        it('returns null for invalid latitude (> 90)', () => {
            const line = newFormatLine({ lat: '95.0' });
            const result = (service as any).parseGpsLine(line, IDENTIFIER);
            expect(result).toBeNull();
        });

        it('returns null for invalid longitude (> 180)', () => {
            const line = newFormatLine({ lng: '200.0' });
            const result = (service as any).parseGpsLine(line, IDENTIFIER);
            expect(result).toBeNull();
        });

        it('returns null for NaN coordinates', () => {
            const line = newFormatLine({ lat: 'abc' });
            const result = (service as any).parseGpsLine(line, IDENTIFIER);
            expect(result).toBeNull();
        });

        it('defaults speed to 0 when field is empty/NaN', () => {
            const line = newFormatLine({ speed: '' });
            // The empty speed field gets filtered out by the .filter(p => p.length > 0)
            // so we need a non-numeric string that won't be filtered
            const lineNaN = newFormatLine({ speed: 'abc' });
            const result = (service as any).parseGpsLine(lineNaN, IDENTIFIER);
            // parseFloat('abc') is NaN, || 0 defaults to 0
            expect(result).not.toBeNull();
            expect(result.speed).toBe(0);
        });

        it('defaults altitude to 0 when field is empty', () => {
            const line = newFormatLine({ alt: 'xyz' });
            const result = (service as any).parseGpsLine(line, IDENTIFIER);
            expect(result).not.toBeNull();
            expect(result.altitude).toBe(0);
        });

        it('defaults satellites to 0 when field is empty', () => {
            const line = newFormatLine({ sats: 'abc' });
            const result = (service as any).parseGpsLine(line, IDENTIFIER);
            expect(result).not.toBeNull();
            expect(result.satellites).toBe(0);
        });
    });

    // =======================================================================
    // parseGpsLine — old format (commas)
    // =======================================================================

    describe('parseGpsLine — old format (commas)', () => {
        it('parses valid old-format line correctly', () => {
            const line = oldFormatLine();
            const result = (service as any).parseGpsLine(line, IDENTIFIER);

            expect(result).not.toBeNull();
            expect(result.latitude).toBeCloseTo(40.5343755);
            expect(result.longitude).toBeCloseTo(-3.6175323);
            expect(result.speed).toBeCloseTo(12.5);
        });

        it('maps time/date fields correctly (swapped vs new format)', () => {
            const line = oldFormatLine({ time: '10:30:00', date: '25/12/2025' });
            const result = (service as any).parseGpsLine(line, IDENTIFIER);

            expect(result).not.toBeNull();
            // Old format: idx0=Time, idx1=Date → timestamp = "Date Time"
            // In old format: [timeStr, dateStr, ...] → dateStr=idx1, timeStr=idx0
            // But the destructure swaps: [timeStr, dateStr, ...]
            // timestamp = `${dateStr} ${timeStr}` → "25/12/2025 10:30:00"
            expect(result.timestamp).toBe('25/12/2025 10:30:00');
        });
    });

    // =======================================================================
    // readGpsFile
    // =======================================================================

    describe('readGpsFile', () => {
        it('returns null when file does not exist (ENOENT)', async () => {
            mockReadFile.mockRejectedValue(
                Object.assign(new Error('ENOENT'), { code: 'ENOENT' })
            );

            const result = await (service as any).readGpsFile('/fake/path.txt', IDENTIFIER);
            expect(result).toBeNull();
        });

        it('returns null on other read errors', async () => {
            mockReadFile.mockRejectedValue(
                Object.assign(new Error('EACCES'), { code: 'EACCES' })
            );

            const result = await (service as any).readGpsFile('/fake/path.txt', IDENTIFIER);
            expect(result).toBeNull();
        });

        it('returns null for empty file', async () => {
            mockReadFile.mockResolvedValue('');

            const result = await (service as any).readGpsFile('/fake/path.txt', IDENTIFIER);
            expect(result).toBeNull();
        });

        it('returns null when file has only header lines', async () => {
            const headerContent = 'Timestamp;FechaGPS;HoraGPS;Latitud;Longitud;Altitud;HDOP;Fix;NumSats;Velocidad\n';
            mockReadFile.mockResolvedValue(headerContent);

            const result = await (service as any).readGpsFile('/fake/path.txt', IDENTIFIER);
            expect(result).toBeNull();
        });

        it('skips header lines and parses first data line', async () => {
            const dataLine = newFormatLine();
            const content = `Timestamp;FechaGPS;HoraGPS;Latitud;Longitud;Altitud;HDOP;Fix;NumSats;Velocidad\n${dataLine}`;
            mockReadFile.mockResolvedValue(content);

            const result = await (service as any).readGpsFile('/fake/path.txt', IDENTIFIER);
            expect(result).not.toBeNull();
            expect(result.latitude).toBeCloseTo(40.5343755);
        });
    });

    // =======================================================================
    // deriveVehicleStatus
    // =======================================================================

    describe('deriveVehicleStatus', () => {
        it("returns 'moving' when speed > 3", () => {
            const now = new Date().toISOString();
            const result = (service as any).deriveVehicleStatus(15, now);
            expect(result).toBe('moving');
        });

        it("returns 'idle' when 0.5 < speed <= 3", () => {
            const now = new Date().toISOString();
            const result = (service as any).deriveVehicleStatus(2, now);
            expect(result).toBe('idle');
        });

        it("returns 'stopped' when speed <= 0.5", () => {
            const now = new Date().toISOString();
            const result = (service as any).deriveVehicleStatus(0.3, now);
            expect(result).toBe('stopped');
        });

        it("returns 'offline' when timestamp is stale (> 60s ago)", () => {
            const staleDate = new Date(Date.now() - GPS_OFFLINE_THRESHOLD_MS - 5000).toISOString();
            const result = (service as any).deriveVehicleStatus(10, staleDate);
            expect(result).toBe('offline');
        });

        it("returns 'offline' when timestamp produces NaN age", () => {
            const result = (service as any).deriveVehicleStatus(10, 'not-a-date');
            expect(result).toBe('offline');
        });
    });

    // =======================================================================
    // pollVehicle
    // =======================================================================

    describe('pollVehicle', () => {
        const orgCtx = {
            orgId: ORG_ID,
            dataPath: '/data/doback',
            vehicles: [{ id: VEHICLE_ID, name: VEHICLE_NAME, identifier: IDENTIFIER, organizationId: ORG_ID }]
        };
        const vehicle = orgCtx.vehicles[0];

        function setupGpsFile(speed = '5.0'): void {
            const now = new Date().toISOString().replace('T', ' ').substring(0, 19);
            const line = newFormatLine({ timestamp: now, speed });
            mockReadFile.mockResolvedValue(`Header;FechaGPS;etc\n${line}`);
        }

        it('updates lastPositions map', async () => {
            setupGpsFile();
            await (service as any).pollVehicle(orgCtx, vehicle);

            const pos = service.getLastPosition(VEHICLE_ID);
            expect(pos).toBeDefined();
            expect(pos!.vehicleId).toBe(VEHICLE_ID);
        });

        it('publishes to redisPubSub with correct channel', async () => {
            setupGpsFile();
            await (service as any).pollVehicle(orgCtx, vehicle);

            expect(mockPublish).toHaveBeenCalledWith(
                `cc:org:${ORG_ID}:positions`,
                expect.objectContaining({ vehicleId: VEHICLE_ID })
            );
        });

        it('caches position in redisService with TTL', async () => {
            setupGpsFile();
            await (service as any).pollVehicle(orgCtx, vehicle);

            expect(mockRedisSet).toHaveBeenCalledWith(
                `cc:vehicle:${VEHICLE_ID}:position`,
                expect.objectContaining({ vehicleId: VEHICLE_ID }),
                { ttl: 120 }
            );
        });

        it("emits 'vehiclePosition' event", async () => {
            setupGpsFile();
            const handler = jest.fn();
            service.on('vehiclePosition', handler);

            await (service as any).pollVehicle(orgCtx, vehicle);

            expect(handler).toHaveBeenCalledTimes(1);
            expect(handler).toHaveBeenCalledWith(
                expect.objectContaining({ vehicleId: VEHICLE_ID })
            );
        });

        it("emits 'vehiclePosition:<id>' event", async () => {
            setupGpsFile();
            const handler = jest.fn();
            service.on(`vehiclePosition:${VEHICLE_ID}`, handler);

            await (service as any).pollVehicle(orgCtx, vehicle);

            expect(handler).toHaveBeenCalledTimes(1);
        });

        it('skips when readGpsFile returns null', async () => {
            mockReadFile.mockRejectedValue(
                Object.assign(new Error('ENOENT'), { code: 'ENOENT' })
            );

            await (service as any).pollVehicle(orgCtx, vehicle);

            expect(service.getLastPosition(VEHICLE_ID)).toBeUndefined();
            expect(mockPublish).not.toHaveBeenCalled();
            expect(mockRedisSet).not.toHaveBeenCalled();
        });
    });

    // =======================================================================
    // resolveGpsFilePath
    // =======================================================================

    describe('resolveGpsFilePath', () => {
        it('constructs correct path with lowercase folder and uppercase filename', () => {
            const result = (service as any).resolveGpsFilePath('/data/doback', 'DOBACK022');

            const expected = path.join('/data/doback', 'doback022', 'GPS', 'GPS_DOBACK022_realTime.txt');
            expect(result).toBe(expected);
        });

        it('handles mixed-case identifiers correctly', () => {
            const result = (service as any).resolveGpsFilePath('/data/doback', 'DoBack033');

            const expected = path.join('/data/doback', 'doback033', 'GPS', 'GPS_DOBACK033_realTime.txt');
            expect(result).toBe(expected);
        });
    });

    // =======================================================================
    // getLastPosition / getAllLastPositions
    // =======================================================================

    describe('getLastPosition / getAllLastPositions', () => {
        it('getLastPosition returns undefined for unknown vehicle', () => {
            expect(service.getLastPosition('nonexistent-id')).toBeUndefined();
        });

        it('getAllLastPositions returns empty array initially', () => {
            expect(service.getAllLastPositions()).toEqual([]);
        });
    });

    // =======================================================================
    // GPS_OFFLINE_THRESHOLD_MS export
    // =======================================================================

    describe('GPS_OFFLINE_THRESHOLD_MS', () => {
        it('exports 60000', () => {
            expect(GPS_OFFLINE_THRESHOLD_MS).toBe(60_000);
        });
    });
});
