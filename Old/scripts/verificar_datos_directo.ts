import { PrismaClient } from '@prisma/client';

const { logger } = require('./utils/logger');
const prisma = new PrismaClient();

async function verificar() {
  try {
    logger.info('\n🔍 VERIFICACIÓN DIRECTA DE DATOS\n');

    // 1. Verificar todas las sesiones sin filtro
    const todasSesiones = await prisma.session.count();
    logger.info(`Total sesiones en BD: ${todasSesiones}`);
    
    // 2. Verificar sesiones de la organización
    const orgId = 'a5dfb0b4-c608-4a9e-b47b-d57a2e4d8c26';
    const sesionesOrg = await prisma.session.findMany({
      where: { organizationId: orgId },
      select: { id: true, organizationId: true, startTime: true },
      take: 5
    });
    logger.info(`\nSesiones de org ${orgId}: ${sesionesOrg.length}`);
    if (sesionesOrg.length > 0) {
      logger.info('Primeras 5 sesiones:');
      sesionesOrg.forEach((s, i) => {
        logger.info(`  ${i + 1}. ${s.id.substring(0, 8)}... - ${s.startTime}`);
      });
    }
    
    // 3. Verificar todas las organizaciones
    const orgs = await prisma.$queryRaw<Array<{ organizationId: string; count: bigint }>>`
      SELECT "organizationId", COUNT(*)::bigint as count
      FROM "Session"
      GROUP BY "organizationId"
      ORDER BY count DESC
    `;
    logger.info(`\nOrganizaciones encontradas: ${orgs.length}`);
    orgs.forEach((o, i) => {
      logger.info(`  ${i + 1}. ${o.organizationId} - ${Number(o.count)} sesiones`);
    });
    
    // 4. Verificar eventos totales
    const totalEventos = await prisma.stability_events.count();
    logger.info(`\nTotal eventos en BD: ${totalEventos.toLocaleString()}`);
    
    // 5. Verificar eventos de la organización
    const eventosOrg = await prisma.$queryRaw<Array<{ count: bigint }>>`
      SELECT COUNT(*)::bigint as count
      FROM stability_events se
      INNER JOIN "Session" s ON se.session_id = s.id
      WHERE s."organizationId" = ${orgId}
    `;
    logger.info(`Eventos de org ${orgId}: ${Number(eventosOrg[0].count).toLocaleString()}`);
    
    // 6. Último evento
    const ultimoEvento = await prisma.stability_events.findFirst({
      orderBy: { timestamp: 'desc' },
      select: { id: true, session_id: true, timestamp: true, type: true }
    });
    if (ultimoEvento) {
      logger.info(`\nÚltimo evento:`);
      logger.info(`  ID: ${ultimoEvento.id.substring(0, 8)}...`);
      logger.info(`  Sesión: ${ultimoEvento.session_id.substring(0, 8)}...`);
      logger.info(`  Tipo: ${ultimoEvento.type}`);
      logger.info(`  Timestamp: ${ultimoEvento.timestamp}`);
    }

  } catch (error) {
    logger.error('❌ Error:', error);
  } finally {
    await prisma.$disconnect();
  }
}

verificar();
