import { logger } from '../utils/logger';

interface RawStabilityData {
    timestamp: string | number;
    roll: number | string;
    pitch: number | string;
    yaw: number | string;
    ay: number | string;
    az: number | string;
    ax: number | string;
}

interface ProcessedStabilityData {
    timestamp: Date;
    roll: number;
    pitch: number;
    yaw: number;
    ay: number;
    az: number;
    ax: number;
}

export class StabilityProcessorService {
    public processRawData(data: RawStabilityData): ProcessedStabilityData {
        try {
            // Validar datos de entrada
            if (!data.timestamp) throw new Error('Falta timestamp');
            return {
                timestamp: new Date(data.timestamp),
                roll: parseFloat(String(data.roll)),
                pitch: parseFloat(String(data.pitch)),
                yaw: parseFloat(String(data.yaw)),
                ay: parseFloat(String(data.ay)),
                az: parseFloat(String(data.az)),
                ax: parseFloat(String(data.ax))
            };
        } catch (error) {
            logger.error('Error procesando datos de estabilidad', { error, data });
            throw new Error('Error procesando datos de estabilidad');
        }
    }

    public calculateMetrics(measurements: ProcessedStabilityData[]): ProcessedStabilityData {
        try {
            if (!measurements || measurements.length === 0) {
                throw new Error('No hay mediciones para calcular métricas');
            }
            const latest = measurements[measurements.length - 1];
            // Ejemplo: solo métricas básicas
            return {
                timestamp: latest.timestamp,
                roll: latest.roll,
                pitch: latest.pitch,
                yaw: latest.yaw,
                ay: latest.ay,
                az: latest.az,
                ax: latest.ax
            };
        } catch (error) {
            logger.error('Error calculando métricas', { error });
            throw new Error('Error calculando métricas');
        }
    }
}
