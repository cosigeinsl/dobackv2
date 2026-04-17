import { prisma } from '../../lib/prisma';
import { createLogger } from '../../utils/logger';
import { GPSPoint, parseGPSRobust, interpolarGPS } from '../parsers/RobustGPSParser';
import { StabilityMeasurement, parseEstabilidadRobust } from '../parsers/RobustStabilityParser';
import { RotativoMeasurement, parseRotativoRobust } from '../parsers/RobustRotativoParser';
import { VehicleStateTracker } from '../VehicleStateTracker';
import { CorrelatedSession } from './types/CorrelatedSession';
import { VehicleStateInfo, obtenerEstadoVehiculo } from './ProcessorVehicleState';
import { validarDistanciaVelocidad } from './ProcessorValidation';

const logger = createLogger('ProcessorDataPersistence');

/**
 * Tamaño del primer batch de metadata incluido en la misma transacción que la sesión (PR-M2.5-1 atomicidad).
 */
const FIRST_METADATA_BATCH_SIZE = 100;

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

export interface GuardarSesionResult {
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
    razonOmitida?: string;
    gpsParsingStats?: {
        total: number;
        validas: number;
        sinSenal: number;
        coordenadasInvalidas: number;
        timestampsCorruptos: number;
        saltosGPS: number;
        porcentajeValido: number;
    } | null;
}

/**
 * Guarda una sesión correlacionada en la BD
 * ✅ Transacción SOLO para crear la sesión
 * ✅ Mediciones insertadas en lotes de 5000
 * ✅ Si hay errores, marca la sesión como PARTIAL y continúa
 */
