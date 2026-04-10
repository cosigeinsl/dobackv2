import { Request, Response, Router } from 'express';
import multer, { MulterError } from 'multer';
import { prisma } from '../lib/prisma';
import { Prisma } from '@prisma/client';
import { authenticate } from '../middleware/auth';
import { requireOrg } from '../middleware/requireOrg';
import { kpiCacheService } from '../services/KPICacheService';
import { unifiedFileProcessorV2 } from '../services/upload/UnifiedFileProcessorV2';
import { createLogger } from '../utils/logger';

// Inline production config — UploadConfig.ts no se compila en Docker build
// TODO: investigar por qué tsc no incluye UploadConfig.ts en el build
const UPLOAD_CONFIG = {
    requiredFiles: { estabilidad: true, gps: true, rotativo: false },
    minSessionDuration: 120,
    maxSessionDuration: 0,
    allowedVehicles: [] as string[],
    correlationThresholdSeconds: 300,
    sessionGapSeconds: 300,
    minMeasurements: { estabilidad: 100, gps: 12, rotativo: 0 },
    allowNoGPS: false,
    skipDuplicates: true,
    allowedDates: [] as string[]
};
import { ProcessingResult } from '../services/upload/types/ProcessingResult';

/** ProcessingResult augmented with runtime post-processing fields */
interface AugmentedProcessingResult extends ProcessingResult {
    postProcessing?: {
        eventsGenerated: number;
        segmentsGenerated: number;
        errors: unknown[];
        duration: number;
    };
}
import {
    UPLOAD_UNIFIED_ERROR_CODES,
    UPLOAD_UNIFIED_MAX_FILES,
    UPLOAD_UNIFIED_MAX_TOTAL_BYTES,
    sendUploadUnifiedError,
    uploadUnifiedFilesSchema,
} from '../validation/uploadUnifiedSchemas';

const logger = createLogger('UploadUnified');
const router = Router();

// Configurar multer para subida de archivos
const upload = multer({
    storage: multer.memoryStorage(),
    limits: {
        fileSize: 200 * 1024 * 1024 // ✅ MEJORA: 200 MB por archivo (aumentado desde 100MB)
    },
    fileFilter: (req, file, cb) => {
        // Validar extensión
        if (!file.originalname.endsWith('.txt')) {
            cb(new Error('Solo se permiten archivos .txt'));
            return;
        }

        // ✅ CORREGIDO: Validar nombre de archivo con sufijo de sesión opcional
        // Formatos válidos:
        // - TIPO_DOBACK###_YYYYMMDD.txt (una sesión por día)
        // - TIPO_DOBACK###_YYYYMMDD_###.txt (múltiples sesiones por día)
        // - TIPO_DOBACK###_RealTime.txt (actualización en tiempo real)
        const regex = /^(ESTABILIDAD|GPS|ROTATIVO|CAN)_DOBACK\d{3}_(\d{8}(_\d+)?|RealTime)\.txt$/i;
        if (!regex.test(file.originalname)) {
            cb(new Error('Formato de archivo inválido. Debe ser: TIPO_DOBACK###_YYYYMMDD[_###].txt o TIPO_DOBACK###_RealTime.txt'));
            return;
        }

        cb(null, true);
    }
});

router.use(authenticate);
router.use(requireOrg);

/**
 * POST /api/upload-unified/unified
 * Endpoint unificado para subida de archivos Doback
 * 
 * Acepta:
 * - Uno o múltiples archivos
 * - Agrupa automáticamente por vehículo y fecha
 * - Detecta sesiones múltiples
 * - Valida calidad de datos
 */
