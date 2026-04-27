/**
 * 🔄 PROCESADOR UNIFICADO DE ARCHIVOS V2
 *
 * Orquestador principal. Delega en sub-módulos:
 * - ProcessorDataPersistence: guardar sesiones y mediciones en BD
 * - ProcessorValidation: filtros de distancia/velocidad
 * - ProcessorVehicleState: continuidad y estado del vehículo
 *
 * FLUJO:
 * 1. Validar Foreign Keys (usuario, organización)
 * 2. Agrupar archivos por vehículo y fecha
 * 3. Para cada grupo:
 *    a. Detectar sesiones individuales en cada archivo (SessionDetector)
 *    b. Correlacionar sesiones temporalmente (TemporalCorrelator)
 *    c. Validar sesiones correlacionadas (SessionValidator)
 *    d. Guardar en BD solo sesiones válidas
 *
 * @version 2.0
 * @date 2025-10-12
 */

import { createHash, randomUUID } from 'crypto';
import { Prisma } from '@prisma/client';
import { prisma } from '../../lib/prisma';
import { mapGeofencesToCheck, puntoDentroAlgunaGeocerca } from '../../utils/geofencePointCheck';
import { debugLogAfter, debugLogBefore, debugLogBranch, debugLogEntry, debugLogError, debugLogExit } from '../../utils/debugLogger';
import { createLogger } from '../../utils/logger';
import { SessionDetectorV2 } from './SessionDetectorV2';
import { TemporalCorrelator } from './TemporalCorrelator';
import { CorrelatedSession } from './types/CorrelatedSession';
import { FileDetail, ProcessingResult, SessionDetail } from './types/ProcessingResult';
import { ForeignKeyValidator } from './validators/ForeignKeyValidator';
import { SessionValidator } from './validators/SessionValidator';
import { guardarSesion } from './ProcessorDataPersistence';
import {
    VehicleStateInfo,
    aplicarContinuidad,
    actualizarEstadoVehiculo,
    generarPuntosGPSInferidos
} from './ProcessorVehicleState';
import { ProcessingTrackingService } from '../ProcessingTrackingService';

type TrackedFileType = 'CAN' | 'ESTABILIDAD' | 'GPS' | 'ROTATIVO';

/**
 * Genera un UUID determinístico a partir de un string
 * Usa SHA-256 hash y convierte a formato UUID v4
 * ✅ CORRECCIÓN: Asegurar que el UUID generado sea válido para PostgreSQL
 */
function generateDeterministicUUID(content: string): string {
    const hash = createHash('sha256').update(content).digest('hex');
    const variantByte = parseInt(hash.substring(16, 18), 16);
    const variantValue = (variantByte & 0x3f) | 0x80;
    const adjustedVariant = variantValue > 0xBF ? (variantValue & 0x3f) | 0x80 : variantValue;

    const uuid = [
        hash.substring(0, 8),
        hash.substring(8, 12),
        '4' + hash.substring(13, 16),
        adjustedVariant.toString(16).padStart(2, '0') + hash.substring(18, 20),
        hash.substring(20, 32)
    ].join('-');

    const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
    if (!uuidRegex.test(uuid)) {
        logger.error(`❌ UUID generado inválido: ${uuid} (contenido: ${content})`);
        return randomUUID();
    }

    return uuid;
}

// Parsers robustos existentes
import { GPSPoint, interpolarGPS, parseGPSRobust } from '../parsers/RobustGPSParser';
import { RotativoMeasurement, parseRotativoRobust } from '../parsers/RobustRotativoParser';
import { StabilityMeasurement, parseEstabilidadRobust } from '../parsers/RobustStabilityParser';

// ✅ Utilidades y configuración
import { VehicleStateTracker } from '../VehicleStateTracker';
import { calculateDuration, formatDuration, formatTime } from './utils/formatters';

const logger = createLogger('UnifiedFileProcessor-V2');

interface ProcessingConfig {
    requiredFiles?: { gps?: boolean; estabilidad?: boolean; rotativo?: boolean };
    minSessionDuration?: number;
    maxSessionDuration?: number;
    allowedVehicles?: string[];
    allowedDates?: string[];
    trainingMode?: boolean;
}

/**
 * 🛠️ Convertir DetectedSession a FileDetail
 */
function detectedSessionToFileDetail(
    detectedSession: import('./types/DetectedSession').DetectedSession | null,
    fileName: string
): FileDetail | undefined {
    if (!detectedSession) return undefined;

    const durationSeconds = calculateDuration(detectedSession.startTime, detectedSession.endTime);

    return {
        fileName,
        sessionNumber: detectedSession.sessionNumber,
        startTime: formatTime(detectedSession.startTime),
        endTime: formatTime(detectedSession.endTime),
        durationSeconds,
        durationFormatted: formatDuration(durationSeconds),
        measurements: detectedSession.measurementCount
    };
}

interface ArchivoSubida {
    nombre: string;
    buffer: Buffer;
}

interface GrupoArchivos {
    vehiculo: string;
    fecha: string;
    archivos: {
        estabilidad?: Buffer;
        gps?: Buffer;
        rotativo?: Buffer;
        can?: Buffer;
    };
}

export class UnifiedFileProcessorV2 {
    private vehicleStates: Record<string, VehicleStateInfo> = {};
    private trackingService = new ProcessingTrackingService();

