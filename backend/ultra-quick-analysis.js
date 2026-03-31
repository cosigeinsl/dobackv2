const { PrismaClient } = require('./node_modules/@prisma/client');

const prisma = new PrismaClient({
  datasources: {
    db: {
      url: 'postgresql://postgres:cosigein@localhost:5432/dobacksoft_prod_1'
    }
  }
});

async function main() {
  console.log('============================================');
  console.log('  ANALISIS COMPLETO DE TELEMETRIA VEHICULAR');
  console.log('  DobackSoft V3 - MODO CONTROL TOTAL');
  console.log('============================================\n');

  try {
    // Simple counts
    console.log('[1] CONTEO DE TABLAS...');
    const gps = await prisma.$queryRaw`SELECT COUNT(*)::bigint as c FROM "GpsMeasurement"`;
    const stab = await prisma.$queryRaw`SELECT COUNT(*)::bigint as c FROM "StabilityMeasurement"`;
    const rot = await prisma.$queryRaw`SELECT COUNT(*)::bigint as c FROM "RotativoMeasurement"`;
    const can = await prisma.$queryRaw`SELECT COUNT(*)::bigint as c FROM "CanMeasurement"`;
    const sess = await prisma.$queryRaw`SELECT COUNT(*)::bigint as c FROM "Session"`;
    const veh = await prisma.$queryRaw`SELECT COUNT(*)::bigint as c FROM "Vehicle"`;
    const evts = await prisma.$queryRaw`SELECT COUNT(*)::bigint as c FROM "stability_events"`;
    const viol = await prisma.$queryRaw`SELECT COUNT(*)::bigint as c FROM "speed_violations"`;
    
    console.log(`
  GPS:           ${Number(gps[0].c).toLocaleString()}
  Estabilidad:   ${Number(stab[0].c).toLocaleString()}
  Rotativo:      ${Number(rot[0].c).toLocaleString()}
  CAN:           ${Number(can[0].c).toLocaleString()}
  Sesiones:      ${Number(sess[0].c).toLocaleString()}
  Vehiculos:     ${Number(veh[0].c).toLocaleString()}
  Eventos:       ${Number(evts[0].c).toLocaleString()}
  Excesos:       ${Number(viol[0].c).toLocaleString()}
`);

    // GPS stats
    console.log('[2] GPS - VELOCIDAD...');
    const gpsStats = await prisma.$queryRaw`SELECT ROUND(AVG(speed)::numeric,2)::text as avg, ROUND(MAX(speed)::numeric,2)::text as max FROM "GpsMeasurement"`;
    console.log(`  Promedio: ${gpsStats[0].avg} km/h, Maxima: ${gpsStats[0].max} km/h`);

    // GPS satellites
    console.log('\n[3] GPS - SATELITES...');
    const gpsSat = await prisma.$queryRaw`SELECT satellites::int, COUNT(*)::int as c FROM "GpsMeasurement" WHERE satellites BETWEEN 0 AND 20 GROUP BY satellites ORDER BY c DESC LIMIT 6`;
    gpsSat.forEach(r => console.log(`  ${r.satellites} satelites: ${r.c.toLocaleString()}`));

    // Stability
    console.log('\n[4] ESTABILIDAD - SI...');
    const stabStats = await prisma.$queryRaw`SELECT ROUND(AVG("si")::numeric,4)::text as avg, ROUND(MAX("si")::numeric,4)::text as max FROM "StabilityMeasurement"`;
    console.log(`  SI promedio: ${stabStats[0].avg}, Maximo: ${stabStats[0].max}`);

    // Events by severity
    console.log('\n[5] EVENTOS POR SEVERIDAD...');
    const sev = await prisma.$queryRaw`SELECT severity::text, COUNT(*)::int as c FROM "stability_events" GROUP BY severity ORDER BY c DESC`;
    sev.forEach(r => console.log(`  ${(r.severity || 'N/A').padEnd(10)}: ${r.c.toLocaleString()}`));

    // Top events
    console.log('\n[6] TOP 8 TIPOS DE EVENTOS...');
    const topEvt = await prisma.$queryRaw`SELECT LEFT(type, 45) as tipo, COUNT(*)::int as c FROM "stability_events" GROUP BY tipo ORDER BY c DESC LIMIT 8`;
    topEvt.forEach(r => console.log(`  ${r.tipo}: ${r.c.toLocaleString()}`));

    // Rotativo
    console.log('\n[7] ROTATIVO - ESTADOS...');
    const rotStates = await prisma.$queryRaw`SELECT state::text, COUNT(*)::int as c FROM "RotativoMeasurement" GROUP BY state ORDER BY c DESC`;
    rotStates.forEach(r => console.log(`  ${(r.state || 'N/A').padEnd(8)}: ${r.c.toLocaleString()}`));

    // CAN
    console.log('\n[8] CAN - RPM...');
    const canRpm = await prisma.$queryRaw`SELECT ROUND(AVG("engineRpm")::numeric,0)::text as avg, ROUND(MAX("engineRpm")::numeric,0)::text as max FROM "CanMeasurement"`;
    console.log(`  RPM promedio: ${canRpm[0].avg}, Maximo: ${canRpm[0].max}`);

    // Speed violations
    console.log('\n[9] EXCESOS VELOCIDAD...');
    const viols = await prisma.$queryRaw`SELECT "violationType"::text, COUNT(*)::int as c FROM "speed_violations" GROUP BY "violationType" ORDER BY c DESC LIMIT 5`;
    viols.forEach(r => console.log(`  ${(r.violationType || 'N/A').substring(0, 20)}: ${r.c.toLocaleString()}`));

    // Sessions by status
    console.log('\n[10] SESIONES POR ESTADO...');
    const sessStatus = await prisma.$queryRaw`SELECT status::text, COUNT(*)::int as c FROM "Session" GROUP BY status ORDER BY c DESC`;
    sessStatus.forEach(r => console.log(`  ${(r.status || 'N/A').padEnd(12)}: ${r.c.toLocaleString()}`));

    // Organizations
    console.log('\n[11] ORGANIZACIONES...');
    const orgs = await prisma.$queryRaw`SELECT o.name::text, COUNT(s.id)::int as s FROM "Organization" o LEFT JOIN "Session" s ON s."organizationId" = o.id GROUP BY o.id, o.name ORDER BY s DESC LIMIT 5`;
    orgs.forEach(r => console.log(`  ${r.name.substring(0, 35).padEnd(36)}: ${r.s} sesiones`));

    console.log('\n============================================');
    console.log('  ANALISIS COMPLETO FINALIZADO');
    console.log('============================================');

  } catch (err) {
    console.error('Error:', err.message);
  } finally {
    await prisma.$disconnect();
  }
}

main();