export async function guardarSesion(
    session: CorrelatedSession,
    vehicleId: string,
    userId: string,
    organizationId: string,
    grupo: GrupoArchivos,
    baseDate: Date,
    vehicleStates: Record<string, VehicleStateInfo>,
    metrics?: { parseTime: number; insertTime: number; postProcessTime: number },
    mergeSessionId?: string,
    trainingMode?: boolean
): Promise<GuardarSesionResult> {
    logger.info(`   💾 Guardando sesión #${session.sessionNumber}...`);

    if (mergeSessionId) {
        const existingMerge = await prisma.session.findUnique({
            where: { id: mergeSessionId },
            select: { id: true }
        });
        if (!existingMerge) {
            logger.error('Training merge: sesión no encontrada', { mergeSessionId });
            throw new Error('Sesión training no encontrada para merge');
        }
    }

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
            razonOmitida
        };
    }

    const vehicleState = obtenerEstadoVehiculo(vehicleStates, vehicleId);
    const persistedState = await VehicleStateTracker.getState(vehicleId).catch(() => ({
        vehicleId,
        lastState: null,
        lastSeenAt: null,
        lastPosition: null,
        lastGeofenceId: null,
        inferred: false
    }));
    if (!vehicleState.lastKnownPosition && persistedState.lastPosition) {
        vehicleStates[vehicleId] = {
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

    let measurementCount = 0;
    let hasErrors = false;
    const errors: string[] = [];

    const parseStart = Date.now();

    const puntosGPS: GPSPoint[] = [];
    const medicionesEstabilidad: StabilityMeasurement[] = [];
    const medicionesRotativo: RotativoMeasurement[] = [];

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

            const totalPuntosArchivo = result.estadisticas.total;
            const puntosValidosArchivo = result.estadisticas.validas;
            const puntosSinSenalArchivo = result.estadisticas.sinSenal;
            const coordenadasInvalidasArchivo = result.estadisticas.coordenadasInvalidas;
            const timestampsCorruptosArchivo = result.estadisticas.timestampsCorruptos;
            const saltosGPSArchivo = result.estadisticas.saltosGPS;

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

    // PARSE ESTABILIDAD — MUST happen BEFORE the transaction so medicionesEstabilidad is populated
    if (session.estabilidad && grupo.archivos.estabilidad) {
        try {
            const result = parseEstabilidadRobust(grupo.archivos.estabilidad, baseDate);
            let medicionesSesion = result.mediciones.filter(m =>
                m.timestamp >= session.startTime && m.timestamp <= session.endTime
            );
            logger.info(`   📊 Estabilidad sesión ${session.sessionNumber}: ${medicionesSesion.length} mediciones (de ${result.mediciones.length} total)`);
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

    // PARSE ROTATIVO — MUST happen BEFORE the transaction so medicionesRotativo is populated
    if (session.rotativo && grupo.archivos.rotativo) {
        try {
            const result = parseRotativoRobust(grupo.archivos.rotativo, baseDate);
            const medicionesSesion = result.mediciones.filter(m =>
                m.timestamp >= session.startTime && m.timestamp <= session.endTime
            );
            logger.info(`   📊 Rotativo sesión ${session.sessionNumber}: ${medicionesSesion.length} mediciones`);
            if (medicionesSesion.length > 0) {
                medicionesRotativo.push(...medicionesSesion);
            }
        } catch (error) {
            logger.error(`   ⚠️ Error parseando Rotativo para sesión ${session.sessionNumber}:`, error);
            hasErrors = true;
            errors.push(`Error parseando Rotativo: ${error.message}`);
        }
    }

    if (puntosGPS.length === 0 && !vehicleState.lastKnownPosition) {
        // Si hay archivo GPS pero sin datos válidos → aceptar con warning (GPS sin datos)
        // Si no hay archivo GPS en absoluto → rechazar
        const gpsFileExists = !!session.gps && !!grupo.archivos.gps;
        if (!gpsFileExists) {
            logger.warn(`   🚫 Sesión ${session.sessionNumber} rechazada: Sin archivo GPS`);
            return {
                sessionId: '',
                created: false,
                measurementCount: 0,
                gps: { count: 0, inferred: false, inferenceNotes: ['Sin archivo GPS (no se subió)'] },
                razonOmitida: 'Sin archivo GPS (no se subió)'
            };
        }
        logger.warn(`   ⚠️ Sesión ${session.sessionNumber}: GPS sin datos (archivo existe, sin fix satelital). Aceptando sin coordenadas.`);
    }

    const validationResult = await validarDistanciaVelocidad(session, grupo, baseDate);
    if (!validationResult.valida) {
        const duracionSegundos = Math.floor((session.endTime.getTime() - session.startTime.getTime()) / 1000);
        const medicionesEstabilidadCount = Array.isArray(session.estabilidad) ? session.estabilidad.length : (session.estabilidad ? 1 : 0);
        const medicionesRotativoCount = Array.isArray(session.rotativo) ? session.rotativo.length : (session.rotativo ? 1 : 0);
        const puntosGPSCount = Array.isArray(session.gps) ? session.gps.length : (session.gps ? 1 : 0);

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
                gps: puntosGPSCount,
                estabilidad: medicionesEstabilidadCount,
                rotativo: medicionesRotativoCount
            },
            calidad: {
                gpsValido: puntosGPSCount >= 2,
                datosSuficientes: medicionesEstabilidadCount > 0 && medicionesRotativoCount > 0
            }
        });
        throw new Error(`Sesión inválida - Filtro automático: ${validationResult.razon}`);
    } else {
        if (validationResult.distanciaMetros !== undefined) {
            logger.debug(`   ✅ Sesión ${session.sessionNumber} válida (distancia: ${validationResult.distanciaMetros.toFixed(0)}m, velocidad: ${validationResult.velocidadMaximaKmh?.toFixed(1)} km/h)`);
        }
    }

    const tieneRotativo = !!session.rotativo && !!grupo.archivos.rotativo;
    if (puntosGPS.length === 0 && tieneRotativo) {
        if (vehicleState.lastKnownPosition) {
            const { generarPuntosGPSInferidos } = await import('./ProcessorVehicleState');
            const inferidos = generarPuntosGPSInferidos(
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
            const referencePosition = persistedState.lastPosition;
            const referenceMapped = {
                latitude: referencePosition.latitude,
                longitude: referencePosition.longitude,
                altitude: referencePosition.altitude ?? undefined
            };
            const { generarPuntosGPSInferidos } = await import('./ProcessorVehicleState');
            const inferidos = generarPuntosGPSInferidos(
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
            gpsInferenceNotes.push('Sin GPS ni posición previa conocida. No se generaron puntos GPS para evitar datos falsos en (0,0).');
            if (Array.isArray(session.observations)) {
                session.observations.push('Sesión sin GPS y sin posiciones previas conocidas. Sin datos GPS disponibles.');
            } else {
                session.observations = ['Sesión sin GPS y sin posiciones previas conocidas. Sin datos GPS disponibles.'];
            }
            logger.warn(`   ⚠️ Sesión ${session.sessionNumber} sin GPS ni posición previa conocida. Se omite inferencia GPS para evitar coordenadas falsas (0,0).`);
        }
    }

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
        dbSession = { id: mergeSessionId };
        logger.info(`   ✅ Merge en sesión training existente: ${mergeSessionId}`);
    } else {
        // v15 T4-05: métrica de duración tx para determinar si el timeout 300s oculta
        // cardinalidad real (sesiones >200k mediciones legítimas) o N+1 escondido.
        // Si ms > 60_000 recurrentemente, root cause = cardinalidad → batching.
        // Si ms << timeout pero spikes ocasionales, root cause = N+1 → query optimization.
        const mainTxStart = Date.now();
        try {
            dbSession = await prisma.$transaction(async (tx) => {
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
                        fix: (p as { fix?: string }).fix ?? null,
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
                            fix: (p as { fix?: string }).fix ?? null,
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
                timeout: 300000,
                maxWait: 30000,
                isolationLevel: 'ReadCommitted'
            });

            measurementCount = puntosGPS.length + medicionesEstabilidad.length + medicionesRotativo.length;
            const mainTxMs = Date.now() - mainTxStart;
            logger.info(`   ✅ ${measurementCount} mediciones guardadas en transacción atómica`);
            logger.info(`[main-tx] session=${dbSession.id} rows=${measurementCount} gps=${puntosGPS.length} est=${medicionesEstabilidad.length} rot=${medicionesRotativo.length} ms=${mainTxMs}`);
        } catch (error) {
            if (error.code === 'P2002') {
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
            logger.error(`   ❌ Error creando sesión ${session.sessionNumber}:`, error);
            throw error;
        }
        logger.info(`   ✅ Sesión ${session.sessionNumber} creada: ${dbSession.id}`);
    }

    if (!mergeSessionId) {
        logger.info(`   ✅ Sesión ${session.sessionNumber} creada: ${dbSession.id}`);
    }

    if (mergeSessionId && puntosGPS.length > 0) {
        // v15 T4-04: antes los GPS del merge path se insertaban fuera de transacción.
        // Si el createMany fallaba a mitad (OOM, timeout, crash), la sesión quedaba con
        // GPS parcial sin cleanup automático. Ahora envueltos en $transaction con el
        // mismo timeout que el path normal para garantizar atomicidad.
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
            fix: (p as { fix?: string }).fix ?? null,
            confidence: p.confidence as number | undefined,
            updatedAt: new Date()
        }));
        const mergeTxStart = Date.now();
        await prisma.$transaction(async (tx) => {
            await tx.gpsMeasurement.createMany({ data, skipDuplicates: true });
            try {
                await tx.$executeRaw`
                    UPDATE "GpsMeasurement"
                    SET geog = ST_SetSRID(ST_MakePoint(longitude, latitude), 4326)::geography
                    WHERE "sessionId" = ${dbSession.id}
                      AND latitude IS NOT NULL AND longitude IS NOT NULL
                      AND latitude BETWEEN -90 AND 90 AND longitude BETWEEN -180 AND 180
                      AND geog IS NULL
                `;
            } catch (_) {
                // geog no crítico dentro de la tx; si falla, el rollback mantiene consistencia
            }
        }, { timeout: 300_000 });
        // v15 T4-05: métrica de duración para el merge tx — ayuda a identificar si
        // el root cause del timeout 300s es cardinalidad real o N+1 escondido.
        logger.info(`[merge-gps-tx] session=${dbSession.id} rows=${data.length} ms=${Date.now() - mergeTxStart}`);
    }

    // NOTE: Estabilidad + Rotativo parsing was here but has been moved BEFORE the transaction
    // (after GPS parsing) so that medicionesEstabilidad and medicionesRotativo are populated
    // when the transaction inserts them. See "PARSE ESTABILIDAD" and "PARSE ROTATIVO" blocks above.

    if (metrics) {
        metrics.parseTime += Date.now() - parseStart;
    }

    measurementCount = puntosGPS.length + medicionesEstabilidad.length + medicionesRotativo.length;
    logger.info(`   ✅ ${measurementCount} mediciones insertadas en transacción atómica`);

    if (hasErrors) {
        try {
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

    const response: GuardarSesionResult = {
        sessionId: dbSession.id,
        created: true,
        measurementCount,
        gps: {
            count: puntosGPS.length,
            inferred: gpsInferenceApplied,
            inferenceNotes: gpsInferenceNotes,
            lastPoint: gpsLastPoint,
        },
        gpsParsingStats
    };

    await VehicleStateTracker.updateStateFromSession(dbSession.id).catch(error => {
        logger.warn('   ⚠️ No se pudo actualizar VehicleStateTracker', { sessionId: dbSession.id, error: error?.message });
    });

    return response;
}

/**
 * ✅ MEJORA: Calcula batch size óptimo basado en memoria disponible
 */
export function getOptimalBatchSize(totalRecords: number): number {
    try {
        const memUsage = process.memoryUsage();
        const availableMemory = (memUsage as NodeJS.MemoryUsage & { heapAvailable?: number }).heapAvailable ||
            (memUsage.heapTotal - memUsage.heapUsed) ||
            memUsage.heapTotal;

        if (!availableMemory || availableMemory <= 0 || !isFinite(availableMemory)) {
            return Math.min(5000, Math.max(100, Math.ceil(totalRecords / 10)));
        }

        const estimatedMemoryPerRecord = 500;
        const maxBatchByMemory = Math.floor(availableMemory / estimatedMemoryPerRecord / 2);
        const maxBatchByRecords = Math.min(5000, Math.ceil(totalRecords / 10));
        const optimal = Math.min(maxBatchByMemory, maxBatchByRecords, 5000);
        const result = Math.max(100, optimal);

        if (!isFinite(result) || isNaN(result) || result <= 0) {
            return 5000;
        }

        return result;
    } catch (error) {
        return 5000;
    }
}

/**
 * ✅ MEJORA: Retry logic con exponential backoff
 */
export async function insertWithRetry<T>(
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
            if (attempt === maxRetries - 1) {
                throw error;
            }

            const msg = String(error?.message ?? '');
            const fullError = getFullErrorText(error) || String(error ?? '');

            const isRetryable = error.code === 'P2034' ||
                error.code === 'P1001' ||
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
                throw error;
            }

            const isRecoveryMode = msg.includes('modo de recuperación') ||
                msg.includes('recovery') ||
                fullError.includes('FATAL');
            const delay = isRecoveryMode
                ? [5000, 15000, 45000][attempt] ?? 45000
                : Math.pow(2, attempt) * 1000;

            if (isRecoveryMode) {
                const logger2 = createLogger('ProcessorDataPersistence');
                logger2.warn(`⚠️ PostgreSQL en modo recuperación detectado. Esperando ${delay}ms antes de reintentar ${operation} (intento ${attempt + 1}/${maxRetries})...`);
            } else {
                const logger2 = createLogger('ProcessorDataPersistence');
                logger2.warn(`⚠️ Reintentando ${operation} (intento ${attempt + 1}/${maxRetries}) después de ${delay}ms...`);
            }
            await new Promise(resolve => setTimeout(resolve, delay));
        }
    }
    throw new Error('Max retries exceeded');
}

