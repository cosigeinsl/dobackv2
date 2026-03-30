/**
 * 🔍 ANÁLISIS CRÍTICO DE DATOS
 * 
 * Analiza los datos de forma crítica, verificando que sean razonables
 * y comparando con valores esperados.
 * 
 * Ejecutar: npx ts-node --esm backend/src/scripts/auditoria/analisis-critico-datos.ts [vehicleId?]
 */

import { PrismaClient } from '@prisma/client';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';
import * as fs from 'fs';
import { logger } from '../../utils/logger';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

const prisma = new PrismaClient();

interface CriticalIssue {
    severity: 'CRITICAL' | 'WARNING' | 'INFO';
    category: string;
    description: string;
    data: Record<string, unknown>;
    expected?: string;
    actual?: string;
}

class CriticalDataAnalyzer {
    private issues: CriticalIssue[] = [];

    /**
     * Analiza distancia de forma crítica
     */
    async analyzeDistance(organizationId: string, vehicleId?: string) {
        logger.info('\n🔍 ANÁLISIS CRÍTICO: DISTANCIA');
        logger.info('='.repeat(80));

        try {
            const whereClause: { organizationId: string; vehicleId?: string } = { organizationId };
            if (vehicleId) {
                whereClause.vehicleId = vehicleId;
            }

            const sessions = await prisma.session.findMany({
                where: whereClause,
                select: { 
                    id: true, 
                    vehicleId: true,
                    startTime: true, 
                    endTime: true,
                    matcheddistance: true
                },
                orderBy: { startTime: 'desc' },
                take: 20
            });

            logger.info(`\n📊 Analizando ${sessions.length} sesiones...`);

            for (const session of sessions) {
                // Obtener GPS con TODOS los campos necesarios
                const gpsPoints = await prisma.gpsMeasurement.findMany({
                    where: { sessionId: session.id },
                    orderBy: [
                        { sessionId: 'asc' },
                        { timestamp: 'asc' }
                    ],
                    select: {
                        sessionId: true,
                        timestamp: true,
                        latitude: true,
                        longitude: true,
                        satellites: true,
                        speed: true
                    }
                });

                if (gpsPoints.length === 0) {
                    continue;
                }

                // Aplicar MISMOS filtros que el endpoint real
                const MADRID_LAT_MIN = 40.15;
                const MADRID_LAT_MAX = 40.80;
                const MADRID_LON_MIN = -4.10;
                const MADRID_LON_MAX = -3.30;
                const MAX_JUMP_KM = 10;
                const MAX_POINT_GAP_SECONDS = 90;

                let validPoints = 0;
                let invalidPoints = 0;
                let pointsOutsideMadrid = 0;
                let pointsWithLowSatellites = 0;
                let jumpsDetected = 0;
                let totalDistance = 0;
                let distanceWithJumps = 0;

                let previousPoint: typeof gpsPoints[number] | null = null;

                for (const point of gpsPoints) {
                    // Validar coordenadas
                    const coordsValid = 
                        point.latitude >= MADRID_LAT_MIN && 
                        point.latitude <= MADRID_LAT_MAX &&
                        point.longitude >= MADRID_LON_MIN && 
                        point.longitude <= MADRID_LON_MAX &&
                        point.latitude !== 0 && 
                        point.longitude !== 0;

                    if (!coordsValid) {
                        invalidPoints++;
                        if (point.latitude < MADRID_LAT_MIN || point.latitude > MADRID_LAT_MAX ||
                            point.longitude < MADRID_LON_MIN || point.longitude > MADRID_LON_MAX) {
                            pointsOutsideMadrid++;
                        }
                        continue;
                    }

                    // Validar satélites
                    const satellitesCount = typeof point.satellites === 'number' ? point.satellites : null;
                    const satellitesValid = satellitesCount === null || satellitesCount >= 4;

                    if (!satellitesValid) {
                        pointsWithLowSatellites++;
                        continue;
                    }

                    validPoints++;

                    // Calcular distancia
                    if (previousPoint && previousPoint.sessionId === point.sessionId) {
                        const deltaSeconds = Math.min(
                            MAX_POINT_GAP_SECONDS,
                            Math.max(0, Math.floor((point.timestamp.getTime() - previousPoint.timestamp.getTime()) / 1000))
                        );

                        if (deltaSeconds > 0) {
                            const segmentKm = this.haversine(
                                previousPoint.latitude,
                                previousPoint.longitude,
                                point.latitude,
                                point.longitude
                            );

                            distanceWithJumps += segmentKm;

                            if (segmentKm > MAX_JUMP_KM) {
                                jumpsDetected++;
                            } else {
                                totalDistance += segmentKm;
                            }
                        }
                    }

                    previousPoint = point;
                }

                // Calcular duración de sesión
                const sessionDuration = session.endTime 
                    ? (session.endTime.getTime() - session.startTime.getTime()) / 1000 / 3600 // horas
                    : 0;

                // Calcular velocidad promedio
                const avgSpeed = sessionDuration > 0 ? totalDistance / sessionDuration : 0;

                // Validaciones críticas
                if (totalDistance > 100) {
                    this.issues.push({
                        severity: 'CRITICAL',
                        category: 'Distancia',
                        description: `Sesión ${session.id.substring(0, 8)} tiene distancia irreal: ${totalDistance.toFixed(2)} km`,
                        data: {
                            sessionId: session.id,
                            totalDistance: totalDistance.toFixed(2),
                            sessionDuration: sessionDuration.toFixed(2),
                            avgSpeed: avgSpeed.toFixed(2),
                            validPoints,
                            invalidPoints,
                            jumpsDetected
                        },
                        expected: '< 100 km por sesión',
                        actual: `${totalDistance.toFixed(2)} km`
                    });
                }

                if (avgSpeed > 120) {
                    this.issues.push({
                        severity: 'WARNING',
                        category: 'Velocidad',
                        description: `Velocidad promedio irreal: ${avgSpeed.toFixed(2)} km/h`,
                        data: {
                            sessionId: session.id,
                            totalDistance: totalDistance.toFixed(2),
                            avgSpeed: avgSpeed.toFixed(2)
                        },
                        expected: '< 100 km/h promedio',
                        actual: `${avgSpeed.toFixed(2)} km/h`
                    });
                }

                if (pointsOutsideMadrid > gpsPoints.length * 0.5) {
                    this.issues.push({
                        severity: 'WARNING',
                        category: 'Filtro GPS',
                        description: `Más del 50% de puntos fuera de Madrid`,
                        data: {
                            sessionId: session.id,
                            totalPoints: gpsPoints.length,
                            pointsOutsideMadrid,
                            percentage: ((pointsOutsideMadrid / gpsPoints.length) * 100).toFixed(1) + '%'
                        }
                    });
                }

                if (jumpsDetected > 0) {
                    this.issues.push({
                        severity: 'WARNING',
                        category: 'Saltos GPS',
                        description: `${jumpsDetected} saltos GPS detectados (>100 km)`,
                        data: {
                            sessionId: session.id,
                            jumpsDetected,
                            distanceWithJumps: distanceWithJumps.toFixed(2),
                            distanceWithoutJumps: totalDistance.toFixed(2)
                        }
                    });
                }

                // Mostrar resumen de sesión
                logger.info(`\n📋 Sesión ${session.id.substring(0, 8)}:`);
                logger.info(`   GPS totales: ${gpsPoints.length}`);
                logger.info(`   GPS válidos (Madrid): ${validPoints}`);
                logger.info(`   GPS inválidos: ${invalidPoints} (${pointsOutsideMadrid} fuera Madrid)`);
                logger.info(`   Distancia (sin saltos): ${totalDistance.toFixed(2)} km`);
                logger.info(`   Distancia (con saltos): ${distanceWithJumps.toFixed(2)} km`);
                logger.info(`   Saltos detectados: ${jumpsDetected}`);
                logger.info(`   Duración: ${sessionDuration.toFixed(2)} horas`);
                logger.info(`   Velocidad promedio: ${avgSpeed.toFixed(2)} km/h`);
                logger.info(`   matchedDistance: ${session.matcheddistance ? (session.matcheddistance / 1000).toFixed(2) + ' km' : 'N/A'}`);
            }

        } catch (error: unknown) {
            const message = error instanceof Error ? error.message : String(error);
            logger.error('❌ Error analizando distancia:', error);
            this.issues.push({
                severity: 'CRITICAL',
                category: 'Error',
                description: `Error analizando distancia: ${message}`,
                data: { error: message }
            });
        }
    }

