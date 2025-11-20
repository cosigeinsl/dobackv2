/**
 * 🔍 FASE 8 - AUDITORÍA DE EVENTOS DE ESTABILIDAD (Segunda Pasada Seria)
 * 
 * ⚠️ REGLAS OBLIGATORIAS:
 * 1. Usar SOLO eventos con SI válido en [0,1]
 * 2. Validar densidad de SI suficiente (≥100 muestras o ≥5 min)
 * 3. Correlación GPS + evento (buscar GPS más cercano en ±10s)
 * 4. Clasificación de severidad obligatoria:
 *    - GRAVE: si < 0.20
 *    - MODERADA: 0.20 ≤ si < 0.35
 *    - LEVE: 0.35 ≤ si < 0.50
 *    - No hay evento si si ≥ 0.50
 * 5. Usar cimientos de FASES 4-7 (distancia limpia, tiempo real, rotativo real)
 * 6. Resultado es diagnóstico, no oficial
 * 
 * IMPORTANTE: Esta auditoría deja la capa de eventos lista para usar en riesgo y puntos negros
 */

import { PrismaClient } from '@prisma/client';
import { mkdirSync, writeFileSync, readFileSync } from 'fs';
import { dirname, join } from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

const prisma = new PrismaClient();

// Logger simple para scripts
const logger = {
    info: (msg: string, meta?: any) => console.log(`[INFO] ${msg}`, meta || ''),
    warn: (msg: string, meta?: any) => console.warn(`[WARN] ${msg}`, meta || ''),
    error: (msg: string, meta?: any) => console.error(`[ERROR] ${msg}`, meta || '')
};

interface EventReport {
    summary: {
        totalChecked: number;
        totalValidEvents: number;
        totalEventsBySeverity: {
            GRAVE: number;
            MODERADA: number;
            LEVE: number;
        };
        totalEventsWithoutGPS: number;
        totalEventsWithoutCoordinates: number;
        sessionsWithoutEvents: number;
        sessionsChecked: string[];
    };
    sessions: Array<{
        sessionId: string;
        sessionNumber: number;
        vehicleIdentifier: string;
        startTime: Date;
        endTime: Date;
        siDensity: {
            valid: boolean;
            muestras: number;
            duracionMinutos: number;
            razon: string | null;
        };
        events: Array<{
            eventId: string;
            timestamp: Date;
            si: number;
            severity: 'GRAVE' | 'MODERADA' | 'LEVE';
            lat: number | null;
            lon: number | null;
            speedKmh: number | null;
            gpsCorrelation: {
                found: boolean;
                distanceSeconds: number | null;
                reason: string | null;
            };
        }>;
        diagnostics: {
            eventsWithoutGPS: number;
            eventsWithoutCoordinates: number;
            impossibleEvents: number; // evento con velocidad = 0 y sin cambio dinámico
        };
    }>;
    patterns: {
        byVehicle: Record<string, {
            totalEvents: number;
            eventsBySeverity: {
                GRAVE: number;
                MODERADA: number;
                LEVE: number;
            };
            sessions: number;
        }>;
        impossibleEvents: Array<{
            sessionId: string;
            sessionNumber: number;
            vehicleIdentifier: string;
            eventId: string;
            timestamp: Date;
            reason: string;
        }>;
    };
    metadata: {
        fechaEjecucion: string;
        version: string;
        ambito: string;
        notaImportante: string;
    };
}

// ============================================================================
// VALIDACIÓN DE SI Y DENSIDAD
// ============================================================================

/**
 * Valida SI en eventos de estabilidad
 */
function validateSI(si: number | null | undefined): {
    valido: boolean;
    siValido: number | null;
    errores: string[];
} {
    const errores: string[] = [];
    let siValido: number | null = null;

    if (si === null || si === undefined) {
        errores.push('SI es null o undefined');
    } else if (typeof si !== 'number') {
        errores.push(`SI no es número: ${typeof si}`);
    } else if (Number.isNaN(si)) {
        errores.push('SI es NaN');
    } else if (!Number.isFinite(si)) {
        errores.push('SI no es finito');
    } else if (si < 0 || si > 1) {
        errores.push(`SI fuera de rango [0,1]: ${si}`);
    } else {
        siValido = si;
    }

    return {
        valido: errores.length === 0,
        siValido,
        errores
    };
}

