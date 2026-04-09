
import { randomUUID } from 'crypto';
import { Prisma } from '@prisma/client';
import { logger } from '../utils/logger';
import { prisma } from '../lib/prisma';



interface ProcessingEvent {
    id: string;
    fileName: string;
    filePath: string;
    fileType: 'CAN' | 'ESTABILIDAD' | 'GPS' | 'ROTATIVO';
    vehicleId: string;
    organizationId: string;
    ingestionJobId?: string;
    status: 'STARTED' | 'PROCESSING' | 'COMPLETED' | 'FAILED' | 'SKIPPED';
    dataPointsProcessed?: number;
    processingTime?: number;
    errorMessage?: string;
    errorCode?: string;
    metadata?: Record<string, unknown>;
    timestamp: Date;
}

interface ProcessingStatistics {
    totalFiles: number;
    successfulFiles: number;
    failedFiles: number;
    skippedFiles: number;
    totalDataPoints: number;
    averageProcessingTime: number;
    successRate: number;
    errorBreakdown: Record<string, number>;
    processingTrends: {
        hourly: Array<{ hour: string; processed: number; failed: number }>;
        daily: Array<{ date: string; processed: number; failed: number }>;
    };
    topErrors: Array<{ error: string; count: number }>;
    vehicleStats: Array<{
        vehicleId: string;
        vehicleName: string;
        filesProcessed: number;
        successRate: number;
        totalDataPoints: number;
    }>;
}

interface ProcessingHealth {
    status: 'HEALTHY' | 'WARNING' | 'CRITICAL';
    issues: string[];
    recommendations: string[];
    lastProcessedFile?: Date;
    averageProcessingTime: number;
    errorRate: number;
    throughput: number; // files per hour
}

export class ProcessingTrackingService {
    /**
     * Registra el inicio del procesamiento de un archivo
     */
    async startProcessing(fileInfo: {
        fileName: string;
        filePath: string;
        fileType: 'CAN' | 'ESTABILIDAD' | 'GPS' | 'ROTATIVO';
        vehicleId: string;
        organizationId: string;
        ingestionJobId?: string;
        metadata?: Record<string, unknown>;
    }): Promise<string> {
        try {
            const eventId = `proc_${Date.now()}_${randomUUID().replace(/-/g, '').substring(0, 9)}`;

            const event: ProcessingEvent = {
                id: eventId,
                fileName: fileInfo.fileName,
                filePath: fileInfo.filePath,
                fileType: fileInfo.fileType,
                vehicleId: fileInfo.vehicleId,
                organizationId: fileInfo.organizationId,
                ingestionJobId: fileInfo.ingestionJobId,
                status: 'STARTED',
                timestamp: new Date(),
                metadata: fileInfo.metadata
            };

            // Guardar en base de datos
            await this.saveProcessingEvent(event);

            // Actualizar estado en FileStateManager
            await this.updateFileState(fileInfo.filePath, 'PROCESSING', eventId);

            logger.info('Inicio de procesamiento registrado', {
                eventId,
                fileName: fileInfo.fileName,
                fileType: fileInfo.fileType,
                vehicleId: fileInfo.vehicleId
            });

            return eventId;

        } catch (error) {
            logger.error('Error registrando inicio de procesamiento', { error, fileInfo });
            throw error;
        }
    }

    /**
     * Actualiza el progreso del procesamiento
     */
    async updateProgress(eventId: string, dataPointsProcessed: number, metadata?: Record<string, unknown>): Promise<void> {
        try {
            const event = await this.getProcessingEvent(eventId);
            if (!event) {
                throw new Error(`Evento de procesamiento no encontrado: ${eventId}`);
            }

            event.status = 'PROCESSING';
            event.dataPointsProcessed = dataPointsProcessed;
            event.metadata = { ...event.metadata, ...metadata };

            await this.saveProcessingEvent(event);

            logger.debug('Progreso de procesamiento actualizado', {
                eventId,
                dataPointsProcessed,
                fileName: event.fileName
            });

        } catch (error) {
            logger.error('Error actualizando progreso de procesamiento', { error, eventId });
            throw error;
        }
    }

