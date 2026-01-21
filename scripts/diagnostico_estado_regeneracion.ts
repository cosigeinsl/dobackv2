import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

async function diagnosticarEstado() {
  try {
    const orgId = 'a5dfb0b4-c608-4a9e-b47b-d57a2e4d8c26';

    console.log('\n🔍 DIAGNÓSTICO COMPLETO DE REGENERACIÓN\n');
    console.log('='.repeat(60));

    // 1. Estado general de sesiones
    const totalSesiones = await prisma.session.count({
      where: { organizationId: orgId }
    });

    const sesionesConEventos = await prisma.$queryRaw<Array<{ count: bigint }>>`
      SELECT COUNT(DISTINCT session_id) as count 
      FROM stability_events 
      WHERE session_id IN (
        SELECT id FROM "Session" WHERE "organizationId" = ${orgId}
      )
    `;

    const numSesionesConEventos = Number(sesionesConEventos[0].count);

    console.log(`\n📊 ESTADÍSTICAS GENERALES:`);
    console.log(`   Total sesiones: ${totalSesiones}`);
    console.log(`   Sesiones con eventos: ${numSesionesConEventos}`);
    console.log(`   Sesiones pendientes: ${totalSesiones - numSesionesConEventos}`);
    console.log(`   Progreso: ${((numSesionesConEventos / totalSesiones) * 100).toFixed(1)}%`);

    // 2. Último evento procesado
    const ultimoEvento = await prisma.stability_events.findFirst({
      orderBy: { timestamp: 'desc' },
      select: {
        session_id: true,
        timestamp: true,
        type: true,
        severity: true
      }
    });

    if (ultimoEvento) {
      const tiempoTranscurrido = Date.now() - ultimoEvento.timestamp.getTime();
      const minutosAtras = Math.floor(tiempoTranscurrido / 60000);
      const horasAtras = Math.floor(minutosAtras / 60);

      console.log(`\n⏰ ÚLTIMO EVENTO PROCESADO:`);
      console.log(`   Tipo: ${ultimoEvento.type}`);
      console.log(`   Severidad: ${ultimoEvento.severity}`);
      console.log(`   Sesión: ${ultimoEvento.session_id.substring(0, 8)}...`);
      console.log(`   Timestamp: ${ultimoEvento.timestamp.toISOString()}`);
      console.log(`   Hace: ${horasAtras > 0 ? `${horasAtras}h ${minutosAtras % 60}m` : `${minutosAtras}m`}`);
    }

    // 3. Eventos frontales
    const eventosFrontales = await prisma.$queryRaw<Array<{ count: bigint }>>`
      SELECT COUNT(*)::bigint as count
      FROM stability_events se
      INNER JOIN "Session" s ON se.session_id = s.id
      WHERE s."organizationId" = ${orgId}
        AND se.type LIKE '%FRONTAL%'
    `;

    const totalEventos = await prisma.$queryRaw<Array<{ count: bigint }>>`
      SELECT COUNT(*)::bigint as count
      FROM stability_events se
      INNER JOIN "Session" s ON se.session_id = s.id
      WHERE s."organizationId" = ${orgId}
    `;

    console.log(`\n🎯 EVENTOS FRONTALES:`);
    const numTotalEventos = Number(totalEventos[0].count);
    const numEventosFrontales = Number(eventosFrontales[0].count);
    console.log(`   Total eventos: ${numTotalEventos.toLocaleString()}`);
    console.log(`   Eventos frontales: ${numEventosFrontales.toLocaleString()}`);
    console.log(`   Porcentaje: ${((numEventosFrontales / numTotalEventos) * 100).toFixed(1)}%`);

    // 4. Sesiones grandes sin eventos
    const sesionesGrandes = await prisma.$queryRaw<Array<{
      session_id: string;
      count: bigint;
      tiene_eventos: boolean;
    }>>`
      SELECT 
        s.id as session_id,
        COUNT(sm.id) as count,
        EXISTS(
          SELECT 1 FROM stability_events se 
          WHERE se.session_id = s.id
        ) as tiene_eventos
      FROM "Session" s
      LEFT JOIN "StabilityMeasurement" sm ON sm."sessionId" = s.id
      WHERE s."organizationId" = ${orgId}
      GROUP BY s.id
      HAVING COUNT(sm.id) >= 50000
      ORDER BY COUNT(sm.id) DESC
      LIMIT 20
    `;

    console.log(`\n📦 SESIONES GRANDES (>=50K mediciones):`);
    const grandesSinEventos = sesionesGrandes.filter(s => !s.tiene_eventos);
    const grandesConEventos = sesionesGrandes.filter(s => s.tiene_eventos);

    console.log(`   Total grandes: ${sesionesGrandes.length}`);
    console.log(`   ✅ Con eventos: ${grandesConEventos.length}`);
    console.log(`   ❌ Sin eventos: ${grandesSinEventos.length}`);

    if (grandesSinEventos.length > 0) {
      console.log(`\n   ⚠️  Sesiones grandes pendientes:`);
      grandesSinEventos.slice(0, 5).forEach((s, i) => {
        console.log(`      ${i + 1}. ${s.session_id.substring(0, 8)}... - ${Number(s.count).toLocaleString()} mediciones`);
      });
    }

    // 5. Sesiones normales sin eventos
    const sesionesNormales = await prisma.$queryRaw<Array<{
      session_id: string;
      count: bigint;
    }>>`
      SELECT 
        s.id as session_id,
        COUNT(sm.id) as count
      FROM "Session" s
      LEFT JOIN "StabilityMeasurement" sm ON sm."sessionId" = s.id
      LEFT JOIN stability_events se ON se.session_id = s.id
      WHERE s."organizationId" = ${orgId}
        AND se.id IS NULL
      GROUP BY s.id
      HAVING COUNT(sm.id) > 0 AND COUNT(sm.id) < 50000
      ORDER BY COUNT(sm.id) DESC
      LIMIT 10
    `;

    console.log(`\n📋 SESIONES NORMALES PENDIENTES (muestra):`);
    if (sesionesNormales.length > 0) {
      sesionesNormales.forEach((s, i) => {
        console.log(`   ${i + 1}. ${s.session_id.substring(0, 8)}... - ${Number(s.count).toLocaleString()} mediciones`);
      });
    } else {
      console.log(`   ✅ Todas las sesiones normales tienen eventos`);
    }

    // 6. Eventos recientes (últimos 5 minutos)
    const cincoMinAtras = new Date(Date.now() - 5 * 60 * 1000);
    const eventosRecientesRaw = await prisma.$queryRaw<Array<{ count: bigint }>>`
      SELECT COUNT(*)::bigint as count
      FROM stability_events se
      INNER JOIN "Session" s ON se.session_id = s.id
      WHERE s."organizationId" = ${orgId}
        AND se.timestamp >= ${cincoMinAtras}
    `;
    const eventosRecientes = Number(eventosRecientesRaw[0].count);

    console.log(`\n⚡ ACTIVIDAD RECIENTE:`);
    if (eventosRecientes > 0) {
      console.log(`   ✅ ${eventosRecientes} eventos en los últimos 5 minutos`);
      console.log(`   → Proceso activo`);
    } else {
      console.log(`   ⚠️  Sin eventos en los últimos 5 minutos`);
      console.log(`   → Proceso puede estar detenido o procesando sesión grande`);
    }

    // 7. Resumen y recomendación
    console.log(`\n${'='.repeat(60)}`);
    console.log(`\n💡 RECOMENDACIÓN:`);

    if (eventosRecientes > 0) {
      console.log(`   ✅ El proceso está activo. Esperar a que complete.`);
    } else if (grandesSinEventos.length > 0) {
      console.log(`   ⚠️  Hay ${grandesSinEventos.length} sesiones grandes pendientes.`);
      console.log(`   💡 Ejecutar script mejorado para procesarlas secuencialmente:`);
      console.log(`      cd backend`);
      console.log(`      npx ts-node src/scripts/regenerar-datos-sesiones-mejorado.ts ${orgId} --force --only-events`);
    } else if (sesionesNormales.length > 0) {
      console.log(`   ⚠️  Hay sesiones normales pendientes.`);
      console.log(`   💡 Ejecutar script mejorado para procesarlas en paralelo:`);
      console.log(`      cd backend`);
      console.log(`      npx ts-node src/scripts/regenerar-datos-sesiones-mejorado.ts ${orgId} --force --only-events`);
    } else {
      console.log(`   ✅ Todas las sesiones han sido procesadas.`);
    }

    console.log(`\n`);

  } catch (error) {
    console.error('❌ Error en diagnóstico:', error);
  } finally {
    await prisma.$disconnect();
  }
}

diagnosticarEstado();
