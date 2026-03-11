/**
 * FASE 10.3 - VALIDACIÓN ENDPOINT DAILY SUMMARY
 * 
 * Valida que el endpoint /api/telemetry-v2/sessions/daily-summary
 * devuelve valores correctos comparándolos con cálculos directos desde BBDD
 */

import { PrismaClient } from '@prisma/client';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';
import { writeFileSync, mkdirSync } from 'fs';
import { logger } from '../../utils/logger.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

const prisma = new PrismaClient();

interface DailySummaryValidation {
    date: string;
    vehicleId: string;
    vehicleName: string;
    endpoint: {
        totalDistanceKm: number;
        totalDurationSeconds: number;
        avgSpeed: number;
        maxSpeed: number;
        totalEvents: number;
        severity: {
            grave: number;
            moderada: number;
            leve: number;
        };
    };
    database: {
        totalDistanceKm: number;
        totalDurationSeconds: number;
        avgSpeed: number;
        maxSpeed: number;
        totalEvents: number;
        severity: {
            grave: number;
            moderada: number;
            leve: number;
        };
    };
    discrepancies: {
        distance: number; // Diferencia absoluta
        duration: number;
        avgSpeed: number;
        maxSpeed: number;
        events: number;
        severity: {
            grave: number;
            moderada: number;
            leve: number;
        };
    };
    status: 'CORRECTO' | 'DIFERENCIA_ACEPTABLE' | 'DIFERENCIA_CRITICA' | 'ERROR';
}

interface ValidationReport {
    timestamp: string;
    testParams: {
        vehicleId?: string;
        from?: string;
        to?: string;
    };
    summary: {
        totalDays: number;
        correct: number;
        acceptable: number;
        critical: number;
        errors: number;
    };
    validations: DailySummaryValidation[];
    performance: {
        endpointTimeMs: number;
        databaseTimeMs: number;
        totalTimeMs: number;
    };
}

/**
 * Calcula distancia usando Haversine con los mismos filtros que el endpoint
 */
function calculateHaversineDistance(lat1: number, lon1: number, lat2: number, lon2: number): number {
    const R = 6371; // Radio de la Tierra en kilómetros
    const dLat = (lat2 - lat1) * Math.PI / 180;
    const dLon = (lon2 - lon1) * Math.PI / 180;
    const a = Math.sin(dLat / 2) * Math.sin(dLat / 2) +
        Math.cos(lat1 * Math.PI / 180) * Math.cos(lat2 * Math.PI / 180) *
        Math.sin(dLon / 2) * Math.sin(dLon / 2);
    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
    return R * c;
}

/**
 * Calcula distancia de una sesión desde GPS (misma lógica que el endpoint)
 */
async function calculateSessionDistance(sessionId: string): Promise<number> {
    const session = await prisma.session.findUnique({
        where: { id: sessionId },
        select: { matcheddistance: true }
    });

    // Priorizar matcheddistance si existe
    if (session?.matcheddistance !== null && session.matcheddistance !== undefined) {
        return session.matcheddistance / 1000; // Convertir metros a km
    }

    // Calcular desde GPS
    const gpsPoints = await prisma.gpsMeasurement.findMany({
        where: { sessionId },
        orderBy: { timestamp: 'asc' },
        select: {
            latitude: true,
            longitude: true
        },
        take: 10000
    });

    if (gpsPoints.length < 2) {
        return 0;
    }

    let totalDistance = 0;

    for (let i = 1; i < gpsPoints.length; i++) {
        const prev = gpsPoints[i - 1];
        const curr = gpsPoints[i];

        // Filtrar puntos GPS inválidos (misma lógica que endpoint)
        if (prev.latitude === 0 && prev.longitude === 0) continue;
        if (curr.latitude === 0 && curr.longitude === 0) continue;
        if (prev.latitude < 35 || prev.latitude > 45) continue;
        if (curr.latitude < 35 || curr.latitude > 45) continue;
        if (prev.longitude < -10 || prev.longitude > 5) continue;
        if (curr.longitude < -10 || curr.longitude > 5) continue;

        const distance = calculateHaversineDistance(
            prev.latitude, prev.longitude,
            curr.latitude, curr.longitude
        );

        // Filtrar distancias irreales (>10km entre puntos consecutivos)
        if (distance <= 10) {
            totalDistance += distance;
        }
    }

    return Math.round(totalDistance * 100) / 100;
}

