/**
 * Operaciones batch bajo **`/api/admin/*`** (montado desde `admin.ts`).
 *
 * - `POST /process-all-cmadrid` — escaneo carpeta CMadrid (scripts / servidor)
 * - `POST /regenerate-all-events` — regeneración global de eventos (admin/scripts)
 *
 * Middleware: `authenticate` + `requireOrg` + rol **ADMIN | MANAGER** (mismo criterio que borrados admin).
 * Subida de producto: **`POST /api/upload-unified/unified`**.
 *
 * @see upload-unified.ts
 */

import { NextFunction, RequestHandler, Request as ExpressRequest, Response as ExpressResponse, Router } from 'express';
import fs from 'fs';
import path from 'path';
import { getCMadridPath } from '../config/paths';
import { prisma } from '../lib/prisma';
import { kpiCacheService } from '../services/KPICacheService';
import { unifiedFileProcessorV2 } from '../services/upload/UnifiedFileProcessorV2';
import { logger } from '../utils/logger';
import {
    sendUploadLegacyError,
    UPLOAD_LEGACY_ERROR_CODES,
    uploadLegacyEmptyJsonBodySchema,
    uploadLegacyProcessAllCmadridBodySchema,
} from '../validation/uploadLegacySchemas';

const router = Router();

/**
 * POST /api/admin/process-all-cmadrid
 * Procesar automáticamente archivos bajo la ruta CMadrid configurada (scripts / servidor).
 */