    /**
     * Analiza eventos de forma crítica
     */
    async analyzeEvents(organizationId: string, vehicleId?: string) {
        logger.info('\n🔍 ANÁLISIS CRÍTICO: EVENTOS');
        logger.info('='.repeat(80));

        try {
            const whereClause: { Session: { organizationId: string; vehicleId?: string } } = {
                Session: { organizationId }
            };
            if (vehicleId) {
                whereClause.Session = { ...whereClause.Session, vehicleId };
            }

            const events = await prisma.stability_events.findMany({
                where: whereClause,
                select: {
                    id: true,
                    session_id: true,
                    timestamp: true,
                    severity: true,
                    type: true,
                    details: true
                },
                orderBy: { timestamp: 'desc' },
                take: 100
            });

            logger.info(`\n📊 Analizando ${events.length} eventos...`);

            let eventsWithoutSeverity = 0;
            let eventsWithInvalidSI = 0;
            let eventsWithMismatch = 0;

            for (const event of events) {
                const severity = (event.severity || '').toString().toUpperCase();
                const details = event.details as Record<string, unknown>;
                const si = details?.valores?.si ?? details?.si ?? details?.SI ?? null;

                if (!severity || severity === 'NULL' || severity === '') {
                    eventsWithoutSeverity++;
                }

                if (si !== null) {
                    const normalizedSi = this.normalizeSI(si);
                    let expectedSeverity = '';
                    if (normalizedSi < 0.20) expectedSeverity = 'GRAVE';
                    else if (normalizedSi >= 0.20 && normalizedSi < 0.35) expectedSeverity = 'MODERADA';
                    else if (normalizedSi >= 0.35 && normalizedSi < 0.50) expectedSeverity = 'LEVE';

                    if (expectedSeverity && severity !== expectedSeverity && severity !== expectedSeverity.charAt(0)) {
                        eventsWithMismatch++;
                    }

                    if (normalizedSi < 0 || normalizedSi > 1) {
                        eventsWithInvalidSI++;
                    }
                }
            }

            if (eventsWithoutSeverity > 0) {
                this.issues.push({
                    severity: 'WARNING',
                    category: 'Eventos',
                    description: `${eventsWithoutSeverity} eventos sin campo severity`,
                    data: { eventsWithoutSeverity, totalEvents: events.length }
                });
            }

            if (eventsWithMismatch > 0) {
                this.issues.push({
                    severity: 'WARNING',
                    category: 'Eventos',
                    description: `${eventsWithMismatch} eventos con severity que no coincide con SI`,
                    data: { eventsWithMismatch, totalEvents: events.length }
                });
            }

            logger.info(`   Eventos sin severity: ${eventsWithoutSeverity}`);
            logger.info(`   Eventos con SI inválido: ${eventsWithInvalidSI}`);
            logger.info(`   Eventos con mismatch: ${eventsWithMismatch}`);

        } catch (error: unknown) {
            logger.error('❌ Error analizando eventos:', error);
        }
    }

