/**
 * Ingestion History Service - Servicio para registrar historial de operaciones de ingesta
 *
 * Registra logs detallados de cada operación de ingesta automática:
 * - Archivos escaneados
 * - Procesamiento de grupos
 * - Creación de sesiones
 * - Errores encontrados
 */

import { prisma } from '../lib/prisma';
import { logger } from '../utils/logger';
import { ProcessingStatus } from '@prisma/client';

interface IngestionLogData {
    organizationId: string;
    vehicleId: string;
    date: Date;
    operationType: 'SCAN' | 'PROCESS' | 'VALIDATE' | 'CREATE_SESSION' | 'ERROR';
    status: ProcessingStatus;
    filesProcessed?: any[];
    sessionsCreated?: string[];
    errors?: any[];
    metadata?: Record<string, any>;
    processingTime?: number;
}

export class IngestionHistoryService {
    /**
     * Registrar una operación de ingesta
     */
    static async logOperation(data: IngestionLogData): Promise<void> {
        try {
            const ingestionHistory = (prisma as any).ingestionHistory;
            if (!ingestionHistory) {
                logger.debug('📝 Historial de ingesta no disponible (modelo no existe en Prisma)', {
                    operationType: data.operationType,
                    vehicleId: data.vehicleId
                });
                return;
            }

            await ingestionHistory.create({
                data: {
                    organizationId: data.organizationId,
                    vehicleId: data.vehicleId,
                    date: data.date,
                    operationType: data.operationType,
                    status: data.status,
                    filesProcessed: data.filesProcessed ? JSON.parse(JSON.stringify(data.filesProcessed)) : null,
                    sessionsCreated: data.sessionsCreated || [],
                    errors: data.errors ? JSON.parse(JSON.stringify(data.errors)) : null,
                    metadata: data.metadata ? JSON.parse(JSON.stringify(data.metadata)) : null,
                    processingTime: data.processingTime
                }
            });

            logger.debug(`📝 Historial registrado: ${data.operationType} - ${data.vehicleId} - ${data.status}`, {
                organizationId: data.organizationId,
                date: data.date.toISOString(),
                sessionsCreated: data.sessionsCreated?.length || 0,
                filesProcessed: data.filesProcessed?.length || 0
            });

        } catch (error) {
            logger.error('❌ Error registrando en historial de ingesta', error);
            // No lanzamos error para no interrumpir el flujo principal
        }
    }

    /**
     * Registrar escaneo de archivos para un vehículo
     */
    static async logScanOperation(
        organizationId: string,
        vehicleId: string,
        date: Date,
        filesFound: any[],
        status: ProcessingStatus = 'COMPLETED'
    ): Promise<void> {
        await this.logOperation({
            organizationId,
            vehicleId,
            date,
            operationType: 'SCAN',
            status,
            filesProcessed: filesFound,
            metadata: {
                totalFiles: filesFound.length,
                fileTypes: [...new Set(filesFound.map(f => f.type))]
            }
        });
    }

    /**
     * Registrar procesamiento de grupo de archivos
     */
    static async logProcessOperation(
        organizationId: string,
        vehicleId: string,
        date: Date,
        files: any[],
        sessionsCreated: string[],
        errors: any[] = [],
        processingTime: number,
        status: ProcessingStatus = 'COMPLETED'
    ): Promise<void> {
        await this.logOperation({
            organizationId,
            vehicleId,
            date,
            operationType: 'PROCESS',
            status,
            filesProcessed: files,
            sessionsCreated,
            errors: errors.length > 0 ? errors : undefined,
            processingTime,
            metadata: {
                totalFiles: files.length,
                sessionsCount: sessionsCreated.length,
                errorsCount: errors.length,
                successRate: sessionsCreated.length > 0 ? (sessionsCreated.length / (sessionsCreated.length + errors.length)) * 100 : 0
            }
        });
    }

    /**
     * Registrar validación de archivos
     */
    static async logValidationOperation(
        organizationId: string,
        vehicleId: string,
        date: Date,
        expectedFiles: string[],
        uploadedFiles: string[],
        missingFiles: string[],
        status: ProcessingStatus = 'COMPLETED'
    ): Promise<void> {
        await this.logOperation({
            organizationId,
            vehicleId,
            date,
            operationType: 'VALIDATE',
            status,
            metadata: {
                expectedFiles,
                uploadedFiles,
                missingFiles,
                validationPassed: missingFiles.length === 0
            }
        });
    }

