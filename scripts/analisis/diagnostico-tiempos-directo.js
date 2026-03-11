/**
 * 🔍 DIAGNÓSTICO DIRECTO: Comparación de Tiempos por Clave
 * 
 * Script simple en JavaScript que consulta directamente la BD
 * Uso: node scripts/analisis/diagnostico-tiempos-directo.js
 */

const { PrismaClient } = require('@prisma/client');
const { logger } = require('../utils/logger');
const prisma = new PrismaClient();

const FECHA = process.env.DATE || '2025-12-07';
const ORG_ID = process.env.ORG_ID || 'a5dfb0b4-c608-4a9e-b47b-d57a2e4d8c26';

function formatearTiempo(segundos) {
    const horas = Math.floor(segundos / 3600);
    const minutos = Math.floor((segundos % 3600) / 60);
    const segs = Math.floor(segundos % 60);
    return `${horas.toString().padStart(2, '0')}:${minutos.toString().padStart(2, '0')}:${segs.toString().padStart(2, '0')}`;
}

function formatearTiempoPanel(segundos) {
    if (segundos < 0) segundos = 0;
    const totalMinutes = Math.floor(segundos / 60);
    const days = Math.floor(totalMinutes / (24 * 60));
    const hours = Math.floor((totalMinutes % (24 * 60)) / 60);
    const minutes = totalMinutes % 60;
    return `${days}d:${hours.toString().padStart(2, '0')}h:${minutes.toString().padStart(2, '0')}m`;
}

