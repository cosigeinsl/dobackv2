/**
 * 🔍 VALIDACIÓN: SUBIDA MASIVA Y CÁLCULOS COMPLETOS
 * 
 * Este script valida que después de borrar todo y hacer una subida masiva,
 * todos los cálculos se realizan correctamente:
 * 1. Parsing de archivos
 * 2. Persistencia en BD
 * 3. Generación de segmentos operacionales
 * 4. Generación de eventos de estabilidad
 * 5. Cálculo de KPIs
 * 
 * Ejecutar: npx ts-node --esm backend/src/scripts/auditoria/validacion-subida-masiva.ts
 */

import { PrismaClient } from '@prisma/client';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';
import * as fs from 'fs';
import { logger } from '../../utils/logger';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

const prisma = new PrismaClient();

interface ValidationResult {
    step: string;
    status: 'OK' | 'ERROR' | 'WARNING';
    details: string;
    data?: Record<string, unknown>;
    discrepancies: string[];
}

class SubidaMasivaValidator {
    private results: ValidationResult[] = [];

    /**
     * VALIDACIÓN 1: Verificar que hay sesiones
     */
    async validateSessions(organizationId: string): Promise<ValidationResult> {
        const result: ValidationResult = {
            step: 'Sesiones en BD',
            status: 'OK',
            details: '',
            discrepancies: []
        };

        try {
            const sessions = await prisma.session.findMany({
                where: { organizationId },
                select: {
                    id: true,
                    vehicleId: true,
                    startTime: true,
                    endTime: true,
                    sessionNumber: true
                },
                orderBy: { startTime: 'desc' },
                take: 10
            });

            result.details = `${sessions.length} sesiones encontradas (mostrando 10 más recientes)`;
            result.data = {
                total: sessions.length,
                sample: sessions.map(s => ({
                    id: s.id.substring(0, 8) + '...',
                    vehicleId: s.vehicleId.substring(0, 8) + '...',
                    sessionNumber: s.sessionNumber,
                    startTime: s.startTime
                }))
            };

            if (sessions.length === 0) {
                result.status = 'WARNING';
                result.discrepancies.push('No hay sesiones en la BD');
            }

        } catch (error: unknown) {
            const err = error as { message?: string };
            result.status = 'ERROR';
            result.details = `Error: ${err.message}`;
            result.discrepancies.push(err.message ?? 'Unknown error');
        }

        return result;
    }

    /**
     * VALIDACIÓN 2: Verificar GPS por sesión
     */
    async validateGPS(organizationId: string): Promise<ValidationResult> {
        const result: ValidationResult = {
            step: 'GPS persistido',
            status: 'OK',
            details: '',
            discrepancies: []
        };

        try {
            const sessions = await prisma.session.findMany({
                where: { organizationId },
                select: { id: true }
            });

            let totalGPS = 0;
            let sessionsWithGPS = 0;
            let sessionsWithoutGPS = 0;
            const gpsBySession: Array<{ sessionId: string; count: number }> = [];

            for (const session of sessions) {
                const gpsCount = await prisma.gpsMeasurement.count({
                    where: { sessionId: session.id }
                });

                totalGPS += gpsCount;
                if (gpsCount > 0) {
                    sessionsWithGPS++;
                    gpsBySession.push({ sessionId: session.id, count: gpsCount });
                } else {
                    sessionsWithoutGPS++;
                }
            }

            result.details = `Total: ${totalGPS} puntos GPS en ${sessionsWithGPS} sesiones`;
            result.data = {
                totalGPS,
                sessionsWithGPS,
                sessionsWithoutGPS,
                avgGPSPerSession: sessionsWithGPS > 0 ? Math.round(totalGPS / sessionsWithGPS) : 0
            };

            if (sessionsWithoutGPS > 0) {
                result.status = 'WARNING';
                result.discrepancies.push(`${sessionsWithoutGPS} sesiones sin GPS`);
            }

            if (totalGPS === 0) {
                result.status = 'ERROR';
                result.discrepancies.push('No hay puntos GPS en ninguna sesión');
            }

        } catch (error: unknown) {
            const err = error as { message?: string };
            result.status = 'ERROR';
            result.details = `Error: ${err.message}`;
            result.discrepancies.push(err.message ?? 'Unknown error');
        }

        return result;
    }

