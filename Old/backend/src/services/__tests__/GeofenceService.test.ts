import { GeofenceService, GeofenceData, GeofenceEventData } from '../GeofenceService';

// Mock de prisma
jest.mock('../../lib/prisma', () => ({
    prisma: {
        geofence: {
            create: jest.fn(),
            findMany: jest.fn(),
            findUnique: jest.fn(),
            update: jest.fn(),
            delete: jest.fn()
        },
        geofenceEvent: {
            create: jest.fn(),
            findMany: jest.fn()
        },
        geofenceVehicleState: {
            findFirst: jest.fn(),
            upsert: jest.fn()
        }
    }
}));

// Mock del logger
jest.mock('../../utils/logger', () => ({
    logger: {
        info: jest.fn(),
        error: jest.fn(),
        warn: jest.fn(),
        debug: jest.fn()
    }
}));

// Mock GeofenceAlertService
jest.mock('../GeofenceAlertService', () => ({
    geofenceAlertService: {
        processGeofenceEvent: jest.fn().mockResolvedValue(undefined)
    }
}));

import { prisma } from '../../lib/prisma';
import { geofenceAlertService } from '../GeofenceAlertService';

const mockPrisma = prisma as unknown as {
    geofence: {
        create: jest.Mock;
        findMany: jest.Mock;
        findUnique: jest.Mock;
        update: jest.Mock;
        delete: jest.Mock;
    };
    geofenceEvent: {
        create: jest.Mock;
        findMany: jest.Mock;
    };
    geofenceVehicleState: {
        findFirst: jest.Mock;
        upsert: jest.Mock;
    };
};