async function diagnostico() {
    try {
        logger.info('\n🔍 DIAGNÓSTICO PROFUNDO DE TIEMPOS POR CLAVE');
        logger.info('='.repeat(80));
        logger.info(`📅 Fecha: ${FECHA}`);
        logger.info(`🏢 Organización: ${ORG_ID}\n`);

        const dateFrom = new Date(FECHA);
        dateFrom.setHours(0, 0, 0, 0);
        const dateToExclusive = new Date(FECHA);
        dateToExclusive.setDate(dateToExclusive.getDate() + 1);

        // 1. Buscar sesiones
        logger.info('📋 PASO 1: Buscando sesiones...');
        const sessions = await prisma.session.findMany({
            where: {
                organizationId: ORG_ID,
                startTime: {
                    gte: dateFrom,
                    lt: dateToExclusive
                }
            },
            select: {
                id: true,
                vehicleId: true,
                startTime: true,
                endTime: true,
                Vehicle: {
                    select: {
                        identifier: true,
                        name: true
                    }
                }
            },
            orderBy: {
                startTime: 'asc'
            }
        });

        logger.info(`   ✅ Encontradas ${sessions.length} sesiones`);
        if (sessions.length === 0) {
            logger.info('   ⚠️ No hay sesiones para esta fecha.');
            return;
        }

        const sessionIds = sessions.map(s => s.id);
        logger.info(`   📊 Session IDs: ${sessionIds.slice(0, 3).join(', ')}${sessionIds.length > 3 ? '...' : ''}`);
        logger.info(`   🚗 Vehículos: ${[...new Set(sessions.map(s => s.Vehicle?.identifier || s.Vehicle?.name || s.vehicleId))].join(', ')}\n`);

        // 2. Consultar segmentos directamente (SIN RECORTES)
        logger.info('📋 PASO 2: Consultando segmentos SIN RECORTES...');
        const segmentosSinRecorte = await prisma.$queryRaw`
            SELECT 
                CASE WHEN clave = 4 THEN 5 ELSE clave END as clave,
                "startTime",
                COALESCE("endTime", "startTime") as "endTime",
                EXTRACT(EPOCH FROM (COALESCE("endTime", "startTime") - "startTime")) as duracion_segundos
            FROM operational_state_segments
            WHERE "sessionId"::text = ANY(${sessionIds}::text[])
            ORDER BY "startTime" ASC
        `;

        const tiemposSinRecorte = { 0: 0, 1: 0, 2: 0, 3: 0, 5: 0 };
        segmentosSinRecorte.forEach(seg => {
            tiemposSinRecorte[seg.clave] += Number(seg.duracion_segundos);
        });

        logger.info(`   ✅ Encontrados ${segmentosSinRecorte.length} segmentos\n`);

        // 3. Consultar segmentos CON RECORTES (como Panel de Control)
        logger.info('📋 PASO 3: Consultando segmentos CON RECORTES (Panel de Control)...');
        const segmentosConRecorte = await prisma.$queryRaw`
            SELECT 
                CASE WHEN clave = 4 THEN 5 ELSE clave END as clave,
                "startTime",
                COALESCE("endTime", "startTime") as "endTime",
                EXTRACT(EPOCH FROM (
                    LEAST(COALESCE("endTime", "startTime"), ${dateToExclusive}::timestamp) - 
                    GREATEST("startTime", ${dateFrom}::timestamp)
                )) as duracion_segundos
            FROM operational_state_segments
            WHERE "sessionId"::text = ANY(${sessionIds}::text[])
              AND LEAST(COALESCE("endTime", "startTime"), ${dateToExclusive}::timestamp) > 
                  GREATEST("startTime", ${dateFrom}::timestamp)
            ORDER BY "startTime" ASC
        `;

        const tiemposConRecorte = { 0: 0, 1: 0, 2: 0, 3: 0, 5: 0 };
        segmentosConRecorte.forEach(seg => {
            const duracion = Number(seg.duracion_segundos);
            if (duracion > 0) {
                tiemposConRecorte[seg.clave] += duracion;
            }
        });

        logger.info(`   ✅ Encontrados ${segmentosConRecorte.length} segmentos válidos\n`);

        // 4. Mostrar comparación
        logger.info('📊 COMPARACIÓN DE RESULTADOS');
        logger.info('='.repeat(80));
        logger.info('Clave | Sin Recorte (HH:MM:SS) | Con Recorte (HH:MM:SS) | Diferencia');
        logger.info('-'.repeat(80));

        const nombres = {
            0: 'TALLER',
            1: 'PARQUE',
            2: 'EMERGENCIA',
            3: 'INCENDIO',
            5: 'REGRESO'
        };

        let totalSinRecorte = 0;
        let totalConRecorte = 0;

        for (const clave of [0, 1, 2, 3, 5]) {
            const sinRecorte = tiemposSinRecorte[clave];
            const conRecorte = tiemposConRecorte[clave];
            const diferencia = sinRecorte - conRecorte;
            totalSinRecorte += sinRecorte;
            totalConRecorte += conRecorte;

            logger.info(
                `  ${clave}   | ${formatearTiempo(sinRecorte).padEnd(20)} | ${formatearTiempo(conRecorte).padEnd(21)} | ${formatearTiempo(Math.abs(diferencia))} (${diferencia > 0 ? '+' : ''}${diferencia}s)`
            );
        }

        logger.info('-'.repeat(80));
        const diferenciaTotal = totalSinRecorte - totalConRecorte;
        logger.info(
            `TOTAL | ${formatearTiempo(totalSinRecorte).padEnd(20)} | ${formatearTiempo(totalConRecorte).padEnd(21)} | ${formatearTiempo(Math.abs(diferenciaTotal))} (${diferenciaTotal > 0 ? '+' : ''}${diferenciaTotal}s)`
        );

        logger.info('\n📊 FORMATO PANEL DE CONTROL');
        logger.info('='.repeat(80));
        for (const clave of [0, 1, 2, 3, 5]) {
            const conRecorte = tiemposConRecorte[clave];
            logger.info(`   Clave ${clave} (${nombres[clave]}): ${formatearTiempoPanel(conRecorte)} (${conRecorte}s)`);
        }
        logger.info(`   TOTAL: ${formatearTiempoPanel(totalConRecorte)} (${totalConRecorte}s)`);

        // 5. Detalle de segmentos que se recortan
        logger.info('\n📋 PASO 4: Segmentos que se recortan (primeros 5)...');
        const segmentosRecortados = await prisma.$queryRaw`
            SELECT 
                CASE WHEN clave = 4 THEN 5 ELSE clave END as clave,
                "startTime",
                COALESCE("endTime", "startTime") as "endTime",
                EXTRACT(EPOCH FROM (COALESCE("endTime", "startTime") - "startTime"))::int as duracion_original,
                EXTRACT(EPOCH FROM (
                    LEAST(COALESCE("endTime", "startTime"), ${dateToExclusive}::timestamp) - 
                    GREATEST("startTime", ${dateFrom}::timestamp)
                ))::int as duracion_recortada
            FROM operational_state_segments oss
            INNER JOIN "Session" s ON s.id = oss."sessionId"
            WHERE s."organizationId" = ${ORG_ID}::uuid
              AND s."startTime" >= ${dateFrom}::timestamp
              AND s."startTime" < ${dateToExclusive}::timestamp
              AND EXTRACT(EPOCH FROM (COALESCE(oss."endTime", oss."startTime") - oss."startTime"))::int != 
                  EXTRACT(EPOCH FROM (
                      LEAST(COALESCE(oss."endTime", oss."startTime"), ${dateToExclusive}::timestamp) - 
                      GREATEST(oss."startTime", ${dateFrom}::timestamp)
                  ))::int
            ORDER BY (EXTRACT(EPOCH FROM (COALESCE(oss."endTime", oss."startTime") - oss."startTime"))::int - 
                      EXTRACT(EPOCH FROM (
                          LEAST(COALESCE(oss."endTime", oss."startTime"), ${dateToExclusive}::timestamp) - 
                          GREATEST(oss."startTime", ${dateFrom}::timestamp)
                      ))::int) DESC
            LIMIT 5
        `;

        if (segmentosRecortados.length > 0) {
            logger.info(`   ⚠️ Encontrados ${segmentosRecortados.length} segmentos que se recortan:\n`);
            segmentosRecortados.forEach((seg, idx) => {
                const diferencia = Number(seg.duracion_original) - Number(seg.duracion_recortada);
                logger.info(`   ${idx + 1}. Clave ${seg.clave}:`);
                logger.info(`      Original: ${formatearTiempo(Number(seg.duracion_original))} (${seg.duracion_original}s)`);
                logger.info(`      Recortado: ${formatearTiempo(Number(seg.duracion_recortada))} (${seg.duracion_recortada}s)`);
                logger.info(`      Diferencia: ${formatearTiempo(diferencia)} (${diferencia}s)`);
                logger.info(`      ${seg.startTime.toISOString()} → ${seg.endTime.toISOString()}`);
                logger.info('');
            });
        } else {
            logger.info('   ✅ No hay segmentos que se recorten (todos están dentro del día)');
        }

        logger.info('\n✅ Diagnóstico completado\n');

    } catch (error) {
        logger.error('❌ Error:', error);
    } finally {
        await prisma.$disconnect();
    }
}

diagnostico();
