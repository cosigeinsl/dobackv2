
import { prisma } from '../lib/prisma';
import { createLogger } from '../utils/logger';
import { logAudit, AuditDecisionTypes } from './AuditService';
import { crearMapaRotativo, encontrarEstadoMasCercano } from './parsers/RobustRotativoParser';

const logger = createLogger('DataCorrelationService');


export interface GPSConRotativo {
    id: string;
    timestamp: Date;
    latitude: number;
    longitude: number;
    speed: number;
    fix: string | null;
    rotativoOn: boolean;
}

export interface EstabilidadConGPS {
    id: string;
    timestamp: Date;
    ax: number;
    ay: number;
    az: number;
    gx: number;
    gy: number;
    gz: number;
    roll: number | null;
    pitch: number | null;
    yaw: number | null;
    si: number;
    sif: number | null;  // ✅ NUEVO: Índice de Estabilidad Frontal
    accmag: number;
    lat: number;
    lon: number;
    speed: number;
    interpolatedGPS: boolean;
}

// ✅ NUEVO: Interfaz para muestras de estabilidad sin GPS
export interface EstabilidadSinGPS {
    id: string;
    timestamp: Date;
    ax: number;
    ay: number;
    az: number;
    gx: number;
    gy: number;
    gz: number;
    roll: number | null;
    pitch: number | null;
    yaw: number | null;
    si: number;
    sif: number | null;
    accmag: number;
    [key: string]: unknown;
}

export interface CorrelacionResult {
    gpsConRotativo: GPSConRotativo[];
    estabilidadConGPS: EstabilidadConGPS[];
    estabilidadSinGPS?: EstabilidadSinGPS[]; // ✅ NUEVO: Muestras sin GPS válido
    estadisticas: {
        puntosGPS: number;
        puntosGPSValidos: number;
        muestrasEstabilidad: number;
        muestrasEstabilidadSinFiltro?: number; // ✅ NUEVO: Total sin filtrar
        cambiosRotativo: number;
        correlacionesGPSRotativo: number;
        correlacionesEstabilidadGPS: number;
    };
}

/**
 * Servicio de Correlación de Datos
 * 
 * Correlaciona:
 * - GPS con ROTATIVO (estado de sirena en cada punto)
 * - ESTABILIDAD con GPS (ubicación de eventos)
 * - Interpola GPS cuando falta señal
 */
export class DataCorrelationService {

