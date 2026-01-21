import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

async function verificar() {
  try {
    console.log('\n🔍 VERIFICACIÓN DIRECTA DE DATOS\n');
    
    // 1. Verificar todas las sesiones sin filtro
    const todasSesiones = await prisma.session.count();
    console.log(`Total sesiones en BD: ${todasSesiones}`);
    
    // 2. Verificar sesiones de la organización
    const orgId = 'a5dfb0b4-c608-4a9e-b47b-d57a2e4d8c26';
    const sesionesOrg = await prisma.session.findMany({
      where: { organizationId: orgId },
      select: { id: true, organizationId: true, startTime: true },
      take: 5
    });
    console.log(`\nSesiones de org ${orgId}: ${sesionesOrg.length}`);
    if (sesionesOrg.length > 0) {
      console.log('Primeras 5 sesiones:');
      sesionesOrg.forEach((s, i) => {
        console.log(`  ${i + 1}. ${s.id.substring(0, 8)}... - ${s.startTime}`);
      });
    }
    
    // 3. Verificar todas las organizaciones
    const orgs = await prisma.$queryRaw<Array<{ organizationId: string; count: bigint }>>`
      SELECT "organizationId", COUNT(*)::bigint as count
      FROM "Session"
      GROUP BY "organizationId"
      ORDER BY count DESC
    `;
    console.log(`\nOrganizaciones encontradas: ${orgs.length}`);
    orgs.forEach((o, i) => {
      console.log(`  ${i + 1}. ${o.organizationId} - ${Number(o.count)} sesiones`);
    });
    
    // 4. Verificar eventos totales
    const totalEventos = await prisma.stability_events.count();
    console.log(`\nTotal eventos en BD: ${totalEventos.toLocaleString()}`);
    
    // 5. Verificar eventos de la organización
    const eventosOrg = await prisma.$queryRaw<Array<{ count: bigint }>>`
      SELECT COUNT(*)::bigint as count
      FROM stability_events se
      INNER JOIN "Session" s ON se.session_id = s.id
      WHERE s."organizationId" = ${orgId}
    `;
    console.log(`Eventos de org ${orgId}: ${Number(eventosOrg[0].count).toLocaleString()}`);
    
    // 6. Último evento
    const ultimoEvento = await prisma.stability_events.findFirst({
      orderBy: { timestamp: 'desc' },
      select: { id: true, session_id: true, timestamp: true, type: true }
    });
    if (ultimoEvento) {
      console.log(`\nÚltimo evento:`);
      console.log(`  ID: ${ultimoEvento.id.substring(0, 8)}...`);
      console.log(`  Sesión: ${ultimoEvento.session_id.substring(0, 8)}...`);
      console.log(`  Tipo: ${ultimoEvento.type}`);
      console.log(`  Timestamp: ${ultimoEvento.timestamp}`);
    }
    
  } catch (error) {
    console.error('❌ Error:', error);
  } finally {
    await prisma.$disconnect();
  }
}

verificar();
