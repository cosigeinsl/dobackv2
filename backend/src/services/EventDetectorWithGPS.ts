import { PrismaClient } from '@prisma/client';
import { prisma } from '../lib/prisma';
import { createLogger } from '../utils/logger';
import { debugLog, debugLogEntry, debugLogExit, debugLogBefore, debugLogAfter, debugLogBranch, debugLogError } from '../utils/debugLogger';
import { dataCorrelationService } from './DataCorrelationService';
import { validateAndNormalizeSI, formatSIForStorage } from '../utils/siValidator';
import { classifySeverityFromSI } from '../utils/severity';
import { isFrontalRolloverRisk } from '../utils/sifCalculator';
import { LATERAL_ACCEL_THRESHOLDS_MS2, SLOPE_THRESHOLDS_DEG } from '../utils/unitsConfig';
import { classifyEventDescriptively } from '../utils/descriptiveEventClassification';

const logger = createLogger('EventDetectorWithGPS');

/**
 * Calcula la dirección de la maniobra basándose en inclinación lateral
 * 
 * DECISIÓN TÉCNICA (2026-01-XX - Basada en análisis de datos reales):
 * - Usar roll (inclinación lateral) como fuente principal (más preciso)
 * - Usar ax (aceleración lateral) como fallback si roll no está disponible
 * 
 * Análisis de datos reales (500 eventos):
 * - 53.2% coherentes (ax y roll mismo signo)
 * - 46.8% incoherentes (ax y roll signo opuesto)
 * - Correlación baja (0.080) → ax y roll no están fuertemente relacionados
 * 
 * Interpretación física:
 * - roll > 0 → Inclinación hacia DERECHA → Riesgo vuelco DERECHA
 * - roll < 0 → Inclinación hacia IZQUIERDA → Riesgo vuelco IZQUIERDA
 * - ax > 0 → Inclinación hacia DERECHA (fallback si roll no disponible)
 * - ax < 0 → Inclinación hacia IZQUIERDA (fallback si roll no disponible)
 * 
 * Del firmware Doback (línea 1980, 2258):
 * - ax > 0 → LEDs izquierda→derecha (riesgo vuelco DERECHA)
 * - ax < 0 → LEDs derecha→izquierda (riesgo vuelco IZQUIERDA)
 * 
 * @param ax Aceleración lateral en m/s² (fallback)
 * @param roll Ángulo de inclinación lateral en grados (prioridad si disponible)
 * @param ay Aceleración longitudinal en m/s²
 * @returns Dirección de la maniobra
 */
function calcularDireccionManiobra(ax: number, roll: number | null, ay: number): 'derecha' | 'izquierda' | 'frontal' | 'recto' {
    const ayAbs = Math.abs(ay);
    
    // Prioridad 1: Usar roll si está disponible (más preciso que ax)
    // Umbral: 5 grados de inclinación lateral
    if (roll !== null && !isNaN(roll)) {
        const rollAbs = Math.abs(roll);
        if (rollAbs > 5) {
            return roll > 0 ? 'derecha' : 'izquierda';
        }
    }
    
    // Prioridad 2: Fallback a ax si roll no está disponible o es muy pequeño
    const axAbs = Math.abs(ax);
    if (axAbs > LATERAL_ACCEL_THRESHOLDS_MS2.MIN_TURN) {
        return ax > 0 ? 'derecha' : 'izquierda';
    }
    
    // Prioridad 3: Movimiento longitudinal sin lateral (frenada/aceleración)
    if (ayAbs > LATERAL_ACCEL_THRESHOLDS_MS2.MIN_FRONTAL && axAbs <= LATERAL_ACCEL_THRESHOLDS_MS2.MIN_TURN) {
        return 'frontal';
    }
    
    // Sin movimiento significativo
    return 'recto';
}


export interface EventoDetectado {
    timestamp: Date;
    tipo: string;
    severidad: string; // 'LEVE' | 'MODERADA' | 'GRAVE' | null
    lat: number;
    lon: number;
    speed: number;
    interpolatedGPS: boolean;
    rotativoState: number;
    keyType?: number;
    // ✅ NUEVO: Dirección de la maniobra
    turnDirection?: 'derecha' | 'izquierda' | 'frontal' | 'recto';
    lateralAccel?: number;
    longitudinalAccel?: number;
    verticalAccel?: number;
    angularVelocity?: number;
    valores: {
        ax: number;
        ay: number;
        az: number;
        gx: number;
        gy: number;
        gz: number;
        roll: number;
        pitch: number;
        yaw: number;
        si: number;
        accmag: number;
    };
    // ✅ NUEVO: Details con clasificación descriptiva (JSON)
    details?: any;
}

/**
 * Event Detector con GPS - VERSIÓN CANÓNICA (Fases -1 y 0)
 * 
 * FASES IMPLEMENTADAS:
 * ✅ FASE -1: Detector canónico con idempotencia (upsert + constraint único)
 * ✅ FASE 0: Validación robusta SI con siValidator (si_raw + si_clamped)
 * 
 * CARACTERÍSTICAS:
 * 1. Severidad viene SOLO del SI validado (classifySeverityFromSI)
 * 2. SI validado con validateAndNormalizeSI (maneja 0, negativos, porcentajes)
 * 3. Umbrales canónicos desde unitsConfig (m/s²)
 * 4. Idempotencia real con upsert (constraint unique_event_per_session)
 * 5. Dirección maniobra con turnDirection
 * 
 * SEVERIDAD (clasificación con si_clamped):
 * - GRAVE: si_clamped < 0.20
 * - MODERADA: 0.20 ≤ si_clamped < 0.35
 * - LEVE: 0.35 ≤ si_clamped < 0.50
 * - NORMAL (no se guarda evento): si_clamped ≥ 0.50
 */