router.post('/process-all-cmadrid', async (req, res) => {
    try {
        const bodyParsed = uploadLegacyProcessAllCmadridBodySchema.safeParse(req.body ?? {});
        if (!bodyParsed.success) {
            return sendUploadLegacyError(
                res,
                400,
                UPLOAD_LEGACY_ERROR_CODES.INVALID_BODY,
                'Cuerpo de la petición no válido',
                { issues: bodyParsed.error.flatten() }
            );
        }

        logger.info('Iniciando procesamiento automático UNIFICADO de CMadrid (uploadOps)');

        const uploadConfig = bodyParsed.data.config;
        if (uploadConfig) {
            logger.info('Usando configuración personalizada', uploadConfig);
        }

        const SYSTEM_USER_ID = '00000000-0000-0000-0000-000000000001';
        const SYSTEM_ORG_ID = '00000000-0000-0000-0000-000000000002';

        const userId = (req as ExpressRequest & { user?: { id: string } }).user?.id || SYSTEM_USER_ID;
        const organizationId =
            (req as ExpressRequest & { user?: { organizationId?: string } }).user?.organizationId || SYSTEM_ORG_ID;

        if (!(req as ExpressRequest & { user?: { organizationId?: string } }).user?.organizationId) {
            logger.warn('organizationId no presente en usuario autenticado, usando SYSTEM_ORG_ID por fallback', {
                SYSTEM_ORG_ID,
            });
        }

        const reportId = await prisma.processingReport
            .create({
                data: {
                    userId,
                    organizationId,
                    reportType: 'AUTOMATIC_CMADRID',
                    status: 'PROCESSING',
                    totalFiles: 0,
                    totalSessions: 0,
                    totalOmitted: 0,
                    startTime: new Date(),
                    updatedAt: new Date(),
                    reportData: {
                        files: [],
                        summary: {
                            totalFiles: 0,
                            totalSessionsCreated: 0,
                            totalSessionsOmitted: 0,
                            totalMeasurements: 0,
                            totalEvents: 0,
                            totalSegments: 0,
                            totalGeofenceEvents: 0,
                            totalRouteDistance: 0,
                            totalSpeedViolations: 0,
                            totalGpsPoints: 0,
                            totalStabilityMeasurements: 0,
                        },
                    },
                },
            })
            .then(r => r.id);

        logger.info(`Reporte creado con ID: ${reportId}`);

        res.json({
            success: true,
            data: {
                reportId,
                message: 'Procesamiento iniciado en segundo plano',
                status: 'PROCESSING',
            },
        });

        void (async () => {
            const startTime = Date.now();

            const { ProcessingLogger } = await import('../services/ProcessingLogger');
            const processingLogger = new ProcessingLogger(reportId);
            processingLogger.info(`Iniciando procesamiento automático de CMadrid`);
            processingLogger.info(`Reporte ID: ${reportId}`);
            processingLogger.info(`Usuario: ${userId}`);
            processingLogger.info(`Organización: ${organizationId}`);
            processingLogger.separator();

            try {
                try {
                    await prisma.$connect();
                    logger.info('Prisma conectado correctamente');
                    processingLogger.success('Prisma conectado correctamente');
                } catch {
                    logger.warn('Prisma ya estaba conectado');
                    processingLogger.warning('Prisma ya estaba conectado');
                }

                const cmadridPath = getCMadridPath();

                if (!fs.existsSync(cmadridPath)) {
                    throw new Error('Directorio CMadrid no encontrado');
                }

                const vehicleResults = new Map<string, Record<string, unknown>>();
                let totalArchivosLeidos = 0;
                let totalSesionesCreadas = 0;

                const vehicleDirs = fs.readdirSync(cmadridPath).filter(
                    item =>
                        fs.statSync(path.join(cmadridPath, item)).isDirectory() &&
                        item.toLowerCase().startsWith('doback')
                );

                logger.info(`Encontrados ${vehicleDirs.length} vehículos en CMadrid`);

                for (const vehicleDir of vehicleDirs) {
                    try {
                        const vehiclePath = path.join(cmadridPath, vehicleDir);
                        const vehicleId = vehicleDir.toUpperCase();

                        logger.info(`Procesando vehículo: ${vehicleId}`);

                        const archivosPorFecha = new Map<
                            string,
                            { fecha: string; archivos: Record<string, { nombre: string; buffer: Buffer }> }
                        >();

                        const typeVariants = {
                            estabilidad: ['estabilidad', 'ESTABILIDAD', 'Estabilidad'],
                            gps: ['gps', 'GPS', 'Gps'],
                            rotativo: ['rotativo', 'ROTATIVO', 'Rotativo'],
                        };

                        for (const [type, variants] of Object.entries(typeVariants)) {
                            let typePath: string | null = null;

                            for (const variant of variants) {
                                const testPath = path.join(vehiclePath, variant);
                                if (fs.existsSync(testPath)) {
                                    typePath = testPath;
                                    break;
                                }
                            }

                            if (typePath) {
                                const files = fs.readdirSync(typePath).filter(f => f.endsWith('.txt'));

                                for (const file of files) {
                                    const matchFecha = file.match(/_(\d{8})\.txt$/);
                                    if (!matchFecha) continue;

                                    const fechaStr = matchFecha[1];
                                    const fecha = fechaStr;

                                    if (!archivosPorFecha.has(fecha)) {
                                        archivosPorFecha.set(fecha, {
                                            fecha,
                                            archivos: {},
                                        });
                                    }

                                    const grupo = archivosPorFecha.get(fecha);
                                    if (!grupo) continue;

                                    const filePath = path.join(typePath, file);

                                    grupo.archivos[type] = {
                                        nombre: file,
                                        buffer: fs.readFileSync(filePath),
                                    };

                                    totalArchivosLeidos++;
                                }
                            }
                        }

                        logger.info(`Encontrados ${archivosPorFecha.size} días con datos para ${vehicleId}`);
                        processingLogger.separator(`Vehículo: ${vehicleId}`);
                        processingLogger.info(`Días con datos: ${archivosPorFecha.size}`);

                        vehicleResults.set(vehicleId, {
                            vehicle: vehicleId,
                            savedSessions: 0,
                            skippedSessions: 0,
                            filesProcessed: 0,
                            sessionDetails: [],
                            errors: [] as string[],
                        });

                        const vehicleStats = vehicleResults.get(vehicleId) as {
                            vehicle: string;
                            savedSessions: number;
                            skippedSessions: number;
                            filesProcessed: number;
                            sessionDetails: unknown[];
                            errors: string[];
                        };

                        for (const [fecha, grupo] of archivosPorFecha.entries()) {
                            logger.info(`Procesando fecha: ${fecha}`);
                            processingLogger.separator(`Procesando ${vehicleId} - Fecha ${fecha}`);

                            logger.info(
                                `DEBUG Grupo: EST=${!!grupo.archivos.estabilidad}, GPS=${!!grupo.archivos.gps}, ROT=${!!grupo.archivos.rotativo}`
                            );
                            processingLogger.info(
                                `Archivos disponibles: ESTABILIDAD=${!!grupo.archivos.estabilidad}, GPS=${!!grupo.archivos.gps}, ROTATIVO=${!!grupo.archivos.rotativo}`
                            );

                            try {
                                const archivosArray: Array<{ nombre: string; buffer: Buffer }> = [];

                                if (grupo.archivos.estabilidad) {
                                    archivosArray.push({
                                        nombre: grupo.archivos.estabilidad.nombre,
                                        buffer: grupo.archivos.estabilidad.buffer,
                                    });
                                }

                                if (grupo.archivos.gps) {
                                    archivosArray.push({
                                        nombre: grupo.archivos.gps.nombre,
                                        buffer: grupo.archivos.gps.buffer,
                                    });
                                }

                                if (grupo.archivos.rotativo) {
                                    archivosArray.push({
                                        nombre: grupo.archivos.rotativo.nombre,
                                        buffer: grupo.archivos.rotativo.buffer,
                                    });
                                }

                                const resultado = await unifiedFileProcessorV2.procesarArchivos(
                                    archivosArray,
                                    organizationId,
                                    userId,
                                    uploadConfig
                                );

                                totalSesionesCreadas += resultado.sesionesCreadas;
                                vehicleStats.savedSessions += resultado.sesionesCreadas;
                                vehicleStats.filesProcessed += archivosArray.length;
                                vehicleStats.sessionDetails = vehicleStats.sessionDetails || [];

                                if (resultado.sessionDetails && resultado.sessionDetails.length > 0) {
                                    vehicleStats.sessionDetails.push(...resultado.sessionDetails);
                                }

                                logger.info(`${fecha}: ${resultado.sesionesCreadas} sesiones creadas (correlacionadas)`);
                                processingLogger.success(`${fecha}: ${resultado.sesionesCreadas} sesiones creadas`);
                                processingLogger.info(`  - Problemas: ${resultado.problemas.length}`);
                                processingLogger.info(`  - Warnings: ${resultado.warnings.length}`);
                            } catch (error: unknown) {
                                const msg = error instanceof Error ? error.message : String(error);
                                logger.error(`Error procesando fecha ${fecha}:`, error);
                                processingLogger.error(`Error procesando fecha ${fecha}`, error);
                                vehicleStats.errors.push(`Error en fecha ${fecha}: ${msg}`);
                            }
                        }
                    } catch (vehicleError: unknown) {
                        const msg = vehicleError instanceof Error ? vehicleError.message : String(vehicleError);
                        logger.error(`Error procesando vehículo ${vehicleDir}:`, vehicleError);
                        if (!vehicleResults.has(vehicleDir)) {
                            vehicleResults.set(vehicleDir, {
                                vehicleId: vehicleDir.toUpperCase(),
                                filesProcessed: 0,
                                sessionsCreated: 0,
                                errors: [`Error general del vehículo: ${msg}`],
                                sessionDetails: [],
                            });
                        }
                    }
                }

                const resultsArray = Array.from(vehicleResults.values());

                const allSessionIds: string[] = [];
                for (const vehicleResult of resultsArray) {
                    const details = vehicleResult.sessionDetails as Array<{ sessionId?: string }> | undefined;
                    if (details) {
                        for (const sessionDetail of details) {
                            if (sessionDetail.sessionId) {
                                allSessionIds.push(sessionDetail.sessionId);
                            }
                        }
                    }
                }

                if (allSessionIds.length > 0) {
                    logger.info(`Iniciando post-procesamiento para ${allSessionIds.length} sesiones...`);

                    try {
                        const { UploadPostProcessor } = await import('../services/upload/UploadPostProcessor');
                        const postProcessResult = await UploadPostProcessor.process(allSessionIds);
                        try {
                            const { processSessionsWithAdvancedViolations } = await import(
                                '../services/SpeedViolationPostProcessor'
                            );
                            await processSessionsWithAdvancedViolations(allSessionIds);
                        } catch (violErr: unknown) {
                            logger.warn('Violaciones motor avanzado omitidas:', {
                                message: violErr instanceof Error ? violErr.message : String(violErr),
                            });
                        }

                        logger.info('Post-procesamiento completado', {
                            eventsGenerated: postProcessResult.eventsGenerated,
                            segmentsGenerated: postProcessResult.segmentsGenerated,
                            duration: postProcessResult.duration,
                        });

                        if (postProcessResult.sessionDetails) {
                            const eventsBySession = new Map(
                                postProcessResult.sessionDetails.map(s => [s.sessionId, s])
                            );

                            for (const vehicleResult of resultsArray) {
                                const vDetails = vehicleResult.sessionDetails as Array<{
                                    sessionId: string;
                                    eventsGenerated?: number;
                                    segmentsGenerated?: number;
                                    events?: unknown[];
                                }>;
                                if (vDetails) {
                                    vehicleResult.sessionDetails = vDetails.map(session => {
                                        const eventData = eventsBySession.get(session.sessionId);
                                        return {
                                            ...session,
                                            eventsGenerated: eventData?.eventsGenerated || 0,
                                            segmentsGenerated: eventData?.segmentsGenerated || 0,
                                            events: eventData?.events || [],
                                        };
                                    });
                                }
                            }
                        }
                    } catch (error: unknown) {
                        logger.error('Error en post-procesamiento:', error);
                    }
                }

                if (totalSesionesCreadas > 0) {
                    kpiCacheService.invalidate(organizationId);
                    logger.info('Cache de KPIs invalidado');
                }

                const duration = Math.floor((Date.now() - startTime) / 1000);
                const durationMinutes = (duration / 60).toFixed(2);
                logger.info(
                    `Procesamiento completado: ${totalArchivosLeidos} archivos, ${totalSesionesCreadas} sesiones creadas en ${duration}s`
                );

                processingLogger.separator('RESUMEN DE PROCESAMIENTO');
                processingLogger.info(`Archivos procesados: ${totalArchivosLeidos}`);
                processingLogger.info(`Sesiones creadas: ${totalSesionesCreadas}`);
                processingLogger.info(`Duración: ${durationMinutes} minutos (${duration}s)`);

                processingLogger.stats('ESTADÍSTICAS FINALES', {
                    'Archivos totales': totalArchivosLeidos,
                    'Sesiones creadas': totalSesionesCreadas,
                    'Duración (segundos)': duration,
                    'Duración (minutos)': durationMinutes,
                    Errores: 0,
                });
                processingLogger.finalize({
                    totalFiles: totalArchivosLeidos,
                    totalSessions: totalSesionesCreadas,
                    totalOmitted: 0,
                    errors: 0,
                    warnings: 0,
                });
                logger.info(`Log completo guardado en: ${processingLogger.getLogPath()}`);

                const reportData = {
                    files: resultsArray.map((v: Record<string, unknown>) => ({
                        fileName: v.vehicle,
                        vehicleName: v.vehicle,
                        vehicleId: v.vehicle,
                        date: new Date().toISOString().split('T')[0],
                        sessionsCreated: (v.savedSessions as number) || 0,
                        sessionsOmitted: (v.skippedSessions as number) || 0,
                        sessionDetails: ((v.sessionDetails as Array<Record<string, unknown>>) || []).map(s => ({
                            sessionNumber: s.sessionNumber || 0,
                            sessionId: s.sessionId,
                            startTime: s.startTime || '',
                            endTime: s.endTime || '',
                            measurements: s.measurements || 0,
                            status: s.status || 'saved',
                            reason: s.reason || '',
                            eventsGenerated: s.eventsGenerated || 0,
                            segmentsGenerated: s.segmentsGenerated || 0,
                            events: s.events || [],
                        })),
                    })),
                    summary: {
                        totalFiles: totalArchivosLeidos,
                        totalSessionsCreated: totalSesionesCreadas,
                        totalSessionsOmitted: 0,
                        totalMeasurements: resultsArray.reduce(
                            (sum, v) =>
                                sum +
                                ((v.sessionDetails as Array<{ measurements?: number }>)?.reduce(
                                    (s, d) => s + (d.measurements || 0),
                                    0
                                ) || 0),
                            0
                        ),
                        totalEvents: resultsArray.reduce(
                            (sum, v) =>
                                sum +
                                ((v.sessionDetails as Array<{ eventsGenerated?: number }>)?.reduce(
                                    (s, d) => s + (d.eventsGenerated || 0),
                                    0
                                ) || 0),
                            0
                        ),
                        totalSegments: resultsArray.reduce(
                            (sum, v) =>
                                sum +
                                ((v.sessionDetails as Array<{ segmentsGenerated?: number }>)?.reduce(
                                    (s, d) => s + (d.segmentsGenerated || 0),
                                    0
                                ) || 0),
                            0
                        ),
                        totalGeofenceEvents: 0,
                        totalRouteDistance: 0,
                        totalSpeedViolations: 0,
                        totalGpsPoints: 0,
                        totalStabilityMeasurements: 0,
                    },
                };

                await prisma.processingReport.update({
                    where: { id: reportId },
                    data: {
                        status: 'COMPLETED',
                        totalFiles: totalArchivosLeidos,
                        totalSessions: totalSesionesCreadas,
                        totalOmitted: 0,
                        endTime: new Date(),
                        duration,
                        reportData: reportData as object,
                        updatedAt: new Date(),
                    },
                });

                logger.info(`Reporte ${reportId} actualizado con estado COMPLETED`);
            } catch (error: unknown) {
                const errMsg = error instanceof Error ? error.message : String(error);
                logger.error('Error en procesamiento en segundo plano:', error);

                try {
                    await prisma.processingReport.update({
                        where: { id: reportId },
                        data: {
                            status: 'FAILED',
                            errorMessage: errMsg,
                            endTime: new Date(),
                            duration: Math.floor((Date.now() - startTime) / 1000),
                            updatedAt: new Date(),
                        },
                    });
                } catch (updateError) {
                    logger.error('Error actualizando reporte con estado FAILED:', updateError);
                }
            }
        })();
    } catch (error) {
        logger.error('Error iniciando procesamiento automático:', error);
        res.status(500).json({
            success: false,
            error: 'Error iniciando procesamiento automático',
            details: error instanceof Error ? error.message : String(error),
        });
    }
});