    /**
     * VALIDACIÓN 3: Verificar Estabilidad por sesión
     */
    async validateStability(organizationId: string): Promise<ValidationResult> {
        const result: ValidationResult = {
            step: 'Estabilidad persistida',
            status: 'OK',
            details: '',
            discrepancies: []
        };

        try {
            const sessions = await prisma.session.findMany({
                where: { organizationId },
                select: { id: true }
            });

            let totalStability = 0;
            let sessionsWithStability = 0;
            let sessionsWithoutStability = 0;

            for (const session of sessions) {
                const stabilityCount = await prisma.stabilityMeasurement.count({
                    where: { sessionId: session.id }
                });

                totalStability += stabilityCount;
                if (stabilityCount > 0) {
                    sessionsWithStability++;
                } else {
                    sessionsWithoutStability++;
                }
            }

            result.details = `Total: ${totalStability} mediciones en ${sessionsWithStability} sesiones`;
            result.data = {
                totalStability,
                sessionsWithStability,
                sessionsWithoutStability,
                avgStabilityPerSession: sessionsWithStability > 0 ? Math.round(totalStability / sessionsWithStability) : 0
            };

            if (sessionsWithoutStability > 0) {
                result.status = 'WARNING';
                result.discrepancies.push(`${sessionsWithoutStability} sesiones sin mediciones de estabilidad`);
            }

        } catch (error: unknown) {
            const err = error as { message?: string };
            result.status = 'ERROR';
            result.details = `Error: ${err.message}`;
            result.discrepancies.push(err.message ?? 'Unknown error');
        }

        return result;
    }

    /**
     * VALIDACIÓN 4: Verificar Rotativo por sesión
     */
    async validateRotativo(organizationId: string): Promise<ValidationResult> {
        const result: ValidationResult = {
            step: 'Rotativo persistido',
            status: 'OK',
            details: '',
            discrepancies: []
        };

        try {
            const sessions = await prisma.session.findMany({
                where: { organizationId },
                select: { id: true }
            });

            let totalRotativo = 0;
            let sessionsWithRotativo = 0;
            let sessionsWithoutRotativo = 0;

            for (const session of sessions) {
                const rotativoCount = await prisma.rotativoMeasurement.count({
                    where: { sessionId: session.id }
                });

                totalRotativo += rotativoCount;
                if (rotativoCount > 0) {
                    sessionsWithRotativo++;
                } else {
                    sessionsWithoutRotativo++;
                }
            }

            result.details = `Total: ${totalRotativo} mediciones en ${sessionsWithRotativo} sesiones`;
            result.data = {
                totalRotativo,
                sessionsWithRotativo,
                sessionsWithoutRotativo,
                avgRotativoPerSession: sessionsWithRotativo > 0 ? Math.round(totalRotativo / sessionsWithRotativo) : 0
            };

            if (sessionsWithoutRotativo > 0) {
                result.status = 'WARNING';
                result.discrepancies.push(`${sessionsWithoutRotativo} sesiones sin mediciones de rotativo`);
            }

        } catch (error: unknown) {
            const err = error as { message?: string };
            result.status = 'ERROR';
            result.details = `Error: ${err.message}`;
            result.discrepancies.push(err.message ?? 'Unknown error');
        }

        return result;
    }

    /**
     * VALIDACIÓN 5: Verificar Segmentos Operacionales
     */
    async validateSegments(organizationId: string): Promise<ValidationResult> {
        const result: ValidationResult = {
            step: 'Segmentos operacionales generados',
            status: 'OK',
            details: '',
            discrepancies: []
        };

        try {
            const sessions = await prisma.session.findMany({
                where: { organizationId },
                select: { id: true }
            });

            let totalSegments = 0;
            let sessionsWithSegments = 0;
            let sessionsWithoutSegments = 0;
            const segmentsByClave: Record<number, number> = {};

            for (const session of sessions) {
                const segments = await prisma.$queryRaw<Array<{
                    clave: number;
                    count: bigint;
                }>>`
                    SELECT clave, COUNT(*) as count
                    FROM operational_state_segments
                    WHERE "sessionId" = ${session.id}
                    GROUP BY clave
                `;

                const sessionSegments = segments.reduce((sum, seg) => sum + Number(seg.count), 0);
                totalSegments += sessionSegments;

                if (sessionSegments > 0) {
                    sessionsWithSegments++;
                    segments.forEach(seg => {
                        segmentsByClave[seg.clave] = (segmentsByClave[seg.clave] || 0) + Number(seg.count);
                    });
                } else {
                    sessionsWithoutSegments++;
                }
            }

            result.details = `Total: ${totalSegments} segmentos en ${sessionsWithSegments} sesiones`;
            result.data = {
                totalSegments,
                sessionsWithSegments,
                sessionsWithoutSegments,
                byClave: segmentsByClave,
                avgSegmentsPerSession: sessionsWithSegments > 0 ? Math.round(totalSegments / sessionsWithSegments) : 0
            };

            if (sessionsWithoutSegments > 0) {
                result.status = 'WARNING';
                result.discrepancies.push(`${sessionsWithoutSegments} sesiones sin segmentos operacionales`);
            }

            // Verificar distribución de claves
            const expectedClaves = [0, 1, 2, 3, 5];
            const missingClaves = expectedClaves.filter(c => !segmentsByClave[c] || segmentsByClave[c] === 0);
            if (missingClaves.length > 0 && totalSegments > 0) {
                result.discrepancies.push(`Claves sin segmentos: ${missingClaves.join(', ')}`);
            }

        } catch (error: unknown) {
            const err = error as { message?: string };
            result.status = 'ERROR';
            result.details = `Error: ${err.message}`;
            result.discrepancies.push(err.message ?? 'Unknown error');
        }

        return result;
    }

