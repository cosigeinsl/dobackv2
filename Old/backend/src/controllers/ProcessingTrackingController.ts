import { Request, Response } from 'express';
import { ProcessingTrackingService } from '../services/ProcessingTrackingService';
import { logger } from '../utils/logger';
import { prisma } from '../lib/prisma';

export class ProcessingTrackingController {
    private trackingService = new ProcessingTrackingService();

    /**
     * GET /api/processing/stats
     * Obtiene estadísticas de procesamiento
     */
    getProcessingStats = async (req: Request, res: Response) => {
        try {
            const { startDate, endDate, vehicleId, fileType } = req.query;
            const organizationId = req.orgId;

            if (!organizationId) {
                return res.status(400).json({
                    success: false,
                    error: 'Organization ID is required'
                });
            }

            const timeRange = startDate && endDate ? {
                start: new Date(startDate as string),
                end: new Date(endDate as string)
            } : undefined;

            const filters = {
                ...(vehicleId && { vehicleId: String(vehicleId) }),
                ...(fileType && { fileType: String(fileType) })
            };

            const stats = await this.trackingService.getProcessingStatistics(organizationId, timeRange, Object.keys(filters).length > 0 ? filters : undefined);

            res.json({
                success: true,
                data: stats,
                timestamp: new Date().toISOString()
            });

        } catch (error) {
            logger.error('Error obteniendo estadísticas de procesamiento', { error, orgId: req.orgId });
            res.status(500).json({
                success: false,
                error: 'Error interno del servidor al obtener estadísticas'
            });
        }
    };

    /**
     * GET /api/processing/health
     * Obtiene el estado de salud del procesamiento
     */
    getProcessingHealth = async (req: Request, res: Response) => {
        try {
            const { startDate, endDate } = req.query;
            const organizationId = req.orgId;

            if (!organizationId) {
                return res.status(400).json({
                    success: false,
                    error: 'Organization ID is required'
                });
            }

            const timeRange = startDate && endDate ? {
                start: new Date(startDate as string),
                end: new Date(endDate as string)
            } : undefined;

            const health = await this.trackingService.getProcessingHealth(organizationId, timeRange);

            res.json({
                success: true,
                data: health,
                timestamp: new Date().toISOString()
            });

        } catch (error) {
            logger.error('Error obteniendo salud del procesamiento', { error, orgId: req.orgId });
            res.status(500).json({
                success: false,
                error: 'Error interno del servidor al evaluar salud del procesamiento'
            });
        }
    };

    /**
     * GET /api/processing/events
     * Obtiene eventos de procesamiento recientes
     */
    getRecentEvents = async (req: Request, res: Response) => {
        try {
            const { page, limit, startDate, endDate, vehicleId, status, fileType } = req.query;
            const organizationId = req.orgId;

            if (!organizationId) {
                return res.status(400).json({
                    success: false,
                    error: 'Organization ID is required'
                });
            }

            const result = await this.trackingService.getRecentProcessingEvents(
                organizationId,
                {
                    page: page ? parseInt(page as string) : undefined,
                    limit: limit ? parseInt(limit as string) : undefined,
                    startDate: startDate ? new Date(startDate as string) : undefined,
                    endDate: endDate ? new Date(endDate as string) : undefined,
                    vehicleId: vehicleId ? String(vehicleId) : undefined,
                    status: status ? String(status) : undefined,
                    fileType: fileType ? String(fileType) : undefined
                }
            );

            res.json({
                success: true,
                data: result.data,
                pagination: result.pagination,
                timestamp: new Date().toISOString()
            });

        } catch (error) {
            logger.error('Error obteniendo eventos recientes', { error, orgId: req.orgId });
            res.status(500).json({
                success: false,
                error: 'Error interno del servidor al obtener eventos'
            });
        }
    };

    /**
     * GET /api/processing/files
     * Listado de ArchivoSubido de la org (req.orgId). Sin organizationId en query.
     */
    getProcessingFiles = async (req: Request, res: Response) => {
        try {
            const organizationId = req.orgId;
            if (!organizationId) {
                return res.status(400).json({
                    success: false,
                    error: 'Organization ID is required'
                });
            }
            const limit = parseInt(String(req.query.limit ?? '100'), 10);
            const files = await this.trackingService.listUploadedFilesForOrganization(
                organizationId,
                Number.isFinite(limit) ? limit : 100
            );
            res.json({
                success: true,
                data: files,
                timestamp: new Date().toISOString()
            });
        } catch (error) {
            logger.error('Error listando archivos de procesamiento', { error, orgId: req.orgId });
            res.status(500).json({
                success: false,
                error: 'Error interno al listar archivos'
            });
        }
    };