    /**
     * Correlaciona todos los datos de una sesión
     */
    async correlacionarSesion(sessionId: string): Promise<CorrelacionResult> {
        logger.info(`Correlacionando datos de sesión ${sessionId}`);

        // 1. Obtener todos los datos de la sesión
        const [gps, estabilidad, rotativo, session] = await Promise.all([
            prisma.gpsMeasurement.findMany({
                where: { sessionId },
                orderBy: { timestamp: 'asc' }
            }),
            prisma.stabilityMeasurement.findMany({
                where: { sessionId },
                orderBy: { timestamp: 'asc' }
            }),
            prisma.rotativoMeasurement.findMany({
                where: { sessionId },
                orderBy: { timestamp: 'asc' }
            }),
            prisma.session.findUnique({
                where: { id: sessionId },
                select: { startTime: true, endTime: true }
            })
        ]);

        // ✅ INSTRUMENTACIÓN: Calcular duración para densidad GPS (sin spreads para evitar explosión de memoria)
        let duracionSegundos = 0;
        if (session?.startTime && session?.endTime) {
            // ✅ AJUSTE: Verificar ambos startTime y endTime, y proteger contra duraciones negativas
            duracionSegundos = Math.max(0, Math.floor((session.endTime.getTime() - session.startTime.getTime()) / 1000));
        } else if (estabilidad.length > 0 && gps.length > 0) {
            // ✅ CORRECCIÓN: Usar primeros/últimos elementos (ya vienen ordenados) en lugar de spreads
            const t0Est = estabilidad[0].timestamp.getTime();
            const t1Est = estabilidad[estabilidad.length - 1].timestamp.getTime();
            const t0Gps = gps[0].timestamp.getTime();
            const t1Gps = gps[gps.length - 1].timestamp.getTime();
            const t0 = Math.min(t0Est, t0Gps);
            const t1 = Math.max(t1Est, t1Gps);
            duracionSegundos = Math.max(0, Math.floor((t1 - t0) / 1000)); // ✅ AJUSTE: Proteger contra negativos
        }

        logger.info(`Datos obtenidos: GPS=${gps.length}, ESTABILIDAD=${estabilidad.length}, ROTATIVO=${rotativo.length}`);

        // 2. Crear mapa de estado rotativo por timestamp
        const rotativoMap = crearMapaRotativo(rotativo.map(r => ({
            timestamp: r.timestamp,
            state: r.state
        })));

        // 3. Correlacionar GPS con Rotativo
        let correlacionesGPSRotativo = 0;
        const gpsConRotativo: GPSConRotativo[] = gps.map(g => {
            const estado = encontrarEstadoMasCercano(g.timestamp, rotativoMap, 5000);

            if (estado !== null) {
                correlacionesGPSRotativo++;
            }

            return {
                id: g.id,
                timestamp: g.timestamp,
                latitude: g.latitude,
                longitude: g.longitude,
                speed: g.speed,
                fix: g.fix,
                rotativoOn: estado === '1'
            };
        });

        // 4. Correlacionar Estabilidad con GPS
        // ✅ INSTRUMENTACIÓN: Convertir map+filter en for-loop explícito para medir causas de filtrado
        const MAX_DIFF_MS = 5000; // Ventana de correlación GPS (5s)
        const estabilidadConGPS: EstabilidadConGPS[] = [];

        // ✅ INSTRUMENTACIÓN: Contadores detallados (categorías mutuamente excluyentes)
        const estabilidadTotal = estabilidad.length;
        let conGPSenVentana5s = 0;
        let noGpsInWindow = 0; // gpsMasCercano === null (no GPS en ventana ±5s)
        let gpsCoordsZero = 0; // gpsMasCercano existe pero lat/lon = 0,0
        let gpsOutOfGeoRange = 0; // gpsMasCercano existe, coords no 0,0 pero fuera rango España
        let debugLogCount = 0; // Limitar logs debug para no saturar
        const MAX_DEBUG_LOGS = 10; // Máximo 10 logs debug por sesión

        // ✅ MEJORA C: Calcular leadingGapSec básico ANTES de decidir aplicar offset (para guardarraíl)
        // Esto permite detectar "gap de arranque" y bloquear la aplicación de offset
        let leadingGapSecBasico: number | null = null;
        let overlapRatioBasico: number | null = null;
        if (estabilidad.length > 0 && gps.length > 0) {
            const estStart = estabilidad[0].timestamp.getTime();
            const estEnd = estabilidad[estabilidad.length - 1].timestamp.getTime();
            const gpsStart = gps[0].timestamp.getTime();
            const gpsEnd = gps[gps.length - 1].timestamp.getTime();
            leadingGapSecBasico = Math.floor((gpsStart - estStart) / 1000);
            const overlapStartBasico = Math.max(estStart, gpsStart);
            const overlapEndBasico = Math.min(estEnd, gpsEnd);
            const overlapDurationBasico = Math.max(0, overlapEndBasico - overlapStartBasico);
            const estDurationBasico = estEnd - estStart;
            overlapRatioBasico = estDurationBasico > 0 ? overlapDurationBasico / estDurationBasico : 0;
        }

        // ✅ COMPENSACIÓN DE OFFSET: Calcular y aplicar offset temporal cuando sea necesario
        // Calcular offset estimado usando mediana de deltas (robusto a outliers)
        let estimatedOffsetMsMedian: number | null = null; // ✅ CAMBIO: Nombre más claro (mediana)
        let offsetStability: number | null = null; // p90 - p10
        let offsetConfidence: number = 0; // Porcentaje de deltas cerca de la mediana
        let appliedOffsetMs: number = 0; // Offset realmente aplicado en la correlación
        let ratioVentanaBeforeOffset: number | null = null;

        // ✅ CORRECCIÓN 1: Evitar SAMPLE_SIZE=0 (división por 0)
        // ✅ MEJORA 4: Permitir estimación con gps.length >= 2 (suficiente para estimar offset)
        if (estabilidad.length >= 10 && gps.length >= 2) {
            // ✅ Estimar offset: tomar N muestras representativas de estabilidad
            const raw = Math.floor(estabilidad.length / 10);
            const SAMPLE_SIZE = Math.min(50, Math.max(10, raw)); // ✅ CORRECCIÓN: mínimo 10 para evitar división por 0
            const step = Math.max(1, Math.floor(estabilidad.length / SAMPLE_SIZE));
            const deltas: number[] = [];

            for (let i = 0; i < estabilidad.length; i += step) {
                const e = estabilidad[i];
                // ✅ CRÍTICO: Fallback escalonado para estimación de offset
                // Primero intenta 10 min (evita GPS equivocado en sesiones normales)
                // Si no encuentra, intenta 30 min (para offsets grandes hasta ~24 min)
                // Esto mantiene seguridad pero no rompe casos extremos
                let gpsMasCercano = this.encontrarPuntoGPSMasCercano(e.timestamp, gps, 10 * 60 * 1000);
                if (!gpsMasCercano) {
                    // Fallback: si no hay GPS en 10 min, intentar 30 min (solo para estimación)
                    gpsMasCercano = this.encontrarPuntoGPSMasCercano(e.timestamp, gps, 30 * 60 * 1000);
                }
                if (gpsMasCercano) {
                    const delta = gpsMasCercano.timestamp.getTime() - e.timestamp.getTime();
                    deltas.push(delta);
                }
            }

            // ✅ INSTRUMENTACIÓN: Logging de muestreo para diagnóstico
            // ✅ CORRECCIÓN: Cambiar a info para que aparezca en logs (debug puede estar deshabilitado)
            const muestrasEvaluadas = Math.ceil(estabilidad.length / step);
            logger.info(`🔍 [OFFSET ESTIMATOR] Sesión ${sessionId.substring(0, 8)}...:`, {
                muestrasEvaluadas,
                deltasEncontrados: deltas.length,
                ratioDeltas: muestrasEvaluadas > 0 ? (deltas.length / muestrasEvaluadas * 100).toFixed(1) + '%' : '0%',
                advertencia: deltas.length < 5 ? '⚠️ Muy pocos deltas para estimar offset con fiabilidad' : null
            });

            // ✅ INSTRUMENTACIÓN: Warning si hay muy pocos deltas
            if (deltas.length < 5) {
                logger.warn(`⚠️ [OFFSET ESTIMATOR] Muy pocos deltas para estimar offset con fiabilidad`, {
                    sessionId: sessionId.substring(0, 8) + '...',
                    deltas: deltas.length,
                    muestrasEvaluadas,
                    razon: 'Posibles causas: pocos GPS, huecos grandes en datos, o offset muy extremo'
                });
            }

            // ✅ Variables para criterios de aplicación (definidas fuera del if para logging)
            let offsetSeveroMedian = false;
            let offsetMuySevero = false;
            let offsetExtremo = false;
            let umbralConfianza = 0.60; // Default
            let confianzaSuficiente = false;
            let estabilidadRazonable = false;

            if (deltas.length > 0) {
                // ✅ Calcular mediana (robusta a outliers)
                const sortedDeltas = [...deltas].sort((a, b) => a - b);
                const medianIndex = Math.floor(sortedDeltas.length / 2);
                estimatedOffsetMsMedian = sortedDeltas.length % 2 === 0
                    ? (sortedDeltas[medianIndex - 1] + sortedDeltas[medianIndex]) / 2
                    : sortedDeltas[medianIndex];

                // ✅ Calcular estabilidad del offset (p90 - p10)
                const p10Index = Math.floor(sortedDeltas.length * 0.1);
                const p90Index = Math.floor(sortedDeltas.length * 0.9);
                offsetStability = sortedDeltas[p90Index] - sortedDeltas[p10Index];

                // ✅ Calcular confianza: porcentaje de deltas dentro de ±30s del offset mediano
                const toleranceMs = 30 * 1000; // 30 segundos de tolerancia
                const closeDeltas = deltas.filter(d => Math.abs(d - (estimatedOffsetMsMedian ?? 0)) <= toleranceMs).length;
                offsetConfidence = deltas.length > 0 ? closeDeltas / deltas.length : 0;

                // ✅ DECISIÓN: Aplicar offset solo si es severo y confiable
                // Criterios:
                // 1. Offset absoluto >= 120s (offset severo)
                // 2. Confianza suficiente (adaptativa según severidad del offset)
                // 3. Estabilidad razonable (p90-p10 < 5 minutos) - evita offsets muy variables
                // ✅ MEJORA 3: Relajar criterio de estabilidad cuando el offset es muy severo
                // Si abs(mediana) > 600s, permitir p90-p10 < 15 min para no bloquear offsets reales
                // ✅ AJUSTE: Relajar criterio de confianza cuando el offset es muy severo
                // Offsets grandes pueden tener más variabilidad natural, así que bajamos el umbral
                offsetSeveroMedian = Math.abs(estimatedOffsetMsMedian) >= 120 * 1000; // >= 120s
                offsetMuySevero = Math.abs(estimatedOffsetMsMedian) > 600 * 1000; // > 600s (10 min)
                offsetExtremo = Math.abs(estimatedOffsetMsMedian) > 1200 * 1000; // > 1200s (20 min)

                // ✅ AJUSTE: Confianza adaptativa según severidad del offset
                // - Normal (120-600s): 60% (estricto)
                // - Muy severo (600-1200s): 40% (más flexible)
                // - Extremo (>1200s): 30% (muy flexible, pero aún requiere cierta consistencia)
                umbralConfianza = offsetExtremo ? 0.30 : offsetMuySevero ? 0.40 : 0.60;
                confianzaSuficiente = offsetConfidence >= umbralConfianza;

                // Estabilidad razonable: 5 min para offsets normales, 15 min para offsets muy severos
                estabilidadRazonable = offsetStability < (offsetMuySevero ? 15 * 60 * 1000 : 5 * 60 * 1000);

                // ✅ MEJORA C: Guardarraíl - NO aplicar offset si es gap de arranque (no offset constante)
                // Detectar gap de arranque: leading gap grande, mediana pequeña, overlap razonable
                const esGapDeArranqueBasico = leadingGapSecBasico !== null && Math.abs(leadingGapSecBasico) > 120 &&
                    Math.abs(estimatedOffsetMsMedian) < 120 * 1000 && // Mediana pequeña (< 120s)
                    overlapRatioBasico !== null && overlapRatioBasico > 0.5; // Al menos 50% de overlap
                
                // ✅ CORRECCIÓN: Bloquear aplicación de offset si es gap de arranque
                const shouldApplyOffset = offsetSeveroMedian && confianzaSuficiente && estabilidadRazonable && !esGapDeArranqueBasico;

                if (shouldApplyOffset) {
                    appliedOffsetMs = estimatedOffsetMsMedian;
                    logger.info(`🔧 [COMPENSACIÓN OFFSET] Aplicando offset de ${(appliedOffsetMs / 1000).toFixed(1)}s para sesión ${sessionId.substring(0, 8)}...`, {
                        offsetMs: appliedOffsetMs,
                        offsetSec: (appliedOffsetMs / 1000).toFixed(1),
                        confidence: (offsetConfidence * 100).toFixed(1) + '%',
                        stability: (offsetStability / 1000).toFixed(1) + 's',
                        criterios: {
                            offsetSeveroMedian,
                            confianzaSuficiente,
                            estabilidadRazonable,
                            esGapDeArranque: false
                        }
                    });
                    
                    // ✅ PLASMA: Persistir evidencia de offset aplicado
                    try {
                        await prisma.evidence.create({
                            data: {
                                sessionId,
                                type: "TEMPORAL_CORRELATION",
                                confidence: offsetConfidence,
                                method: "OFFSET_MEDIAN",
                                metadata: {
                                    offsetMs: appliedOffsetMs,
                                    offsetSec: appliedOffsetMs / 1000,
                                    offsetStability: offsetStability,
                                    estimatedOffsetMsMedian: estimatedOffsetMsMedian,
                                    deltasCount: deltas.length,
                                    closeDeltasCount: closeDeltas,
                                    umbralConfianza: umbralConfianza,
                                    offsetSevero: offsetSeveroMedian,
                                    offsetMuySevero: offsetMuySevero,
                                    offsetExtremo: offsetExtremo
                                },
                                validated: {
                                    passed: true,
                                    validations: [
                                        "OFFSET_SEVERO",
                                        "CONFIANZA_SUFICIENTE",
                                        "ESTABILIDAD_RAZONABLE"
                                    ],
                                    timestamp: new Date().toISOString()
                                }
                            }
                        });
                        logger.debug(`✅ [PLASMA] Evidencia de offset persistida para sesión ${sessionId.substring(0, 8)}...`);
                    } catch (error: unknown) {
                        // No crítico si falla, solo loggear
                        logger.warn(`⚠️ [PLASMA] Error persistiendo evidencia de offset: ${error instanceof Error ? error.message : String(error)}`);
                    }
                    
                    // ✅ PLASMA: Auditar decisión de aplicar offset
                    logAudit({
                        decision: AuditDecisionTypes.APPLY_OFFSET,
                        who: 'SYSTEM',
                        what: {
                            sessionId,
                            applied: true,
                            offsetMs: appliedOffsetMs,
                            offsetSec: appliedOffsetMs / 1000,
                            confidence: offsetConfidence,
                            stability: offsetStability,
                            estimatedOffsetMsMedian: estimatedOffsetMsMedian,
                            deltasCount: deltas.length
                        },
                        why: `Offset ${(appliedOffsetMs/1000).toFixed(1)}s applied with ${(offsetConfidence*100).toFixed(1)}% confidence`,
                        confidence: offsetConfidence,
                        sessionId
                    }).catch(err => {
                        logger.debug(`Error en auditoría de offset: ${err.message}`);
                    });
                } else {
                    // ✅ MEJORA C: Log específico si se bloqueó por gap de arranque
                    if (esGapDeArranqueBasico) {
                        logger.info(`🟡 [COMPENSACIÓN OFFSET] Offset bloqueado: gap de arranque detectado (no offset constante) para sesión ${sessionId.substring(0, 8)}...`, {
                            offsetMs: estimatedOffsetMsMedian,
                            offsetSec: estimatedOffsetMsMedian ? (estimatedOffsetMsMedian / 1000).toFixed(1) : null,
                            leadingGapSec: leadingGapSecBasico,
                            overlapRatio: overlapRatioBasico !== null ? (overlapRatioBasico * 100).toFixed(1) + '%' : null,
                            razon: 'Gap de arranque detectado: GPS empieza tarde pero mediana de offset es pequeña. No es offset constante.'
                        });
                    }
                    
                    // ✅ PLASMA: Auditar decisión de NO aplicar offset
                    const razonNoAplicado = !offsetSeveroMedian ? 'Offset not severe' :
                        !confianzaSuficiente ? 'Insufficient confidence' :
                        !estabilidadRazonable ? 'Poor stability' : 
                        esGapDeArranqueBasico ? 'Startup gap detected' : 'Unknown';
                    
                    logAudit({
                        decision: AuditDecisionTypes.APPLY_OFFSET,
                        who: 'SYSTEM',
                        what: {
                            sessionId,
                            applied: false,
                            reason: razonNoAplicado,
                            offsetMs: estimatedOffsetMsMedian,
                            offsetSec: estimatedOffsetMsMedian ? (estimatedOffsetMsMedian / 1000).toFixed(1) : null,
                            confidence: offsetConfidence,
                            stability: offsetStability,
                            offsetSevero: offsetSeveroMedian,
                            confianzaSuficiente: confianzaSuficiente,
                            estabilidadRazonable: estabilidadRazonable,
                            esGapDeArranque: esGapDeArranqueBasico
                        },
                        why: `Offset not applied: ${razonNoAplicado}`,
                        confidence: 1.0, // Confianza alta en la decisión de no aplicar
                        sessionId
                    }).catch(err => {
                        logger.debug(`Error en auditoría de offset: ${err.message}`);
                    });
                    const umbralEstabilidad = offsetMuySevero ? '15min' : '5min';
                    // ✅ CORRECCIÓN: Cambiar a info cuando el offset es severo pero no se aplica (para diagnóstico)
                    const logLevel = offsetSeveroMedian ? logger.info.bind(logger) : logger.debug.bind(logger);
                    logLevel(`ℹ️ [COMPENSACIÓN OFFSET] Offset no aplicado para sesión ${sessionId.substring(0, 8)}...`, {
                        offsetMs: estimatedOffsetMsMedian,
                        offsetSec: estimatedOffsetMsMedian ? (estimatedOffsetMsMedian / 1000).toFixed(1) : null,
                        offsetMsMedian: estimatedOffsetMsMedian,
                        offsetSecMedian: estimatedOffsetMsMedian ? (estimatedOffsetMsMedian / 1000).toFixed(1) : null,
                        confidence: (offsetConfidence * 100).toFixed(1) + '%',
                        stability: offsetStability !== null ? (offsetStability / 1000).toFixed(1) + 's' : null,
                        criterios: {
                            offsetSeveroMedian,
                            confianzaSuficiente,
                            estabilidadRazonable,
                            offsetMuySevero
                        },
                        razon: !offsetSeveroMedian ? 'Offset no severo (< 120s)' :
                            !confianzaSuficiente ? `Confianza insuficiente (${(offsetConfidence * 100).toFixed(1)}% < ${(umbralConfianza * 100).toFixed(0)}%)` :
                                !estabilidadRazonable ? `Estabilidad pobre (p90-p10 = ${offsetStability ? (offsetStability / 1000).toFixed(1) : 'N/A'}s >= ${umbralEstabilidad})` :
                                    'Desconocido',
                        umbralConfianzaRequerido: (umbralConfianza * 100).toFixed(0) + '%'
                    });
                }
            }
        }

        // ✅ MEJORA A: Calcular rangos de solape DESPUÉS de determinar appliedOffsetMs (para usar timestamps ajustados)
        // Se calculará después del bloque de offset compensation

        // ✅ CORRELACIÓN REAL: Aplicar offset si fue calculado y aprobado
        // ✅ MEJORA 1: Calcular ratioVentanaBeforeOffset sobre muestra representativa (no todo el array)
        // Usar la misma muestra que se usó para calcular deltas, o máximo 200 puntos para diagnóstico
        if (appliedOffsetMs !== 0) {
            // Usar la misma muestra representativa que se usó para calcular deltas
            const raw = Math.floor(estabilidad.length / 10);
            const SAMPLE_SIZE_FOR_DIAG = Math.min(200, Math.max(10, raw)); // Máximo 200 puntos para diagnóstico
            const step = Math.max(1, Math.floor(estabilidad.length / SAMPLE_SIZE_FOR_DIAG));

            let conGPSenVentana5sBeforeOffset = 0;
            let muestrasEvaluadas = 0;

            for (let i = 0; i < estabilidad.length; i += step) {
                const e = estabilidad[i];
                const gpsMasCercano = this.encontrarPuntoGPSMasCercano(e.timestamp, gps, MAX_DIFF_MS);
            if (gpsMasCercano) {
                    conGPSenVentana5sBeforeOffset++;
                }
                muestrasEvaluadas++;
            }

            // Calcular ratio sobre la muestra evaluada (extrapolado al total)
            ratioVentanaBeforeOffset = muestrasEvaluadas > 0
                ? (conGPSenVentana5sBeforeOffset / muestrasEvaluadas)
                : 0;
        }

        // ✅ MEJORA A: Calcular rangos de solape usando timestamps ajustados (si se aplicó offset)
        // ✅ CORRECCIÓN 1: Usar timestamps ajustados para calcular solape cuando se aplica offset
        let overlapStart: number | null = null;
        let overlapEnd: number | null = null;
        if (estabilidad.length > 0 && gps.length > 0) {
            // Usar timestamps ajustados si se aplicó offset (solo para métricas de solape, no para persistencia)
            const estStart = appliedOffsetMs !== 0 
                ? estabilidad[0].timestamp.getTime() + appliedOffsetMs
                : estabilidad[0].timestamp.getTime();
            const estEnd = appliedOffsetMs !== 0
                ? estabilidad[estabilidad.length - 1].timestamp.getTime() + appliedOffsetMs
                : estabilidad[estabilidad.length - 1].timestamp.getTime();
            const gpsStart = gps[0].timestamp.getTime();
            const gpsEnd = gps[gps.length - 1].timestamp.getTime();
            overlapStart = Math.max(estStart, gpsStart);
            overlapEnd = Math.min(estEnd, gpsEnd);
        }

        // ✅ MEJORA A: Contadores para ratios de solape (calculados durante el loop principal)
        let estabilidadEnSolape = 0;
        let conGPSenVentana5sEnSolape = 0;
        let estabilidadConGPSEnSolape = 0;

        // ✅ NUEVO: Array para muestras de estabilidad sin GPS
        const estabilidadSinGPS: EstabilidadSinGPS[] = [];

        for (const e of estabilidad) {
            // Usar timestamp ajustado si se aplicó offset, sino usar timestamp original
            const timestampParaBusqueda = appliedOffsetMs !== 0
                ? new Date(e.timestamp.getTime() + appliedOffsetMs)
                : e.timestamp;
            
            // ✅ CORRECCIÓN 2: Usar timestamp ajustado (tSearch) para determinar si está en solape
            const tSearch = timestampParaBusqueda.getTime();
            const estaEnSolape = overlapStart !== null && overlapEnd !== null && tSearch >= overlapStart && tSearch <= overlapEnd;
            if (estaEnSolape) {
                estabilidadEnSolape++;
            }

            const gpsMasCercano = this.encontrarPuntoGPSMasCercano(timestampParaBusqueda, gps, MAX_DIFF_MS);

            let lat = 0;
            let lon = 0;
            let speed = 0;

            // ✅ CORRECCIÓN: Categorías mutuamente excluyentes para evitar doble conteo
            if (!gpsMasCercano) {
                // Caso 1: No hay GPS en ventana ±5s
                noGpsInWindow++;
                // ✅ INSTRUMENTACIÓN: Log debug limitado para no saturar
                if (debugLogCount < MAX_DEBUG_LOGS) {
                    logger.debug(`⚠️ Muestra de estabilidad sin GPS en ventana ±5s: timestamp=${e.timestamp.toISOString()}`);
                    debugLogCount++;
                }
                // ✅ NUEVO: Agregar a estabilidadSinGPS en lugar de descartar
                estabilidadSinGPS.push({
                    id: e.id,
                    timestamp: e.timestamp,
                    ax: e.ax,
                    ay: e.ay,
                    az: e.az,
                    gx: e.gx,
                    gy: e.gy,
                    gz: e.gz,
                    roll: e.roll,
                    pitch: e.pitch,
                    yaw: e.yaw,
                    si: e.si,
                    // eslint-disable-next-line @typescript-eslint/no-explicit-any -- sif is computed field not in base Prisma type
                    sif: (e as any).sif ?? null,
                    accmag: e.accmag
                });
                continue; // Continuar con siguiente muestra
            }

            // GPS encontrado: extraer coordenadas
            conGPSenVentana5s++;
            // ✅ MEJORA A: Contar si está en solape
            if (estaEnSolape) {
                conGPSenVentana5sEnSolape++;
            }
            lat = gpsMasCercano.latitude;
            lon = gpsMasCercano.longitude;
            speed = gpsMasCercano.speed || 0;

            // ✅ INSTRUMENTACIÓN: Evaluar filtro geográfico con desglose
            const tieneGPSValido = lat !== 0 && lon !== 0 &&
                lat >= 35 && lat <= 45 &&
                lon >= -10 && lon <= 5;

            if (!tieneGPSValido) {
                // ✅ CORRECCIÓN: Categorías mutuamente excluyentes
                if (lat === 0 && lon === 0) {
                    // Caso 2: GPS encontrado pero coordenadas son 0,0
                    gpsCoordsZero++;
                    if (debugLogCount < MAX_DEBUG_LOGS) {
                        logger.debug(`⚠️ Muestra de estabilidad con GPS pero coords 0,0: timestamp=${e.timestamp.toISOString()}`);
                        debugLogCount++;
                    }
                } else {
                    // Caso 3: GPS encontrado pero fuera de rango geográfico
                    gpsOutOfGeoRange++;
                    if (debugLogCount < MAX_DEBUG_LOGS) {
                        logger.debug(`⚠️ Muestra de estabilidad con GPS fuera de rango: lat=${lat}, lon=${lon}, timestamp=${e.timestamp.toISOString()}`);
                        debugLogCount++;
                    }
                }
                // ✅ NUEVO: Agregar a estabilidadSinGPS en lugar de descartar
                estabilidadSinGPS.push({
                    id: e.id,
                    timestamp: e.timestamp,
                    ax: e.ax,
                    ay: e.ay,
                    az: e.az,
                    gx: e.gx,
                    gy: e.gy,
                    gz: e.gz,
                    roll: e.roll,
                    pitch: e.pitch,
                    yaw: e.yaw,
                    si: e.si,
                    // eslint-disable-next-line @typescript-eslint/no-explicit-any -- sif is computed field not in base Prisma type
                    sif: (e as any).sif ?? null,
                    accmag: e.accmag
                });
                continue; // Continuar con siguiente muestra
            }

            // Muestra válida: agregar a resultado
            // ✅ MEJORA A: Contar si está en solape y tiene GPS válido
            if (estaEnSolape) {
                estabilidadConGPSEnSolape++;
            }
            estabilidadConGPS.push({
                id: e.id,
                timestamp: e.timestamp,
                ax: e.ax,
                ay: e.ay,
                az: e.az,
                gx: e.gx,
                gy: e.gy,
                gz: e.gz,
                roll: e.roll,
                pitch: e.pitch,
                yaw: e.yaw,
                si: e.si,
                // eslint-disable-next-line @typescript-eslint/no-explicit-any -- sif is computed field not in base Prisma type
                sif: (e as any).sif ?? null,
                accmag: e.accmag,
                lat,
                lon,
                speed,
                interpolatedGPS: false
            });
        }

        // ✅ INSTRUMENTACIÓN: Mantener cálculo original de puntosGPSValidos (rango estricto [-5, -1])
        // NO cambiar comportamiento: este es el cálculo que se usa históricamente
        const puntosGPSValidos = gps.filter(g => {
            const coordenadasValidas = g.latitude && g.longitude &&
                g.latitude !== 0 && g.longitude !== 0 &&
                g.latitude > 35 && g.latitude < 45 &&
                g.longitude > -5 && g.longitude < -1; // ✅ ORIGINAL: Rango estricto (no cambiar)
            return coordenadasValidas && g.satellites >= 4;
        }).length;

        // ✅ INSTRUMENTACIÓN: Añadir métrica adicional con rango amplio [-10, 5] para diagnóstico
        const puntosGPSValidosRangoAmplio = gps.filter(g => {
            const coordenadasValidas = g.latitude && g.longitude &&
                g.latitude !== 0 && g.longitude !== 0 &&
                g.latitude > 35 && g.latitude < 45 &&
                g.longitude > -10 && g.longitude < 5; // Rango amplio para comparación
            return coordenadasValidas && g.satellites >= 4;
        }).length;

        // ✅ INSTRUMENTACIÓN: Calcular ratios y métricas diagnósticas (guardar como números 0..1)
        const ratioVentana = estabilidadTotal > 0 ? (conGPSenVentana5s / estabilidadTotal) : 0;
        const ratioFinal = estabilidadTotal > 0 ? (estabilidadConGPS.length / estabilidadTotal) : 0;
        const ratioRango = conGPSenVentana5s > 0 ? (estabilidadConGPS.length / conGPSenVentana5s) : 0;
        const densidadGPS = duracionSegundos > 0 ? (gps.length / duracionSegundos) : 0;

        // ✅ MEJORA A: Calcular ratios de cobertura en solape efectivo (ya calculados durante el loop principal)
        const ratioVentanaEnSolape = estabilidadEnSolape > 0 ? (conGPSenVentana5sEnSolape / estabilidadEnSolape) : null;
        const ratioFinalEnSolape = estabilidadEnSolape > 0 ? (estabilidadConGPSEnSolape / estabilidadEnSolape) : null;
        
        // ✅ MEJORA 4: Calcular densidad GPS en solape (más relevante que densidad global cuando hay gaps)
        let densidadGPSEnSolape: number | null = null;
        if (overlapStart !== null && overlapEnd !== null && overlapEnd > overlapStart) {
            const duracionSolapeSegundos = Math.floor((overlapEnd - overlapStart) / 1000);
            densidadGPSEnSolape = duracionSolapeSegundos > 0 ? (gps.length / duracionSolapeSegundos) : null;
        }

        // ✅ NUEVO: Si no se aplicó offset, ratioVentanaBeforeOffset = ratioVentana actual
        // (cuando se aplica offset, ratioVentana ya es el "after", así que no necesitamos ratioVentanaAfterOffset)
        if (appliedOffsetMs === 0 && ratioVentanaBeforeOffset === null) {
            ratioVentanaBeforeOffset = ratioVentana;
        }

        // ✅ INSTRUMENTACIÓN: Criterios de diagnóstico mejorados
        // GPS insuficiente: menos de 10 puntos O densidad muy baja (< 0.01 puntos/s = 1 cada 100s)
        const gpsInsuficiente = gps.length < 10 || (duracionSegundos > 0 && densidadGPS < 0.01);
        // Densidad baja: menos de 0.1 puntos/s (1 cada 10s) - solo como warning de interpretación
        const densidadBaja = densidadGPS < 0.1;

        // ✅ MEJORA A: Calcular métricas de gaps y overlap para distinguir "offset constante" vs "gap de arranque"
        let leadingGapSec: number | null = null;
        let trailingGapSec: number | null = null;
        let overlapRatio: number | null = null;
        let estimatedOffsetSecStartDiff: number | null = null;
        
        // ✅ CORRECCIÓN 1: Recalcular leadingGapSec y overlapRatio usando timestamps ajustados (si se aplicó offset)
        // Esto asegura que las métricas reflejen el solape real después de aplicar offset
        if (estabilidad.length > 0 && gps.length > 0) {
            // Usar timestamps ajustados si se aplicó offset (solo para métricas, no para persistencia)
            const estStart = appliedOffsetMs !== 0
                ? estabilidad[0].timestamp.getTime() + appliedOffsetMs
                : estabilidad[0].timestamp.getTime();
            const estEnd = appliedOffsetMs !== 0
                ? estabilidad[estabilidad.length - 1].timestamp.getTime() + appliedOffsetMs
                : estabilidad[estabilidad.length - 1].timestamp.getTime();
            const gpsStart = gps[0].timestamp.getTime();
            const gpsEnd = gps[gps.length - 1].timestamp.getTime();
            
            // Leading gap: GPS empieza después de estabilidad (positivo) o antes (negativo)
            leadingGapSec = Math.floor((gpsStart - estStart) / 1000);
            
            // Trailing gap: GPS termina antes de estabilidad (positivo) o después (negativo)
            trailingGapSec = Math.floor((estEnd - gpsEnd) / 1000);
            
            // Overlap: rango donde ambos streams existen simultáneamente (usando timestamps ajustados)
            const overlapStartCalc = Math.max(estStart, gpsStart);
            const overlapEndCalc = Math.min(estEnd, gpsEnd);
            const overlapDuration = Math.max(0, overlapEndCalc - overlapStartCalc);
            const estDuration = estEnd - estStart;
            
            // Ratio de overlap: qué % de estabilidad cae dentro del rango GPS
            overlapRatio = estDuration > 0 ? overlapDuration / estDuration : 0;
            
            // Mantener compatibilidad: estimatedOffsetSecStartDiff = leadingGapSec (sin offset, para comparación)
            // Usar leadingGapSecBasico si está disponible, sino leadingGapSec
            estimatedOffsetSecStartDiff = leadingGapSecBasico !== null ? leadingGapSecBasico : leadingGapSec;
        }

        // ✅ AJUSTE: Diagnóstico mejorado - usar offset mediano si está disponible, sino diferencia de inicios
        // Prioridad: appliedOffsetMs > estimatedOffsetMsMedian > estimatedOffsetSecStartDiff
        const offsetParaDiagnostico = appliedOffsetMs !== 0
            ? appliedOffsetMs / 1000
            : estimatedOffsetMsMedian !== null
                ? estimatedOffsetMsMedian / 1000
                : estimatedOffsetSecStartDiff;

        const offsetSeveroMedian = estimatedOffsetMsMedian !== null && Math.abs(estimatedOffsetMsMedian) >= 120 * 1000;
        const offsetSevero = offsetParaDiagnostico !== null && Math.abs(offsetParaDiagnostico) > 120;
        const correlacionDebil = ratioVentana < 0.8;
        const casoAExtremo = ratioVentana < 0.2;
        const casoAModerado = ratioVentana >= 0.2 && ratioVentana < 0.5 && offsetSevero;
        
        // ✅ MEJORA A: Distinguir "offset constante" vs "gap de arranque"
        // Si la mediana es pequeña pero el leading gap es grande, es un "gap de arranque", no un offset constante
        // ✅ MEJORA 3: Añadir check de ratioVentanaEnSolape para evitar falsos positivos (GPS intermitente)
        const esGapDeArranque = leadingGapSec !== null && Math.abs(leadingGapSec) > 120 && 
            estimatedOffsetMsMedian !== null && Math.abs(estimatedOffsetMsMedian) < 120 * 1000 &&
            overlapRatio !== null && overlapRatio > 0.5 && // Al menos 50% de overlap
            (ratioVentanaEnSolape === null || ratioVentanaEnSolape >= 0.8); // Ratio en solape debe ser bueno (no GPS intermitente)
        
        const esOffsetConstante = offsetSeveroMedian && 
            offsetConfidence >= 0.3 && // Al menos 30% de confianza
            offsetStability !== null && offsetStability < 10 * 60 * 1000; // Estabilidad < 10 min

        // ✅ INSTRUMENTACIÓN: Log resumen estructurado en info
        const sid8 = sessionId.slice(0, 8); // ✅ AJUSTE: Evitar substring repetido

        // ✅ AJUSTE: Calcular totalFiltradas como suma de categorías (coherencia estricta)
        const totalFiltradas = noGpsInWindow + gpsCoordsZero + gpsOutOfGeoRange;
        const totalFiltradasPorDiferencia = estabilidadTotal - estabilidadConGPS.length;

        // ✅ AJUSTE: Sanity check - si difieren, puede indicar un problema en el flujo
        if (Math.abs(totalFiltradas - totalFiltradasPorDiferencia) > 0) {
            logger.warn(`⚠️ [CORRELACIÓN GPS] Inconsistencia en totalFiltradas: suma=${totalFiltradas}, diferencia=${totalFiltradasPorDiferencia} para sesión ${sid8}...`);
        }

        logger.info(`📊 [CORRELACIÓN GPS] Sesión ${sid8}...:`, {
            sessionId: sid8 + '...',
            ventanaUsada: `${MAX_DIFF_MS}ms`,
            duracionSegundos,
            // Totales
            estabilidadTotal,
            gpsTotal: gps.length,
            rotativoTotal: rotativo.length,
            // Correlación por ventana
            conGPSenVentana5s,
            // Filtrado posterior (desglose - categorías mutuamente excluyentes)
            noGpsInWindow,
            gpsCoordsZero,
            gpsOutOfGeoRange,
            totalFiltradas, // ✅ AJUSTE: Métrica clave - total de muestras filtradas
            final: estabilidadConGPS.length,
            // Ratios (números 0..1 para agregación)
            ratioVentana,
            ratioFinal,
            ratioRango,
            // Ratios formateados (para legibilidad)
            ratioVentanaPct: (ratioVentana * 100).toFixed(1) + '%',
            ratioFinalPct: (ratioFinal * 100).toFixed(1) + '%',
            ratioRangoPct: (ratioRango * 100).toFixed(1) + '%',
            // ✅ MEJORA A: Ratios de cobertura en solape efectivo (más relevante cuando hay leading gap)
            ratioVentanaEnSolape: ratioVentanaEnSolape !== null ? ratioVentanaEnSolape : null,
            ratioFinalEnSolape: ratioFinalEnSolape !== null ? ratioFinalEnSolape : null,
            ratioVentanaEnSolapePct: ratioVentanaEnSolape !== null ? (ratioVentanaEnSolape * 100).toFixed(1) + '%' : null,
            ratioFinalEnSolapePct: ratioFinalEnSolape !== null ? (ratioFinalEnSolape * 100).toFixed(1) + '%' : null,
            estabilidadEnSolape, // Número de muestras de estabilidad dentro del solape
            conGPSenVentana5sEnSolape, // Muestras con GPS en ventana dentro del solape
            estabilidadConGPSEnSolape, // Muestras finales (con GPS válido) dentro del solape
            // GPS válido (original + métrica adicional)
            puntosGPSValidos, // Rango estricto [-5, -1] (original, no cambiar)
            puntosGPSValidosRangoAmplio, // Rango amplio [-10, 5] (métrica diagnóstica)
            ratioGPSValido: gps.length > 0 ? (puntosGPSValidos / gps.length) : 0,
            ratioGPSValidoPct: gps.length > 0 ? ((puntosGPSValidos / gps.length) * 100).toFixed(1) + '%' : '0%',
            // Densidad GPS
            densidadGPS,
            densidadGPSFormatted: densidadGPS.toFixed(3) + ' puntos/s',
            // ✅ MEJORA 4: Densidad GPS en solape (más relevante cuando hay gaps)
            densidadGPSEnSolape: densidadGPSEnSolape !== null ? densidadGPSEnSolape : null,
            densidadGPSEnSolapeFormatted: densidadGPSEnSolape !== null ? densidadGPSEnSolape.toFixed(3) + ' puntos/s' : null,
            // Criterios de diagnóstico
            gpsInsuficiente,
            densidadBaja,
            // ✅ AJUSTE: Diagnóstico mejorado - considerar offsets > 120s y ratioVentana < 0.8
            offsetSevero,
            correlacionDebil,
            // ✅ CORRECCIÓN 3: Compensación de offset aplicada (nombres claros)
            offsetApplied: appliedOffsetMs !== 0,
            appliedOffsetMs: appliedOffsetMs !== 0 ? appliedOffsetMs : null,
            appliedOffsetSec: appliedOffsetMs !== 0 ? (appliedOffsetMs / 1000).toFixed(1) : null,
            estimatedOffsetMsMedian: estimatedOffsetMsMedian !== null ? estimatedOffsetMsMedian : null,
            estimatedOffsetMsMedianSec: estimatedOffsetMsMedian !== null ? (estimatedOffsetMsMedian / 1000).toFixed(1) : null,
            estimatedOffsetSecStartDiff, // ✅ CORRECCIÓN 3: Diferencia de inicios (para comparación) - DEPRECATED: usar leadingGapSec
            // ✅ MEJORA A: Métricas de gaps y overlap
            leadingGapSec, // Gap de arranque: GPS empieza después (positivo) o antes (negativo) que estabilidad
            trailingGapSec, // Gap de finalización: GPS termina antes (positivo) o después (negativo) que estabilidad
            overlapRatio: overlapRatio !== null ? (overlapRatio * 100).toFixed(1) + '%' : null, // % de estabilidad que cae dentro del rango GPS
            esGapDeArranque, // ✅ MEJORA A: Indica si es un gap de arranque (no offset constante)
            esOffsetConstante, // ✅ MEJORA A: Indica si es un offset constante confiable
            offsetStability: offsetStability !== null ? (offsetStability / 1000).toFixed(1) + 's' : null,
            offsetConfidence: estimatedOffsetMsMedian !== null ? (offsetConfidence * 100).toFixed(1) + '%' : null,
            ratioVentanaBeforeOffset: ratioVentanaBeforeOffset !== null ? (ratioVentanaBeforeOffset * 100).toFixed(1) + '%' : null,
            mejoraConOffset: appliedOffsetMs !== 0 && ratioVentanaBeforeOffset !== null
                ? ((ratioVentana - ratioVentanaBeforeOffset) * 100).toFixed(1) + '%'
                : null,
            // ✅ MEJORA B: Etiqueta categórica para dashboards/alertas
            categoriaCorrelacion: appliedOffsetMs !== 0
                ? 'OFFSET_APPLIED'
                : esGapDeArranque
                    ? 'GPS_START_LATE'
                    : casoAExtremo
                        ? 'GPS_INTERMITTENT'
                        : casoAModerado
                            ? 'OFFSET_CONST'
                            : esOffsetConstante && correlacionDebil
                                ? 'OFFSET_CONST'
                                : offsetSevero && correlacionDebil
                                    ? 'OFFSET_CONST'
                                    : ratioVentana >= 0.7 && ratioRango < 0.7
                                        ? 'GEO_FILTER_ISSUE'
                                        : ratioVentana < 0.7 && ratioRango < 0.7
                                            ? 'GPS_NOISY'
                                            : 'NORMAL',
            // ✅ MEJORA A: Diagnóstico mejorado - distinguir offset constante vs gap de arranque
            // Cuando hay gap de arranque, mostrar ratio de solape (más relevante que ratio global)
            diagnosticoPrincipal: appliedOffsetMs !== 0
                ? `🔧 Offset aplicado: ${(appliedOffsetMs / 1000).toFixed(1)}s → ratioVentana=${(ratioVentana * 100).toFixed(1)}%`
                : esGapDeArranque
                    ? `🟡 GPS empieza ${leadingGapSec! > 0 ? 'tarde' : 'temprano'}: gap ${Math.abs(leadingGapSec!)}s. En solape: ${ratioVentanaEnSolape !== null ? (ratioVentanaEnSolape * 100).toFixed(1) + '%' : 'N/A'} (no es offset constante)`
                    : casoAExtremo
                        ? '🔴 Caso A extremo: Colapso total ventana ±5s (< 20%)'
                        : casoAModerado
                            ? '🟠 Caso A moderado: Offset severo + correlación débil (20-50%)'
                            : esOffsetConstante && correlacionDebil
                                ? `🟡 Offset constante detectado: ${(estimatedOffsetMsMedian! / 1000).toFixed(1)}s + correlación < 80%`
                                : offsetSevero && correlacionDebil
                                    ? '🟡 Offset detectado: Offset > 120s + correlación < 80%'
                                    : ratioVentana >= 0.7 && ratioRango < 0.7
                                        ? '🟡 Caso B: Problema filtro geográfico/0,0'
                                        : ratioVentana < 0.7 && ratioRango < 0.7
                                            ? '🟠 Caso C: Offsets + GPS ruidoso'
                                            : '✅ Correlación normal',
            // ✅ AJUSTE: Warnings como count + text (mejor compatibilidad con pipelines de logging)
            warningsCount: (gpsInsuficiente ? 1 : 0) + (densidadBaja ? 1 : 0) + (offsetSeveroMedian && appliedOffsetMs === 0 ? 1 : 0),
            warningsText: [
                ...(gpsInsuficiente ? ['⚠️ GPS insuficiente para diagnóstico (< 10 puntos o densidad < 0.01 puntos/s)'] : []),
                ...(densidadBaja ? ['⚠️ Densidad GPS baja - ratio puede ser engañoso'] : []),
                ...(offsetSeveroMedian && appliedOffsetMs === 0 ? [`⚠️ Offset severo detectado (mediana: ${(estimatedOffsetMsMedian! / 1000).toFixed(1)}s) pero no aplicado - confianza: ${(offsetConfidence * 100).toFixed(1)}%, estabilidad: ${offsetStability ? (offsetStability / 1000).toFixed(1) + 's' : 'N/A'}`] : [])
            ].join(' | ') || null
        });

        // ✅ INSTRUMENTACIÓN: Log detallado en debug (solo si hay problemas)
        if (ratioVentana < 0.2 || ratioFinal < 0.1) {
            const pctOutOfGeoRange = conGPSenVentana5s > 0
                ? ((gpsOutOfGeoRange / conGPSenVentana5s) * 100).toFixed(1) + '%'
                : '0%';

            logger.debug(`🔍 [CORRELACIÓN DETALLE] Sesión ${sid8}...:`, {
                desgloseFiltrado: {
                    noGpsInWindow,
                    gpsCoordsZero,
                    gpsOutOfGeoRange,
                    pctOutOfGeoRange, // ✅ AJUSTE: % de gpsOutOfGeoRange para ver si es dominante
                    totalFiltradas: noGpsInWindow + gpsCoordsZero + gpsOutOfGeoRange
                },
                distribucionGPS: {
                    total: gps.length,
                    validos: puntosGPSValidos,
                    invalidos: gps.length - puntosGPSValidos
                },
                timestamps: {
                    primeraEstabilidad: estabilidad.length > 0 ? estabilidad[0].timestamp.toISOString() : 'N/A',
                    ultimaEstabilidad: estabilidad.length > 0 ? estabilidad[estabilidad.length - 1].timestamp.toISOString() : 'N/A',
                    primerGPS: gps.length > 0 ? gps[0].timestamp.toISOString() : 'N/A',
                    ultimoGPS: gps.length > 0 ? gps[gps.length - 1].timestamp.toISOString() : 'N/A'
                }
            });
        }

        return {
            gpsConRotativo,
            estabilidadConGPS,
            estabilidadSinGPS: estabilidadSinGPS.length > 0 ? estabilidadSinGPS : undefined, // ✅ NUEVO: Solo incluir si hay muestras
            estadisticas: {
                puntosGPS: gps.length,
                puntosGPSValidos,
                muestrasEstabilidad: estabilidad.length,
                muestrasEstabilidadSinFiltro: estabilidad.length, // ✅ NUEVO: Total sin filtrar (igual a muestrasEstabilidad)
                cambiosRotativo: rotativo.length,
                correlacionesGPSRotativo,
                correlacionesEstabilidadGPS: conGPSenVentana5s // ✅ CORRECCIÓN: Usar contador explícito
            }
        };
    }

