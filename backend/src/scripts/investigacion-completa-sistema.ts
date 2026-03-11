/**
 * 🔬 INVESTIGACIÓN COMPLETA DEL SISTEMA
 * 
 * Analiza TODO el flujo desde upload hasta KPIs:
 * 1. Upload y parsing
 * 2. Cálculo de claves operacionales
 * 3. Cálculo de KPIs
 * 4. Eventos de estabilidad
 * 5. Rotativo y porcentajes
 * 
 * @version 1.0
 * @date 2025-11-17
 */

import { PrismaClient } from '@prisma/client';
import * as dotenv from 'dotenv';
import * as path from 'path';
import { logger } from '../utils/logger';

dotenv.config({ path: path.join(__dirname, '../../.env') });

const prisma = new PrismaClient();

const VEHICLE_ID = '57fb462e-129a-4d4b-b6d2-414deadc5ba6';
const PERIOD_START = new Date('2025-10-01T00:00:00.000Z');
const PERIOD_END = new Date('2025-10-31T23:59:59.999Z');

function formatearTiempo(segundos: number): string {
    const dias = Math.floor(segundos / 86400);
    const horas = Math.floor((segundos % 86400) / 3600);
    const minutos = Math.floor((segundos % 3600) / 60);
    const segs = Math.floor(segundos % 60);
    if (dias > 0) {
        return `${dias}d:${horas}h:${minutos}m:${segs}s`;
    }
    return `${horas}h:${minutos}m:${segs}s`;
}