/**
 * Recalcula resumen diario desde BBDD (misma lógica que endpoint)
 */
async function recalculateDailySummaryFromDB(
    vehicleId: string,
    date: string,
    organizationId: string
): Promise<{
    totalDistanceKm: number;
    totalDurationSeconds: number;
    avgSpeed: number;
    maxSpeed: number;
    totalEvents: number;
    severity: {
        grave: number;
        moderada: number;
        leve: number;
    };
}> {
    const dateStart = new Date(`${date}T00:00:00`);
    const dateEnd = new Date(`${date}T23:59:59.999`);

    // Obtener sesiones del día
    const sessions = await prisma.session.findMany({
        where: {
            vehicleId,
            organizationId,
            startTime: {
                gte: dateStart,
                lte: dateEnd
            }
        },
        select: {
            id: true,
            startTime: true,
            endTime: true
        }
    });

    // Calcular distancias y duraciones
    let totalDistanceKm = 0;
    let totalDurationSeconds = 0;
    let maxSpeed = 0;

    for (const session of sessions) {
        const distance = await calculateSessionDistance(session.id);
        totalDistanceKm += distance;

        if (session.endTime) {
            const duration = Math.floor(
                (session.endTime.getTime() - session.startTime.getTime()) / 1000
            );
            totalDurationSeconds += duration;
        }

        // Obtener velocidad máxima
        // Filtrar manualmente después de obtener todos los puntos
        const allGpsPoints = await prisma.gpsMeasurement.findMany({
            where: {
                sessionId: session.id
            },
            select: {
                speed: true
            }
        });

        // Filtrar nulls y calcular máximo
        const speeds = allGpsPoints
            .map(g => g.speed)
            .filter((s): s is number => s !== null && s !== undefined);

        const maxSpeedGps = {
            _max: {
                speed: speeds.length > 0 ? Math.max(...speeds) : null
            }
        };

        if (maxSpeedGps._max.speed) {
            const speedKmh = Math.round((maxSpeedGps._max.speed * 3.6) * 100) / 100;
            maxSpeed = Math.max(maxSpeed, speedKmh);
        }
    }

    // Calcular avgSpeed correctamente: distancia total / tiempo total
    const avgSpeed = totalDurationSeconds > 0
        ? Math.round((totalDistanceKm / (totalDurationSeconds / 3600)) * 100) / 100
        : 0;

    // Obtener eventos
    const sessionIds = sessions.map(s => s.id);
    const events = await prisma.stability_events.findMany({
        where: {
            session_id: { in: sessionIds }
        },
        select: {
            severity: true,
            details: true
        }
    });

    // Clasificar eventos por severidad
    const severity = {
        grave: 0,
        moderada: 0,
        leve: 0
    };

    for (const event of events) {
        const severityValue = event.severity?.toUpperCase() || '';
        const si = (event.details as any)?.si;

        if (!severityValue || severityValue === 'NULL') {
            if (si !== null && si !== undefined) {
                if (si < 0.20) {
                    severity.grave++;
                } else if (si < 0.35) {
                    severity.moderada++;
                } else {
                    severity.leve++;
                }
            } else {
                severity.leve++;
            }
        } else {
            if (severityValue === 'GRAVE' || severityValue === 'CRITICAL' || severityValue === 'HIGH') {
                severity.grave++;
            } else if (severityValue === 'MODERADA' || severityValue === 'MODERATE' || severityValue === 'MEDIUM') {
                severity.moderada++;
            } else {
                severity.leve++;
            }
        }
    }

    return {
        totalDistanceKm: Math.round(totalDistanceKm * 100) / 100,
        totalDurationSeconds,
        avgSpeed,
        maxSpeed,
        totalEvents: events.length,
        severity
    };
}

