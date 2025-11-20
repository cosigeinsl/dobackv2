/**
 * 🔬 INVESTIGACIÓN: SEGMENTOS SIN GPS CORRELACIONADO
 * 
 * Analiza por qué hay segmentos sin GPS correlacionado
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

async function investigarSegmentosSinGPS() {
    console.log('\n🔬 ========================================');
    console.log('🔬 INVESTIGACIÓN: SEGMENTOS SIN GPS');
    console.log('🔬 ========================================\n');

    // Obtener sesiones
    const sesiones = await prisma.session.findMany({
        where: {
            vehicleId: VEHICLE_ID,
            startTime: {
                gte: PERIOD_START,
                lte: PERIOD_END
            }
        },
        select: { id: true }
    });

    const sessionIds = sesiones.map(s => s.id);
    console.log(`📋 Sesiones: ${sessionIds.length}\n`);

    // Obtener segmentos sin GPS
    const segmentosSinGPS = await prisma.$queryRaw<any[]>`
        SELECT 
            oss.id,
            oss."sessionId",
            oss.clave,
            oss."startTime",
            oss."endTime",
            EXTRACT(EPOCH FROM (oss."endTime" - oss."startTime")) as duracion_segundos,
            (SELECT COUNT(*) FROM "GpsMeasurement" gps
             WHERE gps."sessionId" = oss."sessionId"
             AND gps.timestamp BETWEEN oss."startTime" AND oss."endTime") as gps_count
        FROM operational_state_segments oss
        WHERE oss."sessionId"::text = ANY(${sessionIds}::text[])
        AND oss."startTime" >= ${PERIOD_START}::timestamp
        AND oss."startTime" <= ${PERIOD_END}::timestamp
        AND NOT EXISTS (
            SELECT 1 FROM "GpsMeasurement" gps
            WHERE gps."sessionId" = oss."sessionId"
            AND gps.timestamp BETWEEN oss."startTime" AND oss."endTime"
        )
        ORDER BY oss."startTime" ASC
        LIMIT 50
    `;

    console.log(`📊 Total segmentos sin GPS (muestra de 50): ${segmentosSinGPS.length}\n`);

    if (segmentosSinGPS.length === 0) {
        console.log('✅ Todos los segmentos tienen GPS correlacionado\n');
        return;
    }

    // Analizar por clave
    const porClave: Record<number, { count: number; totalSegundos: number; ejemplos: any[] }> = {};
    segmentosSinGPS.forEach((seg: any) => {
        const clave = Number(seg.clave);
        if (!porClave[clave]) {
            porClave[clave] = { count: 0, totalSegundos: 0, ejemplos: [] };
        }
        porClave[clave].count++;
        porClave[clave].totalSegundos += parseFloat(seg.duracion_segundos || 0);
        if (porClave[clave].ejemplos.length < 3) {
            porClave[clave].ejemplos.push(seg);
        }
    });

    console.log(`📊 DISTRIBUCIÓN POR CLAVE:\n`);
    Object.entries(porClave).forEach(([clave, datos]) => {
        const horas = datos.totalSegundos / 3600;
        console.log(`   Clave ${clave}: ${datos.count} segmentos, ${horas.toFixed(2)} horas`);
    });
    console.log('');

    // Analizar por sesión
    const porSesion: Record<string, number> = {};
    segmentosSinGPS.forEach((seg: any) => {
        const sessionId = seg.sessionId;
        porSesion[sessionId] = (porSesion[sessionId] || 0) + 1;
    });

    const sesionesConProblemas = Object.entries(porSesion).sort((a, b) => b[1] - a[1]);
    console.log(`📋 SESIONES CON MÁS SEGMENTOS SIN GPS (top 10):\n`);
    sesionesConProblemas.slice(0, 10).forEach(([sessionId, count]) => {
        console.log(`   ${sessionId.substring(0, 8)}...: ${count} segmentos`);
    });
    console.log('');

    // Analizar ejemplos específicos
    console.log(`🔍 EJEMPLOS DE SEGMENTOS SIN GPS:\n`);
    Object.entries(porClave).slice(0, 3).forEach(([clave, datos]) => {
        console.log(`   Clave ${clave} - Primeros 3 ejemplos:`);
        datos.ejemplos.forEach((seg: any, idx: number) => {
            const duracion = parseFloat(seg.duracion_segundos || 0);
            console.log(`     ${idx + 1}. Sesión: ${seg.sessionId.substring(0, 8)}...`);
            console.log(`        Inicio: ${new Date(seg.startTime).toISOString()}`);
            console.log(`        Fin: ${new Date(seg.endTime).toISOString()}`);
            console.log(`        Duración: ${duracion.toFixed(0)} segundos (${(duracion / 60).toFixed(1)} minutos)`);
            
            // Verificar si hay GPS en la sesión
            const gpsEnSesion = prisma.gpsMeasurement.count({
                where: { sessionId: seg.sessionId }
            });
            
            // Verificar si hay GPS cerca del segmento (dentro de 1 minuto)
            const gpsCerca = prisma.gpsMeasurement.count({
                where: {
                    sessionId: seg.sessionId,
                    timestamp: {
                        gte: new Date(new Date(seg.startTime).getTime() - 60000),
                        lte: new Date(new Date(seg.endTime).getTime() + 60000)
                    }
                }
            });
            
            Promise.all([gpsEnSesion, gpsCerca]).then(([totalGPS, gpsCercaCount]) => {
                console.log(`        GPS en sesión: ${totalGPS}`);
                console.log(`        GPS cerca (±1min): ${gpsCercaCount}`);
            });
        });
        console.log('');
    });

    // Analizar si son segmentos muy cortos
    const segmentosCortos = segmentosSinGPS.filter((seg: any) => 
        parseFloat(seg.duracion_segundos || 0) < 60
    );
    console.log(`⏱️ Segmentos cortos (<60s) sin GPS: ${segmentosCortos.length} / ${segmentosSinGPS.length}\n`);

    // Analizar si son segmentos inferidos
    console.log(`💡 ANÁLISIS:\n`);
    console.log(`   - Segmentos sin GPS pueden ser:`);
    console.log(`     1. Segmentos inferidos (gaps en datos)`);
    console.log(`     2. Segmentos muy cortos (<5s)`);
    console.log(`     3. Problemas de correlación temporal`);
    console.log(`     4. Segmentos generados sin GPS válido\n`);

    // Verificar si hay GPS en las sesiones afectadas
    const sesionesAfectadas = Array.from(new Set(segmentosSinGPS.map((s: any) => s.sessionId)));
    console.log(`📊 Verificando GPS en ${sesionesAfectadas.length} sesiones afectadas...\n`);
    
    for (const sessionId of sesionesAfectadas.slice(0, 5)) {
        const gpsCount = await prisma.gpsMeasurement.count({
            where: { sessionId }
        });
        const segmentosCount = await prisma.operational_state_segments.count({
            where: { sessionId: sessionId as string }
        });
        console.log(`   Sesión ${sessionId.substring(0, 8)}...: ${gpsCount} GPS, ${segmentosCount} segmentos`);
    }
    console.log('');
}

async function main() {
    try {
        await investigarSegmentosSinGPS();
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