    /**
     * Analiza segmentos de forma crítica
     */
    async analyzeSegments(organizationId: string, vehicleId?: string) {
        logger.info('\n🔍 ANÁLISIS CRÍTICO: SEGMENTOS');
        logger.info('='.repeat(80));

        try {
            const sessions = await prisma.session.findMany({
                where: { organizationId, ...(vehicleId ? { vehicleId } : {}) },
                select: { id: true }
            });

            const sessionIds = sessions.map(s => s.id);

            const segments = await prisma.$queryRaw<Array<{
                sessionId: string;
                clave: number;
                durationSeconds: number;
                startTime: Date;
                endTime: Date;
            }>>`
                SELECT "sessionId", clave, "durationSeconds", "startTime", "endTime"
                FROM operational_state_segments
                WHERE "sessionId" = ANY(${sessionIds}::text[])
                ORDER BY "sessionId", "startTime"
            `;

            logger.info(`\n📊 Analizando ${segments.length} segmentos...`);

            let invalidDurations = 0;
            let overlappingSegments = 0;
            let segmentsByClave: Record<number, number> = {};

            for (let i = 0; i < segments.length; i++) {
                const seg = segments[i];
                const duration = Number(seg.durationSeconds);
                const clave = Number(seg.clave);

                segmentsByClave[clave] = (segmentsByClave[clave] || 0) + 1;

                if (duration < 0 || duration > 86400) { // Más de 24 horas
                    invalidDurations++;
                }

                // Verificar solapamientos
                if (i > 0) {
                    const prev = segments[i - 1];
                    if (prev.sessionId === seg.sessionId) {
                        const prevEnd = prev.endTime.getTime();
                        const currStart = seg.startTime.getTime();
                        if (currStart < prevEnd) {
                            overlappingSegments++;
                        }
                    }
                }
            }

            if (invalidDurations > 0) {
                this.issues.push({
                    severity: 'WARNING',
                    category: 'Segmentos',
                    description: `${invalidDurations} segmentos con duración inválida`,
                    data: { invalidDurations, totalSegments: segments.length }
                });
            }

            if (overlappingSegments > 0) {
                this.issues.push({
                    severity: 'WARNING',
                    category: 'Segmentos',
                    description: `${overlappingSegments} segmentos solapados`,
                    data: { overlappingSegments, totalSegments: segments.length }
                });
            }

            logger.info(`   Segmentos por clave:`, segmentsByClave);
            logger.info(`   Duraciones inválidas: ${invalidDurations}`);
            logger.info(`   Segmentos solapados: ${overlappingSegments}`);

        } catch (error: unknown) {
            logger.error('❌ Error analizando segmentos:', error);
        }
    }