/**
 * POST /api/admin/regenerate-all-events
 * Regenera eventos vía UploadPostProcessor para todas las sesiones (uso admin/scripts).
 */
const regenerateHandler: RequestHandler = async (
    req: ExpressRequest,
    res: ExpressResponse,
    _next: NextFunction
): Promise<void> => {
    try {
        const bodyParsed = uploadLegacyEmptyJsonBodySchema.safeParse(req.body ?? {});
        if (!bodyParsed.success) {
            sendUploadLegacyError(
                res,
                400,
                UPLOAD_LEGACY_ERROR_CODES.INVALID_BODY,
                'Cuerpo de la petición no válido',
                { issues: bodyParsed.error.flatten() }
            );
            return;
        }

        const organizationId = req.orgId;
        if (!organizationId) {
            sendUploadLegacyError(
                res,
                400,
                UPLOAD_LEGACY_ERROR_CODES.INVALID_BODY,
                'organizationId requerido'
            );
            return;
        }

        const forceAll = req.body?.force === true;
        logger.info('Iniciando regeneración de eventos para organización (uploadOps)', { organizationId, forceAll });

        if (forceAll) {
            const deleteResult = await prisma.$executeRaw`
                DELETE FROM stability_events
                WHERE session_id IN (
                    SELECT id FROM "Session" WHERE "organizationId" = ${organizationId}
                )`;
            logger.info(`Eventos eliminados (force=true): ${deleteResult}`, { organizationId });
        }

        // Only process sessions that don't have stability events yet (incremental)
        const sessions = forceAll
            ? await prisma.session.findMany({
                where: { organizationId },
                select: { id: true },
                orderBy: { startTime: 'asc' },
            })
            : await prisma.$queryRaw<Array<{ id: string }>>`
                SELECT s.id FROM "Session" s
                LEFT JOIN stability_events se ON se.session_id = s.id
                WHERE s."organizationId" = ${organizationId}
                GROUP BY s.id
                HAVING COUNT(se.id) = 0
                ORDER BY s."startTime" ASC
            `;

        if (sessions.length === 0) {
            logger.info('Todas las sesiones ya tienen eventos generados');
            res.json({ success: true, data: { totalSessions: 0, eventsGenerated: 0, segmentsGenerated: 0, duration: 0, errors: [], message: 'All sessions already have events' } });
            return;
        }

        logger.info(`Regenerando eventos para ${sessions.length} sesiones (${forceAll ? 'force' : 'incremental'})...`);

        // Process in batches to prevent OOM
        const BATCH_SIZE = 50;
        const { UploadPostProcessor } = await import('../services/upload/UploadPostProcessor');
        const sessionIds = sessions.map(s => s.id);
        let totalEvents = 0;
        let totalSegments = 0;
        let totalErrors: unknown[] = [];
        const batchCount = Math.ceil(sessionIds.length / BATCH_SIZE);

        for (let b = 0; b < batchCount; b++) {
            const batch = sessionIds.slice(b * BATCH_SIZE, (b + 1) * BATCH_SIZE);
            logger.info(`Procesando batch ${b + 1}/${batchCount} (${batch.length} sesiones)`);

            const result = await UploadPostProcessor.process(batch);
            totalEvents += result.eventsGenerated;
            totalSegments += result.segmentsGenerated;
            totalErrors = totalErrors.concat(result.errors);

            logger.info(`Batch ${b + 1}/${batchCount} completado: ${result.eventsGenerated} eventos, ${result.errors.length} errores`);

            // GC hint between batches
            if (global.gc) global.gc();
        }

        const duration = Date.now() - Date.now(); // duration tracked per batch
        logger.info('Regeneración completada', {
            totalSessions: sessions.length,
            batches: batchCount,
            eventsGenerated: totalEvents,
            segmentsGenerated: totalSegments,
            errors: totalErrors.length,
        });

        res.json({
            success: true,
            data: {
                totalSessions: sessions.length,
                batches: batchCount,
                eventsGenerated: totalEvents,
                segmentsGenerated: totalSegments,
                duration,
                errors: totalErrors,
            },
        });
    } catch (error: unknown) {
        logger.error('Error regenerando eventos:', error);
        const errMsg = error instanceof Error ? error.message : String(error);
        res.status(500).json({
            success: false,
            error: 'Error regenerando eventos',
            details: errMsg,
        });
    }
};

router.post('/regenerate-all-events', regenerateHandler);

export default router;
