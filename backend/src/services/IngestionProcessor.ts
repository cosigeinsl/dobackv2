import { Prisma } from '@prisma/client';
import * as crypto from 'crypto';
import * as fs from 'fs';
import { config } from '../config/env';
import { prisma } from '../utils/db';
import { logger } from '../utils/logger';
import { isRegenerationInProgress } from '../utils/regenerationLock';
import { IngestionHistoryService } from './IngestionHistoryService';
import { parseGPSRobust } from './parsers/RobustGPSParser';
import { UnifiedFileProcessorV2 } from './upload/UnifiedFileProcessorV2';
import { UPLOAD_CONFIG } from './upload/UploadConfig';
import { SessionDetail } from './upload/types/ProcessingResult';
import {
    parseFileName,
    validateFile,
    formatParsedDate
} from './IngestionFileUtils';

interface ProcessResult {
    jobsProcessed: number;
    jobsCompleted: number;
    jobsFailed: number;
    sessionIds: string[];
    errors: string[];
    vehicleSummary?: VehicleProcessingSummary[];
}

interface VehicleProcessingSummary {
    vehicleId: string;
    vehicleName?: string;
    organizationId?: string;
    date: string; // YYYYMMDD
    filesProcessed: number;
    sessionsCreated: number;
    sessionsRejected: number;
    sessionsOmitted: number;
    sessionsFailed: number;
    sessionIds: string[];
    errors: string[];
}

type ProblemDetail = { archivo: string; error: string; tipo?: string; descripcion?: string };

/**
 * Obtiene o crea un vehículo — signature compatible con IngestionService.getOrCreateVehicle
 * Se pasa como parámetro para evitar acoplamiento directo con IngestionService.
 */
type GetOrCreateVehicleFn = (identifier: string, organizationId: string) => Promise<{ id: string; name?: string } | null>;

/**
 * Records a minimal ProcessingEvent + PipelineStep for jobs that fail or complete
 * BEFORE reaching UnifiedFileProcessorV2 (early-return paths).
 * This ensures the audit trail exists even for rejected/skipped files.
 */
async function recordEarlyPipelineEvent(
    jobs: Array<{ id: string; fileName: string; fileType: string; organizationId: string; vehicleId?: string | null }>,
    phase: string,
    status: 'COMPLETED' | 'FAILED' | 'SKIPPED',
    reason: string
): Promise<void> {
    for (const job of jobs) {
        try {
            if (!job.vehicleId) continue;
            const eventId = `proc_early_${Date.now()}_${crypto.randomUUID().replace(/-/g, '').substring(0, 6)}`;
            await prisma.processingEvent.create({
                data: {
                    id: eventId,
                    fileName: job.fileName,
                    filePath: `ingestion://${job.organizationId}/${job.fileName}`,
                    fileType: job.fileType as 'GPS' | 'ESTABILIDAD' | 'ROTATIVO',
                    status,
                    errorMessage: status === 'FAILED' ? reason : null,
                    metadata: { earlyReturn: true, phase, reason } as Prisma.InputJsonValue,
                    timestamp: new Date(),
                    updatedAt: new Date(),
                    Vehicle: { connect: { id: job.vehicleId } },
                    Organization: { connect: { id: job.organizationId } },
                    IngestionJob: { connect: { id: job.id } },
                    PipelineStep: {
                        create: {
                            phase,
                            status,
                            durationMs: 0,
                            errorMessage: status === 'FAILED' ? reason : null,
                            startedAt: new Date(),
                            completedAt: new Date()
                        }
                    }
                }
            });
        } catch (err) {
            logger.warn('recordEarlyPipelineEvent failed (non-blocking)', {
                jobId: job.id,
                error: err instanceof Error ? err.message : String(err)
            });
        }
    }
}

/**
 * Procesa jobs PENDING.
 * Agrupa archivos por vehículo y fecha para procesarlos juntos.
 */
