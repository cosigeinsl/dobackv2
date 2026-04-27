/**
 * 🔍 ANÁLISIS CRÍTICO KPI POR KPI
 * 
 * Analiza cada KPI individualmente comparando con datos del frontend
 * y verificando que sean razonables.
 * 
 * Ejecutar: npx ts-node --esm backend/src/scripts/auditoria/analisis-kpi-por-kpi.ts [vehicleId] [from] [to]
 */

import { PrismaClient } from '@prisma/client';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';
import * as fs from 'fs';
import { logger } from '../../utils/logger';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

const prisma = new PrismaClient();

interface KPIAnalysis {
    kpi: string;
    frontendValue: any;
    backendValue: any;
    status: 'OK' | 'WARNING' | 'ERROR';
    discrepancy: string;
    details: any;
}

class KPIPerKPIAnalyzer {
    private issues: KPIAnalysis[] = [];

    /**
     * Analiza distancia
     */
    async analyzeDistance(organizationId: string, vehicleId: string, from: Date, to: Date) {
        logger.info('\n📏 ANÁLISIS: DISTANCIA');
        logger.info('='.repeat(80));

        try {
            // Obtener sesiones
            const sessions = await prisma.session.findMany({
                where: {
                    organizationId,
                    vehicleId,
                    startTime: { gte: from, lte: to }
                },
                select: { id: true, startTime: true, endTime: true, matcheddistance: true }
            });

            logger.info(`Sesiones encontradas: ${sessions.length}`);

            const sessionIds = sessions.map(s => s.id);

            // Calcular distancia con MISMOS filtros que el endpoint
            const MADRID_LAT_MIN = 40.15;
            const MADRID_LAT_MAX = 40.80;
            const MADRID_LON_MIN = -4.10;
            const MADRID_LON_MAX = -3.30;
            const MAX_JUMP_KM = 10;
            const MAX_POINT_GAP_SECONDS = 90;

            const gpsPoints = await prisma.gpsMeasurement.findMany({
                where: { sessionId: { in: sessionIds } },
                orderBy: [
                    { sessionId: 'asc' },
                    { timestamp: 'asc' }
                ],
                select: {
                    sessionId: true,
                    timestamp: true,
                    latitude: true,
                    longitude: true,
                    satellites: true
                }
            });

            logger.info(`Puntos GPS totales: ${gpsPoints.length}`);

            let distance = 0;
            let validPoints = 0;
            let invalidPoints = 0;
            let jumpsFiltered = 0;

            let previousPoint: typeof gpsPoints[number] | null = null;

            for (const point of gpsPoints) {
                // Validar coordenadas (Madrid)
                const coordsValid = 
                    point.latitude >= MADRID_LAT_MIN && 
                    point.latitude <= MADRID_LAT_MAX &&
                    point.longitude >= MADRID_LON_MIN && 
                    point.longitude <= MADRID_LON_MAX &&
                    point.latitude !== 0 && 
                    point.longitude !== 0;

                if (!coordsValid) {
                    invalidPoints++;
                    continue;
                }

                // Validar satélites
                const satellitesCount = typeof point.satellites === 'number' ? point.satellites : null;
                const satellitesValid = satellitesCount === null || satellitesCount >= 4;

                if (!satellitesValid) {
                    invalidPoints++;
                    continue;
                }

                validPoints++;

                // Calcular distancia solo dentro de la misma sesión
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

                        if (segmentKm > MAX_JUMP_KM) {
                            jumpsFiltered++;
                        } else {
                            distance += segmentKm;
                        }
                    }
                }

                previousPoint = point;
            }

            // Verificar matchedDistance
            const totalMatchedDistance = sessions.reduce((sum, s) => sum + (s.matcheddistance || 0), 0) / 1000;

            logger.info(`\n📊 RESULTADOS:`);
            logger.info(`   Distancia calculada (GPS): ${distance.toFixed(2)} km`);
            logger.info(`   matchedDistance (BD): ${totalMatchedDistance.toFixed(2)} km`);
            logger.info(`   Puntos GPS válidos: ${validPoints}`);
            logger.info(`   Puntos GPS inválidos: ${invalidPoints}`);
            logger.info(`   Saltos filtrados: ${jumpsFiltered}`);

            // Validación crítica
            const avgDistancePerSession = sessions.length > 0 ? distance / sessions.length : 0;
            if (avgDistancePerSession > 100) {
                this.issues.push({
                    kpi: 'Distancia',
                    frontendValue: '3,181.2 km',
                    backendValue: `${distance.toFixed(2)} km`,
                    status: 'ERROR',
                    discrepancy: `Distancia promedio por sesión irreal: ${avgDistancePerSession.toFixed(2)} km/sesión (esperado < 100 km/sesión)`,
                    details: {
                        totalDistance: distance.toFixed(2),
                        avgPerSession: avgDistancePerSession.toFixed(2),
                        sessions: sessions.length
                    }
                });
            }

