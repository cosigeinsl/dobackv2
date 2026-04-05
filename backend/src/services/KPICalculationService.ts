/**
 * KPI CALCULATION SERVICE — Legacy Dashboard KPI Endpoint
 *
 * Rol: Servicio independiente para el endpoint /api/kpi/calculate.
 * Calcula KPIs básicos (distancia, tiempo conducción, incidentes, velocidad,
 * claves 2/5) para un rango de fechas y organización.
 *
 * NOTA: Este servicio es INDEPENDIENTE del sistema Advanced KPI.
 * No lo reemplaza ni lo duplica — sirve un endpoint de resumen diferente.
 * Algunos métodos internos están marcados @deprecated (usan estimaciones
 * en lugar de segmentos reales); los métodos *FromSegments son los correctos.
 *
 * Usado por: routes/kpiCalculation.ts (endpoints /api/kpi/calculate y
 *            /api/kpi/calculate/summary)
 */

import { logger } from '../utils/logger';
import { prisma } from '../lib/prisma';
import { haversineDistanceKm } from '../utils/geo';

interface GpsMeasurementKPI {
    timestamp: Date;
    speed: number | null;
    latitude: number;
    longitude: number;
}

interface RotativoMeasurementKPI {
    timestamp: Date;
    state: string | number | boolean;
    estado?: string | boolean;
}

interface StabilityMeasurementKPI {
    timestamp: Date;
    si: number | null;
}

interface SessionWithMeasurements {
    id: string;
    startTime: Date;
    endTime: Date | null;
    GpsMeasurement?: GpsMeasurementKPI[];
    RotativoMeasurement?: RotativoMeasurementKPI[];
    StabilityMeasurement?: StabilityMeasurementKPI[];
}

interface KPICalculationResult {
    hoursDriving: string;
    km: number;
    timeInPark: string;
    timeOutPark: string;
    timeInWorkshop: string;
    rotativoPct: number;
    incidents: {
        total: number;
        leve: number;
        moderada: number;
        grave: number;
    };
    speeding: {
        on: { count: number; duration: string };
        off: { count: number; duration: string };
    };
    clave: {
        "2": string;
        "5": string;
    };
    activacionesClave2: number;
}