    /**
     * Registra la finalización exitosa del procesamiento
     */
    async completeProcessing(eventId: string, dataPointsProcessed: number, processingTime: number, metadata?: Record<string, unknown>): Promise<void> {
        try {
            const event = await this.getProcessingEvent(eventId);
            if (!event) {
                throw new Error(`Evento de procesamiento no encontrado: ${eventId}`);
            }

            event.status = 'COMPLETED';
            event.dataPointsProcessed = dataPointsProcessed;
            event.processingTime = processingTime;
            event.metadata = { ...event.metadata, ...metadata };

            await this.saveProcessingEvent(event);

            // Actualizar estado en FileStateManager
            await this.updateFileState(event.filePath, 'COMPLETED', eventId, {
                dataPointsCount: dataPointsProcessed,
                processingTime,
                metadata
            });

            logger.info('Procesamiento completado exitosamente', {
                eventId,
                fileName: event.fileName,
                dataPointsProcessed,
                processingTime: `${processingTime}ms`
            });

        } catch (error) {
            logger.error('Error registrando finalización de procesamiento', { error, eventId });
            throw error;
        }
    }

    /**
     * Registra un fallo en el procesamiento
     */
    async failProcessing(eventId: string, errorMessage: string, errorCode?: string, metadata?: Record<string, unknown>): Promise<void> {
        try {
            const event = await this.getProcessingEvent(eventId);
            if (!event) {
                throw new Error(`Evento de procesamiento no encontrado: ${eventId}`);
            }

            event.status = 'FAILED';
            event.errorMessage = errorMessage;
            event.errorCode = errorCode;
            event.metadata = { ...event.metadata, ...metadata };

            await this.saveProcessingEvent(event);

            // Actualizar estado en FileStateManager
            await this.updateFileState(event.filePath, 'FAILED', eventId, {
                processingErrors: [errorMessage],
                metadata
            });

            logger.error('Procesamiento falló', {
                eventId,
                fileName: event.fileName,
                errorMessage,
                errorCode
            });

        } catch (error) {
            logger.error('Error registrando fallo de procesamiento', { error, eventId });
            throw error;
        }
    }

    /**
     * Marca un archivo como omitido
     */
    async skipProcessing(eventId: string, reason: string, metadata?: Record<string, unknown>): Promise<void> {
        try {
            const event = await this.getProcessingEvent(eventId);
            if (!event) {
                throw new Error(`Evento de procesamiento no encontrado: ${eventId}`);
            }

            event.status = 'SKIPPED';
            event.metadata = { ...event.metadata, reason, ...metadata };

            await this.saveProcessingEvent(event);

            // Actualizar estado en FileStateManager
            await this.updateFileState(event.filePath, 'SKIPPED', eventId, {
                metadata: { ...metadata, reason }
            });

            logger.info('Procesamiento omitido', {
                eventId,
                fileName: event.fileName,
                reason
            });

        } catch (error) {
            logger.error('Error registrando omisión de procesamiento', { error, eventId });
            throw error;
        }
    }

