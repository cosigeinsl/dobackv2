/**
 * Seed para módulo Training
 * Ejecutar: cd backend && npx ts-node prisma/seed-training.ts
 */
import * as path from 'path';
import * as dotenv from 'dotenv';
import { randomUUID } from 'crypto';
dotenv.config({ path: path.join(__dirname, '../.env') });
dotenv.config({ path: path.join(__dirname, '../../.env') });

import { PrismaClient, TrainingRole } from '@prisma/client';
import { logger } from '../src/utils/logger';

const prisma = new PrismaClient();

async function main() {
  // Orgs con alumnos: crear rutas para cada una
  const orgsWithStudents = await prisma.organization.findMany({
    where: {
      TrainingUser: {
        some: { role: 'ALUMNO', active: true },
      },
    },
    select: { id: true, name: true },
  });

  // Si no hay orgs con alumnos, usar org Formación/Demo por defecto
  let orgsToSeed = orgsWithStudents;
  if (orgsToSeed.length === 0) {
    const defaultOrg = await prisma.organization.findFirst({
      where: { OR: [{ apiKey: 'formacion-key' }, { apiKey: 'demo-org-key' }] },
    });
    if (!defaultOrg) {
      throw new Error('No se encontró organización Formación o Demo. Ejecutar seed principal primero.');
    }
    orgsToSeed = [{ id: defaultOrg.id, name: defaultOrg.name ?? 'Default' }];
  }

  const routeCodes = Array.from({ length: 20 }, (_, i) => `R${i + 1}`);
  for (const org of orgsToSeed) {
    for (let i = 0; i < routeCodes.length; i++) {
      const code = routeCodes[i];
      await prisma.trainingRoute.upsert({
        where: { organizationId_code: { organizationId: org.id, code } },
        update: { name: `Ruta ${code}`, order: i + 1, active: true },
        create: {
          id: randomUUID(),
          organizationId: org.id,
          code,
          name: `Ruta ${code}`,
          description: `Ruta de formación ${code}`,
          order: i + 1,
          active: true,
        },
      });
    }
    logger.info(`Rutas R1..R20 creadas para org: ${org.name}`);
  }

  const org = orgsToSeed[0];
  // Identificadores Modo Pruebas: 1=alumno, 2=alumno, 3=admin, 4=manager
  // Alumno 1
  await prisma.trainingUser.upsert({
    where: { organizationId_identifier: { organizationId: org.id, identifier: '1' } },
    update: {},
    create: {
      id: randomUUID(),
      organizationId: org.id,
      role: TrainingRole.ALUMNO,
      displayName: 'Alumno 1',
      identifier: '1',
      active: true,
    },
  });
  // Alumno 2
  await prisma.trainingUser.upsert({
    where: { organizationId_identifier: { organizationId: org.id, identifier: '2' } },
    update: {},
    create: {
      id: randomUUID(),
      organizationId: org.id,
      role: TrainingRole.ALUMNO,
      displayName: 'Alumno 2',
      identifier: '2',
      active: true,
    },
  });
  // Admin (3)
  await prisma.trainingUser.upsert({
    where: { organizationId_identifier: { organizationId: org.id, identifier: '3' } },
    update: {},
    create: {
      id: randomUUID(),
      organizationId: org.id,
      role: TrainingRole.ADMIN_TRAINING,
      displayName: 'Admin Training',
      identifier: '3',
      active: true,
    },
  });
  // Manager / Instructor (4)
  await prisma.trainingUser.upsert({
    where: { organizationId_identifier: { organizationId: org.id, identifier: '4' } },
    update: {},
    create: {
      id: randomUUID(),
      organizationId: org.id,
      role: TrainingRole.INSTRUCTOR,
      displayName: 'Manager Formación',
      identifier: '4',
      active: true,
    },
  });

  // Usuarios legacy (instructor-1, admin-training-1, 102, 167) - mantener compatibilidad
  await prisma.trainingUser.upsert({
    where: { organizationId_identifier: { organizationId: org.id, identifier: 'instructor-1' } },
    update: {},
    create: {
      id: randomUUID(),
      organizationId: org.id,
      role: TrainingRole.INSTRUCTOR,
      displayName: 'Instructor Formación',
      identifier: 'instructor-1',
      active: true,
    },
  });
  await prisma.trainingUser.upsert({
    where: { organizationId_identifier: { organizationId: org.id, identifier: 'admin-training-1' } },
    update: {},
    create: {
      id: randomUUID(),
      organizationId: org.id,
      role: TrainingRole.ADMIN_TRAINING,
      displayName: 'Admin Training',
      identifier: 'admin-training-1',
      active: true,
    },
  });

  // 2 Alumnos legacy (167 y 102)
  const alumno167 = await prisma.trainingUser.upsert({
    where: {
      organizationId_identifier: { organizationId: org.id, identifier: '167' },
    },
    update: {},
    create: {
      id: randomUUID(),
      organizationId: org.id,
      role: TrainingRole.ALUMNO,
      displayName: 'Alumno 167',
      identifier: '167',
      active: true,
    },
  });

  const alumno102 = await prisma.trainingUser.upsert({
    where: {
      organizationId_identifier: { organizationId: org.id, identifier: '102' },
    },
    update: {},
    create: {
      id: randomUUID(),
      organizationId: org.id,
      role: TrainingRole.ALUMNO,
      displayName: 'Alumno 102',
      identifier: '102',
      active: true,
    },
  });

  // RFID dummy para alumnos
  const uid167 = 'dummy-rfid-167';
  const uid102 = 'dummy-rfid-102';
  await prisma.trainingRfidCard.upsert({
    where: { uid: uid167 },
    update: { trainingUserId: alumno167.id, active: true },
    create: { id: randomUUID(), uid: uid167, trainingUserId: alumno167.id, active: true },
  });
  await prisma.trainingRfidCard.upsert({
    where: { uid: uid102 },
    update: { trainingUserId: alumno102.id, active: true },
    create: { id: randomUUID(), uid: uid102, trainingUserId: alumno102.id, active: true },
  });

  // Kiosk KIOSK_01 para modo pruebas (dev login con identifier 1, 3, 4)
  const trainVehicle = await prisma.vehicle.findFirst({
    where: { organizationId: org.id },
    select: { id: true },
  });
  if (trainVehicle) {
    await prisma.trainingKiosk.upsert({
      where: { organizationId_kioskCode: { organizationId: org.id, kioskCode: 'KIOSK_01' } },
      update: { vehicleId: trainVehicle.id, active: true },
      create: {
        id: randomUUID(),
        kioskCode: 'KIOSK_01',
        vehicleId: trainVehicle.id,
        organizationId: org.id,
        active: true,
      },
    });
    await prisma.trainingKiosk.upsert({
      where: { organizationId_kioskCode: { organizationId: org.id, kioskCode: 'KIOSK_02' } },
      update: { vehicleId: trainVehicle.id, active: true },
      create: {
        id: randomUUID(),
        kioskCode: 'KIOSK_02',
        vehicleId: trainVehicle.id,
        organizationId: org.id,
        active: true,
      },
    });
    logger.info('Kiosks KIOSK_01 y KIOSK_02 creados/actualizados para org:', org.name);
  } else {
    const trainId = `TRAIN-01-${org.id.slice(0, 8)}`;
    const plate = `TRN-KIOSK-${org.id.slice(0, 8)}`;
    const newVehicle = await prisma.vehicle.upsert({
      where: { identifier: trainId },
      update: { organizationId: org.id },
      create: {
        name: 'Vehículo Formación 01',
        identifier: trainId,
        model: 'BOMBERO',
        licensePlate: plate,
        type: 'TRUCK',
        status: 'ACTIVE',
        organizationId: org.id,
        updatedAt: new Date(),
      },
    });
    await prisma.trainingKiosk.upsert({
      where: { kioskCode: 'KIOSK_01' },
      update: { vehicleId: newVehicle.id, organizationId: org.id, active: true },
      create: {
        id: randomUUID(),
        kioskCode: 'KIOSK_01',
        vehicleId: newVehicle.id,
        organizationId: org.id,
        active: true,
      },
    });
    await prisma.trainingKiosk.upsert({
      where: { kioskCode: 'KIOSK_02' },
      update: { vehicleId: newVehicle.id, organizationId: org.id, active: true },
      create: {
        id: randomUUID(),
        kioskCode: 'KIOSK_02',
        vehicleId: newVehicle.id,
        organizationId: org.id,
        active: true,
      },
    });
    logger.info('Vehículo + Kiosks KIOSK_01 y KIOSK_02 creados para org:', org.name);
  }

  logger.info('Training seed completado:');
  logger.info('- Rutas R1..R20');
  logger.info('- Modo pruebas: 1=alumno, 2=alumno, 3=admin, 4=manager');
  logger.info('- Legacy: instructor-1, admin-training-1, 102, 167');
  logger.info('- RFID dummy: uid %s y %s', uid167, uid102);
}

main()
  .catch((e) => {
    logger.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