    /**
     * Encuentra el punto GPS más cercano a un timestamp dado
     * Busca en una ventana de ±maxDiffMs milisegundos
     * 
     * ✅ CORRECCIÓN 2: Optimizado con búsqueda binaria O(log M) en lugar de O(M)
     * GPS ya está ordenado por timestamp, así que usamos lowerBound y elegimos entre dos vecinos
     */
    private encontrarPuntoGPSMasCercano(
        timestamp: Date,
        puntosGPS: Array<{ timestamp: Date; latitude: number; longitude: number; speed: number; fix: string | null }>,
        maxDiffMs: number = 5000
    ): { timestamp: Date; latitude: number; longitude: number; speed: number; fix: string | null } | null {
        const t = timestamp.getTime();
        const n = puntosGPS.length;

        if (n === 0) return null;

        // ✅ Búsqueda binaria: lower bound por timestamp
        let lo = 0;
        let hi = n;
        while (lo < hi) {
            const mid = (lo + hi) >> 1; // División entera por 2
            const mt = puntosGPS[mid].timestamp.getTime();
            if (mt < t) {
                lo = mid + 1;
            } else {
                hi = mid;
            }
        }

        // ✅ Candidatos: puntosGPS[lo] y puntosGPS[lo-1] (si existen)
        const cand1 = lo < n ? puntosGPS[lo] : null;
        const cand2 = lo > 0 ? puntosGPS[lo - 1] : null;

        // ✅ Elegir el más cercano entre los dos candidatos
        let best: { timestamp: Date; latitude: number; longitude: number; speed: number; fix: string | null } | null = cand1;
        if (!best) {
            best = cand2;
        } else if (cand2) {
            // cand1 is non-null here because `best = cand1` was truthy (i.e., !best was false)
            const d1 = Math.abs(cand1!.timestamp.getTime() - t);
            const d2 = Math.abs(cand2.timestamp.getTime() - t);
            best = d2 < d1 ? cand2 : cand1;
        }

        if (!best) return null;

        // ✅ Verificar que esté dentro de la ventana ±maxDiffMs
        const diff = Math.abs(best.timestamp.getTime() - t);
        return diff <= maxDiffMs ? best : null;
    }

    /**
     * Correlaciona múltiples sesiones en paralelo
     */
    async correlacionarSesionesMultiples(sessionIds: string[]): Promise<Map<string, CorrelacionResult>> {
        logger.info(`Correlacionando ${sessionIds.length} sesiones en paralelo`);

        const resultados = new Map<string, CorrelacionResult>();

        const promesas = sessionIds.map(async (sessionId) => {
            try {
                const resultado = await this.correlacionarSesion(sessionId);
                resultados.set(sessionId, resultado);
            } catch (error: unknown) {
                logger.error(`Error correlacionando sesión ${sessionId}`, { error: error instanceof Error ? error.message : String(error) });
            }
        });

        await Promise.all(promesas);

        logger.info(`Correlación múltiple completada: ${resultados.size}/${sessionIds.length} sesiones`);

        return resultados;
    }
}

export const dataCorrelationService = new DataCorrelationService();