    /**
     * Obtiene estadísticas de procesamiento
     */
    async getProcessingStatistics(
        organizationId: string,
        timeRange?: { start: Date; end: Date },
        filters?: { vehicleId?: string; status?: string; fileType?: string }
    ): Promise<ProcessingStatistics> {
        try {
            const whereClause: Record<string, unknown> = {
                organizationId,
                ...(timeRange && {
                    timestamp: { gte: timeRange.start, lte: timeRange.end }
                }),
                ...(filters?.vehicleId && { vehicleId: filters.vehicleId }),
                ...(filters?.fileType && { fileType: filters.fileType })
            };

            // Estadísticas básicas
            const [totalFiles, successfulFiles, failedFiles, skippedFiles] = await Promise.all([
                prisma.processingEvent.count({ where: whereClause }),
                prisma.processingEvent.count({ where: { ...whereClause, status: 'COMPLETED' } }),
                prisma.processingEvent.count({ where: { ...whereClause, status: 'FAILED' } }),
                prisma.processingEvent.count({ where: { ...whereClause, status: 'SKIPPED' } })
            ]);

            // Total de puntos de datos
            const completedEvents = await prisma.processingEvent.findMany({
                where: { ...whereClause, status: 'COMPLETED' },
                select: { dataPointsProcessed: true, processingTime: true }
            });

            const totalDataPoints = completedEvents.reduce((sum, event) => sum + (event.dataPointsProcessed || 0), 0);
            const averageProcessingTime = completedEvents.length > 0
                ? completedEvents.reduce((sum, event) => sum + (event.processingTime || 0), 0) / completedEvents.length
                : 0;

            const successRate = totalFiles > 0 ? (successfulFiles / totalFiles) * 100 : 0;

            // Desglose de errores
            const errorEvents = await prisma.processingEvent.findMany({
                where: { ...whereClause, status: 'FAILED' },
                select: { errorCode: true, errorMessage: true }
            });

            const errorBreakdown = errorEvents.reduce((acc, event) => {
                const errorKey = event.errorCode
                    || (event.errorMessage ? event.errorMessage.slice(0, 60) : 'SIN_DETALLE');
                acc[errorKey] = (acc[errorKey] || 0) + 1;
                return acc;
            }, {} as Record<string, number>);

            // Top errores
            const topErrors = Object.entries(errorBreakdown)
                .map(([error, count]) => ({ error, count }))
                .sort((a, b) => b.count - a.count)
                .slice(0, 10);

            // Tendencias por hora (últimas 24 horas)
            const hourlyTrends = await this.getHourlyTrends(organizationId, timeRange, filters);

            // Tendencias por día (últimos 30 días)
            const dailyTrends = await this.getDailyTrends(organizationId, timeRange, filters);

            // Estadísticas por vehículo
            const vehicleStats = await this.getVehicleStatistics(organizationId, timeRange, filters);

            return {
                totalFiles,
                successfulFiles,
                failedFiles,
                skippedFiles,
                totalDataPoints,
                averageProcessingTime,
                successRate,
                errorBreakdown,
                processingTrends: {
                    hourly: hourlyTrends,
                    daily: dailyTrends
                },
                topErrors,
                vehicleStats
            };

        } catch (error) {
            logger.error('Error obteniendo estadísticas de procesamiento', { error, organizationId });
            throw error;
        }
    }

    /**
     * Evalúa la salud del sistema de procesamiento
     */
    async getProcessingHealth(organizationId: string, timeRange?: { start: Date; end: Date }): Promise<ProcessingHealth> {
        try {
            const effectiveRange = timeRange ?? {
                start: new Date(Date.now() - 24 * 60 * 60 * 1000),
                end: new Date()
            };

            const stats = await this.getProcessingStatistics(organizationId, effectiveRange);

            const issues: string[] = [];
            const recommendations: string[] = [];

            // Evaluar tasa de error
            const errorRate = stats.totalFiles > 0 ? (stats.failedFiles / stats.totalFiles) * 100 : 0;
            if (errorRate > 20) {
                issues.push(`Alta tasa de errores: ${errorRate.toFixed(1)}%`);
                recommendations.push('Revisar logs de errores y mejorar validación de archivos');
            } else if (errorRate > 10) {
                issues.push(`Tasa de errores elevada: ${errorRate.toFixed(1)}%`);
                recommendations.push('Monitorear patrones de errores');
            }

            // Evaluar throughput
            const rangeHours = Math.max(1, (effectiveRange.end.getTime() - effectiveRange.start.getTime()) / (60 * 60 * 1000));
            const throughput = stats.totalFiles / rangeHours; // archivos por hora
            if (throughput < 1) {
                issues.push('Throughput muy bajo: menos de 1 archivo por hora');
                recommendations.push('Optimizar procesamiento y revisar recursos del sistema');
            }

            // Evaluar tiempo de procesamiento
            if (stats.averageProcessingTime > 30000) { // 30 segundos
                issues.push(`Tiempo de procesamiento alto: ${(stats.averageProcessingTime / 1000).toFixed(1)}s promedio`);
                recommendations.push('Optimizar algoritmos de procesamiento');
            }

            // Obtener último archivo procesado
            const lastProcessedFile = await prisma.processingEvent.findFirst({
                where: { organizationId, status: 'COMPLETED' },
                orderBy: { timestamp: 'desc' },
                select: { timestamp: true }
            });

            // Determinar estado de salud
            let status: 'HEALTHY' | 'WARNING' | 'CRITICAL' = 'HEALTHY';
            if (issues.length > 2 || errorRate > 30) {
                status = 'CRITICAL';
            } else if (issues.length > 0 || errorRate > 15) {
                status = 'WARNING';
            }

            return {
                status,
                issues,
                recommendations,
                lastProcessedFile: lastProcessedFile?.timestamp,
                averageProcessingTime: stats.averageProcessingTime,
                errorRate,
                throughput
            };

        } catch (error) {
            logger.error('Error evaluando salud del procesamiento', { error, organizationId });
            throw error;
        }
    }