export class KPICalculationService {
    /**
     * Calcula KPIs reales basados en datos de la base de datos
     */
    static async calculateRealKPIs(
        organizationId: string,
        timeRange: { start: Date; end: Date },
        vehicleIds?: string[]
    ): Promise<KPICalculationResult> {
        try {
            logger.info('Calculando KPIs reales', { organizationId, timeRange, vehicleIds });

            // Obtener sesiones en el rango de tiempo
            const sessions = await prisma.session.findMany({
                where: {
                    organizationId,
                    vehicleId: vehicleIds ? { in: vehicleIds } : undefined,
                    startTime: {
                        lte: timeRange.end
                    },
                    OR: [
                        {
                            endTime: {
                                gte: timeRange.start
                            }
                        },
                        { endTime: null }
                    ]
                },
                include: {
                    Vehicle: true,
                    StabilityMeasurement: {
                        select: {
                            timestamp: true,
                            si: true,
                            roll: true,
                            pitch: true
                        }
                    },
                    GpsMeasurement: {
                        select: {
                            timestamp: true,
                            speed: true,
                            latitude: true,
                            longitude: true
                        }
                    },
                    RotativoMeasurement: {
                        select: {
                            timestamp: true,
                            state: true
                        }
                    }
                }
            });

            const sessionOverlapBounds = new Map<string, { start: Date; end: Date }>();

            // Calcular tiempo de conducción total (solo porción dentro del rango solicitado)
            const totalDrivingSeconds = sessions.reduce((total, session) => {
                const overlap = this.getSessionOverlapBounds(session, timeRange);
                if (!overlap) {
                    return total;
                }

                sessionOverlapBounds.set(session.id, overlap);

                const duration = overlap.end.getTime() - overlap.start.getTime();
                return total + Math.floor(duration / 1000);
            }, 0);

            // ✅ CORREGIDO: Calcular distancia real usando Haversine (limitada al rango solicitado)
            const totalKm = sessions.reduce((total, session) => {
                const overlap = sessionOverlapBounds.get(session.id) ?? this.getSessionOverlapBounds(session, timeRange);
                if (!overlap) {
                    return total;
                }

                const gpsPoints = (session.GpsMeasurement || [])
                    .filter(point =>
                        point.timestamp >= overlap.start &&
                        point.timestamp <= overlap.end
                    )
                    .sort((a, b) => a.timestamp.getTime() - b.timestamp.getTime());

                if (gpsPoints.length < 2) {
                    return total;
                }
                
                let sessionDistance = 0;
                for (let i = 1; i < gpsPoints.length; i++) {
                    const prev = gpsPoints[i - 1];
                    const curr = gpsPoints[i];
                    
                    // Calcular distancia entre puntos consecutivos con Haversine
                    sessionDistance += KPICalculationService.haversineDistance(
                        prev.latitude, prev.longitude,
                        curr.latitude, curr.longitude
                    );
                }
                return total + sessionDistance;
            }, 0);

            // ✅ CORREGIDO: Calcular tiempo en parque usando segmentos Clave 1
            const timeInPark = await KPICalculationService.calculateTimeInParkFromSegments(
                sessions.map(s => s.id)
            );

            // ✅ CORREGIDO: Calcular tiempo en taller usando segmentos Clave 0
            const timeInWorkshop = await KPICalculationService.calculateTimeInWorkshopFromSegments(
                sessions.map(s => s.id)
            );

            // Calcular porcentaje de rotativo activo
            const rotativoPct = this.calculateRotativoPercentage(sessions);

            // Calcular incidentes por severidad
            const incidents = await this.calculateIncidents(organizationId, timeRange, vehicleIds);

            // Calcular violaciones de velocidad
            const speeding = this.calculateSpeedingViolations(sessions, timeRange);

            // Calcular tiempo por claves (2 y 5)
            const clave = await this.calculateClaveTimes(organizationId, timeRange, vehicleIds);

            // Calcular activaciones de clave 2
            const activacionesClave2 = this.calculateClave2Activations(sessions, timeRange);

            const result: KPICalculationResult = {
                hoursDriving: this.formatDuration(totalDrivingSeconds),
                km: Math.round(totalKm * 100) / 100,
                timeInPark,
                timeOutPark: this.formatDuration(totalDrivingSeconds - this.parseDuration(timeInPark)),
                timeInWorkshop,
                rotativoPct,
                incidents,
                speeding,
                clave,
                activacionesClave2
            };

            logger.info('KPIs calculados exitosamente', { result });
            return result;

        } catch (error) {
            logger.error('Error calculando KPIs reales', { error, organizationId });
            throw error;
        }
    }

    /**
     * Calcula tiempo en parque basado en velocidad GPS baja
     */
    private static calculateTimeInPark(sessions: SessionWithMeasurements[]): string {
        let parkTimeSeconds = 0;

        sessions.forEach(session => {
            // Si hay mediciones GPS, calcular tiempo con velocidad < 5 km/h
            if (session.GpsMeasurement && session.GpsMeasurement.length > 0) {
                const lowSpeedMeasurements = session.GpsMeasurement.filter(
                    (measurement) => measurement.speed !== null && measurement.speed < 5
                );

                // Estimar tiempo basado en mediciones consecutivas de baja velocidad
                parkTimeSeconds += lowSpeedMeasurements.length * 1; // 1 segundo por medición
            } else {
                // Estimación conservadora: 20% del tiempo total
                const sessionDuration = (session.endTime?.getTime() ?? session.startTime.getTime()) - session.startTime.getTime();
                parkTimeSeconds += Math.floor(sessionDuration * 0.2 / 1000);
            }
        });

        return this.formatDuration(parkTimeSeconds);
    }

    /**
     * Calcula tiempo en taller
     */
    private static calculateTimeInWorkshop(sessions: SessionWithMeasurements[]): string {
        let workshopTimeSeconds = 0;

        // Buscar sesiones marcadas como mantenimiento o taller
        sessions.forEach(session => {
            // Si la sesión tiene tipo específico o duración muy corta (mantenimiento)
            const sessionDuration = (session.endTime?.getTime() ?? session.startTime.getTime()) - session.startTime.getTime();
            const durationMinutes = sessionDuration / (1000 * 60);

            // Sesiones cortas (< 30 min) pueden ser mantenimiento
            if (durationMinutes < 30) {
                workshopTimeSeconds += Math.floor(sessionDuration / 1000);
            }
        });

        return this.formatDuration(workshopTimeSeconds);
    }

