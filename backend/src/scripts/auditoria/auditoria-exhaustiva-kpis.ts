/**
 * 🔍 AUDITORÍA EXHAUSTIVA KPIs - VALIDACIÓN PASO A PASO
 * 
 * Este script valida CADA KPI individualmente, comparando:
 * 1. Datos crudos en BD
 * 2. Cálculos intermedios
 * 3. Resultados finales
 * 4. Consistencia entre servicios
 * 
 * Ejecutar: npx ts-node --esm backend/src/scripts/auditoria/auditoria-exhaustiva-kpis.ts
 */

import { PrismaClient, Prisma } from '@prisma/client';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';
import * as fs from 'fs';
import { createLogger } from '../../utils/logger.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

const prisma = new PrismaClient();
const logger = createLogger('AuditoriaExhaustivaKPIs');

interface KPIAuditResult {
    kpiName: string;
    status: 'OK' | 'ERROR' | 'WARNING';
    rawData: Record<string, unknown>;
    calculatedValue: unknown;
    expectedValue: unknown;
    formula: string;
    discrepancies: string[];
    recommendations: string[];
}

interface FlowAuditResult {
    flowName: string;
    status: 'OK' | 'ERROR' | 'WARNING';
    steps: Array<{
        step: string;
        status: 'OK' | 'ERROR' | 'WARNING';
        details: string;
    }>;
    discrepancies: string[];
}

class ExhaustiveKPIAuditor {
    private results: KPIAuditResult[] = [];
    private flowResults: FlowAuditResult[] = [];