            // Comparar con frontend
            const frontendDistance = 3181.2;
            const diffPercent = Math.abs(distance - frontendDistance) / frontendDistance * 100;
            if (diffPercent > 5) {
                this.issues.push({
                    kpi: 'Distancia',
                    frontendValue: `${frontendDistance} km`,
                    backendValue: `${distance.toFixed(2)} km`,
                    status: 'WARNING',
                    discrepancy: `Diferencia significativa: Frontend ${frontendDistance} km vs Backend ${distance.toFixed(2)} km (${diffPercent.toFixed(1)}% diferencia)`,
                    details: {
                        frontend: frontendDistance,
                        backend: distance.toFixed(2),
                        difference: Math.abs(distance - frontendDistance).toFixed(2),
                        diffPercent: diffPercent.toFixed(1) + '%'
                    }
                });
            }

        } catch (error: any) {
            logger.error('❌ Error:', error);
        }
    }

    /**
     * Calcula distancia con filtros correctos
     */
    private async calculateDistance(sessionIds: string[]): Promise<number> {
        const MADRID_LAT_MIN = 40.15;
        const MADRID_LAT_MAX = 40.80;
        const MADRID_LON_MIN = -4.10;
        const MADRID_LON_MAX = -3.30;
        const MAX_JUMP_KM = 10;
        const MAX_POINT_GAP_SECONDS = 90;

        const gpsPoints = await prisma.gpsMeasurement.findMany({
            where: { sessionId: { in: sessionIds } },
            orderBy: [
                { sessionId: 'asc' },
                { timestamp: 'asc' }
            ],
            select: {
                sessionId: true,
                timestamp: true,
                latitude: true,
                longitude: true,
                satellites: true
            }
        });

        let distance = 0;
        let previousPoint: typeof gpsPoints[number] | null = null;

        for (const point of gpsPoints) {
            const coordsValid = 
                point.latitude >= MADRID_LAT_MIN && 
                point.latitude <= MADRID_LAT_MAX &&
                point.longitude >= MADRID_LON_MIN && 
                point.longitude <= MADRID_LON_MAX &&
                point.latitude !== 0 && 
                point.longitude !== 0;

            if (!coordsValid) continue;

            const satellitesCount = typeof point.satellites === 'number' ? point.satellites : null;
            const satellitesValid = satellitesCount === null || satellitesCount >= 4;
            if (!satellitesValid) continue;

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

                    if (segmentKm <= MAX_JUMP_KM) {
                        distance += segmentKm;
                    }
                }
            }

            previousPoint = point;
        }

        return distance;
    }

    /**
     * Analiza velocidad promedio
     */
    async analyzeAverageSpeed(organizationId: string, vehicleId: string, from: Date, to: Date) {
        logger.info('\n🚗 ANÁLISIS: VELOCIDAD PROMEDIO');
        logger.info('='.repeat(80));

        try {
            const sessions = await prisma.session.findMany({
                where: {
                    organizationId,
                    vehicleId,
                    startTime: { gte: from, lte: to }
                },
                select: { id: true, startTime: true, endTime: true }
            });

            const sessionIds = sessions.map(s => s.id);

            // Calcular tiempo de conducción desde segmentos
            const segments = await prisma.$queryRaw<Array<{
                clave: number;
                durationSeconds: number;
            }>>`
                SELECT clave, SUM("durationSeconds") as "durationSeconds"
                FROM operational_state_segments
                WHERE "sessionId" = ANY(${sessionIds}::text[])
                GROUP BY clave
            `;

            // Tiempo de conducción = Clave 2 + Clave 5 (fuera de parque en movimiento)
            let drivingSeconds = 0;
            for (const seg of segments) {
                if (seg.clave === 2 || seg.clave === 5) {
                    drivingSeconds += Number(seg.durationSeconds);
                }
            }

            // Calcular distancia
            const distance = await this.calculateDistance(sessionIds);

            const drivingHours = drivingSeconds / 3600;
            const avgSpeed = drivingHours > 0 && distance > 0 ? distance / drivingHours : 0;

            logger.info(`\n📊 RESULTADOS:`);
            logger.info(`   Distancia: ${distance.toFixed(2)} km`);
            logger.info(`   Tiempo de conducción: ${drivingHours.toFixed(2)} horas (${drivingSeconds} segundos)`);
            logger.info(`   Velocidad promedio: ${avgSpeed.toFixed(2)} km/h`);

            // Validación crítica
            if (avgSpeed > 120) {
                this.issues.push({
                    kpi: 'Velocidad Promedio',
                    frontendValue: '179 km/h',
                    backendValue: `${avgSpeed.toFixed(2)} km/h`,
                    status: 'ERROR',
                    discrepancy: `Velocidad promedio irreal: ${avgSpeed.toFixed(2)} km/h (esperado < 120 km/h)`,
                    details: {
                        distance: distance.toFixed(2),
                        drivingHours: drivingHours.toFixed(2),
                        drivingSeconds,
                        avgSpeed: avgSpeed.toFixed(2)
                    }
                });
            }

            // Comparar con frontend
            if (Math.abs(avgSpeed - 179) > 10) {
                this.issues.push({
                    kpi: 'Velocidad Promedio',
                    frontendValue: '179 km/h',
                    backendValue: `${avgSpeed.toFixed(2)} km/h`,
                    status: 'WARNING',
                    discrepancy: `Diferencia significativa entre frontend (179 km/h) y backend (${avgSpeed.toFixed(2)} km/h)`,
                    details: {
                        frontend: 179,
                        backend: avgSpeed,
                        difference: Math.abs(avgSpeed - 179)
                    }
                });
            }

        } catch (error: any) {
            logger.error('❌ Error:', error);
        }
    }

    /**
     * Analiza horas de conducción
     */
    async analyzeDrivingHours(organizationId: string, vehicleId: string, from: Date, to: Date) {
        logger.info('\n⏰ ANÁLISIS: HORAS DE CONDUCCIÓN');
        logger.info('='.repeat(80));

        try {
            const sessions = await prisma.session.findMany({
                where: {
                    organizationId,
                    vehicleId,
                    startTime: { gte: from, lte: to }
                },
                select: { id: true }
            });

            const sessionIds = sessions.map(s => s.id);

            const segments = await prisma.$queryRaw<Array<{
                clave: number;
                durationSeconds: number;
            }>>`
                SELECT clave, SUM("durationSeconds") as "durationSeconds"
                FROM operational_state_segments
                WHERE "sessionId" = ANY(${sessionIds}::text[])
                GROUP BY clave
            `;

            let drivingSeconds = 0;
            for (const seg of segments) {
                if (seg.clave === 2 || seg.clave === 5) {
                    drivingSeconds += Number(seg.durationSeconds);
                }
            }

            const drivingHours = drivingSeconds / 3600;
            const hours = Math.floor(drivingHours);
            const minutes = Math.floor((drivingHours - hours) * 60);
            const seconds = Math.floor((drivingHours - hours - minutes / 60) * 3600);

            logger.info(`\n📊 RESULTADOS:`);
            logger.info(`   Tiempo total: ${drivingSeconds} segundos`);
            logger.info(`   Horas: ${hours}h ${minutes}m ${seconds}s`);
            logger.info(`   Formato: ${hours}d:${Math.floor(drivingHours * 24)}h:${minutes}m`);

        } catch (error: any) {
            logger.error('❌ Error:', error);
        }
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
     * Ejecuta análisis completo
     */
    async runFullAnalysis(organizationId: string, vehicleId: string, from: Date, to: Date) {
        logger.info('🔍 ANÁLISIS CRÍTICO KPI POR KPI');
        logger.info(`Vehículo: ${vehicleId}`);
        logger.info(`Período: ${from.toISOString().split('T')[0]} - ${to.toISOString().split('T')[0]}`);
        logger.info('='.repeat(80));

        await this.analyzeDistance(organizationId, vehicleId, from, to);
        await this.analyzeAverageSpeed(organizationId, vehicleId, from, to);
        await this.analyzeDrivingHours(organizationId, vehicleId, from, to);

        // Mostrar issues
        if (this.issues.length > 0) {
            logger.info('\n' + '='.repeat(80));
            logger.info('⚠️  ISSUES ENCONTRADOS:');
            this.issues.forEach((issue, i) => {
                logger.info(`\n${i + 1}. ${issue.kpi} (${issue.status}):`);
                logger.info(`   Frontend: ${issue.frontendValue}`);
                logger.info(`   Backend: ${issue.backendValue}`);
                logger.info(`   Discrepancia: ${issue.discrepancy}`);
            });
        } else {
            logger.info('\n✅ Sin issues encontrados');
        }
    }
}

// Ejecutar
async function main() {
    const analyzer = new KPIPerKPIAnalyzer();

    const user = await prisma.user.findFirst({
        select: { organizationId: true }
    });

    const organizationId = user?.organizationId || process.env.DEFAULT_ORG_ID || 'default-org';
    const vehicleId = process.argv[2] || '57fb462e-129a-4d4b-b6d2-414deadc5ba6';
    const from = process.argv[3] ? new Date(process.argv[3]) : new Date('2025-10-01');
    const to = process.argv[4] ? new Date(process.argv[4]) : new Date('2025-10-31');

    await analyzer.runFullAnalysis(organizationId, vehicleId, from, to);

    await prisma.$disconnect();
}

const isMainModule = import.meta.url === `file://${process.argv[1]}` || 
                     process.argv[1]?.endsWith('analisis-kpi-por-kpi.ts');

if (isMainModule) {
    main().catch((err) => logger.error(err));
}

export { KPIPerKPIAnalyzer };

