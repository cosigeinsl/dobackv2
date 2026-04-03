
import { Prisma } from '@prisma/client';
import { prisma } from '../lib/prisma';
import { StabilityMeasurements } from '../types/stability';
import { logger } from '../utils/logger';

/**
 * Normaliza el SI a rango [0, 1]
 * 
 * ✅ REGLA CRÍTICA: El SI ya viene normalizado del parser (RobustStabilityParser)
 * Esta función solo asegura que esté en [0, 1] y maneja casos edge.
 * 
 * Lógica:
 * - Si value > 1 y <= 120: asumir porcentaje (0-100) y dividir por 100
 * - Si value está en [0, 1]: usar directamente (ya está normalizado)
 * - Si value < 0: retornar 0
 * - Si value > 120: retornar 1 (valor inválido, asumir máximo)
 */
export const normalizeUploadedSi = (rawSi: unknown): number => {
    if (rawSi === null || rawSi === undefined) return 0;
    const value = Number(rawSi);
    if (!Number.isFinite(value)) return 0;

    // Si es porcentaje (1-120), convertir a decimal
    if (value > 1 && value <= 120) {
        return Math.min(Math.max(value / 100, 0), 1);
    }

    // Si es > 120, valor inválido, retornar máximo
    if (value > 120) {
        return 1;
    }

    // Si está en [0, 1], ya está normalizado, usar directamente
    // ✅ NO aplicar lógica de "multiplicar por 100" porque el parser ya normalizó
    if (value >= 0 && value <= 1) {
        return value;
    }

    // Si es negativo, retornar 0
    if (value < 0) return 0;

    // Fallback: clamp a [0, 1]
    return Math.min(Math.max(value, 0), 1);
};

export class StabilityMeasurementRepository {
    async saveBatch(measurements: StabilityMeasurements[]): Promise<void> {
        return this.createMeasurements(measurements);
    }

    async findByVehicleAndTimeRange(
        vehicleId: string,
        startTime: Date,
        endTime: Date
    ): Promise<StabilityMeasurements[]> {
        const sessions = await prisma.session.findMany({
            where: { vehicleId, startTime: { gte: startTime, lte: endTime } },
            select: { id: true }
        });
        if (sessions.length === 0) return [];
        const measurements = await prisma.stabilityMeasurement.findMany({
            where: {
                sessionId: { in: sessions.map((s) => s.id) },
                timestamp: { gte: startTime, lte: endTime }
            },
            orderBy: { timestamp: 'asc' }
        });
        return measurements as StabilityMeasurements[];
    }

    async findByTimeRange(startTime: Date, endTime: Date): Promise<StabilityMeasurements[]> {
        const measurements = await prisma.stabilityMeasurement.findMany({
            where: { timestamp: { gte: startTime, lte: endTime } },
            orderBy: { timestamp: 'asc' }
        });
        return measurements as StabilityMeasurements[];
    }

    async findByVehicleId(vehicleId: string): Promise<StabilityMeasurements[]> {
        const sessions = await prisma.session.findMany({
            where: { vehicleId },
            select: { id: true }
        });
        if (sessions.length === 0) return [];
        return prisma.stabilityMeasurement.findMany({
            where: { sessionId: { in: sessions.map((s) => s.id) } },
            orderBy: { timestamp: 'asc' }
        }) as Promise<StabilityMeasurements[]>;
    }