    /**
     * ⚠️ DEPRECATED: Calcula porcentaje de tiempo con rotativo activo
     * 
     * @deprecated Este método tiene problemas conocidos:
     * 1. No multiplica muestras por intervalo de 15 segundos
     * 2. No filtra por segmentos fuera de parque (claves 2, 3, 5)
     * 3. Usa porcentaje sobre tiempo total en lugar de tiempo fuera de parque
     * 4. Incluye estimación incorrecta del 60% cuando no hay mediciones
     * 
     * ✅ USAR EN SU LUGAR: La lógica correcta está implementada en `/api/kpis/summary`
     * que usa:
     * - ROTATIVO_SAMPLE_INTERVAL = 15 segundos
     * - Filtrado por segmentos fuera de parque
     * - Porcentaje sobre tiempo fuera de parque: (rotativoSeconds / tiempoFueraParque) * 100
     * 
     * Este método se mantiene solo para compatibilidad hacia atrás, pero NO debe usarse
     * en nuevas implementaciones. Se eliminará en una versión futura.
     * 
     * @see backend/src/routes/kpis.ts línea 900-945 y 1195-1198
     */
    private static calculateRotativoPercentage(sessions: SessionWithMeasurements[]): number {
        // ⚠️ ADVERTENCIA: Este método tiene una implementación incorrecta
        // Ver documentación arriba para detalles
        let totalTimeSeconds = 0;
        let rotativoActiveSeconds = 0;

        sessions.forEach(session => {
            const sessionDuration = (session.endTime?.getTime() ?? session.startTime.getTime()) - session.startTime.getTime();
            totalTimeSeconds += Math.floor(sessionDuration / 1000);

            if (session.RotativoMeasurement && session.RotativoMeasurement.length > 0) {
                // ❌ PROBLEMA: No multiplica por intervalo de 15 segundos
                // Contar mediciones con rotativo activo
                const activeMeasurements = session.RotativoMeasurement.filter(
                    (measurement) => measurement.estado === 'ON' || measurement.estado === true
                );

                // ❌ PROBLEMA: Suma directamente, debería ser activeMeasurements.length * 15
                rotativoActiveSeconds += activeMeasurements.length;
            } else {
                // ❌ PROBLEMA: Estimación arbitraria del 60%
                rotativoActiveSeconds += Math.floor(sessionDuration * 0.6 / 1000);
            }
        });

        // ❌ PROBLEMA: Calcula porcentaje sobre tiempo total en lugar de tiempo fuera de parque
        return totalTimeSeconds > 0 ? Math.round((rotativoActiveSeconds / totalTimeSeconds) * 100 * 10) / 10 : 0;
    }

    /**
     * Calcula incidentes por severidad desde stability_events
     */
    private static async calculateIncidents(
        organizationId: string,
        timeRange: { start: Date; end: Date },
        vehicleIds?: string[]
    ): Promise<{ total: number; leve: number; moderada: number; grave: number }> {
        const events = await prisma.stability_events.findMany({
            where: {
                Session: {
                    organizationId,
                    vehicleId: vehicleIds ? { in: vehicleIds } : undefined
                },
                timestamp: {
                    gte: timeRange.start,
                    lte: timeRange.end
                }
            },
            select: {
                severity: true,
                details: true
            }
        });

        // ✅ CORREGIDO: Usar campo severity en lugar de type
        // Severidad se guarda como 'GRAVE', 'MODERADA', 'LEVE' (o 'G', 'M', 'L')
        // Si no hay severity, calcular desde SI en details
        const incidents = {
            total: events.length,
            leve: 0,
            moderada: 0,
            grave: 0
        };

        for (const event of events) {
            const severity = (event.severity || '').toString().toUpperCase();
            
            // Si tiene severity, usarlo directamente
            if (severity === 'GRAVE' || severity === 'G') {
                incidents.grave++;
            } else if (severity === 'MODERADA' || severity === 'M') {
                incidents.moderada++;
            } else if (severity === 'LEVE' || severity === 'L') {
                incidents.leve++;
            } else {
                // Fallback: calcular desde SI en details si no hay severity
                const details = event.details as Record<string, unknown> | null;
                const valoresObj = details?.['valores'] as Record<string, unknown> | undefined;
                const si = valoresObj?.['si'] ?? details?.['si'] ?? details?.['SI'] ?? null;
                
                if (si !== null && typeof si === 'number') {
                    // Normalizar SI a [0, 1] si viene como porcentaje
                    const normalizedSi = si > 1 && si <= 100 ? si / 100 : si;
                    
                    if (normalizedSi < 0.20) {
                        incidents.grave++;
                    } else if (normalizedSi >= 0.20 && normalizedSi < 0.35) {
                        incidents.moderada++;
                    } else if (normalizedSi >= 0.35 && normalizedSi < 0.50) {
                        incidents.leve++;
                    }
                    // Si SI >= 0.50, no debería ser un evento, pero si está en la BD lo contamos como leve
                } else {
                    // Si no hay severity ni SI, contar como leve (default)
                    incidents.leve++;
                }
            }
        }

        return incidents;
    }

