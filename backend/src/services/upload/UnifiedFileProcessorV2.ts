/**
 * 🔄 PROCESADOR UNIFICADO DE ARCHIVOS V2
 * 
 * Nueva implementación con arquitectura robusta y reglas estructuradas.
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

/**
 * Genera un UUID determinístico a partir de un string
 * Usa SHA-256 hash y convierte a formato UUID v4
 * ✅ CORRECCIÓN: Asegurar que el UUID generado sea válido para PostgreSQL
 */
function generateDeterministicUUID(content: string): string {
    const hash = createHash('sha256').update(content).digest('hex');
    // Tomar los primeros 32 caracteres y formatear como UUID v4
    // Formato UUID v4: xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx
    // donde y es 8, 9, A, o B (variante)
    // ✅ CORRECCIÓN: Asegurar que el variant field (4to grupo) tenga primer dígito 8, 9, A, o B
    const variantByte = parseInt(hash.substring(16, 18), 16);
    // Variant bits: bit 7 = 1, bit 6 = 0
    // Esto da valores 0x80-0xBF, pero necesitamos asegurar que el primer hex digit sea 8, 9, A, o B
    // Máscara: & 0x3f (mantiene bits 0-5) | 0x80 (fija bit 7 = 1, bit 6 = 0)
    const variantValue = (variantByte & 0x3f) | 0x80; // 0x80-0xBF
    // ✅ VERIFICACIÓN: Asegurar que el primer hex digit sea 8, 9, A, o B
    // Si el valor es 0xC0-0xBF, ajustar a 0x80-0xBF
    const adjustedVariant = variantValue > 0xBF ? (variantValue & 0x3f) | 0x80 : variantValue;

    const uuid = [
        hash.substring(0, 8),
        hash.substring(8, 12),
        '4' + hash.substring(13, 16), // Versión 4
        adjustedVariant.toString(16).padStart(2, '0') + hash.substring(18, 20), // Variante (8, 9, A, o B)
        hash.substring(20, 32)
    ].join('-');

    // ✅ VALIDACIÓN: Verificar que el UUID generado sea válido
    const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
    if (!uuidRegex.test(uuid)) {
        logger.error(`❌ UUID generado inválido: ${uuid} (contenido: ${content})`);
        // Fallback: generar UUID aleatorio si el determinístico falla
        return randomUUID();
    }

    return uuid;
}

// Parsers robustos existentes
import { GPSPoint, interpolarGPS, parseGPSRobust } from '../parsers/RobustGPSParser';
import { RotativoMeasurement, parseRotativoRobust } from '../parsers/RobustRotativoParser';
import { StabilityMeasurement, parseEstabilidadRobust } from '../parsers/RobustStabilityParser';

// ✅ NUEVO: Utilidades y configuración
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

interface VehicleStateInfo {
    lastEndTime: Date | null;
    accumulatedContinuitySeconds: number;
    lastKnownPosition?: {
        latitude: number;
        longitude: number;
        altitude?: number;
        timestamp: Date;
        source: 'GPS' | 'INFERRED';
    };
}

interface ContinuityResult {
    sessionAjustada: CorrelatedSession;
    applied: boolean;
    seconds: number;
    notes: string[];
}

/**
 * Tamaño del primer batch de metadata incluido en la misma transacción que la sesión (PR-M2.5-1 atomicidad).
 * Verificación: ver docs/00-GENERAL/PIPELINE-UPLOAD-M2.5.md (sesión + ≥1 GPS en tx; measurementCount coherente).
 */
const FIRST_METADATA_BATCH_SIZE = 100;

export class UnifiedFileProcessorV2 {
    private readonly CONTINUITY_MAX_GAP_SECONDS = 30 * 60; // 30 minutos
    private readonly CONTINUITY_RESET_SECONDS = 4 * 60 * 60; // 4 horas
    private vehicleStates: Record<string, VehicleStateInfo> = {};