    async createMeasurements(measurements: StabilityMeasurements[]): Promise<void> {
        try {
            const validMeasurements = measurements
                .filter((m) => {
                    // Validar que todos los campos requeridos estén presentes
                    const requiredFields = ['ax', 'ay', 'az', 'gx', 'gy', 'gz'];
                    const hasAllFields = requiredFields.every(
                        (field) => (m as unknown as Record<string, unknown>)[field] !== undefined && (m as unknown as Record<string, unknown>)[field] !== null
                    );

                    if (!hasAllFields) {
                        logger.warn(
                            `⚠️ Datos de estabilidad incompletos en Repository, omitiendo: ${JSON.stringify(
                                m
                            )}`
                        );
                        return false;
                    }

                    return true;
                })
                .map((m) => ({
                    id: m.id,
                    timestamp: m.timestamp,
                    sessionId: m.sessionId,
                    ax: Number(m.ax),
                    ay: Number(m.ay),
                    az: Number(m.az),
                    gx: Number(m.gx),
                    gy: Number(m.gy),
                    gz: Number(m.gz),
                    roll: m.roll ? Number(m.roll) : 0,
                    pitch: m.pitch ? Number(m.pitch) : 0,
                    yaw: m.yaw ? Number(m.yaw) : 0,
                    usciclo1: m.usciclo1 ? Number(m.usciclo1) : 0,
                    usciclo2: m.usciclo2 ? Number(m.usciclo2) : 0,
                    usciclo3: m.usciclo3 ? Number(m.usciclo3) : 0,
                    usciclo4: m.usciclo4 ? Number(m.usciclo4) : 0,
                    usciclo5: m.usciclo5 ? Number(m.usciclo5) : 0,
                    si: normalizeUploadedSi(m.si),
                    accmag: m.accmag ? Number(m.accmag) : 0,
                    microsds: m.microsds ? Number(m.microsds) : 0,
                    timeantwifi: m.timeantwifi ? Number(m.timeantwifi) : 0,
                    isDRSHigh: m.isDRSHigh || false,
                    isLTRCritical: m.isLTRCritical || false,
                    isLateralGForceHigh: m.isLateralGForceHigh || false,
                    temperature: m.temperature ? Number(m.temperature) : 0
                }));

            if (validMeasurements.length > 0) {
                await prisma.stabilityMeasurement.createMany({
                    data: validMeasurements as unknown as Prisma.StabilityMeasurementCreateManyInput[]
                });
                logger.info(
                    `Created ${validMeasurements.length} stability measurements (filtered from ${measurements.length} total)`
                );
            } else {
                logger.warn('No hay mediciones de estabilidad válidas para crear');
            }
        } catch (error) {
            logger.error('Error creating stability measurements:', error);
            throw error;
        }
    }

    async findBySessionId(sessionId: string): Promise<StabilityMeasurements[]> {
        try {
            const measurements = await prisma.stabilityMeasurement.findMany({
                where: { sessionId },
                orderBy: { timestamp: 'asc' }
            });
            logger.info(`Found ${measurements.length} measurements for session ${sessionId}`);
            // Prisma returns nullable fields (schema Float?) but domain interface uses non-null
            return measurements as unknown as StabilityMeasurements[];
        } catch (error) {
            logger.error('Error finding stability measurements:', error);
            throw error;
        }
    }

    async getMeasurementsBySession(sessionId: string) {
        try {
            const measurements = await prisma.stabilityMeasurement.findMany({
                where: { sessionId },
                orderBy: { timestamp: 'asc' }
            });

            return measurements;
        } catch (error) {
            logger.error('Error al obtener mediciones de estabilidad', { error, sessionId });
            throw error;
        }
    }

    async getMeasurementsBySessionAndDateRange(sessionId: string, startDate: Date, endDate: Date) {
        try {
            const measurements = await prisma.stabilityMeasurement.findMany({
                where: {
                    sessionId,
                    timestamp: {
                        gte: startDate,
                        lte: endDate
                    }
                },
                orderBy: { timestamp: 'asc' }
            });

            return measurements;
        } catch (error) {
            logger.error('Error al obtener mediciones de estabilidad', { error, sessionId });
            throw error;
        }
    }

    async deleteMeasurementsBySession(sessionId: string) {
        try {
            const result = await prisma.stabilityMeasurement.deleteMany({
                where: { sessionId }
            });

            logger.info('Mediciones de estabilidad eliminadas', { count: result.count, sessionId });
            return result;
        } catch (error) {
            logger.error('Error al eliminar mediciones de estabilidad', { error, sessionId });
            throw error;
        }
    }
}