router.post(
    '/unified',
    (req: Request, res: Response, next) => {
        upload.array('files', UPLOAD_UNIFIED_MAX_FILES)(req, res, (err: unknown) => {
            if (err) {
                if (err instanceof MulterError) {
                    return sendUploadUnifiedError(
                        res,
                        400,
                        UPLOAD_UNIFIED_ERROR_CODES.MULTER_LIMIT,
                        err.message,
                        { multerCode: err.code, field: err.field }
                    );
                }
                const msg = err instanceof Error ? err.message : 'Archivo rechazado';
                return sendUploadUnifiedError(res, 400, UPLOAD_UNIFIED_ERROR_CODES.FILE_REJECTED, msg);
            }
            next();
        });
    },
    async (req: Request, res: Response) => {
    try {
        const parsedFiles = uploadUnifiedFilesSchema.safeParse(req.files);
        if (!parsedFiles.success) {
            return sendUploadUnifiedError(
                res,
                400,
                UPLOAD_UNIFIED_ERROR_CODES.INVALID_FILES,
                'Lista de archivos no válida',
                { issues: parsedFiles.error.flatten() }
            );
        }
        const files = parsedFiles.data as unknown as Express.Multer.File[];

        const totalSize = files.reduce((sum, file) => sum + file.size, 0);
        if (totalSize > UPLOAD_UNIFIED_MAX_TOTAL_BYTES) {
            return sendUploadUnifiedError(
                res,
                400,
                UPLOAD_UNIFIED_ERROR_CODES.TOTAL_SIZE_EXCEEDED,
                `Tamaño total excede el límite (${(UPLOAD_UNIFIED_MAX_TOTAL_BYTES / 1024 / 1024).toFixed(0)} MB)`,
                {
                    totalMb: Number((totalSize / 1024 / 1024).toFixed(2)),
                    limitMb: UPLOAD_UNIFIED_MAX_TOTAL_BYTES / 1024 / 1024,
                }
            );
        }

        const organizationId = (req as Request & { orgId?: string }).orgId;
        const userId = (req as Request & { user?: { id: string } }).user?.id;

        if (!organizationId || !userId) {
            return sendUploadUnifiedError(
                res,
                401,
                UPLOAD_UNIFIED_ERROR_CODES.AUTH_REQUIRED,
                'Se requiere autenticación y organización válidas'
            );
        }

        logger.info(`Recibidos ${files.length} archivos para procesar`, {
            organizationId,
            userId,
            archivos: files.map(f => f.originalname),
            tamañoTotal: `${(totalSize / 1024 / 1024).toFixed(2)}MB`,
            tamañoPromedio: `${(totalSize / files.length / 1024 / 1024).toFixed(2)}MB`
        });

        // Convertir archivos a formato esperado por el procesador
        const archivos = files.map(f => ({
            nombre: f.originalname,
            buffer: f.buffer
        }));

        // ✅ MIGRADO A V2: Procesar con el procesador unificado V2 (más robusto)
        const resultado: AugmentedProcessingResult = await unifiedFileProcessorV2.procesarArchivos(
            archivos,
            organizationId,
            userId,
            UPLOAD_CONFIG
        );

        // ✅ NUEVO: Post-procesamiento automático
        if (resultado.sesionesCreadas > 0 && resultado.sessionIds && resultado.sessionIds.length > 0) {
            logger.info('🔄 Iniciando post-procesamiento automático...', {
                sessionCount: resultado.sessionIds.length
            });

            try {
                const { UploadPostProcessor } = await import('../services/upload/UploadPostProcessor');
                const postProcessResult = await UploadPostProcessor.process(resultado.sessionIds);

                // Violaciones motor avanzado (siempre, nunca básicas)
                try {
                    const { processSessionsWithAdvancedViolations } = await import('../services/SpeedViolationPostProcessor');
                    await processSessionsWithAdvancedViolations(resultado.sessionIds);
                } catch (violErr: unknown) {
                    const violMsg = violErr instanceof Error ? violErr.message : String(violErr);
                    logger.warn('Violaciones motor avanzado omitidas:', violMsg);
                }

                // Añadir resultados del post-procesamiento a la respuesta
                resultado.postProcessing = {
                    eventsGenerated: postProcessResult.eventsGenerated,
                    segmentsGenerated: postProcessResult.segmentsGenerated,
                    errors: postProcessResult.errors,
                    duration: postProcessResult.duration
                };

                // ✅ NUEVO: Construir sessionDetails con información de eventos
                if (postProcessResult.sessionDetails && postProcessResult.sessionDetails.length > 0) {
                    // Obtener información básica de las sesiones desde BD
                    const sessions = await prisma.session.findMany({
                        where: { id: { in: resultado.sessionIds } },
                        include: {
                            Vehicle: { select: { identifier: true } }
                        }
                    });

                    // Mapear eventos por sesión
                    const eventsBySession = new Map(
                        postProcessResult.sessionDetails.map(s => [s.sessionId, s])
                    );

                    // Construir sessionDetails con eventos
                    resultado.sessionDetails = sessions.map((session) => {
                        const eventInfo = eventsBySession.get(session.id);
                        const startTime = new Date(session.startTime);
                        const endTime = session.endTime ? new Date(session.endTime) : startTime;
                        const durationSeconds = Math.round((endTime.getTime() - startTime.getTime()) / 1000);

                        return {
                            sessionId: session.id,
                            sessionNumber: session.sequence ?? 0,
                            vehicleIdentifier: session.Vehicle?.identifier || 'Desconocido',
                            startTime: startTime.toISOString(),
                            endTime: endTime.toISOString(),
                            durationSeconds,
                            durationFormatted: formatDuration(durationSeconds),
                            status: 'CREADA' as const,
                            reason: 'Sesión procesada correctamente',
                            measurements: 0, // Se puede calcular después si es necesario
                            eventsGenerated: eventInfo?.eventsGenerated || 0,
                            segmentsGenerated: eventInfo?.segmentsGenerated || 0,
                            events: eventInfo?.events || [],
                            archivos: { estabilidad: null, gps: null, rotativo: null }
                        };
                    });
                }

                logger.info('✅ Post-procesamiento completado', {
                    eventsGenerated: postProcessResult.eventsGenerated,
                    segmentsGenerated: postProcessResult.segmentsGenerated,
                    duration: postProcessResult.duration
                });

                // Update ProcessingEvent metadata with post-processing results
                // (severity breakdown, incidents by type, speed violations)
                // This runs AFTER events and violations have been generated.
                if (resultado.sessionIds.length > 0) {
                    try {
                        const [sevCounts, typeSevCounts, speedViolations] = await Promise.all([
                            prisma.stability_events.groupBy({
                                by: ['severity'],
                                where: { session_id: { in: resultado.sessionIds } },
                                _count: { severity: true }
                            }),
                            prisma.stability_events.groupBy({
                                by: ['type', 'severity'],
                                where: { session_id: { in: resultado.sessionIds } },
                                _count: { id: true }
                            }),
                            prisma.speedViolation.findMany({
                                where: { sessionId: { in: resultado.sessionIds } },
                                select: { speed: true, speedLimit: true, excess: true, roadType: true }
                            })
                        ]);

                        const severityBreakdown = { leve: 0, moderada: 0, grave: 0 };
                        for (const row of sevCounts) {
                            const sev = (row.severity || 'LEVE').toUpperCase();
                            if (sev === 'GRAVE') severityBreakdown.grave = row._count.severity;
                            else if (sev === 'MODERADA') severityBreakdown.moderada = row._count.severity;
                            else severityBreakdown.leve = row._count.severity;
                        }

                        const expandedMap = new Map<string, number>();
                        for (const row of typeSevCounts) {
                            const rawType = row.type;
                            const severity = (row.severity || 'LEVE').toUpperCase();
                            const count = row._count.id;
                            let tipos: string[];
                            if (rawType.includes(':')) {
                                tipos = rawType.split(':').slice(1).join(':').split(',').map(t => t.trim()).filter(Boolean);
                            } else if (rawType.includes(',')) {
                                tipos = rawType.split(',').map(t => t.trim()).filter(Boolean);
                            } else {
                                tipos = [rawType];
                            }
                            for (const tipo of tipos) {
                                const key = `${tipo}|${severity}`;
                                expandedMap.set(key, (expandedMap.get(key) || 0) + count);
                            }
                        }
                        const incidentsByType = Array.from(expandedMap.entries()).map(([key, count]) => {
                            const [type, severity] = key.split('|');
                            return { type, severity, count };
                        });

                        let speedViolationsSummary;
                        if (speedViolations.length > 0) {
                            const byRoadType: Record<string, number> = {};
                            let totalExcess = 0, maxExcess = 0, maxSpeed = 0;
                            for (const v of speedViolations) {
                                const rt = v.roadType || 'desconocida';
                                byRoadType[rt] = (byRoadType[rt] || 0) + 1;
                                totalExcess += v.excess ?? 0;
                                if ((v.excess ?? 0) > maxExcess) maxExcess = v.excess ?? 0;
                                if ((v.speed ?? 0) > maxSpeed) maxSpeed = v.speed ?? 0;
                            }
                            speedViolationsSummary = {
                                total: speedViolations.length,
                                byRoadType,
                                avgExcess: Math.round(totalExcess / speedViolations.length),
                                maxExcess: Math.round(maxExcess),
                                maxSpeed: Math.round(maxSpeed)
                            };
                        }

                        // Update all ProcessingEvents for this group
                        const postMetadata = {
                            severityBreakdown,
                            incidentsByType,
                            ...(speedViolationsSummary && { speedViolations: speedViolationsSummary })
                        };
                        await prisma.processingEvent.updateMany({
                            where: { id: { in: resultado.sessionIds.length > 0 ? undefined as never : [] }, organizationId: req.orgId, metadata: { path: ['groupKey'], not: Prisma.AnyNull } },
                            data: {}
                        }).catch(() => {});

                        // Update each event with the post-processing metadata
                        const recentEvents = await prisma.processingEvent.findMany({
                            where: { organizationId: req.orgId },
                            orderBy: { timestamp: 'desc' },
                            take: 10,
                            select: { id: true, metadata: true }
                        });
                        for (const evt of recentEvents) {
                            const meta = (evt.metadata as Record<string, unknown>) || {};
                            if (meta.sessionIds && Array.isArray(meta.sessionIds)) {
                                const hasOverlap = (meta.sessionIds as string[]).some(id => resultado.sessionIds.includes(id));
                                if (hasOverlap) {
                                    await prisma.processingEvent.update({
                                        where: { id: evt.id },
                                        data: { metadata: { ...meta, ...postMetadata } }
                                    });
                                }
                            }
                        }
                        logger.info('✅ ProcessingEvent metadata updated with post-processing results', {
                            severity: severityBreakdown,
                            incidentTypes: incidentsByType.length,
                            speedViolations: speedViolationsSummary?.total ?? 0
                        });
                    } catch (metaErr: unknown) {
                        logger.warn('⚠️ Error updating ProcessingEvent metadata post-processing:', metaErr instanceof Error ? metaErr.message : String(metaErr));
                    }
                }
            } catch (error: unknown) {
                const message = error instanceof Error ? error.message : String(error);
                logger.error('❌ Error en post-procesamiento:', error);
                // No fallar la respuesta completa, solo advertir
                if (!Array.isArray(resultado.warnings)) {
                    resultado.warnings = [];
                }
                resultado.warnings.push(`Post-procesamiento parcial: ${message}`);
            }
        }

        // Helper function for duration formatting
        function formatDuration(seconds: number): string {
            const hours = Math.floor(seconds / 3600);
            const minutes = Math.floor((seconds % 3600) / 60);
            const secs = seconds % 60;

            if (hours > 0) {
                return `${hours}h ${minutes}m`;
            } else if (minutes > 0) {
                return `${minutes}m ${secs}s`;
            } else {
                return `${secs}s`;
            }
        }

        // ✅ OPTIMIZACIÓN: Invalidar cache de KPIs después de subir datos nuevos
        if (resultado.sesionesCreadas > 0) {
            kpiCacheService.invalidate(organizationId);
            logger.info('Cache de KPIs invalidado después de upload', { organizationId });
        }

        // ✅ ADAPTADO A V2: Responder con resultado detallado compatible
        const hasErrors = resultado.problemas && resultado.problemas.length > 0;
        const statusCode = resultado.sesionesCreadas > 0 ? (hasErrors ? 207 : 200) : 400; // 207 = Multi-Status (algunos éxitos, algunos errores)

        res.status(statusCode).json({
            success: resultado.sesionesCreadas > 0,
            message: `Procesamiento completado: ${resultado.sesionesCreadas} sesiones creadas`,
            totalSaved: resultado.sesionesCreadas,
            totalSkipped: resultado.sesionesOmitidas || 0,
            results: resultado.sessionDetails && resultado.sessionDetails.length > 0 ? [{
                vehicle: 'Varios',
                savedSessions: resultado.sesionesCreadas,
                skippedSessions: resultado.sesionesOmitidas || 0,
                sessionDetails: resultado.sessionDetails
            }] : [],
            data: {
                sesionesCreadas: resultado.sesionesCreadas,
                sesionesOmitidas: resultado.sesionesOmitidas || 0,
                sesionesRechazadasPorFiltro: resultado.sesionesRechazadasPorFiltro || 0,
                sessionIds: resultado.sessionIds,
                filesProcessed: resultado.filesProcessed,
                estadisticas: resultado.estadisticas,
                problemas: resultado.problemas,
                warnings: resultado.warnings || [],
                processingTimeMs: resultado.processingTimeMs,
                metrics: resultado.metrics,
                postProcessing: resultado.postProcessing,
                sessionDetails: resultado.sessionDetails
            }
        });

    } catch (error: unknown) {
        const msg = error instanceof Error ? error.message : 'Error desconocido';
        logger.error('Error en upload unificado', { error: msg, stack: error instanceof Error ? error.stack : 'no stack' });

        sendUploadUnifiedError(
            res,
            500,
            UPLOAD_UNIFIED_ERROR_CODES.PROCESSING_FAILED,
            'Error procesando archivos',
            process.env.NODE_ENV === 'production' ? undefined : { cause: msg }
        );
    }
});

/**
 * GET /api/upload-unified/unified/quality/:sessionId
 * Obtiene las métricas de calidad de datos de una sesión
 */
router.get('/unified/quality/:sessionId', async (req: Request, res: Response) => {
    try {
        const orgId = req.orgId as string;
        const { sessionId } = req.params;
        if (!orgId) return res.status(403).json({ success: false, error: 'Organización no resuelta' });

        const session = await prisma.session.findFirst({
            where: { id: sessionId, organizationId: orgId },
            select: { id: true }
        });
        if (!session) return res.status(404).json({ success: false, error: 'Sesión no encontrada o sin acceso' });

        const calidad = await prisma.dataQualityMetrics.findUnique({
            where: { sessionId }
        });

        if (!calidad) {
            return res.status(404).json({
                success: false,
                error: 'Métricas de calidad no encontradas'
            });
        }

        res.json({
            success: true,
            data: calidad
        });

    } catch (error: unknown) {
        const message = error instanceof Error ? error.message : String(error);
        logger.error('Error obteniendo métricas de calidad', { error: message });
        res.status(500).json({
            success: false,
            error: 'Error interno del servidor'
        });
    }
});

export default router;