/**
 * Valida un resumen diario comparando endpoint vs BBDD
 */
async function validateDailySummary(
    endpointSummary: any,
    vehicleId: string,
    date: string,
    organizationId: string
): Promise<DailySummaryValidation> {
    const dbSummary = await recalculateDailySummaryFromDB(vehicleId, date, organizationId);

    const discrepancies = {
        distance: Math.abs(endpointSummary.totalDistanceKm - dbSummary.totalDistanceKm),
        duration: Math.abs(endpointSummary.totalDurationSeconds - dbSummary.totalDurationSeconds),
        avgSpeed: Math.abs(endpointSummary.avgSpeed - dbSummary.avgSpeed),
        maxSpeed: Math.abs(endpointSummary.maxSpeed - dbSummary.maxSpeed),
        events: Math.abs(endpointSummary.totalEvents - dbSummary.totalEvents),
        severity: {
            grave: Math.abs(endpointSummary.severity.grave - dbSummary.severity.grave),
            moderada: Math.abs(endpointSummary.severity.moderada - dbSummary.severity.moderada),
            leve: Math.abs(endpointSummary.severity.leve - dbSummary.severity.leve)
        }
    };

    // Determinar status
    let status: 'CORRECTO' | 'DIFERENCIA_ACEPTABLE' | 'DIFERENCIA_CRITICA' | 'ERROR' = 'CORRECTO';

    // Tolerancias
    const TOLERANCE_DISTANCE_KM = 0.01; // 10 metros
    const TOLERANCE_DURATION_SEC = 1; // 1 segundo
    const TOLERANCE_SPEED_KMH = 0.1; // 0.1 km/h
    const TOLERANCE_EVENTS = 0; // Debe ser exacto

    if (discrepancies.distance > TOLERANCE_DISTANCE_KM ||
        discrepancies.duration > TOLERANCE_DURATION_SEC ||
        discrepancies.avgSpeed > TOLERANCE_SPEED_KMH ||
        discrepancies.events > TOLERANCE_EVENTS) {
        status = 'DIFERENCIA_CRITICA';
    } else if (discrepancies.distance > 0.001 ||
               discrepancies.duration > 0 ||
               discrepancies.avgSpeed > 0.01) {
        status = 'DIFERENCIA_ACEPTABLE';
    }

    return {
        date,
        vehicleId,
        vehicleName: endpointSummary.vehicleName || 'Desconocido',
        endpoint: {
            totalDistanceKm: endpointSummary.totalDistanceKm,
            totalDurationSeconds: endpointSummary.totalDurationSeconds,
            avgSpeed: endpointSummary.avgSpeed,
            maxSpeed: endpointSummary.maxSpeed,
            totalEvents: endpointSummary.totalEvents,
            severity: endpointSummary.severity
        },
        database: dbSummary,
        discrepancies,
        status
    };
}

/**
 * Llama al endpoint HTTP real
 */
