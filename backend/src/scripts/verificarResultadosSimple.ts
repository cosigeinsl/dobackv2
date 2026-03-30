/**
 * VERIFICACIÓN SIMPLE DE RESULTADOS
 */

import { PrismaClient } from '@prisma/client';
import { logger } from '../utils/logger';

const prisma = new PrismaClient();

async function verificar() {
  logger.info('\n======================================');
  logger.info('VERIFICACIÓN DE POST-PROCESAMIENTO');
  logger.info('======================================\n');

  // 1. Vehículo
  const vehicle = await prisma.vehicle.findFirst({
    where: { identifier: 'DOBACK028' }
  });

  if (!vehicle) {
    logger.info('❌ Vehículo no encontrado');
    return;
  }

  logger.info(`✅ Vehículo: ${vehicle.name}\n`);

  // 2. Sesiones
  const sessions = await prisma.session.count({
    where: {
      vehicleId: vehicle.id,
      startTime: { gte: new Date('2025-09-30'), lt: new Date('2025-11-03') }
    }
  });
  logger.info(`📊 Sesiones: ${sessions}`);

  // 3. GPS
  const gps = await prisma.gpsMeasurement.count({
    where: {
      Session: {
        vehicleId: vehicle.id,
        startTime: { gte: new Date('2025-09-30'), lt: new Date('2025-11-03') }
      }
    }
  });
  logger.info(`📍 Puntos GPS: ${gps}`);

  // 4. Estabilidad
  const stability = await prisma.stabilityMeasurement.count({
    where: {
      Session: {
        vehicleId: vehicle.id,
        startTime: { gte: new Date('2025-09-30'), lt: new Date('2025-11-03') }
      }
    }
  });
  logger.info(`📈 Mediciones estabilidad: ${stability}`);

  // 5. Segmentos operacionales
  const keys = await prisma.operationalKey.count({
    where: {
      Session: {
        vehicleId: vehicle.id,
        startTime: { gte: new Date('2025-09-30'), lt: new Date('2025-11-03') }
      }
    }
  });
  logger.info(`🔑 Segmentos operacionales: ${keys}`);

  // 6. KPIs
  try {
    const kpis: Record<string, unknown>[] = await prisma.$queryRaw`
      SELECT COUNT(*) as count
      FROM daily_kpi
      WHERE "vehicleId" = ${vehicle.id}::uuid
        AND date >= '2025-09-30'::date
        AND date < '2025-11-03'::date
    `;
    logger.info(`📊 Días con KPIs: ${kpis[0]?.count || 0}`);
  } catch {
    logger.info(`⚠️  KPIs: Tabla no existe`);
  }

  // 7. Geocercas
  const geofences = await prisma.geofenceEvent.count({
    where: {
      vehicleId: vehicle.id,
      timestamp: { gte: new Date('2025-09-30'), lt: new Date('2025-11-03') }
    }
  });
  logger.info(`🗺️  Eventos de geocercas: ${geofences}`);

  // 8. Violaciones
  try {
    const violations: Record<string, unknown>[] = await prisma.$queryRaw`
      SELECT COUNT(*) as count
      FROM speed_violations sv
      JOIN "Session" s ON s.id = sv.session_id
      WHERE s."vehicleId" = ${vehicle.id}::uuid
        AND s."startTime" >= '2025-09-30'::timestamp
        AND s."startTime" < '2025-11-03'::timestamp
    `;
    logger.info(`🚗 Violaciones de velocidad: ${violations[0]?.count || 0}`);
  } catch {
    logger.info(`⚠️  Violaciones: Tabla no existe`);
  }

  logger.info('\n======================================\n');
  
  await prisma.$disconnect();
}

verificar()
  .then(() => process.exit(0))
  .catch((err) => {
    logger.error('Error:', err);
    process.exit(1);
  });

