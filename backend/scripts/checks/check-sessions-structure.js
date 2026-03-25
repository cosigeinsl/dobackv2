const { PrismaClient } = require('@prisma/client');
const { logger } = require('./scripts/utils/logger');
const prisma = new PrismaClient();
async function checkSessionsStructure() {
    try {
        logger.info('📅 VERIFICANDO ESTRUCTURA DE SESIONES:');
        logger.info('=====================================');

        // Obtener sesiones recientes
        const sessions = await prisma.session.findMany({
            include: {
                vehicle: {
                    select: { name: true }
                }
            },
            orderBy: { startTime: 'desc' },
            take: 15
        });

        logger.info('\n📊 SESIONES RECIENTES:');
        sessions.forEach((session, index) => {
            const date = new Date(session.startTime).toLocaleDateString('es-ES');
            logger.info(`${index + 1}. ${session.vehicle?.name || 'N/A'} | ${date} | ID: ${session.id.substring(0, 8)}...`);
        });

        // Agrupar por vehículo y fecha
        logger.info('\n🔍 ANÁLISIS POR VEHÍCULO Y FECHA:');
        const vehicleDateMap = {};
        
        sessions.forEach(session => {
            const vehicleName = session.vehicle?.name || 'Desconocido';
            const date = new Date(session.startTime).toLocaleDateString('es-ES');
            const key = `${vehicleName}_${date}`;
            
            if (!vehicleDateMap[key]) {
                vehicleDateMap[key] = [];
            }
            vehicleDateMap[key].push(session.id.substring(0, 8));
        });

        Object.entries(vehicleDateMap).forEach(([key, sessionIds]) => {
            const [vehicle, date] = key.split('_');
            if (sessionIds.length > 1) {
                logger.info(`❌ ${vehicle} | ${date}: ${sessionIds.length} sesiones (${sessionIds.join(', ')})`);
            } else {
                logger.info(`✅ ${vehicle} | ${date}: 1 sesión (${sessionIds[0]})`);
            }
        });

        // Verificar totales
        logger.info('\n📊 ESTADÍSTICAS GENERALES:');
        const totalSessions = await prisma.session.count();
        const sessionsByVehicle = await prisma.session.groupBy({
            by: ['vehicleId'],
            _count: { id: true }
        });

        logger.info(`Total de sesiones: ${totalSessions}`);
        logger.info(`Sesiones por vehículo: ${sessionsByVehicle.length} vehículos diferentes`);

    } catch (error) {
        logger.error('❌ Error:', error.message);
    } finally {
        await prisma.$disconnect();
    }
}

checkSessionsStructure();