/**
 * Valida densidad mínima de SI
 */
function validateSIDensity(
    measurements: Array<{ timestamp: Date; si: number | null }>
): {
    valida: boolean;
    muestras: number;
    duracionMinutos: number;
    razon: string | null;
} {
    const muestrasValidas = measurements.filter(m =>
        m.si !== null && m.si !== undefined && !Number.isNaN(m.si) && m.si >= 0 && m.si <= 1
    ).length;

    if (measurements.length === 0) {
        return {
            valida: false,
            muestras: 0,
            duracionMinutos: 0,
            razon: 'Sin mediciones de estabilidad'
        };
    }

    const duracionMs = measurements[measurements.length - 1].timestamp.getTime() -
        measurements[0].timestamp.getTime();
    const duracionMinutos = duracionMs / 60000;

    // Validar: mínimo 100 muestras O mínimo 5 minutos
    if (muestrasValidas >= 100) {
        return {
            valida: true,
            muestras: muestrasValidas,
            duracionMinutos,
            razon: null
        };
    }

    if (duracionMinutos >= 5) {
        return {
            valida: true,
            muestras: muestrasValidas,
            duracionMinutos,
            razon: null
        };
    }

    return {
        valida: false,
        muestras: muestrasValidas,
        duracionMinutos,
        razon: `Densidad insuficiente: ${muestrasValidas} muestras en ${duracionMinutos.toFixed(1)} minutos (mínimo: 100 muestras o 5 minutos)`
    };
}

// ============================================================================
// CLASIFICACIÓN DE SEVERIDAD
// ============================================================================

/**
 * Clasifica severidad según SI
 */
function classifySeverity(si: number): 'GRAVE' | 'MODERADA' | 'LEVE' | null {
    if (si < 0.20) {
        return 'GRAVE';
    } else if (si < 0.35) {
        return 'MODERADA';
    } else if (si < 0.50) {
        return 'LEVE';
    } else {
        return null; // No hay evento si si ≥ 0.50
    }
}

// ============================================================================
// CORRELACIÓN GPS + EVENTO
// ============================================================================

/**
 * Busca punto GPS más cercano al evento en ±10s
 */
function findNearestGPS(
    eventTimestamp: Date,
    gpsPoints: Array<{ timestamp: Date; latitude: number; longitude: number; speed: number | null }>
): {
    found: boolean;
    lat: number | null;
    lon: number | null;
    speedKmh: number | null;
    distanceSeconds: number | null;
    reason: string | null;
} {
    const eventTime = eventTimestamp.getTime();
    const windowMs = 10000; // ±10 segundos

    let nearestGPS: typeof gpsPoints[0] | null = null;
    let minDistance = Infinity;

    for (const gps of gpsPoints) {
        const distance = Math.abs(gps.timestamp.getTime() - eventTime);
        if (distance <= windowMs && distance < minDistance) {
            minDistance = distance;
            nearestGPS = gps;
        }
    }

    if (!nearestGPS) {
        return {
            found: false,
            lat: null,
            lon: null,
            speedKmh: null,
            distanceSeconds: null,
            reason: 'EVENTO_SIN_GPS'
        };
    }

    // Validar coordenadas
    if (!nearestGPS.latitude || !nearestGPS.longitude ||
        nearestGPS.latitude === 0 || nearestGPS.longitude === 0 ||
        isNaN(nearestGPS.latitude) || isNaN(nearestGPS.longitude)) {
        return {
            found: false,
            lat: null,
            lon: null,
            speedKmh: null,
            distanceSeconds: minDistance / 1000,
            reason: 'EVENTO_SIN_COORDENADAS'
        };
    }

    const speedKmh = nearestGPS.speed !== null && nearestGPS.speed !== undefined
        ? nearestGPS.speed * 3.6 // m/s → km/h
        : null;

    return {
        found: true,
        lat: nearestGPS.latitude,
        lon: nearestGPS.longitude,
        speedKmh,
        distanceSeconds: minDistance / 1000,
        reason: null
    };
}

// ============================================================================
// FUNCIÓN PRINCIPAL DE AUDITORÍA
// ============================================================================