    /**
     * Registrar creación de sesión
     */
    static async logSessionCreation(
        organizationId: string,
        vehicleId: string,
        date: Date,
        sessionId: string,
        filesUsed: any[],
        processingTime: number,
        status: ProcessingStatus = 'COMPLETED'
    ): Promise<void> {
        await this.logOperation({
            organizationId,
            vehicleId,
            date,
            operationType: 'CREATE_SESSION',
            status,
            sessionsCreated: [sessionId],
            filesProcessed: filesUsed,
            processingTime,
            metadata: {
                sessionId,
                filesCount: filesUsed.length,
                fileTypes: [...new Set(filesUsed.map(f => f.type))]
            }
        });
    }

    /**
     * Registrar error en operación de ingesta
     */
    static async logError(
        organizationId: string,
        vehicleId: string,
        date: Date,
        operationType: IngestionLogData['operationType'],
        error: any,
        context?: Record<string, any>
    ): Promise<void> {
        await this.logOperation({
            organizationId,
            vehicleId,
            date,
            operationType,
            status: 'FAILED',
            errors: [{
                message: error.message || 'Unknown error',
                stack: error.stack,
                ...context
            }],
            metadata: {
                errorType: error.name || 'Error',
                ...context
            }
        });
    }

    /**
     * Obtener historial de ingesta para un vehículo y período
     */
    static async getVehicleHistory(
        vehicleId: string,
        startDate?: Date,
        endDate?: Date,
        limit: number = 100
    ) {
        try {
            const ingestionHistory = (prisma as any).ingestionHistory;
            if (!ingestionHistory) return [];
            const history = await ingestionHistory.findMany({
                where: {
                    vehicleId,
                    ...(startDate || endDate ? {
                        date: {
                            ...(startDate && { gte: startDate }),
                            ...(endDate && { lte: endDate })
                        }
                    } : {})
                },
                include: {
                    Organization: {
                        select: { name: true }
                    },
                    Vehicle: {
                        select: { name: true }
                    }
                },
                orderBy: {
                    createdAt: 'desc'
                },
                take: limit
            });

            return history;
        } catch (error) {
            logger.error('Error obteniendo historial de vehículo', error);
            throw error;
        }
    }

    /**
     * Obtener estadísticas de ingesta para un período
     */
    static async getIngestionStats(
        organizationId: string,
        startDate: Date,
        endDate: Date
    ) {
        try {
            const ingestionHistory = (prisma as any).ingestionHistory;
            if (!ingestionHistory) {
                return { totalOperations: 0, successfulOperations: 0, failedOperations: 0, successRate: 0, operationsByType: {} };
            }
            const stats = await ingestionHistory.groupBy({
                by: ['operationType', 'status'],
                where: {
                    organizationId,
                    date: {
                        gte: startDate,
                        lte: endDate
                    }
                },
                _count: {
                    id: true
                }
            });

            // Calcular métricas agregadas
            const totalOperations = stats.reduce((sum, stat) => sum + stat._count.id, 0);
            const successfulOperations = stats
                .filter(stat => stat.status === 'COMPLETED')
                .reduce((sum, stat) => sum + stat._count.id, 0);
            const failedOperations = stats
                .filter(stat => stat.status === 'FAILED')
                .reduce((sum, stat) => sum + stat._count.id, 0);

            return {
                totalOperations,
                successfulOperations,
                failedOperations,
                successRate: totalOperations > 0 ? (successfulOperations / totalOperations) * 100 : 0,
                operationsByType: stats.reduce((acc, stat) => {
                    if (!acc[stat.operationType]) {
                        acc[stat.operationType] = {};
                    }
                    acc[stat.operationType][stat.status] = stat._count.id;
                    return acc;
                }, {} as Record<string, Record<string, number>>)
            };
        } catch (error) {
            logger.error('Error obteniendo estadísticas de ingesta', error);
            throw error;
        }
    }

    /**
     * Limpiar historial antiguo (mantener solo últimos N días)
     */
    static async cleanupOldHistory(daysToKeep: number = 90): Promise<number> {
        try {
            const cutoffDate = new Date();
            cutoffDate.setDate(cutoffDate.getDate() - daysToKeep);

            const ingestionHistory = (prisma as any).ingestionHistory;
            if (!ingestionHistory) return 0;
            const result = await ingestionHistory.deleteMany({
                where: {
                    createdAt: {
                        lt: cutoffDate
                    }
                }
            });

            logger.info(`🧹 Historial de ingesta limpiado: ${result.count} registros eliminados (anteriores a ${cutoffDate.toISOString()})`);

            return result.count;
        } catch (error) {
            logger.error('Error limpiando historial antiguo', error);
            throw error;
        }
    }
}