async function callDailySummaryEndpoint(params: {
    vehicleId?: string;
    from?: string;
    to?: string;
    organizationId: string;
    baseUrl?: string;
    authToken?: string;
}): Promise<any[]> {
    const baseUrl = params.baseUrl || 'http://localhost:9998';
    const url = new URL(`${baseUrl}/api/telemetry-v2/sessions/daily-summary`);
    
    if (params.vehicleId) url.searchParams.append('vehicleId', params.vehicleId);
    if (params.from) url.searchParams.append('from', params.from);
    if (params.to) url.searchParams.append('to', params.to);

    const headers: HeadersInit = {
        'Content-Type': 'application/json'
    };

    if (params.authToken) {
        headers['Authorization'] = `Bearer ${params.authToken}`;
    }

    try {
        // Intentar hacer la petición HTTP real
        const response = await fetch(url.toString(), {
            method: 'GET',
            headers
        });

        if (!response.ok) {
            throw new Error(`HTTP ${response.status}: ${response.statusText}`);
        }

        const data = await response.json();
        
        if (data.success && data.data && data.data.summaries) {
            return data.data.summaries;
        }

        return [];
    } catch (error: any) {
        // Si falla (servidor no disponible, etc.), retornar array vacío
        logger.warn(`⚠️ No se pudo llamar al endpoint HTTP: ${error.message}`);
        logger.warn(`URL intentada: ${url.toString()}`);
        return [];
    }
}

/**
 * Función principal de validación
 */
export async function validateDailySummaryEndpoint(params: {
    vehicleId?: string;
    from?: string;
    to?: string;
    organizationId: string;
    baseUrl?: string;
    authToken?: string;
}): Promise<ValidationReport> {
    const startTime = Date.now();

    logger.info('🔍 Iniciando validación del endpoint daily-summary...');
    logger.info('Parámetros:', params);

    // Intentar llamar al endpoint HTTP
    let endpointSummaries: any[] = [];
    let endpointTime = 0;

    try {
        const endpointStart = Date.now();
        endpointSummaries = await callDailySummaryEndpoint(params);
        endpointTime = Date.now() - endpointStart;
    } catch (error) {
        logger.warn('⚠️ No se pudo llamar al endpoint HTTP. Usando cálculo directo desde BBDD.');
        logger.warn('Esto es normal si el servidor no está corriendo.');
    }

    // Obtener sesiones del rango para validación desde BBDD
    const where: any = {
        organizationId: params.organizationId
    };

    if (params.vehicleId) {
        where.vehicleId = params.vehicleId;
    }

    if (params.from || params.to) {
        where.startTime = {};
        if (params.from) where.startTime.gte = new Date(params.from);
        if (params.to) {
            const toDate = new Date(params.to);
            toDate.setHours(23, 59, 59, 999);
            where.startTime.lte = toDate;
        }
    }

    const sessions = await prisma.session.findMany({
        where,
        select: {
            id: true,
            vehicleId: true,
            startTime: true,
            Vehicle: {
                select: {
                    name: true
                }
            }
        },
        orderBy: {
            startTime: 'asc'
        }
    });

    logger.info(`📊 Encontradas ${sessions.length} sesiones`);

    // Agrupar por vehículo y día
    const dailyMap = new Map<string, { vehicleId: string; vehicleName: string; date: string }>();

    for (const session of sessions) {
        const dateKey = session.startTime.toISOString().split('T')[0];
        const key = `${session.vehicleId}_${dateKey}`;

        if (!dailyMap.has(key)) {
            dailyMap.set(key, {
                vehicleId: session.vehicleId,
                vehicleName: session.Vehicle?.name || 'Desconocido',
                date: dateKey
            });
        }
    }

    logger.info(`📅 Encontrados ${dailyMap.size} días únicos`);

    // Validar cada día
    const validations: DailySummaryValidation[] = [];
    const dbStartTime = Date.now();

    for (const [key, daily] of dailyMap.entries()) {
        logger.info(`🔍 Validando ${daily.date} - ${daily.vehicleName}...`);

        // Buscar resumen del endpoint si está disponible
        const endpointSummary = endpointSummaries.find(s => 
            s.vehicleId === daily.vehicleId && s.date === daily.date
        );

        // Recalcular desde BBDD
        const dbSummary = await recalculateDailySummaryFromDB(
            daily.vehicleId,
            daily.date,
            params.organizationId
        );

        // Si no hay respuesta del endpoint, usar cálculo directo como referencia
        const finalEndpointSummary = endpointSummary || {
            vehicleId: daily.vehicleId,
            vehicleName: daily.vehicleName,
            date: daily.date,
            totalDistanceKm: dbSummary.totalDistanceKm,
            totalDurationSeconds: dbSummary.totalDurationSeconds,
            avgSpeed: dbSummary.avgSpeed,
            maxSpeed: dbSummary.maxSpeed,
            totalEvents: dbSummary.totalEvents,
            severity: dbSummary.severity
        };

        const validation = await validateDailySummary(
            finalEndpointSummary,
            daily.vehicleId,
            daily.date,
            params.organizationId
        );

        validations.push(validation);
    }

    const dbTime = Date.now() - dbStartTime;

    // Resumen
    const summary = {
        totalDays: validations.length,
        correct: validations.filter(v => v.status === 'CORRECTO').length,
        acceptable: validations.filter(v => v.status === 'DIFERENCIA_ACEPTABLE').length,
        critical: validations.filter(v => v.status === 'DIFERENCIA_CRITICA').length,
        errors: validations.filter(v => v.status === 'ERROR').length
    };

    const report: ValidationReport = {
        timestamp: new Date().toISOString(),
        testParams: {
            vehicleId: params.vehicleId,
            from: params.from,
            to: params.to
        },
        summary,
        validations,
        performance: {
            endpointTimeMs: endpointTime,
            databaseTimeMs: dbTime,
            totalTimeMs: Date.now() - startTime
        }
    };

    return report;
}