    /**
     * Calcula distancia usando Haversine (fórmula canónica)
     */
    private haversineDistance(lat1: number, lon1: number, lat2: number, lon2: number): number {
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
     * Normaliza SI a [0, 1]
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
     * AUDITORÍA 1: Distancia Total (km)
     */
    async auditDistanceKPI(vehicleId: string, from: Date, to: Date): Promise<KPIAuditResult> {
        logger.info('\n📏 AUDITANDO: Distancia Total (km)');
        
        const result: KPIAuditResult = {
            kpiName: 'Distancia Total (km)',
            status: 'OK',
            rawData: {},
            calculatedValue: null,
            expectedValue: null,
            formula: 'Haversine: d = 2*R*atan2(√a, √(1-a)) donde a = sin²(Δlat/2) + cos(lat1)*cos(lat2)*sin²(Δlon/2)',
            discrepancies: [],
            recommendations: []
        };

        try {
            // 1. Obtener sesiones
            const sessions = await prisma.session.findMany({
                where: {
                    vehicleId,
                    startTime: { gte: from, lte: to }
                },
                select: { id: true }
            });

            result.rawData.sessions = sessions.length;
            logger.info(`  ✓ Sesiones encontradas: ${sessions.length}`);

            if (sessions.length === 0) {
                result.status = 'WARNING';
                result.discrepancies.push('No hay sesiones en el rango de fechas');
                return result;
            }

            // 2. Obtener puntos GPS ordenados
            const gpsPoints = await prisma.gpsMeasurement.findMany({
                where: {
                    sessionId: { in: sessions.map(s => s.id) }
                },
                orderBy: { timestamp: 'asc' },
                select: {
                    latitude: true,
                    longitude: true,
                    timestamp: true,
                    sessionId: true
                }
            });

            result.rawData.gpsPoints = gpsPoints.length;
            logger.info(`  ✓ Puntos GPS encontrados: ${gpsPoints.length}`);

            if (gpsPoints.length < 2) {
                result.status = 'WARNING';
                result.discrepancies.push('Menos de 2 puntos GPS, no se puede calcular distancia');
                return result;
            }

            // 3. Calcular distancia manualmente (Haversine)
            let totalDistance = 0;
            let validSegments = 0;
            let invalidSegments = 0;

            for (let i = 1; i < gpsPoints.length; i++) {
                const p1 = gpsPoints[i - 1];
                const p2 = gpsPoints[i];

                // Validar coordenadas
                if (Math.abs(p1.latitude) > 90 || Math.abs(p1.longitude) > 180 ||
                    Math.abs(p2.latitude) > 90 || Math.abs(p2.longitude) > 180) {
                    invalidSegments++;
                    continue;
                }

                const distance = this.haversineDistance(
                    p1.latitude,
                    p1.longitude,
                    p2.latitude,
                    p2.longitude
                );

                // Filtrar saltos imposibles (>100 km entre puntos consecutivos)
                if (distance > 100) {
                    invalidSegments++;
                    continue;
                }

                totalDistance += distance;
                validSegments++;
            }

            result.calculatedValue = Math.round(totalDistance * 100) / 100;
            result.rawData.validSegments = validSegments;
            result.rawData.invalidSegments = invalidSegments;
            logger.info(`  ✓ Distancia calculada: ${result.calculatedValue} km`);
            logger.info(`  ✓ Segmentos válidos: ${validSegments}, inválidos: ${invalidSegments}`);

            // 4. Validación adicional: verificar que la distancia es razonable
            const avgDistancePerPoint = result.calculatedValue / validSegments;
            if (avgDistancePerPoint > 1) {
                result.status = 'WARNING';
                result.discrepancies.push(`Distancia promedio por segmento muy alta: ${avgDistancePerPoint.toFixed(2)} km`);
            }

        } catch (error: unknown) {
            const err = error as { message?: string };
            result.status = 'ERROR';
            result.discrepancies.push(`Error: ${err.message}`);
            logger.info(`  ✗ ERROR: ${err.message}`);
        }

        return result;
    }

    /**
     * AUDITORÍA 2: Tiempo en Parque (Clave 1)
     */
    async auditTimeInParkKPI(vehicleId: string, from: Date, to: Date): Promise<KPIAuditResult> {
        logger.info('\n⏱️ AUDITANDO: Tiempo en Parque (Clave 1)');
        
        const result: KPIAuditResult = {
            kpiName: 'Tiempo en Parque (Clave 1)',
            status: 'OK',
            rawData: {},
            calculatedValue: null,
            expectedValue: null,
            formula: 'SUM(durationSeconds) FROM operational_state_segments WHERE clave = 1',
            discrepancies: [],
            recommendations: []
        };

        try {
            // 1. Obtener sesiones
            const sessions = await prisma.session.findMany({
                where: {
                    vehicleId,
                    startTime: { gte: from, lte: to }
                },
                select: { id: true }
            });

            result.rawData.sessions = sessions.length;
            logger.info(`  ✓ Sesiones encontradas: ${sessions.length}`);

            if (sessions.length === 0) {
                result.status = 'WARNING';
                result.discrepancies.push('No hay sesiones en el rango de fechas');
                return result;
            }

            // 2. Obtener segmentos Clave 1
            const segments = await prisma.$queryRaw<Array<{
                clave: number;
                durationSeconds: number;
                startTime: Date;
                endTime: Date;
            }>>`
                SELECT clave, "durationSeconds", "startTime", "endTime"
                FROM operational_state_segments
                WHERE "sessionId" = ANY(${sessions.map(s => s.id)}::text[])
                AND clave = 1
                ORDER BY "startTime" ASC
            `;

            result.rawData.segments = segments.length;
            logger.info(`  ✓ Segmentos Clave 1 encontrados: ${segments.length}`);

            // 3. Calcular tiempo total
            const totalSeconds = segments.reduce((sum, seg) => sum + Number(seg.durationSeconds), 0);
            const hours = Math.floor(totalSeconds / 3600);
            const minutes = Math.floor((totalSeconds % 3600) / 60);
            const seconds = totalSeconds % 60;

            result.calculatedValue = {
                totalSeconds,
                formatted: `${hours}:${minutes.toString().padStart(2, '0')}:${seconds.toString().padStart(2, '0')}`,
                hours,
                minutes,
                seconds
            };

            logger.info(`  ✓ Tiempo total: ${result.calculatedValue.formatted} (${totalSeconds} segundos)`);

            // 4. Validar que los segmentos no se solapan
            let overlaps = 0;
            for (let i = 1; i < segments.length; i++) {
                const prev = segments[i - 1];
                const curr = segments[i];
                if (curr.startTime < prev.endTime) {
                    overlaps++;
                }
            }

            if (overlaps > 0) {
                result.status = 'WARNING';
                result.discrepancies.push(`Se encontraron ${overlaps} segmentos solapados`);
            }

            // 5. Validar que la duración coincide con startTime - endTime
            let durationMismatches = 0;
            for (const seg of segments) {
                const calculatedDuration = Math.floor(
                    (new Date(seg.endTime).getTime() - new Date(seg.startTime).getTime()) / 1000
                );
                const storedDuration = Number(seg.durationSeconds);
                const diff = Math.abs(calculatedDuration - storedDuration);

                if (diff > 1) { // Tolerancia de 1 segundo
                    durationMismatches++;
                }
            }

            if (durationMismatches > 0) {
                result.status = 'WARNING';
                result.discrepancies.push(`Se encontraron ${durationMismatches} segmentos con duración inconsistente`);
            }

        } catch (error: unknown) {
            const err = error as { message?: string };
            result.status = 'ERROR';
            result.discrepancies.push(`Error: ${err.message}`);
            logger.info(`  ✗ ERROR: ${err.message}`);
        }

        return result;
    }

    /**
     * AUDITORÍA 3: Tiempo en Taller (Clave 0)
     */
    async auditTimeInWorkshopKPI(vehicleId: string, from: Date, to: Date): Promise<KPIAuditResult> {
        logger.info('\n🔧 AUDITANDO: Tiempo en Taller (Clave 0)');
        
        const result: KPIAuditResult = {
            kpiName: 'Tiempo en Taller (Clave 0)',
            status: 'OK',
            rawData: {},
            calculatedValue: null,
            expectedValue: null,
            formula: 'SUM(durationSeconds) FROM operational_state_segments WHERE clave = 0',
            discrepancies: [],
            recommendations: []
        };

        try {
            const sessions = await prisma.session.findMany({
                where: {
                    vehicleId,
                    startTime: { gte: from, lte: to }
                },
                select: { id: true }
            });

            const segments = await prisma.$queryRaw<Array<{
                clave: number;
                durationSeconds: number;
            }>>`
                SELECT clave, "durationSeconds"
                FROM operational_state_segments
                WHERE "sessionId" = ANY(${sessions.map(s => s.id)}::text[])
                AND clave = 0
            `;

            result.rawData.segments = segments.length;
            const totalSeconds = segments.reduce((sum, seg) => sum + Number(seg.durationSeconds), 0);
            const hours = Math.floor(totalSeconds / 3600);
            const minutes = Math.floor((totalSeconds % 3600) / 60);

            result.calculatedValue = {
                totalSeconds,
                formatted: `${hours}:${minutes.toString().padStart(2, '0')}`,
                hours,
                minutes
            };

            logger.info(`  ✓ Segmentos Clave 0: ${segments.length}`);
            logger.info(`  ✓ Tiempo total: ${result.calculatedValue.formatted}`);

        } catch (error: unknown) {
            const err = error as { message?: string };
            result.status = 'ERROR';
            result.discrepancies.push(`Error: ${err.message}`);
        }

        return result;
    }

    /**
     * AUDITORÍA 4: Eventos de Estabilidad por Severidad
     */
    async auditStabilityEventsKPI(vehicleId: string, from: Date, to: Date): Promise<KPIAuditResult> {
        logger.info('\n🚨 AUDITANDO: Eventos de Estabilidad por Severidad');
        
        const result: KPIAuditResult = {
            kpiName: 'Eventos de Estabilidad',
            status: 'OK',
            rawData: {},
            calculatedValue: null,
            expectedValue: null,
            formula: 'COUNT(*) FROM stability_events WHERE severity = X (GRAVE: SI<0.20, MODERADA: 0.20≤SI<0.35, LEVE: 0.35≤SI<0.50)',
            discrepancies: [],
            recommendations: []
        };

        try {
            // 1. Obtener sesiones
            const sessions = await prisma.session.findMany({
                where: {
                    vehicleId,
                    startTime: { gte: from, lte: to }
                },
                select: { id: true }
            });

            // 2. Obtener eventos con severity y details
            const events = await prisma.stability_events.findMany({
                where: {
                    session_id: { in: sessions.map(s => s.id) },
                    timestamp: { gte: from, lte: to }
                },
                select: {
                    id: true,
                    severity: true,
                    details: true,
                    timestamp: true
                }
            });

            result.rawData.totalEvents = events.length;
            logger.info(`  ✓ Eventos totales: ${events.length}`);

            // 3. Clasificar por severity
            let graves = 0;
            let moderadas = 0;
            let leves = 0;
            let sinSeverity = 0;
            let sinSI = 0;

            // Debug: Analizar TODOS los eventos para ver distribución de SI
            const siDistribution: { graves: number[], moderadas: number[], leves: number[], invalidos: number[] } = {
                graves: [],
                moderadas: [],
                leves: [],
                invalidos: []
            };

            logger.info(`  📊 Análisis completo de ${events.length} eventos:`);
            for (const event of events) {
                const details = event.details as Record<string, unknown> & { valores?: Record<string, unknown>; si?: unknown; SI?: unknown };
                const si = details?.valores?.si ?? details?.si ?? details?.SI ?? null;
                const normalizedSi = si !== null ? this.normalizeSI(si) : null;
                const severity = (event.severity || '').toString().toUpperCase();

                if (normalizedSi !== null) {
                    if (normalizedSi < 0.20) {
                        siDistribution.graves.push(normalizedSi);
                    } else if (normalizedSi >= 0.20 && normalizedSi < 0.35) {
                        siDistribution.moderadas.push(normalizedSi);
                    } else if (normalizedSi >= 0.35 && normalizedSi < 0.50) {
                        siDistribution.leves.push(normalizedSi);
                    } else {
                        siDistribution.invalidos.push(normalizedSi);
                    }
                }
            }

            logger.info(`    - Por SI: Graves: ${siDistribution.graves.length}, Moderadas: ${siDistribution.moderadas.length}, Leves: ${siDistribution.leves.length}, Inválidos (SI≥0.50): ${siDistribution.invalidos.length}`);
            logger.info(`    - Por Severity campo: ${events.filter(e => (e.severity || '').toString().toUpperCase() === 'GRAVE' || (e.severity || '').toString().toUpperCase() === 'G').length} graves, ${events.filter(e => (e.severity || '').toString().toUpperCase() === 'MODERADA' || (e.severity || '').toString().toUpperCase() === 'M').length} moderadas, ${events.filter(e => (e.severity || '').toString().toUpperCase() === 'LEVE' || (e.severity || '').toString().toUpperCase() === 'L').length} leves`);

            // Verificar si hay discrepancias entre SI y severity
            let discrepanciasSeverity = 0;
            for (const event of events) {
                const details = event.details as Record<string, unknown> & { valores?: Record<string, unknown>; si?: unknown; SI?: unknown };
                const si = details?.valores?.si ?? details?.si ?? details?.SI ?? null;
                const normalizedSi = si !== null ? this.normalizeSI(si) : null;
                const severity = (event.severity || '').toString().toUpperCase();

                if (normalizedSi !== null && severity) {
                    let expectedSeverity = '';
                    if (normalizedSi < 0.20) expectedSeverity = 'GRAVE';
                    else if (normalizedSi >= 0.20 && normalizedSi < 0.35) expectedSeverity = 'MODERADA';
                    else if (normalizedSi >= 0.35 && normalizedSi < 0.50) expectedSeverity = 'LEVE';

                    if (expectedSeverity && severity !== expectedSeverity && severity !== expectedSeverity.charAt(0)) {
                        discrepanciasSeverity++;
                    }
                }
            }

            if (discrepanciasSeverity > 0) {
                result.status = 'WARNING';
                result.discrepancies.push(`${discrepanciasSeverity} eventos con severity que no coincide con SI`);
            }

            for (const event of events) {
                const severity = (event.severity || '').toString().toUpperCase();

                if (severity === 'GRAVE' || severity === 'G') {
                    graves++;
                } else if (severity === 'MODERADA' || severity === 'M') {
                    moderadas++;
                } else if (severity === 'LEVE' || severity === 'L') {
                    leves++;
                } else {
                    // Fallback: calcular desde SI
                    const details = event.details as Record<string, unknown> & { valores?: Record<string, unknown>; si?: unknown; SI?: unknown };
                    const si = details?.valores?.si ?? details?.si ?? details?.SI ?? null;

                    if (si === null) {
                        sinSI++;
                        leves++; // Default a leve
                    } else {
                        const normalizedSi = this.normalizeSI(si);
                        if (normalizedSi < 0.20) {
                            graves++;
                        } else if (normalizedSi >= 0.20 && normalizedSi < 0.35) {
                            moderadas++;
                        } else if (normalizedSi >= 0.35 && normalizedSi < 0.50) {
                            leves++;
                        } else {
                            // SI >= 0.50 no debería ser evento, pero si está en BD lo contamos
                            leves++;
                        }
                        sinSeverity++;
                    }
                }
            }

            result.calculatedValue = {
                graves,
                moderadas,
                leves,
                total: events.length,
                sinSeverity,
                sinSI
            };

            logger.info(`  ✓ Graves: ${graves}`);
            logger.info(`  ✓ Moderadas: ${moderadas}`);
            logger.info(`  ✓ Leves: ${leves}`);

            if (sinSeverity > 0) {
                result.status = 'WARNING';
                result.discrepancies.push(`${sinSeverity} eventos sin campo severity, calculados desde SI`);
            }

            if (sinSI > 0) {
                result.status = 'WARNING';
                result.discrepancies.push(`${sinSI} eventos sin SI ni severity, contados como leves`);
            }

            // 4. Validar que los eventos tienen SI válido
            let eventosConSIInvalido = 0;
            for (const event of events) {
                const details = event.details as Record<string, unknown> & { valores?: Record<string, unknown>; si?: unknown; SI?: unknown };
                const si = details?.valores?.si ?? details?.si ?? details?.SI ?? null;
                if (si !== null) {
                    const normalizedSi = this.normalizeSI(si);
                    if (normalizedSi >= 0.50) {
                        eventosConSIInvalido++;
                    }
                }
            }

            if (eventosConSIInvalido > 0) {
                result.status = 'WARNING';
                result.discrepancies.push(`${eventosConSIInvalido} eventos con SI >= 0.50 (no deberían ser eventos)`);
            }

        } catch (error: unknown) {
            const err = error as { message?: string };
            result.status = 'ERROR';
            result.discrepancies.push(`Error: ${err.message}`);
        }

        return result;
    }

    /**
     * AUDITORÍA 5: Porcentaje Rotativo
     */
    async auditRotativoPercentageKPI(vehicleId: string, from: Date, to: Date): Promise<KPIAuditResult> {
        logger.info('\n🔄 AUDITANDO: Porcentaje Rotativo');
        
        const result: KPIAuditResult = {
            kpiName: 'Porcentaje Rotativo',
            status: 'OK',
            rawData: {},
            calculatedValue: null,
            expectedValue: null,
            formula: '(mediciones_rotativo_ON / total_mediciones) * 100',
            discrepancies: [],
            recommendations: []
        };

        try {
            const sessions = await prisma.session.findMany({
                where: {
                    vehicleId,
                    startTime: { gte: from, lte: to }
                },
                select: { id: true }
            });

            result.rawData.sessions = sessions.length;

            // Obtener mediciones de rotativo directamente
            const rotativoMeasurements = await prisma.rotativoMeasurement.findMany({
                where: {
                    sessionId: { in: sessions.map(s => s.id) }
                },
                select: {
                    state: true,
                    timestamp: true
                }
            });

            let totalMeasurements = rotativoMeasurements.length;
            let rotativoOnMeasurements = 0;

            for (const measurement of rotativoMeasurements) {
                const state = measurement.state;
                // state es String, puede ser: "0" (OFF), "1" (ON), "2" (otro estado)
                const stateNum = typeof state === 'string' ? parseInt(state, 10) : state;
                if (stateNum === 1 || state === '1' || state === 'ON' || state === true) {
                    rotativoOnMeasurements++;
                }
            }

            const percentage = totalMeasurements > 0
                ? Math.round((rotativoOnMeasurements / totalMeasurements) * 100 * 10) / 10
                : 0;

            result.calculatedValue = {
                percentage,
                rotativoOn: rotativoOnMeasurements,
                total: totalMeasurements
            };

            logger.info(`  ✓ Mediciones totales: ${totalMeasurements}`);
            logger.info(`  ✓ Rotativo ON: ${rotativoOnMeasurements}`);
            logger.info(`  ✓ Porcentaje: ${percentage}%`);

            if (totalMeasurements === 0) {
                result.status = 'WARNING';
                result.discrepancies.push('No hay mediciones de rotativo');
            }

        } catch (error: unknown) {
            const err = error as { message?: string };
            result.status = 'ERROR';
            result.discrepancies.push(`Error: ${err.message}`);
        }

        return result;
    }

    /**
     * AUDITORÍA 6: Flujo Completo - Subida → Persistencia → Cálculo
     */
    async auditUploadFlow(sessionId: string): Promise<FlowAuditResult> {
        logger.info('\n📤 AUDITANDO: Flujo de Subida');
        
        const result: FlowAuditResult = {
            flowName: 'Flujo de Subida de Datos',
            status: 'OK',
            steps: [],
            discrepancies: []
        };

        try {
            // Paso 1: Verificar sesión existe
            const session = await prisma.session.findUnique({
                where: { id: sessionId },
                select: {
                    id: true,
                    vehicleId: true,
                    startTime: true,
                    endTime: true,
                    organizationId: true
                }
            });

            if (!session) {
                result.status = 'ERROR';
                result.steps.push({
                    step: 'Sesión existe',
                    status: 'ERROR',
                    details: `Sesión ${sessionId} no encontrada`
                });
                return result;
            }

            result.steps.push({
                step: 'Sesión existe',
                status: 'OK',
                details: `Sesión ${sessionId} encontrada`
            });

            // Paso 2: Verificar GPS
            const gpsCount = await prisma.gpsMeasurement.count({
                where: { sessionId }
            });

            result.steps.push({
                step: 'GPS persistido',
                status: gpsCount > 0 ? 'OK' : 'WARNING',
                details: `${gpsCount} puntos GPS`
            });

            // Paso 3: Verificar Estabilidad
            const stabilityCount = await prisma.stabilityMeasurement.count({
                where: { sessionId }
            });

            result.steps.push({
                step: 'Estabilidad persistida',
                status: stabilityCount > 0 ? 'OK' : 'WARNING',
                details: `${stabilityCount} mediciones de estabilidad`
            });

            // Paso 4: Verificar Rotativo
            const rotativoCount = await prisma.rotativoMeasurement.count({
                where: { sessionId }
            });

            result.steps.push({
                step: 'Rotativo persistido',
                status: rotativoCount > 0 ? 'OK' : 'WARNING',
                details: `${rotativoCount} mediciones de rotativo`
            });

            // Paso 5: Verificar Segmentos Operacionales
            const segmentsCount = await prisma.$queryRaw<Array<{ count: bigint }>>`
                SELECT COUNT(*) as count
                FROM operational_state_segments
                WHERE "sessionId" = ${sessionId}
            `;

            const segments = Number(segmentsCount[0]?.count || 0);

            result.steps.push({
                step: 'Segmentos operacionales generados',
                status: segments > 0 ? 'OK' : 'WARNING',
                details: `${segments} segmentos`
            });

            // Paso 6: Verificar Eventos de Estabilidad
            const eventsCount = await prisma.$queryRaw<Array<{ count: bigint }>>`
                SELECT COUNT(*) as count
                FROM stability_events
                WHERE session_id = ${sessionId}
            `;

            const events = Number(eventsCount[0]?.count || 0);

            result.steps.push({
                step: 'Eventos de estabilidad generados',
                status: 'OK',
                details: `${events} eventos`
            });

            // Validaciones de integridad
            if (gpsCount === 0) {
                result.discrepancies.push('No hay puntos GPS - sesión inválida');
                result.status = 'ERROR';
            }

            if (segments === 0 && gpsCount > 0) {
                result.discrepancies.push('Hay GPS pero no hay segmentos operacionales generados');
                result.status = 'WARNING';
            }

        } catch (error: unknown) {
            const err = error as { message?: string };
            result.status = 'ERROR';
            result.discrepancies.push(`Error: ${err.message}`);
        }

        return result;
    }

    /**
     * Ejecuta todas las auditorías
     */
    async runFullAudit(vehicleId: string, from: Date, to: Date) {
        logger.info('🔍 INICIANDO AUDITORÍA EXHAUSTIVA DE KPIs');
        logger.info(`Vehículo: ${vehicleId}`);
        logger.info(`Período: ${from.toISOString()} - ${to.toISOString()}`);
        logger.info('='.repeat(80));

        // Auditorías de KPIs
        this.results.push(await this.auditDistanceKPI(vehicleId, from, to));
        this.results.push(await this.auditTimeInParkKPI(vehicleId, from, to));
        this.results.push(await this.auditTimeInWorkshopKPI(vehicleId, from, to));
        this.results.push(await this.auditStabilityEventsKPI(vehicleId, from, to));
        this.results.push(await this.auditRotativoPercentageKPI(vehicleId, from, to));

        // Auditorías de flujos (usar primera sesión encontrada)
        const firstSession = await prisma.session.findFirst({
            where: {
                vehicleId,
                startTime: { gte: from, lte: to }
            },
            select: { id: true }
        });

        if (firstSession) {
            this.flowResults.push(await this.auditUploadFlow(firstSession.id));
        }

        // Generar reporte
        this.generateReport();
    }

    /**
     * Genera reporte completo
     */
    private generateReport() {
        logger.info('\n' + '='.repeat(80));
        logger.info('📊 REPORTE DE AUDITORÍA');
        logger.info('='.repeat(80));

        const report = {
            timestamp: new Date().toISOString(),
            kpis: this.results,
            flows: this.flowResults,
            summary: {
                totalKPIs: this.results.length,
                okKPIs: this.results.filter(r => r.status === 'OK').length,
                warningKPIs: this.results.filter(r => r.status === 'WARNING').length,
                errorKPIs: this.results.filter(r => r.status === 'ERROR').length,
                totalFlows: this.flowResults.length,
                okFlows: this.flowResults.filter(f => f.status === 'OK').length,
                warningFlows: this.flowResults.filter(f => f.status === 'WARNING').length,
                errorFlows: this.flowResults.filter(f => f.status === 'ERROR').length
            }
        };

        // Guardar reporte
        const reportDir = join(__dirname, '../../../../docs/AUDITORIA');
        if (!fs.existsSync(reportDir)) {
            fs.mkdirSync(reportDir, { recursive: true });
        }
        const reportPath = join(reportDir, 'REPORTE_EXHAUSTIVO_KPIS.json');
        fs.writeFileSync(reportPath, JSON.stringify(report, null, 2));

        // Mostrar resumen
        logger.info('\n📋 RESUMEN:');
        logger.info(`  KPIs auditados: ${report.summary.totalKPIs}`);
        logger.info(`  ✅ OK: ${report.summary.okKPIs}`);
        logger.info(`  ⚠️  WARNING: ${report.summary.warningKPIs}`);
        logger.info(`  ❌ ERROR: ${report.summary.errorKPIs}`);
        logger.info(`\n  Flujos auditados: ${report.summary.totalFlows}`);
        logger.info(`  ✅ OK: ${report.summary.okFlows}`);
        logger.info(`  ⚠️  WARNING: ${report.summary.warningFlows}`);
        logger.info(`  ❌ ERROR: ${report.summary.errorFlows}`);

        // Mostrar discrepancias
        const allDiscrepancies = [
            ...this.results.flatMap(r => r.discrepancies.map(d => `[${r.kpiName}] ${d}`)),
            ...this.flowResults.flatMap(f => f.discrepancies.map(d => `[${f.flowName}] ${d}`))
        ];

        if (allDiscrepancies.length > 0) {
            logger.info('\n⚠️  DISCREPANCIAS ENCONTRADAS:');
            allDiscrepancies.forEach((d, i) => {
                logger.info(`  ${i + 1}. ${d}`);
            });
        }

        logger.info(`\n📄 Reporte completo guardado en: ${reportPath}`);
    }
}

// Ejecutar auditoría
async function main() {
    const auditor = new ExhaustiveKPIAuditor();

    // Parámetros: doback028, octubre 2025
    const vehicleId = '57fb462e-129a-4d4b-b6d2-414deadc5ba6';
    const from = new Date('2025-10-01T00:00:00Z');
    const to = new Date('2025-10-31T23:59:59Z');

    await auditor.runFullAudit(vehicleId, from, to);

    await prisma.$disconnect();
}

// Ejecutar si es el módulo principal
const isMainModule = import.meta.url === `file://${process.argv[1]}` || 
                     process.argv[1]?.endsWith('auditoria-exhaustiva-kpis.ts');

if (isMainModule) {
    main().catch(logger.error);
}

export { ExhaustiveKPIAuditor };

