import { calculateVehicleKPI } from '../calculateVehicleKPI';

// Mock del logger
jest.mock('../../utils/logger', () => ({
    logger: {
        info: jest.fn(),
        error: jest.fn(),
        warn: jest.fn(),
        debug: jest.fn()
    }
}));

// Mock de prisma
const mockZoneFindMany = jest.fn();
const mockSessionFindMany = jest.fn();
const mockGpsMeasurementFindMany = jest.fn();
const mockRotativoMeasurementFindMany = jest.fn();
const mockStabilityEventsFindMany = jest.fn();
const mockVehicleKPIFindFirst = jest.fn();
const mockVehicleKPICreate = jest.fn();
const mockVehicleKPIUpdate = jest.fn();
const mockQueryRaw = jest.fn();

jest.mock('../../lib/prisma', () => ({
    prisma: {
        zone: { findMany: (...args: unknown[]) => mockZoneFindMany(...args) },
        session: { findMany: (...args: unknown[]) => mockSessionFindMany(...args) },
        gpsMeasurement: { findMany: (...args: unknown[]) => mockGpsMeasurementFindMany(...args) },
        rotativoMeasurement: { findMany: (...args: unknown[]) => mockRotativoMeasurementFindMany(...args) },
        stability_events: { findMany: (...args: unknown[]) => mockStabilityEventsFindMany(...args) },
        vehicleKPI: {
            findFirst: (...args: unknown[]) => mockVehicleKPIFindFirst(...args),
            create: (...args: unknown[]) => mockVehicleKPICreate(...args),
            update: (...args: unknown[]) => mockVehicleKPIUpdate(...args)
        },
        $queryRaw: (...args: unknown[]) => mockQueryRaw(...args)
    }
}));

// Mock turf (not used in segment-based calculation but may be imported)
jest.mock('@turf/boolean-point-in-polygon', () => () => true);
jest.mock('@turf/helpers', () => ({ point: jest.fn(), polygon: jest.fn() }));

describe('calculateVehicleKPI', () => {
    beforeEach(() => {
        jest.clearAllMocks();
    });

    it('calcula correctamente clave2Minutes y clave5Minutes desde segmentos operacionales', async () => {
        mockZoneFindMany.mockResolvedValue([]);
        mockSessionFindMany.mockResolvedValue([{ id: 's1', startTime: new Date('2024-01-01T10:00:00Z'), endTime: new Date('2024-01-01T10:10:00Z') }]);
        mockGpsMeasurementFindMany.mockResolvedValue([
            { timestamp: new Date('2024-01-01T10:00:00Z'), latitude: 1, longitude: 1 },
            { timestamp: new Date('2024-01-01T10:10:00Z'), latitude: 1, longitude: 1 }
        ]);
        mockRotativoMeasurementFindMany.mockResolvedValue([
            { timestamp: new Date('2024-01-01T09:59:00Z'), state: 'ON' }
        ]);
        mockStabilityEventsFindMany.mockResolvedValue([]);
        // Segments: clave 2 = 600s (10 min)
        mockQueryRaw.mockResolvedValue([{ clave: 2, durationSeconds: 600 }]);
        mockVehicleKPIFindFirst.mockResolvedValue(null);
        mockVehicleKPICreate.mockResolvedValue({});

        await calculateVehicleKPI('veh1', new Date('2024-01-01T00:00:00Z'), 'org1');
        expect(mockVehicleKPICreate).toHaveBeenCalledWith(
            expect.objectContaining({
                data: expect.objectContaining({ clave2Minutes: 10, clave5Minutes: 0 })
            })
        );
    });

    it('calcula correctamente clave5Minutes desde segmentos operacionales', async () => {
        mockZoneFindMany.mockResolvedValue([]);
        mockSessionFindMany.mockResolvedValue([{ id: 's1', startTime: new Date('2024-01-01T10:00:00Z'), endTime: new Date('2024-01-01T10:10:00Z') }]);
        mockGpsMeasurementFindMany.mockResolvedValue([
            { timestamp: new Date('2024-01-01T10:00:00Z'), latitude: 1, longitude: 1 },
            { timestamp: new Date('2024-01-01T10:10:00Z'), latitude: 1, longitude: 1 }
        ]);
        mockRotativoMeasurementFindMany.mockResolvedValue([
            { timestamp: new Date('2024-01-01T09:59:00Z'), state: 'OFF' }
        ]);
        mockStabilityEventsFindMany.mockResolvedValue([]);
        // Segments: clave 5 = 600s (10 min)
        mockQueryRaw.mockResolvedValue([{ clave: 5, durationSeconds: 600 }]);
        mockVehicleKPIFindFirst.mockResolvedValue(null);
        mockVehicleKPICreate.mockResolvedValue({});

        await calculateVehicleKPI('veh1', new Date('2024-01-01T00:00:00Z'), 'org1');
        expect(mockVehicleKPICreate).toHaveBeenCalledWith(
            expect.objectContaining({
                data: expect.objectContaining({ clave2Minutes: 0, clave5Minutes: 10 })
            })
        );
    });

    it('no suma minutos fuera del parque si clave 1 (en parque)', async () => {
        mockZoneFindMany.mockResolvedValue([]);
        mockSessionFindMany.mockResolvedValue([{ id: 's1', startTime: new Date('2024-01-01T10:00:00Z'), endTime: new Date('2024-01-01T10:10:00Z') }]);
        mockGpsMeasurementFindMany.mockResolvedValue([]);
        mockRotativoMeasurementFindMany.mockResolvedValue([]);
        mockStabilityEventsFindMany.mockResolvedValue([]);
        // All time in clave 1 (en parque)
        mockQueryRaw.mockResolvedValue([{ clave: 1, durationSeconds: 600 }]);
        mockVehicleKPIFindFirst.mockResolvedValue(null);
        mockVehicleKPICreate.mockResolvedValue({});

        await calculateVehicleKPI('veh1', new Date('2024-01-01T00:00:00Z'), 'org1');
        expect(mockVehicleKPICreate).toHaveBeenCalledWith(
            expect.objectContaining({
                data: expect.objectContaining({ outOfParkMinutes: 0 })
            })
        );
    });

    it('retorna KPI vacio si no hay sesiones', async () => {
        mockZoneFindMany.mockResolvedValue([]);
        mockSessionFindMany.mockResolvedValue([]);

        const result = await calculateVehicleKPI('veh1', new Date('2024-01-01T00:00:00Z'), 'org1');

        expect(result).toEqual({
            clave2Minutes: 0,
            clave5Minutes: 0,
            outOfParkMinutes: 0,
            timeInWorkshop: 0,
            eventsHigh: 0,
            eventsModerate: 0
        });
    });
});