    /**
     * VALIDACIÓN 6: Verificar Eventos de Estabilidad
     */
    async validateEvents(organizationId: string): Promise<ValidationResult> {
        const result: ValidationResult = {
            step: 'Eventos de estabilidad generados',
            status: 'OK',
            details: '',
            discrepancies: []
        };

        try {
            const sessions = await prisma.session.findMany({
                where: { organizationId },
                select: { id: true }
            });

            let totalEvents = 0;
            let sessionsWithEvents = 0;
            let sessionsWithoutEvents = 0;
            const eventsBySeverity: Record<string, number> = {
                graves: 0,
                moderadas: 0,
                leves: 0,
                sinSeverity: 0
            };

            for (const session of sessions) {
                const events = await prisma.stability_events.findMany({
                    where: { session_id: session.id },
                    select: {
                        severity: true,
                        details: true
                    }
                });

                totalEvents += events.length;
                if (events.length > 0) {
                    sessionsWithEvents++;
                } else {
                    sessionsWithoutEvents++;
                }

                // Clasificar por severity
                for (const event of events) {
                    const severity = (event.severity || '').toString().toUpperCase();
                    if (severity === 'GRAVE' || severity === 'G') {
                        eventsBySeverity.graves++;
                    } else if (severity === 'MODERADA' || severity === 'M') {
                        eventsBySeverity.moderadas++;
                    } else if (severity === 'LEVE' || severity === 'L') {
                        eventsBySeverity.leves++;
                    } else {
                        eventsBySeverity.sinSeverity++;
                    }
                }
            }

            result.details = `Total: ${totalEvents} eventos en ${sessionsWithEvents} sesiones`;
            result.data = {
                totalEvents,
                sessionsWithEvents,
                sessionsWithoutEvents,
                bySeverity: eventsBySeverity,
                avgEventsPerSession: sessionsWithEvents > 0 ? Math.round(totalEvents / sessionsWithEvents) : 0
            };

            if (eventsBySeverity.sinSeverity > 0) {
                result.status = 'WARNING';
                result.discrepancies.push(`${eventsBySeverity.sinSeverity} eventos sin campo severity`);
            }

        } catch (error: unknown) {
            const err = error as { message?: string };
            result.status = 'ERROR';
            result.details = `Error: ${err.message}`;
            result.discrepancies.push(err.message ?? 'Unknown error');
        }

        return result;
    }

