const { PrismaClient } = require('@prisma/client');

const { logger } = require('./scripts/utils/logger');
const prisma = new PrismaClient();
async function checkReports() {
  try {
    logger.info('🔍 Buscando reportes en la base de datos...');
    
    const reports = await prisma.report.findMany({
      orderBy: { createdAt: 'desc' },
      take: 5,
      include: {
        requestedBy: {
          select: { id: true, email: true, name: true }
        }
      }
    });
    
    logger.info(`📊 Total reportes encontrados: ${reports.length}`);
    
    reports.forEach((report, index) => {
      logger.info(`\n📄 Reporte ${index + 1}:`);
      logger.info(`   ID: ${report.id}`);
      logger.info(`   Tipo: ${report.reportType}`);
      logger.info(`   Archivo: ${report.filePath}`);
      logger.info(`   Tamaño: ${report.sizeBytes} bytes`);
      logger.info(`   Status: ${report.status}`);
      logger.info(`   Creado: ${report.createdAt}`);
      logger.info(`   Usuario: ${report.requestedBy?.email || 'N/A'}`);
    });
    
    if (reports.length > 0) {
      const latestReport = reports[0];
      logger.info(`\n✅ ID del reporte más reciente para descarga: ${latestReport.id}`);
      
      // Verificar si el archivo existe
      const fs = require('fs');
      const filePath = latestReport.filePath;
      if (fs.existsSync(filePath)) {
        const stats = fs.statSync(filePath);
        logger.info(`📁 Archivo existe: ${filePath} (${stats.size} bytes)`);
      } else {
        logger.info(`❌ Archivo no encontrado: ${filePath}`);
      }
    }
    
  } catch (error) {
    logger.error('❌ Error:', error.message);
  } finally {
    await prisma.$disconnect();
  }
}

checkReports(); 