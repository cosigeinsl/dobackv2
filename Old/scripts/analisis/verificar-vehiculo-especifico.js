/**
 * 🔍 VERIFICAR: Datos para un vehículo específico
 */

const { PrismaClient } = require('@prisma/client');
const { logger } = require('../utils/logger');
const prisma = new PrismaClient();

const FECHA = '2025-12-07';
const ORG_ID = 'a5dfb0b4-c608-4a9e-b47b-d57a2e4d8c26';
const VEHICLE_ID = '57fb462e-129a-4d4b-b6d2-414deadc5ba6'; // El que usa el Panel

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
        logger.info('\n🔍 VERIFICANDO: Vehículo específico del Panel');
        logger.info('='.repeat(80));
        logger.info(`📅 Fecha: ${FECHA}`);
        logger.info(`🚗 Vehicle ID: ${VEHICLE_ID}`);
        logger.info(`🏢 Organización: ${ORG_ID}\n`);

        // 1. Verificar vehículo
        const vehicle = await prisma.vehicle.findUnique({
            where: { id: VEHICLE_ID },
            select: { id: true, identifier: true, name: true, organizationId: true }
        });

        if (!vehicle) {
            logger.info('❌ Vehículo no encontrado');
            return;
        }

        logger.info(`✅ Vehículo encontrado: ${vehicle.identifier || vehicle.name} (${vehicle.id})`);
        logger.info(`   Organización: ${vehicle.organizationId}\n`);

        // 2. Buscar sesiones (como fetchSessions)
        const dateFrom = new Date(FECHA);
        dateFrom.setHours(0, 0, 0, 0);
        const dateToExclusive = new Date(FECHA);
        dateToExclusive.setDate(dateToExclusive.getDate() + 1);

        logger.info(`   dateFrom: ${dateFrom.toISOString()}`);
        logger.info(`   dateToExclusive: ${dateToExclusive.toISOString()}\n`);

        const sessions = await prisma.session.findMany({
            where: {
                organizationId: ORG_ID,
                vehicleId: VEHICLE_ID,
                startTime: {
                    gte: dateFrom,
                    lt: dateToExclusive
                }
            },
            select: {
                id: true,
                startTime: true,
                endTime: true
            },
            orderBy: {
                startTime: 'asc'
            }
        });

        logger.info(`📋 Sesiones encontradas: ${sessions.length}`);
        sessions.forEach((s, idx) => {
            logger.info(`   ${idx + 1}. ${s.id}`);
            logger.info(`      Start: ${s.startTime.toISOString()}`);
            logger.info(`      End: ${s.endTime?.toISOString() || 'NULL'}`);
        });

        if (sessions.length === 0) {
            logger.info('\n⚠️ No hay sesiones para este vehículo en esta fecha');
            return;
        }

        const sessionIds = sessions.map(s => s.id);

        // 3. Obtener segmentos (como fetchOperationalSegments)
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
                endTime: true
            },
            orderBy: {
                startTime: 'asc'
            }
        });

        logger.info(`\n📋 Segmentos encontrados: ${segments.length}\n`);

        // 4. Calcular tiempos CON recortes (como buildTimelineAggregation)
        const tiempos = { 0: 0, 1: 0, 2: 0, 3: 0, 5: 0 };
        segments.forEach(seg => {
            const clave = seg.clave === 4 ? 5 : seg.clave;
            if (![0, 1, 2, 3, 5].includes(clave)) return;

            const segmentStart = seg.startTime;
            const segmentEnd = seg.endTime || seg.startTime;

            // Recortar al día
            const clippedStart = segmentStart < dateFrom ? dateFrom : segmentStart;
            const clippedEnd = segmentEnd > dateToExclusive ? dateToExclusive : segmentEnd;
            const duration = Math.max((clippedEnd.getTime() - clippedStart.getTime()) / 1000, 0);

            if (duration > 0) {
                tiempos[clave] += duration;
            }
        });

        // 5. Mostrar resultados
        logger.info('📊 RESULTADOS (con recortes, como Panel de Control):');
        logger.info('='.repeat(80));
        const nombres = {
            0: 'TALLER',
            1: 'PARQUE',
            2: 'EMERGENCIA',
            3: 'INCENDIO',
            5: 'REGRESO'
        };

        for (const clave of [0, 1, 2, 3, 5]) {
            const segundos = Math.round(tiempos[clave]);
            logger.info(`   Clave ${clave} (${nombres[clave]}): ${formatearTiempoPanel(segundos)} (${segundos}s)`);
        }

        const total = Math.round(tiempos[0] + tiempos[1] + tiempos[2] + tiempos[3] + tiempos[5]);
        logger.info(`   TOTAL: ${formatearTiempoPanel(total)} (${total}s)\n`);

        // 6. Comparar con lo que muestra el Panel
        logger.info('📊 COMPARACIÓN con Panel de Control:');
        logger.info('='.repeat(80));
        const panelValues = {
            0: 0,
            1: 1470, // 24m
            2: 102,  // 1m
            3: 2104, // 35m
            5: 3704  // 1h 1m
        };

        for (const clave of [0, 1, 2, 3, 5]) {
            const calculado = Math.round(tiempos[clave]);
            const panel = panelValues[clave];
            const diferencia = calculado - panel;
            logger.info(`   Clave ${clave} (${nombres[clave]}):`);
            logger.info(`      Calculado: ${formatearTiempoPanel(calculado)} (${calculado}s)`);
            logger.info(`      Panel muestra: ${formatearTiempoPanel(panel)} (${panel}s)`);
            logger.info(`      Diferencia: ${formatearTiempoPanel(Math.abs(diferencia))} (${diferencia > 0 ? '+' : ''}${diferencia}s)`);
            logger.info('');
        }

    } catch (error) {
        logger.error('❌ Error:', error);
    } finally {
        await prisma.$disconnect();
    }
}

verificar();
