/**
 * 🔍 VERIFICAR: Sesiones y segmentos para el día 08/12
 */

const { PrismaClient } = require('@prisma/client');
const { logger } = require('../utils/logger');
const prisma = new PrismaClient();

const FECHA = '2025-12-08';
const ORG_ID = 'a5dfb0b4-c608-4a9e-b47b-d57a2e4d8c26';
const VEHICLE_ID = '57fb462e-129a-4d4b-b6d2-414deadc5ba6';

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
        logger.info('\n🔍 VERIFICANDO: Día 08/12');
        logger.info('='.repeat(80));
        logger.info(`📅 Fecha: ${FECHA}`);
        logger.info(`🚗 Vehicle ID: ${VEHICLE_ID}\n`);

        // 1. Buscar sesiones que se solapan con el día 8
        const dateFrom = new Date(FECHA);
        dateFrom.setUTCHours(0, 0, 0, 0);
        const dateToExclusive = new Date(FECHA);
        dateToExclusive.setUTCDate(dateToExclusive.getUTCDate() + 1);
        dateToExclusive.setUTCHours(0, 0, 0, 0);

        logger.info(`   dateFrom: ${dateFrom.toISOString()}`);
        logger.info(`   dateToExclusive: ${dateToExclusive.toISOString()}\n`);

        // Buscar sesiones que se solapan (como fetchSessions)
        const sessions = await prisma.session.findMany({
            where: {
                organizationId: ORG_ID,
                vehicleId: VEHICLE_ID,
                AND: [
                    { startTime: { lt: dateToExclusive } },
                    {
                        OR: [
                            { endTime: null },
                            { endTime: { gt: dateFrom } }
                        ]
                    }
                ]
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

        logger.info(`📋 Sesiones que se solapan con el día 08/12: ${sessions.length}\n`);
        
        if (sessions.length === 0) {
            logger.info('⚠️ No hay sesiones que se solapen con el día 08/12');
            logger.info('\n🔍 Buscando TODAS las sesiones del vehículo para ver qué hay:\n');
            
            const allSessions = await prisma.session.findMany({
                where: {
                    organizationId: ORG_ID,
                    vehicleId: VEHICLE_ID
                },
                select: {
                    id: true,
                    startTime: true,
                    endTime: true
                },
                orderBy: {
                    startTime: 'asc'
                },
                take: 10
            });
            
            logger.info(`📋 Últimas 10 sesiones del vehículo:`);
            allSessions.forEach((s, idx) => {
                const startDate = s.startTime.toISOString().split('T')[0];
                const endDate = s.endTime ? s.endTime.toISOString().split('T')[0] : 'NULL';
                const solapa = s.startTime < dateToExclusive && (s.endTime === null || s.endTime > dateFrom);
                logger.info(`   ${idx + 1}. ${s.id}`);
                logger.info(`      Start: ${s.startTime.toISOString()} (${startDate})`);
                logger.info(`      End: ${s.endTime?.toISOString() || 'NULL'} (${endDate})`);
                logger.info(`      ¿Se solapa con día 08/12? ${solapa ? '✅ SÍ' : '❌ NO'}`);
                logger.info('');
            });
            
            return;
        }

        sessions.forEach((s, idx) => {
            logger.info(`   ${idx + 1}. ${s.id}`);
            logger.info(`      Start: ${s.startTime.toISOString()}`);
            logger.info(`      End: ${s.endTime?.toISOString() || 'NULL'}`);
            
            // Calcular qué parte está dentro del día 8
            const clippedStart = s.startTime < dateFrom ? dateFrom : s.startTime;
            const clippedEnd = s.endTime && s.endTime > dateToExclusive ? dateToExclusive : (s.endTime || dateToExclusive);
            const durationInDay = (clippedEnd.getTime() - clippedStart.getTime()) / 1000;
            
            logger.info(`      Parte dentro del día 08/12: ${formatearTiempoPanel(durationInDay)} (${Math.round(durationInDay)}s)`);
            logger.info('');
        });

        const sessionIds = sessions.map(s => s.id);

        // 2. Obtener segmentos de esas sesiones
        const segments = await prisma.operational_state_segments.findMany({
            where: {
                sessionId: { in: sessionIds },
                AND: [
                    { startTime: { lt: dateToExclusive } },
                    {
                        OR: [
                            { endTime: { equals: null } },
                            { endTime: { gt: dateFrom } }
                        ]
                    }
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

        logger.info(`📋 Segmentos que se solapan con el día 08/12: ${segments.length}\n`);

        // 3. Calcular tiempos CON recortes al día 8
        const tiempos = { 0: 0, 1: 0, 2: 0, 3: 0, 5: 0 };
        segments.forEach(seg => {
            const clave = seg.clave === 4 ? 5 : seg.clave;
            if (![0, 1, 2, 3, 5].includes(clave)) return;

            const segmentStart = seg.startTime;
            const segmentEnd = seg.endTime || seg.startTime;

            // Recortar al día 8
            const clippedStart = segmentStart < dateFrom ? dateFrom : segmentStart;
            const clippedEnd = segmentEnd > dateToExclusive ? dateToExclusive : segmentEnd;
            const duration = Math.max((clippedEnd.getTime() - clippedStart.getTime()) / 1000, 0);

            if (duration > 0) {
                tiempos[clave] += duration;
            }
        });

        // 4. Mostrar resultados
        logger.info('📊 RESULTADOS (con recortes al día 08/12):');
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

    } catch (error) {
        logger.error('❌ Error:', error);
    } finally {
        await prisma.$disconnect();
    }
}

verificar();