    /**
     * Calcula violaciones de velocidad
     */
    private static calculateSpeedingViolations(
        sessions: SessionWithMeasurements[],
        timeRange: { start: Date; end: Date }
    ): {
        on: { count: number; duration: string };
        off: { count: number; duration: string };
    } {
        let speedingOnCount = 0;
        let speedingOffCount = 0;
        let speedingOnDuration = 0;
        let speedingOffDuration = 0;

        sessions.forEach(session => {
            const overlap = this.getSessionOverlapBounds(session, timeRange);
            if (!overlap) {
                return;
            }

            const gpsMeasurements = (session.GpsMeasurement || []).filter(
                (measurement) =>
                    measurement.timestamp >= overlap.start &&
                    measurement.timestamp <= overlap.end
            );

            if (gpsMeasurements.length > 0) {
                // Buscar mediciones con velocidad excesiva (> 50 km/h en urbano)
                const speedingMeasurements = gpsMeasurements.filter(
                    (measurement) => measurement.speed !== null && measurement.speed > 50
                );

                speedingMeasurements.forEach((measurement) => {
                    // Verificar si el rotativo estaba activo en ese momento
                    const isRotativoActive = this.isRotativoActiveAtTime(
                        session.RotativoMeasurement,
                        measurement.timestamp
                    );

                    if (isRotativoActive) {
                        speedingOnCount++;
                        speedingOnDuration += 1; // 1 segundo por medición
                    } else {
                        speedingOffCount++;
                        speedingOffDuration += 1;
                    }
                });
            }
        });

        return {
            on: { count: speedingOnCount, duration: this.formatDuration(speedingOnDuration) },
            off: { count: speedingOffCount, duration: this.formatDuration(speedingOffDuration) }
        };
    }

    /**
     * Calcula tiempo por claves 2 y 5
     */
    private static async calculateClaveTimes(
        organizationId: string,
        timeRange: { start: Date; end: Date },
        vehicleIds?: string[]
    ): Promise<{ "2": string; "5": string }> {
        // Buscar eventos de estabilidad relacionados con claves
        const clave2Events = await prisma.stability_events.findMany({
            where: {
                Session: {
                    organizationId,
                    vehicleId: vehicleIds ? { in: vehicleIds } : undefined
                },
                timestamp: {
                    gte: timeRange.start,
                    lte: timeRange.end
                },
                type: {
                    contains: 'CLAVE_2'
                }
            }
        });

        const clave5Events = await prisma.stability_events.findMany({
            where: {
                Session: {
                    organizationId,
                    vehicleId: vehicleIds ? { in: vehicleIds } : undefined
                },
                timestamp: {
                    gte: timeRange.start,
                    lte: timeRange.end
                },
                type: {
                    contains: 'CLAVE_5'
                }
            }
        });

        // Estimar duración basada en número de eventos
        const clave2Duration = clave2Events.length * 60; // 1 minuto por evento
        const clave5Duration = clave5Events.length * 60;

        return {
            "2": this.formatDuration(clave2Duration),
            "5": this.formatDuration(clave5Duration)
        };
    }

    /**
     * Calcula activaciones de clave 2
     */
    private static calculateClave2Activations(
        sessions: SessionWithMeasurements[],
        timeRange: { start: Date; end: Date }
    ): number {
        let activations = 0;

        sessions.forEach(session => {
            const overlap = this.getSessionOverlapBounds(session, timeRange);
            if (!overlap || !session.StabilityMeasurement) {
                return;
            }

            // Contar mediciones con SI < 0.20 dentro del rango
            const criticalMeasurements = session.StabilityMeasurement.filter(
                (measurement) =>
                    measurement.timestamp >= overlap.start &&
                    measurement.timestamp <= overlap.end &&
                    typeof measurement.si === 'number' &&
                    measurement.si < 0.20
            );
            activations += criticalMeasurements.length;
        });

        return activations;
    }

