import { PrismaClient } from '@prisma/client';

const { logger } = require('./utils/logger');
const prisma = new PrismaClient();

async function diagnosticarEstado() {
  try {
    const orgId = 'a5dfb0b4-c608-4a9e-b47b-d57a2e4d8c26';

    logger.info('\n🔍 DIAGNÓSTICO COMPLETO DE REGENERACIÓN\n');
    logger.info('='.repeat(60));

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

    logger.info(`\n📊 ESTADÍSTICAS GENERALES:`);
    logger.info(`   Total sesiones: ${totalSesiones}`);
    logger.info(`   Sesiones con eventos: ${numSesionesConEventos}`);
    logger.info(`   Sesiones pendientes: ${totalSesiones - numSesionesConEventos}`);
    logger.info(`   Progreso: ${((numSesionesConEventos / totalSesiones) * 100).toFixed(1)}%`);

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

      logger.info(`\n⏰ ÚLTIMO EVENTO PROCESADO:`);
      logger.info(`   Tipo: ${ultimoEvento.type}`);
      logger.info(`   Severidad: ${ultimoEvento.severity}`);
      logger.info(`   Sesión: ${ultimoEvento.session_id.substring(0, 8)}...`);
      logger.info(`   Timestamp: ${ultimoEvento.timestamp.toISOString()}`);
      logger.info(`   Hace: ${horasAtras > 0 ? `${horasAtras}h ${minutosAtras % 60}m` : `${minutosAtras}m`}`);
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

    logger.info(`\n🎯 EVENTOS FRONTALES:`);
    const numTotalEventos = Number(totalEventos[0].count);
    const numEventosFrontales = Number(eventosFrontales[0].count);
    logger.info(`   Total eventos: ${numTotalEventos.toLocaleString()}`);
    logger.info(`   Eventos frontales: ${numEventosFrontales.toLocaleString()}`);
    logger.info(`   Porcentaje: ${((numEventosFrontales / numTotalEventos) * 100).toFixed(1)}%`);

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

    logger.info(`\n📦 SESIONES GRANDES (>=50K mediciones):`);
    const grandesSinEventos = sesionesGrandes.filter(s => !s.tiene_eventos);
    const grandesConEventos = sesionesGrandes.filter(s => s.tiene_eventos);

    logger.info(`   Total grandes: ${sesionesGrandes.length}`);
    logger.info(`   ✅ Con eventos: ${grandesConEventos.length}`);
    logger.info(`   ❌ Sin eventos: ${grandesSinEventos.length}`);

    if (grandesSinEventos.length > 0) {
      logger.info(`\n   ⚠️  Sesiones grandes pendientes:`);
      grandesSinEventos.slice(0, 5).forEach((s, i) => {
        logger.info(`      ${i + 1}. ${s.session_id.substring(0, 8)}... - ${Number(s.count).toLocaleString()} mediciones`);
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

    logger.info(`\n📋 SESIONES NORMALES PENDIENTES (muestra):`);
    if (sesionesNormales.length > 0) {
      sesionesNormales.forEach((s, i) => {
        logger.info(`   ${i + 1}. ${s.session_id.substring(0, 8)}... - ${Number(s.count).toLocaleString()} mediciones`);
      });
    } else {
      logger.info(`   ✅ Todas las sesiones normales tienen eventos`);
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

    logger.info(`\n⚡ ACTIVIDAD RECIENTE:`);
    if (eventosRecientes > 0) {
      logger.info(`   ✅ ${eventosRecientes} eventos en los últimos 5 minutos`);
      logger.info(`   → Proceso activo`);
    } else {
      logger.info(`   ⚠️  Sin eventos en los últimos 5 minutos`);
      logger.info(`   → Proceso puede estar detenido o procesando sesión grande`);
    }

    // 7. Resumen y recomendación
    logger.info(`\n${'='.repeat(60)}`);
    logger.info(`\n💡 RECOMENDACIÓN:`);

    if (eventosRecientes > 0) {
      logger.info(`   ✅ El proceso está activo. Esperar a que complete.`);
    } else if (grandesSinEventos.length > 0) {
      logger.info(`   ⚠️  Hay ${grandesSinEventos.length} sesiones grandes pendientes.`);
      logger.info(`   💡 Ejecutar script mejorado para procesarlas secuencialmente:`);
      logger.info(`      cd backend`);
      logger.info(`      npx ts-node src/scripts/regenerar-datos-sesiones-mejorado.ts ${orgId} --force --only-events`);
    } else if (sesionesNormales.length > 0) {
      logger.info(`   ⚠️  Hay sesiones normales pendientes.`);
      logger.info(`   💡 Ejecutar script mejorado para procesarlas en paralelo:`);
      logger.info(`      cd backend`);
      logger.info(`      npx ts-node src/scripts/regenerar-datos-sesiones-mejorado.ts ${orgId} --force --only-events`);
    } else {
      logger.info(`   ✅ Todas las sesiones han sido procesadas.`);
    }

    logger.info(`\n`);

  } catch (error) {
    logger.error('❌ Error en diagnóstico:', error);
  } finally {
    await prisma.$disconnect();
  }
}

diagnosticarEstado();
