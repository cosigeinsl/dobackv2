/**
 * Asigna el vehículo del kiosk a todos los alumnos (defaultVehicleId).
 * Para desarrollo sin tablet: los alumnos usan dev login y obtienen el vehículo del kiosk.
 * Ejecutar: cd backend && npx ts-node --transpile-only scripts/assign-alumnos-to-kiosk-vehicle.ts
 */
import * as path from 'path';
import * as dotenv from 'dotenv';
dotenv.config({ path: path.join(__dirname, '../.env') });
dotenv.config({ path: path.join(__dirname, '../../.env') });

import { PrismaClient } from '@prisma/client';

const { logger } = require('./utils/logger');
const prisma = new PrismaClient();
async function main() {
  const kiosk = await prisma.trainingKiosk.findFirst({
    where: { active: true },
    select: { id: true, kioskCode: true, vehicleId: true, organizationId: true },
  });

  if (!kiosk) {
    throw new Error('No hay kiosk activo en la BD. Crea uno en Admin → Kiosks.');
  }

  const vehicle = await prisma.vehicle.findFirst({
    where: { id: kiosk.vehicleId },
    select: { id: true, identifier: true, name: true },
  });

  if (!vehicle) {
    throw new Error(`Vehículo ${kiosk.vehicleId} del kiosk no existe.`);
  }

  const alumnos = await prisma.trainingUser.findMany({
    where: { role: 'ALUMNO', organizationId: kiosk.organizationId },
    select: { id: true, identifier: true, displayName: true },
  });

  if (alumnos.length === 0) {
    logger.info('No hay alumnos en la organización del kiosk.');
    return;
  }

  const r = await prisma.trainingUser.updateMany({
    where: { role: 'ALUMNO', organizationId: kiosk.organizationId },
    data: { defaultVehicleId: kiosk.vehicleId },
  });

  logger.info(`Kiosk: ${kiosk.kioskCode} → Vehículo: ${vehicle.name || vehicle.identifier}`);
  logger.info(`Alumnos asignados: ${r.count} (${alumnos.map((a) => a.displayName || a.identifier).join(', ')})`);
  logger.info('Listo. Los alumnos pueden usar dev login sin tablet.');
}

main()
  .catch((e) => {
    logger.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