    /**
     * VALIDACIÓN 7: Verificar Cálculo de KPIs
     */
    async validateKPIs(organizationId: string, vehicleId?: string): Promise<ValidationResult> {
        const result: ValidationResult = {
            step: 'KPIs calculados correctamente',
            status: 'OK',
            details: '',
            discrepancies: []
        };

        try {
            // Obtener sesiones
            const whereClause: Record<string, unknown> = { organizationId };
            if (vehicleId) {
                whereClause.vehicleId = vehicleId;
            }

            const sessions = await prisma.session.findMany({
                where: whereClause,
                select: { id: true, startTime: true, endTime: true }
            });

            if (sessions.length === 0) {
                result.status = 'WARNING';
                result.details = 'No hay sesiones para calcular KPIs';
                return result;
            }

            const sessionIds = sessions.map(s => s.id);

            // 1. Calcular distancia desde GPS con MISMOS filtros que el endpoint real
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

            // ✅ APLICAR MISMOS FILTROS QUE EL ENDPOINT REAL
            const MADRID_LAT_MIN = 40.15;
            const MADRID_LAT_MAX = 40.80;
            const MADRID_LON_MIN = -4.10;
            const MADRID_LON_MAX = -3.30;
            const MAX_JUMP_KM = 10;
            const MAX_POINT_GAP_SECONDS = 90;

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

            // 2. Calcular tiempos desde segmentos
            const segments = await prisma.$queryRaw<Array<{
                clave: number;
                durationSeconds: number;
            }>>`
                SELECT clave, SUM("durationSeconds") as "durationSeconds"
                FROM operational_state_segments
                WHERE "sessionId" = ANY(${sessionIds}::text[])
                GROUP BY clave
            `;

            const tiempos = {
                clave0: 0,
                clave1: 0,
                clave2: 0,
                clave3: 0,
                clave5: 0
            };

            for (const seg of segments) {
                const clave = Number(seg.clave);
                const tiempo = Number(seg.durationSeconds);
                if (clave === 0) tiempos.clave0 = tiempo;
                else if (clave === 1) tiempos.clave1 = tiempo;
                else if (clave === 2) tiempos.clave2 = tiempo;
                else if (clave === 3) tiempos.clave3 = tiempo;
                else if (clave === 5) tiempos.clave5 = tiempo;
            }

            // 3. Calcular eventos
            const events = await prisma.stability_events.findMany({
                where: { session_id: { in: sessionIds } },
                select: { severity: true, details: true }
            });

            const eventosPorSeveridad = {
                graves: 0,
                moderadas: 0,
                leves: 0
            };

            for (const event of events) {
                const severity = (event.severity || '').toString().toUpperCase();
                if (severity === 'GRAVE' || severity === 'G') {
                    eventosPorSeveridad.graves++;
                } else if (severity === 'MODERADA' || severity === 'M') {
                    eventosPorSeveridad.moderadas++;
                } else {
                    const details = event.details as Record<string, unknown>;
                    const si = details?.valores?.si ?? details?.si ?? details?.SI ?? null;
                    if (si !== null) {
                        const normalizedSi = this.normalizeSI(si);
                        if (normalizedSi < 0.20) eventosPorSeveridad.graves++;
                        else if (normalizedSi >= 0.20 && normalizedSi < 0.35) eventosPorSeveridad.moderadas++;
                        else if (normalizedSi >= 0.35 && normalizedSi < 0.50) eventosPorSeveridad.leves++;
                    } else {
                        eventosPorSeveridad.leves++; // Default
                    }
                }
            }

            // ✅ VALIDACIONES CRÍTICAS
            const avgDistancePerSession = sessions.length > 0 ? distance / sessions.length : 0;
            const maxReasonableDistance = 100; // km por sesión (razonable para vehículos de emergencia)
            const maxReasonableTotal = sessions.length * maxReasonableDistance;

            if (distance > maxReasonableTotal) {
                result.status = 'ERROR';
                result.discrepancies.push(`Distancia total irreal: ${distance.toFixed(2)} km (esperado < ${maxReasonableTotal.toFixed(2)} km para ${sessions.length} sesiones)`);
            } else if (avgDistancePerSession > maxReasonableDistance) {
                result.status = 'WARNING';
                result.discrepancies.push(`Distancia promedio por sesión muy alta: ${avgDistancePerSession.toFixed(2)} km/sesión`);
            }

            if (distance === 0 && gpsPoints.length > 0) {
                result.status = 'WARNING';
                result.discrepancies.push('Hay GPS pero distancia es 0 (posible problema con filtros)');
            }

            if (invalidPoints > gpsPoints.length * 0.5) {
                result.status = 'WARNING';
                result.discrepancies.push(`Más del 50% de puntos GPS inválidos: ${invalidPoints}/${gpsPoints.length}`);
            }

            if (jumpsFiltered > 0) {
                result.status = 'WARNING';
                result.discrepancies.push(`${jumpsFiltered} saltos GPS filtrados (>100 km)`);
            }

            if (tiempos.clave1 === 0 && tiempos.clave2 === 0 && tiempos.clave5 === 0) {
                result.status = 'WARNING';
                result.discrepancies.push('No hay tiempos operacionales calculados');
            }

            result.details = `KPIs calculados: Distancia: ${distance.toFixed(2)} km (${validPoints} puntos válidos, ${invalidPoints} inválidos), Eventos: ${eventosPorSeveridad.graves} graves, ${eventosPorSeveridad.moderadas} moderadas, ${eventosPorSeveridad.leves} leves`;
            result.data = {
                distancia: Math.round(distance * 100) / 100,
                distanciaPromedioPorSesion: Math.round(avgDistancePerSession * 100) / 100,
                puntosGPSValidos: validPoints,
                puntosGPSInvalidos: invalidPoints,
                saltosFiltrados: jumpsFiltered,
                tiempos,
                eventos: eventosPorSeveridad,
                sesiones: sessions.length
            };

        } catch (error: unknown) {
            const err = error as { message?: string };
            result.status = 'ERROR';
            result.details = `Error: ${err.message}`;
            result.discrepancies.push(err.message ?? 'Unknown error');
        }

        return result;
    }