    /**
     * Obtiene eventos de procesamiento con paginación y filtros opcionales
     */
    async getRecentProcessingEvents(
        organizationId: string,
        options: {
            page?: number;
            limit?: number;
            startDate?: Date;
            endDate?: Date;
            vehicleId?: string;
            status?: string;
            fileType?: string;
        } = {}
    ): Promise<{
        data: (ProcessingEvent & { vehicleName?: string })[];
        pagination: { page: number; limit: number; total: number; totalPages: number };
    }> {
        try {
            const page = Math.max(1, options.page ?? 1);
            const limit = Math.min(200, Math.max(1, options.limit ?? 25));
            const skip = (page - 1) * limit;

            const where: Record<string, unknown> = { organizationId };
            if (options.startDate || options.endDate) {
                where.timestamp = {
                    ...(options.startDate && { gte: options.startDate }),
                    ...(options.endDate && { lte: options.endDate })
                };
            }
            if (options.vehicleId) where.vehicleId = options.vehicleId;
            if (options.status) where.status = options.status;
            if (options.fileType) where.fileType = options.fileType;

            const [total, events] = await Promise.all([
                prisma.processingEvent.count({ where }),
                prisma.processingEvent.findMany({
                    where,
                    orderBy: { timestamp: 'desc' },
                    skip,
                    take: limit,
                    include: { Vehicle: { select: { name: true } } }
                })
            ]);

            const data = events.map(event => ({
                id: event.id,
                fileName: event.fileName,
                filePath: event.filePath,
                fileType: event.fileType as unknown as ProcessingEvent['fileType'],
                vehicleId: event.vehicleId,
                vehicleName: event.Vehicle?.name ?? undefined,
                organizationId: event.organizationId,
                status: event.status as unknown as ProcessingEvent['status'],
                dataPointsProcessed: event.dataPointsProcessed,
                processingTime: event.processingTime,
                errorMessage: event.errorMessage,
                errorCode: event.errorCode,
                metadata: event.metadata,
                timestamp: event.timestamp
            })) as unknown as (ProcessingEvent & { vehicleName?: string })[];

            return {
                data,
                pagination: { page, limit, total, totalPages: Math.ceil(total / limit) }
            };
        } catch (error) {
            logger.error('Error obteniendo eventos recientes', { error, organizationId });
            throw error;
        }
    }

    /**
     * Archivos subidos recientes de la organización (vía Session o Vehicle).
     * Usado por GET /api/processing/files (UI seguimiento).
     */
    async listUploadedFilesForOrganization(
        organizationId: string,
        limit: number = 100
    ): Promise<Array<{
        id: string;
        filename: string;
        type: 'GPS' | 'ESTABILIDAD' | 'ROTATIVO' | 'CAN';
        status: 'pending' | 'processing' | 'completed' | 'failed';
        progress: number;
        vehicle_id: string;
        vehicle_name: string;
        organization_id: string;
        uploaded_at: string;
        processed_at?: string;
        error_message?: string;
        records_processed?: number;
        total_records?: number;
        file_size: number;
    }>> {
        const take = Math.min(Math.max(limit, 1), 200);
        const rows = await prisma.archivoSubido.findMany({
            where: {
                OR: [
                    { Session: { organizationId } },
                    { Vehicle: { organizationId } }
                ]
            },
            include: {
                Vehicle: { select: { id: true, name: true, organizationId: true } },
                Session: {
                    select: {
                        id: true,
                        organizationId: true,
                        vehicleId: true,
                        Vehicle: { select: { name: true } }
                    }
                }
            },
            orderBy: { fechaSubida: 'desc' },
            take
        });

        return rows.map((a) => {
            const vehicleId = a.vehiculoId ?? a.Session?.vehicleId ?? '';
            const vehicleName = a.Vehicle?.name ?? a.Session?.Vehicle?.name ?? '—';
            const orgId =
                a.Vehicle?.organizationId ?? a.Session?.organizationId ?? organizationId;
            const tipoUpper = (a.tipo || '').toUpperCase();
            let type: 'GPS' | 'ESTABILIDAD' | 'ROTATIVO' | 'CAN' = 'ESTABILIDAD';
            if (tipoUpper.includes('GPS')) type = 'GPS';
            else if (tipoUpper.includes('CAN')) type = 'CAN';
            else if (tipoUpper.includes('ROT')) type = 'ROTATIVO';

            const hasError = Boolean(a.errores && a.errores.trim().length > 0);
            let status: 'pending' | 'processing' | 'completed' | 'failed' = 'pending';
            if (hasError) status = 'failed';
            else if (a.sessionId) status = 'completed';
            else if (
                (a.lineasTotales ?? 0) > 0 &&
                (a.lineasValidas ?? 0) > 0 &&
                (a.lineasValidas ?? 0) < (a.lineasTotales ?? 0)
            ) {
                status = 'processing';
            }

            const total = a.lineasTotales ?? 0;
            const valid = a.lineasValidas ?? 0;
            const progress =
                total > 0 ? Math.round((valid / total) * 100) : a.sessionId ? 100 : 0;

            return {
                id: a.id,
                filename: a.nombre,
                type,
                status,
                progress,
                vehicle_id: vehicleId,
                vehicle_name: vehicleName,
                organization_id: orgId,
                uploaded_at: a.fechaSubida.toISOString(),
                processed_at: a.sessionId ? a.updatedAt.toISOString() : undefined,
                error_message: hasError ? (a.errores ?? undefined) : undefined,
                records_processed: valid > 0 ? valid : undefined,
                total_records: total > 0 ? total : undefined,
                file_size: 0
            };
        });
    }

