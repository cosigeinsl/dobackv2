
import { prisma } from '../lib/prisma';
import { logger } from '../utils/logger';

async function investigate() {
  logger.info('--- Fase 2: Investigación de Base de Datos ---');

  try {
    // 1. Encontrar el vehículo asociado al número de serie DOBACK024
    const vehicle = await prisma.vehicle.findFirst({
      where: { identifier: 'DOBACK024' },
    });

    if (!vehicle) {
      logger.error('Error: No se encontró el vehículo con identifier DOBACK024.');
      return;
    }
    logger.info(`Vehículo con S/N DOBACK024 encontrado. ID: ${vehicle.id}`);

    // 2. Encontrar una sesión de ese vehículo en el período problemático
    const vehicleId = vehicle.id;
    const startDate = new Date('2025-10-01T00:00:00.000Z');
    const endDate = new Date('2026-03-01T00:00:00.000Z');

    const session = await prisma.session.findFirst({
      where: {
        vehicleId: vehicleId,
        startTime: {
          gte: startDate,
          lte: endDate,
        },
      },
      orderBy: {
        startTime: 'desc',
      },
    });

    if (!session) {
      logger.error(`No se encontraron sesiones para el vehículo ${vehicleId} en el período especificado.`);
      return;
    }
    logger.info(`Sesión de ejemplo encontrada. ID: ${session.id}`);

    // 3. Buscar una medición de estabilidad con valores anómalos en esa sesión
    const anomalousMeasurement = await prisma.stabilityMeasurement.findFirst({
      where: {
        sessionId: session.id,
        OR: [
          { roll: { gt: 1000 } },
          { roll: { lt: -1000 } },
          { pitch: { gt: 1000 } },
          { pitch: { lt: -1000 } },
        ],
      },
    });

    if (anomalousMeasurement) {
      logger.info('\n--- ✅ ENCONTRADO: Medición de Estabilidad Anómala ---');
      logger.info(JSON.stringify(anomalousMeasurement, null, 2));
    } else {
      logger.info('\n--- No se encontraron mediciones con ángulos > 1000 en la sesión de muestra ---');
    }

    // 4. Buscar un evento de estabilidad de esa sesión para ver el JSON de 'details'
    // Nota: stability_events no tiene campo 'si'; filtramos solo por session_id
    const stabilityEvent = await prisma.stability_events.findFirst({
        where: {
            session_id: session.id,
        }
    });

    if (stabilityEvent) {
        logger.info('\n--- ✅ ENCONTRADO: Evento de Estabilidad con campo "details" ---');
        logger.info(JSON.stringify(stabilityEvent, null, 2));
    } else {
        logger.info('\n--- No se encontraron eventos de estabilidad en la sesión de muestra ---');
    }

  } catch (error) {
    logger.error('Ocurrió un error durante la investigación:', error);
  } finally {
    await prisma.$disconnect();
  }
}

investigate();
