const { PrismaClient } = require('@prisma/client');
const { logger } = require('./scripts/utils/logger');
const prisma = new PrismaClient();
async function verificar() {
    logger.info('\n📊 DISTRIBUCIÓN DE DATOS POR VEHÍCULO\n');
    logger.info('='.repeat(80) + '\n');
    
    const vehicles = await prisma.vehicle.findMany({
        where: { organizationId: 'a5dfb0b4-c608-4a9e-b47b-d57a2e4d8c26' },
        select: { id: true, name: true, identifier: true }
    });
    
    logger.info(`Total vehículos: ${vehicles.length}\n`);
    
    for (const vehicle of vehicles) {
        logger.info(`🚗 ${vehicle.name} (${vehicle.identifier})`);
        logger.info(`   ID: ${vehicle.id}\n`);
        
        // Contar sesiones
        const sesiones = await prisma.session.count({
            where: { vehicleId: vehicle.id }
        });
        
        // Contar eventos
        const sessionIds = await prisma.session.findMany({
            where: { vehicleId: vehicle.id },
            select: { id: true }
        });
        
        const eventos = await prisma.stabilityEvent.count({
            where: { session_id: { in: sessionIds.map(s => s.id) } }
        });
        
        // Calcular KM aproximados
        const gpsCount = await prisma.gpsMeasurement.count({
            where: { sessionId: { in: sessionIds.map(s => s.id) } }
        });
        
        logger.info(`   📊 Sesiones: ${sesiones}`);
        logger.info(`   📊 Eventos: ${eventos}`);
        logger.info(`   📊 Puntos GPS: ${gpsCount}`);
        logger.info('');
    }
    
    logger.info('='.repeat(80));
    logger.info('\n💡 INTERPRETACIÓN:\n');
    logger.info('   Si TODOS los vehículos tienen los MISMOS números:');
    logger.info('   → Los filtros pueden estar funcionando pero los datos son idénticos\n');
    logger.info('   Si cada vehículo tiene DIFERENTES números:');
    logger.info('   → Los filtros DEBERÍAN funcionar\n');
    
    await prisma.$disconnect();
}

verificar();

