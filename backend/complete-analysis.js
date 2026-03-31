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
    console.log('============================================');
    console.log('  SECCION 1: RESUMEN DE DATOS');
    console.log('============================================\n');
    
    const gps = await prisma.$queryRaw`SELECT COUNT(*)::bigint as c FROM "GpsMeasurement"`;
    const stab = await prisma.$queryRaw`SELECT COUNT(*)::bigint as c FROM "StabilityMeasurement"`;
    const rot = await prisma.$queryRaw`SELECT COUNT(*)::bigint as c FROM "RotativoMeasurement"`;
    const sess = await prisma.$queryRaw`SELECT COUNT(*)::bigint as c FROM "Session"`;
    const veh = await prisma.$queryRaw`SELECT COUNT(*)::bigint as c FROM "Vehicle"`;
    const evts = await prisma.$queryRaw`SELECT COUNT(*)::bigint as c FROM "stability_events"`;
    const viol = await prisma.$queryRaw`SELECT COUNT(*)::bigint as c FROM "speed_violations"`;
    
    console.log('TABLAS PRINCIPALES:');
    console.log(`  GPS:              ${Number(gps[0].c).toLocaleString()} registros`);
    console.log(`  Estabilidad:      ${Number(stab[0].c).toLocaleString()} registros`);
    console.log(`  Rotativo:         ${Number(rot[0].c).toLocaleString()} registros`);
    console.log(`  Sesiones:         ${Number(sess[0].c).toLocaleString()} sesiones`);
    console.log(`  Vehiculos:        ${Number(veh[0].c).toLocaleString()} vehiculos`);
    console.log(`  Eventos:          ${Number(evts[0].c).toLocaleString()} eventos`);
    console.log(`  Excesos vel.:     ${Number(viol[0].c).toLocaleString()} excesos`);

    console.log('\n============================================');
    console.log('  SECCION 2: GPS');
    console.log('============================================\n');

    const gpsStats = await prisma.$queryRaw`SELECT 
      ROUND(AVG(speed)::numeric,2)::text as avg_speed, 
      ROUND(MAX(speed)::numeric,2)::text as max_speed,
      ROUND(AVG(satellites)::numeric,1)::text as avg_sat
    FROM "GpsMeasurement"`;
    console.log(`Velocidad promedio: ${gpsStats[0].avg_speed} km/h`);
    console.log(`Velocidad maxima:  ${gpsStats[0].max_speed} km/h`);
    console.log(`Satelites prom.:   ${gpsStats[0].avg_sat}`);

    console.log('\nDISTRIBUCION DE SATELITES:');
    const gpsSat = await prisma.$queryRaw`SELECT satellites::int, COUNT(*)::int as c FROM "GpsMeasurement" WHERE satellites BETWEEN 0 AND 15 GROUP BY satellites ORDER BY c DESC LIMIT 8`;
    let totalSat = 0;
    gpsSat.forEach(r => totalSat += r.c);
    let acum = 0;
    gpsSat.forEach(r => {
      acum += r.c;
      const pct = (acum / totalSat * 100).toFixed(1);
      console.log(`  ${r.satellites.toString().padStart(2)} satelites: ${r.c.toLocaleString().padStart(10)} (${pct}% acumulado)`);
    });

    console.log('\nCALIDAD GPS:');
    const gpsQual = await prisma.$queryRaw`SELECT 
      COUNT(*) FILTER (WHERE satellites >= 8)::bigint as excelente,
      COUNT(*) FILTER (WHERE satellites >= 5 AND satellites < 8)::bigint as buena,
      COUNT(*) FILTER (WHERE satellites >= 4 AND satellites < 5)::bigint as aceptable,
      COUNT(*) FILTER (WHERE satellites < 4)::bigint as deficiente
    FROM "GpsMeasurement"`;
    const q = gpsQual[0];
    console.log(`  Excelente (8+):   ${Number(q.excelente).toLocaleString()}`);
    console.log(`  Buena (5-7):     ${Number(q.buena).toLocaleString()}`);
    console.log(`  Aceptable (4):   ${Number(q.aceptable).toLocaleString()}`);
    console.log(`  Deficiente (<4): ${Number(q.deficiente).toLocaleString()}`);

    console.log('\nDISTRIBUCION DE VELOCIDAD:');
    const gpsSpeedDist = await prisma.$queryRaw`SELECT 
      COUNT(*) FILTER (WHERE speed = 0)::bigint as stopped,
      COUNT(*) FILTER (WHERE speed > 0 AND speed <= 20)::bigint as slow,
      COUNT(*) FILTER (WHERE speed > 20 AND speed <= 40)::bigint as urban,
      COUNT(*) FILTER (WHERE speed > 40 AND speed <= 60)::bigint as road,
      COUNT(*) FILTER (WHERE speed > 60 AND speed <= 90)::bigint as highway,
      COUNT(*) FILTER (WHERE speed > 90)::bigint as overspeed
    FROM "GpsMeasurement"`;
    const sd = gpsSpeedDist[0];
    console.log(`  Detenido (0):       ${Number(sd.stopped).toLocaleString()}`);
    console.log(`  Lento (1-20):       ${Number(sd.slow).toLocaleString()}`);
    console.log(`  Urbano (21-40):     ${Number(sd.urban).toLocaleString()}`);
    console.log(`  Carretera (41-60):   ${Number(sd.road).toLocaleString()}`);
    console.log(`  Autopista (61-90):   ${Number(sd.highway).toLocaleString()}`);
    console.log(`  Exceso (>90):       ${Number(sd.overspeed).toLocaleString()}`);

    console.log('\n============================================');
    console.log('  SECCION 3: ESTABILIDAD');
    console.log('============================================\n');

    const stabStats = await prisma.$queryRaw`SELECT 
      ROUND(AVG("accmag")::numeric,2)::text as avg_accmag,
      ROUND(MAX("accmag")::numeric,2)::text as max_accmag,
      ROUND(AVG("si")::numeric,4)::text as avg_si,
      ROUND(MAX("si")::numeric,4)::text as max_si,
      ROUND(AVG(ABS(roll))::numeric,2)::text as avg_roll,
      ROUND(AVG(ABS(pitch))::numeric,2)::text as avg_pitch
    FROM "StabilityMeasurement"`;
    console.log(`acmag promedio: ${stabStats[0].avg_accmag}`);
    console.log(`acmag maximo:   ${stabStats[0].max_accmag}`);
    console.log(`SI promedio:     ${stabStats[0].avg_si}`);
    console.log(`SI maximo:       ${stabStats[0].max_si}`);
    console.log(`Roll promedio:   ${stabStats[0].avg_roll}`);
    console.log(`Pitch promedio:  ${stabStats[0].avg_pitch}`);

    console.log('\nDISTRIBUCION SI:');
    const siDist = await prisma.$queryRaw`SELECT 
      COUNT(*) FILTER (WHERE "si" < 0.3)::bigint as normal,
      COUNT(*) FILTER (WHERE "si" >= 0.3 AND "si" < 0.5)::bigint as bajo,
      COUNT(*) FILTER (WHERE "si" >= 0.5 AND "si" < 0.8)::bigint as moderado,
      COUNT(*) FILTER (WHERE "si" >= 0.8 AND "si" < 1.0)::bigint as notable,
      COUNT(*) FILTER (WHERE "si" >= 1.0 AND "si" < 1.5)::bigint as alto,
      COUNT(*) FILTER (WHERE "si" >= 1.5 AND "si" < 2.0)::bigint as severo,
      COUNT(*) FILTER (WHERE "si" >= 2.0)::bigint as critico
    FROM "StabilityMeasurement"`;
    const si = siDist[0];
    console.log(`  Normal (<0.3):   ${Number(si.normal).toLocaleString()}`);
    console.log(`  Bajo (0.3-0.5): ${Number(si.bajo).toLocaleString()}`);
    console.log(`  Moderado:       ${Number(si.moderado).toLocaleString()}`);
    console.log(`  Notable:        ${Number(si.notable).toLocaleString()}`);
    console.log(`  Alto (1.0-1.5): ${Number(si.alto).toLocaleString()}`);
    console.log(`  Severo (1.5-2): ${Number(si.severo).toLocaleString()}`);
    console.log(`  Critico (>2.0): ${Number(si.critico).toLocaleString()}`);

    console.log('\nEVENTOS POR SEVERIDAD:');
    const sev = await prisma.$queryRaw`SELECT severity::text, COUNT(*)::int as c FROM "stability_events" GROUP BY severity ORDER BY c DESC`;
    sev.forEach(r => console.log(`  ${(r.severity || 'N/A').padEnd(10)}: ${r.c.toLocaleString()}`));

    console.log('\nTOP 10 TIPOS DE EVENTOS:');
    const topEvt = await prisma.$queryRaw`SELECT type::text, severity::text, COUNT(*)::int as c FROM "stability_events" GROUP BY type, severity ORDER BY c DESC LIMIT 10`;
    topEvt.forEach(r => {
      const tipo = r.type ? r.type.substring(0, 40) : 'N/A';
      console.log(`  [${r.severity || '?'}] ${tipo}: ${r.c.toLocaleString()}`);
    });

    console.log('\n============================================');
    console.log('  SECCION 4: ROTATIVO');
    console.log('============================================\n');

    const rotStats = await prisma.$queryRaw`SELECT state::text, COUNT(*)::int as c FROM "RotativoMeasurement" GROUP BY state ORDER BY c DESC`;
    console.log('ESTADOS:');
    rotStats.forEach(r => console.log(`  ${(r.state || 'N/A').padEnd(8)}: ${r.c.toLocaleString()}`));

    console.log('\nANALISIS DE TIEMPO POR ESTADO:');
    const rotTime = await prisma.$queryRaw`
      WITH ordered AS (
        SELECT "sessionId", timestamp, state, 
          LEAD(timestamp) OVER (PARTITION BY "sessionId" ORDER BY timestamp) as next_ts
        FROM "RotativoMeasurement"
      ),
      durations AS (
        SELECT state, EXTRACT(EPOCH FROM (next_ts - timestamp))::numeric as dur
        FROM ordered WHERE next_ts IS NOT NULL
      )
      SELECT state, COUNT(*)::int as trans, 
        ROUND(SUM(dur)/60, 1)::text as total_min,
        ROUND(AVG(dur)/60, 1)::text as avg_min
      FROM durations GROUP BY state ORDER BY SUM(dur) DESC
    `;
    rotTime.forEach(r => {
      console.log(`  ${(r.state || 'N/A').padEnd(8)}: ${r.trans.toLocaleString()} trans, ${r.total_min} min total, ${r.avg_min} min prom`);
    });

    console.log('\n============================================');
    console.log('  SECCION 5: VELOCIDAD/EXCESOS');
    console.log('============================================\n');

    const violStats = await prisma.$queryRaw`SELECT 
      "violationType"::text,
      COUNT(*)::int as c,
      ROUND(AVG(excess)::numeric,1)::text as avg_excess,
      ROUND(MAX(excess)::numeric,1)::text as max_excess
    FROM "speed_violations" GROUP BY "violationType" ORDER BY c DESC`;
    console.log('EXCESOS POR TIPO:');
    violStats.forEach(r => console.log(`  ${(r.violationType || 'N/A').substring(0, 20).padEnd(21)}: ${r.c.toLocaleString()} (exc avg: ${r.avg_excess}, max: ${r.max_excess})`));

    console.log('\n============================================');
    console.log('  SECCION 6: SESIONES');
    console.log('============================================\n');

    const sessStats = await prisma.$queryRaw`SELECT 
      status::text,
      COUNT(*)::int as c,
      ROUND(AVG(EXTRACT(EPOCH FROM (COALESCE("endTime", NOW()) - "startTime"))/60)::numeric,1)::text as avg_dur_min
    FROM "Session" GROUP BY status ORDER BY c DESC`;
    console.log('SESIONES POR ESTADO:');
    sessStats.forEach(r => console.log(`  ${(r.status || 'N/A').padEnd(10)}: ${r.c.toLocaleString()} (dur prom: ${r.avg_dur_min} min)`));

    console.log('\n============================================');
    console.log('  SECCION 7: ORGANIZACIONES');
    console.log('============================================\n');

    const orgs = await prisma.$queryRaw`
      SELECT o.name::text, COUNT(DISTINCT s.id)::int as sesiones, COUNT(DISTINCT v.id)::int as vehiculos
      FROM "Organization" o 
      LEFT JOIN "Session" s ON s."organizationId" = o.id 
      LEFT JOIN "Vehicle" v ON v."organizationId" = o.id 
      GROUP BY o.id, o.name ORDER BY sesiones DESC
    `;
    console.log('ORGANIZACIONES:');
    orgs.forEach(r => console.log(`  ${r.name.substring(0, 30).padEnd(31)}: ${r.sesiones.toLocaleString().padStart(6)} sesiones, ${r.vehiculos} vehiculos`));

    console.log('\n============================================');
    console.log('  SECCION 8: VEHICULOS');
    console.log('============================================\n');

    const vehicles = await prisma.$queryRaw`
      SELECT v.name::text, v.identifier::text,
        COUNT(DISTINCT s.id)::int as sesiones,
        COUNT(g.id)::int as gps_pts,
        COUNT(st.id)::int as stab_pts
      FROM "Vehicle" v
      LEFT JOIN "Session" s ON s."vehicleId" = v.id
      LEFT JOIN "GpsMeasurement" g ON g."sessionId" = s.id
      LEFT JOIN "StabilityMeasurement" st ON st."sessionId" = s.id
      GROUP BY v.id, v.name, v.identifier ORDER BY sesiones DESC LIMIT 10
    `;
    console.log('TOP 10 VEHICULOS POR SESIONES:');
    vehicles.forEach(r => {
      console.log(`  ${(r.name || 'N/A').substring(0, 20).padEnd(21)} (${(r.identifier || 'N/A').substring(0, 8)}): ${r.sesiones} ses, ${r.gps_pts} GPS, ${r.stab_pts} stab`);
    });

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