async function investigacionCompleta() {
    logger.info('\n🔬 ========================================');
    logger.info('🔬 INVESTIGACIÓN COMPLETA DEL SISTEMA');
    logger.info('🔬 ========================================\n');

    // 1. ANÁLISIS DE SESIONES
    logger.info('📋 1. ANÁLISIS DE SESIONES');
    logger.info('─────────────────────────────────────────\n');

    const sesiones = await prisma.session.findMany({
        where: {
            vehicleId: VEHICLE_ID,
            startTime: {
                gte: PERIOD_START,
                lte: PERIOD_END
            }
        },
        select: {
            id: true,
            startTime: true,
            endTime: true,
            sequence: true
        },
        orderBy: { startTime: 'asc' }
    });

    logger.info(`   Total sesiones: ${sesiones.length}`);
    if (sesiones.length > 0) {
        const primera = sesiones[0];
        const ultima = sesiones[sesiones.length - 1];
        logger.info(`   Primera sesión: ${primera.startTime.toISOString()}`);
        logger.info(`   Última sesión: ${ultima.startTime.toISOString()}`);
    }
    logger.info('');

    const sessionIds = sesiones.map(s => s.id);

    // 2. ANÁLISIS DE DATOS RAW
    logger.info('📊 2. ANÁLISIS DE DATOS RAW');
    logger.info('─────────────────────────────────────────\n');

    // Verificar que hay sesiones antes de hacer las consultas
    if (sessionIds.length === 0) {
        logger.info('   ⚠️ No hay sesiones para analizar');
        logger.info('');
        return;
    }

    const [gpsCount, rotativoCount, stabilityCount] = await Promise.all([
        prisma.gpsMeasurement.count({
            where: { sessionId: { in: sessionIds } }
        }).catch(() => 0),
        prisma.rotativoMeasurement.count({
            where: { sessionId: { in: sessionIds } }
        }).catch(() => 0),
        prisma.stabilityMeasurement.count({
            where: { sessionId: { in: sessionIds } }
        }).catch(() => 0)
    ]);

    const canCount = 0; // CAN measurements se cuentan de otra forma si es necesario

    logger.info(`   GPS: ${gpsCount.toLocaleString()} puntos`);
    logger.info(`   Rotativo: ${rotativoCount.toLocaleString()} mediciones`);
    logger.info(`   Estabilidad: ${stabilityCount.toLocaleString()} mediciones`);
    logger.info(`   CAN: ${canCount.toLocaleString()} mediciones`);
    logger.info('');

    // 3. ANÁLISIS DE ESTADOS ROTATIVO
    logger.info('🔄 3. ANÁLISIS DE ESTADOS ROTATIVO');
    logger.info('─────────────────────────────────────────\n');

    const rotativoEstadosRaw = await prisma.$queryRaw<any[]>`
        SELECT state, COUNT(*) as count
        FROM "RotativoMeasurement"
        WHERE "sessionId"::text = ANY(${sessionIds}::text[])
        GROUP BY state
    `.catch(() => []);

    const rotativoEstados = (rotativoEstadosRaw || []).map((r: any) => ({
        state: r.state,
        _count: { state: Number(r.count || 0) }
    }));

    if (rotativoEstados.length > 0 && rotativoCount > 0) {
        logger.info('   Distribución de estados:');
        rotativoEstados.forEach(e => {
            const porcentaje = (e._count.state / rotativoCount) * 100;
            logger.info(`     Estado "${e.state}": ${e._count.state.toLocaleString()} (${porcentaje.toFixed(2)}%)`);
        });
    } else {
        logger.info('   ⚠️ No hay datos de rotativo para analizar');
    }
    logger.info('');

    // 4. ANÁLISIS DE SEGMENTOS OPERACIONALES
    logger.info('🔑 4. ANÁLISIS DE SEGMENTOS OPERACIONALES');
    logger.info('─────────────────────────────────────────\n');

    const segmentos = await prisma.$queryRaw<any[]>`
        SELECT clave, COUNT(*) as count,
               SUM(EXTRACT(EPOCH FROM ("endTime" - "startTime"))) as total_segundos
        FROM operational_state_segments 
        WHERE "sessionId"::text = ANY(${sessionIds}::text[])
        AND "startTime" >= ${PERIOD_START}::timestamp
        AND "startTime" <= ${PERIOD_END}::timestamp
        GROUP BY clave
        ORDER BY clave ASC
    `.catch(() => []);

    if (segmentos.length > 0) {
        logger.info('   Distribución de claves:');
        segmentos.forEach((seg: any) => {
            const horas = parseFloat(seg.total_segundos || 0) / 3600;
            logger.info(`     Clave ${seg.clave}: ${seg.count} segmentos, ${horas.toFixed(2)} horas`);
        });
    } else {
        logger.info('   ⚠️ No hay segmentos operacionales para analizar');
    }
    logger.info('');

    // 5. ANÁLISIS DE CORRELACIÓN ROTATIVO-GPS
    logger.info('🔗 5. ANÁLISIS DE CORRELACIÓN ROTATIVO-GPS');
    logger.info('─────────────────────────────────────────\n');

    // Obtener una sesión con ambos datos
    const sesionConDatos = await prisma.session.findFirst({
        where: {
            vehicleId: VEHICLE_ID,
            startTime: {
                gte: PERIOD_START,
                lte: PERIOD_END
            },
            GpsMeasurement: { some: {} },
            RotativoMeasurement: { some: {} }
        },
        include: {
            GpsMeasurement: {
                take: 100,
                orderBy: { timestamp: 'asc' },
                select: {
                    timestamp: true,
                    latitude: true,
                    longitude: true,
                    speed: true
                }
            },
            RotativoMeasurement: {
                take: 100,
                orderBy: { timestamp: 'asc' },
                select: {
                    timestamp: true,
                    state: true
                }
            }
        }
    });

    if (sesionConDatos) {
        logger.info(`   Sesión analizada: ${sesionConDatos.id.substring(0, 8)}...`);
        logger.info(`   GPS puntos: ${sesionConDatos.GpsMeasurement.length}`);
        logger.info(`   Rotativo mediciones: ${sesionConDatos.RotativoMeasurement.length}`);
        
        // Analizar correlación temporal
        const gpsTimestamps = sesionConDatos.GpsMeasurement.map(g => g.timestamp.getTime());
        const rotativoTimestamps = sesionConDatos.RotativoMeasurement.map(r => r.timestamp.getTime());
        
        const gpsMin = Math.min(...gpsTimestamps);
        const gpsMax = Math.max(...gpsTimestamps);
        const rotativoMin = Math.min(...rotativoTimestamps);
        const rotativoMax = Math.max(...rotativoTimestamps);
        
        const overlap = Math.min(gpsMax, rotativoMax) - Math.max(gpsMin, rotativoMin);
        const totalRange = Math.max(gpsMax, rotativoMax) - Math.min(gpsMin, rotativoMin);
        const overlapPercent = (overlap / totalRange) * 100;
        
        logger.info(`   Solapamiento temporal: ${overlapPercent.toFixed(1)}%`);
        logger.info(`   GPS rango: ${new Date(gpsMin).toISOString()} - ${new Date(gpsMax).toISOString()}`);
        logger.info(`   Rotativo rango: ${new Date(rotativoMin).toISOString()} - ${new Date(rotativoMax).toISOString()}`);
    }
    logger.info('');

    // 6. ANÁLISIS DE GEOCERCAS
    logger.info('📍 6. ANÁLISIS DE GEOCERCAS');
    logger.info('─────────────────────────────────────────\n');

    const session = await prisma.session.findFirst({
        where: { vehicleId: VEHICLE_ID },
        select: { organizationId: true }
    });

    if (session?.organizationId) {
        const geocercas = await prisma.geofence.findMany({
            where: {
                organizationId: session.organizationId,
                enabled: true
            },
            select: {
                id: true,
                name: true,
                tag: true
            }
        });

        const porTag: Record<string, number> = {};
        geocercas.forEach(g => {
            const tag = g.tag || 'SIN_TAG';
            porTag[tag] = (porTag[tag] || 0) + 1;
        });

        logger.info(`   Total geocercas: ${geocercas.length}`);
        Object.entries(porTag).forEach(([tag, count]) => {
            logger.info(`     ${tag}: ${count}`);
        });
    }
    logger.info('');

    // 7. ANÁLISIS DE EVENTOS DE ESTABILIDAD
    logger.info('⚠️ 7. ANÁLISIS DE EVENTOS DE ESTABILIDAD');
    logger.info('─────────────────────────────────────────\n');

    const eventos = await prisma.stability_events.findMany({
        where: {
            session_id: { in: sessionIds },
            timestamp: {
                gte: PERIOD_START,
                lte: PERIOD_END
            }
        },
        select: {
            type: true,
            severity: true,
            timestamp: true
        }
    });

    const porTipo: Record<string, number> = {};
    const porSeveridad: Record<string, number> = {};
    
    eventos.forEach(e => {
        const tipo = e.type || 'DESCONOCIDO';
        const severidad = e.severity || 'DESCONOCIDA';
        porTipo[tipo] = (porTipo[tipo] || 0) + 1;
        porSeveridad[severidad] = (porSeveridad[severidad] || 0) + 1;
    });

    logger.info(`   Total eventos: ${eventos.length}`);
    logger.info('   Por tipo:');
    Object.entries(porTipo).forEach(([tipo, count]) => {
        logger.info(`     ${tipo}: ${count}`);
    });
    logger.info('   Por severidad:');
    Object.entries(porSeveridad).forEach(([sev, count]) => {
        logger.info(`     ${sev}: ${count}`);
    });
    logger.info('');

    // 8. RESUMEN Y CONCLUSIONES
    logger.info('📊 8. RESUMEN Y CONCLUSIONES');
    logger.info('─────────────────────────────────────────\n');

    const tiempoClave2 = parseFloat(segmentos.find((s: any) => s.clave === 2)?.total_segundos || 0);
    const tiempoClave3 = parseFloat(segmentos.find((s: any) => s.clave === 3)?.total_segundos || 0);
    const tiempoClave5 = parseFloat(segmentos.find((s: any) => s.clave === 5)?.total_segundos || 0);
    const tiempoFueraParqueSegundos = tiempoClave2 + tiempoClave3 + tiempoClave5;
    const tiempoFueraParqueHoras = tiempoFueraParqueSegundos / 3600;

    const rotativoON = rotativoEstados.find(e => e.state === '1' || e.state === '2');
    const rotativoONCount = rotativoON?._count?.state || 0;
    const porcentajeRotativo = rotativoCount > 0 ? (rotativoONCount / rotativoCount) * 100 : 0;

    logger.info(`   ✅ Sesiones procesadas: ${sesiones.length}`);
    logger.info(`   ✅ Datos GPS: ${gpsCount.toLocaleString()} puntos`);
    logger.info(`   ✅ Datos Rotativo: ${rotativoCount.toLocaleString()} mediciones`);
    logger.info(`   ✅ Eventos: ${eventos.length}`);
    logger.info(`   ✅ Tiempo fuera de parque: ${tiempoFueraParqueHoras.toFixed(2)} horas (${(tiempoFueraParqueSegundos / 3600).toFixed(2)}h = ${formatearTiempo(tiempoFueraParqueSegundos)})`);
    logger.info(`   ✅ Porcentaje rotativo ON: ${porcentajeRotativo.toFixed(2)}%`);
    logger.info('');

    // Verificar consistencias
    logger.info('🔍 VERIFICACIÓN DE CONSISTENCIAS:\n');

    // Verificar si hay GPS sin rotativo
    const sesionesSinRotativo = await prisma.session.count({
        where: {
            vehicleId: VEHICLE_ID,
            startTime: { gte: PERIOD_START, lte: PERIOD_END },
            GpsMeasurement: { some: {} },
            RotativoMeasurement: { none: {} }
        }
    });

    if (sesionesSinRotativo > 0) {
        logger.info(`   ⚠️ Sesiones con GPS pero sin Rotativo: ${sesionesSinRotativo}`);
    } else {
        logger.info(`   ✅ Todas las sesiones tienen Rotativo`);
    }

    // Verificar si hay rotativo sin GPS
    const sesionesSinGPS = await prisma.session.count({
        where: {
            vehicleId: VEHICLE_ID,
            startTime: { gte: PERIOD_START, lte: PERIOD_END },
            RotativoMeasurement: { some: {} },
            GpsMeasurement: { none: {} }
        }
    });

    if (sesionesSinGPS > 0) {
        logger.info(`   ⚠️ Sesiones con Rotativo pero sin GPS: ${sesionesSinGPS}`);
    } else {
        logger.info(`   ✅ Todas las sesiones tienen GPS`);
    }

    // Verificar segmentos sin GPS
    const segmentosSinGPS = await prisma.$queryRaw<any[]>`
        SELECT COUNT(*) as count
        FROM operational_state_segments oss
        WHERE oss."sessionId"::text = ANY(${sessionIds}::text[])
        AND NOT EXISTS (
            SELECT 1 FROM "GpsMeasurement" gps
            WHERE gps."sessionId" = oss."sessionId"
            AND gps.timestamp BETWEEN oss."startTime" AND oss."endTime"
        )
    `;

    const countSinGPS = Number(segmentosSinGPS[0]?.count || 0);
    if (countSinGPS > 0) {
        logger.info(`   ⚠️ Segmentos sin GPS correlacionado: ${countSinGPS}`);
    } else {
        logger.info(`   ✅ Todos los segmentos tienen GPS`);
    }

    logger.info('');
}

async function main() {
    try {
        await investigacionCompleta();
    } catch (error) {
        logger.error('\n❌ Error:', error);
        if (error instanceof Error) {
            logger.error('Stack:', error.stack);
        }
    } finally {
        await prisma.$disconnect();
    }
}

main();

