const { PrismaClient } = require('@prisma/client');

const { logger } = require('./scripts/utils/logger');
const prisma = new PrismaClient();
async function checkData() {
    try {
        logger.info('🔍 Verificando datos en la base de datos...\n');
        
        // Verificar vehículos
        const vehicles = await prisma.vehicle.findMany({ take: 5 });
        logger.info(`🚗 Vehículos: ${vehicles.length}`);
        vehicles.forEach(v => logger.info(`  - ${v.name} (${v.id})`));
        
        // Verificar zonas
        const zones = await prisma.zone.findMany();
        logger.info(`\n🏢 Zonas: ${zones.length}`);
        zones.forEach(z => logger.info(`  - ${z.name} (${z.type}) - ${z.organizationId}`));
        
        // Verificar sesiones
        const sessions = await prisma.session.findMany({ take: 5 });
        logger.info(`\n📅 Sesiones: ${sessions.length}`);
        sessions.forEach(s => logger.info(`  - ${s.id} - ${s.startTime}`));
        
        // Verificar datos GPS
        const gpsCount = await prisma.gpsMeasurement.count();
        logger.info(`\n📍 Puntos GPS: ${gpsCount}`);
        
        // Verificar eventos de estabilidad
        const stabilityCount = await prisma.stabilityEvent.count();
        logger.info(`⚠️ Eventos estabilidad: ${stabilityCount}`);
        
        // Verificar mediciones rotativo
        const rotativoCount = await prisma.rotativoMeasurement.count();
        logger.info(`🔄 Mediciones rotativo: ${rotativoCount}`);
        
        // Verificar organizaciones
        const orgs = await prisma.organization.findMany();
        logger.info(`\n🏢 Organizaciones: ${orgs.length}`);
        orgs.forEach(o => logger.info(`  - ${o.name} (${o.id})`));
        
    } catch (error) {
        logger.error('❌ Error:', error);
    } finally {
        await prisma.$disconnect();
    }
}

checkData(); 