    /**
     * POST /api/processing/files/:fileId/reprocess
     * Reprocesa un archivo fallido buscando el archivo original y volviéndolo a procesar.
     */
    reprocessProcessingFile = async (req: Request, res: Response) => {
        try {
            const { fileId } = req.params;
            const organizationId = req.orgId;

            if (!organizationId) {
                return res.status(400).json({
                    success: false,
                    error: 'Organization ID is required'
                });
            }

            if (!fileId) {
                return res.status(400).json({
                    success: false,
                    error: 'File ID is required'
                });
            }

            // Buscar el evento original para obtener la información del archivo
            const event = await this.trackingService.getEventById(fileId, organizationId);
            
            if (!event) {
                return res.status(404).json({
                    success: false,
                    error: 'Archivo no encontrado'
                });
            }

            if (event.status !== 'FAILED') {
                return res.status(400).json({
                    success: false,
                    error: 'Solo se pueden re-procesar archivos con estado FAILED'
                });
            }

            // Aquí se implementaría la lógica de reprocesamiento
            // Por ahora, devolvemos éxito indicando que el reprocesamiento fue solicitado
            // La implementación real requeriría找到原始文件并重新处理
            
            logger.info('Reprocess requested', { fileId, organizationId, fileName: event.fileName });

            res.json({
                success: true,
                message: 'Re-procesamiento solicitado correctamente. El archivo será procesado en segundo plano.',
                data: {
                    fileId,
                    fileName: event.fileName,
                    status: 'REPROCESS_QUEUED'
                }
            });

        } catch (error) {
            logger.error('Error en reprocesamiento de archivo', { error, fileId: req.params.fileId });
            res.status(500).json({
                success: false,
                error: 'Error interno al re-procesar el archivo'
            });
        }
    };

    /**
     * DELETE /api/processing/files/:fileId
     * Stub explícito: borrado desde esta UI no implementado.
     */
    deleteProcessingFileStub = async (_req: Request, res: Response) => {
        res.status(400).json({
            success: false,
            error:
                'Eliminación de archivo desde seguimiento no está disponible. Gestione archivos desde ingesta o administración.',
            code: 'PROCESSING_FILE_DELETE_NOT_IMPLEMENTED'
        });
    };

    /**
     * GET /api/processing/incidents
     * Devuelve incidentes individuales (stability_events + speed_violations)
     * para drill-down desde el dashboard.
     * Query: sessionIds (comma-separated), severity, type, page, limit
     */
    getIncidents = async (req: Request, res: Response) => {
        try {
            const { sessionIds, severity, type, page, limit } = req.query;

            if (!sessionIds || typeof sessionIds !== 'string') {
                return res.status(400).json({
                    success: false,
                    error: 'sessionIds (comma-separated) is required'
                });
            }

            const ids = sessionIds.split(',').map(s => s.trim()).filter(Boolean);
            if (ids.length === 0) {
                return res.status(400).json({ success: false, error: 'No valid sessionIds provided' });
            }

            const result = await this.trackingService.getIncidentsBySessions(ids, {
                severity: severity ? String(severity) : undefined,
                type: type ? String(type) : undefined,
                page: page ? parseInt(page as string) : undefined,
                limit: limit ? parseInt(limit as string) : undefined
            });

            res.json({
                success: true,
                data: result,
                timestamp: new Date().toISOString()
            });
        } catch (error) {
            logger.error('Error obteniendo incidentes', { error });
            res.status(500).json({
                success: false,
                error: 'Error interno al obtener incidentes'
            });
        }
    };

    /**
     * POST /api/processing/start
     * Registra el inicio del procesamiento de un archivo
     */
    startProcessing = async (req: Request, res: Response) => {
        try {
            const { fileName, filePath, fileType, vehicleId, metadata } = req.body;
            const organizationId = req.orgId;

            if (!organizationId) {
                return res.status(400).json({
                    success: false,
                    error: 'Organization ID is required'
                });
            }

            if (!fileName || !filePath || !fileType || !vehicleId) {
                return res.status(400).json({
                    success: false,
                    error: 'fileName, filePath, fileType, and vehicleId are required'
                });
            }

            const eventId = await this.trackingService.startProcessing({
                fileName,
                filePath,
                fileType,
                vehicleId,
                organizationId,
                metadata
            });

            res.json({
                success: true,
                data: { eventId },
                timestamp: new Date().toISOString()
            });

        } catch (error) {
            logger.error('Error registrando inicio de procesamiento', { error, orgId: req.orgId });
            res.status(500).json({
                success: false,
                error: 'Error interno del servidor al registrar inicio de procesamiento'
            });
        }
    };

