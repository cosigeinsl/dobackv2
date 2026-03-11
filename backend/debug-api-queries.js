const { PrismaClient } = require('@prisma/client');
const { logger } = require('./scripts/utils/logger');
const prisma = new PrismaClient();
async function debugApiQueries() {
  try {
    logger.info('🔍 DEPURANDO CONSULTAS DE APIs');
    logger.info('=' .repeat(60));

    const vehicleId = '57fb462e-129a-4d4b-b6d2-414deadc5ba6';
    const startDate = '2025-12-07';
    const endDate = '2025-12-07';
    const organizationId = 'a5dfb0b4-c608-4a9e-b47b-d57a2e4d8c26';

    logger.info(`Vehículo: ${vehicleId}`);
    logger.info(`Fecha: ${startDate}`);
    logger.info(`Organización: ${organizationId}`);

    // 1. Simular consulta de hotspots API
    logger.info('\n🔥 1. SIMULACIÓN HOTSPOTS API:');
    logger.info('Parámetros:', {
      organizationId,
      startDate,
      endDate,
      vehicleIds: [vehicleId],
      minFrequency: 2,
      clusterRadius: 30,
      mode: 'cluster'
    });

    // Obtener sesiones para el vehículo y fecha
    const sessions = await prisma.session.findMany({
      where: {
        vehicleId: vehicleId,
        startTime: {
          gte: new Date(`${startDate}T00:00:00.000Z`),
          lte: new Date(`${endDate}T23:59:59.999Z`)
        }
      },
      select: { id: true }
    });

    logger.info(`Sesiones encontradas: ${sessions.length}`);
    if (sessions.length === 0) {
      logger.info('❌ No hay sesiones para este vehículo en esta fecha');
      return;
    }

    // Obtener eventos de estabilidad
    const sessionIds = sessions.map(s => s.id);
    const stabilityEvents = await prisma.stability_events.findMany({
      where: {
        session_id: { in: sessionIds }
      },
      select: {
        id: true,
        timestamp: true,
        severity: true,
        lat: true,
        lon: true,
        type: true
      }
    });

    logger.info(`Eventos de estabilidad crudos: ${stabilityEvents.length}`);

    // Filtrar eventos válidos para clustering (con coordenadas)
    const validEvents = stabilityEvents.filter(e =>
      e.lat && e.lon &&
      !isNaN(e.lat) && !isNaN(e.lon) &&
      e.lat >= 36 && e.lat <= 44 &&
      e.lon >= -10 && e.lon <= 5
    );

    logger.info(`Eventos válidos con coordenadas: ${validEvents.length}`);

    // Simular clustering básico
    const clusters = [];
    const processedEvents = new Set();

    for (const event of validEvents) {
      if (processedEvents.has(event.id)) continue;

      // Crear cluster con este evento
      const cluster = {
        id: `cluster-${event.id}`,
        lat: event.lat,
        lng: event.lon,
        events: [event],
        frequency: 1,
        dominantSeverity: event.severity
      };

      // Buscar eventos cercanos (dentro del radio)
      const nearbyEvents = validEvents.filter(e =>
        !processedEvents.has(e.id) &&
        e.id !== event.id &&
        Math.abs(e.lat - event.lat) < 0.001 && // ~100m aproximadamente
        Math.abs(e.lon - event.lon) < 0.001
      );

      if (nearbyEvents.length >= 1) { // minFrequency - 1 para incluir el evento base
        cluster.events.push(...nearbyEvents);
        cluster.frequency = cluster.events.length;

        // Marcar como procesados
        processedEvents.add(event.id);
        nearbyEvents.forEach(e => processedEvents.add(e.id));

        clusters.push(cluster);
      }
    }

    logger.info(`Clusters generados (minFrequency=2): ${clusters.length}`);

    // Ranking
    const ranking = clusters
      .sort((a, b) => b.frequency - a.frequency)
      .slice(0, 15)
      .map((cluster, index) => ({
        rank: index + 1,
        totalEvents: cluster.frequency,
        lat: cluster.lat,
        lng: cluster.lng,
        location: `Cluster ${cluster.id}`
      }));

    logger.info(`Ranking generado: ${ranking.length} elementos`);

    // 2. Simular consulta de speed API
    logger.info('\n🚗 2. SIMULACIÓN SPEED API:');
    logger.info('Parámetros:', {
      organizationId,
      startDate,
      endDate,
      vehicleIds: vehicleId
    });

    const speedViolations = await prisma.speed_violations.findMany({
      where: {
        vehicleId: vehicleId,
        timestamp: {
          gte: new Date(`${startDate}T00:00:00.000Z`),
          lte: new Date(`${endDate}T23:59:59.999Z`)
        }
      },
      select: {
        id: true,
        timestamp: true,
        speed: true,
        speedLimit: true,
        violationType: true,
        lat: true,
        lon: true
      }
    });

    logger.info(`Violaciones de velocidad encontradas: ${speedViolations.length}`);

    // Simular critical zones (agrupación por ubicación)
    const criticalZones = [];
    const processedViolations = new Set();

    for (const violation of speedViolations) {
      if (processedViolations.has(violation.id)) continue;
      if (!violation.lat || !violation.lon) continue;

      const zone = {
        rank: criticalZones.length + 1,
        lat: violation.lat,
        lng: violation.lon,
        totalViolations: 1,
        location: `${violation.lat?.toFixed(4)}, ${violation.lon?.toFixed(4)}`
      };

      // Buscar violaciones cercanas
      const nearby = speedViolations.filter(v =>
        !processedViolations.has(v.id) &&
        v.id !== violation.id &&
        v.lat && v.lon &&
        Math.abs(v.lat - violation.lat) < 0.001 &&
        Math.abs(v.lon - violation.lon) < 0.001
      );

      zone.totalViolations += nearby.length;

      processedViolations.add(violation.id);
      nearby.forEach(v => processedViolations.add(v.id));

      criticalZones.push(zone);
    }

    logger.info(`Zonas críticas generadas: ${criticalZones.length}`);

    // 3. RESUMEN FINAL
    logger.info('\n🎯 3. RESUMEN FINAL:');
    logger.info('=' .repeat(50));
    logger.info(`Vehículo: ${vehicleId}`);
    logger.info(`Fecha: ${startDate}`);
    logger.info(`Sesiones: ${sessions.length}`);
    logger.info(`Eventos estabilidad: ${stabilityEvents.length}`);
    logger.info(`Eventos válidos (con GPS): ${validEvents.length}`);
    logger.info(`Clusters generados: ${clusters.length}`);
    logger.info(`Ranking: ${ranking.length}`);
    logger.info(`Violaciones velocidad: ${speedViolations.length}`);
    logger.info(`Zonas críticas: ${criticalZones.length}`);

    if (clusters.length === 0 && speedViolations.length === 0) {
      logger.info('\n❌ APIs devolverán arrays vacíos');
      logger.info('Posibles causas:');
      logger.info('1. No hay eventos con coordenadas GPS válidas');
      logger.info('2. Los eventos no están agrupados correctamente');
      logger.info('3. Filtros de clustering demasiado restrictivos');
    } else {
      logger.info('\n✅ APIs deberían devolver datos');
    }

  } catch (error) {
    logger.error('❌ Error en depuración:', error.message);
  } finally {
    await prisma.$disconnect();
  }
}

debugApiQueries();