export async function processPendingJobs(
    processor: UnifiedFileProcessorV2,
    getOrCreateVehicle: GetOrCreateVehicleFn,
    dataFolder: string,
    limit?: number,
    concurrency: number = 1,
    organizationId?: string
): Promise<ProcessResult> {
    const hasLimit = limit !== undefined && limit !== null && limit > 0;
    const effectiveConcurrency = Math.min(Math.max(1, Math.floor(concurrency)), 8);

    const stackTrace = new Error().stack;
    logger.info('🚀 INICIANDO processPendingJobs', {
        limitReceived: limit,
        limitType: typeof limit,
        limitIsUndefined: limit === undefined,
        limitIsNull: limit === null,
        limitValue: limit !== undefined && limit !== null ? limit : 'NO HAY LÍMITE',
        stackTrace: stackTrace?.split('\n').slice(0, 10)
    });

    const detailedLogs: string[] = [];
    const addLog = (message: string, data?: unknown) => {
        const timestamp = new Date().toISOString();
        if (data) {
            detailedLogs.push(`[${timestamp}] ${message} ${JSON.stringify(data, null, 2)}`);
        } else {
            detailedLogs.push(`[${timestamp}] ${message}`);
        }
    };

    addLog('🚀 INICIANDO processPendingJobs', {
        limitReceived: limit,
        limitType: typeof limit,
        limitIsUndefined: limit === undefined,
        limitIsNull: limit === null,
        limitValue: limit !== undefined && limit !== null ? limit : 'NO HAY LÍMITE'
    });

    const result: ProcessResult = {
        jobsProcessed: 0,
        jobsCompleted: 0,
        jobsFailed: 0,
        sessionIds: [],
        errors: []
    };

    try {
        // T4-01 FIX: soportar filtro por organización para aislar memoria y scoping.
        // Sin filtro mantiene el comportamiento legacy (cross-org). Con filtro solo carga
        // los jobs de esa org, lo que permite al caller iterar per-org en vez de cargar todo.
        const pendingJobs = await prisma.ingestionJob.findMany({
            where: {
                status: 'PENDING',
                ...(organizationId ? { organizationId } : {})
            },
            orderBy: [
                { priority: 'desc' },
                { detectedAt: 'asc' }
            ],
            include: {
                Organization: true,
                Vehicle: true
            }
        });

        logger.info(`📊 Total de jobs pendientes encontrados: ${pendingJobs.length} (TODOS los disponibles)`);
        addLog(`📊 Total de jobs pendientes encontrados: ${pendingJobs.length} (TODOS los disponibles)`);

        if (hasLimit) {
            logger.warn(`⚠️⚠️⚠️ LÍMITE ACTIVO: Se procesarán máximo ${limit} grupos ⚠️⚠️⚠️`);
            addLog(`⚠️⚠️⚠️ LÍMITE ACTIVO: Se procesarán máximo ${limit} grupos ⚠️⚠️⚠️`);
        } else {
            logger.info(`✅✅✅ SIN LÍMITE: Se procesarán TODOS los grupos encontrados ✅✅✅`);
            addLog(`✅✅✅ SIN LÍMITE: Se procesarán TODOS los grupos encontrados ✅✅✅`);
        }

        const jobsWithParsed = (pendingJobs.map(job => {
            const parsed = parseFileName(job.fileName);
            return { job, parsed };
        }).filter(item => {
            if (!item.parsed) {
                const hasSequencePattern = /^(GPS|ESTABILIDAD|ROTATIVO)_(DOBACK\d+)_(\d{8})_\d+\.txt$/i.test(item.job.fileName);
                if (!hasSequencePattern) {
                    logger.warn(`No se pudo parsear nombre de archivo: ${item.job.fileName}`);
                }
                return false;
            }
            return true;
        }) as Array<{ job: typeof pendingJobs[0]; parsed: NonNullable<ReturnType<typeof parseFileName>> }>);

        const groupedJobs = new Map<string, Array<{ job: typeof pendingJobs[0]; parsed: NonNullable<ReturnType<typeof parseFileName>> }>>();

        for (const { job, parsed } of jobsWithParsed) {
            const groupKey = `${job.organizationId}_${parsed.vehicleId}_${parsed.date}`;
            if (!groupedJobs.has(groupKey)) {
                groupedJobs.set(groupKey, []);
            }
            groupedJobs.get(groupKey)!.push({ job, parsed });
        }

        logger.info(`📦 Agrupados en ${groupedJobs.size} grupos (vehículo + fecha)`, {
            concurrency: effectiveConcurrency,
            parallel: effectiveConcurrency > 1
        });
        addLog(`📦 Agrupados en ${groupedJobs.size} grupos (vehículo + fecha)`, {
            concurrency: effectiveConcurrency,
            parallel: effectiveConcurrency > 1
        });

        logger.info('🔍 VERIFICANDO LÍMITE', {
            limit,
            limitType: typeof limit,
            isUndefined: limit === undefined,
            isNull: limit === null,
            isGreaterThanZero: limit !== undefined && limit !== null ? limit > 0 : false,
            hasLimit
        });

        let gruposRaw: Array<[string, Array<{ job: (typeof pendingJobs)[0]; parsed: NonNullable<ReturnType<typeof parseFileName>> }>]>;
        if (hasLimit) {
            gruposRaw = Array.from(groupedJobs.entries()).slice(0, limit);
            logger.warn(`⚠️⚠️⚠️ LÍMITE APLICADO: ${gruposRaw.length} de ${groupedJobs.size} grupos (límite: ${limit}) ⚠️⚠️⚠️`);
        } else {
            gruposRaw = Array.from(groupedJobs.entries());
            logger.info(`✅✅✅ SIN LÍMITE: ${gruposRaw.length} grupos encontrados ✅✅✅`);
        }

        const gruposExcluidosRegeneracion: string[] = [];
        let gruposAProcesar: typeof gruposRaw = gruposRaw.filter(([, jobsWP]) => {
            const orgId = jobsWP[0].job.organizationId;
            if (isRegenerationInProgress(orgId)) {
                gruposExcluidosRegeneracion.push(orgId);
                return false;
            }
            return true;
        });
        if (gruposExcluidosRegeneracion.length > 0) {
            const orgsUnicas = [...new Set(gruposExcluidosRegeneracion)];
            logger.info(`⏸️ Omitiendo ${gruposExcluidosRegeneracion.length} grupos: regeneración en curso para org(s) ${orgsUnicas.join(', ')}`);
            addLog(`⏸️ Grupos omitidos por regeneración activa`, { count: gruposExcluidosRegeneracion.length, orgIds: orgsUnicas });
        }

        const adminUsersCache = new Map<string, string>();
        const vehicleSummaryMap = new Map<string, VehicleProcessingSummary>();

        type GroupCollector = {
            result: ProcessResult;
            addLog: (msg: string, data?: unknown) => void;
            logs: string[];
            vehicleSummaryMap: Map<string, VehicleProcessingSummary>;
            completed: number;
            failed: number;
        };
        const createCollector = (): GroupCollector => {
            const logs: string[] = [];
            return {
                result: { jobsProcessed: 0, jobsCompleted: 0, jobsFailed: 0, sessionIds: [], errors: [] },
                logs,
                addLog: (msg: string, data?: unknown) => {
                    const timestamp = new Date().toISOString();
                    logs.push(data ? `[${timestamp}] ${msg} ${JSON.stringify(data, null, 2)}` : `[${timestamp}] ${msg}`);
                },
                vehicleSummaryMap: new Map(),
                completed: 0,
                failed: 0
            };
        };

        const mainCollector = createCollector();
        mainCollector.result = result;
        mainCollector.addLog = addLog;
        mainCollector.logs = detailedLogs;
        mainCollector.vehicleSummaryMap = vehicleSummaryMap;

        const processGroup = async (
            groupKey: string,
            jobsWP: Array<{ job: (typeof pendingJobs)[0]; parsed: NonNullable<ReturnType<typeof parseFileName>> }>,
            processorInstance: UnifiedFileProcessorV2,
            collector: GroupCollector
        ) => {
            let jobsToProcess: typeof jobsWP[0]['job'][] = [];
            let jobsWithoutCAN: typeof jobsWP = [];
            let firstJob: typeof jobsWP[0]['job'] | null = null;
            let parsed: ReturnType<typeof parseFileName> | null = null;
            let vehicleId = '';
            let dateFormatted = '';
            let fileTypes = new Set<string>();

            try {
                if (jobsWP.length === 0) return;

                const jobs = jobsWP.map(item => item.job);
                firstJob = jobs[0];
                parsed = jobsWP[0].parsed;

                if (!parsed) {
                    logger.warn(`No se pudo parsear archivo en grupo ${groupKey}`);
                    return;
                }

                vehicleId = parsed.vehicleId;
                dateFormatted = formatParsedDate(parsed.date);

                const canJobs = jobsWP.filter(item => item.parsed.type === 'CAN');
                if (canJobs.length > 0) {
                    const canJobIds = canJobs.map(item => item.job.id);
                    try {
                        await prisma.ingestionJob.updateMany({
                            where: { id: { in: canJobIds } },
                            data: {
                                status: 'COMPLETED',
                                completedAt: new Date(),
                                errorDetails: { skippedReason: 'CAN_FILE', updatedAt: new Date().toISOString() } as object
                            }
                        });
                        logger.debug(`Marcados ${canJobs.length} jobs CAN como COMPLETED (ignorados)`);
                        await recordEarlyPipelineEvent(
                            canJobs.map(item => item.job),
                            'ingestion.filter',
                            'SKIPPED',
                            'CAN files are not processed'
                        );
                    } catch (err) {
                        logger.debug(`Error actualizando jobs CAN: ${err instanceof Error ? err.message : 'Error desconocido'}`);
                    }
                }

                jobsWithoutCAN = jobsWP.filter(item => item.parsed.type !== 'CAN');

                if (jobsWithoutCAN.length === 0) {
                    logger.debug(`Grupo ${groupKey} ignorado: solo contenía archivos CAN`);
                    return;
                }

                jobsToProcess = jobsWithoutCAN.map(item => item.job);

                const activeFileTypes = new Set(jobsWithoutCAN.map(item => item.parsed.type).filter(Boolean));

                const hasEstabilidad = activeFileTypes.has('ESTABILIDAD');
                const hasGPS = activeFileTypes.has('GPS');
                const hasRotativo = activeFileTypes.has('ROTATIVO');
                // ROTATIVO es opcional — solo GPS + ESTABILIDAD son obligatorios
                const hasAllRequired = hasGPS && hasEstabilidad;

                if (!hasAllRequired) {
                    const missing: string[] = [];
                    if (!hasGPS) missing.push('GPS');
                    if (!hasEstabilidad) missing.push('ESTABILIDAD');

                    logger.warn(`❌ [${vehicleId}] [${dateFormatted}] SESIÓN RECHAZADA - Faltan archivos obligatorios: ${missing.join(', ')}. Esperando archivos completos...`, {
                        vehicleId,
                        date: dateFormatted,
                        groupKey,
                        filesInGroup: jobsWithoutCAN.map(item => item.job.fileName),
                        missingTypes: missing,
                        hasRotativo,
                        hasGPS,
                        hasEstabilidad,
                        hasCAN: false
                    });
                    collector.addLog(`❌ [${vehicleId}] [${dateFormatted}] SESIÓN RECHAZADA - Faltan archivos obligatorios: ${missing.join(', ')}`, {
                        filesInGroup: jobsWithoutCAN.map(item => item.job.fileName),
                        missingTypes: missing,
                        reason: 'Archivos obligatorios faltantes'
                    });

                    collector.result.errors.push(`[${vehicleId}] [${dateFormatted}] Sesión rechazada por archivos faltantes: ${missing.join(', ')}`);
                    collector.failed++;

                    const jobIds = jobsWithoutCAN.map((item) => item.job.id);
                    await prisma.ingestionJob.updateMany({
                        where: { id: { in: jobIds } },
                        data: {
                            errorDetails: {
                                blockedReason: 'INCOMPLETE_GROUP',
                                missingTypes: missing,
                                updatedAt: new Date().toISOString()
                            } as object,
                            updatedAt: new Date()
                        }
                    });

                    return;
                }

                logger.info(`✅ [${vehicleId}] [${dateFormatted}] Grupo completo y válido. Procesando ${jobsToProcess.length} archivos...`, {
                    vehicleId,
                    date: dateFormatted,
                    files: jobsToProcess.map(j => j.fileName),
                    hasRotativo,
                    hasGPS,
                    hasEstabilidad,
                    hasCAN: false
                });
                collector.addLog(`✅ [${vehicleId}] [${dateFormatted}] Grupo completo y válido. Procesando ${jobsToProcess.length} archivos`, {
                    files: jobsToProcess.map(j => j.fileName),
                    fileTypes: Array.from(fileTypes)
                });

                await IngestionHistoryService.logProcessOperation(
                    firstJob.organizationId,
                    vehicleId,
                    new Date(`${dateFormatted}T00:00:00.000Z`),
                    jobsToProcess.map(job => ({
                        fileName: job.fileName,
                        filePath: job.filePath,
                        type: jobsWithoutCAN.find(item => item.job.id === job.id)?.parsed.type || 'UNKNOWN',
                        size: (job as { fileSize?: number }).fileSize ?? 0
                    })),
                    [],
                    [],
                    0,
                    'PROCESSING'
                );

                await prisma.ingestionJob.updateMany({
                    where: {
                        id: { in: jobsToProcess.map(j => j.id) }
                    },
                    data: {
                        status: 'PROCESSING',
                        startedAt: new Date(),
                        processedBy: 'IngestionService.processPendingJobs'
                    }
                });

                // Ensure FileState exists for every job entering processing
                for (const job of jobsToProcess) {
                    try {
                        const stats = fs.statSync(job.filePath);
                        await prisma.fileState.upsert({
                            where: {
                                fileHash_organizationId: {
                                    fileHash: job.fileHash,
                                    organizationId: job.organizationId
                                }
                            },
                            create: {
                                fileName: job.fileName,
                                filePath: job.filePath,
                                fileHash: job.fileHash,
                                fileSize: stats.size,
                                vehicleId: job.vehicleId ?? '',
                                organizationId: job.organizationId,
                                fileType: job.fileType,
                                processingStatus: 'PROCESSING',
                                processingErrors: [],
                                updatedAt: new Date()
                            },
                            update: {
                                processingStatus: 'PROCESSING',
                                filePath: job.filePath,
                                updatedAt: new Date()
                            }
                        });
                    } catch (fsErr) {
                        logger.warn('FileState upsert failed (non-blocking)', {
                            fileName: job.fileName,
                            error: fsErr instanceof Error ? fsErr.message : String(fsErr)
                        });
                    }
                }

                collector.result.jobsProcessed += jobsToProcess.length;

                for (const job of jobsToProcess) {
                    const validation = await validateFile(job.filePath);
                    if (!validation.valid) {
                        throw new Error(`Archivo inválido ${job.fileName}: ${validation.error}`);
                    }
                }

                const vehicle = await getOrCreateVehicle(
                    parsed.vehicleId,
                    firstJob.organizationId
                );
                if (!vehicle) throw new Error(`No se pudo obtener/crear vehículo para ${parsed.vehicleId}`);

                // T4-05 FIX: usar startTime (cuándo ocurrió) en lugar de createdAt (cuándo se insertó)
                // Evita que archivos tardíos se considerarán "nuevos" si se ingieren en otro día
                const existingSessionsAll = await prisma.session.findMany({
                    where: {
                        vehicleId: vehicle.id,
                        startTime: {
                            gte: new Date(`${dateFormatted}T00:00:00.000Z`),
                            lt: new Date(`${dateFormatted}T23:59:59.999Z`)
                        }
                    },
                    select: {
                        id: true,
                        createdAt: true,
                        type: true,
                        trainingRouteId: true,
                        trainingStatus: true,
                        organizationId: true,
                        startTime: true,
                        endTime: true,
                        vehicleId: true
                    }
                });

                const existingTrainingSessions = existingSessionsAll.filter(
                    (s) =>
                        s.type === 'TRAINING' &&
                        s.trainingStatus &&
                        ['RUNNING', 'FINISHED', 'ERROR'].includes(s.trainingStatus) &&
                        s.trainingStatus !== 'INVALIDATED' &&
                        s.trainingStatus !== 'PROCESSED'
                );

                let gpsIgnitionStart: Date | null = null;
                let gpsIgnitionEnd: Date | null = null;
                const gpsJob = jobsWithoutCAN.find((item) => item.parsed.type === 'GPS');
                if (gpsJob) {
                    try {
                        const gpsBuffer = fs.readFileSync(gpsJob.job.filePath);
                        const baseDate = new Date(`${dateFormatted}T12:00:00.000Z`);
                        const gpsResult = parseGPSRobust(gpsBuffer, baseDate);
                        const puntos = gpsResult?.puntos ?? [];
                        if (puntos.length > 0) {
                            gpsIgnitionStart = puntos[0].timestamp;
                            gpsIgnitionEnd = puntos[puntos.length - 1].timestamp;
                        }
                    } catch (err: unknown) {
                        logger.warn('Training: no se pudo extraer ignition window del GPS', {
                            err: (err as Error)?.message,
                            filePath: gpsJob.job.filePath
                        });
                    }
                }

                const toleranceMs = config.training.timeToleranceMinutes * 60 * 1000;
                const existingTrainingSession =
                    existingTrainingSessions.find((s) => {
                        if (!s.startTime || !gpsIgnitionStart) return true;
                        return Math.abs(s.startTime.getTime() - gpsIgnitionStart.getTime()) <= toleranceMs;
                    }) ?? existingTrainingSessions[0] ?? null;
                const existingSessionAny = existingSessionsAll[0] ?? null;
                const isTrainingSession = existingTrainingSession != null;

                if (isTrainingSession && existingTrainingSession!.startTime && gpsIgnitionStart) {
                    const matchDeltaSeconds = Math.abs(
                        (existingTrainingSession!.startTime.getTime() - gpsIgnitionStart.getTime()) / 1000
                    );
                    if (matchDeltaSeconds > 60) {
                        logger.warn('Training session match: clock drift detected', {
                            sessionId: existingTrainingSession!.id,
                            vehicleId,
                            date: dateFormatted,
                            matchDeltaSeconds: Math.round(matchDeltaSeconds),
                            sessionStart: existingTrainingSession!.startTime.toISOString(),
                            gpsIgnitionStart: gpsIgnitionStart.toISOString(),
                        });
                    }
                }

                if (isTrainingSession) {
                    const jobOrgId = firstJob.organizationId;
                    if (existingTrainingSession!.organizationId !== jobOrgId) {
                        logger.error('Org mismatch on training session', { sessionId: existingTrainingSession!.id });
                        await prisma.ingestionJob.updateMany({
                            where: { id: { in: jobsToProcess.map((j) => j.id) } },
                            data: {
                                status: 'COMPLETED',
                                completedAt: new Date(),
                                sessionIds: [existingTrainingSession!.id],
                                updatedAt: new Date(),
                                errorDetails: {
                                    completedReason: 'TRAINING_MERGED',
                                    existingTrainingSessionId: existingTrainingSession!.id,
                                    processingNote: 'Org mismatch; marcado COMPLETED con sessionIds',
                                    updatedAt: new Date().toISOString()
                                } as object
                            }
                        });
                        await IngestionHistoryService.logError(
                            jobOrgId,
                            vehicleId,
                            new Date(`${dateFormatted}T00:00:00.000Z`),
                            'PROCESS',
                            new Error('Training session org mismatch'),
                            { sessionId: existingTrainingSession!.id }
                        );
                        return;
                    }

                    const { alreadyHasMetrics } = await prisma.$transaction(async (tx) => {
                        const [stabilityCount, speedCount, gpsCount] = await Promise.all([
                            tx.stability_events.count({ where: { session_id: existingTrainingSession!.id } }),
                            tx.speedViolation.count({ where: { sessionId: existingTrainingSession!.id } }),
                            tx.gpsMeasurement.count({ where: { sessionId: existingTrainingSession!.id } })
                        ]);
                        const hasMetrics = stabilityCount > 0 || speedCount > 0 || gpsCount > 0;

                        if (hasMetrics && existingTrainingSession!.trainingStatus === 'FINISHED') {
                            const r = await tx.session.updateMany({
                                where: {
                                    id: existingTrainingSession!.id,
                                    type: 'TRAINING',
                                    trainingRouteId: { not: null },
                                    trainingStatus: 'FINISHED'
                                },
                                data: { trainingStatus: 'PROCESSED' }
                            });
                            if (r.count === 1) {
                                await tx.trainingAuditLog.create({
                                    data: {
                                        id: crypto.randomUUID(),
                                        action: 'SESSION_PROCESSED',
                                        actorTrainingUserId: null,
                                        sessionId: existingTrainingSession!.id,
                                        metadata: { reason: 'canary_skip' } as object,
                                        organizationId: existingTrainingSession!.organizationId
                                    }
                                });
                            }
                        }
                        return { alreadyHasMetrics: hasMetrics };
                    });

                    if (alreadyHasMetrics) {
                        logger.warn('Training session already has metrics, skipping UploadPostProcessor', {
                            sessionId: existingTrainingSession!.id
                        });
                        await prisma.ingestionJob.updateMany({
                            where: { id: { in: jobsToProcess.map((j) => j.id) } },
                            data: {
                                status: 'COMPLETED',
                                completedAt: new Date(),
                                sessionIds: [existingTrainingSession!.id],
                                updatedAt: new Date(),
                                errorDetails: {
                                    completedReason: 'TRAINING_MERGED',
                                    existingTrainingSessionId: existingTrainingSession!.id,
                                    processingNote: 'Sesión ya tenía métricas; heredó sessionIds',
                                    updatedAt: new Date().toISOString()
                                } as object
                            }
                        });
                        await IngestionHistoryService.logProcessOperation(
                            jobOrgId,
                            vehicleId,
                            new Date(`${dateFormatted}T00:00:00.000Z`),
                            jobsToProcess.map((j) => ({
                                fileName: (j as { fileName?: string }).fileName ?? j.filePath?.split(/[/\\]/).pop(),
                                filePath: (j as { filePath?: string }).filePath,
                                type: (j as { type?: string }).type ?? 'UNKNOWN',
                                size: (j as { fileSize?: number }).fileSize ?? 0
                            })),
                            [existingTrainingSession!.id],
                            [],
                            0,
                            'COMPLETED'
                        );
                        return;
                    }

                    const archivosSubida = jobsToProcess.map((job) => {
                        const fileBuffer = fs.readFileSync(job.filePath);
                        return { nombre: job.fileName, buffer: fileBuffer };
                    });

                    let trainingAdminUserId = adminUsersCache.get(firstJob.organizationId);
                    if (!trainingAdminUserId) {
                        const adminUser = await prisma.user.findFirst({
                            where: { organizationId: firstJob.organizationId, role: 'ADMIN' },
                            select: { id: true }
                        });
                        if (!adminUser) throw new Error('No se encontró usuario ADMIN');
                        trainingAdminUserId = adminUser.id;
                        adminUsersCache.set(firstJob.organizationId, trainingAdminUserId);
                    }

                    try {
                        const processingResult = await processorInstance.procesarArchivos(
                            archivosSubida,
                            firstJob.organizationId,
                            trainingAdminUserId,
                            UPLOAD_CONFIG,
                            existingTrainingSession!.id,
                            firstJob.id
                        );
                        const { UploadPostProcessor } = await import('./upload/UploadPostProcessor');
                        const trainingSessionIds = processingResult.sessionIds?.length ? processingResult.sessionIds : [existingTrainingSession!.id];
                        const postProcessResult = await UploadPostProcessor.process(trainingSessionIds);

                        try {
                            const { processSessionsWithAdvancedViolations } = await import('./SpeedViolationPostProcessor');
                            await processSessionsWithAdvancedViolations(trainingSessionIds);
                        } catch (err) {
                            logger.error('SpeedViolation calculation failed for training sessions — violations will be missing', {
                                trainingSessionIds,
                                error: err instanceof Error ? err.message : String(err),
                            });
                        }
                        try {
                            const { AdvancedKPICalculationService } = await import('./AdvancedKPICalculationService');
                            const kpiService = new AdvancedKPICalculationService(prisma);
                            await kpiService.calculateAndStoreDailyKPIs(existingTrainingSession!.vehicleId, new Date(`${dateFormatted}T00:00:00.000Z`), firstJob.organizationId);
                        } catch (err) {
                            logger.error('KPI calculation failed for training session — KPIs will be missing', {
                                vehicleId: existingTrainingSession!.vehicleId,
                                date: dateFormatted,
                                error: err instanceof Error ? err.message : String(err),
                            });
                        }

                        if (existingTrainingSession!.trainingStatus === 'FINISHED') {
                            await prisma.$transaction(async (tx) => {
                                const r = await tx.session.updateMany({
                                    where: {
                                        id: existingTrainingSession!.id,
                                        type: 'TRAINING',
                                        trainingRouteId: { not: null },
                                        trainingStatus: 'FINISHED'
                                    },
                                    data: { trainingStatus: 'PROCESSED' }
                                });
                                if (r.count === 1) {
                                    await tx.trainingAuditLog.create({
                                        data: {
                                            id: crypto.randomUUID(),
                                            action: 'SESSION_PROCESSED',
                                            actorTrainingUserId: null,
                                            sessionId: existingTrainingSession!.id,
                                            metadata: { reason: 'pipeline_ok' } as object,
                                            organizationId: existingTrainingSession!.organizationId
                                        }
                                    });
                                }
                            });
                        }
                        const sessionIdToUse = existingTrainingSession!.id;

                        const [sessionAfterPost, gpsBounds] = await Promise.all([
                            prisma.session.findUnique({
                                where: { id: sessionIdToUse },
                                select: { matcheddistance: true, startTime: true }
                            }),
                            prisma.gpsMeasurement.aggregate({
                                where: { sessionId: sessionIdToUse },
                                _min: { timestamp: true },
                                _max: { timestamp: true }
                            })
                        ]);
                        const ignitionStart = gpsBounds._min.timestamp;
                        const ignitionEnd = gpsBounds._max.timestamp;
                        if (ignitionStart && ignitionEnd && sessionAfterPost?.startTime) {
                            const matchDeltaSeconds = Math.abs(
                                (ignitionStart.getTime() - sessionAfterPost.startTime.getTime()) / 1000
                            );
                            await prisma.session.update({
                                where: { id: sessionIdToUse },
                                data: {
                                    trainingMetadata: {
                                        ignitionStartTimestamp: ignitionStart.toISOString(),
                                        ignitionEndTimestamp: ignitionEnd.toISOString(),
                                        matchDeltaSeconds
                                    }
                                }
                            });
                        }
                        if (
                            sessionAfterPost?.matcheddistance != null &&
                            sessionAfterPost.matcheddistance < config.training.minDistanceMeters
                        ) {
                            const invR = await prisma.session.updateMany({
                                where: {
                                    id: sessionIdToUse,
                                    type: 'TRAINING',
                                    trainingRouteId: { not: null },
                                    trainingStatus: { in: ['RUNNING', 'FINISHED', 'PROCESSED'] }
                                },
                                data: {
                                    trainingStatus: 'INVALIDATED',
                                    trainingInvalidatedAt: new Date(),
                                    trainingInvalidatedById: null,
                                    trainingInvalidationReason: 'AUTO_SHORT_DISTANCE'
                                }
                            });
                            if (invR.count === 1) {
                                await prisma.trainingAuditLog.create({
                                    data: {
                                        id: crypto.randomUUID(),
                                        action: 'SESSION_AUTO_INVALIDATED',
                                        actorTrainingUserId: null,
                                        sessionId: sessionIdToUse,
                                        metadata: { reason: 'AUTO_SHORT_DISTANCE', distanceMeters: sessionAfterPost.matcheddistance } as object,
                                        organizationId: jobOrgId
                                    }
                                });
                            }
                        }
                        await prisma.ingestionJob.updateMany({
                            where: { id: { in: jobsToProcess.map((j) => j.id) } },
                            data: {
                                status: 'COMPLETED',
                                completedAt: new Date(),
                                sessionIds: [existingTrainingSession!.id],
                                updatedAt: new Date(),
                                errorDetails: {
                                    completedReason: 'TRAINING_MERGED',
                                    existingTrainingSessionId: existingTrainingSession!.id,
                                    updatedAt: new Date().toISOString()
                                } as object
                            }
                        });
                        await IngestionHistoryService.logProcessOperation(
                            jobOrgId,
                            vehicleId,
                            new Date(`${dateFormatted}T00:00:00.000Z`),
                            jobsToProcess.map((j) => ({
                                fileName: (j as { fileName?: string }).fileName ?? j.filePath?.split(/[/\\]/).pop(),
                                filePath: (j as { filePath?: string }).filePath,
                                type: (j as { type?: string }).type ?? 'UNKNOWN',
                                size: (j as { fileSize?: number }).fileSize ?? 0
                            })),
                            [existingTrainingSession!.id],
                            [],
                            postProcessResult.duration,
                            'COMPLETED'
                        );
                        return;
                    } catch (err) {
                        logger.error('UploadPostProcessor failed on training session', {
                            sessionId: existingTrainingSession!.id,
                            err: err instanceof Error ? err.message : String(err)
                        });
                        const r = await prisma.session.updateMany({
                            where: {
                                id: existingTrainingSession!.id,
                                type: 'TRAINING',
                                trainingRouteId: { not: null },
                                trainingStatus: { in: ['RUNNING', 'FINISHED', 'ERROR'] }
                            },
                            data: { trainingStatus: 'ERROR' }
                        });
                        if (r.count === 1) {
                            await prisma.trainingAuditLog.create({
                                data: {
                                    id: crypto.randomUUID(),
                                    action: 'SESSION_ERROR',
                                    actorTrainingUserId: null,
                                    sessionId: existingTrainingSession!.id,
                                    metadata: { reason: err instanceof Error ? err.message : String(err) } as object,
                                    organizationId: existingTrainingSession!.organizationId
                                }
                            });
                        }
                        await prisma.ingestionJob.updateMany({
                            where: { id: { in: jobsToProcess.map((j) => j.id) } },
                            data: {
                                status: 'COMPLETED',
                                completedAt: new Date(),
                                sessionIds: [existingTrainingSession!.id],
                                updatedAt: new Date(),
                                errorDetails: {
                                    completedReason: 'TRAINING_MERGED',
                                    existingTrainingSessionId: existingTrainingSession!.id,
                                    processingNote: 'Error en post-procesamiento; heredó sessionIds',
                                    updatedAt: new Date().toISOString()
                                } as object
                            }
                        });
                        await IngestionHistoryService.logError(
                            jobOrgId,
                            vehicleId,
                            new Date(`${dateFormatted}T00:00:00.000Z`),
                            'PROCESS',
                            err,
                            { sessionId: existingTrainingSession!.id }
                        );
                        return;
                    }
                }

                if (existingSessionAny) {
                    logger.warn(`🚫 [${vehicleId}] [${dateFormatted}] SESIÓN YA EXISTE - Rechazando archivos tardíos`, {
                        vehicleId,
                        date: dateFormatted,
                        existingSessionId: existingSessionAny.id,
                        existingSessionCreated: existingSessionAny.createdAt,
                        filesAttempted: jobsToProcess.map(j => j.fileName)
                    });
                    collector.addLog(`🚫 [${vehicleId}] [${dateFormatted}] SESIÓN YA EXISTE - Rechazando archivos tardíos`, {
                        existingSessionId: existingSessionAny.id,
                        filesAttempted: jobsToProcess.map(j => j.fileName)
                    });

                    await prisma.ingestionJob.updateMany({
                        where: {
                            id: { in: jobsToProcess.map(j => j.id) }
                        },
                        data: {
                            status: 'COMPLETED',
                            completedAt: new Date(),
                            sessionIds: [existingSessionAny.id],
                            errorDetails: {
                                completedReason: 'DUPLICATE_SESSION',
                                existingSessionId: existingSessionAny.id,
                                updatedAt: new Date().toISOString()
                            } as object,
                            updatedAt: new Date()
                        }
                    });

                    await recordEarlyPipelineEvent(
                        jobsToProcess,
                        'ingestion.dedup',
                        'SKIPPED',
                        `Duplicate session: ${existingSessionAny.id}`
                    );

                    await IngestionHistoryService.logError(
                        firstJob.organizationId,
                        vehicleId,
                        new Date(`${dateFormatted}T00:00:00.000Z`),
                        'PROCESS',
                        new Error(`Sesión ya existe: ${existingSessionAny.id}`),
                        {
                            reason: 'existing_session',
                            existingSessionId: existingSessionAny.id,
                            filesRejected: jobsToProcess.map(j => j.fileName)
                        }
                    );

                    collector.result.errors.push(`[${vehicleId}] [${dateFormatted}] Archivos tardíos rechazados - sesión ya existe: ${existingSessionAny.id}`);
                    return;
                }

                const isVehicleInTraining = (await prisma.trainingRoute.count({
                    where: { vehicleId: vehicle.id, organizationId: firstJob.organizationId },
                })) > 0;
                if (isVehicleInTraining) {
                    const adminUser = await prisma.user.findFirst({
                        where: { organizationId: firstJob.organizationId, role: 'ADMIN' },
                        select: { id: true }
                    });
                    if (!adminUser) throw new Error('No se encontró usuario ADMIN');
                    const dayStart = new Date(`${dateFormatted}T00:00:00.000Z`);
                    const unassignedSession = await prisma.session.create({
                        data: {
                            vehicleId: vehicle.id,
                            userId: adminUser.id,
                            organizationId: firstJob.organizationId,
                            startTime: gpsIgnitionStart ?? dayStart,
                            endTime: gpsIgnitionEnd ?? null,
                            sessionNumber: 1,
                            sequence: 1,
                            source: 'TRAINING_UNASSIGNED',
                            status: 'ACTIVE',
                            type: 'TRAINING',
                            trainingRouteId: null,
                            trainingStudentId: null,
                            trainingStatus: 'UNASSIGNED',
                            updatedAt: new Date()
                        }
                    });
                    await prisma.trainingAuditLog.create({
                        data: {
                            id: crypto.randomUUID(),
                            action: 'SESSION_UNASSIGNED',
                            actorTrainingUserId: null,
                            sessionId: unassignedSession.id,
                            metadata: { vehicleId: vehicle.id, date: dateFormatted } as object,
                            organizationId: firstJob.organizationId
                        }
                    });
                    try {
                        const archivosSubida = jobsToProcess.map((job) => {
                            const fileBuffer = fs.readFileSync(job.filePath);
                            return { nombre: job.fileName, buffer: fileBuffer };
                        });
                        const processingResult = await processorInstance.procesarArchivos(
                            archivosSubida,
                            firstJob.organizationId,
                            adminUser.id,
                            UPLOAD_CONFIG,
                            unassignedSession.id,
                            firstJob.id
                        );
                        const { UploadPostProcessor } = await import('./upload/UploadPostProcessor');
                        await UploadPostProcessor.process([unassignedSession.id]);

                        try {
                            const { processSessionsWithAdvancedViolations } = await import('./SpeedViolationPostProcessor');
                            await processSessionsWithAdvancedViolations([unassignedSession.id]);
                        } catch (err) {
                            logger.error('SpeedViolation calculation failed for unassigned session — violations will be missing', {
                                sessionId: unassignedSession.id,
                                error: err instanceof Error ? err.message : String(err),
                            });
                        }
                        try {
                            const { AdvancedKPICalculationService } = await import('./AdvancedKPICalculationService');
                            const kpiService = new AdvancedKPICalculationService(prisma);
                            await kpiService.calculateAndStoreDailyKPIs(vehicle.id, new Date(`${dateFormatted}T00:00:00.000Z`), firstJob.organizationId);
                        } catch (err) {
                            logger.error('KPI calculation failed for unassigned session — KPIs will be missing', {
                                vehicleId: vehicle.id,
                                date: dateFormatted,
                                error: err instanceof Error ? err.message : String(err),
                            });
                        }

                        await prisma.ingestionJob.updateMany({
                            where: { id: { in: jobsToProcess.map((j) => j.id) } },
                            data: {
                                status: 'COMPLETED',
                                completedAt: new Date(),
                                sessionIds: [unassignedSession.id],
                                updatedAt: new Date(),
                                errorDetails: {
                                    completedReason: 'PROCESSED_OK',
                                    processingNote: 'TRAINING unassigned procesado correctamente',
                                    updatedAt: new Date().toISOString()
                                } as object
                            }
                        });
                        await IngestionHistoryService.logProcessOperation(
                            firstJob.organizationId,
                            vehicleId,
                            new Date(`${dateFormatted}T00:00:00.000Z`),
                            jobsToProcess.map((j) => ({
                                fileName: (j as { fileName?: string }).fileName ?? j.filePath?.split(/[/\\]/).pop(),
                                filePath: (j as { filePath?: string }).filePath,
                                type: (j as { type?: string }).type ?? 'UNKNOWN',
                                size: (j as { fileSize?: number }).fileSize ?? 0
                            })),
                            [unassignedSession.id],
                            [],
                            0,
                            'COMPLETED'
                        );
                        return;
                    } catch (err) {
                        logger.error('UploadPostProcessor failed on UNASSIGNED training session', {
                            sessionId: unassignedSession.id,
                            err: err instanceof Error ? err.message : String(err)
                        });
                        await prisma.session.updateMany({
                            where: { id: unassignedSession.id },
                            data: { trainingStatus: 'ERROR' }
                        });
                        await IngestionHistoryService.logError(
                            firstJob.organizationId,
                            vehicleId,
                            new Date(`${dateFormatted}T00:00:00.000Z`),
                            'PROCESS',
                            err,
                            { sessionId: unassignedSession.id }
                        );
                        throw err;
                    }
                }

                await prisma.ingestionJob.updateMany({
                    where: {
                        id: { in: jobsToProcess.map(j => j.id) },
                        vehicleId: null
                    },
                    data: { vehicleId: vehicle.id }
                });

                const archivosSubida = jobsToProcess.map(job => {
                    const fileBuffer = fs.readFileSync(job.filePath);
                    return { nombre: job.fileName, buffer: fileBuffer };
                });

                logger.info(`📦 [${vehicleId}] [${dateFormatted}] Procesando ${archivosSubida.length} archivos...`, {
                    vehicleId,
                    date: dateFormatted,
                    files: archivosSubida.map(a => a.nombre)
                });
                collector.addLog(`📦 [${vehicleId}] [${dateFormatted}] Procesando ${archivosSubida.length} archivos`, {
                    files: archivosSubida.map(a => a.nombre)
                });

                let adminUserId = adminUsersCache.get(firstJob.organizationId);
                if (!adminUserId) {
                    const adminUser = await prisma.user.findFirst({
                        where: {
                            organizationId: firstJob.organizationId,
                            role: 'ADMIN'
                        },
                        select: { id: true }
                    });

                    if (!adminUser) {
                        throw new Error('No se encontró usuario ADMIN para la organización');
                    }
                    adminUserId = adminUser.id;
                    adminUsersCache.set(firstJob.organizationId, adminUserId);
                }

                const processingResult = await processorInstance.procesarArchivos(
                    archivosSubida,
                    firstJob.organizationId,
                    adminUserId,
                    UPLOAD_CONFIG,
                    undefined,
                    firstJob.id
                );

                collector.addLog(`📊 [${vehicleId}] [${dateFormatted}] Estadísticas de procesamiento:`, {
                    archivos_procesados: archivosSubida.length,
                    sesiones_creadas: processingResult.sesionesCreadas,
                    sesiones_rechazadas: processingResult.sesionesRechazadasPorFiltro,
                    estadisticas: processingResult.estadisticas,
                    metricas: processingResult.metrics,
                    problemas: processingResult.problemas?.length || 0,
                    warnings: processingResult.warnings?.length || 0,
                    errores_durante_procesamiento: processingResult.problemas?.filter((p) => (p as ProblemDetail).tipo === 'ERROR')?.length || 0
                });

                if (processingResult.sessionDetails && processingResult.sessionDetails.length > 0) {
                    for (const sessionDetail of processingResult.sessionDetails) {
                        collector.addLog(`  📋 Sesión ${sessionDetail.sessionNumber} (${sessionDetail.sessionId?.substring(0, 8)}...):`, {
                            estado: sessionDetail.status,
                            razon: sessionDetail.reason,
                            duracion: sessionDetail.durationFormatted,
                            mediciones_totales: sessionDetail.measurements,
                            gps: sessionDetail.gps ? {
                                archivo: sessionDetail.gps.fileName,
                                mediciones: sessionDetail.gps.measurements,
                                duracion: sessionDetail.gps.durationFormatted,
                                estadisticas_parsing: (sessionDetail.gps as { parsingStats?: unknown })?.parsingStats ?? null
                            } : null,
                            estabilidad: sessionDetail.estabilidad ? {
                                archivo: sessionDetail.estabilidad.fileName,
                                mediciones: sessionDetail.estabilidad.measurements,
                                duracion: sessionDetail.estabilidad.durationFormatted
                            } : null,
                            rotativo: sessionDetail.rotativo ? {
                                archivo: sessionDetail.rotativo.fileName,
                                mediciones: sessionDetail.rotativo.measurements,
                                duracion: sessionDetail.rotativo.durationFormatted
                            } : null,
                            gps_inferido: (sessionDetail as { gpsInferred?: boolean }).gpsInferred,
                            notas_inferencia: (sessionDetail as { gpsInferenceNotes?: string[] }).gpsInferenceNotes,
                            continuidad_aplicada: (sessionDetail as { continuityApplied?: boolean }).continuityApplied,
                            segundos_continuidad: (sessionDetail as { continuitySeconds?: number }).continuitySeconds,
                            notas_continuidad: (sessionDetail as { continuityNotes?: string[] }).continuityNotes
                        });
                    }
                }

                if ((processingResult.sesionesRechazadasPorFiltro ?? 0) > 0) {
                    const rejectedDetails = processingResult.problemas?.filter((p) => (p as ProblemDetail).tipo === 'RECHAZADA_FILTRO_AUTOMATICO') || [];

                    let rejectedSessionsFromDetails: SessionDetail[] = [];
                    if (rejectedDetails.length === 0 && processingResult.sessionDetails) {
                        rejectedSessionsFromDetails = processingResult.sessionDetails.filter((s) =>
                            s.status === 'OMITIDA' || !s.sessionId || s.reason?.includes('Filtro automático')
                        );
                    }

                    const totalRejected = rejectedDetails.length > 0 ? rejectedDetails.length : processingResult.sesionesRechazadasPorFiltro;

                    collector.addLog(`  ⚠️ Sesiones rechazadas por filtro automático (${totalRejected}):`, {
                        total_rechazadas: totalRejected,
                        contador_sistema: processingResult.sesionesRechazadasPorFiltro,
                        detalles_encontrados: rejectedDetails.length,
                        detalles: rejectedDetails.length > 0 ? rejectedDetails.map((s) => {
                            const d = s as ProblemDetail;
                            return { sesion: d.archivo || d.descripcion || 'Sesión desconocida', razon: d.error || d.descripcion || 'Razón no especificada', tipo: d.tipo };
                        }) : rejectedSessionsFromDetails.map((s) => ({
                            sesion: `Sesión ${s.sessionNumber || 'desconocida'}`,
                            razon: s.reason || 'Filtro automático aplicado',
                            tipo: 'RECHAZADA_FILTRO_AUTOMATICO',
                            duracion: s.durationFormatted || 'N/A'
                        })),
                        nota: rejectedDetails.length === 0 ? 'Las sesiones rechazadas fueron contadas pero no se encontraron detalles específicos en el array de problemas.' : null
                    });
                }

                // ✅ FIX 2026-04-23: cuando el procesador completa sin crear sesiones
                // (todas rechazadas o omitidas por filtros legítimos — duración <120s,
                // sin GPS, etc.) persistimos la razón en errorDetails. Antes quedaba
                // `Prisma.JsonNull`, haciendo imposible distinguir un job exitoso de
                // uno "zombie" sin crear nada.
                const hasNoSessions = (processingResult.sessionIds?.length ?? 0) === 0;
                await prisma.ingestionJob.updateMany({
                    where: {
                        id: { in: jobsToProcess.map(j => j.id) }
                    },
                    data: {
                        status: 'COMPLETED',
                        completedAt: new Date(),
                        sessionIds: processingResult.sessionIds,
                        errorDetails: hasNoSessions
                            ? ({
                                completedReason: 'NO_SESSIONS_CREATED',
                                sesionesCreadas: processingResult.sesionesCreadas ?? 0,
                                sesionesRechazadasPorFiltro: processingResult.sesionesRechazadasPorFiltro ?? 0,
                                sesionesOmitidas: processingResult.sesionesOmitidas ?? 0,
                                updatedAt: new Date().toISOString()
                            } as object)
                            : Prisma.JsonNull,
                        errorMessage: null
                    }
                });

                collector.result.jobsCompleted += jobsToProcess.length;
                collector.result.sessionIds.push(...processingResult.sessionIds);
                collector.completed++;

                const processingStartTime = new Date();
                await IngestionHistoryService.logProcessOperation(
                    firstJob.organizationId,
                    vehicleId,
                    new Date(`${dateFormatted}T00:00:00.000Z`),
                    jobsToProcess.map(job => ({
                        fileName: job.fileName,
                        filePath: job.filePath,
                        type: jobsWithoutCAN.find(item => item.job.id === job.id)?.parsed.type || 'UNKNOWN',
                        size: (job as { fileSize?: number }).fileSize ?? 0
                    })),
                    processingResult.sessionIds,
                    [],
                    Date.now() - processingStartTime.getTime(),
                    'COMPLETED'
                );

                if (processingResult.sessionIds && processingResult.sessionIds.length > 0) {
                    try {
                        logger.info(`🔄 [${vehicleId}] [${dateFormatted}] Iniciando post-procesamiento para ${processingResult.sessionIds.length} sesiones...`);
                        collector.addLog(`🔄 [${vehicleId}] [${dateFormatted}] Iniciando post-procesamiento para ${processingResult.sessionIds.length} sesiones...`);

                        const { UploadPostProcessor } = await import('./upload/UploadPostProcessor');
                        let postProcessResult: Awaited<ReturnType<typeof UploadPostProcessor.process>>;
                        try {
                            postProcessResult = await UploadPostProcessor.process(processingResult.sessionIds);
                        } catch (firstError) {
                            logger.warn(`⚠️ [${vehicleId}] [${dateFormatted}] Post-proceso falló, reintentando una vez...`, { error: firstError?.message });
                            collector.addLog(`⚠️ [${vehicleId}] [${dateFormatted}] Post-proceso falló, reintentando una vez...`);
                            postProcessResult = await UploadPostProcessor.process(processingResult.sessionIds);
                        }

                        try {
                            const { processSessionsWithAdvancedViolations } = await import('./SpeedViolationPostProcessor');
                            const violResult = await processSessionsWithAdvancedViolations(processingResult.sessionIds);
                            if (violResult.totalViolations > 0) {
                                logger.info(`✅ [${vehicleId}] [${dateFormatted}] Violaciones motor avanzado: ${violResult.totalViolations} en ${violResult.sessionsWithViolations} sesiones`);
                            }
                            if (violResult.errors.length > 0) {
                                logger.warn(`⚠️ [${vehicleId}] [${dateFormatted}] Errores en violaciones avanzadas:`, violResult.errors);
                            }
                        } catch (violError) {
                            logger.warn(`⚠️ [${vehicleId}] [${dateFormatted}] Error en violaciones motor avanzado (no bloqueante):`, violError?.message);
                        }

                        try {
                            const { AdvancedKPICalculationService } = await import('./AdvancedKPICalculationService');
                            const kpiService = new AdvancedKPICalculationService(prisma);
                            const sessionDate = new Date(`${dateFormatted}T00:00:00.000Z`);
                            await kpiService.calculateAndStoreDailyKPIs(vehicle.id, sessionDate, firstJob.organizationId);
                            logger.info(`✅ [${vehicleId}] [${dateFormatted}] KPIs avanzados recalculados`);
                        } catch (kpiError) {
                            logger.warn(`⚠️ [${vehicleId}] [${dateFormatted}] Error recalculando KPIs (no bloqueante):`, kpiError?.message);
                        }

                        logger.info(`✅ [${vehicleId}] [${dateFormatted}] Post-procesamiento completado: ${postProcessResult.eventsGenerated} eventos, ${postProcessResult.segmentsGenerated} segmentos`);
                        collector.addLog(`✅ [${vehicleId}] [${dateFormatted}] Post-procesamiento completado`, {
                            eventsGenerated: postProcessResult.eventsGenerated,
                            segmentsGenerated: postProcessResult.segmentsGenerated,
                            duration: postProcessResult.duration
                        });
                    } catch (postProcessError) {
                        logger.error(`❌ [${vehicleId}] [${dateFormatted}] Error en post-procesamiento:`, {
                            error: postProcessError.message,
                            stack: postProcessError.stack,
                            name: postProcessError.name,
                            sessionIds: processingResult.sessionIds
                        });
                        collector.addLog(`❌ [${vehicleId}] [${dateFormatted}] ERROR EN POST-PROCESAMIENTO:`, {
                            error_message: postProcessError.message,
                            error_name: postProcessError.name,
                            error_stack: postProcessError.stack || 'No stack trace disponible',
                            session_ids_afectadas: processingResult.sessionIds,
                            timestamp: new Date().toISOString(),
                            impacto: 'Los eventos y segmentos operacionales NO se generaron para estas sesiones'
                        });
                    }
                }

                const sessionsCreated = processingResult.sesionesCreadas || processingResult.sessionIds.length;
                const sessionsRejected = processingResult.sesionesRechazadasPorFiltro || 0;
                const sessionsOmitted = processingResult.sesionesOmitidas || 0;

                const summaryKey = `${firstJob.organizationId || 'unknown'}_${vehicleId}_${parsed.date}`;

                if (!collector.vehicleSummaryMap.has(summaryKey)) {
                    collector.vehicleSummaryMap.set(summaryKey, {
                        vehicleId,
                        vehicleName: vehicle?.name,
                        organizationId: firstJob.organizationId,
                        date: parsed.date,
                        filesProcessed: 0,
                        sessionsCreated: 0,
                        sessionsRejected: 0,
                        sessionsOmitted: 0,
                        sessionsFailed: 0,
                        sessionIds: [],
                        errors: []
                    });
                }
                const summary = collector.vehicleSummaryMap.get(summaryKey)!;
                summary.filesProcessed += jobsToProcess.length;
                summary.sessionsCreated += sessionsCreated;
                summary.sessionsRejected += sessionsRejected;
                summary.sessionsOmitted += sessionsOmitted;
                summary.sessionIds.push(...processingResult.sessionIds);

                logger.info(`✅ [${vehicleId}] [${dateFormatted}] Grupo completado: ${sessionsCreated} sesiones creadas, ${sessionsRejected} sesiones rechazadas, ${sessionsOmitted} sesiones omitidas`);
                collector.addLog(`✅ [${vehicleId}] [${dateFormatted}] Grupo completado`, {
                    filesProcessed: jobsToProcess.length,
                    sessionsCreated,
                    sessionsRejected,
                    sessionsOmitted,
                    sessionIds: processingResult.sessionIds
                });
            } catch (error) {
                const errMsg = error instanceof Error ? error.message : String(error);
                const errStack = error instanceof Error ? error.stack : undefined;
                const errName = error instanceof Error ? error.name : 'Error';
                const jobsForError = jobsToProcess.length > 0 ? jobsToProcess : jobsWP.map(item => item.job);

                collector.result.jobsFailed += jobsForError.length;
                collector.failed++;
                collector.result.errors.push(`Grupo ${groupKey}: ${errMsg}`);

                if (firstJob && vehicleId && dateFormatted) {
                    await IngestionHistoryService.logError(
                        firstJob.organizationId,
                        vehicleId,
                        new Date(`${dateFormatted}T00:00:00.000Z`),
                        'PROCESS',
                        error,
                        {
                            groupKey,
                            filesInGroup: jobsForError.map(j => j.fileName),
                            fileTypes: jobsToProcess.length > 0 ? Array.from(fileTypes) : []
                        }
                    );
                }

                if (parsed && vehicleId && firstJob) {
                    const summaryKey = `${firstJob.organizationId || 'unknown'}_${vehicleId}_${parsed.date}`;

                    if (!collector.vehicleSummaryMap.has(summaryKey)) {
                        collector.vehicleSummaryMap.set(summaryKey, {
                            vehicleId,
                            vehicleName: firstJob?.Vehicle?.name,
                            organizationId: firstJob.organizationId,
                            date: parsed.date,
                            filesProcessed: 0,
                            sessionsCreated: 0,
                            sessionsRejected: 0,
                            sessionsOmitted: 0,
                            sessionsFailed: 0,
                            sessionIds: [],
                            errors: []
                        });
                    }
                    const summary = collector.vehicleSummaryMap.get(summaryKey)!;
                    summary.filesProcessed += jobsForError.length;
                    summary.sessionsFailed += 1;
                    summary.errors.push(errMsg);
                }

                if (jobsForError.length > 0) {
                    await prisma.ingestionJob.updateMany({
                        where: {
                            id: { in: jobsForError.map(j => j.id) }
                        },
                        data: {
                            status: 'FAILED',
                            errorMessage: errMsg,
                            errorDetails: {
                                stack: errStack,
                                name: errName
                            }
                        }
                    });

                    // Record early pipeline event for jobs that failed before reaching UnifiedFileProcessorV2
                    await recordEarlyPipelineEvent(
                        jobsForError,
                        'ingestion.pre-processing',
                        'FAILED',
                        errMsg
                    );
                }

                if (vehicleId && dateFormatted) {
                    logger.error(`❌ [${vehicleId}] [${dateFormatted}] Grupo falló: ${errMsg}`, {
                        vehicleId,
                        date: dateFormatted,
                        error: errMsg,
                        stack: errStack,
                        name: errName,
                        files: jobsForError.map(j => j.fileName)
                    });
                } else {
                    logger.error(`❌ Grupo ${groupKey} falló: ${errMsg}`, {
                        error: errMsg,
                        stack: errStack,
                        name: errName,
                        files: jobsForError.map(j => j.fileName)
                    });
                }
            }
        };

        if (effectiveConcurrency <= 1) {
            for (const [groupKey, jobsWP] of gruposAProcesar) {
                await processGroup(groupKey, jobsWP, processor, mainCollector);
            }
        } else {
            for (let i = 0; i < gruposAProcesar.length; i += effectiveConcurrency) {
                const batch = gruposAProcesar.slice(i, i + effectiveConcurrency);
                const batchCollectors = batch.map(() => createCollector());
                await Promise.all(
                    batch.map(([groupKey, jobsWP], idx) =>
                        processGroup(groupKey, jobsWP, new UnifiedFileProcessorV2(), batchCollectors[idx])
                    )
                );
                for (const c of batchCollectors) {
                    result.jobsProcessed += c.result.jobsProcessed;
                    result.jobsCompleted += c.result.jobsCompleted;
                    result.jobsFailed += c.result.jobsFailed;
                    result.sessionIds.push(...c.result.sessionIds);
                    result.errors.push(...c.result.errors);
                    mainCollector.completed += c.completed;
                    mainCollector.failed += c.failed;
                    detailedLogs.push(...c.logs);
                    for (const [k, v] of c.vehicleSummaryMap) {
                        const existing = vehicleSummaryMap.get(k);
                        if (existing) {
                            existing.filesProcessed += v.filesProcessed;
                            existing.sessionsCreated += v.sessionsCreated;
                            existing.sessionsRejected += v.sessionsRejected;
                            existing.sessionsOmitted += (v.sessionsOmitted || 0);
                            existing.sessionsFailed += v.sessionsFailed;
                            existing.sessionIds.push(...v.sessionIds);
                            existing.errors.push(...v.errors);
                        } else {
                            vehicleSummaryMap.set(k, { ...v });
                        }
                    }
                }
            }
        }

        const totalSesiones = result.sessionIds.length;
        const gruposProcesados = gruposAProcesar.length;
        const gruposCompletados = mainCollector.completed;
        const gruposFallidos = mainCollector.failed;

        const vehicleSummary = Array.from(vehicleSummaryMap.values());
        result.vehicleSummary = vehicleSummary;

        const totalSesionesRechazadas = vehicleSummary.reduce((sum, v) => sum + v.sessionsRejected, 0);
        const totalSesionesFallidas = vehicleSummary.reduce((sum, v) => sum + v.sessionsFailed, 0);
        const totalSesionesOmitidas = vehicleSummary.reduce((sum, v) => sum + (v.sessionsOmitted || 0), 0);

        const orgIdsProcessed = new Set<string>();
        for (const [, jobsWP] of gruposAProcesar) {
            for (const { job } of jobsWP) {
                if (job.organizationId) orgIdsProcessed.add(job.organizationId);
            }
        }
        let orgNamesStr = '';
        if (orgIdsProcessed.size > 0) {
            const orgs = await prisma.organization.findMany({
                where: { id: { in: Array.from(orgIdsProcessed) } },
                select: { name: true }
            });
            orgNamesStr = orgs.map((o) => o.name).join(', ');
        }

        const logFileName = `ingestion_${new Date().toISOString().replace(/[:.]/g, '-').slice(0, -5)}.log`;
        const logFilePath = require('path').resolve(require('path').join(dataFolder, 'logs', logFileName));
        const logDir = require('path').dirname(logFilePath);
        if (!require('fs').existsSync(logDir)) {
            require('fs').mkdirSync(logDir, { recursive: true });
        }

        const logLines: string[] = [];
        logLines.push('='.repeat(80));
        logLines.push('📊 REPORTE DETALLADO DE INGESTA AUTOMÁTICA');
        logLines.push('='.repeat(80));
        logLines.push(`Fecha: ${new Date().toISOString()}`);
        if (orgNamesStr) logLines.push(`Organizaciones procesadas: ${orgNamesStr}`);
        logLines.push('');
        logLines.push('='.repeat(80));
        logLines.push('📋 LOGS DETALLADOS DEL PROCESAMIENTO');
        logLines.push('='.repeat(80));
        logLines.push('');
        logLines.push(...detailedLogs);
        logLines.push('');
        logLines.push('='.repeat(80));
        logLines.push('📊 RESUMEN FINAL');
        logLines.push('='.repeat(80));
        logLines.push(`Archivos procesados: ${result.jobsProcessed}`);
        logLines.push(`Archivos completados: ${result.jobsCompleted}`);
        logLines.push(`Archivos fallidos: ${result.jobsFailed}`);
        logLines.push(`Sesiones creadas: ${totalSesiones}`);
        logLines.push(`Sesiones rechazadas: ${totalSesionesRechazadas}`);
        logLines.push(`Sesiones omitidas (duplicados): ${totalSesionesOmitidas}`);
        logLines.push(`Sesiones fallidas: ${totalSesionesFallidas}`);
        logLines.push(`Grupos encontrados: ${gruposProcesados}`);
        logLines.push(`Grupos completados: ${gruposCompletados}`);
        logLines.push(`Grupos fallidos: ${gruposFallidos}`);

        require('fs').writeFileSync(logFilePath, logLines.join('\n'), 'utf-8');
        logger.info(`📄 Log detallado guardado en: ${logFilePath}`);

        logger.info('='.repeat(80));
        logger.info('📊 REPORTE DE INGESTA AUTOMÁTICA');
        logger.info('='.repeat(80));
        if (orgNamesStr) logger.info(`🏢 Organizaciones procesadas: ${orgNamesStr}`);
        logger.info(`Archivos procesados: ${result.jobsProcessed}`);
        logger.info(`Archivos completados: ${result.jobsCompleted}`);
        logger.info(`Archivos fallidos: ${result.jobsFailed}`);
        logger.info(`Sesiones creadas: ${totalSesiones}`);
        logger.info(`Sesiones rechazadas: ${totalSesionesRechazadas}`);
        logger.info(`Sesiones omitidas (duplicados): ${totalSesionesOmitidas}`);
        logger.info(`Sesiones fallidas: ${totalSesionesFallidas}`);
        logger.info(`Grupos encontrados: ${gruposProcesados}`);
        logger.info(`Grupos completados: ${gruposCompletados}`);
        logger.info(`Grupos fallidos: ${gruposFallidos}`);
        logger.info('');

        logger.info('📋 RESUMEN POR VEHÍCULO:');
        const byVehicle = new Map<string, VehicleProcessingSummary[]>();
        for (const summary of vehicleSummary) {
            if (!byVehicle.has(summary.vehicleId)) byVehicle.set(summary.vehicleId, []);
            byVehicle.get(summary.vehicleId)!.push(summary);
        }
        for (const [vId, summaries] of byVehicle.entries()) {
            const vehicleName = summaries[0].vehicleName || vId;
            const vehicleTotalSessions = summaries.reduce((sum, s) => sum + s.sessionsCreated, 0);
            const vehicleTotalRejected = summaries.reduce((sum, s) => sum + s.sessionsRejected, 0);
            const vehicleTotalFailed = summaries.reduce((sum, s) => sum + s.sessionsFailed, 0);
            const vehicleTotalOmitted = summaries.reduce((sum, s) => sum + (s.sessionsOmitted || 0), 0);

            logger.info(`  🚚 ${vehicleName} (${vId}):`);
            logger.info(`     ✅ Creadas: ${vehicleTotalSessions}`);
            logger.info(`     ❌ Rechazadas: ${vehicleTotalRejected}`);
            logger.info(`     ⏭️  Omitidas (duplicados): ${vehicleTotalOmitted}`);
            logger.info(`     ⚠️ Fallidas: ${vehicleTotalFailed}`);
        }
        if (result.errors.length > 0) {
            logger.warn(`Errores encontrados: ${result.errors.length}`);
            result.errors.slice(0, 5).forEach((error, idx) => {
                logger.warn(`  ${idx + 1}. ${error}`);
            });
            if (result.errors.length > 5) {
                logger.warn(`  ... y ${result.errors.length - 5} errores más`);
            }
        }
        logger.info('='.repeat(80));

        logger.info('Procesamiento completado', result);
        return result;
    } catch (error) {
        logger.error('Error en processPendingJobs', error);
        result.errors.push(`Error general: ${error instanceof Error ? error.message : String(error)}`);
        return result;
    }
}