async function auditFase8Eventos(
    vehicleIdentifiers: string[],
    startDate: Date,
    endDate: Date
): Promise<EventReport> {
    logger.info('🔍 Iniciando FASE 8 - Auditoría de Eventos de Estabilidad (Segunda Pasada)', {
        vehiculos: vehicleIdentifiers,
        periodo: `${startDate.toISOString().split('T')[0]} a ${endDate.toISOString().split('T')[0]}`,
        nota: '⚠️ Esta auditoría usa cimientos de FASES 4-7 (distancia limpia, tiempo real, rotativo real)'
    });

    const report: EventReport = {
        summary: {
            totalChecked: 0,
            totalValidEvents: 0,
            totalEventsBySeverity: {
                GRAVE: 0,
                MODERADA: 0,
                LEVE: 0
            },
            totalEventsWithoutGPS: 0,
            totalEventsWithoutCoordinates: 0,
            sessionsWithoutEvents: 0,
            sessionsChecked: []
        },
        sessions: [],
        patterns: {
            byVehicle: {},
            impossibleEvents: []
        },
        metadata: {
            fechaEjecucion: new Date().toISOString(),
            version: '2.1',
            ambito: `vehiculos: ${vehicleIdentifiers.join(',')} | periodo: ${startDate.toISOString().split('T')[0]} a ${endDate.toISOString().split('T')[0]}`,
            notaImportante: '⚠️ Esta auditoría deja la capa de eventos lista para usar en riesgo y puntos negros. Usa cimientos de FASES 4-7 (distancia limpia, tiempo real, rotativo real).'
        }
    };

    // Obtener vehículos
    const vehicles = await prisma.vehicle.findMany({
        where: {
            identifier: { in: vehicleIdentifiers }
        },
        select: { id: true, identifier: true, name: true }
    });

    if (vehicles.length === 0) {
        logger.error('❌ No se encontraron vehículos con los identificadores especificados');
        return report;
    }

    logger.info(`✅ Encontrados ${vehicles.length} vehículos: ${vehicles.map(v => v.identifier).join(', ')}`);

    // Obtener sesiones en el período
    const sessions = await prisma.session.findMany({
        where: {
            vehicleId: { in: vehicles.map(v => v.id) },
            startTime: { gte: startDate, lte: endDate }
        },
        select: {
            id: true,
            sessionNumber: true,
            startTime: true,
            endTime: true,
            Vehicle: {
                select: { identifier: true, name: true }
            }
        },
        orderBy: { startTime: 'asc' }
    });

    logger.info(`✅ Encontradas ${sessions.length} sesiones en el período`);

    report.summary.sessionsChecked = sessions.map(s => s.id);
    report.summary.totalChecked = sessions.length;

    // Validar cada sesión
    for (const session of sessions) {
        logger.info(`🔍 Validando eventos de sesión ${session.sessionNumber} (${session.Vehicle.identifier})`);

        try {
            // 1. Validar densidad mínima de SI
            const stabilityMeasurements = await prisma.stabilityMeasurement.findMany({
                where: { sessionId: session.id },
                orderBy: { timestamp: 'asc' },
                select: {
                    timestamp: true,
                    si: true
                }
            });

            const siDensity = validateSIDensity(stabilityMeasurements);

            // Si densidad insuficiente, saltar sesión
            if (!siDensity.valida) {
                logger.warn(`⚠️ Sesión ${session.sessionNumber} con densidad SI insuficiente: ${siDensity.razon}`);
                continue;
            }

            // 2. Obtener eventos de estabilidad
            const eventos = await prisma.stability_events.findMany({
                where: { session_id: session.id },
                orderBy: { timestamp: 'asc' },
                select: {
                    id: true,
                    timestamp: true,
                    details: true,
                    lat: true,
                    lon: true,
                    severity: true
                }
            });

            // 3. Obtener GPS para correlación
            const gpsPoints = await prisma.gpsMeasurement.findMany({
                where: { sessionId: session.id },
                orderBy: { timestamp: 'asc' },
                select: {
                    timestamp: true,
                    latitude: true,
                    longitude: true,
                    speed: true
                }
            });

            // 4. Validar y correlacionar cada evento
            const validEvents: Array<{
                eventId: string;
                timestamp: Date;
                si: number;
                severity: 'GRAVE' | 'MODERADA' | 'LEVE';
                lat: number | null;
                lon: number | null;
                speedKmh: number | null;
                gpsCorrelation: {
                    found: boolean;
                    distanceSeconds: number | null;
                    reason: string | null;
                };
            }> = [];

            let eventsWithoutGPS = 0;
            let eventsWithoutCoordinates = 0;
            let impossibleEvents = 0;

            for (const evento of eventos) {
                // Validar SI (está en details, no como campo directo)
                const details = evento.details as { si?: number } | null;
                const rawSi = details?.si;

                const siValidation = validateSI(rawSi);

                if (!siValidation.valido || siValidation.siValido === null) {
                    continue; // Saltar evento con SI inválido
                }

                const si = siValidation.siValido;

                // Clasificar severidad
                const severity = classifySeverity(si);

                if (!severity) {
                    continue; // No hay evento si si ≥ 0.50
                }

                // Correlación GPS
                const gpsCorrelation = findNearestGPS(evento.timestamp, gpsPoints);

                // Usar coordenadas del evento o del GPS correlacionado
                let lat = evento.lat;
                let lon = evento.lon;
                let speedKmh: number | null = null;

                if (gpsCorrelation.found) {
                    lat = gpsCorrelation.lat;
                    lon = gpsCorrelation.lon;
                    speedKmh = gpsCorrelation.speedKmh;
                } else {
                    if (gpsCorrelation.reason === 'EVENTO_SIN_GPS') {
                        eventsWithoutGPS++;
                    } else if (gpsCorrelation.reason === 'EVENTO_SIN_COORDENADAS') {
                        eventsWithoutCoordinates++;
                    }
                }

                // Detectar eventos imposibles (velocidad = 0 y sin cambio dinámico)
                if (speedKmh !== null && speedKmh === 0) {
                    // Verificar si hay cambio dinámico en los detalles
                    const hasDynamicChange = details && (
                        details.ax !== undefined || details.ay !== undefined || details.az !== undefined ||
                        details.gx !== undefined || details.gy !== undefined || details.gz !== undefined
                    );

                    if (!hasDynamicChange) {
                        impossibleEvents++;
                        report.patterns.impossibleEvents.push({
                            sessionId: session.id,
                            sessionNumber: session.sessionNumber,
                            vehicleIdentifier: session.Vehicle.identifier,
                            eventId: evento.id,
                            timestamp: evento.timestamp,
                            reason: 'EVENTO_IMPOSIBLE_VELOCIDAD_CERO_SIN_CAMBIO_DINAMICO'
                        });
                    }
                }

                validEvents.push({
                    eventId: evento.id,
                    timestamp: evento.timestamp,
                    si,
                    severity,
                    lat,
                    lon,
                    speedKmh,
                    gpsCorrelation
                });
            }

            // Agregar sesión al reporte
            const sessionReport = {
                sessionId: session.id,
                sessionNumber: session.sessionNumber,
                vehicleIdentifier: session.Vehicle.identifier,
                startTime: session.startTime,
                endTime: session.endTime,
                siDensity,
                events: validEvents,
                diagnostics: {
                    eventsWithoutGPS,
                    eventsWithoutCoordinates,
                    impossibleEvents
                }
            };

            report.sessions.push(sessionReport);

            // Actualizar resumen
            report.summary.totalValidEvents += validEvents.length;
            report.summary.totalEventsBySeverity.GRAVE += validEvents.filter(e => e.severity === 'GRAVE').length;
            report.summary.totalEventsBySeverity.MODERADA += validEvents.filter(e => e.severity === 'MODERADA').length;
            report.summary.totalEventsBySeverity.LEVE += validEvents.filter(e => e.severity === 'LEVE').length;
            report.summary.totalEventsWithoutGPS += eventsWithoutGPS;
            report.summary.totalEventsWithoutCoordinates += eventsWithoutCoordinates;

            if (validEvents.length === 0 && siDensity.valida) {
                report.summary.sessionsWithoutEvents++;
            }

            // Actualizar patrones por vehículo
            if (!report.patterns.byVehicle[session.Vehicle.identifier]) {
                report.patterns.byVehicle[session.Vehicle.identifier] = {
                    totalEvents: 0,
                    eventsBySeverity: {
                        GRAVE: 0,
                        MODERADA: 0,
                        LEVE: 0
                    },
                    sessions: 0
                };
            }
            report.patterns.byVehicle[session.Vehicle.identifier].totalEvents += validEvents.length;
            report.patterns.byVehicle[session.Vehicle.identifier].eventsBySeverity.GRAVE += validEvents.filter(e => e.severity === 'GRAVE').length;
            report.patterns.byVehicle[session.Vehicle.identifier].eventsBySeverity.MODERADA += validEvents.filter(e => e.severity === 'MODERADA').length;
            report.patterns.byVehicle[session.Vehicle.identifier].eventsBySeverity.LEVE += validEvents.filter(e => e.severity === 'LEVE').length;
            report.patterns.byVehicle[session.Vehicle.identifier].sessions++;

        } catch (error: any) {
            logger.error(`❌ Error validando eventos de sesión ${session.id}:`, error);
        }
    }

    logger.info('✅ FASE 8 completada', {
        totalChecked: report.summary.totalChecked,
        totalValidEvents: report.summary.totalValidEvents,
        totalEventsBySeverity: report.summary.totalEventsBySeverity,
        sessionsWithoutEvents: report.summary.sessionsWithoutEvents
    });

    return report;
}

