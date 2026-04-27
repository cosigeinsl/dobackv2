const { PrismaClient } = require('@prisma/client');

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

  // 1. Resumen de tablas
  console.log('[1/20] RESUMEN DE TABLAS...');
  const [
    gpsCount, stabilityCount, rotativoCount, canCount,
    sessionCount, vehicleCount, stabilityEventsCount, violationsCount
  ] = await Promise.all([
    prisma.gpsMeasurement.count(),
    prisma.stabilityMeasurement.count(),
    prisma.rotativoMeasurement.count(),
    prisma.canMeasurement.count(),
    prisma.session.count(),
    prisma.vehicle.count(),
    prisma.stability_events.count(),
    prisma.speedViolation.count()
  ]);
  
  console.log(`
Tabla                     | Registros
-------------------------|----------
GpsMeasurement           | ${gpsCount.toLocaleString()}
StabilityMeasurement     | ${stabilityCount.toLocaleString()}
RotativoMeasurement      | ${rotativoCount.toLocaleString()}
CanMeasurement          | ${canCount.toLocaleString()}
Session                 | ${sessionCount.toLocaleString()}
Vehicle                 | ${vehicleCount.toLocaleString()}
stability_events        | ${stabilityEventsCount.toLocaleString()}
speed_violations        | ${violationsCount.toLocaleString()}
`);

  // 2. GPS - Calidad de senal
  console.log('[2/20] GPS - CALIDAD DE SENAL...');
  const gpsSatellites = await prisma.$queryRaw`
    SELECT 
      CASE 
        WHEN satellites >= 8 THEN 'Excelente (8+)'
        WHEN satellites >= 5 THEN 'Buena (5-7)'
        WHEN satellites >= 4 THEN 'Aceptable (4)'
        ELSE 'Deficiente (<4)'
      END as calidad,
      COUNT(*)::int as lecturas
    FROM "GpsMeasurement"
    GROUP BY 1
    ORDER BY COUNT(*) DESC
  `;
  console.log('Calidad      | Lecturas');
  console.log('-------------|----------');
  gpsSatellites.forEach(r => console.log(`${r.calidad.padEnd(12)} | ${r.lecturas.toLocaleString()}`));

  // 3. GPS - Estadisticas velocidad
  console.log('\n[3/20] GPS - ESTADISTICAS DE VELOCIDAD...');
  const gpsSpeed = await prisma.$queryRaw`
    SELECT 
      COUNT(*)::bigint as total,
      ROUND(AVG(speed)::numeric, 2) as avg_speed,
      ROUND(MAX(speed)::numeric, 2) as max_speed,
      COUNT(*) FILTER (WHERE speed = 0)::bigint as stopped,
      COUNT(*) FILTER (WHERE speed > 0 AND speed <= 30)::bigint as urbano,
      COUNT(*) FILTER (WHERE speed > 30 AND speed <= 60)::bigint as interurbano,
      COUNT(*) FILTER (WHERE speed > 60 AND speed <= 90)::bigint as autopista,
      COUNT(*) FILTER (WHERE speed > 90)::bigint as exceso
    FROM "GpsMeasurement"
  `;
  const s = gpsSpeed[0];
  console.log(`
Total puntos GPS:     ${Number(s.total).toLocaleString()}
Velocidad promedio:   ${s.avg_speed} km/h
Velocidad maxima:    ${s.max_speed} km/h
Puntos detenido:     ${Number(s.stopped).toLocaleString()}
Urbano (0-30):       ${Number(s.urbano).toLocaleString()}
Interurbano (30-60):  ${Number(s.interurbano).toLocaleString()}
Autopista (60-90):   ${Number(s.autopista).toLocaleString()}
Exceso (>90):        ${Number(s.exceso).toLocaleString()}
`);

  // 4. GPS - Top satelites
  console.log('[4/20] GPS - TOP SATELITES (0-20)...');
  const topSatellites = await prisma.$queryRaw`
    SELECT satellites::int, COUNT(*)::int as cnt
    FROM "GpsMeasurement"
    WHERE satellites BETWEEN 0 AND 20
    GROUP BY satellites
    ORDER BY cnt DESC
    LIMIT 10
  `;
  topSatellites.forEach(r => console.log(`  Satelites=${r.satellites.toString().padStart(2)}: ${r.cnt.toLocaleString()} lecturas`));

  // 5. Estabilidad - Resumen
  console.log('\n[5/20] ESTABILIDAD - RESUMEN GENERAL...');
  const stabilityStats = await prisma.$queryRaw`
    SELECT 
      COUNT(*)::bigint as total,
      ROUND(AVG("accmag")::numeric, 4) as avg_accmag,
      ROUND(MAX("accmag")::numeric, 4) as max_accmag,
      ROUND(AVG("si")::numeric, 4) as avg_si,
      ROUND(MAX("si")::numeric, 4) as max_si,
      COUNT(*) FILTER (WHERE "si" > 2.0)::bigint as criticos,
      COUNT(*) FILTER (WHERE "si" > 1.5 AND "si" <= 2.0)::bigint as severos,
      COUNT(*) FILTER (WHERE "si" > 1.0 AND "si" <= 1.5)::bigint as significativos,
      COUNT(*) FILTER (WHERE "si" > 0.5 AND "si" <= 1.0)::bigint as moderados
    FROM "StabilityMeasurement"
  `;
  const st = stabilityStats[0];
  console.log(`
Total mediciones:           ${Number(st.total).toLocaleString()}
acmag promedio:             ${st.avg_accmag}
acmag maximo:               ${st.max_accmag}
SI promedio:                ${st.avg_si}
SI maximo:                  ${st.max_si}
Eventos criticos (>2.0):    ${Number(st.criticos).toLocaleString()}
Eventos severos (1.5-2.0):  ${Number(st.severos).toLocaleString()}
Eventos significativos:      ${Number(st.significativos).toLocaleString()}
Eventos moderados:          ${Number(st.moderados).toLocaleString()}
`);

  // 6. Estabilidad - Eventos por severidad
  console.log('[6/20] ESTABILIDAD - EVENTOS POR SEVERIDAD...');
  const eventsBySeverity = await prisma.stability_events.groupBy({
    by: ['severity'],
    _count: { id: true },
    orderBy: { _count: { id: 'desc' } }
  });
  console.log('Severidad | Cantidad');
  console.log('----------|----------');
  eventsBySeverity.forEach(r => console.log(`${(r.severity || 'N/A').padEnd(9)} | ${r._count.id.toLocaleString()}`));

  // 7. Estabilidad - Top tipos de eventos
  console.log('\n[7/20] ESTABILIDAD - TOP 15 TIPOS DE EVENTOS...');
  const topEvents = await prisma.$queryRaw`
    SELECT type, COUNT(*)::int as cnt
    FROM "stability_events"
    GROUP BY type
    ORDER BY cnt DESC
    LIMIT 15
  `;
  topEvents.forEach(r => console.log(`  ${r.type.substring(0, 50)}: ${r.cnt.toLocaleString()}`));

  // 8. Rotativo - Estados
  console.log('\n[8/20] ROTATIVO - ESTADOS...');
  const rotativoStates = await prisma.$queryRaw`
    SELECT state, COUNT(*)::int as cnt, COUNT(DISTINCT "sessionId")::int as sesiones
    FROM "RotativoMeasurement"
    GROUP BY state
    ORDER BY cnt DESC
  `;
  console.log('Estado | Mediciones | Sesiones');
  console.log('-------|------------|----------');
  rotativoStates.forEach(r => console.log(`${(r.state || 'N/A').padEnd(7)} | ${r.cnt.toLocaleString().padStart(11)} | ${r.sesiones.toLocaleString()}`));

  // 9. Rotativo - Tiempo por estado
  console.log('\n[9/20] ROTATIVO - TIEMPO POR ESTADO...');
  const rotativoTime = await prisma.$queryRaw`
    WITH ordered AS (
      SELECT 
        "sessionId",
        timestamp,
        state,
        LEAD(timestamp) OVER (PARTITION BY "sessionId" ORDER BY timestamp) as next_ts
      FROM "RotativoMeasurement"
    ),
    durations AS (
      SELECT 
        state,
        EXTRACT(EPOCH FROM (next_ts - timestamp)) as duration_seconds
      FROM ordered
      WHERE next_ts IS NOT NULL
    )
    SELECT 
      state,
      COUNT(*)::int as transiciones,
      ROUND(SUM(duration_seconds)/60, 2) as total_min,
      ROUND(AVG(duration_seconds)/60, 2) as avg_min
    FROM durations
    GROUP BY state
    ORDER BY SUM(duration_seconds) DESC
  `;
  console.log('Estado | Transiciones | Tiempo Total (min) | Promedio (min)');
  console.log('-------|--------------|-------------------|---------------');
  rotativoTime.forEach(r => console.log(`${(r.state || 'N/A').padEnd(7)} | ${r.transiciones.toLocaleString().padStart(12)} | ${r.total_min.toString().padStart(17)} | ${r.avg_min}`));

  // 10. CAN - Resumen
  console.log('\n[10/20] CAN - RESUMEN GENERAL...');
  const canStats = await prisma.$queryRaw`
    SELECT 
      COUNT(*)::bigint as total,
      ROUND(AVG("engineRpm")::numeric, 0) as avg_rpm,
      ROUND(MAX("engineRpm")::numeric, 0) as max_rpm,
      ROUND(AVG("vehicleSpeed")::numeric, 2) as avg_speed,
      ROUND(MAX("vehicleSpeed")::numeric, 2) as max_speed,
      COUNT(*) FILTER (WHERE "absActive" = true)::bigint as abs_count,
      COUNT(*) FILTER (WHERE "espActive" = true)::bigint as esp_count
    FROM "CanMeasurement"
  `;
  const c = canStats[0];
  console.log(`
Total mediciones CAN:      ${Number(c.total).toLocaleString()}
RPM promedio:              ${c.avg_rpm}
RPM maximo:                ${c.max_rpm}
Velocidad promedio:        ${c.avg_speed} km/h
Velocidad maxima:          ${c.max_speed} km/h
ABS activaciones:          ${Number(c.abs_count).toLocaleString()}
ESP activaciones:          ${Number(c.esp_count).toLocaleString()}
`);

  // 11. Excesos de velocidad
  console.log('[11/20] VELOCIDAD - EXCESOS DETECTADOS...');
  const violations = await prisma.$queryRaw`
    SELECT violationType, COUNT(*)::int as cnt, ROUND(AVG(excess)::numeric, 2) as avg_excess
    FROM "speed_violations"
    GROUP BY violationType
    ORDER BY cnt DESC
    LIMIT 10
  `;
  console.log('Tipo              | Cantidad    | Exceso Promedio');
  console.log('------------------|-------------|----------------');
  violations.forEach(r => console.log(`${(r.violationType || 'N/A').substring(0, 17).padEnd(17)} | ${r.cnt.toLocaleString().padStart(11)} | ${r.avg_excess}`));

  // 12. Sesiones
  console.log('\n[12/20] SESIONES - RESUMEN...');
  const sessions = await prisma.session.groupBy({
    by: ['status'],
    _count: { id: true },
    _avg: { id: true },
    orderBy: { _count: { id: 'desc' } }
  });
  console.log('Estado    | Cantidad');
  console.log('----------|----------');
  sessions.forEach(r => console.log(`${(r.status || 'N/A').padEnd(9)} | ${r._count.id.toLocaleString()}`));

  // 13. Por organizacion
  console.log('\n[13/20] DATOS POR ORGANIZACION...');
  const orgs = await prisma.organization.findMany({
    include: {
      _count: {
        select: {
          sessions: true,
          vehicles: true
        }
      }
    }
  });
  console.log('Organizacion                        | Sesiones | Vehiculos');
  console.log('-------------------------------------|----------|----------');
  orgs.forEach(o => console.log(`${o.name.substring(0, 37).padEnd(38)} | ${o._count.sessions.toLocaleString().padStart(8)} | ${o._count.vehicles.toLocaleString()}`));

  // 14. Vehiculos top
  console.log('\n[14/20] VEHICULOS TOP - VOLUMEN DE DATOS...');
  const topVehicles = await prisma.$queryRaw`
    SELECT 
      v.name,
      v.identifier,
      COUNT(DISTINCT s.id)::int as sesiones,
      COUNT(g.id)::int as gps_puntos,
      COUNT(st.id)::int as estabilidad,
      COUNT(r.id)::int as rotativo
    FROM "Vehicle" v
    LEFT JOIN "Session" s ON s."vehicleId" = v.id
    LEFT JOIN "GpsMeasurement" g ON g."sessionId" = s.id
    LEFT JOIN "StabilityMeasurement" st ON st."sessionId" = s.id
    LEFT JOIN "RotativoMeasurement" r ON r."sessionId" = s.id
    GROUP BY v.id, v.name, v.identifier
    ORDER BY sesiones DESC
    LIMIT 15
  `;
  console.log('Vehiculo                   | ID         | Sesiones | GPS      | Estab.   | Rotat.');
  console.log('---------------------------|------------|----------|----------|----------|-------');
  topVehicles.forEach(r => {
    const name = r.name ? r.name.substring(0, 24) : 'N/A';
    const id = r.identifier ? r.identifier.substring(0, 10) : 'N/A';
    console.log(`${name.padEnd(25)} | ${id.padEnd(10)} | ${r.sesiones.toString().padStart(8)} | ${r.gps_puntos.toLocaleString().padStart(8)} | ${r.estabilidad.toLocaleString().padStart(8)} | ${r.rotativo.toString().padStart(6)}`);
  });

  console.log('\n============================================');
  console.log('  ANALISIS COMPLETO FINALIZADO');
  console.log('============================================');
}

main()
  .catch(console.error)
  .finally(() => prisma.$disconnect());