    /**
     * Devuelve incidentes individuales de stability_events + speed_violations
     * para un conjunto de sessionIds. Usado por el dashboard para drill-down.
     */
    async getIncidentsBySessions(
        sessionIds: string[],
        options: { severity?: string; type?: string; page?: number; limit?: number } = {}
    ): Promise<{
        stabilityEvents: Array<{
            id: string; timestamp: string; type: string; severity: string;
            speed: number | null; lat: number | null; lon: number | null;
            rotativoState: number | null; turn_direction: string | null;
            lateral_accel: number | null; longitudinal_accel: number | null;
            vertical_accel: number | null; angular_velocity: number | null;
            details: unknown; session_id: string;
        }>;
        speedViolations: Array<{
            id: string; timestamp: string; speed: number; speedLimit: number;
            excess: number; violationType: string; roadType: string;
            lat: number; lon: number; rotativoOn: boolean; sessionId: string;
        }>;
        pagination: { page: number; limit: number; totalStability: number; totalSpeed: number };
    }> {
        const page = Math.max(1, options.page ?? 1);
        const limit = Math.min(1000, Math.max(1, options.limit ?? 50));
        const skip = (page - 1) * limit;

        const stabWhere: Record<string, unknown> = { session_id: { in: sessionIds } };
        if (options.severity) stabWhere.severity = options.severity;
        if (options.type) stabWhere.type = options.type;

        const [totalStability, stabEvents] = await Promise.all([
            prisma.stability_events.count({ where: stabWhere }),
            prisma.stability_events.findMany({
                where: stabWhere,
                orderBy: { timestamp: 'asc' },
                skip,
                take: limit,
                select: {
                    id: true, timestamp: true, type: true, severity: true,
                    speed: true, lat: true, lon: true, rotativoState: true,
                    turn_direction: true, lateral_accel: true, longitudinal_accel: true,
                    vertical_accel: true, angular_velocity: true, details: true, session_id: true
                }
            })
        ]);

        const spdWhere: Record<string, unknown> = { sessionId: { in: sessionIds } };
        const [totalSpeed, spdEvents] = await Promise.all([
            prisma.speedViolation.count({ where: spdWhere }),
            prisma.speedViolation.findMany({
                where: spdWhere,
                orderBy: { timestamp: 'asc' },
                skip,
                take: limit,
                select: {
                    id: true, timestamp: true, speed: true, speedLimit: true,
                    excess: true, violationType: true, roadType: true,
                    lat: true, lon: true, rotativoOn: true, sessionId: true
                }
            })
        ]);

        return {
            stabilityEvents: stabEvents.map(e => ({
                ...e,
                timestamp: e.timestamp.toISOString(),
                severity: e.severity || 'LEVE'
            })),
            speedViolations: spdEvents.map(e => ({
                ...e,
                timestamp: e.timestamp.toISOString()
            })),
            pagination: { page, limit, totalStability, totalSpeed }
        };
    }

