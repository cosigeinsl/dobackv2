/**
 * 🔍 VERIFICAR: Sesiones que cruzan medianoche del 7 al 8
 */

const { PrismaClient } = require('@prisma/client');
const { logger } = require('../utils/logger');
const prisma = new PrismaClient();

const ORG_ID = 'a5dfb0b4-c608-4a9e-b47b-d57a2e4d8c26';
const VEHICLE_ID = '57fb462e-129a-4d4b-b6d2-414deadc5ba6';

async function verificar() {
    try {
        logger.info('\n🔍 VERIFICANDO: Sesiones que cruzan medianoche del 7 al 8');
        logger.info('='.repeat(80));

        // Buscar todas las sesiones del vehículo alrededor del 7-8 de diciembre
        const dateFrom = new Date('2025-12-06T00:00:00.000Z');
        const dateTo = new Date('2025-12-09T00:00:00.000Z');

        const sessions = await prisma.session.findMany({
            where: {
                organizationId: ORG_ID,
                vehicleId: VEHICLE_ID,
                startTime: {
                    gte: dateFrom,
                    lt: dateTo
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

        logger.info(`📋 Sesiones encontradas: ${sessions.length}\n`);

        sessions.forEach((s, idx) => {
            const startDate = s.startTime.toISOString().split('T')[0];
            const startTime = s.startTime.toISOString().split('T')[1].split('.')[0];
            const endDate = s.endTime ? s.endTime.toISOString().split('T')[0] : 'NULL';
            const endTime = s.endTime ? s.endTime.toISOString().split('T')[1].split('.')[0] : 'NULL';
            
            const cruzaMedianoche = startDate !== endDate && s.endTime !== null;
            
            logger.info(`   ${idx + 1}. ${s.id}`);
            logger.info(`      Start: ${startDate} ${startTime}`);
            logger.info(`      End: ${endDate} ${endTime}`);
            logger.info(`      ¿Cruza medianoche? ${cruzaMedianoche ? '✅ SÍ' : '❌ NO'}`);
            
            if (cruzaMedianoche) {
                const startDay = parseInt(startDate.split('-')[2]);
                const endDay = parseInt(endDate.split('-')[2]);
                logger.info(`      Cruza del día ${startDay} al día ${endDay}`);
            }
            logger.info('');
        });

        // Verificar si hay sesiones que empiezan el 7 y terminan el 8
        const sesiones7a8 = sessions.filter(s => {
            const startDate = s.startTime.toISOString().split('T')[0];
            const endDate = s.endTime ? s.endTime.toISOString().split('T')[0] : null;
            return startDate === '2025-12-07' && endDate === '2025-12-08';
        });

        logger.info(`\n📊 Sesiones que empiezan el 07/12 y terminan el 08/12: ${sesiones7a8.length}`);
        if (sesiones7a8.length > 0) {
            logger.info('   ✅ Hay sesiones que cruzan medianoche del 7 al 8');
        } else {
            logger.info('   ❌ No hay sesiones que crucen medianoche del 7 al 8');
            logger.info('   ℹ️  Esto explica por qué el Panel de Control del día 8 muestra 0');
        }

    } catch (error) {
        logger.error('❌ Error:', error);
    } finally {
        await prisma.$disconnect();
    }
}

verificar();
