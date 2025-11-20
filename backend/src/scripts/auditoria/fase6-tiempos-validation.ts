/**
 * 🔍 FASE 6 - AUDITORÍA DE TIEMPOS
 * 
 * ⚠️ REGLAS OBLIGATORIAS:
 * 1. PROHIBIDO basarse en segmentos (están rotos según FASE 2)
 * 2. Tiempos calculados directamente desde GPS válido
 * 3. Tiempo total = (último GPS válido) - (primer GPS válido)
 * 4. Tiempo conducción = puntos GPS con velocidad > 0, intervalo ≤ 60s, no rebotes, no gaps > 10 min
 * 5. NO clasificar claves aún
 * 6. Mantener coherencia con FASE 4 (solo puntos GPS válidos)
 * 7. Comparar con segmentos para diagnóstico
 * 8. Resultado es diagnóstico, no oficial
 * 
 * IMPORTANTE: Esta auditoría reconstruye tiempos REALES sin depender de segmentos rotos (FASE 2)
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

interface TimeReport {
    summary: {
        totalChecked: number;
        totalTimeByGPS: number; // segundos
        totalTimeBySegments: number; // segundos
        totalDrivingTimeReconstructed: number; // segundos
        totalStoppedTimeReconstructed: number; // segundos
        totalDeadTime: number; // segundos
        sessionsChecked: string[];
    };
    sessions: Array<{
        sessionId: string;
        sessionNumber: number;
        vehicleIdentifier: string;
        startTime: Date;
        endTime: Date;
        timesByGPS: {
            firstValidGPS: Date | null;
            lastValidGPS: Date | null;
            totalTimeSeconds: number;
        };
        timesReconstructed: {
            drivingTimeSeconds: number;
            stoppedTimeSeconds: number;
            deadTimeSeconds: number;
            percentageDeadTime: number;
        };
        timesBySegments: {
            totalTimeSeconds: number;
            clave0Seconds: number;
            clave1Seconds: number;
            clave2Seconds: number;
            clave3Seconds: number;
            clave5Seconds: number;
        };
        differences: {
            gpsVsSegments: number; // diferencia en segundos
            percentageDifference: number;
            timeNotCoveredBySegments: number;
            percentageNotCovered: number;
        };
        issues: {
            distanceButNoDrivingTime: boolean;
            impossibleVelocity: boolean; // distancia > 0 pero tiempo conducción = 0
            largeGaps: number; // gaps > 10 min
            rebotesDetected: number; // rebotes GPS
        };
    }>;
    patterns: {
        byVehicle: Record<string, {
            totalTimeGPS: number;
            totalTimeSegments: number;
            totalDrivingTime: number;
            totalDeadTime: number;
            sessions: number;
        }>;
        impossibleSessions: Array<{
            sessionId: string;
            sessionNumber: number;
            vehicleIdentifier: string;
            reason: string;
            distanceKm: number;
            drivingTimeSeconds: number;
        }>;
    };
    metadata: {
        fechaEjecucion: string;
        version: string;
        ambito: string;
        notaImportante: string;
        fase4ReportPath: string;
    };
}

// ============================================================================
// FILTROS DE FASE 1 Y FASE 4 (OBLIGATORIOS)
// ============================================================================

const MADRID_BOUNDS = {
    latMin: 40.15,
    latMax: 40.80,
    lonMin: -4.10,
    lonMax: -3.30
};

const MAX_JUMP_KM = 10;
const MAX_SPEED_KMH = 160; // Rebotes GPS
const MIN_SATELLITES = 4;
const MAX_INTERVAL_SECONDS = 600; // 10 minutos

function isInMadrid(lat: number, lon: number): boolean {
    return lat >= MADRID_BOUNDS.latMin && lat <= MADRID_BOUNDS.latMax &&
           lon >= MADRID_BOUNDS.lonMin && lon <= MADRID_BOUNDS.lonMax;
}

function isValidCoordinates(lat: number, lon: number): boolean {
    return lat !== 0 && lon !== 0 && 
           !isNaN(lat) && !isNaN(lon) &&
           isFinite(lat) && isFinite(lon);
}

/**
 * Filtra puntos GPS usando los mismos criterios de FASE 4
 */