    /**
     * Métodos privados de ayuda
     */
    private async saveProcessingEvent(event: ProcessingEvent): Promise<void> {
        await prisma.processingEvent.upsert({
            where: { id: event.id },
            update: {
                status: event.status,
                dataPointsProcessed: event.dataPointsProcessed,
                processingTime: event.processingTime,
                errorMessage: event.errorMessage,
                errorCode: event.errorCode,
                metadata: event.metadata as Prisma.InputJsonValue
            },
            create: {
                id: event.id,
                fileName: event.fileName,
                filePath: event.filePath,
                fileType: event.fileType,
                status: event.status,
                dataPointsProcessed: event.dataPointsProcessed,
                processingTime: event.processingTime,
                errorMessage: event.errorMessage,
                errorCode: event.errorCode,
                metadata: event.metadata as Prisma.InputJsonValue,
                timestamp: event.timestamp,
                Vehicle: { connect: { id: event.vehicleId } },
                Organization: { connect: { id: event.organizationId } },
                ...(event.ingestionJobId && { IngestionJob: { connect: { id: event.ingestionJobId } } }),
                updatedAt: new Date()
            }
        });
    }

    /**
     * Obtiene un evento de procesamiento por ID y organización
     */
    async getEventById(eventId: string, organizationId: string): Promise<ProcessingEvent | null> {
        const event = await prisma.processingEvent.findFirst({
            where: { id: eventId, organizationId }
        });

        if (!event) return null;

        return {
            id: event.id,
            fileName: event.fileName,
            filePath: event.filePath,
            fileType: event.fileType as unknown as ProcessingEvent['fileType'],
            vehicleId: event.vehicleId,
            organizationId: event.organizationId,
            ingestionJobId: event.ingestionJobId ?? undefined,
            status: event.status as unknown as ProcessingEvent['status'],
            dataPointsProcessed: event.dataPointsProcessed ?? undefined,
            processingTime: event.processingTime ?? undefined,
            errorMessage: event.errorMessage ?? undefined,
            errorCode: event.errorCode ?? undefined,
            metadata: event.metadata as Record<string, unknown> | undefined,
            timestamp: event.timestamp
        };
    }

    private async getProcessingEvent(eventId: string): Promise<ProcessingEvent | null> {
        const event = await prisma.processingEvent.findUnique({
            where: { id: eventId }
        });

        if (!event) return null;

        return {
            id: event.id,
            fileName: event.fileName,
            filePath: event.filePath,
            fileType: event.fileType as unknown as ProcessingEvent['fileType'],
            vehicleId: event.vehicleId,
            organizationId: event.organizationId,
            ingestionJobId: event.ingestionJobId ?? undefined,
            status: event.status as unknown as ProcessingEvent['status'],
            dataPointsProcessed: event.dataPointsProcessed ?? undefined,
            processingTime: event.processingTime ?? undefined,
            errorMessage: event.errorMessage ?? undefined,
            errorCode: event.errorCode ?? undefined,
            metadata: event.metadata as Record<string, unknown> | undefined,
            timestamp: event.timestamp
        };
    }

    private async updateFileState(filePath: string, status: string, eventId: string, metadata?: Record<string, unknown>): Promise<void> {
        try {
            await prisma.fileState.updateMany({
                where: { filePath },
                data: {
                    processingStatus: status,
                    lastProcessedAt: new Date(),
                    processingErrors: metadata?.processingErrors as string[] | undefined,
                    metadata: metadata as Prisma.InputJsonValue
                }
            });
        } catch (error) {
            logger.warn('Error actualizando FileState', { error, filePath, status });
        }
    }

    private async getHourlyTrends(
        organizationId: string, 
        timeRange?: { start: Date; end: Date },
        filters?: { vehicleId?: string; status?: string; fileType?: string }
    ): Promise<Array<{ hour: string; processed: number; failed: number }>> {
        const start = timeRange?.start || new Date(Date.now() - 24 * 60 * 60 * 1000);
        const end = timeRange?.end || new Date();

        const events = await prisma.processingEvent.findMany({
            where: {
                organizationId,
                timestamp: { gte: start, lte: end },
                status: { in: ['COMPLETED', 'FAILED'] as const },
                ...(filters?.vehicleId && { vehicleId: filters.vehicleId }),
                ...(filters?.fileType && { fileType: filters.fileType as any })
            },
            select: { timestamp: true, status: true }
        });

        const hourlyData: Record<string, { processed: number; failed: number }> = {};

        events.forEach(event => {
            const hour = event.timestamp.toISOString().substr(0, 13) + ':00:00';
            if (!hourlyData[hour]) {
                hourlyData[hour] = { processed: 0, failed: 0 };
            }
            if (event.status === 'COMPLETED') {
                hourlyData[hour].processed++;
            } else if (event.status === 'FAILED') {
                hourlyData[hour].failed++;
            }
        });

        return Object.entries(hourlyData)
            .map(([hour, data]) => ({ hour, ...data }))
            .sort((a, b) => a.hour.localeCompare(b.hour));
    }

