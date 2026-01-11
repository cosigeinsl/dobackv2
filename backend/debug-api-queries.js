const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();

async function debugApiQueries() {
  try {
    console.log('🔍 DEPURANDO CONSULTAS DE APIs');
    console.log('=' .repeat(60));

    const vehicleId = '57fb462e-129a-4d4b-b6d2-414deadc5ba6';
    const startDate = '2025-12-07';
    const endDate = '2025-12-07';
    const organizationId = 'a5dfb0b4-c608-4a9e-b47b-d57a2e4d8c26';

    console.log(`Vehículo: ${vehicleId}`);
    console.log(`Fecha: ${startDate}`);
    console.log(`Organización: ${organizationId}`);

    // 1. Simular consulta de hotspots API
    console.log('\n🔥 1. SIMULACIÓN HOTSPOTS API:');
    console.log('Parámetros:', {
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

    console.log(`Sesiones encontradas: ${sessions.length}`);
    if (sessions.length === 0) {
      console.log('❌ No hay sesiones para este vehículo en esta fecha');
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

    console.log(`Eventos de estabilidad crudos: ${stabilityEvents.length}`);

    // Filtrar eventos válidos para clustering (con coordenadas)
    const validEvents = stabilityEvents.filter(e =>
      e.lat && e.lon &&
      !isNaN(e.lat) && !isNaN(e.lon) &&
      e.lat >= 36 && e.lat <= 44 &&
      e.lon >= -10 && e.lon <= 5
    );

    console.log(`Eventos válidos con coordenadas: ${validEvents.length}`);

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

    console.log(`Clusters generados (minFrequency=2): ${clusters.length}`);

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

    console.log(`Ranking generado: ${ranking.length} elementos`);

    // 2. Simular consulta de speed API
    console.log('\n🚗 2. SIMULACIÓN SPEED API:');
    console.log('Parámetros:', {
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

    console.log(`Violaciones de velocidad encontradas: ${speedViolations.length}`);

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

    console.log(`Zonas críticas generadas: ${criticalZones.length}`);

    // 3. RESUMEN FINAL
    console.log('\n🎯 3. RESUMEN FINAL:');
    console.log('=' .repeat(50));
    console.log(`Vehículo: ${vehicleId}`);
    console.log(`Fecha: ${startDate}`);
    console.log(`Sesiones: ${sessions.length}`);
    console.log(`Eventos estabilidad: ${stabilityEvents.length}`);
    console.log(`Eventos válidos (con GPS): ${validEvents.length}`);
    console.log(`Clusters generados: ${clusters.length}`);
    console.log(`Ranking: ${ranking.length}`);
    console.log(`Violaciones velocidad: ${speedViolations.length}`);
    console.log(`Zonas críticas: ${criticalZones.length}`);

    if (clusters.length === 0 && speedViolations.length === 0) {
      console.log('\n❌ APIs devolverán arrays vacíos');
      console.log('Posibles causas:');
      console.log('1. No hay eventos con coordenadas GPS válidas');
      console.log('2. Los eventos no están agrupados correctamente');
      console.log('3. Filtros de clustering demasiado restrictivos');
    } else {
      console.log('\n✅ APIs deberían devolver datos');
    }

  } catch (error) {
    console.error('❌ Error en depuración:', error.message);
  } finally {
    await prisma.$disconnect();
  }
}

debugApiQueries();