function filterValidGPSPoints(
    points: Array<{
        timestamp: Date;
        latitude: number;
        longitude: number;
        speed: number | null;
        satellites: number | null;
    }>
): Array<{
    timestamp: Date;
    latitude: number;
    longitude: number;
    speed: number | null;
    satellites: number | null;
    valid: boolean;
    reason?: string;
}> {
    const filtered: Array<{
        timestamp: Date;
        latitude: number;
        longitude: number;
        speed: number | null;
        satellites: number | null;
        valid: boolean;
        reason?: string;
    }> = [];

    let ultimoPuntoValido: typeof points[0] | null = null;

    for (let i = 0; i < points.length; i++) {
        const punto = points[i];

        // 1. Validar coordenadas básicas
        if (!isValidCoordinates(punto.latitude, punto.longitude)) {
            filtered.push({ ...punto, valid: false, reason: 'coordenadas_invalidas' });
            continue;
        }

        // 2. Validar satélites (si existe medición)
        if (punto.satellites !== null && punto.satellites !== undefined) {
            if (punto.satellites < MIN_SATELLITES) {
                filtered.push({ ...punto, valid: false, reason: 'satelites_insuficientes' });
                continue;
            }
        }

        // 3. Validar filtro geográfico (Madrid)
        if (!isInMadrid(punto.latitude, punto.longitude)) {
            filtered.push({ ...punto, valid: false, reason: 'fuera_madrid' });
            continue;
        }

        // 4. Validar intervalo temporal (si hay punto anterior)
        if (ultimoPuntoValido) {
            const intervalo = (punto.timestamp.getTime() - ultimoPuntoValido.timestamp.getTime()) / 1000;
            
            if (intervalo > MAX_INTERVAL_SECONDS) {
                filtered.push({ ...punto, valid: false, reason: 'intervalo_excesivo' });
                continue;
            }
        }

        // 5. Validar salto GPS
        if (ultimoPuntoValido) {
            const R = 6371; // km
            const dLat = (punto.latitude - ultimoPuntoValido.latitude) * Math.PI / 180;
            const dLon = (punto.longitude - ultimoPuntoValido.longitude) * Math.PI / 180;
            const a = Math.sin(dLat / 2) * Math.sin(dLat / 2) +
                Math.cos(ultimoPuntoValido.latitude * Math.PI / 180) * Math.cos(punto.latitude * Math.PI / 180) *
                Math.sin(dLon / 2) * Math.sin(dLon / 2);
            const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
            const distancia = R * c; // km

            if (distancia > MAX_JUMP_KM) {
                filtered.push({ ...punto, valid: false, reason: 'salto_excesivo' });
                continue;
            }

            // 6. Validar rebote GPS (velocidad > 160 km/h)
            if (punto.speed !== null && punto.speed !== undefined) {
                const velocidadKmh = punto.speed * 3.6; // m/s → km/h
                if (velocidadKmh > MAX_SPEED_KMH) {
                    filtered.push({ ...punto, valid: false, reason: 'rebote_gps' });
                    continue;
                }
            }
        }

        // Punto válido
        filtered.push({ ...punto, valid: true });
        ultimoPuntoValido = punto;
    }

    return filtered;
}

// ============================================================================
// RECONSTRUCCIÓN DE TIEMPOS DESDE GPS
// ============================================================================

/**
 * Reconstruye tiempos desde GPS válido (sin usar segmentos)
 */
function reconstructTimesFromGPS(
    validPoints: Array<{
        timestamp: Date;
        speed: number | null;
        valid: boolean;
    }>
): {
    drivingTimeSeconds: number;
    stoppedTimeSeconds: number;
    deadTimeSeconds: number;
    largeGaps: number;
    rebotesDetected: number;
} {
    let drivingTimeSeconds = 0;
    let stoppedTimeSeconds = 0;
    let deadTimeSeconds = 0;
    let largeGaps = 0;
    let rebotesDetected = 0;

    const validOnly = validPoints.filter(p => p.valid);
    
    if (validOnly.length < 2) {
        return { drivingTimeSeconds: 0, stoppedTimeSeconds: 0, deadTimeSeconds: 0, largeGaps: 0, rebotesDetected: 0 };
    }

    for (let i = 1; i < validOnly.length; i++) {
        const p1 = validOnly[i - 1];
        const p2 = validOnly[i];

        const interval = (p2.timestamp.getTime() - p1.timestamp.getTime()) / 1000;

        // Detectar gaps grandes
        if (interval > MAX_INTERVAL_SECONDS) {
            deadTimeSeconds += interval;
            largeGaps++;
            continue;
        }

        // Validar intervalo para cálculo de velocidad
        if (interval > 60) {
            // Intervalo > 60s → no calcular velocidad puntual
            stoppedTimeSeconds += interval;
            continue;
        }

        // Determinar si está conduciendo o parado
        const speed = p2.speed !== null && p2.speed !== undefined ? p2.speed * 3.6 : 0; // km/h

        // Detectar rebotes (aunque ya filtrados, contar por seguridad)
        if (speed > MAX_SPEED_KMH) {
            rebotesDetected++;
            stoppedTimeSeconds += interval; // No contar rebotes como conducción
            continue;
        }

        if (speed > 0) {
            drivingTimeSeconds += interval;
        } else {
            stoppedTimeSeconds += interval;
        }
    }

    return {
        drivingTimeSeconds,
        stoppedTimeSeconds,
        deadTimeSeconds,
        largeGaps,
        rebotesDetected
    };
}