describe('GeofenceService', () => {
    let service: GeofenceService;

    const ORG_ID = 'org-123';
    const OTHER_ORG_ID = 'org-456';
    const GEOFENCE_ID = 'geofence-1';
    const VEHICLE_ID = 'vehicle-1';

    const baseGeofenceData: GeofenceData = {
        name: 'Madrid Centro',
        type: 'POLYGON',
        mode: 'CAR',
        enabled: true,
        live: true,
        geometry: {
            type: 'Polygon',
            coordinates: [[[-3.70, 40.42], [-3.68, 40.42], [-3.68, 40.40], [-3.70, 40.40], [-3.70, 40.42]]]
        },
        organizationId: ORG_ID
    };

    const mockGeofenceRecord = {
        id: GEOFENCE_ID,
        externalId: null,
        name: 'Madrid Centro',
        description: null,
        tag: null,
        type: 'POLYGON',
        mode: 'CAR',
        enabled: true,
        live: true,
        geometry: baseGeofenceData.geometry,
        geometryCenter: null,
        geometryRadius: null,
        disallowedPrecedingTagSubstrings: null,
        ip: null,
        organizationId: ORG_ID,
        createdAt: new Date('2026-01-01'),
        updatedAt: new Date('2026-01-01')
    };

    beforeEach(() => {
        jest.clearAllMocks();
        service = new GeofenceService();
    });

    // ─── createGeofence ─────────────────────────────────────────────

    describe('createGeofence', () => {
        it('should create a geofence with all provided fields', async () => {
            mockPrisma.geofence.create.mockResolvedValue(mockGeofenceRecord);

            const result = await service.createGeofence(baseGeofenceData);

            expect(result).toEqual(mockGeofenceRecord);
            expect(mockPrisma.geofence.create).toHaveBeenCalledWith({
                data: expect.objectContaining({
                    name: 'Madrid Centro',
                    type: 'POLYGON',
                    mode: 'CAR',
                    enabled: true,
                    live: true,
                    Organization: { connect: { id: ORG_ID } }
                })
            });
        });

        it('should create a geofence with optional fields', async () => {
            const dataWithOptionals: GeofenceData = {
                ...baseGeofenceData,
                externalId: 'ext-1',
                description: 'Centro de Madrid',
                tag: 'zona-centro',
                ip: '192.168.1.1',
                disallowedPrecedingTagSubstrings: ['temp_']
            };
            mockPrisma.geofence.create.mockResolvedValue({ ...mockGeofenceRecord, ...dataWithOptionals });

            await service.createGeofence(dataWithOptionals);

            expect(mockPrisma.geofence.create).toHaveBeenCalledWith({
                data: expect.objectContaining({
                    externalId: 'ext-1',
                    description: 'Centro de Madrid',
                    tag: 'zona-centro',
                    ip: '192.168.1.1',
                    disallowedPrecedingTagSubstrings: ['temp_']
                })
            });
        });

        it('should propagate Prisma errors', async () => {
            mockPrisma.geofence.create.mockRejectedValue(new Error('Unique constraint failed'));

            await expect(service.createGeofence(baseGeofenceData))
                .rejects.toThrow('Unique constraint failed');
        });
    });

    // ─── getGeofencesByOrganization ─────────────────────────────────

    describe('getGeofencesByOrganization', () => {
        it('should return geofences for the given organization', async () => {
            const geofences = [mockGeofenceRecord, { ...mockGeofenceRecord, id: 'geofence-2', name: 'Retiro' }];
            mockPrisma.geofence.findMany.mockResolvedValue(geofences);

            const result = await service.getGeofencesByOrganization(ORG_ID);

            expect(result).toHaveLength(2);
            expect(mockPrisma.geofence.findMany).toHaveBeenCalledWith({
                where: { organizationId: ORG_ID },
                orderBy: { createdAt: 'desc' }
            });
        });

        it('should return empty array when no geofences exist', async () => {
            mockPrisma.geofence.findMany.mockResolvedValue([]);

            const result = await service.getGeofencesByOrganization(ORG_ID);

            expect(result).toEqual([]);
        });

        it('should scope queries to the provided organizationId (multi-tenant isolation)', async () => {
            mockPrisma.geofence.findMany.mockResolvedValue([]);

            await service.getGeofencesByOrganization(OTHER_ORG_ID);

            expect(mockPrisma.geofence.findMany).toHaveBeenCalledWith(
                expect.objectContaining({ where: { organizationId: OTHER_ORG_ID } })
            );
        });

        it('should propagate Prisma errors', async () => {
            mockPrisma.geofence.findMany.mockRejectedValue(new Error('Connection lost'));

            await expect(service.getGeofencesByOrganization(ORG_ID))
                .rejects.toThrow('Connection lost');
        });
    });

    // ─── getGeofenceById ────────────────────────────────────────────

    describe('getGeofenceById', () => {
        it('should return a geofence when found', async () => {
            mockPrisma.geofence.findUnique.mockResolvedValue(mockGeofenceRecord);

            const result = await service.getGeofenceById(GEOFENCE_ID);

            expect(result).toEqual(mockGeofenceRecord);
            expect(mockPrisma.geofence.findUnique).toHaveBeenCalledWith({ where: { id: GEOFENCE_ID } });
        });

        it('should return null when geofence not found', async () => {
            mockPrisma.geofence.findUnique.mockResolvedValue(null);

            const result = await service.getGeofenceById('nonexistent');

            expect(result).toBeNull();
        });

        it('should propagate Prisma errors', async () => {
            mockPrisma.geofence.findUnique.mockRejectedValue(new Error('DB error'));

            await expect(service.getGeofenceById(GEOFENCE_ID)).rejects.toThrow('DB error');
        });
    });

    // ─── updateGeofence ─────────────────────────────────────────────

    describe('updateGeofence', () => {
        it('should update a geofence with partial data', async () => {
            const updated = { ...mockGeofenceRecord, name: 'Madrid Centro Actualizado' };
            mockPrisma.geofence.update.mockResolvedValue(updated);

            const result = await service.updateGeofence(GEOFENCE_ID, { name: 'Madrid Centro Actualizado' });

            expect(result.name).toBe('Madrid Centro Actualizado');
            expect(mockPrisma.geofence.update).toHaveBeenCalledWith({
                where: { id: GEOFENCE_ID },
                data: expect.objectContaining({ name: 'Madrid Centro Actualizado' })
            });
        });

        it('should set updatedAt on update', async () => {
            mockPrisma.geofence.update.mockResolvedValue(mockGeofenceRecord);

            await service.updateGeofence(GEOFENCE_ID, { enabled: false });

            const callData = mockPrisma.geofence.update.mock.calls[0][0].data;
            expect(callData.updatedAt).toBeInstanceOf(Date);
        });

        it('should propagate errors for non-existent geofence', async () => {
            mockPrisma.geofence.update.mockRejectedValue(new Error('Record not found'));

            await expect(service.updateGeofence('nonexistent', { name: 'X' }))
                .rejects.toThrow('Record not found');
        });
    });

    // ─── deleteGeofence ─────────────────────────────────────────────

    describe('deleteGeofence', () => {
        it('should delete a geofence by id', async () => {
            mockPrisma.geofence.delete.mockResolvedValue(mockGeofenceRecord);

            await service.deleteGeofence(GEOFENCE_ID);

            expect(mockPrisma.geofence.delete).toHaveBeenCalledWith({ where: { id: GEOFENCE_ID } });
        });

        it('should return void on success', async () => {
            mockPrisma.geofence.delete.mockResolvedValue(mockGeofenceRecord);

            const result = await service.deleteGeofence(GEOFENCE_ID);

            expect(result).toBeUndefined();
        });

        it('should propagate errors for non-existent geofence', async () => {
            mockPrisma.geofence.delete.mockRejectedValue(new Error('Record not found'));

            await expect(service.deleteGeofence('nonexistent')).rejects.toThrow('Record not found');
        });
    });

    // ─── isPointInsideGeofence ──────────────────────────────────────

    describe('isPointInsideGeofence', () => {
        it('should return false when geofence not found', async () => {
            mockPrisma.geofence.findUnique.mockResolvedValue(null);

            const result = await service.isPointInsideGeofence('nonexistent', 40.42, -3.70);

            expect(result).toBe(false);
        });

        it('should return false when geofence is disabled', async () => {
            mockPrisma.geofence.findUnique.mockResolvedValue({ ...mockGeofenceRecord, enabled: false });

            const result = await service.isPointInsideGeofence(GEOFENCE_ID, 40.42, -3.70);

            expect(result).toBe(false);
        });

        it('should detect a point inside a circle geofence', async () => {
            const circleGeofence = {
                ...mockGeofenceRecord,
                type: 'CIRCLE',
                geometryCenter: { coordinates: [-3.70, 40.42] },
                geometryRadius: 5000 // 5km radius
            };
            mockPrisma.geofence.findUnique.mockResolvedValue(circleGeofence);

            // Point at center should be inside
            const result = await service.isPointInsideGeofence(GEOFENCE_ID, 40.42, -3.70);

            expect(result).toBe(true);
        });

        it('should detect a point outside a circle geofence', async () => {
            const circleGeofence = {
                ...mockGeofenceRecord,
                type: 'CIRCLE',
                geometryCenter: { coordinates: [-3.70, 40.42] },
                geometryRadius: 100 // 100m radius
            };
            mockPrisma.geofence.findUnique.mockResolvedValue(circleGeofence);

            // Point far away
            const result = await service.isPointInsideGeofence(GEOFENCE_ID, 41.0, -4.0);

            expect(result).toBe(false);
        });

        it('should detect a point inside a polygon geofence', async () => {
            const polygonGeofence = {
                ...mockGeofenceRecord,
                type: 'POLYGON',
                geometry: {
                    type: 'Polygon',
                    coordinates: [[
                        [-3.72, 40.44],
                        [-3.68, 40.44],
                        [-3.68, 40.40],
                        [-3.72, 40.40],
                        [-3.72, 40.44]
                    ]]
                }
            };
            mockPrisma.geofence.findUnique.mockResolvedValue(polygonGeofence);

            // Point in center of the polygon
            const result = await service.isPointInsideGeofence(GEOFENCE_ID, -3.70, 40.42);

            expect(result).toBe(true);
        });

        it('should detect a point outside a polygon geofence', async () => {
            const polygonGeofence = {
                ...mockGeofenceRecord,
                type: 'POLYGON',
                geometry: {
                    type: 'Polygon',
                    coordinates: [[
                        [-3.72, 40.44],
                        [-3.68, 40.44],
                        [-3.68, 40.40],
                        [-3.72, 40.40],
                        [-3.72, 40.44]
                    ]]
                }
            };
            mockPrisma.geofence.findUnique.mockResolvedValue(polygonGeofence);

            // Point clearly outside
            const result = await service.isPointInsideGeofence(GEOFENCE_ID, 0, 0);

            expect(result).toBe(false);
        });

        it('should detect a point inside a rectangle geofence', async () => {
            const rectGeofence = {
                ...mockGeofenceRecord,
                type: 'RECTANGLE',
                geometry: { minLat: 40.40, maxLat: 40.44, minLng: -3.72, maxLng: -3.68 }
            };
            mockPrisma.geofence.findUnique.mockResolvedValue(rectGeofence);

            const result = await service.isPointInsideGeofence(GEOFENCE_ID, 40.42, -3.70);

            expect(result).toBe(true);
        });

        it('should detect a point outside a rectangle geofence', async () => {
            const rectGeofence = {
                ...mockGeofenceRecord,
                type: 'RECTANGLE',
                geometry: { minLat: 40.40, maxLat: 40.44, minLng: -3.72, maxLng: -3.68 }
            };
            mockPrisma.geofence.findUnique.mockResolvedValue(rectGeofence);

            const result = await service.isPointInsideGeofence(GEOFENCE_ID, 50.0, 10.0);

            expect(result).toBe(false);
        });

        it('should return false for unknown geofence type', async () => {
            const unknownType = { ...mockGeofenceRecord, type: 'HEXAGON' };
            mockPrisma.geofence.findUnique.mockResolvedValue(unknownType);

            const result = await service.isPointInsideGeofence(GEOFENCE_ID, 40.42, -3.70);

            expect(result).toBe(false);
        });

        it('should return false and not throw when an error occurs', async () => {
            mockPrisma.geofence.findUnique.mockRejectedValue(new Error('DB error'));

            const result = await service.isPointInsideGeofence(GEOFENCE_ID, 40.42, -3.70);

            expect(result).toBe(false);
        });

        it('should handle circle with zero radius', async () => {
            const circleGeofence = {
                ...mockGeofenceRecord,
                type: 'CIRCLE',
                geometryCenter: { coordinates: [-3.70, 40.42] },
                geometryRadius: 0
            };
            mockPrisma.geofence.findUnique.mockResolvedValue(circleGeofence);

            // Only the exact center should match with radius 0
            const result = await service.isPointInsideGeofence(GEOFENCE_ID, 40.42, -3.70);

            expect(result).toBe(true);
        });

        it('should handle circle with null geometryRadius (defaults to 0)', async () => {
            const circleGeofence = {
                ...mockGeofenceRecord,
                type: 'CIRCLE',
                geometryCenter: { coordinates: [-3.70, 40.42] },
                geometryRadius: null
            };
            mockPrisma.geofence.findUnique.mockResolvedValue(circleGeofence);

            // At exact center, distance is 0, radius fallback is 0, so 0 <= 0 is true
            const result = await service.isPointInsideGeofence(GEOFENCE_ID, 40.42, -3.70);

            expect(result).toBe(true);
        });
    });

    // ─── createGeofenceEvent ────────────────────────────────────────

    describe('createGeofenceEvent', () => {
        const eventData: GeofenceEventData = {
            geofenceId: GEOFENCE_ID,
            vehicleId: VEHICLE_ID,
            organizationId: ORG_ID,
            type: 'ENTER',
            timestamp: new Date('2026-03-29T10:00:00Z'),
            latitude: 40.42,
            longitude: -3.70,
            speed: 30,
            heading: 180
        };

        const mockEventRecord = {
            id: 'event-1',
            ...eventData,
            data: null,
            createdAt: new Date(),
            updatedAt: new Date()
        };

        it('should create a geofence event with all fields', async () => {
            mockPrisma.geofenceEvent.create.mockResolvedValue(mockEventRecord);

            const result = await service.createGeofenceEvent(eventData);

            expect(result).toEqual(mockEventRecord);
            expect(mockPrisma.geofenceEvent.create).toHaveBeenCalledWith({
                data: expect.objectContaining({
                    Geofence: { connect: { id: GEOFENCE_ID } },
                    Vehicle: { connect: { id: VEHICLE_ID } },
                    Organization: { connect: { id: ORG_ID } },
                    type: 'ENTER',
                    latitude: 40.42,
                    longitude: -3.70,
                    speed: 30,
                    heading: 180
                })
            });
        });

        it('should create event without optional speed and heading', async () => {
            const minimalEvent: GeofenceEventData = {
                geofenceId: GEOFENCE_ID,
                vehicleId: VEHICLE_ID,
                organizationId: ORG_ID,
                type: 'EXIT',
                timestamp: new Date('2026-03-29T10:00:00Z'),
                latitude: 40.42,
                longitude: -3.70
            };
            mockPrisma.geofenceEvent.create.mockResolvedValue({ ...mockEventRecord, type: 'EXIT' });

            await service.createGeofenceEvent(minimalEvent);

            expect(mockPrisma.geofenceEvent.create).toHaveBeenCalledWith({
                data: expect.objectContaining({
                    type: 'EXIT',
                    speed: undefined,
                    heading: undefined
                })
            });
        });

        it('should propagate Prisma errors', async () => {
            mockPrisma.geofenceEvent.create.mockRejectedValue(new Error('FK violation'));

            await expect(service.createGeofenceEvent(eventData)).rejects.toThrow('FK violation');
        });
    });

    // ─── getGeofenceEventsByVehicle ─────────────────────────────────

    describe('getGeofenceEventsByVehicle', () => {
        const mockEvents = [
            { id: 'ev-1', type: 'ENTER', vehicleId: VEHICLE_ID, organizationId: ORG_ID, Geofence: mockGeofenceRecord },
            { id: 'ev-2', type: 'EXIT', vehicleId: VEHICLE_ID, organizationId: ORG_ID, Geofence: mockGeofenceRecord }
        ];

        it('should return events for a vehicle scoped to organization', async () => {
            mockPrisma.geofenceEvent.findMany.mockResolvedValue(mockEvents);

            const result = await service.getGeofenceEventsByVehicle(VEHICLE_ID, ORG_ID);

            expect(result).toHaveLength(2);
            expect(mockPrisma.geofenceEvent.findMany).toHaveBeenCalledWith({
                where: { vehicleId: VEHICLE_ID, organizationId: ORG_ID },
                include: { Geofence: true },
                orderBy: { timestamp: 'desc' }
            });
        });

        it('should filter by date range when from and to are provided', async () => {
            mockPrisma.geofenceEvent.findMany.mockResolvedValue([]);
            const from = new Date('2026-03-01');
            const to = new Date('2026-03-31');

            await service.getGeofenceEventsByVehicle(VEHICLE_ID, ORG_ID, from, to);

            expect(mockPrisma.geofenceEvent.findMany).toHaveBeenCalledWith({
                where: {
                    vehicleId: VEHICLE_ID,
                    organizationId: ORG_ID,
                    timestamp: { gte: from, lte: to }
                },
                include: { Geofence: true },
                orderBy: { timestamp: 'desc' }
            });
        });

        it('should not add timestamp filter when from/to not provided', async () => {
            mockPrisma.geofenceEvent.findMany.mockResolvedValue([]);

            await service.getGeofenceEventsByVehicle(VEHICLE_ID, ORG_ID);

            const callArgs = mockPrisma.geofenceEvent.findMany.mock.calls[0][0];
            expect(callArgs.where.timestamp).toBeUndefined();
        });

        it('should return empty array when no events exist', async () => {
            mockPrisma.geofenceEvent.findMany.mockResolvedValue([]);

            const result = await service.getGeofenceEventsByVehicle(VEHICLE_ID, ORG_ID);

            expect(result).toEqual([]);
        });

        it('should enforce multi-tenant isolation via organizationId', async () => {
            mockPrisma.geofenceEvent.findMany.mockResolvedValue([]);

            await service.getGeofenceEventsByVehicle(VEHICLE_ID, OTHER_ORG_ID);

            expect(mockPrisma.geofenceEvent.findMany).toHaveBeenCalledWith(
                expect.objectContaining({
                    where: expect.objectContaining({ organizationId: OTHER_ORG_ID })
                })
            );
        });

        it('should propagate Prisma errors', async () => {
            mockPrisma.geofenceEvent.findMany.mockRejectedValue(new Error('timeout'));

            await expect(service.getGeofenceEventsByVehicle(VEHICLE_ID, ORG_ID))
                .rejects.toThrow('timeout');
        });
    });

    // ─── processGPSPoints ───────────────────────────────────────────

    describe('processGPSPoints', () => {
        const enabledCircleGeofence = {
            ...mockGeofenceRecord,
            type: 'CIRCLE',
            enabled: true,
            geometryCenter: { coordinates: [-3.70, 40.42] },
            geometryRadius: 5000
        };

        it('should skip processing when no enabled geofences exist', async () => {
            mockPrisma.geofence.findMany.mockResolvedValue([
                { ...mockGeofenceRecord, enabled: false }
            ]);

            await service.processGPSPoints(VEHICLE_ID, ORG_ID, [
                { latitude: 40.42, longitude: -3.70, timestamp: new Date() }
            ]);

            expect(mockPrisma.geofenceVehicleState.findFirst).not.toHaveBeenCalled();
            expect(mockPrisma.geofenceEvent.create).not.toHaveBeenCalled();
        });

        it('should detect ENTER event when vehicle enters a geofence', async () => {
            // Geofence list returns one enabled circle geofence
            mockPrisma.geofence.findMany.mockResolvedValue([enabledCircleGeofence]);
            // No previous state (vehicle was outside all zones)
            mockPrisma.geofenceVehicleState.findFirst.mockResolvedValue(null);
            // isPointInsideGeofence will call findUnique — point IS inside the circle
            mockPrisma.geofence.findUnique.mockResolvedValue(enabledCircleGeofence);
            mockPrisma.geofenceEvent.create.mockResolvedValue({ id: 'ev-new' });
            mockPrisma.geofenceVehicleState.upsert.mockResolvedValue({});

            await service.processGPSPoints(VEHICLE_ID, ORG_ID, [
                { latitude: 40.42, longitude: -3.70, timestamp: new Date('2026-03-29T10:00:00Z') }
            ]);

            // Should create an ENTER event
            expect(mockPrisma.geofenceEvent.create).toHaveBeenCalledWith({
                data: expect.objectContaining({
                    type: 'ENTER'
                })
            });
            // Should trigger alert
            expect(geofenceAlertService.processGeofenceEvent).toHaveBeenCalledWith(
                VEHICLE_ID, GEOFENCE_ID, 'ENTER', expect.any(Date), ORG_ID
            );
        });

        it('should detect EXIT event when vehicle leaves a geofence', async () => {
            mockPrisma.geofence.findMany.mockResolvedValue([enabledCircleGeofence]);
            // Vehicle was previously inside this geofence
            mockPrisma.geofenceVehicleState.findFirst.mockResolvedValue({
                currentZones: [GEOFENCE_ID],
                lastUpdate: new Date()
            });
            // Point is far away — outside the circle
            const outsideGeofence = { ...enabledCircleGeofence };
            mockPrisma.geofence.findUnique.mockResolvedValue(outsideGeofence);
            mockPrisma.geofenceEvent.create.mockResolvedValue({ id: 'ev-exit' });
            mockPrisma.geofenceVehicleState.upsert.mockResolvedValue({});

            await service.processGPSPoints(VEHICLE_ID, ORG_ID, [
                { latitude: 50.0, longitude: 10.0, timestamp: new Date('2026-03-29T11:00:00Z') }
            ]);

            expect(mockPrisma.geofenceEvent.create).toHaveBeenCalledWith({
                data: expect.objectContaining({
                    type: 'EXIT'
                })
            });
            expect(geofenceAlertService.processGeofenceEvent).toHaveBeenCalledWith(
                VEHICLE_ID, GEOFENCE_ID, 'EXIT', expect.any(Date), ORG_ID
            );
        });

        it('should not create events when vehicle stays inside a geofence', async () => {
            mockPrisma.geofence.findMany.mockResolvedValue([enabledCircleGeofence]);
            mockPrisma.geofenceVehicleState.findFirst.mockResolvedValue({
                currentZones: [GEOFENCE_ID],
                lastUpdate: new Date()
            });
            // Point is inside — vehicle was already inside
            mockPrisma.geofence.findUnique.mockResolvedValue(enabledCircleGeofence);
            mockPrisma.geofenceVehicleState.upsert.mockResolvedValue({});

            await service.processGPSPoints(VEHICLE_ID, ORG_ID, [
                { latitude: 40.42, longitude: -3.70, timestamp: new Date() }
            ]);

            expect(mockPrisma.geofenceEvent.create).not.toHaveBeenCalled();
        });

        it('should not create events when vehicle stays outside a geofence', async () => {
            mockPrisma.geofence.findMany.mockResolvedValue([enabledCircleGeofence]);
            mockPrisma.geofenceVehicleState.findFirst.mockResolvedValue(null);
            // Point is far outside — vehicle was already outside
            const outsideGeofence = { ...enabledCircleGeofence };
            mockPrisma.geofence.findUnique.mockResolvedValue(outsideGeofence);
            mockPrisma.geofenceVehicleState.upsert.mockResolvedValue({});

            await service.processGPSPoints(VEHICLE_ID, ORG_ID, [
                { latitude: 50.0, longitude: 10.0, timestamp: new Date() }
            ]);

            expect(mockPrisma.geofenceEvent.create).not.toHaveBeenCalled();
        });

        it('should update geofenceVehicleState after processing', async () => {
            mockPrisma.geofence.findMany.mockResolvedValue([enabledCircleGeofence]);
            mockPrisma.geofenceVehicleState.findFirst.mockResolvedValue(null);
            mockPrisma.geofence.findUnique.mockResolvedValue(enabledCircleGeofence);
            mockPrisma.geofenceEvent.create.mockResolvedValue({ id: 'ev-1' });
            mockPrisma.geofenceVehicleState.upsert.mockResolvedValue({});

            await service.processGPSPoints(VEHICLE_ID, ORG_ID, [
                { latitude: 40.42, longitude: -3.70, timestamp: new Date() }
            ]);

            expect(mockPrisma.geofenceVehicleState.upsert).toHaveBeenCalledWith({
                where: { vehicleId_organizationId: { vehicleId: VEHICLE_ID, organizationId: ORG_ID } },
                update: expect.objectContaining({ currentZones: expect.any(Array) }),
                create: expect.objectContaining({
                    vehicleId: VEHICLE_ID,
                    Organization: { connect: { id: ORG_ID } }
                })
            });
        });

        it('should propagate errors', async () => {
            mockPrisma.geofence.findMany.mockRejectedValue(new Error('DB down'));

            await expect(service.processGPSPoints(VEHICLE_ID, ORG_ID, [
                { latitude: 40.42, longitude: -3.70, timestamp: new Date() }
            ])).rejects.toThrow('DB down');
        });

        it('should handle empty GPS points array', async () => {
            mockPrisma.geofence.findMany.mockResolvedValue([enabledCircleGeofence]);
            mockPrisma.geofenceVehicleState.findFirst.mockResolvedValue(null);
            mockPrisma.geofenceVehicleState.upsert.mockResolvedValue({});

            await service.processGPSPoints(VEHICLE_ID, ORG_ID, []);

            // Should still upsert state but no events
            expect(mockPrisma.geofenceEvent.create).not.toHaveBeenCalled();
            expect(mockPrisma.geofenceVehicleState.upsert).toHaveBeenCalled();
        });
    });

    // ─── importFromRadar ────────────────────────────────────────────

    describe('importFromRadar', () => {
        const radarData = {
            _id: 'radar-ext-123',
            description: 'Zona Aeropuerto Barajas',
            tag: 'airport',
            type: 'polygon',
            mode: 'car',
            enabled: true,
            live: true,
            geometry: { type: 'Polygon', coordinates: [[[0, 0], [1, 0], [1, 1], [0, 0]]] },
            geometryCenter: { type: 'Point', coordinates: [0.5, 0.5] },
            geometryRadius: 1000,
            disallowedPrecedingTagSubstrings: ['test_'],
            ip: '10.0.0.1'
        };

        it('should import radar data and create a geofence', async () => {
            mockPrisma.geofence.create.mockResolvedValue({
                ...mockGeofenceRecord,
                externalId: 'radar-ext-123',
                name: 'Zona Aeropuerto Barajas'
            });

            const result = await service.importFromRadar(radarData, ORG_ID);

            expect(result.externalId).toBe('radar-ext-123');
            expect(mockPrisma.geofence.create).toHaveBeenCalledWith({
                data: expect.objectContaining({
                    externalId: 'radar-ext-123',
                    name: 'Zona Aeropuerto Barajas',
                    type: 'POLYGON',
                    mode: 'CAR',
                    Organization: { connect: { id: ORG_ID } }
                })
            });
        });

        it('should uppercase type and mode from radar data', async () => {
            mockPrisma.geofence.create.mockResolvedValue(mockGeofenceRecord);

            await service.importFromRadar({ ...radarData, type: 'circle', mode: 'foot' }, ORG_ID);

            expect(mockPrisma.geofence.create).toHaveBeenCalledWith({
                data: expect.objectContaining({
                    type: 'CIRCLE',
                    mode: 'FOOT'
                })
            });
        });

        it('should propagate errors from createGeofence', async () => {
            mockPrisma.geofence.create.mockRejectedValue(new Error('Duplicate external ID'));

            await expect(service.importFromRadar(radarData, ORG_ID))
                .rejects.toThrow('Duplicate external ID');
        });

        it('should handle minimal radar data (no optional fields)', async () => {
            const minimalRadar = {
                _id: 'radar-min',
                description: 'Minimal Zone',
                type: 'circle',
                mode: 'all',
                enabled: false,
                live: false,
                geometry: { type: 'Point', coordinates: [0, 0] }
            };
            mockPrisma.geofence.create.mockResolvedValue({ ...mockGeofenceRecord, name: 'Minimal Zone' });

            await service.importFromRadar(minimalRadar, ORG_ID);

            expect(mockPrisma.geofence.create).toHaveBeenCalledWith({
                data: expect.objectContaining({
                    name: 'Minimal Zone',
                    type: 'CIRCLE',
                    mode: 'ALL',
                    enabled: false,
                    live: false
                })
            });
        });
    });
});
