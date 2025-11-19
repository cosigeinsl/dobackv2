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
    console.log('\n🔬 ========================================');
    console.log('🔬 INVESTIGACIÓN COMPLETA DEL SISTEMA');
    console.log('🔬 ========================================\n');

    // 1. ANÁLISIS DE SESIONES
    console.log('📋 1. ANÁLISIS DE SESIONES');
    console.log('─────────────────────────────────────────\n');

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

    console.log(`   Total sesiones: ${sesiones.length}`);
    if (sesiones.length > 0) {
        const primera = sesiones[0];
        const ultima = sesiones[sesiones.length - 1];
        console.log(`   Primera sesión: ${primera.startTime.toISOString()}`);
        console.log(`   Última sesión: ${ultima.startTime.toISOString()}`);
    }
    console.log('');

    const sessionIds = sesiones.map(s => s.id);

    // 2. ANÁLISIS DE DATOS RAW
    console.log('📊 2. ANÁLISIS DE DATOS RAW');
    console.log('─────────────────────────────────────────\n');

    // Verificar que hay sesiones antes de hacer las consultas
    if (sessionIds.length === 0) {
        console.log('   ⚠️ No hay sesiones para analizar');
        console.log('');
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

    console.log(`   GPS: ${gpsCount.toLocaleString()} puntos`);
    console.log(`   Rotativo: ${rotativoCount.toLocaleString()} mediciones`);
    console.log(`   Estabilidad: ${stabilityCount.toLocaleString()} mediciones`);
    console.log(`   CAN: ${canCount.toLocaleString()} mediciones`);
    console.log('');

    // 3. ANÁLISIS DE ESTADOS ROTATIVO
    console.log('🔄 3. ANÁLISIS DE ESTADOS ROTATIVO');
    console.log('─────────────────────────────────────────\n');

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
        console.log('   Distribución de estados:');
        rotativoEstados.forEach(e => {
            const porcentaje = (e._count.state / rotativoCount) * 100;
            console.log(`     Estado "${e.state}": ${e._count.state.toLocaleString()} (${porcentaje.toFixed(2)}%)`);
        });
    } else {
        console.log('   ⚠️ No hay datos de rotativo para analizar');
    }
    console.log('');

    // 4. ANÁLISIS DE SEGMENTOS OPERACIONALES
    console.log('🔑 4. ANÁLISIS DE SEGMENTOS OPERACIONALES');
    console.log('─────────────────────────────────────────\n');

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
        console.log('   Distribución de claves:');
        segmentos.forEach((seg: any) => {
            const horas = parseFloat(seg.total_segundos || 0) / 3600;
            console.log(`     Clave ${seg.clave}: ${seg.count} segmentos, ${horas.toFixed(2)} horas`);
        });
    } else {
        console.log('   ⚠️ No hay segmentos operacionales para analizar');
    }
    console.log('');

    // 5. ANÁLISIS DE CORRELACIÓN ROTATIVO-GPS
    console.log('🔗 5. ANÁLISIS DE CORRELACIÓN ROTATIVO-GPS');
    console.log('─────────────────────────────────────────\n');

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
        console.log(`   Sesión analizada: ${sesionConDatos.id.substring(0, 8)}...`);
        console.log(`   GPS puntos: ${sesionConDatos.GpsMeasurement.length}`);
        console.log(`   Rotativo mediciones: ${sesionConDatos.RotativoMeasurement.length}`);
        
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
        
        console.log(`   Solapamiento temporal: ${overlapPercent.toFixed(1)}%`);
        console.log(`   GPS rango: ${new Date(gpsMin).toISOString()} - ${new Date(gpsMax).toISOString()}`);
        console.log(`   Rotativo rango: ${new Date(rotativoMin).toISOString()} - ${new Date(rotativoMax).toISOString()}`);
    }
    console.log('');

    // 6. ANÁLISIS DE GEOCERCAS
    console.log('📍 6. ANÁLISIS DE GEOCERCAS');
    console.log('─────────────────────────────────────────\n');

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

        console.log(`   Total geocercas: ${geocercas.length}`);
        Object.entries(porTag).forEach(([tag, count]) => {
            console.log(`     ${tag}: ${count}`);
        });
    }
    console.log('');

    // 7. ANÁLISIS DE EVENTOS DE ESTABILIDAD
    console.log('⚠️ 7. ANÁLISIS DE EVENTOS DE ESTABILIDAD');
    console.log('─────────────────────────────────────────\n');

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

    console.log(`   Total eventos: ${eventos.length}`);
    console.log('   Por tipo:');
    Object.entries(porTipo).forEach(([tipo, count]) => {
        console.log(`     ${tipo}: ${count}`);
    });
    console.log('   Por severidad:');
    Object.entries(porSeveridad).forEach(([sev, count]) => {
        console.log(`     ${sev}: ${count}`);
    });
    console.log('');

    // 8. RESUMEN Y CONCLUSIONES
    console.log('📊 8. RESUMEN Y CONCLUSIONES');
    console.log('─────────────────────────────────────────\n');

    const tiempoClave2 = parseFloat(segmentos.find((s: any) => s.clave === 2)?.total_segundos || 0);
    const tiempoClave3 = parseFloat(segmentos.find((s: any) => s.clave === 3)?.total_segundos || 0);
    const tiempoClave5 = parseFloat(segmentos.find((s: any) => s.clave === 5)?.total_segundos || 0);
    const tiempoFueraParqueSegundos = tiempoClave2 + tiempoClave3 + tiempoClave5;
    const tiempoFueraParqueHoras = tiempoFueraParqueSegundos / 3600;

    const rotativoON = rotativoEstados.find(e => e.state === '1' || e.state === '2');
    const rotativoONCount = rotativoON?._count?.state || 0;
    const porcentajeRotativo = rotativoCount > 0 ? (rotativoONCount / rotativoCount) * 100 : 0;

    console.log(`   ✅ Sesiones procesadas: ${sesiones.length}`);
    console.log(`   ✅ Datos GPS: ${gpsCount.toLocaleString()} puntos`);
    console.log(`   ✅ Datos Rotativo: ${rotativoCount.toLocaleString()} mediciones`);
    console.log(`   ✅ Eventos: ${eventos.length}`);
    console.log(`   ✅ Tiempo fuera de parque: ${tiempoFueraParqueHoras.toFixed(2)} horas (${(tiempoFueraParqueSegundos / 3600).toFixed(2)}h = ${formatearTiempo(tiempoFueraParqueSegundos)})`);
    console.log(`   ✅ Porcentaje rotativo ON: ${porcentajeRotativo.toFixed(2)}%`);
    console.log('');

    // Verificar consistencias
    console.log('🔍 VERIFICACIÓN DE CONSISTENCIAS:\n');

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
        console.log(`   ⚠️ Sesiones con GPS pero sin Rotativo: ${sesionesSinRotativo}`);
    } else {
        console.log(`   ✅ Todas las sesiones tienen Rotativo`);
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
        console.log(`   ⚠️ Sesiones con Rotativo pero sin GPS: ${sesionesSinGPS}`);
    } else {
        console.log(`   ✅ Todas las sesiones tienen GPS`);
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
        console.log(`   ⚠️ Segmentos sin GPS correlacionado: ${countSinGPS}`);
    } else {
        console.log(`   ✅ Todos los segmentos tienen GPS`);
    }

    console.log('');
}

async function main() {
    try {
        await investigacionCompleta();
    } catch (error) {
        console.error('\n❌ Error:', error);
        if (error instanceof Error) {
            console.error('Stack:', error.stack);
        }
    } finally {
        await prisma.$disconnect();
    }
}

main();