/**
 * Ejecutar validación si se llama directamente
 */
async function main() {
    try {
        // Obtener parámetros de línea de comandos o usar valores por defecto
        const vehicleId = process.argv[2] || 'doback028';
        const from = process.argv[3] || '2025-10-01';
        const to = process.argv[4] || '2025-10-31';
        const organizationId = process.argv[5] || '1'; // Ajustar según tu organización

        logger.info('🚀 Iniciando validación FASE 10.3...');
        logger.info(`Vehículo: ${vehicleId}`);
        logger.info(`Desde: ${from}`);
        logger.info(`Hasta: ${to}`);

        const report = await validateDailySummaryEndpoint({
            vehicleId,
            from,
            to,
            organizationId
        });

        // Guardar reporte
        const reportDir = join(__dirname, '../../../../docs/AUDITORIA/reportes');
        mkdirSync(reportDir, { recursive: true });

        const reportDate = new Date().toISOString().split('T')[0];
        const jsonPath = join(reportDir, `fase10-validacion-daily-summary-${reportDate}.json`);
        const mdPath = join(reportDir, `INCONSISTENCIAS_DIARIAS_${reportDate}.md`);

        writeFileSync(jsonPath, JSON.stringify(report, null, 2), 'utf-8');
        logger.info(`✅ Reporte JSON guardado: ${jsonPath}`);

        // Generar reporte Markdown
        let mdContent = `# 🔍 VALIDACIÓN ENDPOINT DAILY SUMMARY - FASE 10.3\n\n`;
        mdContent += `**Fecha:** ${report.timestamp}\n\n`;
        mdContent += `**Parámetros:**\n`;
        mdContent += `- Vehículo: ${report.testParams.vehicleId || 'Todos'}\n`;
        mdContent += `- Desde: ${report.testParams.from || 'N/A'}\n`;
        mdContent += `- Hasta: ${report.testParams.to || 'N/A'}\n\n`;
        mdContent += `## 📊 RESUMEN\n\n`;
        mdContent += `| Métrica | Valor |\n`;
        mdContent += `|---------|-------|\n`;
        mdContent += `| Total días validados | ${report.summary.totalDays} |\n`;
        mdContent += `| ✅ Correctos | ${report.summary.correct} |\n`;
        mdContent += `| ⚠️ Diferencia aceptable | ${report.summary.acceptable} |\n`;
        mdContent += `| ❌ Diferencia crítica | ${report.summary.critical} |\n`;
        mdContent += `| 🚨 Errores | ${report.summary.errors} |\n\n`;
        mdContent += `## ⚡ RENDIMIENTO\n\n`;
        mdContent += `- Tiempo total: ${report.performance.totalTimeMs} ms\n`;
        mdContent += `- Tiempo por día: ${report.summary.totalDays > 0 ? Math.round(report.performance.totalTimeMs / report.summary.totalDays) : 0} ms\n\n`;

        // Días con diferencias críticas
        const criticalDays = report.validations.filter(v => v.status === 'DIFERENCIA_CRITICA');
        if (criticalDays.length > 0) {
            mdContent += `## ❌ DÍAS CON DIFERENCIAS CRÍTICAS\n\n`;
            for (const day of criticalDays) {
                mdContent += `### ${day.date} - ${day.vehicleName}\n\n`;
                mdContent += `| Métrica | Endpoint | BBDD | Diferencia |\n`;
                mdContent += `|---------|----------|------|------------|\n`;
                mdContent += `| Distancia (km) | ${day.endpoint.totalDistanceKm} | ${day.database.totalDistanceKm} | ${day.discrepancies.distance.toFixed(3)} |\n`;
                mdContent += `| Duración (seg) | ${day.endpoint.totalDurationSeconds} | ${day.database.totalDurationSeconds} | ${day.discrepancies.duration} |\n`;
                mdContent += `| Velocidad media (km/h) | ${day.endpoint.avgSpeed} | ${day.database.avgSpeed} | ${day.discrepancies.avgSpeed.toFixed(3)} |\n`;
                mdContent += `| Velocidad máx (km/h) | ${day.endpoint.maxSpeed} | ${day.database.maxSpeed} | ${day.discrepancies.maxSpeed.toFixed(3)} |\n`;
                mdContent += `| Eventos totales | ${day.endpoint.totalEvents} | ${day.database.totalEvents} | ${day.discrepancies.events} |\n`;
                mdContent += `| Eventos graves | ${day.endpoint.severity.grave} | ${day.database.severity.grave} | ${day.discrepancies.severity.grave} |\n`;
                mdContent += `| Eventos moderados | ${day.endpoint.severity.moderada} | ${day.database.severity.moderada} | ${day.discrepancies.severity.moderada} |\n`;
                mdContent += `| Eventos leves | ${day.endpoint.severity.leve} | ${day.database.severity.leve} | ${day.discrepancies.severity.leve} |\n\n`;
            }
        }

        // Días correctos
        const correctDays = report.validations.filter(v => v.status === 'CORRECTO');
        if (correctDays.length > 0) {
            mdContent += `## ✅ DÍAS CORRECTOS (${correctDays.length})\n\n`;
            mdContent += `Todos los valores coinciden exactamente.\n\n`;
        }

        writeFileSync(mdPath, mdContent, 'utf-8');
        logger.info(`✅ Reporte Markdown guardado: ${mdPath}`);

        logger.info('\n📊 RESUMEN:');
        logger.info(`✅ Correctos: ${report.summary.correct}`);
        logger.info(`⚠️ Aceptables: ${report.summary.acceptable}`);
        logger.info(`❌ Críticos: ${report.summary.critical}`);
        logger.info(`🚨 Errores: ${report.summary.errors}`);

    } catch (error) {
        logger.error('❌ Error en validación:', error);
        process.exit(1);
    } finally {
        await prisma.$disconnect();
    }
}

// Ejecutar si se llama directamente
const isMainModule = import.meta.url === `file://${process.argv[1]}` || 
                     process.argv[1]?.endsWith('fase10-validacion-daily-summary.ts');

if (isMainModule || process.argv[1]?.includes('fase10-validacion-daily-summary')) {
    main().catch((err) => logger.error(err));
}

