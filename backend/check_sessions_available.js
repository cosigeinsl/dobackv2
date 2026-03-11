const { PrismaClient } = require('@prisma/client');
const { logger } = require('./scripts/utils/logger');
const prisma = new PrismaClient();
async function checkSessions() {
  try {
    logger.info('🔍 Verificando sesiones disponibles...');
    
    const totalSessions = await prisma.session.count({
      where: { organizationId: '6c2bdfc3-01c1-4b2c-b0f0-a136563fa5f0' }
    });
    
    logger.info(`📊 Total de sesiones: ${totalSessions}`);
    
    if (totalSessions === 0) {
      logger.info('⚠️ No hay sesiones disponibles');
      return;
    }
    
    const sessions = await prisma.session.findMany({
      where: { organizationId: '6c2bdfc3-01c1-4b2c-b0f0-a136563fa5f0' },
      include: { vehicle: true },
      orderBy: { startTime: 'desc' },
      take: 5
    });
    
    logger.info('\n📋 Últimas 5 sesiones:');
    sessions.forEach((s, i) => {
      const date = s.startTime.toISOString().split('T')[0];
      const vehicle = s.vehicle?.licensePlate || 'N/A';
      logger.info(`${i+1}. ${vehicle} - ${date} - Sesión #${s.sessionNumber}`);
    });
    
    if (sessions.length > 0) {
      const earliestDate = sessions[sessions.length - 1].startTime.toISOString().split('T')[0];
      const latestDate = sessions[0].startTime.toISOString().split('T')[0];
      logger.info(`\n🗓️ Rango de fechas: ${earliestDate} a ${latestDate}`);
      
      // Sugerir fechas para el reporte
      logger.info('\n💡 Fechas sugeridas para el reporte:');
      logger.info(`   Inicio: ${earliestDate}`);
      logger.info(`   Fin: ${latestDate}`);
    }
    
  } catch (error) {
    logger.error('❌ Error:', error.message);
  } finally {
    await prisma.$disconnect();
  }
}

checkSessions(); 