/**
 * Corrige archivos PENDING que deberían estar COMPLETED
 */
export async function fixPendingFilesInCompletedGroups(
    getOrCreateVehicle: GetOrCreateVehicleFn
): Promise<{
    fixed: number;
    errors: string[];
    details: Array<{
        fileName: string;
        vehicleId: string;
        date: string;
        reason: string;
    }>;
}> {
    const result = {
        fixed: 0,
        errors: [] as string[],
        details: [] as Array<{
            fileName: string;
            vehicleId: string;
            date: string;
            reason: string;
        }>
    };

    try {
        logger.info('🔧 Iniciando corrección de archivos PENDING en grupos COMPLETED...');

        const pendingJobs = await prisma.ingestionJob.findMany({
            where: { status: 'PENDING' },
            include: {
                Vehicle: true,
                Organization: true
            }
        });

        logger.info(`📋 Encontrados ${pendingJobs.length} archivos PENDING`);

        const pendingByGroup = new Map<string, typeof pendingJobs>();

        for (const job of pendingJobs) {
            const parsed = parseFileName(job.fileName);
            if (!parsed) {
                const hasSequencePattern = /^(GPS|ESTABILIDAD|ROTATIVO)_(DOBACK\d+)_(\d{8})_\d+\.txt$/i.test(job.fileName);
                if (!hasSequencePattern) {
                    logger.warn(`No se pudo parsear nombre de archivo: ${job.fileName}`);
                }
                continue;
            }

            const groupKey = `${job.organizationId}_${parsed.vehicleId}_${parsed.date}`;
            if (!pendingByGroup.has(groupKey)) {
                pendingByGroup.set(groupKey, []);
            }
            pendingByGroup.get(groupKey)!.push(job);
        }

        logger.info(`📦 Agrupados en ${pendingByGroup.size} grupos`);

        for (const [groupKey, pendingJobsInGroup] of pendingByGroup) {
            try {
                if (pendingJobsInGroup.length === 0) continue;

                const firstJob = pendingJobsInGroup[0];
                const parsed = parseFileName(firstJob.fileName);
                if (!parsed) continue;

                let vehicle: Awaited<ReturnType<GetOrCreateVehicleFn>> = null;
                if (parsed.vehicleId) {
                    vehicle = await getOrCreateVehicle(parsed.vehicleId, firstJob.organizationId);
                }

                const completedJobs = await prisma.ingestionJob.findMany({
                    where: {
                        organizationId: firstJob.organizationId,
                        status: 'COMPLETED',
                        vehicleId: vehicle?.id
                    }
                });

                const completedInSameGroup = completedJobs.filter(completedJob => {
                    const completedParsed = parseFileName(completedJob.fileName);
                    return completedParsed?.date === parsed.date &&
                        completedParsed?.vehicleId === parsed.vehicleId;
                });

                if (completedInSameGroup.length >= 2) {
                    const completedTypes = new Set(
                        completedInSameGroup.map(j => {
                            const p = parseFileName(j.fileName);
                            return p?.type;
                        }).filter(Boolean)
                    );

                    logger.info(`✅ Grupo ${groupKey} tiene ${completedInSameGroup.length} archivos COMPLETED. Corrigiendo ${pendingJobsInGroup.length} archivos PENDING...`, {
                        completedTypes: Array.from(completedTypes),
                        pendingFiles: pendingJobsInGroup.map(j => j.fileName)
                    });

                    const firstCompleted = completedInSameGroup[0];
                    const sessionIds = firstCompleted.sessionIds || [];

                    const fixedAt = new Date().toISOString();
                    for (const job of pendingJobsInGroup) {
                        const existingDetails = (job.errorDetails as Record<string, unknown>) ?? {};
                        const mergedDetails = {
                            ...existingDetails,
                            completedReason: 'FIX_PENDING_RECONCILED' as const,
                            fixedBy: 'fix-pending',
                            fixedAt,
                            note: 'Marcado COMPLETED sin procesar; heredó sessionIds del grupo',
                            updatedAt: fixedAt
                        };
                        await prisma.ingestionJob.update({
                            where: { id: job.id },
                            data: {
                                status: 'COMPLETED',
                                completedAt: firstCompleted.completedAt || new Date(),
                                sessionIds: sessionIds,
                                startedAt: firstCompleted.startedAt || new Date(),
                                errorDetails: mergedDetails as object
                            }
                        });
                    }

                    result.fixed += pendingJobsInGroup.length;
                    for (const job of pendingJobsInGroup) {
                        result.details.push({
                            fileName: job.fileName,
                            vehicleId: parsed.vehicleId,
                            date: parsed.date,
                            reason: `Grupo ya procesado (${completedInSameGroup.length} archivos COMPLETED)`
                        });
                    }

                    logger.info(`✅ Corregidos ${pendingJobsInGroup.length} archivos del grupo ${groupKey}`);
                } else {
                    logger.debug(`⏳ Grupo ${groupKey} no tiene suficientes archivos COMPLETED (${completedInSameGroup.length}/2). Manteniendo PENDING.`);
                }
            } catch (error) {
                const errorMsg = `Error procesando grupo ${groupKey}: ${error instanceof Error ? error.message : String(error)}`;
                logger.error(errorMsg, error);
                result.errors.push(errorMsg);
            }
        }

        logger.info(`✅ Corrección completada: ${result.fixed} archivos corregidos`, {
            fixed: result.fixed,
            errors: result.errors.length
        });

        return result;
    } catch (error) {
        logger.error('Error en fixPendingFilesInCompletedGroups', error);
        result.errors.push(`Error general: ${error instanceof Error ? error.message : String(error)}`);
        return result;
    }
}
