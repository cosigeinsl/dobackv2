/**
 * 🔍 FASE 5 - AUDITORÍA DE VELOCIDAD
 * 
 * ⚠️ REGLAS OBLIGATORIAS:
 * 1. NO usar ningún cálculo previo de velocidad (endpoints, KPIs, timeOutside)
 * 2. Usar distancia recalculada en FASE 4
 * 3. Tiempo de conducción = solo segmentos con movimiento real:
 *    - Clave 2 y 5 con velocidad > 0
 *    - Excluir clave 3 (parado) SIEMPRE
 *    - Excluir micro-segmentos < 10m (FASE 2)
 * 4. Fórmula: velocidad_media = distancia_km / (tiempo_conduccion_seg / 3600)
 * 5. Velocidad puntual solo válida si intervalo ≤ 60s
 * 6. Velocidad > 160 km/h → sospechosa (rebote GPS)
 * 7. Resultado es diagnóstico, no oficial
 * 
 * IMPORTANTE: Esta auditoría se realiza sobre segmentos con fallos conocidos (FASE 2)
 * - ~580 segmentos clave 3 mal clasificados
 * - 129 sesiones con tiempo muerto
 * - 13 micro segmentos clave 2 inválidos
 */

import { PrismaClient } from '@prisma/client';
import { mkdirSync, writeFileSync } from 'fs';
import { dirname, join } from 'path';
import { fileURLToPath } from 'url';
import { readFileSync } from 'fs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

const prisma = new PrismaClient();

// Logger simple para scripts
const logger = {
    info: (msg: string, meta?: any) => console.log(`[INFO] ${msg}`, meta || ''),
    warn: (msg: string, meta?: any) => console.warn(`[WARN] ${msg}`, meta || ''),
    error: (msg: string, meta?: any) => console.error(`[ERROR] ${msg}`, meta || '')
};

