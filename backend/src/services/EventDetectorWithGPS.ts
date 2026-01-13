import { EventSeverity, PrismaClient } from '@prisma/client';
import { prisma } from '../lib/prisma';
import { createLogger } from '../utils/logger';
import { dataCorrelationService } from './DataCorrelationService';
import { validateAndNormalizeSI, formatSIForStorage } from '../utils/siValidator';
import { classifySeverityFromSI } from '../utils/severity';
import { LATERAL_ACCEL_THRESHOLDS_MS2, SLOPE_THRESHOLDS_DEG } from '../utils/unitsConfig';

const logger = createLogger('EventDetectorWithGPS');

/**
 * Calcula la dirección de la maniobra basándose en aceleración lateral (ax)
 * 
 * Del firmware Doback (línea 1758-1900):
 * - ax > 0 → Giro a DERECHA (LEDs encienden izquierda→derecha)
 * - ax < 0 → Giro a IZQUIERDA (LEDs encienden derecha→izquierda)
 * - |ax| < umbral && |ay| significativo → Movimiento FRONTAL
 * - |ax| y |ay| bajos → RECTO
 * 
 * @param ax Aceleración lateral en m/s²
 * @param ay Aceleración longitudinal en m/s²
 * @returns Dirección de la maniobra
 */
function calcularDireccionManiobra(ax: number, ay: number): 'derecha' | 'izquierda' | 'frontal' | 'recto' {
    const axAbs = Math.abs(ax);
    const ayAbs = Math.abs(ay);
    
    // Prioridad 1: Movimiento lateral significativo (curva)
    if (axAbs > LATERAL_ACCEL_THRESHOLDS_MS2.MIN_TURN) {
        return ax > 0 ? 'derecha' : 'izquierda';
    }
    
    // Prioridad 2: Movimiento longitudinal sin lateral (frenada/aceleración)
    if (ayAbs > LATERAL_ACCEL_THRESHOLDS_MS2.MIN_FRONTAL && axAbs <= LATERAL_ACCEL_THRESHOLDS_MS2.MIN_TURN) {
        return 'frontal';
    }
    
    // Sin movimiento significativo
    return 'recto';
}


export interface EventoDetectado {
    timestamp: Date;
    tipo: string;
    severidad: EventSeverity;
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
        try {
            logger.info(`Detectando eventos para sesión ${sessionId}`);

            // 1. Obtener datos correlacionados (estabilidad con GPS)
            const { estabilidadConGPS } = await dataCorrelationService.correlacionarSesion(sessionId);

            if (estabilidadConGPS.length === 0) {
                logger.info(`No hay datos de estabilidad para sesión ${sessionId}`);
                return { total: 0, guardados: 0 };
            }

            const eventos: EventoDetectado[] = [];

            // 2. Analizar cada muestra
            for (const muestra of estabilidadConGPS) {
                // ✅ FASE 0: VALIDAR SI con siValidator
                const siValidation = validateAndNormalizeSI(muestra.si);
                
                // ✅ SEVERIDAD BASADA EN SI (usando si_clamped)
                const severidad = classifySeverityFromSI(siValidation.si_clamped);

                // Si no hay severidad (SI ≥ 0.50 = NORMAL), no guardar evento
                if (!severidad) {
                    continue;
                }

                // ✅ TIPOS DE EVENTOS (etiquetas adicionales basadas en dinámica)
                const tipos: string[] = [];

                // Vuelco inminente
                if (muestra.si < 0.10 && (Math.abs(muestra.roll) > 10 || Math.abs(muestra.gx) > 30)) {
                    tipos.push('VUELCO_INMINENTE');
                }

                // Deriva peligrosa (sin restricción de SI, ya que puede pasar con SI bajo)
                if (Math.abs(muestra.gx) > 45) {
                    tipos.push('DERIVA_PELIGROSA');
                }

                // ✅ NUEVO: Frenadas y aceleraciones separadas (basado en ay)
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

                // Riesgo de vuelco (general)
                if (muestra.si < 0.30) {
                    tipos.push('RIESGO_VUELCO');
                }

                // Zona inestable (variaciones en gz)
                if (Math.abs(muestra.gz) > 1000) {
                    tipos.push('ZONA_INESTABLE');
                }

                // Si no hay tipo específico, marcar como evento genérico
                const tipoFinal = tipos.length > 0 ? tipos.join(',') : 'ESTABILIDAD_BAJA';

                // ✅ NUEVO: Calcular dirección y métricas adicionales
                const turnDirection = calcularDireccionManiobra(muestra.ax, muestra.ay);
                const angularVelocity = Math.sqrt(
                    Math.pow(muestra.gx, 2) + 
                    Math.pow(muestra.gy, 2) + 
                    Math.pow(muestra.gz, 2)
                );
                
                // Crear evento
                eventos.push({
                    timestamp: muestra.timestamp,
                    tipo: tipoFinal,
                    severidad,
                    lat: muestra.lat,
                    lon: muestra.lon,
                    speed: muestra.speed,
                    interpolatedGPS: muestra.interpolatedGPS,
                    rotativoState: 0, // TODO: obtener de correlación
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
                    }
                });
            }

            logger.info(`Eventos detectados: ${eventos.length} de ${estabilidadConGPS.length} muestras`);

            // 3. Guardar eventos en BD
            let guardados = 0;

            for (const evento of eventos) {
                try {
                    // ✅ FASE -1: Usar UPSERT para idempotencia
                    await prisma.stability_events.upsert({
                        where: {
                            unique_event_per_session: {
                                session_id: sessionId,
                                timestamp: evento.timestamp,
                                type: evento.tipo
                            }
                        },
                        create: {
                            session_id: sessionId,
                            timestamp: evento.timestamp,
                            // ✅ NUEVOS CAMPOS DE DIRECCIÓN
                            turn_direction: evento.turnDirection,
                            lateral_accel: evento.lateralAccel,
                            longitudinal_accel: evento.longitudinalAccel,
                            vertical_accel: evento.verticalAccel,
                            angular_velocity: evento.angularVelocity,
                            type: evento.tipo,
                            severity: evento.severidad,
                            lat: evento.lat,
                            lon: evento.lon,
                            speed: evento.speed,
                            interpolatedGPS: evento.interpolatedGPS,
                            rotativoState: evento.rotativoState,
                            keyType: evento.keyType || null,
                            details: evento.valores
                        },
                        update: {}  // ✅ Inmutable: primera versión prevalece
                    });
                    guardados++;
                } catch (error: any) {
                    logger.error(`Error guardando evento: ${error.message}`);
                }
            }

            logger.info(`Guardados ${guardados} eventos para sesión ${sessionId}`);

            return { total: eventos.length, guardados };

        } catch (error: any) {
            logger.error(`Error en detectarYGuardarEventos: ${error.message}`);
            throw error;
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