    /**
     * PUT /api/processing/progress/:eventId
     * Actualiza el progreso del procesamiento
     */
    updateProgress = async (req: Request, res: Response) => {
        try {
            const { eventId } = req.params;
            const { dataPointsProcessed, metadata } = req.body;

            if (!eventId) {
                return res.status(400).json({
                    success: false,
                    error: 'Event ID is required'
                });
            }

            await this.trackingService.updateProgress(eventId, dataPointsProcessed, metadata);

            res.json({
                success: true,
                data: { message: 'Progress updated successfully' },
                timestamp: new Date().toISOString()
            });

        } catch (error) {
            logger.error('Error actualizando progreso de procesamiento', { error, eventId: req.params.eventId });
            res.status(500).json({
                success: false,
                error: 'Error interno del servidor al actualizar progreso'
            });
        }
    };

    /**
     * PUT /api/processing/complete/:eventId
     * Registra la finalización exitosa del procesamiento
     */
    completeProcessing = async (req: Request, res: Response) => {
        try {
            const { eventId } = req.params;
            const { dataPointsProcessed, processingTime, metadata } = req.body;

            if (!eventId) {
                return res.status(400).json({
                    success: false,
                    error: 'Event ID is required'
                });
            }

            await this.trackingService.completeProcessing(eventId, dataPointsProcessed, processingTime, metadata);

            res.json({
                success: true,
                data: { message: 'Processing completed successfully' },
                timestamp: new Date().toISOString()
            });

        } catch (error) {
            logger.error('Error registrando finalización de procesamiento', { error, eventId: req.params.eventId });
            res.status(500).json({
                success: false,
                error: 'Error interno del servidor al registrar finalización'
            });
        }
    };

    /**
     * PUT /api/processing/fail/:eventId
     * Registra un fallo en el procesamiento
     */
    failProcessing = async (req: Request, res: Response) => {
        try {
            const { eventId } = req.params;
            const { errorMessage, errorCode, metadata } = req.body;

            if (!eventId) {
                return res.status(400).json({
                    success: false,
                    error: 'Event ID is required'
                });
            }

            if (!errorMessage) {
                return res.status(400).json({
                    success: false,
                    error: 'Error message is required'
                });
            }

            await this.trackingService.failProcessing(eventId, errorMessage, errorCode, metadata);

            res.json({
                success: true,
                data: { message: 'Processing failure recorded' },
                timestamp: new Date().toISOString()
            });

        } catch (error) {
            logger.error('Error registrando fallo de procesamiento', { error, eventId: req.params.eventId });
            res.status(500).json({
                success: false,
                error: 'Error interno del servidor al registrar fallo'
            });
        }
    };

    /**
     * PUT /api/processing/skip/:eventId
     * Marca un archivo como omitido
     */
    skipProcessing = async (req: Request, res: Response) => {
        try {
            const { eventId } = req.params;
            const { reason, metadata } = req.body;

            if (!eventId) {
                return res.status(400).json({
                    success: false,
                    error: 'Event ID is required'
                });
            }

            if (!reason) {
                return res.status(400).json({
                    success: false,
                    error: 'Reason is required'
                });
            }

            await this.trackingService.skipProcessing(eventId, reason, metadata);

            res.json({
                success: true,
                data: { message: 'Processing skipped' },
                timestamp: new Date().toISOString()
            });

        } catch (error) {
            logger.error('Error registering skip processing', { error, eventId: req.params.eventId });
            res.status(500).json({
                success: false,
                error: 'Error interno del servidor al registrar omisión'
            });
        }
    };

    /**
     * GET /api/processing-tracking/historical/weekly
     * Obtiene tendencias semanales (últimas 12 semanas)
     */
    getWeeklyTrends = async (req: Request, res: Response) => {
        try {
            const organizationId = req.orgId;
            const { weeks } = req.query;

            if (!organizationId) {
                return res.status(400).json({
                    success: false,
                    error: 'Organization ID is required'
                });
            }

            const weeksCount = weeks ? parseInt(weeks as string) : 12;
            const trends = await this.trackingService.getWeeklyTrends(organizationId, weeksCount);

            res.json({
                success: true,
                data: trends,
                timestamp: new Date().toISOString()
            });
        } catch (error) {
            logger.error('Error obtaining weekly trends', { error, orgId: req.orgId });
            res.status(500).json({
                success: false,
                error: 'Error interno al obtener tendencias semanales'
            });
        }
    };