    /**
     * Procesa un conjunto de archivos (entrada principal)
     */
    async procesarArchivos(
        archivos: ArchivoSubida[],
        organizationId: string,
        userId: string,
        customConfig?: ProcessingConfig, // ✅ NUEVO: Configuración personalizada del frontend
        existingSessionId?: string // ✅ TRAINING: Merge into existing session instead of creating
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

        // ✅ MEJORA: Métricas de performance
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

        // ✅ NUEVO: Aplicar configuración personalizada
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

            // ✅ NUEVO: Filtrar por vehículos permitidos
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

            // ✅ NUEVO: Filtrar por fechas permitidas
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
            const sessionDetails: SessionDetail[] = []; // ✅ NUEVO: Acumular sessionDetails
            const estadisticas = {
                gpsValido: 0,
                gpsInterpolado: 0,
                gpsSinSenal: 0,
                estabilidadValida: 0,
                rotativoValido: 0,
                totalMediciones: 0
            };

            // ✅ NUEVO: Contador total de sesiones rechazadas por filtro automático
            let totalSesionesRechazadasPorFiltro = 0;
            // ✅ MEJORA: Contador y resumen de sesiones omitidas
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
                        config, // ✅ NUEVO: Pasar config al procesarGrupo
                        metrics, // ✅ MEJORA: Pasar métricas para acumular
                        existingSessionId // ✅ TRAINING: Merge into existing session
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

                    // ✅ NUEVO: Acumular sesiones rechazadas por filtro
                    if (resultado.sesionesRechazadasPorFiltro) {
                        totalSesionesRechazadasPorFiltro += resultado.sesionesRechazadasPorFiltro;
                    }

                    // ✅ MEJORA: Acumular sesiones omitidas y agrupar por razón
                    if (resultado.sesionesOmitidas) {
                        totalSesionesOmitidas += resultado.sesionesOmitidas;
                    }

                    // ✅ NUEVO: Acumular sessionDetails de cada grupo
                    if (resultado.sessionDetails && resultado.sessionDetails.length > 0) {
                        sessionDetails.push(...resultado.sessionDetails);

                        // ✅ MEJORA: Agrupar sesiones omitidas por razón
                        resultado.sessionDetails
                            .filter((s) => s.status === 'OMITIDA' && s.reason)
                            .forEach((s) => {
                                const razon = s.reason || 'Razón desconocida';
                                sesionesOmitidasPorRazon.set(razon, (sesionesOmitidasPorRazon.get(razon) || 0) + 1);
                            });
                    }

                    // Acumular estadísticas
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

            // ✅ MEJORA: Log métricas de performance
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

            // ✅ MEJORA: Alertar si procesamiento es lento
            if (processingTimeMs > 60000) { // > 1 minuto
                logger.warn(`⚠️ Procesamiento lento detectado: ${processingTimeMs}ms (${(processingTimeMs / 1000).toFixed(1)}s)`);
            }

            // ✅ MEJORA: Resumen detallado de sesiones omitidas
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
                sesionesOmitidas: totalSesionesOmitidas, // ✅ MEJORA: Incluir total de omitidas
                sesionesRechazadasPorFiltro: totalSesionesRechazadasPorFiltro, // ✅ NUEVO: Total rechazadas por filtro
                sessionIds,
                sessionDetails, // ✅ NUEVO: Devolver detalles de sesiones
                estadisticas,
                problemas,
                warnings,
                processingTimeMs,
                metrics, // ✅ MEJORA: Incluir métricas en respuesta
                // ✅ MEJORA: Incluir resumen de sesiones omitidas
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
        config?: ProcessingConfig, // ✅ NUEVO: Configuración personalizada
        metrics?: { parseTime: number; insertTime: number; postProcessTime: number }, // ✅ MEJORA: Métricas compartidas
        existingSessionId?: string // ✅ TRAINING: Merge into existing session
    ): Promise<ProcessingResult> {
        logger.info(`📦 Procesando grupo: ${grupo.vehiculo} - ${grupo.fecha}`);

        // PASO 3.1: Buscar o crear vehículo
        const vehicleId = await ForeignKeyValidator.getOrCreateVehicle(
            grupo.vehiculo,
            organizationId
        );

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

        // Fecha base para parsear (YYYYMMDD → Date)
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

        // ✅ DEBUG: Ver qué archivos existen en el grupo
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

        // ✅ NUEVO: Aplicar filtros de configuración
        if (config) {
            const beforeFilter = validationResult.validSessions.length;
            const newInvalidSessions: CorrelatedSession[] = [];

            // Filtrar por archivos obligatorios
            validationResult.validSessions = validationResult.validSessions.filter(session => {
                // GPS obligatorio
                if (config.requiredFiles?.gps && !session.gps) {
                    logger.info(`   ❌ Sesión ${session.sessionNumber} rechazada: Falta GPS`);
                    newInvalidSessions.push({
                        ...session,
                        isValid: false,
                        invalidReason: 'Falta GPS (requerido por configuración)'
                    });
                    return false;
                }

                // ESTABILIDAD obligatorio
                if (config.requiredFiles?.estabilidad && !session.estabilidad) {
                    newInvalidSessions.push({
                        ...session,
                        isValid: false,
                        invalidReason: 'Falta ESTABILIDAD (requerido por configuración)'
                    });
                    return false;
                }

                // ROTATIVO obligatorio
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

            // Filtrar por duración mínima
            if (config.minSessionDuration && config.minSessionDuration > 0) {
                validationResult.validSessions = validationResult.validSessions.filter(session => {
                    if (session.durationSeconds < config.minSessionDuration) {
                        // ✅ MEJORADO: Logging detallado de sesión rechazada por duración
                        logger.warn(`   ❌ Sesión ${session.sessionNumber} rechazada: Duración insuficiente`, {
                            sessionNumber: session.sessionNumber,
                            razon: `Duración ${session.durationSeconds}s < ${config.minSessionDuration}s (mínimo requerido)`,
                            duracionSegundos: session.durationSeconds,
                            duracionMinimaRequerida: config.minSessionDuration,
                            diferencia: `${config.minSessionDuration - session.durationSeconds}s por debajo del mínimo`,
                            tieneGPS: !!session.gps,
                            tieneEstabilidad: !!session.estabilidad,
                            tieneRotativo: !!session.rotativo,
                            startTime: session.startTime.toISOString(),
                            endTime: session.endTime.toISOString()
                        });
                        newInvalidSessions.push({
                            ...session,
                            isValid: false,
                            invalidReason: `Duración < ${config.minSessionDuration}s (${session.durationSeconds}s)`
                        });
                        return false;
                    }
                    return true;
                });
            }

            // Filtrar por duración máxima
            if (config.maxSessionDuration && config.maxSessionDuration > 0) {
                validationResult.validSessions = validationResult.validSessions.filter(session => {
                    if (session.durationSeconds > config.maxSessionDuration) {
                        newInvalidSessions.push({
                            ...session,
                            isValid: false,
                            invalidReason: `Duración > ${config.maxSessionDuration}s (${session.durationSeconds}s)`
                        });
                        return false;
                    }
                    return true;
                });
            }

            // Agregar sesiones filtradas a las inválidas
            validationResult.invalidSessions.push(...newInvalidSessions);

            if (beforeFilter !== validationResult.validSessions.length) {
                logger.info(`   → Filtrado por config: ${beforeFilter} → ${validationResult.validSessions.length} válidas (${newInvalidSessions.length} rechazadas)`);
            }
        }

        logger.info(`   → ${validationResult.validSessions.length} válidas (estructura), ${validationResult.invalidSessions.length} inválidas (estructura)`);

        // PASO 3.5: Guardar sesiones válidas en BD
        const sessionIds: string[] = [];
        let sesionesCreadasCount = 0; // Solo sesiones nuevas (no duplicados)
        const sessionDetails: SessionDetail[] = []; // ✅ NUEVO: Detalles por sesión
        const estadisticas = {
            gpsValido: 0,
            gpsInterpolado: 0,
            gpsSinSenal: 0,
            estabilidadValida: 0,
            rotativoValido: 0,
            totalMediciones: 0
        };

        // ✅ NUEVO: Contador de sesiones rechazadas por filtro automático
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
                const continuity = this.aplicarContinuidad(vehicleId, session);
                const sessionConContinuidad = continuity.sessionAjustada;

                // ✅ TRAINING: Use existingSessionId for first session when merging
                const mergeSessionId = existingSessionId && sessionIndex === 0 ? existingSessionId : undefined;

                // ✅ MEJORA: Medir tiempo de guardado
                const saveStart = Date.now();
                const result = await this.guardarSesion(
                    sessionConContinuidad,
                    vehicleId,
                    userId,
                    organizationId,
                    grupo,
                    baseDate,
                    metrics, // ✅ Pasar métricas para acumular
                    mergeSessionId, // ✅ TRAINING: Merge into existing session
                    config?.trainingMode // ✅ TRAINING: Crear sesiones UNASSIGNED para subida manual
                );
                if (metrics) {
                    metrics.insertTime += Date.now() - saveStart;
                }
                // ✅ CORRECCIÓN: Solo agregar sessionId si la sesión fue creada o mergeada
                // Si fue rechazada (created: false), result.sessionId será vacío
                // ✅ TRAINING: Incluir duplicados (existing.id) cuando trainingMode para poder asignarlos
                const esDuplicado = !result.created && result.sessionId && result.razonOmitida?.includes('Sesión duplicada');
                if ((result.created || mergeSessionId) && result.sessionId) {
                    sessionIds.push(result.sessionId);
                    if (result.created) sesionesCreadasCount++;
                } else if (esDuplicado && config?.trainingMode && result.sessionId) {
                    sessionIds.push(result.sessionId); // Para asignar alumno/ruta
                } else if (result.razonOmitida) {
                    // ✅ NUEVO: Manejar sesión rechazada sin GPS como rechazo válido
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
                    continue; // Saltar al siguiente, no procesar más esta sesión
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

                // ✅ NUEVO: Guardar detalles de la sesión CON información COMPLETA por archivo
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

                    // ✅ Información DETALLADA por archivo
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
                        // ✅ NUEVO: Incluir estadísticas de parsing GPS (si están disponibles)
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

                    // Mantener archivos simples por compatibilidad
                    archivos: {
                        estabilidad: sessionConContinuidad.estabilidad ? `ESTABILIDAD_${grupo.vehiculo}_${grupo.fecha}.txt` : null,
                        gps: sessionConContinuidad.gps ? `GPS_${grupo.vehiculo}_${grupo.fecha}.txt` : null,
                        rotativo: sessionConContinuidad.rotativo ? `ROTATIVO_${grupo.vehiculo}_${grupo.fecha}.txt` : null
                    }
                });

                // Acumular estadísticas (estimado)
                if (sessionConContinuidad.estabilidad) estadisticas.estabilidadValida += sessionConContinuidad.estabilidad.measurementCount;
                if (sessionConContinuidad.rotativo) estadisticas.rotativoValido += sessionConContinuidad.rotativo.measurementCount;
                if (gpsMeasurementCount > 0) {
                    estadisticas.gpsValido += gpsMeasurementCount;
                } else {
                    estadisticas.gpsSinSenal += 100; // Estimado
                }

                estadisticas.totalMediciones +=
                    (sessionConContinuidad.estabilidad?.measurementCount || 0) +
                    (sessionConContinuidad.gps?.measurementCount || 0) +
                    (sessionConContinuidad.rotativo?.measurementCount || 0);

                this.actualizarEstadoVehiculo(vehicleId, sessionConContinuidad.endTime, continuity.seconds, result.gps.lastPoint);

                // ✅ POST-PROCESAMIENTO AUTOMÁTICO: DESACTIVADO aquí
                // ❌ PROBLEMA CRÍTICO: Se ejecuta duplicado (también en UploadPostProcessor)
                // ✅ SOLUCIÓN: Desactivar aquí, dejar solo en UploadPostProcessor
                // try {
                //     await this.ejecutarPostProcesamiento(result.sessionId);
                // } catch (postError: any) {
                //     logger.warn(`⚠️ Error en post-procesamiento para sesión ${result.sessionId}:`, postError?.message);
                // }
                logger.debug(`⏭️ Post-procesamiento omitido aquí (se ejecuta en UploadPostProcessor)`);

                sessionIndex++;
            } catch (error) {
                // Distinguir entre errores de filtro automático y otros errores
                if (error.message && error.message.includes('Filtro automático')) {
                    sesionesRechazadasPorFiltro++;
                    // Extraer razón del error
                    const razonMatch = error.message.match(/Filtro automático: (.+)/);
                    const razon = razonMatch ? razonMatch[1] : error.message;

                    sesionesRechazadasDetalle.push({
                        sessionNumber: session.sessionNumber,
                        razon
                    });

                    // ✅ NUEVO: Agregar sesión rechazada a sessionDetails para que aparezca en el log
                    const durationSeconds = calculateDuration(session.startTime, session.endTime);
                    sessionDetails.push({
                        sessionNumber: session.sessionNumber,
                        sessionId: '', // No tiene ID porque no se creó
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
                    // ✅ CORRECCIÓN: Manejar también errores de "Sesión sin GPS válido" como rechazo válido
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

        // ✅ MEJORADO: Resumen detallado de sesiones rechazadas por filtro automático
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

        // ✅ NUEVO: Agregar sesiones inválidas al reporte para mostrar "por qué no se procesaron"
        for (const invalidSession of validationResult.invalidSessions) {
            const durationSeconds = calculateDuration(invalidSession.startTime, invalidSession.endTime);

            sessionDetails.push({
                sessionNumber: invalidSession.sessionNumber,
                sessionId: '', // No tiene ID porque no se creó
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

        return {
            filesProcessed: [
                grupo.archivos.estabilidad,
                grupo.archivos.gps,
                grupo.archivos.rotativo
            ].filter(Boolean).length,
            sesionesCreadas: sesionesCreadasCount,
            sesionesOmitidas: validationResult.invalidSessions.length,
            sesionesRechazadasPorFiltro, // ✅ NUEVO: Sesiones rechazadas por filtro automático
            sessionIds,
            sessionDetails, // ✅ AHORA incluye sesiones válidas + inválidas con razones
            estadisticas,
            problemas: [
                ...validationResult.invalidSessions.map(s => ({
                    archivo: `Sesión ${s.sessionNumber}`,
                    error: s.invalidReason || 'Desconocido',
                    tipo: 'INVALIDA_ESTRUCTURA'
                })),
                ...sesionesRechazadasDetalle.map(s => ({
                    archivo: `Sesión ${s.sessionNumber}`,
                    error: s.razon,
                    tipo: 'RECHAZADA_FILTRO_AUTOMATICO'
                }))
            ],
            warnings: correlationResult.warnings
        };
    }

    /**
     * Guarda una sesión correlacionada en la BD
     * ✅ NUEVO: Transacción SOLO para crear la sesión
     * ✅ Mediciones insertadas FUERA de la transacción, en lotes de 5000
     * ✅ Si hay errores, marca la sesión como PARTIAL y continúa
     */
    private async guardarSesion(
        session: CorrelatedSession,
        vehicleId: string,
        userId: string,
        organizationId: string,
        grupo: GrupoArchivos,
        baseDate: Date,
        metrics?: { parseTime: number; insertTime: number; postProcessTime: number }, // ✅ MEJORA: Métricas
        mergeSessionId?: string, // ✅ TRAINING: Merge into existing session instead of creating
        trainingMode?: boolean // ✅ TRAINING: Crear sesiones type TRAINING, trainingStatus UNASSIGNED
    ): Promise<{
        sessionId: string;
        created: boolean;
        measurementCount: number;
        gps: {
            count: number;
            inferred: boolean;
            inferenceNotes: string[];
            lastPoint?: {
                latitude: number;
                longitude: number;
                altitude?: number;
                timestamp: Date;
                source: 'GPS' | 'INFERRED';
            };
        };
        razonOmitida?: string; // ✅ NUEVO: Razón específica si la sesión fue omitida
    }> {
        logger.info(`   💾 Guardando sesión #${session.sessionNumber}...`);

        // ✅ TRAINING: Si mergeSessionId, usar sesión existente (no crear)
        if (mergeSessionId) {
            const existingMerge = await prisma.session.findUnique({
                where: { id: mergeSessionId },
                select: { id: true }
            });
            if (!existingMerge) {
                logger.error('Training merge: sesión no encontrada', { mergeSessionId });
                throw new Error('Sesión training no encontrada para merge');
            }
            // Continuar con inserts usando mergeSessionId (se salta el create más abajo)
        }

        // Verificar si ya existe una sesión con mismo vehículo, número y fecha (solo si no es merge)
        const existing = !mergeSessionId
            ? await prisma.session.findFirst({
            where: {
                vehicleId,
                sessionNumber: session.sessionNumber,
                startTime: {
                    gte: new Date(baseDate.getFullYear(), baseDate.getMonth(), baseDate.getDate()),
                    lt: new Date(baseDate.getFullYear(), baseDate.getMonth(), baseDate.getDate() + 1)
                }
            },
            include: {
                _count: {
                    select: {
                        GpsMeasurement: true,
                        StabilityMeasurement: true,
                        RotativoMeasurement: true
                    }
                }
            }
        })
            : null;

        if (existing) {
            // ✅ MEJORA: Logging detallado de sesión omitida con razón específica
            const existingMeasurementCount =
                existing._count.GpsMeasurement +
                existing._count.StabilityMeasurement +
                existing._count.RotativoMeasurement;

            const razonOmitida = `Sesión duplicada: ya existe sesión ${session.sessionNumber} para vehículo ${vehicleId} en fecha ${baseDate.toISOString().split('T')[0]} con ${existingMeasurementCount} mediciones`;

            logger.info(`   ⚠️ Sesión ${session.sessionNumber} omitida (duplicado)`, {
                sessionNumber: session.sessionNumber,
                vehicleId,
                fecha: baseDate.toISOString().split('T')[0],
                sesionExistenteId: existing.id,
                medicionesExistentes: existingMeasurementCount,
                razon: razonOmitida,
                gpsExistentes: existing._count.GpsMeasurement,
                estabilidadExistentes: existing._count.StabilityMeasurement,
                rotativoExistentes: existing._count.RotativoMeasurement
            });

            return {
                sessionId: existing.id,
                created: false,
                measurementCount: existingMeasurementCount,
                gps: {
                    count: existing._count.GpsMeasurement,
                    inferred: false,
                    inferenceNotes: []
                },
                // ✅ NUEVO: Incluir razón de omisión
                razonOmitida
            };
        }

        const vehicleState = this.obtenerEstadoVehiculo(vehicleId);
        const persistedState = await VehicleStateTracker.getState(vehicleId).catch(() => ({
            vehicleId,
            lastState: null,
            lastSeenAt: null,
            lastPosition: null,
            lastGeofenceId: null,
            inferred: false
        }));
        if (!vehicleState.lastKnownPosition && persistedState.lastPosition) {
            this.vehicleStates[vehicleId] = {
                ...vehicleState,
                lastKnownPosition: {
                    latitude: persistedState.lastPosition.latitude,
                    longitude: persistedState.lastPosition.longitude,
                    altitude: persistedState.lastPosition.altitude ?? undefined,
                    timestamp: persistedState.lastPosition.timestamp ?? new Date(),
                    source: 'GPS' as const
                },
                lastEndTime: persistedState.lastSeenAt ?? vehicleState.lastEndTime ?? null
            };
        }


        const gpsInferenceNotes: string[] = [];
        let gpsInferenceApplied = false;
        let gpsLastPoint: {
            latitude: number;
            longitude: number;
            altitude?: number;
            timestamp: Date;
            source: 'GPS' | 'INFERRED';
        } | undefined;

        // ✅ NUEVO: Parsear datos ANTES de crear sesión (para validar que hay datos)
        let measurementCount = 0;
        let hasErrors = false;
        const errors: string[] = [];

        // ✅ MEJORA: Medir tiempo de parsing
        const parseStart = Date.now();

        // Parsear datos ANTES de insertar (para tener todo preparado)
        const puntosGPS: GPSPoint[] = [];
        const medicionesEstabilidad: StabilityMeasurement[] = [];
        const medicionesRotativo: RotativoMeasurement[] = [];

        // ✅ NUEVO: Capturar estadísticas de GPS parsing por sesión
        let gpsParsingStats: {
            total: number;
            validas: number;
            sinSenal: number;
            coordenadasInvalidas: number;
            timestampsCorruptos: number;
            saltosGPS: number;
            porcentajeValido: number;
        } | null = null;

        if (session.gps && grupo.archivos.gps) {
            try {
                const result = parseGPSRobust(grupo.archivos.gps, baseDate);
                const puntosSesion = result.puntos.filter(p =>
                    p.timestamp >= session.startTime && p.timestamp <= session.endTime
                );

                // ✅ NUEVO: Calcular estadísticas de GPS para esta sesión específica
                // (aproximación basada en los puntos de la sesión vs totales del archivo)
                const totalPuntosArchivo = result.estadisticas.total;
                const puntosValidosArchivo = result.estadisticas.validas;
                const puntosSinSenalArchivo = result.estadisticas.sinSenal;
                const coordenadasInvalidasArchivo = result.estadisticas.coordenadasInvalidas;
                const timestampsCorruptosArchivo = result.estadisticas.timestampsCorruptos;
                const saltosGPSArchivo = result.estadisticas.saltosGPS;

                // Calcular proporción de puntos de esta sesión vs total del archivo
                const proporcionSesion = totalPuntosArchivo > 0 ? puntosSesion.length / totalPuntosArchivo : 0;

                gpsParsingStats = {
                    total: Math.round(totalPuntosArchivo * proporcionSesion) || puntosSesion.length,
                    validas: puntosSesion.length,
                    sinSenal: Math.round(puntosSinSenalArchivo * proporcionSesion) || 0,
                    coordenadasInvalidas: Math.round(coordenadasInvalidasArchivo * proporcionSesion) || 0,
                    timestampsCorruptos: Math.round(timestampsCorruptosArchivo * proporcionSesion) || 0,
                    saltosGPS: Math.round(saltosGPSArchivo * proporcionSesion) || 0,
                    porcentajeValido: puntosSesion.length > 0 ? (puntosSesion.length / (puntosSesion.length + Math.round(puntosSinSenalArchivo * proporcionSesion))) * 100 : 0
                };

                if (puntosSesion.length > 0) {
                    const puntosInterpolados = interpolarGPS(puntosSesion);
                    puntosGPS.push(...puntosInterpolados);
                    const ultimo = puntosInterpolados[puntosInterpolados.length - 1];
                    gpsLastPoint = {
                        latitude: ultimo.latitude,
                        longitude: ultimo.longitude,
                        altitude: ultimo.altitude,
                        timestamp: ultimo.timestamp,
                        source: 'GPS'
                    };
                }
            } catch (error) {
                logger.error(`   ⚠️ Error parseando GPS para sesión ${session.sessionNumber}:`, error);
                hasErrors = true;
                errors.push(`Error parseando GPS: ${error.message}`);
            }
        }

        // ✅ CRÍTICO: Validar que hay datos antes de crear sesión
        // Si no hay GPS y no se puede inferir, rechazar sesión
        if (puntosGPS.length === 0 && !vehicleState.lastKnownPosition) {
            logger.warn(`   🚫 Sesión ${session.sessionNumber} rechazada: Sin GPS y sin posición previa`);
            // ✅ CORRECCIÓN: Retornar resultado de rechazo en lugar de lanzar error
            // Esto permite que el catch lo maneje como un rechazo válido, no como error crítico
            return {
                sessionId: '',
                created: false,
                measurementCount: 0,
                gps: {
                    count: 0,
                    inferred: false,
                    inferenceNotes: ['Sin GPS y sin posición previa del vehículo']
                },
                razonOmitida: 'Sin GPS y sin posición previa del vehículo'
            };
        }

        // ✅ CRÍTICO: Validar distancia/velocidad DESPUÉS de parsear GPS pero ANTES de crear sesión
        // NOTA: Si falla la validación, lanzamos error que será capturado en el try-catch del bucle
        // para que no falle todo el grupo, solo se omite esa sesión específica
        const validationResult = await this.validarDistanciaVelocidad(session, grupo, baseDate);
        if (!validationResult.valida) {
            const duracionSegundos = Math.floor((session.endTime.getTime() - session.startTime.getTime()) / 1000);
            // ✅ MEJORADO: Logging más detallado de sesión rechazada
            const medicionesEstabilidad = Array.isArray(session.estabilidad) ? session.estabilidad.length : (session.estabilidad ? 1 : 0);
            const medicionesRotativo = Array.isArray(session.rotativo) ? session.rotativo.length : (session.rotativo ? 1 : 0);
            const puntosGPS = Array.isArray(session.gps) ? session.gps.length : (session.gps ? 1 : 0);

            logger.warn(`   🚫 FILTRO AUTOMÁTICO: Sesión ${session.sessionNumber} RECHAZADA`, {
                razon: validationResult.razon,
                distanciaMetros: validationResult.distanciaMetros?.toFixed(2) || 'N/A',
                velocidadMaximaKmh: validationResult.velocidadMaximaKmh?.toFixed(2) || 'N/A',
                sessionNumber: session.sessionNumber,
                duracionSegundos,
                duracionFormato: `${Math.floor(duracionSegundos / 60)}m ${duracionSegundos % 60}s`,
                startTime: session.startTime.toISOString(),
                endTime: session.endTime.toISOString(),
                archivos: {
                    tieneGPS: !!session.gps,
                    tieneEstabilidad: !!session.estabilidad,
                    tieneRotativo: !!session.rotativo
                },
                mediciones: {
                    gps: puntosGPS,
                    estabilidad: medicionesEstabilidad,
                    rotativo: medicionesRotativo
                },
                calidad: {
                    gpsValido: puntosGPS >= 2,
                    datosSuficientes: medicionesEstabilidad > 0 && medicionesRotativo > 0
                }
            });
            // Lanzar error para que se capture en el try-catch del bucle y se omita esta sesión
            throw new Error(`Sesión inválida - Filtro automático: ${validationResult.razon}`);
        } else {
            // Log de sesión válida (solo si tiene datos GPS)
            if (validationResult.distanciaMetros !== undefined) {
                logger.debug(`   ✅ Sesión ${session.sessionNumber} válida (distancia: ${validationResult.distanciaMetros.toFixed(0)}m, velocidad: ${validationResult.velocidadMaximaKmh?.toFixed(1)} km/h)`);
            }
        }

        // ✅ PR-M2.5-1: Inferir GPS antes de la transacción para tener puntosGPS listos y poder incluir primer batch en la misma tx
        const tieneRotativo = !!session.rotativo && !!grupo.archivos.rotativo;
        if (puntosGPS.length === 0 && tieneRotativo) {
            if (vehicleState.lastKnownPosition) {
                const inferidos = this.generarPuntosGPSInferidos(
                    session.startTime,
                    session.endTime,
                    vehicleState.lastKnownPosition
                );
                puntosGPS.push(...(inferidos as unknown as GPSPoint[]));
                gpsInferenceApplied = true;
                gpsLastPoint = {
                    latitude: vehicleState.lastKnownPosition.latitude,
                    longitude: vehicleState.lastKnownPosition.longitude,
                    altitude: vehicleState.lastKnownPosition.altitude,
                    timestamp: session.endTime,
                    source: 'INFERRED'
                };
                gpsInferenceNotes.push(
                    `Coordenadas inferidas a partir de la última posición conocida (${vehicleState.lastKnownPosition.latitude.toFixed(5)}, ${vehicleState.lastKnownPosition.longitude.toFixed(5)}) del ${vehicleState.lastKnownPosition.timestamp.toISOString()}.`
                );
                if (Array.isArray(session.observations)) {
                    session.observations.push('GPS inferido automáticamente por falta de señal.');
                } else {
                    session.observations = ['GPS inferido automáticamente por falta de señal.'];
                }
                logger.warn(`   ⚠️ Sesión ${session.sessionNumber} sin GPS; se aplicó fallback con última posición conocida.`);
            } else if (persistedState.lastPosition &&
                (persistedState.lastPosition.latitude !== 0 || persistedState.lastPosition.longitude !== 0)) {
                // Hay posición persistida válida (no es 0,0): usar para inferir
                const referencePosition = persistedState.lastPosition;
                const referenceMapped = {
                    latitude: referencePosition.latitude,
                    longitude: referencePosition.longitude,
                    altitude: referencePosition.altitude ?? undefined
                };
                const inferidos = this.generarPuntosGPSInferidos(
                    session.startTime,
                    session.endTime,
                    referenceMapped
                );
                puntosGPS.push(...(inferidos as unknown as GPSPoint[]));
                gpsLastPoint = {
                    latitude: referencePosition.latitude,
                    longitude: referencePosition.longitude,
                    altitude: referencePosition.altitude ?? undefined,
                    timestamp: session.endTime,
                    source: 'INFERRED'
                };
                gpsInferenceNotes.push('No se encontró posición previa reciente; se usó la última posición persistida.');
                if (Array.isArray(session.observations)) {
                    session.observations.push('GPS inferido a partir de última posición persistida.');
                } else {
                    session.observations = ['GPS inferido a partir de última posición persistida.'];
                }
                logger.warn(`   ⚠️ Sesión ${session.sessionNumber} sin GPS ni posición reciente. Se aplicó posición persistida (${referencePosition.latitude.toFixed(5)}, ${referencePosition.longitude.toFixed(5)}).`);
            } else {
                // Sin posición conocida alguna: NO generar puntos GPS falsos en (0,0)
                gpsInferenceNotes.push('Sin GPS ni posición previa conocida. No se generaron puntos GPS para evitar datos falsos en (0,0).');
                if (Array.isArray(session.observations)) {
                    session.observations.push('Sesión sin GPS y sin posiciones previas conocidas. Sin datos GPS disponibles.');
                } else {
                    session.observations = ['Sesión sin GPS y sin posiciones previas conocidas. Sin datos GPS disponibles.'];
                }
                logger.warn(`   ⚠️ Sesión ${session.sessionNumber} sin GPS ni posición previa conocida. Se omite inferencia GPS para evitar coordenadas falsas (0,0).`);
            }
        }

        // ✅ NUEVO: Transaction SOLO para crear la sesión (rápida y sin timeout)
        // ✅ CRÍTICO: Verificar duplicados antes de crear
        const existingSession = await prisma.session.findFirst({
            where: {
                vehicleId,
                organizationId,
                startTime: session.startTime,
                endTime: session.endTime,
                sessionNumber: session.sessionNumber
            }
        });

        if (existingSession) {
            // ✅ MEJORA: Logging detallado de sesión omitida
            const razonOmitida = `Sesión duplicada: ya existe sesión ${session.sessionNumber} para vehículo ${vehicleId} con mismo timestamp (${session.startTime.toISOString()} - ${session.endTime.toISOString()})`;
            logger.info(`   ⚠️ Sesión ${session.sessionNumber} omitida (duplicado por timestamp)`, {
                sessionNumber: session.sessionNumber,
                vehicleId,
                sesionExistenteId: existingSession.id,
                startTime: session.startTime.toISOString(),
                endTime: session.endTime.toISOString(),
                razon: razonOmitida
            });
            return {
                sessionId: existingSession.id,
                created: false,
                measurementCount: 0,
                gps: {
                    count: 0,
                    inferred: false,
                    inferenceNotes: [],
                    lastPoint: undefined
                }
            };
        }

        let dbSession: { id: string };
        if (mergeSessionId) {
            // ✅ TRAINING: Usar sesión existente, no crear
            dbSession = { id: mergeSessionId };
            logger.info(`   ✅ Merge en sesión training existente: ${mergeSessionId}`);
        } else {
            try {
                // ✅ CRITICAL FIX: Incluir TODAS las mediciones en la transacción para atomicidad
                dbSession = await prisma.$transaction(async (tx) => {
                    // 1. Crear sesión
                    const created = await tx.session.create({
                        data: {
                            vehicleId,
                            userId,
                            organizationId,
                            startTime: session.startTime,
                            endTime: session.endTime,
                            sessionNumber: session.sessionNumber,
                            sequence: session.sessionNumber,
                            source: trainingMode ? 'TRAINING_UNASSIGNED' : 'UPLOAD_UNIFIED_V2',
                            status: 'PAUSED',
                            type: trainingMode ? 'TRAINING' : 'ROUTINE',
                            trainingStatus: trainingMode ? 'UNASSIGNED' : undefined,
                            updatedAt: new Date()
                        }
                    });

                    // 2. Primer batch GPS en tx
                    const firstGps = puntosGPS.slice(0, FIRST_METADATA_BATCH_SIZE);
                    if (firstGps.length > 0) {
                        const gpsData = firstGps.map((p) => ({
                            sessionId: created.id,
                            timestamp: p.timestamp as Date,
                            latitude: p.latitude as number,
                            longitude: p.longitude as number,
                            altitude: p.altitude as number,
                            hdop: (p.hdop as number) || 0,
                            speed: p.speed as number,
                            satellites: p.satellites as number,
                            confidence: p.confidence as number | undefined,
                            updatedAt: new Date()
                        }));
                        await tx.gpsMeasurement.createMany({ data: gpsData, skipDuplicates: true });
                        try {
                            await tx.$executeRaw`
                                UPDATE "GpsMeasurement"
                                SET geog = ST_SetSRID(ST_MakePoint(longitude, latitude), 4326)::geography
                                WHERE "sessionId" = ${created.id}
                                  AND latitude IS NOT NULL AND longitude IS NOT NULL
                                  AND latitude BETWEEN -90 AND 90 AND longitude BETWEEN -180 AND 180
                                  AND geog IS NULL
                            `;
                        } catch (_) { /* geog no crítico */ }
                    }

                    // 3. GPS restantes en tx
                    const remainingGps = puntosGPS.slice(FIRST_METADATA_BATCH_SIZE);
                    if (remainingGps.length > 0) {
                        const batchSize = 1000;
                        for (let i = 0; i < remainingGps.length; i += batchSize) {
                            const batch = remainingGps.slice(i, i + batchSize);
                            const gpsData = batch.map((p) => ({
                                sessionId: created.id,
                                timestamp: p.timestamp as Date,
                                latitude: p.latitude as number,
                                longitude: p.longitude as number,
                                altitude: p.altitude as number,
                                hdop: (p.hdop as number) || 0,
                                speed: p.speed as number,
                                satellites: p.satellites as number,
                                confidence: p.confidence as number | undefined,
                                updatedAt: new Date()
                            }));
                            await tx.gpsMeasurement.createMany({ data: gpsData, skipDuplicates: true });
                        }
                        try {
                            await tx.$executeRaw`
                                UPDATE "GpsMeasurement"
                                SET geog = ST_SetSRID(ST_MakePoint(longitude, latitude), 4326)::geography
                                WHERE "sessionId" = ${created.id}
                                  AND latitude IS NOT NULL AND longitude IS NOT NULL
                                  AND latitude BETWEEN -90 AND 90 AND longitude BETWEEN -180 AND 180
                                  AND geog IS NULL
                            `;
                        } catch (_) { /* geog no crítico */ }
                    }

                    // 4. Estabilidad en tx
                    if (medicionesEstabilidad.length > 0) {
                        const batchSize = 1000;
                        for (let i = 0; i < medicionesEstabilidad.length; i += batchSize) {
                            const batch = medicionesEstabilidad.slice(i, i + batchSize);
                            const stabData = batch.map((m) => ({
                                sessionId: created.id,
                                timestamp: m.timestamp,
                                ax: m.ax,
                                ay: m.ay,
                                az: m.az,
                                gx: m.gx,
                                gy: m.gy,
                                gz: m.gz,
                                roll: m.roll ?? null,
                                pitch: m.pitch ?? null,
                                yaw: m.yaw ?? null,
                                timeantwifi: m.timeantwifi ?? null,
                                si: m.si || 0,
                                sif: m.sif ?? null,
                                accmag: m.accmag || 0,
                                microsds: m.microsds || 0,
                                updatedAt: new Date()
                            }));
                            await tx.stabilityMeasurement.createMany({ data: stabData, skipDuplicates: true });
                        }
                    }

                    // 5. Rotativo en tx
                    if (medicionesRotativo.length > 0) {
                        const batchSize = 1000;
                        for (let i = 0; i < medicionesRotativo.length; i += batchSize) {
                            const batch = medicionesRotativo.slice(i, i + batchSize);
                            const rotData = batch.map((m) => ({
                                sessionId: created.id,
                                timestamp: m.timestamp,
                                state: m.state,
                                key: m.key,
                                updatedAt: new Date()
                            }));
                            await tx.rotativoMeasurement.createMany({ data: rotData, skipDuplicates: true });
                        }
                    }

                    return created;
                }, {
                    timeout: 60000,
                    maxWait: 15000,
                    isolationLevel: 'ReadCommitted'
                });

                // Contar mediciones después de la transacción exitosa
                measurementCount = puntosGPS.length + medicionesEstabilidad.length + medicionesRotativo.length;
                logger.info(`   ✅ ${measurementCount} mediciones guardadas en transacción atómica`);
            } catch (error) {
            // ✅ CRÍTICO: Manejar race condition (P2002 = unique constraint violation)
            if (error.code === 'P2002') {
                // Otro request creó la sesión simultáneamente, buscar de nuevo
                logger.debug(`   Race condition detectada al crear sesión ${session.sessionNumber}, buscando de nuevo...`);
                const existingSession = await prisma.session.findFirst({
                    where: {
                        vehicleId,
                        organizationId,
                        sessionNumber: session.sessionNumber,
                        startTime: session.startTime,
                        endTime: session.endTime
                    }
                });
                if (existingSession) {
                    logger.info(`   ✅ Sesión ${session.sessionNumber} encontrada después de race condition: ${existingSession.id}`);
                    return {
                        sessionId: existingSession.id,
                        created: false,
                        measurementCount: 0,
                        gps: {
                            count: 0,
                            inferred: false,
                            inferenceNotes: [],
                            lastPoint: undefined
                        },
                        razonOmitida: 'Sesión creada por otro request simultáneo'
                    };
                }
            }
                // Si no es P2002 o no se encontró, lanzar error
                logger.error(`   ❌ Error creando sesión ${session.sessionNumber}:`, error);
                throw error;
            }
            logger.info(`   ✅ Sesión ${session.sessionNumber} creada: ${dbSession.id}`);
        }

        if (!mergeSessionId) {
            logger.info(`   ✅ Sesión ${session.sessionNumber} creada: ${dbSession.id}`);
        }

        // ✅ TRAINING merge: insertar primer batch de GPS (no está en transacción)
        if (mergeSessionId && puntosGPS.length > 0) {
            const firstGps = puntosGPS.slice(0, FIRST_METADATA_BATCH_SIZE);
            const data = firstGps.map((p) => ({
                sessionId: dbSession.id,
                timestamp: p.timestamp as Date,
                latitude: p.latitude as number,
                longitude: p.longitude as number,
                altitude: p.altitude as number,
                hdop: (p.hdop as number) || 0,
                speed: p.speed as number,
                satellites: p.satellites as number,
                confidence: p.confidence as number | undefined,
                updatedAt: new Date()
            }));
            await prisma.gpsMeasurement.createMany({ data, skipDuplicates: true });
            try {
                await prisma.$executeRaw`
                    UPDATE "GpsMeasurement"
                    SET geog = ST_SetSRID(ST_MakePoint(longitude, latitude), 4326)::geography
                    WHERE "sessionId" = ${dbSession.id}
                      AND latitude IS NOT NULL AND longitude IS NOT NULL
                      AND latitude BETWEEN -90 AND 90 AND longitude BETWEEN -180 AND 180
                      AND geog IS NULL
                `;
            } catch (_) {
                // geog no crítico
            }
        }

        if (session.estabilidad && grupo.archivos.estabilidad) {
            try {
                const result = parseEstabilidadRobust(grupo.archivos.estabilidad, baseDate);
                let medicionesSesion = result.mediciones.filter(m =>
                    m.timestamp >= session.startTime && m.timestamp <= session.endTime
                );
                // Corrección de drift de roll (opcional, basado en GENERADOR INFORMES)
                if (medicionesSesion.length >= 10 && process.env.DRIFT_CORRECTION_ENABLED === 'true') {
                    const { analyzeRollDrift, applyDriftCorrection } = await import('../../utils/driftCorrection');
                    const rollSamples = medicionesSesion.map(m => ({
                        timestamp: m.timestamp.getTime(),
                        roll: m.roll
                    }));
                    const analysis = analyzeRollDrift(rollSamples, 10);
                    if (analysis.hasDrift) {
                        const corrected = applyDriftCorrection(rollSamples, analysis, false);
                        medicionesSesion = medicionesSesion.map((m, i) => ({
                            ...m,
                            roll: corrected[i]?.roll ?? m.roll
                        }));
                        logger.debug(`   📐 Drift corregido en sesión ${session.sessionNumber}: ${analysis.driftDegrees.toFixed(1)}°`);
                    }
                }
                if (medicionesSesion.length > 0) {
                    medicionesEstabilidad.push(...medicionesSesion);
                }
            } catch (error) {
                logger.error(`   ⚠️ Error parseando Estabilidad para sesión ${session.sessionNumber}:`, error);
                hasErrors = true;
                errors.push(`Error parseando Estabilidad: ${error.message}`);
            }
        }

        if (session.rotativo && grupo.archivos.rotativo) {
            try {
                const result = parseRotativoRobust(grupo.archivos.rotativo, baseDate);
                const medicionesSesion = result.mediciones.filter(m =>
                    m.timestamp >= session.startTime && m.timestamp <= session.endTime
                );
                if (medicionesSesion.length > 0) {
                    medicionesRotativo.push(...medicionesSesion);
                }
            } catch (error) {
                logger.error(`   ⚠️ Error parseando Rotativo para sesión ${session.sessionNumber}:`, error);
                hasErrors = true;
                errors.push(`Error parseando Rotativo: ${error.message}`);
            }
        }

        // ✅ MEJORA: Acumular tiempo de parsing
        if (metrics) {
            metrics.parseTime += Date.now() - parseStart;
        }

        // ✅ CRITICAL FIX: Las mediciones ya se insertaron en la transacción atómica arriba
        // No necesidad de insertar fuera de la transacción - todo es atómico ahora
        measurementCount = puntosGPS.length + medicionesEstabilidad.length + medicionesRotativo.length;
        logger.info(`   ✅ ${measurementCount} mediciones insertadas en transacción atómica`);

        // ✅ CRITICAL-02 FIX: Limpieza de código redundante - las inserciones están en la tx
        /* 
        // CÓDIGO ELIMINADO - ya no necesario, todo está en la transacción atómica:
        // Insertar mediciones GPS restantes...
        // Insertar mediciones Estabilidad...
        // Insertar mediciones Rotativo...
        */

        // Transición de estado final: PAUSED → ACTIVE (éxito) o PAUSED → ERROR (fallo)
        if (hasErrors) {
            try {
                // T4-04: Limpiar mediciones parciales antes de marcar ERROR para evitar huérfanos
                await prisma.$transaction([
                    prisma.gpsMeasurement.deleteMany({ where: { sessionId: dbSession.id } }),
                    prisma.stabilityMeasurement.deleteMany({ where: { sessionId: dbSession.id } }),
                    prisma.rotativoMeasurement.deleteMany({ where: { sessionId: dbSession.id } }),
                    prisma.session.update({
                        where: { id: dbSession.id },
                        data: { status: 'ERROR', updatedAt: new Date() }
                    })
                ]);
                logger.warn(`   ⚠️ Sesión ${session.sessionNumber} marcada como ERROR y mediciones parciales eliminadas. Errores: ${errors.join('; ')}`);
            } catch (error) {
                logger.error(`   ❌ Error en cleanup y marcado de sesión como ERROR:`, error);
            }
        } else {
            try {
                await prisma.session.update({
                    where: { id: dbSession.id },
                    data: {
                        status: 'ACTIVE',
                        updatedAt: new Date()
                    }
                });
                logger.info(`   ✅ Sesión ${session.sessionNumber} marcada como ACTIVE tras inserción exitosa de mediciones`);
            } catch (error) {
                logger.error(`   ❌ Error marcando sesión como ACTIVE:`, error);
            }
        }

        const response = {
            sessionId: dbSession.id,
            created: true,
            measurementCount,
            gps: {
                count: puntosGPS.length,
                inferred: gpsInferenceApplied,
                inferenceNotes: gpsInferenceNotes,
                lastPoint: gpsLastPoint,
                // ✅ NUEVO: Incluir estadísticas de parsing GPS
                parsingStats: gpsParsingStats
            },
            // ✅ NUEVO: Incluir estadísticas de parsing GPS en el nivel superior también
            gpsParsingStats
        };

        await VehicleStateTracker.updateStateFromSession(dbSession.id).catch(error => {
            logger.warn('   ⚠️ No se pudo actualizar VehicleStateTracker', { sessionId: dbSession.id, error: error?.message });
        });

        return response;
    }

    private obtenerEstadoVehiculo(vehicleId: string): VehicleStateInfo {
        if (!this.vehicleStates[vehicleId]) {
            this.vehicleStates[vehicleId] = {
                lastEndTime: null,
                accumulatedContinuitySeconds: 0
            };
        }
        return this.vehicleStates[vehicleId];
    }

    private aplicarContinuidad(vehicleId: string, session: CorrelatedSession): ContinuityResult {
        const state = this.obtenerEstadoVehiculo(vehicleId);
        const notes: string[] = [];

        if (!state.lastEndTime) {
            const sessionClone: CorrelatedSession = {
                ...session,
                observations: [...session.observations]
            };
            return {
                sessionAjustada: sessionClone,
                applied: false,
                seconds: 0,
                notes
            };
        }

        const gapSeconds = (session.startTime.getTime() - state.lastEndTime.getTime()) / 1000;

        if (gapSeconds <= 0) {
            const sessionClone: CorrelatedSession = {
                ...session,
                observations: [...session.observations]
            };
            return {
                sessionAjustada: sessionClone,
                applied: false,
                seconds: 0,
                notes
            };
        }

        if (gapSeconds > this.CONTINUITY_RESET_SECONDS) {
            const sessionClone: CorrelatedSession = {
                ...session,
                observations: [
                    ...session.observations,
                    `⏱️ Reinicio de continuidad tras ${Math.round(gapSeconds / 60)} minutos.`
                ]
            };
            return {
                sessionAjustada: sessionClone,
                applied: false,
                seconds: 0,
                notes: [`Reinicio detectado tras ${Math.round(gapSeconds / 60)} minutos sin actividad.`]
            };
        }

        if (gapSeconds > this.CONTINUITY_MAX_GAP_SECONDS) {
            const sessionClone: CorrelatedSession = {
                ...session,
                observations: [
                    ...session.observations,
                    `⏱️ Hueco de ${Math.round(gapSeconds / 60)} minutos sin cubrir (mayor que umbral).`
                ]
            };
            return {
                sessionAjustada: sessionClone,
                applied: false,
                seconds: 0,
                notes: [`No se aplicó continuidad: hueco de ${Math.round(gapSeconds / 60)} minutos supera el umbral.`]
            };
        }

        const adjustedStartTime = state.lastEndTime;
        const sessionClone: CorrelatedSession = {
            ...session,
            startTime: adjustedStartTime,
            durationSeconds: calculateDuration(adjustedStartTime, session.endTime),
            observations: [
                ...session.observations,
                `🔄 Continuidad aplicada: se cubrió hueco de ${Math.round(gapSeconds / 60)} minutos sin datos.`
            ]
        };

        notes.push(`Continuidad aplicada para ${gapSeconds} segundos sin datos.`);

        return {
            sessionAjustada: sessionClone,
            applied: true,
            seconds: gapSeconds,
            notes
        };
    }

    private actualizarEstadoVehiculo(
        vehicleId: string,
        newEndTime: Date,
        continuitySeconds: number,
        lastGpsPoint?: {
            latitude: number;
            longitude: number;
            altitude?: number;
            timestamp: Date;
            source: 'GPS' | 'INFERRED';
        }
    ): void {
        const state = this.obtenerEstadoVehiculo(vehicleId);
        state.lastEndTime = newEndTime;
        state.accumulatedContinuitySeconds += continuitySeconds;
        if (lastGpsPoint && (lastGpsPoint.latitude !== 0 || lastGpsPoint.longitude !== 0 || lastGpsPoint.source === 'GPS')) {
            state.lastKnownPosition = {
                latitude: lastGpsPoint.latitude,
                longitude: lastGpsPoint.longitude,
                altitude: lastGpsPoint.altitude,
                timestamp: lastGpsPoint.timestamp,
                source: lastGpsPoint.source
            };
        }
        this.vehicleStates[vehicleId] = state;
    }

    private generarPuntosGPSInferidos(
        startTime: Date,
        endTime: Date,
        reference: {
            latitude: number;
            longitude: number;
            altitude?: number;
        }
    ): Array<{
        timestamp: Date;
        latitude: number;
        longitude: number;
        altitude: number;
        hdop: number;
        speed: number;
        satellites: number;
        source: 'INFERRED';
    }> {
        const altitude = reference.altitude ?? 0;
        const safeEndTime =
            endTime.getTime() === startTime.getTime()
                ? new Date(endTime.getTime() + 1000)
                : endTime;

        return [
            {
                timestamp: startTime,
                latitude: reference.latitude,
                longitude: reference.longitude,
                altitude,
                hdop: 99,
                speed: 0,
                satellites: 0,
                source: 'INFERRED'
            },
            {
                timestamp: safeEndTime,
                latitude: reference.latitude,
                longitude: reference.longitude,
                altitude,
                hdop: 99,
                speed: 0,
                satellites: 0,
                source: 'INFERRED'
            }
        ];
    }

    /**
     * ✅ MEJORA: Calcula batch size óptimo basado en memoria disponible
     */
    private getOptimalBatchSize(totalRecords: number): number {
        try {
            const memUsage = process.memoryUsage();
            // ✅ CORRECCIÓN: heapAvailable puede no existir en todas las versiones de Node.js
            // Usar heapUsed y heapTotal como fallback
            const availableMemory = (memUsage as NodeJS.MemoryUsage & { heapAvailable?: number }).heapAvailable ||
                (memUsage.heapTotal - memUsage.heapUsed) ||
                memUsage.heapTotal;

            if (!availableMemory || availableMemory <= 0 || !isFinite(availableMemory)) {
                // Fallback si no se puede calcular memoria disponible
                return Math.min(5000, Math.max(100, Math.ceil(totalRecords / 10)));
            }

            const estimatedMemoryPerRecord = 500; // bytes por registro
            const maxBatchByMemory = Math.floor(availableMemory / estimatedMemoryPerRecord / 2); // Usar solo 50% de memoria disponible
            const maxBatchByRecords = Math.min(5000, Math.ceil(totalRecords / 10)); // 10% del total o 5000 máximo
            const optimal = Math.min(maxBatchByMemory, maxBatchByRecords, 5000);
            const result = Math.max(100, optimal); // Mínimo 100 registros por batch

            // ✅ Validar que el resultado sea un número válido
            if (!isFinite(result) || isNaN(result) || result <= 0) {
                return 5000; // Fallback seguro
            }

            return result;
        } catch (error) {
            // Fallback a batch size fijo si falla cálculo
            logger.warn('Error calculando batch size óptimo, usando 5000', { error });
            return 5000;
        }
    }

    /**
     * ✅ MEJORA: Retry logic con exponential backoff
     * ✅ NUEVO: Detecta modo recuperación PostgreSQL y usa backoff más largo
     * ✅ NUEVO: Incluye error.cause en detección (Prisma puede anidar errores)
     */
    private async insertWithRetry<T>(
        insertFn: () => Promise<T>,
        maxRetries: number = 3,
        operation: string = 'insert'
    ): Promise<T> {
        const getFullErrorText = (err: unknown): string => {
            const parts: string[] = [];
            let e: unknown = err;
            while (e && typeof e === 'object' && 'message' in e) {
                parts.push(String((e as { message?: string }).message));
                e = (e as { cause?: unknown }).cause;
            }
            return parts.join(' ');
        };

        for (let attempt = 0; attempt < maxRetries; attempt++) {
            try {
                return await insertFn();
            } catch (error) {
                // Si es último intento o error no es recuperable, lanzar error
                if (attempt === maxRetries - 1) {
                    throw error;
                }

                const msg = String(error?.message ?? '');
                const fullError = getFullErrorText(error) || String(error ?? '');

                // Errores recuperables (timeout, connection, deadlock, recovery)
                const isRetryable = error.code === 'P2034' || // Deadlock
                    error.code === 'P1001' || // Connection timeout
                    error.code === 'ETIMEDOUT' ||
                    msg.includes('timeout') ||
                    msg.includes('connection') ||
                    msg.includes('ConnectionReset') ||
                    msg.includes('10054') ||
                    msg.includes('Server has closed the connection') ||
                    msg.includes('modo de recuperación') ||
                    msg.includes('recovery') ||
                    fullError.includes('FATAL');

                if (!isRetryable) {
                    throw error; // No reintentar errores no recuperables
                }

                // Backoff más largo si PostgreSQL está en modo recuperación (puede tardar 30-60s)
                const isRecoveryMode = msg.includes('modo de recuperación') ||
                    msg.includes('recovery') ||
                    fullError.includes('FATAL');
                const delay = isRecoveryMode
                    ? [5000, 15000, 45000][attempt] ?? 45000
                    : Math.pow(2, attempt) * 1000;

                if (isRecoveryMode) {
                    logger.warn(`⚠️ PostgreSQL en modo recuperación detectado. Esperando ${delay}ms antes de reintentar ${operation} (intento ${attempt + 1}/${maxRetries})...`);
                } else {
                    logger.warn(`⚠️ Reintentando ${operation} (intento ${attempt + 1}/${maxRetries}) después de ${delay}ms...`);
                }
                await new Promise(resolve => setTimeout(resolve, delay));
            }
        }
        throw new Error('Max retries exceeded');
    }

    /**
     * Guarda array de mediciones GPS en BD
     * ✅ MEJORA: Batch size dinámico + retry logic
     * ✅ NUEVO: Poblamiento explícito de geog (PostGIS)
     */
    private async guardarMedicionesGPSArray(
        sessionId: string,
        puntos: GPSPoint[]
    ): Promise<void> {
        if (puntos.length === 0) return;

        // ✅ MEJORA: Batch size dinámico
        const batchSize = this.getOptimalBatchSize(puntos.length);
        logger.debug(`   📊 Batch size GPS: ${batchSize} (total: ${puntos.length})`);

        for (let i = 0; i < puntos.length; i += batchSize) {
            const batch = puntos.slice(i, i + batchSize);

            // ✅ MEJORA: Retry logic
            await this.insertWithRetry(async () => {
                // ✅ Solo campos del schema: evita columna "existe" u otras que no existan en BD
                const data = batch.map((p) => ({
                    sessionId,
                    timestamp: p.timestamp,
                    latitude: p.latitude,
                    longitude: p.longitude,
                    altitude: p.altitude,
                    hdop: p.hdop || 0,
                    speed: p.speed,
                    satellites: p.satellites,
                    confidence: p.confidence,
                    updatedAt: new Date()
                }));
                await prisma.gpsMeasurement.createMany({
                    data,
                    skipDuplicates: true
                });

                // ✅ NUEVO: Poblar geog explícitamente para registros con lat/lon válidos
                // El trigger debería hacerlo, pero lo hacemos explícito para asegurar
                // Actualizar todos los registros de esta sesión que tengan lat/lon pero no geog
                try {
                    await prisma.$executeRaw`
                        UPDATE "GpsMeasurement"
                        SET geog = ST_SetSRID(ST_MakePoint(longitude, latitude), 4326)::geography
                        WHERE "sessionId" = ${sessionId}
                          AND latitude IS NOT NULL
                          AND longitude IS NOT NULL
                          AND latitude BETWEEN -90 AND 90
                          AND longitude BETWEEN -180 AND 180
                          AND geog IS NULL
                    `;
                } catch (error) {
                    // Si falla, no es crítico (el trigger debería hacerlo)
                    logger.debug(`   ⚠️ Error poblando geog (no crítico): ${error.message}`);
                }
            }, 3, `GPS batch ${i / batchSize + 1}`);
        }
    }


    /**
     * Guarda array de mediciones de ESTABILIDAD en BD
     * ✅ MEJORA: Batch size dinámico + retry logic
     */
    private async guardarMedicionesEstabilidadArray(
        sessionId: string,
        mediciones: StabilityMeasurement[]
    ): Promise<void> {
        if (mediciones.length === 0) return;

        // ✅ MEJORA: Batch size dinámico
        const batchSize = this.getOptimalBatchSize(mediciones.length);
        logger.debug(`   📊 Batch size Estabilidad: ${batchSize} (total: ${mediciones.length})`);

        for (let i = 0; i < mediciones.length; i += batchSize) {
            const batch = mediciones.slice(i, i + batchSize);

            // ✅ MEJORA: Retry logic
            await this.insertWithRetry(async () => {
                // ✅ Solo campos del schema: evita columna "existe" u otras que no existan en BD
                const data = batch.map((m) => ({
                    sessionId,
                    timestamp: m.timestamp,
                    ax: m.ax,
                    ay: m.ay,
                    az: m.az,
                    gx: m.gx,
                    gy: m.gy,
                    gz: m.gz,
                    roll: m.roll ?? null,
                    updatedAt: new Date(),
                    pitch: m.pitch ?? null,
                    yaw: m.yaw ?? null,
                    timeantwifi: m.timeantwifi ?? null,
                    si: m.si || 0,
                    sif: m.sif ?? null,
                    accmag: m.accmag || 0,
                    microsds: m.microsds || 0,
                    usciclo1: m.usciclo1 || 0,
                    usciclo2: m.usciclo2 || 0,
                    usciclo3: m.usciclo3 || 0,
                    usciclo4: m.usciclo4 || 0,
                    usciclo5: m.usciclo5 || 0,
                    usciclo6: 0,
                    usciclo7: 0,
                    usciclo8: 0,
                    confidence: m.confidence
                }));
                await prisma.stabilityMeasurement.createMany({
                    data,
                    skipDuplicates: true
                });
            }, 3, `Estabilidad batch ${i / batchSize + 1}`);
        }
    }


    /**
     * Guarda array de mediciones de ROTATIVO en BD
     * ✅ MEJORA: Batch size dinámico + retry logic
     */
    private async guardarMedicionesRotativoArray(
        sessionId: string,
        mediciones: RotativoMeasurement[]
    ): Promise<void> {
        if (mediciones.length === 0) return;

        // ✅ MEJORA: Batch size dinámico
        const batchSize = this.getOptimalBatchSize(mediciones.length);
        logger.debug(`   📊 Batch size Rotativo: ${batchSize} (total: ${mediciones.length})`);

        for (let i = 0; i < mediciones.length; i += batchSize) {
            const batch = mediciones.slice(i, i + batchSize);

            // ✅ MEJORA: Retry logic
            await this.insertWithRetry(async () => {
                await prisma.rotativoMeasurement.createMany({
                    data: batch.map(m => ({
                        sessionId,
                        timestamp: m.timestamp,
                        state: m.state,
                        key: m.key
                    })),
                    skipDuplicates: true
                });
            }, 3, `Rotativo batch ${i / batchSize + 1}`);
        }
    }


    /**
     * Agrupa archivos por vehículo y fecha
     */
    private agruparArchivos(archivos: ArchivoSubida[]): GrupoArchivos[] {
        const grupos = new Map<string, GrupoArchivos>();

        for (const archivo of archivos) {
            // Extraer vehículo y fecha del nombre
            // Formato: TIPO_VEHICULO_YYYYMMDD.txt
            const match = archivo.nombre.match(/^(ESTABILIDAD|GPS|ROTATIVO|CAN)_([A-Z0-9]+)_(\d{8})\.txt$/i);

            if (!match) {
                logger.warn(`Nombre de archivo no reconocido: ${archivo.nombre}`);
                continue;
            }

            const [, tipo, vehiculo, fecha] = match;

            // ✅ FILTRO: Solo archivos desde 1 septiembre 2025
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
                // ✅ ACTUALIZADO: Usar detector canónico EventDetectorWithGPS
                const { EventDetectorWithGPS } = await import('../EventDetectorWithGPS');
                const eventDetector = new EventDetectorWithGPS();
                const resultado = await eventDetector.detectarYGuardarEventos(sessionId);
                logger.info(`✅ ${resultado.guardados} eventos de estabilidad guardados de ${resultado.total} detectados para sesión ${sessionId}`);
            } catch (error) {
                logger.warn(`⚠️ Error generando eventos de estabilidad para sesión ${sessionId}:`, error?.message);
            }

            // 2. ✅ SEGMENTOS DE CLAVES OPERACIONALES
            try {
                // ✅ CORRECCIÓN: Usar OperationalKeyCalculator (con lógica corregida)
                // NO keyCalculatorBackup (obsoleto)
                const { generateOperationalSegments } = await import('../OperationalKeyCalculator');
                const segmentos = await generateOperationalSegments(sessionId);
                logger.info(`✅ ${segmentos.length} segmentos de claves generados para sesión ${sessionId}`);
            } catch (error) {
                logger.warn(`⚠️ Error calculando segmentos de claves para sesión ${sessionId}:`, error?.message);
            }

            // 3. ✅ EXCESOS DE VELOCIDAD (HABILITADO)
            // Usa detectarExcesosSesion que ya tiene optimizaciones (cache, deduplicación, etc.)
            try {
                const { detectarExcesosSesion, computeConfirmationStatusAndReasons } = await import('../speedAnalyzer');
                const { excesos } = await detectarExcesosSesion(sessionId);

                if (excesos.length > 0) {
                    // Obtener información de la sesión para guardar
                    const session = await prisma.session.findUnique({
                        where: { id: sessionId },
                        select: {
                            vehicleId: true,
                            organizationId: true
                        }
                    });

                    if (session) {
                        // ✅ OPTIMIZACIÓN N+1: Cargar todas las geocercas una vez y verificar en batch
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

                        // ✅ Filtrar excesos dentro de geocercas (verificación en memoria, sin N consultas SQL)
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

                            // Convertir ExcesoVelocidad a formato de speed_violations
                            // ✅ CORRECCIÓN: Generar UUID válido determinístico basado en el contenido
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
                                inPark: false, // Se determinará después con geocercas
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
                                // Punto a punto: startTime/endTime = timestamp (el reporte agrupa por episodios; SpeedViolationPostProcessor sobrescribe con episodios reales)
                                startTime: exceso.timestamp,
                                endTime: exceso.timestamp
                            });
                        }

                        if (speedViolationsData.length > 0) {
                            // Guardar en BD (usar skipDuplicates para evitar errores si ya existen)
                            // Limpiar registros previos para esta sesión para evitar duplicados
                            // ✅ CORRECCIÓN: Verificar que el modelo esté disponible antes de usarlo
                            try {
                                if (prisma.speedViolation) {
                                    await prisma.speedViolation.deleteMany({
                                        where: { sessionId: sessionId }
                                    });
                                } else {
                                    // Fallback a $executeRaw
                                    await prisma.$executeRaw`
                                        DELETE FROM speed_violations
                                        WHERE "sessionId" = ${sessionId}
                                    `;
                                }
                            } catch (deleteError) {
                                // Ignorar errores si no existen registros previos
                                logger.debug(`⚠️ Error eliminando excesos previos para sesión ${sessionId}:`, deleteError?.message);
                            }

                            try {
                                if (prisma.speedViolation) {
                                    await prisma.speedViolation.createMany({
                                        data: speedViolationsData,
                                        skipDuplicates: true
                                    });
                                } else {
                                    // Fallback a $executeRaw (insert individual)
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
                                // Si es error de duplicado (P2002), ignorar (idempotencia)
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
                // No fallar el procesamiento completo por un error en velocidad
            }

            // 4. ⚠️ CALCULAR KPIs DIARIOS (DESHABILITADO - EJECUTAR EN BATCH AL FINAL DEL DÍA)
            // TODO: Ejecutar una vez por día con todas las sesiones, no por sesión individual
            // try {
            //     const { AdvancedKPICalculationService } = await import('../AdvancedKPICalculationService');
            //     const kpiService = new AdvancedKPICalculationService();
            //     
            //     const session = await prisma.session.findUnique({
            //         where: { id: sessionId },
            //         select: { 
            //             vehicleId: true, 
            //             startTime: true, 
            //             Vehicle: { 
            //                 select: { organizationId: true } 
            //             } 
            //         }
            //     });
            //     
            //     if (session) {
            //         const sessionDate = new Date(session.startTime);
            //         await kpiService.calculateAndStoreDailyKPIs(
            //             session.vehicleId,
            //             sessionDate,
            //             session.Vehicle.organizationId
            //         );
            //         logger.info(`✅ KPIs calculados para sesión ${sessionId}`);
            //     }
            // } catch (error) {
            //     logger.warn(`⚠️ Error calculando KPIs para sesión ${sessionId}:`, error?.message);
            // }

            // 5. ⚠️ PROCESAR EVENTOS DE GEOCERCAS (DESHABILITADO - EJECUTAR EN BATCH)
            // TODO: Optimizar para procesar múltiples sesiones a la vez
            // try {
            //     const { GeofenceService } = await import('../GeofenceService');
            //     const geofenceService = new GeofenceService();
            //     
            //     const gpsPoints = await prisma.gpsMeasurement.findMany({
            //         where: { sessionId },
            //         orderBy: { timestamp: 'asc' }
            //     });
            //     
            //     if (gpsPoints.length > 0) {
            //         const session = await prisma.session.findUnique({
            //             where: { id: sessionId },
            //             select: { 
            //                 vehicleId: true, 
            //                 Vehicle: { 
            //                     select: { organizationId: true } 
            //                 } 
            //             }
            //         });
            //         
            //         if (session) {
            //             await geofenceService.processGPSPoints(
            //                 session.vehicleId,
            //                 session.Vehicle.organizationId,
            //                 gpsPoints
            //             );
            //             logger.info(`✅ Geocercas procesadas para sesión ${sessionId} (${gpsPoints.length} puntos GPS)`);
            //         }
            //     }
            // } catch (error) {
            //     logger.warn(`⚠️ Error procesando geocercas para sesión ${sessionId}:`, error?.message);
            // }

            logger.info(`✅ Post-procesamiento completado para sesión ${sessionId}`);

        } catch (error) {
            logger.error(`❌ Error crítico en post-procesamiento para sesión ${sessionId}:`, error?.message);
            // No lanzar error para no fallar la subida completa
        }
    }

    /**
     * ✅ NUEVO: Valida distancia y velocidad de una sesión ANTES de crearla
     * Filtro automático: 
     * - Sin GPS → INVALIDA
     * - < 2 puntos GPS → INVALIDA
     * - Distancia < 500m OR velocidad máxima < 8 km/h → INVALIDA
     */
    private async validarDistanciaVelocidad(
        session: CorrelatedSession,
        grupo: GrupoArchivos,
        baseDate: Date
    ): Promise<{
        valida: boolean;
        razon?: string;
        distanciaMetros?: number;
        velocidadMaximaKmh?: number;
    }> {
        // ✅ Si no hay GPS, sesión inválida
        if (!session.gps || !grupo.archivos.gps) {
            return {
                valida: false,
                razon: 'Sin archivo GPS (sesión inválida)'
            };
        }

        try {
            // Parsear GPS solo para validar
            const result = parseGPSRobust(grupo.archivos.gps, baseDate);
            const puntosSesion = result.puntos.filter(p =>
                p.timestamp >= session.startTime && p.timestamp <= session.endTime
            );

            // ✅ Si hay menos de 2 puntos GPS, sesión inválida
            if (puntosSesion.length < 2) {
                return {
                    valida: false,
                    razon: `Menos de 2 puntos GPS (${puntosSesion.length} puntos) - sesión inválida`
                };
            }

            // Calcular distancia total (en metros)
            let distanciaTotalMetros = 0;
            let velocidadMaximaKmh = 0;

            for (let i = 1; i < puntosSesion.length; i++) {
                const prev = puntosSesion[i - 1];
                const curr = puntosSesion[i];

                // Filtrar puntos GPS inválidos
                if (prev.latitude === 0 && prev.longitude === 0) continue;
                if (curr.latitude === 0 && curr.longitude === 0) continue;
                if (prev.latitude < 35 || prev.latitude > 45) continue;
                if (curr.latitude < 35 || curr.latitude > 45) continue;
                if (prev.longitude < -10 || prev.longitude > 5) continue;
                if (curr.longitude < -10 || curr.longitude > 5) continue;

                // Calcular distancia usando Haversine
                const distanciaKm = this.calculateHaversineDistance(
                    prev.latitude, prev.longitude,
                    curr.latitude, curr.longitude
                );

                // Filtrar saltos > 10 km entre puntos consecutivos
                if (distanciaKm <= 10) {
                    distanciaTotalMetros += distanciaKm * 1000; // Convertir a metros
                }

                // Calcular velocidad máxima
                if (curr.speed !== null && curr.speed !== undefined) {
                    velocidadMaximaKmh = Math.max(velocidadMaximaKmh, curr.speed);
                }
            }

            // ✅ FILTRO AUTOMÁTICO: Distancia < 500m OR Velocidad máxima < 8 km/h
            // Justificación: Sesiones muy cortas o sin movimiento real no aportan valor
            // - 500m: Elimina sesiones de estacionamiento o pruebas muy cortas
            // - 8 km/h: Elimina sesiones sin movimiento significativo
            const DISTANCIA_MINIMA_METROS = 500;
            const VELOCIDAD_MINIMA_KMH = 8;

            // Log detallado antes de aplicar filtro
            logger.debug(`   🔍 Validando sesión ${session.sessionNumber}: distancia=${distanciaTotalMetros.toFixed(0)}m, velocidad=${velocidadMaximaKmh.toFixed(1)} km/h, puntos=${puntosSesion.length}`);

            if (distanciaTotalMetros < DISTANCIA_MINIMA_METROS) {
                logger.debug(`   ❌ Filtro: distancia ${distanciaTotalMetros.toFixed(0)}m < ${DISTANCIA_MINIMA_METROS}m`);
                return {
                    valida: false,
                    razon: `Distancia recorrida < ${DISTANCIA_MINIMA_METROS}m (${distanciaTotalMetros.toFixed(0)}m)`,
                    distanciaMetros: distanciaTotalMetros,
                    velocidadMaximaKmh
                };
            }

            if (velocidadMaximaKmh < VELOCIDAD_MINIMA_KMH) {
                logger.debug(`   ❌ Filtro: velocidad ${velocidadMaximaKmh.toFixed(1)} km/h < ${VELOCIDAD_MINIMA_KMH} km/h`);
                return {
                    valida: false,
                    razon: `Velocidad máxima < ${VELOCIDAD_MINIMA_KMH} km/h (${velocidadMaximaKmh.toFixed(1)} km/h)`,
                    distanciaMetros: distanciaTotalMetros,
                    velocidadMaximaKmh
                };
            }

            // Sesión válida
            return {
                valida: true,
                distanciaMetros: distanciaTotalMetros,
                velocidadMaximaKmh
            };

        } catch (error) {
            logger.warn(`⚠️ Error validando distancia/velocidad para sesión ${session.sessionNumber}:`, error);
            // Si hay error al validar, permitir la sesión (no bloquear por error técnico)
            return { valida: true };
        }
    }

    /**
     * Calcula la distancia entre dos puntos GPS usando la fórmula de Haversine
     */
    private calculateHaversineDistance(
        lat1: number,
        lon1: number,
        lat2: number,
        lon2: number
    ): number {
        const R = 6371; // Radio de la Tierra en km
        const toRad = (deg: number) => (deg * Math.PI) / 180;

        const dLat = toRad(lat2 - lat1);
        const dLon = toRad(lon2 - lon1);

        const a = Math.sin(dLat / 2) * Math.sin(dLat / 2) +
            Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) *
            Math.sin(dLon / 2) * Math.sin(dLon / 2);

        const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));

        return R * c; // Distancia en km
    }
}

// Exportar instancia singleton
export const unifiedFileProcessorV2 = new UnifiedFileProcessorV2();