/**
 * Guarda array de mediciones GPS en BD
 */
export async function guardarMedicionesGPSArray(
    sessionId: string,
    puntos: GPSPoint[]
): Promise<void> {
    if (puntos.length === 0) return;

    const batchSize = getOptimalBatchSize(puntos.length);
    logger.debug(`   📊 Batch size GPS: ${batchSize} (total: ${puntos.length})`);

    for (let i = 0; i < puntos.length; i += batchSize) {
        const batch = puntos.slice(i, i + batchSize);

        await insertWithRetry(async () => {
            const data = batch.map((p) => ({
                sessionId,
                timestamp: p.timestamp,
                latitude: p.latitude,
                longitude: p.longitude,
                altitude: p.altitude,
                hdop: p.hdop || 0,
                speed: p.speed,
                satellites: p.satellites,
                fix: (p as { fix?: string }).fix ?? null,
                confidence: p.confidence,
                updatedAt: new Date()
            }));
            await prisma.gpsMeasurement.createMany({
                data,
                skipDuplicates: true
            });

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
                logger.debug(`   ⚠️ Error poblando geog (no crítico): ${error.message}`);
            }
        }, 3, `GPS batch ${i / batchSize + 1}`);
    }
}

/**
 * Guarda array de mediciones de ESTABILIDAD en BD
 */
export async function guardarMedicionesEstabilidadArray(
    sessionId: string,
    mediciones: StabilityMeasurement[]
): Promise<void> {
    if (mediciones.length === 0) return;

    const batchSize = getOptimalBatchSize(mediciones.length);
    logger.debug(`   📊 Batch size Estabilidad: ${batchSize} (total: ${mediciones.length})`);

    for (let i = 0; i < mediciones.length; i += batchSize) {
        const batch = mediciones.slice(i, i + batchSize);

        await insertWithRetry(async () => {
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
 */
export async function guardarMedicionesRotativoArray(
    sessionId: string,
    mediciones: RotativoMeasurement[]
): Promise<void> {
    if (mediciones.length === 0) return;

    const batchSize = getOptimalBatchSize(mediciones.length);
    logger.debug(`   📊 Batch size Rotativo: ${batchSize} (total: ${mediciones.length})`);

    for (let i = 0; i < mediciones.length; i += batchSize) {
        const batch = mediciones.slice(i, i + batchSize);

        await insertWithRetry(async () => {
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