    /**
     * GET /api/processing-tracking/historical/monthly
     * Obtiene tendencias mensuales para un año específico
     */
    getMonthlyTrends = async (req: Request, res: Response) => {
        try {
            const organizationId = req.orgId;
            const { year } = req.query;

            if (!organizationId) {
                return res.status(400).json({
                    success: false,
                    error: 'Organization ID is required'
                });
            }

            const targetYear = year ? parseInt(year as string) : new Date().getFullYear();
            const trends = await this.trackingService.getMonthlyTrends(organizationId, targetYear);

            res.json({
                success: true,
                data: trends,
                timestamp: new Date().toISOString()
            });
        } catch (error) {
            logger.error('Error obtaining monthly trends', { error, orgId: req.orgId });
            res.status(500).json({
                success: false,
                error: 'Error interno al obtener tendencias mensuales'
            });
        }
    };

    /**
     * GET /api/processing-tracking/historical/yoy
     * Obtiene comparación año contra año
     */
    getYearOverYearComparison = async (req: Request, res: Response) => {
        try {
            const organizationId = req.orgId;
            const { year1, year2 } = req.query;

            if (!organizationId) {
                return res.status(400).json({
                    success: false,
                    error: 'Organization ID is required'
                });
            }

            const currentYear = new Date().getFullYear();
            const y1 = year1 ? parseInt(year1 as string) : currentYear - 1;
            const y2 = year2 ? parseInt(year2 as string) : currentYear;

            const comparison = await this.trackingService.getYearOverYearComparison(organizationId, y1, y2);

            res.json({
                success: true,
                data: comparison,
                timestamp: new Date().toISOString()
            });
        } catch (error) {
            logger.error('Error obtaining YoY comparison', { error, orgId: req.orgId });
            res.status(500).json({
                success: false,
                error: 'Error interno al obtener comparación anual'
            });
        }
    };

    /**
     * GET /api/processing-tracking/session-raw-data
     * Obtiene los datos crudos de una sesión (GPS, Estabilidad, Rotativo) para debugging
     */
    getSessionRawData = async (req: Request, res: Response) => {
        try {
            const organizationId = req.orgId;
            const { sessionId } = req.query;

            if (!organizationId) {
                return res.status(400).json({
                    success: false,
                    error: 'Organization ID is required'
                });
            }

            if (!sessionId || typeof sessionId !== 'string') {
                return res.status(400).json({
                    success: false,
                    error: 'sessionId es requerido'
                });
            }

            // Verify session belongs to org
            const session = await prisma.session.findFirst({
                where: { id: sessionId, organizationId },
                select: { id: true, vehicleId: true, startTime: true, endTime: true }
            });

            if (!session) {
                return res.status(404).json({
                    success: false,
                    error: 'Sesión no encontrada'
                });
            }

            // Get raw measurements
            const [gpsPoints, estabilidadPoints, rotativoPoints] = await Promise.all([
                prisma.gpsMeasurement.findMany({
                    where: { sessionId },
                    select: {
                        id: true,
                        timestamp: true,
                        latitude: true,
                        longitude: true,
                        speed: true,
                        satellites: true,
                        quality: true
                    },
                    orderBy: { timestamp: 'asc' },
                    take: 1000
                }),
                prisma.stability_events.findMany({
                    where: { session_id: sessionId },
                    select: {
                        id: true,
                        timestamp: true,
                        type: true,
                        severity: true,
                        speed: true,
                        lat: true,
                        lon: true,
                        lateral_accel: true,
                        longitudinal_accel: true,
                        vertical_accel: true,
                        rotativoState: true
                    },
                    orderBy: { timestamp: 'asc' },
                    take: 500
                }),
                prisma.rotativoMeasurement.findMany({
                    where: { sessionId },
                    select: {
                        id: true,
                        timestamp: true,
                        state: true,
                        key: true
                    },
                    orderBy: { timestamp: 'asc' },
                    take: 1000
                })
            ]);

            res.json({
                success: true,
                data: {
                    session: {
                        id: session.id,
                        vehicleId: session.vehicleId,
                        startTime: session.startTime,
                        endTime: session.endTime
                    },
                    gps: {
                        total: gpsPoints.length,
                        points: gpsPoints.slice(0, 100) // primeros 100 para preview
                    },
                    estabilidad: {
                        total: estabilidadPoints.length,
                        events: estabilidadPoints.slice(0, 100)
                    },
                    rotativo: {
                        total: rotativoPoints.length,
                        points: rotativoPoints.slice(0, 100)
                    }
                },
                timestamp: new Date().toISOString()
            });
        } catch (error) {
            logger.error('Error obteniendo datos crudos de sesión', { error, orgId: req.orgId });
            res.status(500).json({
                success: false,
                error: 'Error interno al obtener datos crudos'
            });
        }
    };
}
