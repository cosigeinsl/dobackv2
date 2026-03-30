/**
 * 🔍 AUDITORÍA COMPLETA DE FLUJOS - VALIDACIÓN PASO A PASO
 * 
 * Este script valida CADA FLUJO completo desde datos crudos hasta visualización:
 * 1. Subida → Parsing → Persistencia
 * 2. Generación de Segmentos
 * 3. Generación de Eventos
 * 4. Cálculo de KPIs
 * 5. Endpoints Backend
 * 6. Frontend (comparación)
 * 
 * Ejecutar: npx ts-node --esm backend/src/scripts/auditoria/auditoria-completa-flujos.ts
 */

import { PrismaClient } from '@prisma/client';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';
import * as fs from 'fs';
import { logger } from '../../utils/logger';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

const prisma = new PrismaClient();

interface FlowStepResult {
    step: string;
    status: 'OK' | 'ERROR' | 'WARNING';
    details: string;
    data?: Record<string, unknown>;
    discrepancies: string[];
}

interface FlowAuditResult {
    flowName: string;
    status: 'OK' | 'ERROR' | 'WARNING';
    steps: FlowStepResult[];
    summary: string;
}

class CompleteFlowAuditor {
    private results: FlowAuditResult[] = [];

    /**
     * FLUJO 1: Subida de Archivos → Parsing → Persistencia
     */
    async auditUploadFlow(sessionId: string): Promise<FlowAuditResult> {
        logger.info('\n📤 FLUJO 1: Subida de Archivos → Parsing → Persistencia');
        logger.info('='.repeat(80));

        const result: FlowAuditResult = {
            flowName: 'Subida de Archivos',
            status: 'OK',
            steps: [],
            summary: ''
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
                    organizationId: true,
                    sessionNumber: true
                }
            });

            if (!session) {
                result.status = 'ERROR';
                result.steps.push({
                    step: 'Sesión existe',
                    status: 'ERROR',
                    details: `Sesión ${sessionId} no encontrada`,
                    discrepancies: []
                });
                return result;
            }

            result.steps.push({
                step: 'Sesión existe',
                status: 'OK',
                details: `Sesión ${sessionId} (${session.sessionNumber}) encontrada`,
                data: { vehicleId: session.vehicleId, startTime: session.startTime },
                discrepancies: []
            });

            // Paso 2: Verificar GPS
            const gpsPoints = await prisma.gpsMeasurement.findMany({
                where: { sessionId },
                orderBy: { timestamp: 'asc' },
                select: {
                    id: true,
                    latitude: true,
                    longitude: true,
                    timestamp: true,
                    speed: true
                }
            });

            const gpsValid = gpsPoints.filter(p => 
                Math.abs(p.latitude) <= 90 && 
                Math.abs(p.longitude) <= 180 &&
                p.latitude !== 0 && p.longitude !== 0
            ).length;

            const gpsInvalid = gpsPoints.length - gpsValid;

            result.steps.push({
                step: 'GPS persistido',
                status: gpsPoints.length > 0 ? 'OK' : 'ERROR',
                details: `${gpsPoints.length} puntos GPS (${gpsValid} válidos, ${gpsInvalid} inválidos)`,
                data: { total: gpsPoints.length, valid: gpsValid, invalid: gpsInvalid },
                discrepancies: gpsInvalid > 0 ? [`${gpsInvalid} puntos GPS inválidos`] : []
            });

            // Paso 3: Verificar Estabilidad
            const stabilityMeasurements = await prisma.stabilityMeasurement.findMany({
                where: { sessionId },
                orderBy: { timestamp: 'asc' },
                select: {
                    id: true,
                    timestamp: true,
                    si: true
                },
                take: 100 // Muestra
            });

            const siValid = stabilityMeasurements.filter(m => {
                const si = Number(m.si);
                return !isNaN(si) && si >= 0 && si <= 1;
            }).length;

            result.steps.push({
                step: 'Estabilidad persistida',
                status: stabilityMeasurements.length > 0 ? 'OK' : 'WARNING',
                details: `${stabilityMeasurements.length} mediciones de estabilidad (muestra de 100)`,
                data: { siValid },
                discrepancies: []
            });

            // Paso 4: Verificar Rotativo
            const rotativoMeasurements = await prisma.rotativoMeasurement.findMany({
                where: { sessionId },
                orderBy: { timestamp: 'asc' },
                select: {
                    id: true,
                    timestamp: true,
                    state: true
                }
            });

            const rotativoStates = rotativoMeasurements.map(m => m.state);
            const uniqueStates = [...new Set(rotativoStates)];

            result.steps.push({
                step: 'Rotativo persistido',
                status: rotativoMeasurements.length > 0 ? 'OK' : 'WARNING',
                details: `${rotativoMeasurements.length} mediciones de rotativo (estados: ${uniqueStates.join(', ')})`,
                data: { states: uniqueStates },
                discrepancies: []
            });

            // Paso 5: Verificar CAN (si existe)
            const canMeasurements = await prisma.canMeasurement.count({
                where: { sessionId }
            });

            result.steps.push({
                step: 'CAN persistido',
                status: canMeasurements > 0 ? 'OK' : 'WARNING',
                details: `${canMeasurements} mediciones CAN`,
                discrepancies: []
            });

            // Validaciones de integridad
            if (gpsPoints.length === 0) {
                result.status = 'ERROR';
                result.steps[result.steps.length - 1].discrepancies.push('No hay puntos GPS - sesión inválida');
            }

            if (gpsInvalid > gpsPoints.length * 0.1) {
                result.status = 'WARNING';
                result.steps[result.steps.length - 1].discrepancies.push(`Más del 10% de GPS inválidos (${gpsInvalid}/${gpsPoints.length})`);
            }

        } catch (error: unknown) {
            const message = error instanceof Error ? error.message : String(error);
            result.status = 'ERROR';
            result.steps.push({
                step: 'Error general',
                status: 'ERROR',
                details: message,
                discrepancies: []
            });
        }

        return result;
    }

    /**
     * FLUJO 2: Generación de Segmentos Operacionales
     */
    async auditSegmentsGeneration(sessionId: string): Promise<FlowAuditResult> {
        logger.info('\n🔑 FLUJO 2: Generación de Segmentos Operacionales');
        logger.info('='.repeat(80));

        const result: FlowAuditResult = {
            flowName: 'Generación de Segmentos',
            status: 'OK',
            steps: [],
            summary: ''
        };

        try {
            // Paso 1: Verificar que hay GPS
            const gpsCount = await prisma.gpsMeasurement.count({
                where: { sessionId }
            });

            result.steps.push({
                step: 'GPS disponible',
                status: gpsCount > 0 ? 'OK' : 'ERROR',
                details: `${gpsCount} puntos GPS`,
                discrepancies: []
            });

            // Paso 2: Verificar segmentos generados
            const segments = await prisma.$queryRaw<Array<{
                clave: number;
                durationSeconds: number;
                startTime: Date;
                endTime: Date;
            }>>`
                SELECT clave, "durationSeconds", "startTime", "endTime"
                FROM operational_state_segments
                WHERE "sessionId" = ${sessionId}
                ORDER BY "startTime" ASC
            `;

            const segmentsArray = segments.map(s => ({
                clave: Number(s.clave),
                durationSeconds: Number(s.durationSeconds),
                startTime: s.startTime,
                endTime: s.endTime
            }));

            result.steps.push({
                step: 'Segmentos generados',
                status: segmentsArray.length > 0 ? 'OK' : 'WARNING',
                details: `${segmentsArray.length} segmentos operacionales`,
                data: {
                    byClave: segmentsArray.reduce((acc, seg) => {
                        acc[seg.clave] = (acc[seg.clave] || 0) + 1;
                        return acc;
                    }, {} as Record<number, number>)
                },
                discrepancies: []
            });

            // Paso 3: Validar distribución de claves
            const claveDistribution = segmentsArray.reduce((acc, seg) => {
                acc[seg.clave] = (acc[seg.clave] || 0) + seg.durationSeconds;
                return acc;
            }, {} as Record<number, number>);

            logger.info(`  📊 Distribución de claves (tiempo en segundos):`);
            Object.entries(claveDistribution).forEach(([clave, tiempo]) => {
                const horas = Math.floor(tiempo / 3600);
                const minutos = Math.floor((tiempo % 3600) / 60);
                logger.info(`    - Clave ${clave}: ${horas}:${minutos.toString().padStart(2, '0')} (${tiempo} seg)`);
            });

            // Paso 4: Validar que no hay solapamientos
            let overlaps = 0;
            for (let i = 1; i < segmentsArray.length; i++) {
                const prev = segmentsArray[i - 1];
                const curr = segmentsArray[i];
                if (new Date(curr.startTime) < new Date(prev.endTime)) {
                    overlaps++;
                }
            }

            if (overlaps > 0) {
                result.status = 'WARNING';
                result.steps[result.steps.length - 1].discrepancies.push(`${overlaps} segmentos solapados`);
            }

            // Paso 5: Validar que la duración coincide con startTime - endTime
            let durationMismatches = 0;
            for (const seg of segmentsArray) {
                const calculatedDuration = Math.floor(
                    (new Date(seg.endTime).getTime() - new Date(seg.startTime).getTime()) / 1000
                );
                const storedDuration = seg.durationSeconds;
                const diff = Math.abs(calculatedDuration - storedDuration);

                if (diff > 1) {
                    durationMismatches++;
                }
            }

            if (durationMismatches > 0) {
                result.status = 'WARNING';
                result.steps[result.steps.length - 1].discrepancies.push(`${durationMismatches} segmentos con duración inconsistente`);
            }

            // Paso 6: Verificar que cubre todo el período de la sesión
            const session = await prisma.session.findUnique({
                where: { id: sessionId },
                select: { startTime: true, endTime: true }
            });

            if (session && segmentsArray.length > 0) {
                const firstSegment = segmentsArray[0];
                const lastSegment = segmentsArray[segmentsArray.length - 1];
                const sessionDuration = session.endTime 
                    ? Math.floor((session.endTime.getTime() - session.startTime.getTime()) / 1000)
                    : 0;
                const segmentsDuration = segmentsArray.reduce((sum, seg) => sum + seg.durationSeconds, 0);
                const coverage = sessionDuration > 0 ? (segmentsDuration / sessionDuration) * 100 : 0;

                result.steps.push({
                    step: 'Cobertura temporal',
                    status: coverage > 80 ? 'OK' : 'WARNING',
                    details: `Cobertura: ${coverage.toFixed(1)}% (sesión: ${sessionDuration}s, segmentos: ${segmentsDuration}s)`,
                    data: { coverage, sessionDuration, segmentsDuration },
                    discrepancies: coverage < 80 ? [`Cobertura <80%: ${coverage.toFixed(1)}%`] : []
                });
            }

        } catch (error: unknown) {
            const message = error instanceof Error ? error.message : String(error);
            result.status = 'ERROR';
            result.steps.push({
                step: 'Error general',
                status: 'ERROR',
                details: message,
                discrepancies: []
            });
        }

        return result;
    }

    /**
     * FLUJO 3: Generación de Eventos de Estabilidad
     */
    async auditEventsGeneration(sessionId: string): Promise<FlowAuditResult> {
        logger.info('\n🚨 FLUJO 3: Generación de Eventos de Estabilidad');
        logger.info('='.repeat(80));

        const result: FlowAuditResult = {
            flowName: 'Generación de Eventos',
            status: 'OK',
            steps: [],
            summary: ''
        };

        try {
            // Paso 1: Verificar que hay mediciones de estabilidad
            const stabilityCount = await prisma.stabilityMeasurement.count({
                where: { sessionId }
            });

            result.steps.push({
                step: 'Mediciones de estabilidad',
                status: stabilityCount > 0 ? 'OK' : 'ERROR',
                details: `${stabilityCount} mediciones de estabilidad`,
                discrepancies: []
            });

            // Paso 2: Obtener eventos generados
            const events = await prisma.stability_events.findMany({
                where: { session_id: sessionId },
                select: {
                    id: true,
                    timestamp: true,
                    type: true,
                    severity: true,
                    details: true
                },
                orderBy: { timestamp: 'asc' }
            });

            result.steps.push({
                step: 'Eventos generados',
                status: 'OK',
                details: `${events.length} eventos de estabilidad`,
                data: { total: events.length },
                discrepancies: []
            });

            // Paso 3: Validar que todos los eventos tienen SI < 0.50
            let eventosConSIInvalido = 0;
            const siValues: number[] = [];

            for (const event of events) {
                const details = event.details as Record<string, unknown>;
                const si = details?.valores?.si ?? details?.si ?? details?.SI ?? null;
                
                if (si !== null) {
                    const normalizedSi = this.normalizeSI(si);
                    siValues.push(normalizedSi);
                    
                    if (normalizedSi >= 0.50) {
                        eventosConSIInvalido++;
                    }
                }
            }

            if (eventosConSIInvalido > 0) {
                result.status = 'WARNING';
                result.steps[result.steps.length - 1].discrepancies.push(`${eventosConSIInvalido} eventos con SI >= 0.50 (no deberían ser eventos)`);
            }

            // Paso 4: Validar distribución de severidad
            const severityDistribution = {
                graves: 0,
                moderadas: 0,
                leves: 0,
                sinSeverity: 0
            };

            for (const event of events) {
                const severity = (event.severity || '').toString().toUpperCase();
                if (severity === 'GRAVE' || severity === 'G') {
                    severityDistribution.graves++;
                } else if (severity === 'MODERADA' || severity === 'M') {
                    severityDistribution.moderadas++;
                } else if (severity === 'LEVE' || severity === 'L') {
                    severityDistribution.leves++;
                } else {
                    severityDistribution.sinSeverity++;
                }
            }

            logger.info(`  📊 Distribución de severidad:`);
            logger.info(`    - Graves: ${severityDistribution.graves}`);
            logger.info(`    - Moderadas: ${severityDistribution.moderadas}`);
            logger.info(`    - Leves: ${severityDistribution.leves}`);
            logger.info(`    - Sin severity: ${severityDistribution.sinSeverity}`);

            if (siValues.length > 0) {
                const minSI = Math.min(...siValues);
                const maxSI = Math.max(...siValues);
                const avgSI = siValues.reduce((a, b) => a + b, 0) / siValues.length;
                logger.info(`  📊 Estadísticas de SI: Min: ${minSI.toFixed(3)}, Max: ${maxSI.toFixed(3)}, Promedio: ${avgSI.toFixed(3)}`);
            }

            result.steps.push({
                step: 'Distribución de severidad',
                status: severityDistribution.sinSeverity > 0 ? 'WARNING' : 'OK',
                details: `Graves: ${severityDistribution.graves}, Moderadas: ${severityDistribution.moderadas}, Leves: ${severityDistribution.leves}`,
                data: severityDistribution,
                discrepancies: severityDistribution.sinSeverity > 0 ? [`${severityDistribution.sinSeverity} eventos sin severity`] : []
            });

            // Paso 5: Validar que severity coincide con SI
            let discrepanciasSeverity = 0;
            for (const event of events) {
                const details = event.details as Record<string, unknown>;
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
                result.steps[result.steps.length - 1].discrepancies.push(`${discrepanciasSeverity} eventos con severity que no coincide con SI`);
            }

        } catch (error: unknown) {
            const message = error instanceof Error ? error.message : String(error);
            result.status = 'ERROR';
            result.steps.push({
                step: 'Error general',
                status: 'ERROR',
                details: message,
                discrepancies: []
            });
        }

        return result;
    }

    /**
     * FLUJO 4: Cálculo de KPIs desde Datos
     */
    async auditKPICalculation(vehicleId: string, from: Date, to: Date): Promise<FlowAuditResult> {
        logger.info('\n📊 FLUJO 4: Cálculo de KPIs desde Datos');
        logger.info('='.repeat(80));

        const result: FlowAuditResult = {
            flowName: 'Cálculo de KPIs',
            status: 'OK',
            steps: [],
            summary: ''
        };

        try {
            // Paso 1: Obtener sesiones
            const sessions = await prisma.session.findMany({
                where: {
                    vehicleId,
                    startTime: { gte: from, lte: to }
                },
                select: { id: true, startTime: true, endTime: true }
            });

            result.steps.push({
                step: 'Sesiones obtenidas',
                status: sessions.length > 0 ? 'OK' : 'ERROR',
                details: `${sessions.length} sesiones en el período`,
                discrepancies: []
            });

            // Paso 2: Calcular distancia desde GPS
            const gpsPoints = await prisma.gpsMeasurement.findMany({
                where: {
                    sessionId: { in: sessions.map(s => s.id) }
                },
                orderBy: { timestamp: 'asc' },
                select: {
                    latitude: true,
                    longitude: true
                }
            });

            let distance = 0;
            for (let i = 1; i < gpsPoints.length; i++) {
                const p1 = gpsPoints[i - 1];
                const p2 = gpsPoints[i];
                const dist = this.haversineDistance(p1.latitude, p1.longitude, p2.latitude, p2.longitude);
                if (dist <= 100) { // Filtrar saltos
                    distance += dist;
                }
            }

            result.steps.push({
                step: 'Distancia calculada',
                status: 'OK',
                details: `${distance.toFixed(2)} km desde ${gpsPoints.length} puntos GPS`,
                data: { distance, gpsPoints: gpsPoints.length },
                discrepancies: []
            });

            // Paso 3: Calcular tiempos desde segmentos
            const segments = await prisma.$queryRaw<Array<{
                clave: number;
                durationSeconds: number;
            }>>`
                SELECT clave, SUM("durationSeconds") as "durationSeconds"
                FROM operational_state_segments
                WHERE "sessionId" = ANY(${sessions.map(s => s.id)}::text[])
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

            result.steps.push({
                step: 'Tiempos desde segmentos',
                status: 'OK',
                details: `Clave 0: ${this.formatDuration(tiempos.clave0)}, Clave 1: ${this.formatDuration(tiempos.clave1)}, Clave 2: ${this.formatDuration(tiempos.clave2)}, Clave 3: ${this.formatDuration(tiempos.clave3)}, Clave 5: ${this.formatDuration(tiempos.clave5)}`,
                data: tiempos,
                discrepancies: []
            });

            // Paso 4: Calcular eventos desde stability_events
            const events = await prisma.stability_events.findMany({
                where: {
                    session_id: { in: sessions.map(s => s.id) },
                    timestamp: { gte: from, lte: to }
                },
                select: {
                    severity: true,
                    details: true
                }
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
                    // Fallback desde SI si no hay severity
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

            result.steps.push({
                step: 'Eventos calculados',
                status: 'OK',
                details: `Graves: ${eventosPorSeveridad.graves}, Moderadas: ${eventosPorSeveridad.moderadas}, Leves: ${eventosPorSeveridad.leves}`,
                data: eventosPorSeveridad,
                discrepancies: []
            });

        } catch (error: unknown) {
            const message = error instanceof Error ? error.message : String(error);
            result.status = 'ERROR';
            result.steps.push({
                step: 'Error general',
                status: 'ERROR',
                details: message,
                discrepancies: []
            });
        }

        return result;
    }

    /**
     * FLUJO 5: Comparación Backend vs Frontend
     */
    async auditBackendFrontendAlignment(vehicleId: string, from: Date, to: Date): Promise<FlowAuditResult> {
        logger.info('\n🔄 FLUJO 5: Comparación Backend vs Frontend');
        logger.info('='.repeat(80));

        const result: FlowAuditResult = {
            flowName: 'Backend vs Frontend',
            status: 'OK',
            steps: [],
            summary: ''
        };

        try {
            // Este flujo requiere acceso al frontend, por ahora validamos que el backend
            // calcula correctamente y documentamos qué debería mostrar el frontend

            const sessions = await prisma.session.findMany({
                where: {
                    vehicleId,
                    startTime: { gte: from, lte: to }
                },
                select: { id: true }
            });

            // Calcular KPIs como lo hace el backend
            const kpis = {
                distancia: 0,
                tiempoParque: 0,
                tiempoTaller: 0,
                eventosGraves: 0,
                eventosModeradas: 0,
                eventosLeves: 0
            };

            // Distancia
            const gpsPoints = await prisma.gpsMeasurement.findMany({
                where: { sessionId: { in: sessions.map(s => s.id) } },
                orderBy: { timestamp: 'asc' },
                select: { latitude: true, longitude: true }
            });

            for (let i = 1; i < gpsPoints.length; i++) {
                const dist = this.haversineDistance(
                    gpsPoints[i - 1].latitude,
                    gpsPoints[i - 1].longitude,
                    gpsPoints[i].latitude,
                    gpsPoints[i].longitude
                );
                if (dist <= 100) kpis.distancia += dist;
            }

            // Tiempos
            const segments = await prisma.$queryRaw<Array<{
                clave: number;
                durationSeconds: number;
            }>>`
                SELECT clave, SUM("durationSeconds") as "durationSeconds"
                FROM operational_state_segments
                WHERE "sessionId" = ANY(${sessions.map(s => s.id)}::text[])
                GROUP BY clave
            `;

            for (const seg of segments) {
                const clave = Number(seg.clave);
                const tiempo = Number(seg.durationSeconds);
                if (clave === 1) kpis.tiempoParque = tiempo;
                if (clave === 0) kpis.tiempoTaller = tiempo;
            }

            // Eventos
            const events = await prisma.stability_events.findMany({
                where: {
                    session_id: { in: sessions.map(s => s.id) },
                    timestamp: { gte: from, lte: to }
                },
                select: { severity: true, details: true }
            });

            for (const event of events) {
                const severity = (event.severity || '').toString().toUpperCase();
                if (severity === 'GRAVE' || severity === 'G') {
                    kpis.eventosGraves++;
                } else if (severity === 'MODERADA' || severity === 'M') {
                    kpis.eventosModeradas++;
                } else {
                    const details = event.details as Record<string, unknown>;
                    const si = details?.valores?.si ?? details?.si ?? details?.SI ?? null;
                    if (si !== null) {
                        const normalizedSi = this.normalizeSI(si);
                        if (normalizedSi < 0.20) kpis.eventosGraves++;
                        else if (normalizedSi >= 0.20 && normalizedSi < 0.35) kpis.eventosModeradas++;
                        else if (normalizedSi >= 0.35 && normalizedSi < 0.50) kpis.eventosLeves++;
                    } else {
                        kpis.eventosLeves++;
                    }
                }
            }

            result.steps.push({
                step: 'KPIs calculados (Backend)',
                status: 'OK',
                details: `Distancia: ${kpis.distancia.toFixed(2)} km, Parque: ${this.formatDuration(kpis.tiempoParque)}, Taller: ${this.formatDuration(kpis.tiempoTaller)}, Eventos: ${kpis.eventosGraves} graves, ${kpis.eventosModeradas} moderadas, ${kpis.eventosLeves} leves`,
                data: kpis,
                discrepancies: []
            });

            result.steps.push({
                step: 'Frontend debe mostrar',
                status: 'OK',
                details: 'El frontend debe mostrar exactamente estos valores sin calcular nada',
                data: { note: 'Frontend solo visualiza, no calcula' },
                discrepancies: []
            });

        } catch (error: unknown) {
            const message = error instanceof Error ? error.message : String(error);
            result.status = 'ERROR';
            result.steps.push({
                step: 'Error general',
                status: 'ERROR',
                details: message,
                discrepancies: []
            });
        }

        return result;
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
     * Calcula distancia Haversine
     */
    private haversineDistance(lat1: number, lon1: number, lat2: number, lon2: number): number {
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
     * Formatea duración
     */
    private formatDuration(seconds: number): string {
        const hours = Math.floor(seconds / 3600);
        const minutes = Math.floor((seconds % 3600) / 60);
        return `${hours}:${minutes.toString().padStart(2, '0')}`;
    }

    /**
     * Ejecuta todas las auditorías de flujos
     */
    async runFullFlowAudit(vehicleId: string, from: Date, to: Date) {
        logger.info('🔍 INICIANDO AUDITORÍA COMPLETA DE FLUJOS');
        logger.info(`Vehículo: ${vehicleId}`);
        logger.info(`Período: ${from.toISOString()} - ${to.toISOString()}`);
        logger.info('='.repeat(80));

        // Obtener primera sesión para auditorías de flujo
        const firstSession = await prisma.session.findFirst({
            where: {
                vehicleId,
                startTime: { gte: from, lte: to }
            },
            select: { id: true }
        });

        if (firstSession) {
            this.results.push(await this.auditUploadFlow(firstSession.id));
            this.results.push(await this.auditSegmentsGeneration(firstSession.id));
            this.results.push(await this.auditEventsGeneration(firstSession.id));
        }

        this.results.push(await this.auditKPICalculation(vehicleId, from, to));
        this.results.push(await this.auditBackendFrontendAlignment(vehicleId, from, to));

        this.generateReport();
    }

    /**
     * Genera reporte
     */
    private generateReport() {
        logger.info('\n' + '='.repeat(80));
        logger.info('📊 REPORTE DE AUDITORÍA DE FLUJOS');
        logger.info('='.repeat(80));

        const report = {
            timestamp: new Date().toISOString(),
            flows: this.results,
            summary: {
                totalFlows: this.results.length,
                okFlows: this.results.filter(f => f.status === 'OK').length,
                warningFlows: this.results.filter(f => f.status === 'WARNING').length,
                errorFlows: this.results.filter(f => f.status === 'ERROR').length
            }
        };

        // Guardar reporte
        const reportDir = join(__dirname, '../../../../docs/AUDITORIA');
        if (!fs.existsSync(reportDir)) {
            fs.mkdirSync(reportDir, { recursive: true });
        }
        const reportPath = join(reportDir, 'REPORTE_FLUJOS_COMPLETOS.json');
        fs.writeFileSync(reportPath, JSON.stringify(report, null, 2));

        // Mostrar resumen
        logger.info('\n📋 RESUMEN:');
        logger.info(`  Flujos auditados: ${report.summary.totalFlows}`);
        logger.info(`  ✅ OK: ${report.summary.okFlows}`);
        logger.warn(`  ⚠️  WARNING: ${report.summary.warningFlows}`);
        logger.info(`  ❌ ERROR: ${report.summary.errorFlows}`);

        // Mostrar discrepancias
        const allDiscrepancies = this.results.flatMap(f => 
            f.steps.flatMap(s => s.discrepancies.map(d => `[${f.flowName} - ${s.step}] ${d}`))
        );

        if (allDiscrepancies.length > 0) {
            logger.warn('\n⚠️  DISCREPANCIAS ENCONTRADAS:');
            allDiscrepancies.forEach((d, i) => {
                logger.warn(`  ${i + 1}. ${d}`);
            });
        }

        logger.info(`\n📄 Reporte completo guardado en: ${reportPath}`);
    }
}

// Ejecutar auditoría
async function main() {
    const auditor = new CompleteFlowAuditor();

    // Parámetros: doback028, octubre 2025
    const vehicleId = '57fb462e-129a-4d4b-b6d2-414deadc5ba6';
    const from = new Date('2025-10-01T00:00:00Z');
    const to = new Date('2025-10-31T23:59:59Z');

    await auditor.runFullFlowAudit(vehicleId, from, to);

    await prisma.$disconnect();
}

const isMainModule = import.meta.url === `file://${process.argv[1]}` || 
                     process.argv[1]?.endsWith('auditoria-completa-flujos.ts');

if (isMainModule) {
    main().catch((err) => logger.error(err));
}

export { CompleteFlowAuditor };

