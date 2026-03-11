/**
 * 🔍 VERIFICAR: Comparar datos del Panel de Control vs BD directa
 * 
 * Este script simula exactamente lo que hace el Panel de Control
 * para ver si hay diferencias
 */

const { PrismaClient } = require('@prisma/client');
const { logger } = require('../utils/logger');
const prisma = new PrismaClient();

const FECHA = process.env.DATE || '2025-12-07';
const ORG_ID = process.env.ORG_ID || 'a5dfb0b4-c608-4a9e-b47b-d57a2e4d8c26';

function formatearTiempoPanel(segundos) {
    if (segundos < 0) segundos = 0;
    const totalMinutes = Math.floor(segundos / 60);
    const days = Math.floor(totalMinutes / (24 * 60));
    const hours = Math.floor((totalMinutes % (24 * 60)) / 60);
    const minutes = totalMinutes % 60;
    return `${days}d:${hours.toString().padStart(2, '0')}h:${minutes.toString().padStart(2, '0')}m`;
}

async function verificar() {
    try {
        logger.info('\n🔍 VERIFICANDO: Panel de Control vs BD Directa');
        logger.info('='.repeat(80));
        logger.info(`📅 Fecha: ${FECHA}`);
        logger.info(`🏢 Organización: ${ORG_ID}\n`);

        // Simular parseDates (como en helpers.ts)
        const dateFrom = new Date(FECHA);
        dateFrom.setHours(0, 0, 0, 0);
        const dateToExclusive = new Date(FECHA);
        dateToExclusive.setDate(dateToExclusive.getDate() + 1);

        logger.info(`   dateFrom: ${dateFrom.toISOString()}`);
        logger.info(`   dateToExclusive: ${dateToExclusive.toISOString()}\n`);

        // 1. Obtener sesiones (como fetchSessions)
        logger.info('📋 PASO 1: Obteniendo sesiones (como Panel de Control)...');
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
                endTime: true
            }
        });

        const sessionIds = sessions.map(s => s.id);
        logger.info(`   ✅ Encontradas ${sessions.length} sesiones`);
        logger.info(`   📊 Session IDs: ${sessionIds.slice(0, 3).join(', ')}${sessionIds.length > 3 ? '...' : ''}\n`);

        if (sessionIds.length === 0) {
            logger.info('   ⚠️ No hay sesiones - esto explicaría por qué el Panel muestra 0');
            return;
        }

        // 2. Obtener segmentos (como fetchOperationalSegments)
        logger.info('📋 PASO 2: Obteniendo segmentos (como kpisRepository.fetchOperationalSegments)...');
        const segments = await prisma.operational_state_segments.findMany({
            where: {
                sessionId: { in: sessionIds },
                AND: [
                    { startTime: { lt: dateToExclusive } },
                    { endTime: { gt: dateFrom } }
                ]
            },
            select: {
                sessionId: true,
                clave: true,
                startTime: true,
                endTime: true,
                Session: {
                    select: { vehicleId: true }
                }
            }
        });

        logger.info(`   ✅ Encontrados ${segments.length} segmentos\n`);

        // 3. Calcular tiempos SIN recortes (suma directa)
        const tiemposSinRecorte = { 0: 0, 1: 0, 2: 0, 3: 0, 5: 0 };
        segments.forEach(seg => {
            const clave = seg.clave === 4 ? 5 : seg.clave;
            if ([0, 1, 2, 3, 5].includes(clave)) {
                const duracion = ((seg.endTime || seg.startTime).getTime() - seg.startTime.getTime()) / 1000;
                tiemposSinRecorte[clave] += duracion;
            }
        });

        // 4. Calcular tiempos CON recortes (como buildTimelineAggregation)
        const tiemposConRecorte = { 0: 0, 1: 0, 2: 0, 3: 0, 5: 0 };
        segments.forEach(seg => {
            const clave = seg.clave === 4 ? 5 : seg.clave;
            if (![0, 1, 2, 3, 5].includes(clave)) return;

            const segmentStart = seg.startTime;
            const segmentEnd = seg.endTime || seg.startTime;

            // Recortar al día (como clipDurationToRange)
            const clippedStart = segmentStart < dateFrom ? dateFrom : segmentStart;
            const clippedEnd = segmentEnd > dateToExclusive ? dateToExclusive : segmentEnd;
            const duration = Math.max((clippedEnd.getTime() - clippedStart.getTime()) / 1000, 0);

            if (duration > 0) {
                tiemposConRecorte[clave] += duration;
            }
        });

        // 5. Mostrar comparación
        logger.info('📊 RESULTADOS');
        logger.info('='.repeat(80));
        logger.info('Clave | Sin Recorte (Panel Format) | Con Recorte (Panel Format) | Diferencia');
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
            const sinRecorte = Math.round(tiemposSinRecorte[clave]);
            const conRecorte = Math.round(tiemposConRecorte[clave]);
            const diferencia = sinRecorte - conRecorte;
            totalSinRecorte += sinRecorte;
            totalConRecorte += conRecorte;

            logger.info(
                `  ${clave}   | ${formatearTiempoPanel(sinRecorte).padEnd(25)} | ${formatearTiempoPanel(conRecorte).padEnd(26)} | ${formatearTiempoPanel(Math.abs(diferencia))} (${diferencia > 0 ? '+' : ''}${diferencia}s)`
            );
        }

        logger.info('-'.repeat(80));
        const diferenciaTotal = totalSinRecorte - totalConRecorte;
        logger.info(
            `TOTAL | ${formatearTiempoPanel(totalSinRecorte).padEnd(25)} | ${formatearTiempoPanel(totalConRecorte).padEnd(26)} | ${formatearTiempoPanel(Math.abs(diferenciaTotal))} (${diferenciaTotal > 0 ? '+' : ''}${diferenciaTotal}s)`
        );

        logger.info('\n💡 CONCLUSIÓN:');
        if (Math.abs(diferenciaTotal) < 1) {
            logger.info('   ✅ No hay diferencias por recortes - los datos deberían coincidir');
        } else {
            logger.info(`   ⚠️ Hay diferencia de ${diferenciaTotal}s por recortes`);
        }

        logger.info('\n📋 Lo que debería mostrar el Panel de Control:');
        for (const clave of [0, 1, 2, 3, 5]) {
            const conRecorte = Math.round(tiemposConRecorte[clave]);
            logger.info(`   Clave ${clave} (${nombres[clave]}): ${formatearTiempoPanel(conRecorte)}`);
        }

        logger.info('\n✅ Verificación completada\n');

    } catch (error) {
        logger.error('❌ Error:', error);
    } finally {
        await prisma.$disconnect();
    }
}

verificar();