    /**
     * Procesa un conjunto de archivos (entrada principal)
     */
    async procesarArchivos(
        archivos: ArchivoSubida[],
        organizationId: string,
        userId: string,
        customConfig?: ProcessingConfig,
        existingSessionId?: string,
        ingestionJobId?: string
    ): Promise<ProcessingResult> {
        // #region agent log - Entry point
        debugLogEntry(
            'UnifiedFileProcessorV2.ts',
            'procesarArchivos',
            {
                archivosCount: archivos.length,
                organizationId,
                userId,
                hasCustomConfig: !!customConfig
            },
            'A'
        );
        // #endregion

        const pipelineRunId = randomUUID();
        logger.info('pipeline.ingest.start', {
            pipelineRunId,
            organizationId,
            userId,
            archivosCount: archivos.length,
            ...(existingSessionId ? { trainingMergeSessionId: existingSessionId } : {})
        });

        const metrics = {
            totalTime: 0,
            validationTime: 0,
            groupingTime: 0,
            processingTime: 0,
            parseTime: 0,
            insertTime: 0,
            postProcessTime: 0
        };
        const overallStart = Date.now();

        const config = customConfig || {};
        if (customConfig) {
            logger.info('⚙️ Aplicando configuración personalizada:', {
                archivosObligatorios: customConfig.requiredFiles,
                duracionMin: customConfig.minSessionDuration,
                vehiculosFiltrados: customConfig.allowedVehicles,
                fechasFiltradas: customConfig.allowedDates
            });
        }

        const startTime = Date.now();
        const problemas: { archivo: string; error: string }[] = [];
        const warnings: string[] = [];

        try {
            // PASO 1: Validar Foreign Keys
            // #region agent log - Foreign keys validation
            debugLogBefore(
                'UnifiedFileProcessorV2.ts:142',
                'Foreign keys validation',
                { userId, organizationId },
                'A'
            );
            // #endregion

            logger.info('1️⃣  Validando foreign keys...');
            const validationStart = Date.now();
            const validation = await ForeignKeyValidator.validateAll(userId, organizationId);
            metrics.validationTime = Date.now() - validationStart;

            // #region agent log - Foreign keys result
            debugLogAfter(
                'UnifiedFileProcessorV2.ts:147',
                'Foreign keys validation',
                {
                    valid: validation.valid,
                    errors: validation.errors,
                    durationMs: metrics.validationTime
                },
                'A'
            );
            // #endregion

            if (!validation.valid) {
                // #region agent log - Foreign keys error
                debugLogError(
                    'UnifiedFileProcessorV2.ts:146',
                    `Foreign keys inválidas: ${validation.errors.join(', ')}`,
                    { errors: validation.errors },
                    'A'
                );
                // #endregion
                throw new Error(`Foreign keys inválidas: ${validation.errors.join(', ')}`);
            }

            // PASO 2: Agrupar archivos por vehículo y fecha
            // #region agent log - File grouping
            debugLogBefore(
                'UnifiedFileProcessorV2.ts:152',
                'File grouping',
                { archivosCount: archivos.length },
                'B'
            );
            // #endregion

            logger.info('2️⃣  Agrupando archivos por vehículo y fecha...');
            const groupingStart = Date.now();
            let grupos = this.agruparArchivos(archivos);
            metrics.groupingTime = Date.now() - groupingStart;
            // #region agent log - File grouping result
            debugLogAfter(
                'UnifiedFileProcessorV2.ts:153',
                'File grouping',
                {
                    gruposCount: grupos.length,
                    durationMs: metrics.groupingTime
                },
                'B'
            );
            // #endregion

            // ✅ Filtrar por vehículos permitidos
            if (config.allowedVehicles && config.allowedVehicles.length > 0) {
                // #region agent log - Vehicle filter
                debugLogBranch(
                    'UnifiedFileProcessorV2.ts:156',
                    'Vehicle filter applied',
                    { allowedVehicles: config.allowedVehicles },
                    'B'
                );
                // #endregion

                const before = grupos.length;
                grupos = grupos.filter(g => config.allowedVehicles?.includes(g.vehiculo));
                logger.info(`   → Filtrado por vehículos: ${before} → ${grupos.length} grupos`);

                // #region agent log - Vehicle filter result
                debugLogAfter(
                    'UnifiedFileProcessorV2.ts:159',
                    'Vehicle filter',
                    { before, after: grupos.length },
                    'B'
                );
                // #endregion
            }

            // ✅ Filtrar por fechas permitidas
            if (config.allowedDates && config.allowedDates.length > 0) {
                // #region agent log - Date filter
                debugLogBranch(
                    'UnifiedFileProcessorV2.ts:163',
                    'Date filter applied',
                    { allowedDates: config.allowedDates },
                    'B'
                );
                // #endregion

                const before = grupos.length;
                grupos = grupos.filter(g => {
                    const [dia, mes, año] = g.fecha.split('/');
                    const fechaFormateada = `${año}-${mes.padStart(2, '0')}-${dia.padStart(2, '0')}`;
                    return config.allowedDates?.includes(fechaFormateada);
                });
                logger.info(`   → Filtrado por fechas: ${before} → ${grupos.length} grupos`);

                // #region agent log - Date filter result
                debugLogAfter(
                    'UnifiedFileProcessorV2.ts:170',
                    'Date filter',
                    { before, after: grupos.length },
                    'B'
                );
                // #endregion
            }

            logger.info(`   → ${grupos.length} grupos detectados después de filtros`);

            // PASO 3: Procesar cada grupo
            logger.info('3️⃣  Procesando grupos...');

            let totalSesionesCreadas = 0;
            const sessionIds: string[] = [];
            const sessionDetails: SessionDetail[] = [];
            const estadisticas = {
                gpsValido: 0,
                gpsInterpolado: 0,
                gpsSinSenal: 0,
                estabilidadValida: 0,
                rotativoValido: 0,
                totalMediciones: 0
            };

            let totalSesionesRechazadasPorFiltro = 0;
            let totalSesionesOmitidas = 0;
            const sesionesOmitidasPorRazon = new Map<string, number>();

            for (const grupo of grupos) {
                try {
                    // #region agent log - Group processing start
                    debugLogBefore(
                        'UnifiedFileProcessorV2.ts:195',
                        'Group processing',
                        {
                            vehiculo: grupo.vehiculo,
                            fecha: grupo.fecha,
                            hasEstabilidad: !!grupo.archivos.estabilidad,
                            hasGPS: !!grupo.archivos.gps,
                            hasRotativo: !!grupo.archivos.rotativo
                        },
                        'C'
                    );
                    // #endregion

                    const resultado = await this.procesarGrupo(
                        grupo,
                        organizationId,
                        userId,
                        config,
                        metrics,
                        existingSessionId,
                        ingestionJobId
                    );

                    // #region agent log - Group processing result
                    debugLogAfter(
                        'UnifiedFileProcessorV2.ts:203',
                        'Group processing',
                        {
                            sesionesCreadas: resultado.sesionesCreadas,
                            sesionesRechazadas: resultado.sesionesRechazadasPorFiltro || 0,
                            sessionIdsCount: resultado.sessionIds.length
                        },
                        'C'
                    );
                    // #endregion

                    totalSesionesCreadas += resultado.sesionesCreadas;
                    sessionIds.push(...resultado.sessionIds);

                    if (resultado.sesionesRechazadasPorFiltro) {
                        totalSesionesRechazadasPorFiltro += resultado.sesionesRechazadasPorFiltro;
                    }

                    if (resultado.sesionesOmitidas) {
                        totalSesionesOmitidas += resultado.sesionesOmitidas;
                    }

                    if (resultado.sessionDetails && resultado.sessionDetails.length > 0) {
                        sessionDetails.push(...resultado.sessionDetails);

                        resultado.sessionDetails
                            .filter((s) => s.status === 'OMITIDA' && s.reason)
                            .forEach((s) => {
                                const razon = s.reason || 'Razón desconocida';
                                sesionesOmitidasPorRazon.set(razon, (sesionesOmitidasPorRazon.get(razon) || 0) + 1);
                            });
                    }

                    estadisticas.gpsValido += resultado.estadisticas.gpsValido;
                    estadisticas.gpsInterpolado += resultado.estadisticas.gpsInterpolado;
                    estadisticas.gpsSinSenal += resultado.estadisticas.gpsSinSenal;
                    estadisticas.estabilidadValida += resultado.estadisticas.estabilidadValida;
                    estadisticas.rotativoValido += resultado.estadisticas.rotativoValido;
                    estadisticas.totalMediciones += resultado.estadisticas.totalMediciones;

                } catch (error) {
                    // #region agent log - Group processing error
                    debugLogError(
                        'UnifiedFileProcessorV2.ts:224',
                        error,
                        {
                            vehiculo: grupo.vehiculo,
                            fecha: grupo.fecha,
                            errorMessage: error.message
                        },
                        'C'
                    );
                    // #endregion

                    logger.error(`Error procesando grupo ${grupo.vehiculo} ${grupo.fecha}`, error);
                    problemas.push({
                        archivo: `${grupo.vehiculo}_${grupo.fecha}`,
                        error: error.message
                    });
                }
            }

            const processingTimeMs = Date.now() - startTime;
            metrics.totalTime = Date.now() - overallStart;
            metrics.processingTime = processingTimeMs - metrics.validationTime - metrics.groupingTime;

            // #region agent log - Processing complete
            debugLogExit(
                'UnifiedFileProcessorV2.ts',
                'procesarArchivos',
                {
                    totalSesionesCreadas,
                    totalSesionesRechazadas: totalSesionesRechazadasPorFiltro,
                    problemasCount: problemas.length,
                    processingTimeMs,
                    metrics
                },
                'A'
            );
            // #endregion

            logger.info(`✅ Procesamiento completado en ${processingTimeMs}ms`, {
                metrics: {
                    total: `${metrics.totalTime}ms`,
                    validation: `${metrics.validationTime}ms`,
                    grouping: `${metrics.groupingTime}ms`,
                    processing: `${metrics.processingTime}ms`,
                    parse: `${metrics.parseTime}ms`,
                    insert: `${metrics.insertTime}ms`,
                    postProcess: `${metrics.postProcessTime}ms`
                },
                sessions: totalSesionesCreadas,
                rejected: totalSesionesRechazadasPorFiltro,
                problems: problemas.length
            });

            if (processingTimeMs > 60000) {
                logger.warn(`⚠️ Procesamiento lento detectado: ${processingTimeMs}ms (${(processingTimeMs / 1000).toFixed(1)}s)`);
            }

            if (totalSesionesOmitidas > 0) {
                logger.info(`📊 RESUMEN SESIONES OMITIDAS: ${totalSesionesOmitidas} sesión(es) omitida(s)`, {
                    totalOmitidas: totalSesionesOmitidas,
                    totalCreadas: totalSesionesCreadas,
                    porcentajeOmitidas: ((totalSesionesOmitidas / (totalSesionesOmitidas + totalSesionesCreadas)) * 100).toFixed(1) + '%',
                    porRazon: Array.from(sesionesOmitidasPorRazon.entries()).map(([razon, count]) => ({
                        razon,
                        cantidad: count,
                        porcentaje: ((count / totalSesionesOmitidas) * 100).toFixed(1) + '%'
                    }))
                });
            }

            return {
                filesProcessed: archivos.length,
                sesionesCreadas: totalSesionesCreadas,
                sesionesOmitidas: totalSesionesOmitidas,
                sesionesRechazadasPorFiltro: totalSesionesRechazadasPorFiltro,
                sessionIds,
                sessionDetails,
                estadisticas,
                problemas,
                warnings,
                processingTimeMs,
                metrics,
                sesionesOmitidasResumen: totalSesionesOmitidas > 0 ? {
                    total: totalSesionesOmitidas,
                    porRazon: Array.from(sesionesOmitidasPorRazon.entries()).map(([razon, count]) => ({
                        razon,
                        cantidad: count
                    }))
                } : undefined
            };

        } catch (error) {
            // #region agent log - Critical error
            debugLogError(
                'UnifiedFileProcessorV2.ts:272',
                error,
                {
                    archivosCount: archivos.length,
                    organizationId,
                    userId
                },
                'A'
            );
            // #endregion

            logger.error('Error crítico en procesamiento', error);
            throw error;
        }
    }