// ============================================================================
// FUNCIÓN PRINCIPAL DE AUDITORÍA
// ============================================================================

async function auditFase6Tiempos(
    vehicleIdentifiers: string[],
    startDate: Date,
    endDate: Date,
    fase4ReportPath?: string
): Promise<TimeReport> {
    logger.info('🔍 Iniciando FASE 6 - Auditoría de Tiempos', {
        vehiculos: vehicleIdentifiers,
        periodo: `${startDate.toISOString().split('T')[0]} a ${endDate.toISOString().split('T')[0]}`,
        nota: '⚠️ Esta auditoría reconstruye tiempos desde GPS, NO usa segmentos'
    });

    // Cargar reporte de FASE 4 (para obtener distancias)
    let fase4Data: any = null;
    if (fase4ReportPath) {
        try {
            const fase4Content = readFileSync(fase4ReportPath, 'utf-8');
            fase4Data = JSON.parse(fase4Content);
            logger.info(`✅ Reporte FASE 4 cargado: ${fase4ReportPath}`);
        } catch (error: any) {
            logger.warn(`⚠️ No se pudo cargar reporte FASE 4: ${error.message}`);
        }
    }

    // Si no hay reporte FASE 4, buscar el más reciente
    if (!fase4Data) {
        try {
            const fs = await import('fs');
            const reportDir = join(__dirname, '../../../../docs/AUDITORIA/reportes');
            const files = fs.readdirSync(reportDir);
            const fase4Files = files.filter(f => f.startsWith('fase4-distancia-') && f.endsWith('.json'));
            if (fase4Files.length > 0) {
                fase4Files.sort().reverse();
                const latestFase4 = join(reportDir, fase4Files[0]);
                const fase4Content = readFileSync(latestFase4, 'utf-8');
                fase4Data = JSON.parse(fase4Content);
                logger.info(`✅ Reporte FASE 4 más reciente cargado: ${fase4Files[0]}`);
            }
        } catch (error: any) {
            logger.warn(`⚠️ No se encontró reporte FASE 4: ${error.message}`);
        }
    }

    const report: TimeReport = {
        summary: {
            totalChecked: 0,
            totalTimeByGPS: 0,
            totalTimeBySegments: 0,
            totalDrivingTimeReconstructed: 0,
            totalStoppedTimeReconstructed: 0,
            totalDeadTime: 0,
            sessionsChecked: []
        },
        sessions: [],
        patterns: {
            byVehicle: {},
            impossibleSessions: []
        },
        metadata: {
            fechaEjecucion: new Date().toISOString(),
            version: '2.1',
            ambito: `vehiculos: ${vehicleIdentifiers.join(',')} | periodo: ${startDate.toISOString().split('T')[0]} a ${endDate.toISOString().split('T')[0]}`,
            notaImportante: '⚠️ Esta auditoría reconstruye tiempos REALES desde GPS válido, NO usa segmentos (están rotos según FASE 2). Resultado es diagnóstico, no oficial.',
            fase4ReportPath: fase4ReportPath || 'auto-detectado'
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
        logger.info(`🔍 Reconstruyendo tiempos de sesión ${session.sessionNumber} (${session.Vehicle.identifier})`);

        try {
            // 1. Obtener TODOS los puntos GPS (sin filtros previos)
            const gpsPoints = await prisma.gpsMeasurement.findMany({
                where: { sessionId: session.id },
                orderBy: { timestamp: 'asc' },
                select: {
                    timestamp: true,
                    latitude: true,
                    longitude: true,
                    speed: true,
                    satellites: true
                }
            });

            if (gpsPoints.length === 0) {
                logger.warn(`⚠️ Sesión ${session.sessionNumber} sin puntos GPS`);
                continue;
            }

            // 2. Filtrar puntos GPS válidos (mismos criterios FASE 4)
            const filteredPoints = filterValidGPSPoints(gpsPoints);
            const validPoints = filteredPoints.filter(p => p.valid);

            if (validPoints.length === 0) {
                logger.warn(`⚠️ Sesión ${session.sessionNumber} sin puntos GPS válidos`);
                continue;
            }

            // 3. Calcular tiempo total por GPS
            const firstValidGPS = validPoints[0].timestamp;
            const lastValidGPS = validPoints[validPoints.length - 1].timestamp;
            const totalTimeByGPS = (lastValidGPS.getTime() - firstValidGPS.getTime()) / 1000;

            // 4. Reconstruir tiempos desde GPS
            const reconstructed = reconstructTimesFromGPS(validPoints);

            // 5. Obtener tiempos por segmentos (para comparación diagnóstica)
            const segments = await prisma.operational_state_segments.findMany({
                where: { sessionId: session.id },
                orderBy: { startTime: 'asc' },
                select: {
                    clave: true,
                    startTime: true,
                    endTime: true,
                    durationSeconds: true
                }
            });

            const timesBySegments = {
                totalTimeSeconds: segments.reduce((sum, s) => sum + s.durationSeconds, 0),
                clave0Seconds: segments.filter(s => s.clave === 0).reduce((sum, s) => sum + s.durationSeconds, 0),
                clave1Seconds: segments.filter(s => s.clave === 1).reduce((sum, s) => sum + s.durationSeconds, 0),
                clave2Seconds: segments.filter(s => s.clave === 2).reduce((sum, s) => sum + s.durationSeconds, 0),
                clave3Seconds: segments.filter(s => s.clave === 3).reduce((sum, s) => sum + s.durationSeconds, 0),
                clave5Seconds: segments.filter(s => s.clave === 5).reduce((sum, s) => sum + s.durationSeconds, 0)
            };

            // 6. Calcular diferencias
            const differenceGPSvsSegments = Math.abs(totalTimeByGPS - timesBySegments.totalTimeSeconds);
            const percentageDifference = timesBySegments.totalTimeSeconds > 0
                ? (differenceGPSvsSegments / timesBySegments.totalTimeSeconds) * 100
                : 0;

            const timeNotCoveredBySegments = Math.max(0, totalTimeByGPS - timesBySegments.totalTimeSeconds);
            const percentageNotCovered = totalTimeByGPS > 0
                ? (timeNotCoveredBySegments / totalTimeByGPS) * 100
                : 0;

            // 7. Obtener distancia de FASE 4
            let distanceKm = 0;
            if (fase4Data) {
                const fase4Session = fase4Data.sessions?.find((s: any) => s.sessionId === session.id);
                if (fase4Session) {
                    distanceKm = fase4Session.distanceKm || 0;
                }
            }

            // 8. Detectar problemas
            const issues = {
                distanceButNoDrivingTime: distanceKm > 0 && reconstructed.drivingTimeSeconds === 0,
                impossibleVelocity: distanceKm > 0 && reconstructed.drivingTimeSeconds === 0,
                largeGaps: reconstructed.largeGaps,
                rebotesDetected: reconstructed.rebotesDetected
            };

            // Agregar a sesiones imposibles si aplica
            if (issues.impossibleVelocity) {
                report.patterns.impossibleSessions.push({
                    sessionId: session.id,
                    sessionNumber: session.sessionNumber,
                    vehicleIdentifier: session.Vehicle.identifier,
                    reason: 'SESION_IMPOSIBLE_VELOCIDAD',
                    distanceKm,
                    drivingTimeSeconds: reconstructed.drivingTimeSeconds
                });
            }

            // Agregar sesión al reporte
            const sessionReport = {
                sessionId: session.id,
                sessionNumber: session.sessionNumber,
                vehicleIdentifier: session.Vehicle.identifier,
                startTime: session.startTime,
                endTime: session.endTime,
                timesByGPS: {
                    firstValidGPS,
                    lastValidGPS,
                    totalTimeSeconds: totalTimeByGPS
                },
                timesReconstructed: {
                    drivingTimeSeconds: reconstructed.drivingTimeSeconds,
                    stoppedTimeSeconds: reconstructed.stoppedTimeSeconds,
                    deadTimeSeconds: reconstructed.deadTimeSeconds,
                    percentageDeadTime: totalTimeByGPS > 0
                        ? (reconstructed.deadTimeSeconds / totalTimeByGPS) * 100
                        : 0
                },
                timesBySegments,
                differences: {
                    gpsVsSegments: differenceGPSvsSegments,
                    percentageDifference,
                    timeNotCoveredBySegments,
                    percentageNotCovered
                },
                issues
            };

            report.sessions.push(sessionReport);

            // Actualizar resumen
            report.summary.totalTimeByGPS += totalTimeByGPS;
            report.summary.totalTimeBySegments += timesBySegments.totalTimeSeconds;
            report.summary.totalDrivingTimeReconstructed += reconstructed.drivingTimeSeconds;
            report.summary.totalStoppedTimeReconstructed += reconstructed.stoppedTimeSeconds;
            report.summary.totalDeadTime += reconstructed.deadTimeSeconds;

            // Actualizar patrones por vehículo
            if (!report.patterns.byVehicle[session.Vehicle.identifier]) {
                report.patterns.byVehicle[session.Vehicle.identifier] = {
                    totalTimeGPS: 0,
                    totalTimeSegments: 0,
                    totalDrivingTime: 0,
                    totalDeadTime: 0,
                    sessions: 0
                };
            }
            report.patterns.byVehicle[session.Vehicle.identifier].totalTimeGPS += totalTimeByGPS;
            report.patterns.byVehicle[session.Vehicle.identifier].totalTimeSegments += timesBySegments.totalTimeSeconds;
            report.patterns.byVehicle[session.Vehicle.identifier].totalDrivingTime += reconstructed.drivingTimeSeconds;
            report.patterns.byVehicle[session.Vehicle.identifier].totalDeadTime += reconstructed.deadTimeSeconds;
            report.patterns.byVehicle[session.Vehicle.identifier].sessions++;

        } catch (error: any) {
            logger.error(`❌ Error reconstruyendo tiempos de sesión ${session.id}:`, error);
        }
    }

    logger.info('✅ FASE 6 completada', {
        totalChecked: report.summary.totalChecked,
        totalTimeByGPS: (report.summary.totalTimeByGPS / 3600).toFixed(2) + ' horas',
        totalTimeBySegments: (report.summary.totalTimeBySegments / 3600).toFixed(2) + ' horas',
        totalDrivingTime: (report.summary.totalDrivingTimeReconstructed / 3600).toFixed(2) + ' horas'
    });

    return report;
}

// Ejecutar si se llama directamente
const isMainModule = import.meta.url === `file://${process.argv[1]}` ||
    import.meta.url.endsWith(process.argv[1]?.replace(/\\/g, '/') || '') ||
    process.argv[1]?.includes('fase6-tiempos-validation');

if (isMainModule || process.argv.length > 2) {
    const vehicleIdentifiers = process.argv[2]?.split(',') || ['DOBACK023', 'DOBACK027', 'DOBACK028'];
    const startDateStr = process.argv[3] || '2025-10-01';
    const endDateStr = process.argv[4] || '2025-10-31';
    const fase4ReportPath = process.argv[5];

    const startDate = new Date(startDateStr);
    const endDate = new Date(endDateStr);
    endDate.setHours(23, 59, 59, 999);

    auditFase6Tiempos(vehicleIdentifiers, startDate, endDate, fase4ReportPath)
        .then(report => {
            // Guardar reporte JSON
            const reportDir = join(__dirname, '../../../../docs/AUDITORIA/reportes');
            mkdirSync(reportDir, { recursive: true });

            const reportPath = join(reportDir, `fase6-tiempos-${new Date().toISOString().split('T')[0]}.json`);
            writeFileSync(reportPath, JSON.stringify(report, null, 2), 'utf-8');

            logger.info(`✅ Reporte guardado en: ${reportPath}`);

            // Mostrar resumen
            console.log('\n📊 RESUMEN FASE 6 - TIEMPOS:');
            console.log(`⚠️ NOTA: Esta auditoría reconstruye tiempos desde GPS, NO usa segmentos`);
            console.log(`Total sesiones validadas: ${report.summary.totalChecked}`);
            console.log(`Tiempo total por GPS: ${(report.summary.totalTimeByGPS / 3600).toFixed(2)} horas`);
            console.log(`Tiempo total por segmentos: ${(report.summary.totalTimeBySegments / 3600).toFixed(2)} horas`);
            console.log(`Tiempo conducción reconstruido: ${(report.summary.totalDrivingTimeReconstructed / 3600).toFixed(2)} horas`);
            console.log(`Tiempo muerto: ${(report.summary.totalDeadTime / 3600).toFixed(2)} horas`);

            // Sesiones imposibles
            if (report.patterns.impossibleSessions.length > 0) {
                console.log(`\n⚠️ Sesiones imposibles: ${report.patterns.impossibleSessions.length}`);
                report.patterns.impossibleSessions.slice(0, 10).forEach((s, i) => {
                    console.log(`${i + 1}. Sesión ${s.sessionNumber} (${s.vehicleIdentifier}): ${s.reason}`);
                });
            }

            process.exit(0);
        })
        .catch(error => {
            logger.error('❌ Error en auditoría FASE 6:', error);
            process.exit(1);
        })
        .finally(() => {
            prisma.$disconnect();
        });
}

export { auditFase6Tiempos };
export type { TimeReport };