export class EventDetectorWithGPS {

    /**
     * Detecta y guarda eventos de estabilidad con coordenadas GPS
     */
    async detectarYGuardarEventos(sessionId: string): Promise<{ total: number; guardados: number }> {
        // #region agent log - Event detection entry
        debugLogEntry(
            'EventDetectorWithGPS.ts',
            'detectarYGuardarEventos',
            { sessionId },
            'A'
        );
        // #endregion

        try {
            logger.info(`Detectando eventos para sesión ${sessionId}`);

            // 1. Obtener datos correlacionados (estabilidad con GPS)
            // #region agent log - Data correlation start
            debugLogBefore(
                'EventDetectorWithGPS.ts:129',
                'Data correlation',
                { sessionId },
                'B'
            );
            // #endregion

            const correlationResult = await dataCorrelationService.correlacionarSesion(sessionId);
            
            // ✅ CORRECCIÓN: Validar que el resultado de correlación tenga las propiedades esperadas
            if (!correlationResult || !correlationResult.estabilidadConGPS || !correlationResult.gpsConRotativo) {
                const errorMsg = `Error en correlación de datos: resultado inválido para sesión ${sessionId}`;
                logger.error(errorMsg, { correlationResult });
                throw new Error(errorMsg);
            }
            
            const { estabilidadConGPS, gpsConRotativo } = correlationResult;
            
            // ✅ CORRECCIÓN: Validar que estabilidadConGPS sea un array
            if (!Array.isArray(estabilidadConGPS)) {
                const errorMsg = `Error en correlación de datos: estabilidadConGPS no es un array para sesión ${sessionId}`;
                logger.error(errorMsg, { tipo: typeof estabilidadConGPS, valor: estabilidadConGPS });
                throw new Error(errorMsg);
            }
            
            // ✅ CORRECCIÓN: Validar que gpsConRotativo sea un array
            if (!Array.isArray(gpsConRotativo)) {
                const errorMsg = `Error en correlación de datos: gpsConRotativo no es un array para sesión ${sessionId}`;
                logger.error(errorMsg, { tipo: typeof gpsConRotativo, valor: gpsConRotativo });
                throw new Error(errorMsg);
            }
            
            // #region agent log - Rotativo map creation
            debugLogBefore(
                'EventDetectorWithGPS.ts:150',
                'Rotativo map creation',
                {
                    gpsConRotativoCount: gpsConRotativo.length
                },
                'B1'
            );
            // #endregion

            // Crear mapa de estado rotativo por timestamp para correlación rápida
            const rotativoMap = new Map<number, boolean>();
            let rotativoOnCount = 0;
            gpsConRotativo.forEach(gps => {
                const timeKey = gps.timestamp.getTime();
                rotativoMap.set(timeKey, gps.rotativoOn);
                if (gps.rotativoOn) rotativoOnCount++;
            });

            // #region agent log - Rotativo map result
            debugLogAfter(
                'EventDetectorWithGPS.ts:155',
                'Rotativo map creation',
                {
                    rotativoMapSize: rotativoMap.size,
                    rotativoOnCount,
                    rotativoOnPercentage: (rotativoOnCount / gpsConRotativo.length * 100).toFixed(1) + '%'
                },
                'B1'
            );
            // #endregion

            // #region agent log - Data correlation result
            debugLogAfter(
                'EventDetectorWithGPS.ts:157',
                'Data correlation',
                {
                    estabilidadConGPSCount: estabilidadConGPS.length,
                    gpsConRotativoCount: gpsConRotativo.length,
                    rotativoMapSize: rotativoMap.size
                },
                'B'
            );
            // #endregion

            if (estabilidadConGPS.length === 0) {
                // #region agent log - No data branch
                debugLogBranch(
                    'EventDetectorWithGPS.ts:131',
                    'No stability data',
                    { sessionId },
                    'B'
                );
                // #endregion

                logger.info(`No hay datos de estabilidad para sesión ${sessionId}`);
                return { total: 0, guardados: 0 };
            }

            // ✅ DIAGNÓSTICO: Calcular estadísticas de SI y aceleraciones para detectar problemas
            const siValues = estabilidadConGPS.map(m => m.si).filter(si => !isNaN(si) && isFinite(si));
            const axValues = estabilidadConGPS.map(m => m.ax).filter(ax => !isNaN(ax) && isFinite(ax));
            const ayValues = estabilidadConGPS.map(m => m.ay).filter(ay => !isNaN(ay) && isFinite(ay));
            const azValues = estabilidadConGPS.map(m => m.az).filter(az => !isNaN(az) && isFinite(az));

            if (siValues.length > 0) {
                const siSorted = [...siValues].sort((a, b) => a - b);
                const siStats = {
                    min: siSorted[0],
                    max: siSorted[siSorted.length - 1],
                    mean: siValues.reduce((a, b) => a + b, 0) / siValues.length,
                    median: siSorted[Math.floor(siSorted.length / 2)],
                    below50: siValues.filter(si => si < 0.50).length,
                    below35: siValues.filter(si => si < 0.35).length,
                    below20: siValues.filter(si => si < 0.20).length,
                    total: siValues.length,
                    porcentajeBelow50: ((siValues.filter(si => si < 0.50).length / siValues.length) * 100).toFixed(2) + '%'
                };

                const accelStats = {
                    ax: {
                        min: Math.min(...axValues),
                        max: Math.max(...axValues),
                        mean: axValues.reduce((a, b) => a + b, 0) / axValues.length,
                        absMax: Math.max(...axValues.map(Math.abs))
                    },
                    ay: {
                        min: Math.min(...ayValues),
                        max: Math.max(...ayValues),
                        mean: ayValues.reduce((a, b) => a + b, 0) / ayValues.length,
                        absMax: Math.max(...ayValues.map(Math.abs))
                    },
                    az: {
                        min: Math.min(...azValues),
                        max: Math.max(...azValues),
                        mean: azValues.reduce((a, b) => a + b, 0) / azValues.length,
                        absMax: Math.max(...azValues.map(Math.abs)),
                        // ✅ CRÍTICO: az debería estar cerca de 9.81 m/s² en reposo
                        diferenciaGravedad: Math.abs(azValues.reduce((a, b) => a + b, 0) / azValues.length - 9.81)
                    }
                };

                // ✅ MEJORADO: Logging más detallado con valores formateados
                logger.info(`📊 [DIAGNÓSTICO SI] Estadísticas para sesión ${sessionId.substring(0, 8)}...:`, {
                    si: {
                        min: siStats.min.toFixed(4),
                        max: siStats.max.toFixed(4),
                        mean: siStats.mean.toFixed(4),
                        median: siStats.median.toFixed(4),
                        below50: siStats.below50,
                        below35: siStats.below35,
                        below20: siStats.below20,
                        total: siStats.total,
                        porcentajeBelow50: siStats.porcentajeBelow50
                    },
                    aceleraciones: {
                        ax: {
                            min: accelStats.ax.min.toFixed(3),
                            max: accelStats.ax.max.toFixed(3),
                            mean: accelStats.ax.mean.toFixed(3),
                            absMax: accelStats.ax.absMax.toFixed(3)
                        },
                        ay: {
                            min: accelStats.ay.min.toFixed(3),
                            max: accelStats.ay.max.toFixed(3),
                            mean: accelStats.ay.mean.toFixed(3),
                            absMax: accelStats.ay.absMax.toFixed(3)
                        },
                        az: {
                            min: accelStats.az.min.toFixed(3),
                            max: accelStats.az.max.toFixed(3),
                            mean: accelStats.az.mean.toFixed(3),
                            absMax: accelStats.az.absMax.toFixed(3),
                            diferenciaGravedad: accelStats.az.diferenciaGravedad.toFixed(3),
                            esperado: '9.81 m/s²'
                        }
                    },
                    advertencia: siStats.porcentajeBelow50 === '100.00%' 
                        ? '⚠️ TODAS las mediciones tienen SI < 0.50 - posible error de escala o datos anómalos'
                        : siStats.porcentajeBelow50 > '90%'
                        ? '⚠️ Más del 90% de mediciones tienen SI < 0.50 - revisar validación de escala'
                        : null
                });

                // ✅ ALERTA: Si az promedio está muy alejado de 9.81, puede haber error de escala
                if (accelStats.az.diferenciaGravedad > 3.0) {
                    logger.warn(`⚠️ [DIAGNÓSTICO] az promedio (${accelStats.az.mean.toFixed(2)} m/s²) muy alejado de gravedad (9.81 m/s²). Diferencia: ${accelStats.az.diferenciaGravedad.toFixed(2)} m/s². Posible error de escala no detectado.`);
                }

                // ✅ ALERTA: Si más del 95% de mediciones tienen SI < 0.50, es muy sospechoso
                if (siStats.porcentajeBelow50 === '100.00%') {
                    logger.warn(`⚠️ [DIAGNÓSTICO] TODAS las mediciones tienen SI < 0.50. Esto es muy inusual. Posibles causas: error de escala, datos corruptos, o vehículo en condiciones extremas.`);
                } else if (parseFloat(siStats.porcentajeBelow50) > 95) {
                    logger.warn(`⚠️ [DIAGNÓSTICO] Más del 95% de mediciones tienen SI < 0.50 (${siStats.porcentajeBelow50}). Revisar validación de escala y datos.`);
                }
            }

            const eventos: EventoDetectado[] = [];

            // 2. Analizar cada muestra
            for (let i = 0; i < estabilidadConGPS.length; i++) {
                const muestra = estabilidadConGPS[i];
                
                // #region agent log - SI validation
                debugLogBefore(
                    'EventDetectorWithGPS.ts:142',
                    'SI validation',
                    {
                        si_raw: muestra.si,
                        sampleIndex: i
                    },
                    'C'
                );
                // #endregion

                // ✅ FASE 0: VALIDAR SI con siValidator
                const siValidation = validateAndNormalizeSI(muestra.si);
                
                // ✅ SEVERIDAD BASADA EN SI (usando si_clamped)
                const severidad = classifySeverityFromSI(siValidation.si_clamped);

                // #region agent log - SI validation result
                debugLogAfter(
                    'EventDetectorWithGPS.ts:145',
                    'SI validation',
                    {
                        si_raw: muestra.si,
                        si_clamped: siValidation.si_clamped,
                        severidad: severidad || 'NORMAL'
                    },
                    'C'
                );
                // #endregion

                // ✅ CRÍTICO: Si no hay severidad (SI ≥ 0.50 = NORMAL), no guardar evento
                // REGLA M3.1: Solo generar eventos cuando SI < 0.50
                if (!severidad) {
                    // #region agent log - Normal SI branch
                    debugLogBranch(
                        'EventDetectorWithGPS.ts:148',
                        'Normal SI (no event)',
                        { si_clamped: siValidation.si_clamped },
                        'C'
                    );
                    // #endregion
                    continue; // ✅ CRÍTICO: Salir aquí, no generar evento si SI ≥ 0.50
                }

                // ✅ CATEGORIZACIÓN BASADA EN FIRMWARE (cabina.txt líneas 1914-2258)
                // Lógica del firmware:
                // 1. SI > SIF → Vuelco frontal prioritario (LEDs centrales)
                // 2. SI < SIF && ax > 0 → Vuelco lateral DERECHA (LEDs 0→10)
                // 3. SI < SIF && ax < 0 → Vuelco lateral IZQUIERDA (LEDs 10→0)
                // 4. SI < 0.17 → Crítico (activa señales de voz)
                // 5. SIF < 0.17 → Vuelco frontal crítico
                const tipos: string[] = [];

                // ✅ CATEGORIZACIÓN PRINCIPAL SEGÚN FIRMWARE
                if (muestra.sif !== null && muestra.sif !== undefined) {
                    // Prioridad 1: Vuelco frontal (SI > SIF)
                    if (muestra.si > muestra.sif) {
                        tipos.push('VUELCO_FRONTAL');
                        // Si SIF < 0.17, es crítico (según firmware línea 1955)
                        if (isFrontalRolloverRisk(muestra.sif)) {
                            tipos.push('VUELCO_FRONTAL_CRITICO');
                        }
                    }
                    // Prioridad 2: Vuelco lateral (SI < SIF)
                    else if (muestra.si < muestra.sif) {
                        // Dirección según signo de ax (firmware líneas 1980, 2258)
                        if (muestra.ax > 0) {
                            tipos.push('VUELCO_LATERAL_DERECHA');
                        } else if (muestra.ax < 0) {
                            tipos.push('VUELCO_LATERAL_IZQUIERDA');
                        } else {
                            tipos.push('VUELCO_LATERAL');
                        }
                    }
                } else {
                    // Si no hay SIF, usar solo SI y ax para determinar dirección
                    if (muestra.ax > 0) {
                        tipos.push('VUELCO_LATERAL_DERECHA');
                    } else if (muestra.ax < 0) {
                        tipos.push('VUELCO_LATERAL_IZQUIERDA');
                    } else {
                        tipos.push('VUELCO_LATERAL');
                    }
                }

                // ✅ UMBRALES CRÍTICOS DEL FIRMWARE
                // SI < 0.17 → Crítico (activa señales de voz, firmware línea 1955)
                if (muestra.si < 0.17) {
                    tipos.push('VUELCO_CRITICO');
                }

                // ✅ DETECCIÓN DE VUELCO INMINENTE
                // Basado en SI muy bajo y alta velocidad angular o inclinación extrema
                if (muestra.si < 0.10 && (Math.abs(muestra.roll) > 10 || Math.abs(muestra.gx) > 30)) {
                    tipos.push('VUELCO_INMINENTE');
                }

                // ✅ DERIVA PELIGROSA (alta velocidad angular lateral)
                // Del firmware: gx alto indica deriva peligrosa
                if (Math.abs(muestra.gx) > 45) {
                    tipos.push('DERIVA_PELIGROSA');
                }

                // ✅ FRENADAS Y ACELERACIONES (basado en ay)
                // Del firmware: ay en mg (ya convertido a m/s² por parser)
                // ay < -3.0 m/s² (≈ -300 mg) → FRENADA
                // ay > 3.0 m/s² (≈ 300 mg) → ACELERACIÓN
                if (muestra.ay < -3.0) {
                    const severidadFrenada = muestra.ay < -5.0 ? 'SEVERA' : 'BRUSCA';
                    tipos.push(`FRENADA_${severidadFrenada}`);
                } else if (muestra.ay > 3.0) {
                    const severidadAcel = muestra.ay > 5.0 ? 'SEVERA' : 'FUERTE';
                    tipos.push(`ACELERACION_${severidadAcel}`);
                } else if (Math.abs(muestra.ay) > 300) {
                    // Fallback para valores en mg no convertidos (compatibilidad)
                    tipos.push('MANIOBRA_BRUSCA');
                }

                // ✅ RIESGO DE VUELCO GENERAL (SI < 0.30)
                if (muestra.si < 0.30) {
                    tipos.push('RIESGO_VUELCO');
                }

                // ✅ ZONA INESTABLE (alta variación en gz)
                if (Math.abs(muestra.gz) > 1000) {
                    tipos.push('ZONA_INESTABLE');
                }

                // ✅ MEJORADO: Subcategorización con dirección para tipos específicos
                // Agregar dirección al tipo cuando sea relevante
                let tipoFinal = tipos.length > 0 ? tipos.join(',') : 'ESTABILIDAD_BAJA';

                // ✅ NUEVO: Calcular dirección y métricas adicionales
                // Usar roll como prioridad, ax como fallback
                const turnDirection = calcularDireccionManiobra(muestra.ax, muestra.roll, muestra.ay);
                const angularVelocity = Math.sqrt(
                    Math.pow(muestra.gx, 2) + 
                    Math.pow(muestra.gy, 2) + 
                    Math.pow(muestra.gz, 2)
                );

                // Clasificación descriptiva basada en ventana de datos
                const windowSize = 60;
                const startIdx = Math.max(0, i - windowSize);
                const endIdx = Math.min(estabilidadConGPS.length, i + windowSize);
                const window = estabilidadConGPS.slice(startIdx, endIdx);
                
                const descriptiveClassification = classifyEventDescriptively({
                    ay: window.map(m => m.ay),
                    gz: window.map(m => m.gz),
                    roll: window.map(m => m.roll || 0),
                    duration: window.length
                });

                // ✅ MEJORADO: Subcategorización con dirección basada en categorización del firmware
                // La dirección ya está incluida en VUELCO_LATERAL_DERECHA/IZQUIERDA
                // Solo agregar dirección a tipos que no la tienen explícitamente
                if (tipos.includes('DERIVA_PELIGROSA') && !tipos.some(t => t.includes('LATERAL'))) {
                    // Si hay deriva pero no hay categorización lateral, agregar dirección
                    if (turnDirection === 'derecha' || turnDirection === 'izquierda') {
                        const otrosTipos = tipos.filter(t => t !== 'DERIVA_PELIGROSA');
                        tipoFinal = `DERIVA_PELIGROSA_${turnDirection.toUpperCase()}${otrosTipos.length > 0 ? ',' + otrosTipos.join(',') : ''}`;
                    }
                }
                
                // Si hay CURVA_RAPIDA en la clasificación descriptiva, agregar dirección
                if (descriptiveClassification.type === 'CURVA_RAPIDA' && (turnDirection === 'derecha' || turnDirection === 'izquierda')) {
                    if (!tipoFinal.includes('CURVA_RAPIDA') && !tipoFinal.includes('LATERAL')) {
                        tipoFinal = `CURVA_RAPIDA_${turnDirection.toUpperCase()},${tipoFinal}`;
                    }
                }
                
                // #region agent log - Event creation
                debugLog({
                    location: 'EventDetectorWithGPS.ts:297',
                    message: 'Event created',
                    data: {
                        tipo: tipoFinal,
                        severidad,
                        si_clamped: siValidation.si_clamped,
                        turnDirection,
                        tiposCount: tipos.length
                    },
                    hypothesisId: 'D'
                });
                // #endregion

                // Crear evento
                eventos.push({
                    timestamp: muestra.timestamp,
                    tipo: tipoFinal,
                    severidad,
                    lat: muestra.lat,
                    lon: muestra.lon,
                    speed: muestra.speed,
                    interpolatedGPS: muestra.interpolatedGPS,
                    rotativoState: (() => {
                        // Buscar estado del rotativo más cercano al timestamp del evento
                        const eventTime = muestra.timestamp.getTime();
                        let closestRotativoState = 0; // Default: apagado
                        let minTimeDiff = Infinity;
                        
                        // Buscar en el mapa de rotativo (usando Array.from para compatibilidad)
                        Array.from(rotativoMap.entries()).forEach(([timeKey, rotativoOn]) => {
                            const timeDiff = Math.abs(timeKey - eventTime);
                            if (timeDiff < minTimeDiff && timeDiff < 5000) { // Máximo 5 segundos de diferencia
                                minTimeDiff = timeDiff;
                                closestRotativoState = rotativoOn ? 1 : 0;
                            }
                        });
                        
                        // #region agent log - Rotativo state lookup (solo si encuentra o es crítico)
                        if (minTimeDiff < Infinity && (closestRotativoState === 1 || minTimeDiff > 1000)) {
                            debugLog({
                                location: 'EventDetectorWithGPS.ts:333',
                                message: 'Rotativo state lookup',
                                data: {
                                    eventTime: new Date(eventTime).toISOString(),
                                    closestRotativoState,
                                    minTimeDiffMs: minTimeDiff,
                                    found: minTimeDiff < 5000
                                },
                                hypothesisId: 'B2'
                            });
                        }
                        // #endregion
                        
                        return closestRotativoState;
                    })(),
                    // ✅ NUEVOS CAMPOS
                    turnDirection,
                    lateralAccel: muestra.ax,
                    longitudinalAccel: muestra.ay,
                    verticalAccel: muestra.az,
                    angularVelocity,
                    valores: {
                        // ✅ FASE 0: Incluir SI validado
                        ...formatSIForStorage(siValidation),
                        ax: muestra.ax,
                        ay: muestra.ay,
                        az: muestra.az,
                        gx: muestra.gx,
                        gy: muestra.gy,
                        gz: muestra.gz,
                        roll: muestra.roll,
                        pitch: muestra.pitch,
                        yaw: muestra.yaw,
                        accmag: muestra.accmag
                    },
                    // ✅ MEJORADO: Clasificación descriptiva en details (JSON) con información específica por tipo
                    details: {
                        ...formatSIForStorage(siValidation),
                        ax: muestra.ax,
                        ay: muestra.ay,
                        az: muestra.az,
                        gx: muestra.gx,
                        gy: muestra.gy,
                        gz: muestra.gz,
                        roll: muestra.roll,
                        pitch: muestra.pitch,
                        yaw: muestra.yaw,
                        accmag: muestra.accmag,
                        descriptiveClassification: {
                            type: descriptiveClassification.type,
                            description: descriptiveClassification.description,
                            confidence: descriptiveClassification.confidence
                        },
                        // ✅ NUEVO: Información específica por tipo de evento
                        eventSpecifics: (() => {
                            const specifics: any = {
                                turn_direction: turnDirection,
                                speed: muestra.speed,
                                rotativo_on: rotativoMap.get(muestra.timestamp.getTime()) || false,
                                angular_velocity: angularVelocity,
                                lateral_accel: muestra.ax,
                                longitudinal_accel: muestra.ay,
                                vertical_accel: muestra.az
                            };

                            // ✅ CATEGORIZACIÓN PRINCIPAL SEGÚN FIRMWARE
                            // VUELCO_FRONTAL (SI > SIF) - Firmware línea 1914
                            if (tipos.includes('VUELCO_FRONTAL')) {
                                specifics.vuelco_frontal = {
                                    sif: muestra.sif, // Índice de estabilidad frontal
                                    si: muestra.si, // Índice de estabilidad general
                                    pitch: muestra.pitch, // Inclinación frontal
                                    longitudinal_accel: muestra.ay, // Aceleración longitudinal
                                    vertical_accel: muestra.az, // Aceleración vertical
                                    diferencia_si_sif: muestra.sif !== null ? muestra.si - muestra.sif : null,
                                    riesgo: muestra.sif !== null && muestra.sif < 0.17 ? 'critico' : 'alto',
                                    prioridad: 'frontal', // SI > SIF → frontal prioritario
                                    tipo_leds: 'centrales' // LEDs centrales según firmware
                                };
                            }

                            // ✅ VUELCO_LATERAL_DERECHA (SI < SIF && ax > 0) - Firmware línea 1980
                            if (tipos.includes('VUELCO_LATERAL_DERECHA')) {
                                specifics.vuelco_lateral_derecha = {
                                    si: muestra.si,
                                    sif: muestra.sif,
                                    ax: muestra.ax, // Positivo → inclinación derecha
                                    roll: muestra.roll, // Inclinación lateral
                                    gx: muestra.gx, // Velocidad angular lateral
                                    gy: muestra.gy, // Velocidad angular de roll
                                    lateral_accel: muestra.ax,
                                    angular_velocity: angularVelocity,
                                    diferencia_si_sif: muestra.sif !== null ? muestra.si - muestra.sif : null,
                                    tipo_leds: 'izquierda_derecha', // LEDs 0→10 según firmware
                                    lado_riesgo: 'derecha' // Riesgo de vuelco a la derecha
                                };
                            }

                            // ✅ VUELCO_LATERAL_IZQUIERDA (SI < SIF && ax < 0) - Firmware línea 2258
                            if (tipos.includes('VUELCO_LATERAL_IZQUIERDA')) {
                                specifics.vuelco_lateral_izquierda = {
                                    si: muestra.si,
                                    sif: muestra.sif,
                                    ax: muestra.ax, // Negativo → inclinación izquierda
                                    roll: muestra.roll, // Inclinación lateral
                                    gx: muestra.gx, // Velocidad angular lateral
                                    gy: muestra.gy, // Velocidad angular de roll
                                    lateral_accel: muestra.ax,
                                    angular_velocity: angularVelocity,
                                    diferencia_si_sif: muestra.sif !== null ? muestra.si - muestra.sif : null,
                                    tipo_leds: 'derecha_izquierda', // LEDs 10→0 según firmware
                                    lado_riesgo: 'izquierda' // Riesgo de vuelco a la izquierda
                                };
                            }

                            // ✅ DERIVA_PELIGROSA: Agregar detalles de deriva
                            if (tipos.includes('DERIVA_PELIGROSA')) {
                                specifics.deriva = {
                                    gx: muestra.gx, // Velocidad angular lateral
                                    gy: muestra.gy, // Velocidad angular de roll
                                    gz: muestra.gz, // Velocidad angular vertical
                                    roll: muestra.roll, // Inclinación lateral
                                    angular_velocity: angularVelocity, // Velocidad angular total
                                    magnitud: Math.abs(muestra.gx) > 60 ? 'extrema' : 
                                             Math.abs(muestra.gx) > 50 ? 'severa' : 'moderada',
                                    direccion: muestra.ax > 0 ? 'derecha' : muestra.ax < 0 ? 'izquierda' : 'indeterminada'
                                };
                            }

                            // ✅ ACELERACION / FRENADA: Agregar detalles de aceleración/frenada
                            if (tipos.some(t => t.includes('ACELERACION'))) {
                                const esSevera = tipos.some(t => t.includes('SEVERA'));
                                specifics.aceleracion = {
                                    longitudinal_accel: muestra.ay,
                                    vertical_accel: muestra.az,
                                    pitch: muestra.pitch, // Inclinación hacia atrás en aceleración
                                    magnitud: esSevera ? 'severa' : 'fuerte',
                                    umbral_superado: Math.abs(muestra.ay) - 3.0 // Cuánto supera el umbral
                                };
                            }

                            if (tipos.some(t => t.includes('FRENADA'))) {
                                const esSevera = tipos.some(t => t.includes('SEVERA'));
                                specifics.frenada = {
                                    longitudinal_accel: muestra.ay, // Negativo en frenada
                                    vertical_accel: muestra.az,
                                    pitch: muestra.pitch, // Inclinación hacia adelante en frenada
                                    magnitud: esSevera ? 'severa' : 'brusca',
                                    umbral_superado: Math.abs(muestra.ay) - 3.0, // Cuánto supera el umbral
                                    con_emergencia: rotativoMap.get(muestra.timestamp.getTime()) || false
                                };
                            }

                            // ✅ ZONA_INESTABLE: Agregar detalles de inestabilidad
                            if (tipos.includes('ZONA_INESTABLE')) {
                                specifics.inestabilidad = {
                                    gz: muestra.gz, // Alta variación vertical
                                    angular_velocity: angularVelocity,
                                    roll: muestra.roll,
                                    pitch: muestra.pitch,
                                    variacion_total: Math.sqrt(
                                        Math.pow(muestra.gx, 2) + 
                                        Math.pow(muestra.gy, 2) + 
                                        Math.pow(muestra.gz, 2)
                                    )
                                };
                            }

                            // ✅ RIESGO_VUELCO: Agregar detalles de riesgo de vuelco
                            if (tipos.includes('RIESGO_VUELCO')) {
                                specifics.riesgo_vuelco = {
                                    si: muestra.si,
                                    roll: muestra.roll,
                                    gx: muestra.gx,
                                    gy: muestra.gy,
                                    lateral_accel: muestra.ax,
                                    angular_velocity: angularVelocity,
                                    inclinacion: Math.abs(muestra.roll) > 15 ? 'extrema' : 
                                                Math.abs(muestra.roll) > 10 ? 'alta' : 'moderada'
                                };
                            }

                            // ✅ VUELCO_INMINENTE: Agregar detalles de vuelco inminente
                            if (tipos.includes('VUELCO_INMINENTE')) {
                                specifics.vuelco_inminente = {
                                    si: muestra.si,
                                    roll: muestra.roll,
                                    gx: muestra.gx,
                                    lateral_accel: muestra.ax,
                                    angular_velocity: angularVelocity,
                                    critico: muestra.si < 0.05 ? 'extremo' : 'alto'
                                };
                            }

                            return specifics;
                        })()
                    } as any
                });
            }

            // ✅ MEJORADO: Logging más detallado de eventos detectados
            const eventosPorSeveridad = eventos.reduce((acc, e) => {
                acc[e.severidad] = (acc[e.severidad] || 0) + 1;
                return acc;
            }, {} as Record<string, number>);
            
            logger.info(`📊 Eventos de estabilidad detectados para sesión ${sessionId}:`, {
                total: eventos.length,
                muestras_analizadas: estabilidadConGPS.length,
                ratio: eventos.length > 0 ? (eventos.length / estabilidadConGPS.length * 100).toFixed(2) + '%' : '0%',
                por_severidad: eventosPorSeveridad,
                tipos_unicos: [...new Set(eventos.map(e => e.tipo))].slice(0, 5),
                advertencia: eventos.length > 0 && (eventos.length / estabilidadConGPS.length) > 0.9
                    ? '⚠️ Más del 90% de mediciones generaron eventos - revisar validación de SI y escala'
                    : null
            });

            // #region agent log - Events detected summary
            debugLogAfter(
                'EventDetectorWithGPS.ts:331',
                'Event detection loop',
                {
                    eventosDetectados: eventos.length,
                    muestrasAnalizadas: estabilidadConGPS.length,
                    ratio: eventos.length / estabilidadConGPS.length
                },
                'C'
            );
            // #endregion

            // 3. Guardar eventos en BD
            // #region agent log - Database save start
            debugLogBefore(
                'EventDetectorWithGPS.ts:334',
                'Database save',
                { eventosCount: eventos.length },
                'E'
            );
            // #endregion

            let guardados = 0;
            const eventosGuardados: Array<{ timestamp: Date; lat: number | null; lon: number | null }> = [];

            for (const evento of eventos) {
                try {
                    // #region agent log - Individual event save
                    debugLogBefore(
                        'EventDetectorWithGPS.ts:339',
                        'Individual event upsert',
                        {
                            tipo: evento.tipo,
                            severidad: evento.severidad,
                            timestamp: evento.timestamp.toISOString()
                        },
                        'E'
                    );
                    // #endregion

                    // ✅ CORRECCIÓN: Usar INSERT con ON CONFLICT para evitar errores de constraint única
                    // Esto evita completamente los logs de Prisma sobre errores P2002
                    try {
                        // Usar $executeRaw con ON CONFLICT para manejar duplicados silenciosamente
                        await prisma.$executeRaw`
                            INSERT INTO stability_events (
                                id, session_id, timestamp, type, severity, lat, lon, speed,
                                "interpolatedGPS", "rotativoState", "keyType", details,
                                turn_direction, lateral_accel, longitudinal_accel, vertical_accel, angular_velocity
                            )
                            VALUES (
                                (gen_random_uuid())::text,
                                ${sessionId}::uuid,
                                ${evento.timestamp}::timestamptz,
                                ${evento.tipo},
                                ${evento.severidad},
                                ${evento.lat},
                                ${evento.lon},
                                ${evento.speed},
                                ${evento.interpolatedGPS ?? false},
                                ${evento.rotativoState ?? 0},
                                ${evento.keyType ?? null},
                                ${JSON.stringify(evento.details || evento.valores)}::jsonb,
                                ${evento.turnDirection ?? null},
                                ${evento.lateralAccel ?? null},
                                ${evento.longitudinalAccel ?? null},
                                ${evento.verticalAccel ?? null},
                                ${evento.angularVelocity ?? null}
                            )
                            ON CONFLICT (session_id, timestamp, type) 
                            DO UPDATE SET
                                severity = EXCLUDED.severity,
                                lat = EXCLUDED.lat,
                                lon = EXCLUDED.lon,
                                speed = EXCLUDED.speed,
                                "interpolatedGPS" = EXCLUDED."interpolatedGPS",
                                "rotativoState" = EXCLUDED."rotativoState",
                                "keyType" = EXCLUDED."keyType",
                                details = EXCLUDED.details,
                                turn_direction = EXCLUDED.turn_direction,
                                lateral_accel = EXCLUDED.lateral_accel,
                                longitudinal_accel = EXCLUDED.longitudinal_accel,
                                vertical_accel = EXCLUDED.vertical_accel,
                                angular_velocity = EXCLUDED.angular_velocity
                        `;
                        
                        // Guardar referencia para poblar geog después
                        if (evento.lat != null && evento.lon != null) {
                            eventosGuardados.push({
                                timestamp: evento.timestamp,
                                lat: evento.lat,
                                lon: evento.lon
                        });
                        }
                    } catch (error: any) {
                        // Si es error de duplicado (P2002), ignorar (idempotencia)
                        // Nota: Con ON CONFLICT esto no debería ocurrir, pero lo mantenemos por seguridad
                        if (error.code === 'P2002') {
                            logger.debug(`Evento duplicado omitido (P2002): ${evento.tipo} en ${evento.timestamp.toISOString()} para sesión ${sessionId.substring(0, 8)}...`);
                            continue;
                        }
                        // Otro error, lanzar
                        throw error;
                    }
                    guardados++;

                    // #region agent log - Event saved successfully
                    debugLogAfter(
                        'EventDetectorWithGPS.ts:418',
                        'Individual event upsert',
                        { success: true },
                        'E'
                    );
                    // #endregion
                } catch (error: any) {
                    // #region agent log - Event save error
                    debugLogError(
                        'EventDetectorWithGPS.ts:419',
                        error,
                        {
                            tipo: evento.tipo,
                            severidad: evento.severidad
                        },
                        'E'
                    );
                    // #endregion

                    logger.error(`Error guardando evento: ${error.message}`);
                }
            }

            // ✅ DIAGNÓSTICO: Calcular estadísticas finales de eventos guardados
            const porcentajeGuardados = eventos.length > 0 
                ? ((guardados / eventos.length) * 100).toFixed(2) + '%'
                : '0%';
            const porcentajeDeMediciones = estabilidadConGPS.length > 0
                ? ((guardados / estabilidadConGPS.length) * 100).toFixed(2) + '%'
                : '0%';

            logger.info(`Guardados ${guardados} eventos para sesión ${sessionId}`, {
                totalDetectados: eventos.length,
                totalGuardados: guardados,
                totalMuestras: estabilidadConGPS.length,
                porcentajeGuardados,
                porcentajeDeMediciones,
                descartados: eventos.length - guardados,
                advertencia: guardados > 0 && (guardados / estabilidadConGPS.length) > 0.9
                    ? '⚠️ Más del 90% de mediciones generaron eventos guardados - revisar validación de SI y escala'
                    : null
            });

            // ✅ NUEVO: Poblar geog explícitamente para eventos con lat/lon válidos
            // El trigger debería hacerlo, pero lo hacemos explícito para asegurar
            if (eventosGuardados.length > 0) {
                try {
                    await prisma.$executeRaw`
                        UPDATE stability_events
                        SET geog = ST_SetSRID(ST_MakePoint(lon, lat), 4326)::geography
                        WHERE session_id = ${sessionId}
                          AND lat IS NOT NULL
                          AND lon IS NOT NULL
                          AND lat != 0
                          AND lon != 0
                          AND lat BETWEEN -90 AND 90
                          AND lon BETWEEN -180 AND 180
                          AND geog IS NULL
                    `;
                    logger.debug(`   ✅ Geog poblado para eventos de sesión ${sessionId}`);
                } catch (error: any) {
                    // Si falla, no es crítico (el trigger debería hacerlo)
                    logger.debug(`   ⚠️ Error poblando geog en eventos (no crítico): ${error.message}`);
                }
            }

            // #region agent log - Database save complete
            debugLogAfter(
                'EventDetectorWithGPS.ts:424',
                'Database save',
                {
                    guardados,
                    total: eventos.length,
                    successRate: guardados / eventos.length
                },
                'E'
            );
            // #endregion

            // #region agent log - Function exit
            debugLogExit(
                'EventDetectorWithGPS.ts',
                'detectarYGuardarEventos',
                {
                    total: eventos.length,
                    guardados
                },
                'A'
            );
            // #endregion

            return { total: eventos.length, guardados };

        } catch (error: any) {
            // #region agent log - Critical error
            debugLogError(
                'EventDetectorWithGPS.ts:428',
                error,
                { sessionId },
                'A'
            );
            // #endregion

            // ✅ MEJORA: Logging más detallado del error
            const errorMessage = error?.message || String(error);
            const errorStack = error?.stack || 'No stack trace available';
            
            logger.error(`❌ Error en detectarYGuardarEventos para sesión ${sessionId}:`, {
                message: errorMessage,
                stack: errorStack,
                errorType: error?.constructor?.name || typeof error,
                errorCode: error?.code,
                sessionId: sessionId.substring(0, 8) + '...'
            });
            
            // ✅ MEJORA: Lanzar error con contexto adicional
            const enhancedError = new Error(`Error generando eventos para sesión ${sessionId}: ${errorMessage}`);
            (enhancedError as any).originalError = error;
            (enhancedError as any).sessionId = sessionId;
            throw enhancedError;
        }
    }

    /**
     * Detecta eventos para múltiples sesiones en paralelo
     */
    async detectarEventosMultiples(sessionIds: string[]): Promise<Map<string, { total: number; guardados: number }>> {
        logger.info(`Detectando eventos para ${sessionIds.length} sesiones en paralelo`);

        const resultados = new Map<string, { total: number; guardados: number }>();

        const promesas = sessionIds.map(async (sessionId) => {
            try {
                const resultado = await this.detectarYGuardarEventos(sessionId);
                resultados.set(sessionId, resultado);
            } catch (error: any) {
                logger.error(`Error detectando eventos para sesión ${sessionId}`, { error: error.message });
                resultados.set(sessionId, { total: 0, guardados: 0 });
            }
        });

        await Promise.all(promesas);

        logger.info(`Detección múltiple completada: ${resultados.size} sesiones procesadas`);

        return resultados;
    }
}

export const eventDetectorWithGPS = new EventDetectorWithGPS();