    /**
     * Procesa un grupo de archivos del mismo vehículo y fecha
     */
    private async procesarGrupo(
        grupo: GrupoArchivos,
        organizationId: string,
        userId: string,
        config?: ProcessingConfig,
        metrics?: { parseTime: number; insertTime: number; postProcessTime: number },
        existingSessionId?: string,
        ingestionJobId?: string
    ): Promise<ProcessingResult> {
        logger.info(`📦 Procesando grupo: ${grupo.vehiculo} - ${grupo.fecha}`);

        // PASO 3.1: Buscar o crear vehículo
        const vehicleId = await ForeignKeyValidator.getOrCreateVehicle(
            grupo.vehiculo,
            organizationId
        );

        // PIPELINE TRACKING: registrar inicio de procesamiento por cada archivo del grupo.
        // Cada archivo del grupo recibe su propio ProcessingEvent. Los updates de fase
        // se aplican a TODOS los eventos del grupo (las fases son compartidas en este flujo).
        const groupStartedAt = Date.now();
        const trackingEventIds = new Map<TrackedFileType, string>();
        const filesPresent: Array<{ type: TrackedFileType; bufferKey: 'estabilidad' | 'gps' | 'rotativo' | 'can' }> = [
            { type: 'ESTABILIDAD', bufferKey: 'estabilidad' },
            { type: 'GPS', bufferKey: 'gps' },
            { type: 'ROTATIVO', bufferKey: 'rotativo' },
            { type: 'CAN', bufferKey: 'can' }
        ];
        for (const { type, bufferKey } of filesPresent) {
            if (!grupo.archivos[bufferKey]) continue;
            try {
                const fileName = `${type}_${grupo.vehiculo}_${grupo.fecha}.txt`;
                const eventId = await this.trackingService.startProcessing({
                    fileName,
                    filePath: `upload://${organizationId}/${grupo.vehiculo}/${grupo.fecha}/${type}.txt`,
                    fileType: type,
                    vehicleId,
                    organizationId,
                    ingestionJobId,
                    metadata: {
                        step: 'ingestion',
                        groupKey: `${grupo.vehiculo}_${grupo.fecha}`,
                        userId
                    }
                });
                trackingEventIds.set(type, eventId);
            } catch (trackingErr) {
                // Tracking nunca debe romper el pipeline real.
                logger.warn('pipeline.tracking.start_failed', {
                    fileType: type,
                    vehicleId,
                    organizationId,
                    error: trackingErr instanceof Error ? trackingErr.message : String(trackingErr)
                });
            }
        }

        // Helper interno: actualiza el progreso de TODOS los eventos del grupo con
        // un step name + metadata de la fase actual. Tracking-failures son no-bloqueantes.
        // También registra phaseTimings acumulativo para el dashboard.
        // Phase timing: tracks how long each pipeline phase takes.
        // The PREVIOUS phase's duration is calculated when the NEXT phase starts.
        const phaseTimings: Record<string, number> = {};
        let lastPhaseTs = groupStartedAt;
        let lastPhaseName = 'ingestion';
        const trackStep = async (
            step: 'validation' | 'processing.parsing' | 'processing.correlation' | 'result',
            metadata: Record<string, unknown> = {}
        ): Promise<void> => {
            const now = Date.now();
            // Record the PREVIOUS phase duration
            const prevDuration = now - lastPhaseTs;
            phaseTimings[lastPhaseName] = prevDuration;
            // Persist PipelineStep for the completed phase
            for (const eventId of trackingEventIds.values()) {
                try {
                    await prisma.pipelineStep.create({
                        data: {
                            processingEventId: eventId,
                            phase: lastPhaseName,
                            status: 'COMPLETED',
                            durationMs: prevDuration,
                            dataPoints: typeof metadata.dataPoints === 'number' ? metadata.dataPoints : undefined,
                            metadata: Object.keys(metadata).length > 0 ? metadata as Prisma.InputJsonValue : undefined,
                            startedAt: new Date(lastPhaseTs),
                            completedAt: new Date(now)
                        }
                    });
                } catch (stepErr) {
                    logger.warn('pipeline.step.create_failed', {
                        eventId, phase: lastPhaseName,
                        error: stepErr instanceof Error ? stepErr.message : String(stepErr)
                    });
                }
            }
            const normalizedStep = step.replace('processing.', '');
            lastPhaseName = normalizedStep;
            lastPhaseTs = now;
            for (const eventId of trackingEventIds.values()) {
                try {
                    await this.trackingService.updateProgress(eventId, 0, { step, phaseTimings: { ...phaseTimings }, ...metadata });
                } catch (trackingErr) {
                    logger.warn('pipeline.tracking.update_failed', {
                        eventId,
                        step,
                        error: trackingErr instanceof Error ? trackingErr.message : String(trackingErr)
                    });
                }
            }
        };

        try {
        // PASO 3.2: Detectar sesiones en cada archivo usando parsers robustos
        // #region agent log - Session detection start
        debugLogBefore(
            'UnifiedFileProcessorV2.ts:297',
            'Session detection',
            {
                vehiculo: grupo.vehiculo,
                fecha: grupo.fecha,
                hasEstabilidad: !!grupo.archivos.estabilidad,
                hasGPS: !!grupo.archivos.gps,
                hasRotativo: !!grupo.archivos.rotativo
            },
            'D'
        );
        // #endregion

        logger.info('   Detectando sesiones individuales...');

        const [year, month, day] = [
            parseInt(grupo.fecha.substring(0, 4)),
            parseInt(grupo.fecha.substring(4, 6)),
            parseInt(grupo.fecha.substring(6, 8))
        ];
        const baseDate = new Date(year, month - 1, day);

        const estSessions = grupo.archivos.estabilidad
            ? SessionDetectorV2.detectEstabilidadSessions(
                grupo.archivos.estabilidad,
                baseDate,
                `ESTABILIDAD_${grupo.vehiculo}_${grupo.fecha}.txt`
            )
            : [];

        const gpsSessions = grupo.archivos.gps
            ? SessionDetectorV2.detectGPSSessions(
                grupo.archivos.gps,
                baseDate,
                `GPS_${grupo.vehiculo}_${grupo.fecha}.txt`
            )
            : [];

        const rotSessions = grupo.archivos.rotativo
            ? SessionDetectorV2.detectRotativoSessions(
                grupo.archivos.rotativo,
                baseDate,
                `ROTATIVO_${grupo.vehiculo}_${grupo.fecha}.txt`
            )
            : [];

        logger.info(`   📁 Archivos: EST=${!!grupo.archivos.estabilidad}, GPS=${!!grupo.archivos.gps}, ROT=${!!grupo.archivos.rotativo}`);
        logger.info(`   → EST: ${estSessions.length}, GPS: ${gpsSessions.length}, ROT: ${rotSessions.length}`);

        // #region agent log - Session detection result
        debugLogAfter(
            'UnifiedFileProcessorV2.ts:333',
            'Session detection',
            {
                estSessionsCount: estSessions.length,
                gpsSessionsCount: gpsSessions.length,
                rotSessionsCount: rotSessions.length
            },
            'D'
        );
        // #endregion

        await trackStep('processing.parsing', {
            estSessionsCount: estSessions.length,
            gpsSessionsCount: gpsSessions.length,
            rotSessionsCount: rotSessions.length
        });

        // PASO 3.3: Correlacionar sesiones temporalmente
        // #region agent log - Temporal correlation start
        debugLogBefore(
            'UnifiedFileProcessorV2.ts:337',
            'Temporal correlation',
            {
                estSessionsCount: estSessions.length,
                gpsSessionsCount: gpsSessions.length,
                rotSessionsCount: rotSessions.length
            },
            'E'
        );
        // #endregion

        logger.info('   Correlacionando sesiones...');
        const correlationResult = TemporalCorrelator.correlateSessions(
            estSessions,
            gpsSessions,
            rotSessions
        );

        logger.info(`   → ${correlationResult.correlatedSessions.length} sesiones correlacionadas`);

        // #region agent log - Temporal correlation result
        debugLogAfter(
            'UnifiedFileProcessorV2.ts:343',
            'Temporal correlation',
            {
                correlatedSessionsCount: correlationResult.correlatedSessions.length,
                rejectedSessionsCount: (correlationResult as { rejectedSessions?: unknown[] }).rejectedSessions?.length || 0
            },
            'E'
        );
        // #endregion

        await trackStep('processing.correlation', {
            correlatedSessionsCount: correlationResult.correlatedSessions.length,
            rejectedSessionsCount: (correlationResult as { rejectedSessions?: unknown[] }).rejectedSessions?.length || 0
        });

        // PASO 3.4: Validar sesiones
        // #region agent log - Session validation start
        debugLogBefore(
            'UnifiedFileProcessorV2.ts:347',
            'Session validation',
            {
                correlatedSessionsCount: correlationResult.correlatedSessions.length
            },
            'F'
        );
        // #endregion

        logger.info('   Validando sesiones...');
        let validationResult = SessionValidator.validateBatch(correlationResult.correlatedSessions);

        // #region agent log - Session validation result
        debugLogAfter(
            'UnifiedFileProcessorV2.ts:348',
            'Session validation',
            {
                validSessionsCount: validationResult.validSessions.length,
                invalidSessionsCount: validationResult.invalidSessions.length
            },
            'F'
        );
        // #endregion

        await trackStep('validation', {
            validSessionsCount: validationResult.validSessions.length,
            invalidSessionsCount: validationResult.invalidSessions.length
        });

        // ✅ Aplicar filtros de configuración
        if (config) {
            const beforeFilter = validationResult.validSessions.length;
            const newInvalidSessions: CorrelatedSession[] = [];

            // Track si se subió archivo GPS (aunque no tenga datos válidos)
            const gpsFileProvided = !!grupo.archivos.gps;

            validationResult.validSessions = validationResult.validSessions.filter(session => {
                if (config.requiredFiles?.gps && !session.gps) {
                    if (gpsFileProvided) {
                        // Archivo GPS existe pero 0 puntos válidos (GPS sin datos / sin fix)
                        logger.warn(`   ⚠️ Sesión ${session.sessionNumber}: GPS sin datos (archivo existe pero sin fix satelital). Se acepta con warning.`);
                        // NO rechazar — aceptar con warning. Enriquecer la sesión con metadata.
                        if (!session.observations) session.observations = [];
                        (session.observations as string[]).push('GPS sin datos: archivo GPS subido pero sin fix satelital durante la sesión.');
                    } else {
                        // No se subió archivo GPS
                        logger.info(`   ❌ Sesión ${session.sessionNumber} rechazada: Sin archivo GPS`);
                        newInvalidSessions.push({
                            ...session,
                            isValid: false,
                            invalidReason: 'Sin archivo GPS (no se subió)'
                        });
                        return false;
                    }
                }

                if (config.requiredFiles?.estabilidad && !session.estabilidad) {
                    newInvalidSessions.push({
                        ...session,
                        isValid: false,
                        invalidReason: 'Falta ESTABILIDAD (requerido por configuración)'
                    });
                    return false;
                }

                if (config.requiredFiles?.rotativo && !session.rotativo) {
                    newInvalidSessions.push({
                        ...session,
                        isValid: false,
                        invalidReason: 'Falta ROTATIVO (requerido por configuración)'
                    });
                    return false;
                }

                return true;
            });

            if (config.minSessionDuration && config.minSessionDuration > 0) {
                const minDur = config.minSessionDuration;
                validationResult.validSessions = validationResult.validSessions.filter(session => {
                    if (session.durationSeconds < minDur) {
                        logger.warn(`   ❌ Sesión ${session.sessionNumber} rechazada: Duración insuficiente`, {
                            sessionNumber: session.sessionNumber,
                            razon: `Duración ${session.durationSeconds}s < ${minDur}s (mínimo requerido)`,
                            duracionSegundos: session.durationSeconds,
                            duracionMinimaRequerida: minDur,
                            diferencia: `${minDur - session.durationSeconds}s por debajo del mínimo`,
                            tieneGPS: !!session.gps,
                            tieneEstabilidad: !!session.estabilidad,
                            tieneRotativo: !!session.rotativo,
                            startTime: session.startTime.toISOString(),
                            endTime: session.endTime.toISOString()
                        });
                        newInvalidSessions.push({
                            ...session,
                            isValid: false,
                            invalidReason: `Duración < ${minDur}s (${session.durationSeconds}s)`
                        });
                        return false;
                    }
                    return true;
                });
            }

            if (config.maxSessionDuration && config.maxSessionDuration > 0) {
                const maxDur = config.maxSessionDuration;
                validationResult.validSessions = validationResult.validSessions.filter(session => {
                    if (session.durationSeconds > maxDur) {
                        newInvalidSessions.push({
                            ...session,
                            isValid: false,
                            invalidReason: `Duración > ${maxDur}s (${session.durationSeconds}s)`
                        });
                        return false;
                    }
                    return true;
                });
            }

            validationResult.invalidSessions.push(...newInvalidSessions);

            if (beforeFilter !== validationResult.validSessions.length) {
                logger.info(`   → Filtrado por config: ${beforeFilter} → ${validationResult.validSessions.length} válidas (${newInvalidSessions.length} rechazadas)`);
            }
        }

        logger.info(`   → ${validationResult.validSessions.length} válidas (estructura), ${validationResult.invalidSessions.length} inválidas (estructura)`);

        // PASO 3.5: Guardar sesiones válidas en BD
        const sessionIds: string[] = [];
        let sesionesCreadasCount = 0;
        const sessionDetails: SessionDetail[] = [];
        const estadisticas = {
            gpsValido: 0,
            gpsInterpolado: 0,
            gpsSinSenal: 0,
            estabilidadValida: 0,
            rotativoValido: 0,
            totalMediciones: 0
        };

        let sesionesRechazadasPorFiltro = 0;
        const sesionesRechazadasDetalle: Array<{
            sessionNumber: number;
            razon: string;
            distancia?: number;
            velocidad?: number;
        }> = [];

        let sessionIndex = 0;
        for (const session of validationResult.validSessions) {
            try {
                const continuity = aplicarContinuidad(this.vehicleStates, vehicleId, session);
                const sessionConContinuidad = continuity.sessionAjustada;

                const mergeSessionId = existingSessionId && sessionIndex === 0 ? existingSessionId : undefined;

                const saveStart = Date.now();
                const result = await guardarSesion(
                    sessionConContinuidad,
                    vehicleId,
                    userId,
                    organizationId,
                    grupo,
                    baseDate,
                    this.vehicleStates,
                    metrics,
                    mergeSessionId,
                    config?.trainingMode
                );
                if (metrics) {
                    metrics.insertTime += Date.now() - saveStart;
                }

                const esDuplicado = !result.created && result.sessionId && result.razonOmitida?.includes('Sesión duplicada');
                if ((result.created || mergeSessionId) && result.sessionId) {
                    sessionIds.push(result.sessionId);
                    if (result.created) sesionesCreadasCount++;
                } else if (esDuplicado && config?.trainingMode && result.sessionId) {
                    sessionIds.push(result.sessionId);
                } else if (result.razonOmitida) {
                    sesionesRechazadasPorFiltro++;
                    sesionesRechazadasDetalle.push({
                        sessionNumber: sessionConContinuidad.sessionNumber,
                        razon: result.razonOmitida
                    });

                    const durationSeconds = calculateDuration(sessionConContinuidad.startTime, sessionConContinuidad.endTime);
                    sessionDetails.push({
                        sessionNumber: sessionConContinuidad.sessionNumber,
                        sessionId: '',
                        startTime: sessionConContinuidad.startTime.toISOString(),
                        endTime: sessionConContinuidad.endTime.toISOString(),
                        durationSeconds,
                        durationFormatted: formatDuration(durationSeconds),
                        measurements: 0,
                        status: 'RECHAZADA',
                        reason: result.razonOmitida,
                        continuityApplied: continuity.applied,
                        continuitySeconds: continuity.seconds,
                        continuityNotes: continuity.notes,
                        gpsInferred: false,
                        gpsInferenceNotes: result.gps.inferenceNotes || [],
                        archivos: {
                            estabilidad: sessionConContinuidad.estabilidad ? `ESTABILIDAD_${grupo.vehiculo}_${grupo.fecha}.txt` : null,
                            gps: sessionConContinuidad.gps ? `GPS_${grupo.vehiculo}_${grupo.fecha}.txt` : null,
                            rotativo: sessionConContinuidad.rotativo ? `ROTATIVO_${grupo.vehiculo}_${grupo.fecha}.txt` : null
                        }
                    });

                    logger.warn(`   ⚠️ Sesión ${sessionConContinuidad.sessionNumber} rechazada: ${result.razonOmitida}`, {
                        sessionNumber: sessionConContinuidad.sessionNumber,
                        startTime: sessionConContinuidad.startTime.toISOString(),
                        endTime: sessionConContinuidad.endTime.toISOString(),
                        tipoError: 'SIN_GPS',
                        totalRechazadas: sesionesRechazadasPorFiltro
                    });
                    sessionIndex++;
                    continue;
                }

                const gpsMeasurementCount = result.gps.count;

                if (sessionConContinuidad.gps) {
                    sessionConContinuidad.gps.measurementCount = gpsMeasurementCount;
                } else if (gpsMeasurementCount > 0) {
                    sessionConContinuidad.gps = {
                        sessionNumber: sessionConContinuidad.sessionNumber,
                        startTime: sessionConContinuidad.startTime,
                        endTime: sessionConContinuidad.endTime,
                        measurementCount: gpsMeasurementCount
                    } as unknown as import('./types/DetectedSession').DetectedSession;
                }

                const durationSeconds = calculateDuration(sessionConContinuidad.startTime, sessionConContinuidad.endTime);

                sessionDetails.push({
                    sessionNumber: sessionConContinuidad.sessionNumber,
                    sessionId: result.sessionId,
                    startTime: sessionConContinuidad.startTime.toISOString(),
                    endTime: sessionConContinuidad.endTime.toISOString(),
                    durationSeconds,
                    durationFormatted: formatDuration(durationSeconds),
                    measurements: result.measurementCount,
                    status: result.created ? 'CREADA' : 'OMITIDA',
                    reason: result.created ? 'Sesión nueva creada' : (result.razonOmitida || 'Sesión ya existía'),
                    continuityApplied: continuity.applied,
                    continuitySeconds: continuity.seconds,
                    continuityNotes: continuity.notes,
                    gpsInferred: result.gps.inferred,
                    gpsInferenceNotes: result.gps.inferenceNotes,

                    estabilidad: sessionConContinuidad.estabilidad ? {
                        fileName: `ESTABILIDAD_${grupo.vehiculo}_${grupo.fecha}.txt`,
                        sessionNumber: sessionConContinuidad.estabilidad.sessionNumber,
                        startTime: formatTime(sessionConContinuidad.estabilidad.startTime),
                        endTime: formatTime(sessionConContinuidad.estabilidad.endTime),
                        durationSeconds: calculateDuration(sessionConContinuidad.estabilidad.startTime, sessionConContinuidad.estabilidad.endTime),
                        durationFormatted: formatDuration(calculateDuration(sessionConContinuidad.estabilidad.startTime, sessionConContinuidad.estabilidad.endTime)),
                        measurements: sessionConContinuidad.estabilidad.measurementCount || 0
                    } : undefined,

                    gps: sessionConContinuidad.gps ? {
                        fileName: `GPS_${grupo.vehiculo}_${grupo.fecha}.txt`,
                        sessionNumber: sessionConContinuidad.gps.sessionNumber,
                        startTime: formatTime(sessionConContinuidad.gps.startTime),
                        endTime: formatTime(sessionConContinuidad.gps.endTime),
                        durationSeconds: calculateDuration(sessionConContinuidad.gps.startTime, sessionConContinuidad.gps.endTime),
                        durationFormatted: formatDuration(calculateDuration(sessionConContinuidad.gps.startTime, sessionConContinuidad.gps.endTime)),
                        measurements: sessionConContinuidad.gps.measurementCount || 0,
                        parsingStats: (result as { gpsParsingStats?: unknown }).gpsParsingStats ?? undefined
                    } : undefined,

                    rotativo: sessionConContinuidad.rotativo ? {
                        fileName: `ROTATIVO_${grupo.vehiculo}_${grupo.fecha}.txt`,
                        sessionNumber: sessionConContinuidad.rotativo.sessionNumber,
                        startTime: formatTime(sessionConContinuidad.rotativo.startTime),
                        endTime: formatTime(sessionConContinuidad.rotativo.endTime),
                        durationSeconds: calculateDuration(sessionConContinuidad.rotativo.startTime, sessionConContinuidad.rotativo.endTime),
                        durationFormatted: formatDuration(calculateDuration(sessionConContinuidad.rotativo.startTime, sessionConContinuidad.rotativo.endTime)),
                        measurements: sessionConContinuidad.rotativo.measurementCount || 0
                    } : undefined,

                    archivos: {
                        estabilidad: sessionConContinuidad.estabilidad ? `ESTABILIDAD_${grupo.vehiculo}_${grupo.fecha}.txt` : null,
                        gps: sessionConContinuidad.gps ? `GPS_${grupo.vehiculo}_${grupo.fecha}.txt` : null,
                        rotativo: sessionConContinuidad.rotativo ? `ROTATIVO_${grupo.vehiculo}_${grupo.fecha}.txt` : null
                    }
                });

                if (sessionConContinuidad.estabilidad) estadisticas.estabilidadValida += sessionConContinuidad.estabilidad.measurementCount;
                if (sessionConContinuidad.rotativo) estadisticas.rotativoValido += sessionConContinuidad.rotativo.measurementCount;
                if (gpsMeasurementCount > 0) {
                    estadisticas.gpsValido += gpsMeasurementCount;
                } else {
                    estadisticas.gpsSinSenal += 100;
                }

                estadisticas.totalMediciones +=
                    (sessionConContinuidad.estabilidad?.measurementCount || 0) +
                    (sessionConContinuidad.gps?.measurementCount || 0) +
                    (sessionConContinuidad.rotativo?.measurementCount || 0);

                actualizarEstadoVehiculo(this.vehicleStates, vehicleId, sessionConContinuidad.endTime, continuity.seconds, result.gps.lastPoint);

                logger.debug(`⏭️ Post-procesamiento omitido aquí (se ejecuta en UploadPostProcessor)`);

                sessionIndex++;
            } catch (error) {
                if (error.message && error.message.includes('Filtro automático')) {
                    sesionesRechazadasPorFiltro++;
                    const razonMatch = error.message.match(/Filtro automático: (.+)/);
                    const razon = razonMatch ? razonMatch[1] : error.message;

                    sesionesRechazadasDetalle.push({
                        sessionNumber: session.sessionNumber,
                        razon
                    });

                    const durationSeconds = calculateDuration(session.startTime, session.endTime);
                    sessionDetails.push({
                        sessionNumber: session.sessionNumber,
                        sessionId: '',
                        startTime: session.startTime.toISOString(),
                        endTime: session.endTime.toISOString(),
                        durationSeconds,
                        durationFormatted: formatDuration(durationSeconds),
                        measurements: 0,
                        status: 'RECHAZADA',
                        reason: razon,
                        continuityApplied: false,
                        continuitySeconds: 0,
                        continuityNotes: [],
                        gpsInferred: false,
                        gpsInferenceNotes: [],
                        archivos: {
                            estabilidad: session.estabilidad ? `ESTABILIDAD_${grupo.vehiculo}_${grupo.fecha}.txt` : null,
                            gps: session.gps ? `GPS_${grupo.vehiculo}_${grupo.fecha}.txt` : null,
                            rotativo: session.rotativo ? `ROTATIVO_${grupo.vehiculo}_${grupo.fecha}.txt` : null
                        }
                    });

                    logger.warn(`   ⚠️ Sesión ${session.sessionNumber} omitida por filtro automático: ${razon}`, {
                        sessionNumber: session.sessionNumber,
                        startTime: session.startTime.toISOString(),
                        endTime: session.endTime.toISOString(),
                        tipoError: 'FILTRO_AUTOMATICO',
                        totalRechazadas: sesionesRechazadasPorFiltro
                    });
                } else {
                    if (error.message && error.message.includes('Sesión sin GPS válido')) {
                        sesionesRechazadasPorFiltro++;
                        const razon = 'Sin GPS y sin posición previa del vehículo';

                        sesionesRechazadasDetalle.push({
                            sessionNumber: session.sessionNumber,
                            razon
                        });

                        const durationSeconds = calculateDuration(session.startTime, session.endTime);
                        sessionDetails.push({
                            sessionNumber: session.sessionNumber,
                            sessionId: '',
                            startTime: session.startTime.toISOString(),
                            endTime: session.endTime.toISOString(),
                            durationSeconds,
                            durationFormatted: formatDuration(durationSeconds),
                            measurements: 0,
                            status: 'RECHAZADA',
                            reason: razon,
                            continuityApplied: false,
                            continuitySeconds: 0,
                            continuityNotes: [],
                            gpsInferred: false,
                            gpsInferenceNotes: [],
                            archivos: {
                                estabilidad: session.estabilidad ? `ESTABILIDAD_${grupo.vehiculo}_${grupo.fecha}.txt` : null,
                                gps: session.gps ? `GPS_${grupo.vehiculo}_${grupo.fecha}.txt` : null,
                                rotativo: session.rotativo ? `ROTATIVO_${grupo.vehiculo}_${grupo.fecha}.txt` : null
                            }
                        });

                        logger.warn(`   ⚠️ Sesión ${session.sessionNumber} rechazada: ${razon}`, {
                            sessionNumber: session.sessionNumber,
                            startTime: session.startTime.toISOString(),
                            endTime: session.endTime.toISOString(),
                            tipoError: 'SIN_GPS',
                            totalRechazadas: sesionesRechazadasPorFiltro
                        });
                    } else {
                        logger.error(`   ❌ Error guardando sesión ${session.sessionNumber}:`, {
                            error: error.message,
                            stack: error.stack,
                            sessionNumber: session.sessionNumber,
                            tipoError: 'ERROR_PROCESAMIENTO'
                        });
                    }
                }
            }
        }

        if (sesionesRechazadasPorFiltro > 0) {
            logger.warn(`   📊 RESUMEN FILTRO AUTOMÁTICO: ${sesionesRechazadasPorFiltro} sesión(es) rechazada(s)`, {
                totalRechazadas: sesionesRechazadasPorFiltro,
                totalValidas: sessionIds.length,
                porcentajeRechazadas: ((sesionesRechazadasPorFiltro / (sesionesRechazadasPorFiltro + sessionIds.length)) * 100).toFixed(1) + '%',
                detalles: sesionesRechazadasDetalle.map(s => {
                    const d = s as { sessionNumber: number; razon: string; distanciaMetros?: number; velocidadMaximaKmh?: number; distancia?: number; velocidad?: number };
                    const dist = d.distanciaMetros ?? d.distancia;
                    const vel = d.velocidadMaximaKmh ?? d.velocidad;
                    return {
                        sesion: d.sessionNumber,
                        razon: d.razon,
                        distancia: dist != null ? `${Number(dist).toFixed(0)}m` : 'N/A',
                        velocidad: vel != null ? `${Number(vel).toFixed(1)} km/h` : 'N/A'
                    };
                })
            });
        }

        for (const invalidSession of validationResult.invalidSessions) {
            const durationSeconds = calculateDuration(invalidSession.startTime, invalidSession.endTime);

            sessionDetails.push({
                sessionNumber: invalidSession.sessionNumber,
                sessionId: '',
                startTime: invalidSession.startTime.toISOString(),
                endTime: invalidSession.endTime.toISOString(),
                durationSeconds,
                durationFormatted: formatDuration(durationSeconds),
                measurements: 0,
                status: 'OMITIDA',
                reason: invalidSession.invalidReason || 'Sesión inválida',
                continuityApplied: false,
                continuitySeconds: 0,
                continuityNotes: [],

                archivos: {
                    estabilidad: invalidSession.estabilidad ? `ESTABILIDAD_${grupo.vehiculo}_${grupo.fecha}.txt` : null,
                    gps: invalidSession.gps ? `GPS_${grupo.vehiculo}_${grupo.fecha}.txt` : null,
                    rotativo: invalidSession.rotativo ? `ROTATIVO_${grupo.vehiculo}_${grupo.fecha}.txt` : null
                }
            });
        }

        const groupResult: ProcessingResult = {
            filesProcessed: [
                grupo.archivos.estabilidad,
                grupo.archivos.gps,
                grupo.archivos.rotativo
            ].filter(Boolean).length,
            sesionesCreadas: sesionesCreadasCount,
            sesionesOmitidas: validationResult.invalidSessions.length,
            sesionesRechazadasPorFiltro,
            sessionIds,
            sessionDetails,
            estadisticas,
            problemas: [
                ...validationResult.invalidSessions.map(s => ({
                    archivo: `Sesión ${s.sessionNumber}`,
                    error: s.invalidReason || 'Sin detalle de validación',
                    tipo: 'INVALIDA_ESTRUCTURA',
                    startTime: s.startTime?.toISOString(),
                    endTime: s.endTime?.toISOString(),
                    durationSeconds: s.durationSeconds,
                    filesInvolved: [
                        s.estabilidad ? 'ESTABILIDAD' : null,
                        s.gps ? 'GPS' : null,
                        s.rotativo ? 'ROTATIVO' : null,
                    ].filter(Boolean),
                })),
                ...sesionesRechazadasDetalle.map(s => ({
                    archivo: `Sesión ${s.sessionNumber}`,
                    error: s.razon,
                    tipo: 'RECHAZADA_FILTRO_AUTOMATICO',
                    distancia: s.distancia,
                    velocidad: s.velocidad,
                }))
            ],
            warnings: (correlationResult.warnings || []).map(w => {
                const match = w.match(/^Sesi[oó]n\s+(\d+):\s*(.*)/i);
                if (match) {
                    const sessionNum = parseInt(match[1]);
                    const cs = correlationResult.correlatedSessions?.find(s => s.sessionNumber === sessionNum);
                    return {
                        session: sessionNum,
                        message: match[2],
                        startTime: cs?.startTime?.toISOString(),
                        endTime: cs?.endTime?.toISOString(),
                        filesInvolved: cs ? [
                            cs.estabilidad ? 'ESTABILIDAD' : null,
                            cs.gps ? 'GPS' : null,
                            cs.rotativo ? 'ROTATIVO' : null,
                        ].filter(Boolean) : undefined,
                    };
                }
                return { session: null, message: w };
            })
        };

        // PIPELINE TRACKING: marcar todos los eventos del grupo como COMPLETED.
        const groupProcessingTime = Date.now() - groupStartedAt;
        // Finalize phase timings: record the last phase duration + create its PipelineStep
        const finalPhaseEnd = Date.now();
        const finalPhaseDuration = finalPhaseEnd - lastPhaseTs;
        phaseTimings[lastPhaseName] = finalPhaseDuration;
        phaseTimings.result = 0;
        for (const eventId of trackingEventIds.values()) {
            try {
                await prisma.pipelineStep.create({
                    data: {
                        processingEventId: eventId,
                        phase: lastPhaseName,
                        status: 'COMPLETED',
                        durationMs: finalPhaseDuration,
                        startedAt: new Date(lastPhaseTs),
                        completedAt: new Date(finalPhaseEnd)
                    }
                });
                await prisma.pipelineStep.create({
                    data: {
                        processingEventId: eventId,
                        phase: 'result',
                        status: 'COMPLETED',
                        durationMs: 0,
                        dataPoints: estadisticas.totalMediciones,
                        startedAt: new Date(finalPhaseEnd),
                        completedAt: new Date(finalPhaseEnd)
                    }
                });
            } catch (stepErr) {
                logger.warn('pipeline.step.final_create_failed', {
                    eventId,
                    error: stepErr instanceof Error ? stepErr.message : String(stepErr)
                });
            }
        }
        // Query severity breakdown from stability_events for the sessions we just created
        // Query severity + type breakdown from stability_events
        let severityBreakdown: { leve: number; moderada: number; grave: number } | undefined;
        let incidentsByType: Array<{ type: string; severity: string; count: number }> | undefined;
        // Query speed violations
        let speedViolations: { total: number; byRoadType: Record<string, number>; avgExcess: number; maxExcess: number; maxSpeed: number } | undefined;

        if (sessionIds.length > 0) {
            try {
                // Severity totals
                const sevCounts = await prisma.stability_events.groupBy({
                    by: ['severity'],
                    where: { session_id: { in: sessionIds } },
                    _count: { severity: true }
                });
                severityBreakdown = { leve: 0, moderada: 0, grave: 0 };
                for (const row of sevCounts) {
                    const sev = (row.severity || 'LEVE').toUpperCase();
                    if (sev === 'GRAVE') severityBreakdown.grave = row._count.severity;
                    else if (sev === 'MODERADA') severityBreakdown.moderada = row._count.severity;
                    else severityBreakdown.leve = row._count.severity;
                }

                // Incidents grouped by type + severity
                const typeSevCounts = await prisma.stability_events.groupBy({
                    by: ['type', 'severity'],
                    where: { session_id: { in: sessionIds } },
                    _count: { id: true }
                });
                // Parse composite types ("SEVERITY:tipo1,tipo2,...") → count each tipo individually
                const expandedMap = new Map<string, number>();
                for (const row of typeSevCounts) {
                    const rawType = row.type;
                    const severity = (row.severity || 'LEVE').toUpperCase();
                    const count = row._count.id;
                    let tipos: string[];
                    if (rawType.includes(':')) {
                        const afterColon = rawType.split(':').slice(1).join(':');
                        tipos = afterColon.split(',').map(t => t.trim()).filter(Boolean);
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
                incidentsByType = Array.from(expandedMap.entries()).map(([key, count]) => {
                    const [type, severity] = key.split('|');
                    return { type, severity, count };
                });
            } catch (sevErr) {
                logger.warn('pipeline.tracking.severity_query_failed', {
                    error: sevErr instanceof Error ? sevErr.message : String(sevErr)
                });
            }

            // Speed violations
            try {
                const violations = await prisma.speedViolation.findMany({
                    where: { sessionId: { in: sessionIds } },
                    select: { speed: true, speedLimit: true, excess: true, roadType: true }
                });
                if (violations.length > 0) {
                    const byRoadType: Record<string, number> = {};
                    let totalExcess = 0;
                    let maxExcess = 0;
                    let maxSpeed = 0;
                    for (const v of violations) {
                        const rt = v.roadType || 'desconocida';
                        byRoadType[rt] = (byRoadType[rt] || 0) + 1;
                        const exc = v.excess ?? 0;
                        totalExcess += exc;
                        if (exc > maxExcess) maxExcess = exc;
                        if ((v.speed ?? 0) > maxSpeed) maxSpeed = v.speed ?? 0;
                    }
                    speedViolations = {
                        total: violations.length,
                        byRoadType,
                        avgExcess: Math.round(totalExcess / violations.length),
                        maxExcess: Math.round(maxExcess),
                        maxSpeed: Math.round(maxSpeed)
                    };
                }
            } catch (spdErr) {
                logger.warn('pipeline.tracking.speed_violations_query_failed', {
                    error: spdErr instanceof Error ? spdErr.message : String(spdErr)
                });
            }
        }

        const completeMetadata = {
            step: 'result',
            phaseTimings: { ...phaseTimings },
            sesionesCreadas: sesionesCreadasCount,
            sesionesOmitidas: validationResult.invalidSessions.length,
            sesionesRechazadasPorFiltro,
            sessionIds,
            // Counts (backward compatible)
            problemasCount: groupResult.problemas.length,
            warningsCount: (groupResult.warnings || []).length,
            // Detail arrays — the real operational data
            problemas: groupResult.problemas,           // { archivo, error, tipo }[]
            warnings: groupResult.warnings || [],       // string[]
            // Estadísticas desglosadas (no solo totalMediciones)
            estadisticas: {
                gpsValido: estadisticas.gpsValido,
                gpsInterpolado: estadisticas.gpsInterpolado,
                gpsSinSenal: estadisticas.gpsSinSenal,
                estabilidadValida: estadisticas.estabilidadValida,
                rotativoValido: estadisticas.rotativoValido,
                totalMediciones: estadisticas.totalMediciones
            },
            // Correlation quality metrics
            correlationStats: correlationResult?.stats ? {
                avgTimeDiff: correlationResult.stats.avgTimeDiff,
                maxTimeDiff: correlationResult.stats.maxTimeDiff,
                minTimeDiff: correlationResult.stats.minTimeDiff
            } : undefined,
            // Severity breakdown from stability_events (LEVE/MODERADA/GRAVE)
            severityBreakdown,
            // Incidents by type+severity (drillable)
            incidentsByType,
            // Speed violations from speed_violations table
            speedViolations
        };
        for (const eventId of trackingEventIds.values()) {
            try {
                await this.trackingService.completeProcessing(
                    eventId,
                    estadisticas.totalMediciones,
                    groupProcessingTime,
                    completeMetadata
                );
            } catch (trackingErr) {
                logger.warn('pipeline.tracking.complete_failed', {
                    eventId,
                    error: trackingErr instanceof Error ? trackingErr.message : String(trackingErr)
                });
            }
        }

        // EXPECTED VS ACTUAL: persist file completeness comparison
        try {
            const expectedTypes = ['ESTABILIDAD', 'GPS', 'ROTATIVO'];
            const actualTypes = [...trackingEventIds.keys()];
            const actualFiles: Record<string, string | null> = {};
            const missingTypes: string[] = [];
            const extraTypes: string[] = [];
            for (const t of expectedTypes) {
                if (trackingEventIds.has(t as TrackedFileType)) {
                    actualFiles[t.toLowerCase()] = `${t}_${grupo.vehiculo}_${grupo.fecha}.txt`;
                } else {
                    actualFiles[t.toLowerCase()] = null;
                    missingTypes.push(t.toLowerCase());
                }
            }
            for (const t of actualTypes) {
                if (!expectedTypes.includes(t)) {
                    extraTypes.push(t.toLowerCase());
                }
            }
            const matchStatus = missingTypes.length === 0 && extraTypes.length === 0
                ? 'FULL_MATCH'
                : missingTypes.length === expectedTypes.length
                    ? 'MISSING_ALL'
                    : extraTypes.length > 0 && missingTypes.length === 0
                        ? 'UNEXPECTED'
                        : 'PARTIAL';
            const [year, month, day] = [
                parseInt(grupo.fecha.substring(0, 4)),
                parseInt(grupo.fecha.substring(4, 6)),
                parseInt(grupo.fecha.substring(6, 8))
            ];
            const compDate = new Date(year, month - 1, day);
            const firstSessionId = sessionIds.length > 0 ? sessionIds[0] : null;
            await prisma.expectedVsActualComparison.upsert({
                where: { vehicleId_date: { vehicleId, date: compDate } },
                create: {
                    vehicleId,
                    organizationId,
                    date: compDate,
                    expectedFiles: Object.fromEntries(expectedTypes.map(t => [t.toLowerCase(), true])),
                    actualFiles,
                    sessionId: firstSessionId,
                    matchStatus,
                    missingTypes,
                    extraTypes
                },
                update: {
                    actualFiles,
                    sessionId: firstSessionId,
                    matchStatus,
                    missingTypes,
                    extraTypes
                }
            });
        } catch (compErr) {
            logger.warn('pipeline.expected_vs_actual_failed', {
                vehicleId,
                error: compErr instanceof Error ? compErr.message : String(compErr)
            });
        }

        return groupResult;
        } catch (groupError) {
            // PIPELINE TRACKING: marcar todos los eventos del grupo como FAILED y propagar.
            const errorMessage = groupError instanceof Error ? groupError.message : String(groupError);
            const failTs = Date.now();
            for (const eventId of trackingEventIds.values()) {
                try {
                    // Record the failed phase as a PipelineStep
                    await prisma.pipelineStep.create({
                        data: {
                            processingEventId: eventId,
                            phase: lastPhaseName,
                            status: 'FAILED',
                            durationMs: failTs - lastPhaseTs,
                            errorMessage,
                            startedAt: new Date(lastPhaseTs),
                            completedAt: new Date(failTs)
                        }
                    });
                    await this.trackingService.failProcessing(eventId, errorMessage, 'GROUP_PROCESSING_ERROR', {
                        step: 'failed',
                        groupKey: `${grupo.vehiculo}_${grupo.fecha}`
                    });
                } catch (trackingErr) {
                    logger.warn('pipeline.tracking.fail_failed', {
                        eventId,
                        error: trackingErr instanceof Error ? trackingErr.message : String(trackingErr)
                    });
                }
            }
            throw groupError;
        }
    }

    /**
     * Agrupa archivos por vehículo y fecha
     */
    private agruparArchivos(archivos: ArchivoSubida[]): GrupoArchivos[] {
        const grupos = new Map<string, GrupoArchivos>();

        for (const archivo of archivos) {
            const match = archivo.nombre.match(/^(ESTABILIDAD|GPS|ROTATIVO|CAN)_([A-Z0-9]+)_(\d{8})\.txt$/i);

            if (!match) {
                logger.warn(`Nombre de archivo no reconocido: ${archivo.nombre}`);
                continue;
            }

            const [, tipo, vehiculo, fecha] = match;

            const year = parseInt(fecha.substring(0, 4));
            const month = parseInt(fecha.substring(4, 6));

            if (year < 2025 || (year === 2025 && month < 9)) {
                logger.info(`   ⏭️  Archivo ignorado (anterior a sept 2025): ${archivo.nombre}`);
                continue;
            }

            const key = `${vehiculo}_${fecha}`;

            if (!grupos.has(key)) {
                grupos.set(key, {
                    vehiculo,
                    fecha,
                    archivos: {}
                });
            }

            const grupo = grupos.get(key)!;

            switch (tipo.toUpperCase()) {
                case 'ESTABILIDAD':
                    grupo.archivos.estabilidad = archivo.buffer;
                    break;
                case 'GPS':
                    grupo.archivos.gps = archivo.buffer;
                    break;
                case 'ROTATIVO':
                    grupo.archivos.rotativo = archivo.buffer;
                    break;
                case 'CAN':
                    grupo.archivos.can = archivo.buffer;
                    break;
            }
        }

        return Array.from(grupos.values());
    }

    /**
     * ✅ POST-PROCESAMIENTO AUTOMÁTICO (MANDAMIENTO M9.2)
     * Ejecuta el procesamiento automático después de crear cada sesión
     */
    private async ejecutarPostProcesamiento(sessionId: string): Promise<void> {
        logger.info(`🔄 Iniciando post-procesamiento para sesión: ${sessionId}`);

        try {
            // 1. ✅ EVENTOS DE ESTABILIDAD (Detector Canónico)
            try {
                const { EventDetectorWithGPS } = await import('../EventDetectorWithGPS');
                const eventDetector = new EventDetectorWithGPS();
                const resultado = await eventDetector.detectarYGuardarEventos(sessionId);
                logger.info(`✅ ${resultado.guardados} eventos de estabilidad guardados de ${resultado.total} detectados para sesión ${sessionId}`);
            } catch (error) {
                logger.warn(`⚠️ Error generando eventos de estabilidad para sesión ${sessionId}:`, error?.message);
            }

            // 2. ✅ SEGMENTOS DE CLAVES OPERACIONALES
            try {
                const { generateOperationalSegments } = await import('../OperationalKeyCalculator');
                const segmentos = await generateOperationalSegments(sessionId);
                logger.info(`✅ ${segmentos.length} segmentos de claves generados para sesión ${sessionId}`);
            } catch (error) {
                logger.warn(`⚠️ Error calculando segmentos de claves para sesión ${sessionId}:`, error?.message);
            }

            // 3. ✅ EXCESOS DE VELOCIDAD (HABILITADO)
            try {
                const { detectarExcesosSesion, computeConfirmationStatusAndReasons } = await import('../speedAnalyzer');

                const session = await prisma.session.findUnique({
                    where: { id: sessionId },
                    select: {
                        vehicleId: true,
                        organizationId: true
                    }
                });

                const { excesos } = await detectarExcesosSesion(sessionId, undefined, undefined, {
                    organizationId: session?.organizationId ?? undefined
                });

                if (excesos.length > 0) {
                    if (session) {
                        const geofences = await prisma.geofence.findMany({
                            where: {
                                organizationId: session.organizationId,
                                enabled: true
                            },
                            select: {
                                type: true,
                                geometryCenter: true,
                                geometryRadius: true,
                                geometry: true
                            }
                        });

                        const speedViolationsData: Prisma.SpeedViolationCreateManyInput[] = [];
                        let descartadasPorGeocerca = 0;

                        const geocercasCheck = mapGeofencesToCheck(geofences);

                        for (let idx = 0; idx < excesos.length; idx++) {
                            const exceso = excesos[idx];
                            const lon = Number(exceso.lon);
                            const lat = Number(exceso.lat);

                            if (isNaN(lon) || isNaN(lat) || !isFinite(lon) || !isFinite(lat) ||
                                lat < -90 || lat > 90 || lon < -180 || lon > 180) {
                                continue;
                            }

                            if (geocercasCheck.length > 0 && puntoDentroAlgunaGeocerca(lat, lon, geocercasCheck)) {
                                logger.debug(`🚫 Exceso de velocidad descartado (dentro de geocerca): ${exceso.velocidad} km/h en (${exceso.lat}, ${exceso.lon})`);
                                descartadasPorGeocerca++;
                                continue;
                            }

                            const violationContent = `${sessionId}_${exceso.timestamp.getTime()}_${exceso.lat}_${exceso.lon}`;
                            const d = exceso.decision;
                            const { confirmationStatus, reasonCodes } = computeConfirmationStatusAndReasons(exceso);
                            speedViolationsData.push({
                                id: generateDeterministicUUID(violationContent),
                                sessionId: sessionId,
                                timestamp: exceso.timestamp,
                                lat: exceso.lat,
                                lon: exceso.lon,
                                speed: exceso.velocidad,
                                speedLimit: exceso.limite,
                                excess: exceso.exceso,
                                violationType: exceso.severidad === 'GRAVE' ? 'grave' : exceso.severidad === 'MODERADA' ? 'moderada' : 'leve',
                                roadType: exceso.tipoVia || 'unknown',
                                rotativoOn: exceso.rotativoOn || false,
                                inPark: false,
                                vehicleId: session.vehicleId,
                                organizationId: session.organizationId,
                                confidence: exceso.limitSource === 'osm' ? 'high' : exceso.limitSource === 'heuristic' ? 'medium' : 'low',
                                source: exceso.limitSource ?? 'unknown',
                                limitSource: d?.source ?? exceso.limitSource ?? undefined,
                                ruleApplied: d?.ruleApplied ?? undefined,
                                rawOsmTags: d?.rawOsmTags ?? undefined,
                                valhallaSnippet: d?.valhallaSnippet ?? undefined,
                                valhallaRoadClass: exceso.matchQuality?.roadClass ?? undefined,
                                matchDistance: exceso.matchQuality?.matchDistance ?? undefined,
                                matchType: exceso.matchQuality?.matchType ?? undefined,
                                gpsHdop: exceso.gpsHdop ?? undefined,
                                gpsNumSats: exceso.gpsNumSats ?? undefined,
                                gpsFix: exceso.gpsFix ?? undefined,
                                gpsQuality: exceso.gpsQuality ?? undefined,
                                speedQuality: exceso.speedQuality ?? undefined,
                                confirmationStatus,
                                reasonCodes: reasonCodes.length > 0 ? reasonCodes : undefined,
                                analysisVersion: 'v2.2',
                                startTime: exceso.timestamp,
                                endTime: exceso.timestamp
                            });
                        }

                        if (speedViolationsData.length > 0) {
                            try {
                                if (prisma.speedViolation) {
                                    await prisma.speedViolation.deleteMany({
                                        where: { sessionId: sessionId }
                                    });
                                } else {
                                    await prisma.$executeRaw`
                                        DELETE FROM speed_violations
                                        WHERE "sessionId" = ${sessionId}
                                    `;
                                }
                            } catch (deleteError) {
                                logger.debug(`⚠️ Error eliminando excesos previos para sesión ${sessionId}:`, deleteError?.message);
                            }

                            try {
                                if (prisma.speedViolation) {
                                    await prisma.speedViolation.createMany({
                                        data: speedViolationsData,
                                        skipDuplicates: true
                                    });
                                } else {
                                    for (const violation of speedViolationsData) {
                                        await prisma.$executeRaw`
                                            INSERT INTO speed_violations (
                                                id, "sessionId", timestamp, lat, lon, speed, "speedLimit", excess,
                                                "violationType", "roadType", "rotativoOn", "inPark", "vehicleId",
                                                "organizationId", confidence, source
                                            ) VALUES (
                                                ${violation.id}::uuid, ${violation.sessionId}::uuid, ${violation.timestamp},
                                                ${violation.lat}, ${violation.lon}, ${violation.speed}, ${violation.speedLimit},
                                                ${violation.excess}, ${violation.violationType}, ${violation.roadType},
                                                ${violation.rotativoOn}, ${violation.inPark}, ${violation.vehicleId}::uuid,
                                                ${violation.organizationId}::uuid, ${violation.confidence}, ${violation.source}
                                            )
                                            ON CONFLICT (id) DO NOTHING
                                        `;
                                    }
                                }
                            } catch (createError) {
                                if (createError?.code === 'P2002') {
                                    logger.debug(`ℹ️ Excesos duplicados para sesión ${sessionId}, omitiendo.`);
                                } else {
                                    throw createError;
                                }
                            }

                            logger.info(`✅ ${speedViolationsData.length} excesos de velocidad guardados para sesión ${sessionId} (${descartadasPorGeocerca} descartados por estar en geocercas)`);
                        } else {
                            logger.info(`✅ ${descartadasPorGeocerca} excesos de velocidad descartados (todos dentro de geocercas)`);
                        }

                        logger.info(`✅ ${excesos.length} excesos de velocidad guardados para sesión ${sessionId}`);
                    }
                } else {
                    logger.debug(`   ℹ️ No se detectaron excesos de velocidad para sesión ${sessionId}`);
                }
            } catch (error) {
                logger.warn(`⚠️ Error analizando excesos de velocidad para sesión ${sessionId}:`, error?.message);
            }

            logger.info(`✅ Post-procesamiento completado para sesión ${sessionId}`);

        } catch (error) {
            logger.error(`❌ Error crítico en post-procesamiento para sesión ${sessionId}:`, error?.message);
        }
    }
}

// Exportar instancia singleton
export const unifiedFileProcessorV2 = new UnifiedFileProcessorV2();