    /**
     * Verifica si el rotativo estaba activo en un tiempo específico
     */
    private static isRotativoActiveAtTime(rotativoMeasurements: RotativoMeasurementKPI[] | undefined, timestamp: Date): boolean {
        if (!rotativoMeasurements || rotativoMeasurements.length === 0) {
            return false;
        }

        // Buscar la medición más cercana al timestamp
        const closestMeasurement = rotativoMeasurements.reduce((closest, current) => {
            const currentDiff = Math.abs(current.timestamp.getTime() - timestamp.getTime());
            const closestDiff = Math.abs(closest.timestamp.getTime() - timestamp.getTime());
            return currentDiff < closestDiff ? current : closest;
        });

        return closestMeasurement.estado === 'ON' || closestMeasurement.estado === true;
    }

    /**
     * Calcula el traslape real entre la sesión y el rango solicitado
     */
    private static getSessionOverlapBounds(
        session: { startTime: Date; endTime: Date | null },
        timeRange: { start: Date; end: Date }
    ): { start: Date; end: Date } | null {
        const sessionStart = session.startTime;
        const sessionEnd = session.endTime || new Date();

        if (sessionEnd <= timeRange.start || sessionStart >= timeRange.end) {
            return null;
        }

        const overlapStart = sessionStart > timeRange.start ? sessionStart : timeRange.start;
        const overlapEnd = sessionEnd < timeRange.end ? sessionEnd : timeRange.end;

        if (overlapEnd <= overlapStart) {
            return null;
        }

        return { start: overlapStart, end: overlapEnd };
    }

    /**
     * Formatea duración en segundos a HH:MM
     */
    private static formatDuration(seconds: number): string {
        const hours = Math.floor(seconds / 3600);
        const minutes = Math.floor((seconds % 3600) / 60);
        return `${hours.toString().padStart(2, '0')}:${minutes.toString().padStart(2, '0')}`;
    }

    /**
     * Convierte duración HH:MM a segundos
     */
    private static parseDuration(duration: string): number {
        const [hours, minutes] = duration.split(':').map(Number);
        return (hours * 3600) + (minutes * 60);
    }

    /**
     * ✅ NUEVA FUNCIÓN: Calcula distancia entre dos puntos GPS usando fórmula Haversine
     * @returns Distancia en kilómetros
     * @deprecated Usar haversineDistanceKm de src/utils/geo.ts
     */
    private static haversineDistance(
        lat1: number,
        lon1: number,
        lat2: number,
        lon2: number
    ): number {
        return haversineDistanceKm(lat1, lon1, lat2, lon2);
    }

    /**
     * ✅ NUEVA FUNCIÓN: Calcula tiempo en parque usando segmentos Clave 1
     * @param sessionIds IDs de sesiones a calcular
     * @returns Tiempo formateado HH:MM
     */
    private static async calculateTimeInParkFromSegments(sessionIds: string[]): Promise<string> {
        try {
            const parkSegments = await prisma.$queryRaw<Array<{ total_seconds: bigint }>>`
                SELECT COALESCE(SUM("durationSeconds"), 0)::bigint as total_seconds
                FROM operational_state_segments
                WHERE "sessionId"::text = ANY(${sessionIds}::text[])
                AND clave = 1
            `;

            const totalSeconds = Number(parkSegments[0]?.total_seconds || 0);
            return this.formatDuration(totalSeconds);

        } catch (error) {
            logger.error('Error calculando tiempo en parque desde segmentos', { error, sessionIds });
            return '00:00';
        }
    }

    /**
     * ✅ NUEVA FUNCIÓN: Calcula tiempo en taller usando segmentos Clave 0
     * @param sessionIds IDs de sesiones a calcular
     * @returns Tiempo formateado HH:MM
     */
    private static async calculateTimeInWorkshopFromSegments(sessionIds: string[]): Promise<string> {
        try {
            const workshopSegments = await prisma.$queryRaw<Array<{ total_seconds: bigint }>>`
                SELECT COALESCE(SUM("durationSeconds"), 0)::bigint as total_seconds
                FROM operational_state_segments
                WHERE "sessionId"::text = ANY(${sessionIds}::text[])
                AND clave = 0
            `;

            const totalSeconds = Number(workshopSegments[0]?.total_seconds || 0);
            return this.formatDuration(totalSeconds);

        } catch (error) {
            logger.error('Error calculando tiempo en taller desde segmentos', { error, sessionIds });
            return '00:00';
        }
    }
}