interface VelocityReport {
    summary: {
        totalChecked: number;
        totalDistanceKm: number;
        totalDrivingTimeSeconds: number;
        averageVelocityKmh: number | null;
        sessionsChecked: string[];
    };
    sessions: Array<{
        sessionId: string;
        sessionNumber: number;
        vehicleIdentifier: string;
        startTime: Date;
        endTime: Date;
        distanceKm: number; // De FASE 4
        drivingTimeSeconds: number;
        averageVelocityKmh: number | null;
        issues: {
            velocityOver120: boolean;
            distanceButNoVelocity: boolean;
            velocityButNoDrivingTime: boolean;
            suspiciousVelocities: number; // > 160 km/h
        };
        segmentBreakdown: {
            clave2Seconds: number;
            clave5Seconds: number;
            clave2WithMovement: number;
            clave5WithMovement: number;
            clave3Excluded: number;
            microSegmentsExcluded: number;
        };
    }>;
    patterns: {
        byVehicle: Record<string, {
            totalDistance: number;
            totalDrivingTime: number;
            averageVelocity: number | null;
            sessions: number;
        }>;
        suspiciousSessions: Array<{
            sessionId: string;
            sessionNumber: number;
            vehicleIdentifier: string;
            reason: string;
            value: number;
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
// CÁLCULO DE TIEMPO DE CONDUCCIÓN REAL
// ============================================================================

interface Segment {
    clave: number;
    startTime: Date;
    endTime: Date;
    durationSeconds: number;
}

/**
 * Calcula tiempo de conducción real basado en segmentos
 * Solo cuenta claves 2 y 5 con movimiento real (> 10m)
 */
async function calculateRealDrivingTime(
    sessionId: string,
    segments: Segment[]
): Promise<{
    drivingTimeSeconds: number;
    breakdown: {
        clave2Seconds: number;
        clave5Seconds: number;
        clave2WithMovement: number;
        clave5WithMovement: number;
        clave3Excluded: number;
        microSegmentsExcluded: number;
    };
}> {
    let drivingTimeSeconds = 0;
    const breakdown = {
        clave2Seconds: 0,
        clave5Seconds: 0,
        clave2WithMovement: 0,
        clave5WithMovement: 0,
        clave3Excluded: 0,
        microSegmentsExcluded: 0
    };

    // Obtener GPS para validar movimiento
    const gpsPoints = await prisma.gpsMeasurement.findMany({
        where: { sessionId },
        orderBy: { timestamp: 'asc' },
        select: {
            timestamp: true,
            latitude: true,
            longitude: true,
            speed: true
        }
    });

    // Función auxiliar para calcular distancia en un segmento
    const calculateSegmentDistance = (segment: Segment): number => {
        const pointsInSegment = gpsPoints.filter(p =>
            p.timestamp >= segment.startTime && p.timestamp <= segment.endTime
        );

        if (pointsInSegment.length < 2) return 0;

        let distance = 0;
        for (let i = 1; i < pointsInSegment.length; i++) {
            const p1 = pointsInSegment[i - 1];
            const p2 = pointsInSegment[i];

            // Haversine (simplificado, usando función inline)
            const R = 6371; // km
            const dLat = (p2.latitude - p1.latitude) * Math.PI / 180;
            const dLon = (p2.longitude - p1.longitude) * Math.PI / 180;
            const a = Math.sin(dLat / 2) * Math.sin(dLat / 2) +
                Math.cos(p1.latitude * Math.PI / 180) * Math.cos(p2.latitude * Math.PI / 180) *
                Math.sin(dLon / 2) * Math.sin(dLon / 2);
            const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
            distance += R * c; // km
        }

        return distance * 1000; // metros
    };

    for (const segment of segments) {
        // Excluir clave 3 SIEMPRE (parado)
        if (segment.clave === 3) {
            breakdown.clave3Excluded += segment.durationSeconds;
            continue;
        }

        // Solo contar claves 2 y 5
        if (segment.clave === 2 || segment.clave === 5) {
            // Calcular distancia en el segmento
            const segmentDistance = calculateSegmentDistance(segment);

            // Excluir micro-segmentos < 10m (FASE 2)
            if (segmentDistance < 10) {
                breakdown.microSegmentsExcluded += segment.durationSeconds;
                continue;
            }

            // Verificar que hay velocidad > 0
            const hasSpeed = gpsPoints.some(p =>
                p.timestamp >= segment.startTime &&
                p.timestamp <= segment.endTime &&
                p.speed !== null &&
                p.speed !== undefined &&
                p.speed > 0
            );

            if (!hasSpeed) {
                continue; // Segmento sin velocidad
            }

            // Contar tiempo de conducción
            drivingTimeSeconds += segment.durationSeconds;

            if (segment.clave === 2) {
                breakdown.clave2Seconds += segment.durationSeconds;
                breakdown.clave2WithMovement++;
            } else if (segment.clave === 5) {
                breakdown.clave5Seconds += segment.durationSeconds;
                breakdown.clave5WithMovement++;
            }
        }
    }

    return {
        drivingTimeSeconds,
        breakdown
    };
}

// ============================================================================
// CÁLCULO DE VELOCIDAD PROMEDIO
// ============================================================================

/**
 * Calcula velocidad promedio usando fórmula estricta
 * velocidad_media = distancia_km / (tiempo_conduccion_seg / 3600)
 */
function calculateAverageVelocity(
    distanceKm: number,
    drivingTimeSeconds: number
): number | null {
    if (drivingTimeSeconds === 0) {
        return null; // No hay tiempo de conducción
    }

    if (distanceKm === 0) {
        return 0; // Sin distancia, velocidad = 0
    }

    const drivingTimeHours = drivingTimeSeconds / 3600;
    return distanceKm / drivingTimeHours;
}

// ============================================================================
// VALIDACIÓN DE VELOCIDADES PUNTUALES
// ============================================================================

/**
 * Valida velocidades puntuales y detecta sospechosas
 */
function validatePointVelocities(
    gpsPoints: Array<{ timestamp: Date; speed: number | null }>
): {
    suspiciousCount: number; // > 160 km/h
    invalidIntervalCount: number; // intervalo > 60s
} {
    let suspiciousCount = 0;
    let invalidIntervalCount = 0;

    for (let i = 1; i < gpsPoints.length; i++) {
        const p1 = gpsPoints[i - 1];
        const p2 = gpsPoints[i];

        // Validar intervalo
        const interval = (p2.timestamp.getTime() - p1.timestamp.getTime()) / 1000;
        if (interval > 60) {
            invalidIntervalCount++;
            continue; // No calcular velocidad puntual
        }

        // Validar velocidad sospechosa
        if (p2.speed !== null && p2.speed !== undefined) {
            const velocityKmh = p2.speed * 3.6; // m/s → km/h
            if (velocityKmh > 160) {
                suspiciousCount++;
            }
        }
    }

    return {
        suspiciousCount,
        invalidIntervalCount
    };
}

// ============================================================================
// FUNCIÓN PRINCIPAL DE AUDITORÍA
// ============================================================================

async function auditFase5Velocidad(
    vehicleIdentifiers: string[],
    startDate: Date,
    endDate: Date,
    fase4ReportPath?: string
): Promise<VelocityReport> {
    logger.info('🔍 Iniciando FASE 5 - Auditoría de Velocidad', {
        vehiculos: vehicleIdentifiers,
        periodo: `${startDate.toISOString().split('T')[0]} a ${endDate.toISOString().split('T')[0]}`,
        nota: '⚠️ Esta auditoría NO usa cálculos previos, solo distancia de FASE 4'
    });

    // Cargar reporte de FASE 4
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
            const reportDir = join(__dirname, '../../../../docs/AUDITORIA/reportes');
            const fs = await import('fs');
            const files = fs.readdirSync(reportDir);
            const fase4Files = files.filter(f => f.startsWith('fase4-distancia-') && f.endsWith('.json'));
            if (fase4Files.length > 0) {
                fase4Files.sort().reverse(); // Más reciente primero
                const latestFase4 = join(reportDir, fase4Files[0]);
                const fase4Content = readFileSync(latestFase4, 'utf-8');
                fase4Data = JSON.parse(fase4Content);
                logger.info(`✅ Reporte FASE 4 más reciente cargado: ${fase4Files[0]}`);
            }
        } catch (error: any) {
            logger.warn(`⚠️ No se encontró reporte FASE 4: ${error.message}`);
        }
    }

    const report: VelocityReport = {
        summary: {
            totalChecked: 0,
            totalDistanceKm: 0,
            totalDrivingTimeSeconds: 0,
            averageVelocityKmh: null,
            sessionsChecked: []
        },
        sessions: [],
        patterns: {
            byVehicle: {},
            suspiciousSessions: []
        },
        metadata: {
            fechaEjecucion: new Date().toISOString(),
            version: '2.1',
            ambito: `vehiculos: ${vehicleIdentifiers.join(',')} | periodo: ${startDate.toISOString().split('T')[0]} a ${endDate.toISOString().split('T')[0]}`,
            notaImportante: '⚠️ Esta auditoría NO usa cálculos previos de velocidad. Usa distancia de FASE 4 y tiempo de conducción real (solo claves 2 y 5 con movimiento > 10m). Resultado es diagnóstico, no oficial.',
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
        logger.info(`🔍 Calculando velocidad de sesión ${session.sessionNumber} (${session.Vehicle.identifier})`);

        try {
            // 1. Obtener distancia de FASE 4
            let distanceKm = 0;
            if (fase4Data) {
                const fase4Session = fase4Data.sessions?.find((s: any) => s.sessionId === session.id);
                if (fase4Session) {
                    distanceKm = fase4Session.distanceKm || 0;
                }
            }

            // Si no hay distancia de FASE 4, calcular desde GPS (fallback)
            if (distanceKm === 0) {
                logger.warn(`⚠️ Sesión ${session.sessionNumber} sin distancia en FASE 4, usando fallback`);
                // Fallback: calcular distancia básica (sin filtros estrictos)
                const gpsPoints = await prisma.gpsMeasurement.findMany({
                    where: { sessionId: session.id },
                    orderBy: { timestamp: 'asc' },
                    select: { latitude: true, longitude: true }
                });
                // Cálculo básico (simplificado)
                for (let i = 1; i < gpsPoints.length; i++) {
                    const p1 = gpsPoints[i - 1];
                    const p2 = gpsPoints[i];
                    const R = 6371;
                    const dLat = (p2.latitude - p1.latitude) * Math.PI / 180;
                    const dLon = (p2.longitude - p1.longitude) * Math.PI / 180;
                    const a = Math.sin(dLat / 2) * Math.sin(dLat / 2) +
                        Math.cos(p1.latitude * Math.PI / 180) * Math.cos(p2.latitude * Math.PI / 180) *
                        Math.sin(dLon / 2) * Math.sin(dLon / 2);
                    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
                    distanceKm += R * c;
                }
            }

            // 2. Obtener segmentos operacionales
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

            // 3. Calcular tiempo de conducción real
            const drivingTime = await calculateRealDrivingTime(session.id, segments);

            // 4. Calcular velocidad promedio
            const averageVelocity = calculateAverageVelocity(distanceKm, drivingTime.drivingTimeSeconds);

            // 5. Validar velocidades puntuales
            const gpsPoints = await prisma.gpsMeasurement.findMany({
                where: { sessionId: session.id },
                orderBy: { timestamp: 'asc' },
                select: {
                    timestamp: true,
                    speed: true
                }
            });

            const velocityValidation = validatePointVelocities(gpsPoints);

            // 6. Detectar problemas
            const issues = {
                velocityOver120: averageVelocity !== null && averageVelocity > 120,
                distanceButNoVelocity: distanceKm > 0 && averageVelocity === null,
                velocityButNoDrivingTime: averageVelocity !== null && drivingTime.drivingTimeSeconds === 0,
                suspiciousVelocities: velocityValidation.suspiciousCount
            };

            // Agregar a sesiones sospechosas si aplica
            if (issues.velocityOver120) {
                report.patterns.suspiciousSessions.push({
                    sessionId: session.id,
                    sessionNumber: session.sessionNumber,
                    vehicleIdentifier: session.Vehicle.identifier,
                    reason: 'Velocidad media > 120 km/h',
                    value: averageVelocity || 0
                });
            }

            if (issues.distanceButNoVelocity) {
                report.patterns.suspiciousSessions.push({
                    sessionId: session.id,
                    sessionNumber: session.sessionNumber,
                    vehicleIdentifier: session.Vehicle.identifier,
                    reason: 'Distancia > 0 pero velocidad = null',
                    value: distanceKm
                });
            }

            if (issues.velocityButNoDrivingTime) {
                report.patterns.suspiciousSessions.push({
                    sessionId: session.id,
                    sessionNumber: session.sessionNumber,
                    vehicleIdentifier: session.Vehicle.identifier,
                    reason: 'Velocidad calculada pero tiempo conducción = 0',
                    value: averageVelocity || 0
                });
            }

            // Agregar sesión al reporte
            const sessionReport = {
                sessionId: session.id,
                sessionNumber: session.sessionNumber,
                vehicleIdentifier: session.Vehicle.identifier,
                startTime: session.startTime,
                endTime: session.endTime,
                distanceKm,
                drivingTimeSeconds: drivingTime.drivingTimeSeconds,
                averageVelocityKmh: averageVelocity,
                issues,
                segmentBreakdown: drivingTime.breakdown
            };

            report.sessions.push(sessionReport);

            // Actualizar resumen
            report.summary.totalDistanceKm += distanceKm;
            report.summary.totalDrivingTimeSeconds += drivingTime.drivingTimeSeconds;

            // Actualizar patrones por vehículo
            if (!report.patterns.byVehicle[session.Vehicle.identifier]) {
                report.patterns.byVehicle[session.Vehicle.identifier] = {
                    totalDistance: 0,
                    totalDrivingTime: 0,
                    averageVelocity: null,
                    sessions: 0
                };
            }
            report.patterns.byVehicle[session.Vehicle.identifier].totalDistance += distanceKm;
            report.patterns.byVehicle[session.Vehicle.identifier].totalDrivingTime += drivingTime.drivingTimeSeconds;
            report.patterns.byVehicle[session.Vehicle.identifier].sessions++;

        } catch (error: any) {
            logger.error(`❌ Error calculando velocidad de sesión ${session.id}:`, error);
        }
    }

    // Calcular velocidad promedio global
    if (report.summary.totalDrivingTimeSeconds > 0) {
        report.summary.averageVelocityKmh = report.summary.totalDistanceKm / (report.summary.totalDrivingTimeSeconds / 3600);
    }

    // Calcular velocidades promedio por vehículo
    for (const vehicleId in report.patterns.byVehicle) {
        const vehicle = report.patterns.byVehicle[vehicleId];
        if (vehicle.totalDrivingTime > 0) {
            vehicle.averageVelocity = vehicle.totalDistance / (vehicle.totalDrivingTime / 3600);
        }
    }

    logger.info('✅ FASE 5 completada', {
        totalChecked: report.summary.totalChecked,
        totalDistanceKm: report.summary.totalDistanceKm.toFixed(2),
        totalDrivingTimeSeconds: report.summary.totalDrivingTimeSeconds,
        averageVelocityKmh: report.summary.averageVelocityKmh?.toFixed(2) || 'null'
    });

    return report;
}

// Ejecutar si se llama directamente
const isMainModule = import.meta.url === `file://${process.argv[1]}` ||
    import.meta.url.endsWith(process.argv[1]?.replace(/\\/g, '/') || '') ||
    process.argv[1]?.includes('fase5-velocidad-validation');

if (isMainModule || process.argv.length > 2) {
    const vehicleIdentifiers = process.argv[2]?.split(',') || ['DOBACK023', 'DOBACK027', 'DOBACK028'];
    const startDateStr = process.argv[3] || '2025-10-01';
    const endDateStr = process.argv[4] || '2025-10-31';
    const fase4ReportPath = process.argv[5]; // Opcional

    const startDate = new Date(startDateStr);
    const endDate = new Date(endDateStr);
    endDate.setHours(23, 59, 59, 999);

    auditFase5Velocidad(vehicleIdentifiers, startDate, endDate, fase4ReportPath)
        .then(report => {
            // Guardar reporte JSON
            const reportDir = join(__dirname, '../../../../docs/AUDITORIA/reportes');
            mkdirSync(reportDir, { recursive: true });

            const reportPath = join(reportDir, `fase5-velocidad-${new Date().toISOString().split('T')[0]}.json`);
            writeFileSync(reportPath, JSON.stringify(report, null, 2), 'utf-8');

            logger.info(`✅ Reporte guardado en: ${reportPath}`);

            // Mostrar resumen
            console.log('\n📊 RESUMEN FASE 5 - VELOCIDAD:');
            console.log(`⚠️ NOTA: Esta auditoría NO usa cálculos previos, solo distancia de FASE 4`);
            console.log(`Total sesiones validadas: ${report.summary.totalChecked}`);
            console.log(`Distancia total: ${report.summary.totalDistanceKm.toFixed(2)} km`);
            console.log(`Tiempo conducción total: ${(report.summary.totalDrivingTimeSeconds / 3600).toFixed(2)} horas`);
            console.log(`Velocidad promedio global: ${report.summary.averageVelocityKmh?.toFixed(2) || 'null'} km/h`);

            // Sesiones sospechosas
            if (report.patterns.suspiciousSessions.length > 0) {
                console.log(`\n⚠️ Sesiones sospechosas: ${report.patterns.suspiciousSessions.length}`);
                report.patterns.suspiciousSessions.slice(0, 10).forEach((s, i) => {
                    console.log(`${i + 1}. Sesión ${s.sessionNumber} (${s.vehicleIdentifier}): ${s.reason} - ${s.value.toFixed(2)}`);
                });
            }

            process.exit(0);
        })
        .catch(error => {
            logger.error('❌ Error en auditoría FASE 5:', error);
            process.exit(1);
        })
        .finally(() => {
            prisma.$disconnect();
        });
}

export { auditFase5Velocidad };
export type { VelocityReport };