// Ejecutar si se llama directamente
const isMainModule = import.meta.url === `file://${process.argv[1]}` ||
    import.meta.url.endsWith(process.argv[1]?.replace(/\\/g, '/') || '') ||
    process.argv[1]?.includes('fase8-eventos-estabilidad-validation');

if (isMainModule || process.argv.length > 2) {
    const vehicleIdentifiers = process.argv[2]?.split(',') || ['DOBACK023', 'DOBACK027', 'DOBACK028'];
    const startDateStr = process.argv[3] || '2025-10-01';
    const endDateStr = process.argv[4] || '2025-10-31';

    const startDate = new Date(startDateStr);
    const endDate = new Date(endDateStr);
    endDate.setHours(23, 59, 59, 999);

    auditFase8Eventos(vehicleIdentifiers, startDate, endDate)
        .then(report => {
            // Guardar reporte JSON
            const reportDir = join(__dirname, '../../../../docs/AUDITORIA/reportes');
            mkdirSync(reportDir, { recursive: true });

            const reportPath = join(reportDir, `fase8-eventos-${new Date().toISOString().split('T')[0]}.json`);
            writeFileSync(reportPath, JSON.stringify(report, null, 2), 'utf-8');

            logger.info(`✅ Reporte guardado en: ${reportPath}`);

            // Mostrar resumen
            console.log('\n📊 RESUMEN FASE 8 - EVENTOS DE ESTABILIDAD:');
            console.log(`⚠️ NOTA: Esta auditoría usa cimientos de FASES 4-7 (distancia limpia, tiempo real, rotativo real)`);
            console.log(`Total sesiones validadas: ${report.summary.totalChecked}`);
            console.log(`Total eventos válidos: ${report.summary.totalValidEvents}`);
            console.log(`Eventos por severidad:`);
            console.log(`  - GRAVE: ${report.summary.totalEventsBySeverity.GRAVE}`);
            console.log(`  - MODERADA: ${report.summary.totalEventsBySeverity.MODERADA}`);
            console.log(`  - LEVE: ${report.summary.totalEventsBySeverity.LEVE}`);
            console.log(`Eventos sin GPS: ${report.summary.totalEventsWithoutGPS}`);
            console.log(`Eventos sin coordenadas: ${report.summary.totalEventsWithoutCoordinates}`);
            console.log(`Sesiones sin eventos (con SI válido): ${report.summary.sessionsWithoutEvents}`);

            // Eventos imposibles
            if (report.patterns.impossibleEvents.length > 0) {
                console.log(`\n⚠️ Eventos imposibles: ${report.patterns.impossibleEvents.length}`);
                report.patterns.impossibleEvents.slice(0, 10).forEach((e, i) => {
                    console.log(`${i + 1}. Sesión ${e.sessionNumber} (${e.vehicleIdentifier}): ${e.reason}`);
                });
            }

            process.exit(0);
        })
        .catch(error => {
            logger.error('❌ Error en auditoría FASE 8:', error);
            process.exit(1);
        })
        .finally(() => {
            prisma.$disconnect();
        });
}

export { auditFase8Eventos };
export type { EventReport };