    /**
     * Genera reporte final
     */
    generateReport() {
        logger.info('\n' + '='.repeat(80));
        logger.info('📊 REPORTE CRÍTICO');
        logger.info('='.repeat(80));

        const critical = this.issues.filter(i => i.severity === 'CRITICAL');
        const warnings = this.issues.filter(i => i.severity === 'WARNING');
        const info = this.issues.filter(i => i.severity === 'INFO');

        logger.info(`\n❌ CRÍTICOS: ${critical.length}`);
        critical.forEach((issue, i) => {
            logger.info(`\n  ${i + 1}. ${issue.category}: ${issue.description}`);
            if (issue.expected) {
                logger.info(`     Esperado: ${issue.expected}`);
                logger.info(`     Actual: ${issue.actual}`);
            }
            logger.info(`     Datos:`, JSON.stringify(issue.data, null, 2));
        });

        logger.info(`\n⚠️  ADVERTENCIAS: ${warnings.length}`);
        warnings.forEach((issue, i) => {
            logger.info(`\n  ${i + 1}. ${issue.category}: ${issue.description}`);
            logger.info(`     Datos:`, JSON.stringify(issue.data, null, 2));
        });

        // Guardar reporte
        const reportDir = join(__dirname, '../../../../docs/AUDITORIA');
        if (!fs.existsSync(reportDir)) {
            fs.mkdirSync(reportDir, { recursive: true });
        }
        const reportPath = join(reportDir, 'ANALISIS_CRITICO_DATOS.json');
        fs.writeFileSync(reportPath, JSON.stringify({
            timestamp: new Date().toISOString(),
            issues: this.issues,
            summary: {
                critical: critical.length,
                warnings: warnings.length,
                info: info.length
            }
        }, null, 2));

        logger.info(`\n📄 Reporte guardado en: ${reportPath}`);
    }

    /**
     * Haversine
     */
    private haversine(lat1: number, lon1: number, lat2: number, lon2: number): number {
        const R = 6371;
        const dLat = (lat2 - lat1) * Math.PI / 180;
        const dLon = (lon2 - lon1) * Math.PI / 180;
        const a = 
            Math.sin(dLat / 2) * Math.sin(dLat / 2) +
            Math.cos(lat1 * Math.PI / 180) * 
            Math.cos(lat2 * Math.PI / 180) *
            Math.sin(dLon / 2) * Math.sin(dLon / 2);
        const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
        return R * c;
    }

    /**
     * Normaliza SI
     */
    private normalizeSI(rawSi: unknown): number {
        if (rawSi === null || rawSi === undefined) return 0;
        const value = Number(rawSi);
        if (!Number.isFinite(value)) return 0;
        if (value > 1 && value <= 100) return value / 100;
        if (value > 0 && value <= 1) return value;
        return 0;
    }

    /**
     * Ejecuta análisis completo
     */
    async runFullAnalysis(organizationId: string, vehicleId?: string) {
        logger.info('🔍 ANÁLISIS CRÍTICO DE DATOS');
        logger.info(`Organización: ${organizationId}`);
        if (vehicleId) {
            logger.info(`Vehículo: ${vehicleId}`);
        }
        logger.info('='.repeat(80));

        await this.analyzeDistance(organizationId, vehicleId);
        await this.analyzeEvents(organizationId, vehicleId);
        await this.analyzeSegments(organizationId, vehicleId);

        this.generateReport();
    }
}

// Ejecutar
async function main() {
    const analyzer = new CriticalDataAnalyzer();

    const user = await prisma.user.findFirst({
        select: { organizationId: true }
    });

    const organizationId = user?.organizationId || process.env.DEFAULT_ORG_ID || 'default-org';
    const vehicleId = process.argv[2];

    await analyzer.runFullAnalysis(organizationId, vehicleId);

    await prisma.$disconnect();
}

const isMainModule = import.meta.url === `file://${process.argv[1]}` || 
                     process.argv[1]?.endsWith('analisis-critico-datos.ts');

if (isMainModule) {
    main().catch((err) => logger.error(err));
}

export { CriticalDataAnalyzer };