    /**
     * Haversine
     */
    private haversine(lat1: number, lon1: number, lat2: number, lon2: number): number {
        const R = 6371; // Radio de la Tierra en km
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
     * Ejecuta todas las validaciones
     */
    async runFullValidation(organizationId: string, vehicleId?: string) {
        logger.info('🔍 VALIDACIÓN: SUBIDA MASIVA Y CÁLCULOS COMPLETOS');
        logger.info(`Organización: ${organizationId}`);
        if (vehicleId) {
            logger.info(`Vehículo: ${vehicleId}`);
        }
        logger.info('='.repeat(80));

        this.results.push(await this.validateSessions(organizationId));
        this.results.push(await this.validateGPS(organizationId));
        this.results.push(await this.validateStability(organizationId));
        this.results.push(await this.validateRotativo(organizationId));
        this.results.push(await this.validateSegments(organizationId));
        this.results.push(await this.validateEvents(organizationId));
        this.results.push(await this.validateKPIs(organizationId, vehicleId));

        this.generateReport();
    }

    /**
     * Genera reporte
     */
    private generateReport() {
        logger.info('\n' + '='.repeat(80));
        logger.info('📊 REPORTE DE VALIDACIÓN');
        logger.info('='.repeat(80));

        const report = {
            timestamp: new Date().toISOString(),
            validations: this.results,
            summary: {
                total: this.results.length,
                ok: this.results.filter(r => r.status === 'OK').length,
                warning: this.results.filter(r => r.status === 'WARNING').length,
                error: this.results.filter(r => r.status === 'ERROR').length
            }
        };

        // Guardar reporte
        const reportDir = join(__dirname, '../../../../docs/AUDITORIA');
        if (!fs.existsSync(reportDir)) {
            fs.mkdirSync(reportDir, { recursive: true });
        }
        const reportPath = join(reportDir, 'VALIDACION_SUBIDA_MASIVA.json');
        fs.writeFileSync(reportPath, JSON.stringify(report, null, 2));

        // Mostrar resumen
        logger.info('\n📋 RESUMEN:');
        logger.info(`  Validaciones: ${report.summary.total}`);
        logger.info(`  ✅ OK: ${report.summary.ok}`);
        logger.warn(`  ⚠️  WARNING: ${report.summary.warning}`);
        logger.info(`  ❌ ERROR: ${report.summary.error}`);

        // Mostrar detalles
        logger.info('\n📝 DETALLES:');
        this.results.forEach((r, i) => {
            const icon = r.status === 'OK' ? '✅' : r.status === 'WARNING' ? '⚠️' : '❌';
            logger.info(`  ${i + 1}. ${icon} ${r.step}: ${r.details}`);
            if (r.discrepancies.length > 0) {
                r.discrepancies.forEach(d => {
                    logger.info(`     - ${d}`);
                });
            }
        });

        // Mostrar discrepancias
        const allDiscrepancies = this.results.flatMap(r => r.discrepancies);
        if (allDiscrepancies.length > 0) {
            logger.warn('\n⚠️  DISCREPANCIAS ENCONTRADAS:');
            allDiscrepancies.forEach((d, i) => {
                logger.warn(`  ${i + 1}. ${d}`);
            });
        } else {
            logger.info('\n✅ Sin discrepancias - Todo calculado correctamente');
        }

        logger.info(`\n📄 Reporte completo guardado en: ${reportPath}`);
    }
}

// Ejecutar validación
async function main() {
    const validator = new SubidaMasivaValidator();

    // Obtener organizationId del primer usuario o usar default
    const user = await prisma.user.findFirst({
        select: { organizationId: true }
    });

    const organizationId = user?.organizationId || process.env.DEFAULT_ORG_ID || 'default-org';
    const vehicleId = process.argv[2]; // Opcional: vehículo específico

    await validator.runFullValidation(organizationId, vehicleId);

    await prisma.$disconnect();
}

const isMainModule = import.meta.url === `file://${process.argv[1]}` || 
                     process.argv[1]?.endsWith('validacion-subida-masiva.ts');

if (isMainModule) {
    main().catch((err) => logger.error(err));
}

export { SubidaMasivaValidator };