    private async getDailyTrends(
        organizationId: string, 
        timeRange?: { start: Date; end: Date },
        filters?: { vehicleId?: string; status?: string; fileType?: string }
    ): Promise<Array<{ date: string; processed: number; failed: number }>> {
        const start = timeRange?.start || new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);
        const end = timeRange?.end || new Date();

        const events = await prisma.processingEvent.findMany({
            where: {
                organizationId,
                timestamp: { gte: start, lte: end },
                status: { in: ['COMPLETED', 'FAILED'] as const },
                ...(filters?.vehicleId && { vehicleId: filters.vehicleId }),
                ...(filters?.fileType && { fileType: filters.fileType as any })
            },
            select: { timestamp: true, status: true }
        });

        const dailyData: Record<string, { processed: number; failed: number }> = {};

        events.forEach(event => {
            const date = event.timestamp.toISOString().substr(0, 10);
            if (!dailyData[date]) {
                dailyData[date] = { processed: 0, failed: 0 };
            }
            if (event.status === 'COMPLETED') {
                dailyData[date].processed++;
            } else if (event.status === 'FAILED') {
                dailyData[date].failed++;
            }
        });

        return Object.entries(dailyData)
            .map(([date, data]) => ({ date, ...data }))
            .sort((a, b) => a.date.localeCompare(b.date));
    }

    private async getVehicleStatistics(
        organizationId: string, 
        timeRange?: { start: Date; end: Date },
        filters?: { vehicleId?: string; status?: string; fileType?: string }
    ): Promise<Array<{
        vehicleId: string;
        vehicleName: string;
        filesProcessed: number;
        successRate: number;
        totalDataPoints: number;
    }>> {
        const whereClause = {
            organizationId,
            ...(timeRange && {
                timestamp: {
                    gte: timeRange.start,
                    lte: timeRange.end
                }
            }),
            ...(filters?.vehicleId && { vehicleId: filters.vehicleId }),
            ...(filters?.fileType && { fileType: filters.fileType as any })
        };

        const events = await prisma.processingEvent.findMany({
            where: whereClause,
            include: {
                Vehicle: {
                    select: { name: true }
                }
            }
        });

        const vehicleStats: Record<string, {
            vehicleName: string;
            total: number;
            successful: number;
            totalDataPoints: number;
        }> = {};

        events.forEach(event => {
            const vehicleId = event.vehicleId;
            if (!vehicleStats[vehicleId]) {
                vehicleStats[vehicleId] = {
                    vehicleName: event.Vehicle?.name || vehicleId,
                    total: 0,
                    successful: 0,
                    totalDataPoints: 0
                };
            }
            vehicleStats[vehicleId].total++;
            if (event.status === 'COMPLETED') {
                vehicleStats[vehicleId].successful++;
            }
            vehicleStats[vehicleId].totalDataPoints += event.dataPointsProcessed || 0;
        });

        return Object.entries(vehicleStats)
            .map(([vehicleId, stats]) => ({
                vehicleId,
                vehicleName: stats.vehicleName,
                filesProcessed: stats.total,
                successRate: stats.total > 0 ? (stats.successful / stats.total) * 100 : 0,
                totalDataPoints: stats.totalDataPoints
            }))
            .sort((a, b) => b.filesProcessed - a.filesProcessed);
    }

    /**
     * Obtiene métricas históricas por semana (últimas 12 semanas)
     */
    async getWeeklyTrends(organizationId: string, weeks: number = 12): Promise<Array<{
        week: string;
        startDate: string;
        endDate: string;
        processed: number;
        failed: number;
        successRate: number;
    }>> {
        const now = new Date();
        const results: Array<{
            week: string;
            startDate: string;
            endDate: string;
            processed: number;
            failed: number;
            successRate: number;
        }> = [];

        for (let i = weeks - 1; i >= 0; i--) {
            const weekStart = new Date(now);
            weekStart.setDate(weekStart.getDate() - (i * 7));
            weekStart.setHours(0, 0, 0, 0);
            
            const weekEnd = new Date(weekStart);
            weekEnd.setDate(weekEnd.getDate() + 6);
            weekEnd.setHours(23, 59, 59, 999);

            const events = await prisma.processingEvent.groupBy({
                by: ['status'],
                where: {
                    organizationId,
                    timestamp: { gte: weekStart, lte: weekEnd }
                },
                _count: true
            });

            const processed = events.find(e => e.status === 'COMPLETED')?._count || 0;
            const failed = events.find(e => e.status === 'FAILED')?._count || 0;
            const total = processed + failed;

            results.push({
                week: `W${weeks - i}`,
                startDate: weekStart.toISOString().split('T')[0],
                endDate: weekEnd.toISOString().split('T')[0],
                processed,
                failed,
                successRate: total > 0 ? (processed / total) * 100 : 100
            });
        }

        return results;
    }

    /**
     * Obtiene métricas mensuales para comparación YoY
     */
    async getMonthlyTrends(organizationId: string, year: number): Promise<Array<{
        month: string;
        monthNum: number;
        processed: number;
        failed: number;
        successRate: number;
    }>> {
        const results: Array<{
            month: string;
            monthNum: number;
            processed: number;
            failed: number;
            successRate: number;
        }> = [];

        const monthNames = ['Ene', 'Feb', 'Mar', 'Abr', 'May', 'Jun', 'Jul', 'Ago', 'Sep', 'Oct', 'Nov', 'Dic'];

        for (let month = 0; month < 12; month++) {
            const monthStart = new Date(year, month, 1);
            const monthEnd = new Date(year, month + 1, 0, 23, 59, 59, 999);

            const events = await prisma.processingEvent.groupBy({
                by: ['status'],
                where: {
                    organizationId,
                    timestamp: { gte: monthStart, lte: monthEnd }
                },
                _count: true
            });

            const processed = events.find(e => e.status === 'COMPLETED')?._count || 0;
            const failed = events.find(e => e.status === 'FAILED')?._count || 0;
            const total = processed + failed;

            results.push({
                month: monthNames[month],
                monthNum: month + 1,
                processed,
                failed,
                successRate: total > 0 ? (processed / total) * 100 : 100
            });
        }

        return results;
    }

    /**
     * Obtiene comparación año contra año
     */
    async getYearOverYearComparison(organizationId: string, year1: number, year2: number): Promise<{
        year1: { year: number; total: number; successRate: number; avgProcessingTime: number };
        year2: { year: number; total: number; successRate: number; avgProcessingTime: number };
        comparison: { processedChange: number; successRateChange: number };
    }> {
        const getYearStats = async (year: number) => {
            const yearStart = new Date(year, 0, 1);
            const yearEnd = new Date(year, 11, 31, 23, 59, 59, 999);

            const events = await prisma.processingEvent.groupBy({
                by: ['status'],
                where: {
                    organizationId,
                    timestamp: { gte: yearStart, lte: yearEnd }
                },
                _count: true
            });

            const completed = events.find(e => e.status === 'COMPLETED')?._count || 0;
            const failed = events.find(e => e.status === 'FAILED')?._count || 0;
            const total = completed + failed;

            // Avg processing time
            const timeEvents = await prisma.processingEvent.findMany({
                where: {
                    organizationId,
                    timestamp: { gte: yearStart, lte: yearEnd },
                    status: 'COMPLETED',
                    processingTime: { not: null }
                },
                select: { processingTime: true },
                take: 1000
            });

            const avgTime = timeEvents.length > 0
                ? timeEvents.reduce((sum, e) => sum + (e.processingTime || 0), 0) / timeEvents.length
                : 0;

            return {
                year,
                total,
                successRate: total > 0 ? (completed / total) * 100 : 100,
                avgProcessingTime: avgTime
            };
        };

        const [stats1, stats2] = await Promise.all([getYearStats(year1), getYearStats(year2)]);

        return {
            year1: stats1,
            year2: stats2,
            comparison: {
                processedChange: stats1.total > 0 ? ((stats2.total - stats1.total) / stats1.total) * 100 : 0,
                successRateChange: stats2.successRate - stats1.successRate
            }
        };
    }
}
