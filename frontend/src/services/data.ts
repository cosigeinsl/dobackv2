import { TelemetryData } from '../types/telemetry';
import { Vehicle, VehicleStatus, VehicleType } from '../types/vehicle';
import { logger } from '../utils/logger';
class DataService {
    private static instance: DataService;

    private constructor() { /* singleton */ }

    public static getInstance(): DataService {
        if (!DataService.instance) {
            DataService.instance = new DataService();
        }
        return DataService.instance;
    }

    public async getMockVehicles(): Promise<Vehicle[]> {
        logger.info('Generando datos de prueba para vehículos');

        return [
            {
                id: '1',
                name: 'Vehículo de Prueba 1',
                plate: '',
                model: 'Modelo A',
                brand: 'Marca X',
                type: 'truck' as VehicleType,
                status: 'ACTIVE' as VehicleStatus
            },
            {
                id: '2',
                name: 'Vehículo de Prueba 2',
                plate: '',
                model: 'Modelo B',
                brand: 'Marca Y',
                type: 'van' as VehicleType,
                status: 'ACTIVE' as VehicleStatus
            },
            {
                id: '3',
                name: 'Vehículo de Prueba 3',
                plate: '',
                model: 'Modelo C',
                brand: 'Marca Z',
                type: 'truck' as VehicleType,
                status: 'MAINTENANCE' as VehicleStatus
            }
        ];
    }

    public async getMockTelemetryData(vehicleId: number): Promise<TelemetryData[]> {
        logger.info('Generando datos de prueba para telemetría', { vehicleId });

        const now = new Date();
        const data: TelemetryData[] = [];

        // Generar 50 puntos de datos simulados (estructura compatible con TelemetrySession)
        for (let i = 0; i < 50; i++) {
            const timestamp = new Date(now.getTime() - (50 - i) * 1000); // Un punto por segundo
            data.push({
                id: `mock-${i}`,
                vehicleId: String(vehicleId),
                startTime: timestamp.toISOString(),
                pointsCount: 1,
                eventsCount: 0,
                status: 'ACTIVE'
            });
        }

        return data;
    }
}

export const dataService = DataService.getInstance(); 