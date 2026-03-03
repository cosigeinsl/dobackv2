/**
 * Seed para módulo Training
 * Ejecutar después de prisma migrate: npx ts-node prisma/seed-training.ts
 * O integrar en el seed principal
 */
import { PrismaClient, TrainingRole } from '@prisma/client';

const prisma = new PrismaClient();

async function main() {
  // Obtener o usar org por defecto (Formación o Demo)
  const org = await prisma.organization.findFirst({
    where: { OR: [{ apiKey: 'formacion-key' }, { apiKey: 'demo-org-key' }] },
  });
  if (!org) {
    throw new Error('No se encontró organización Formación o Demo. Ejecutar seed principal primero.');
  }

  // Rutas R1..R20
  const routeCodes = Array.from({ length: 20 }, (_, i) => `R${i + 1}`);
  for (let i = 0; i < routeCodes.length; i++) {
    const code = routeCodes[i];
    await prisma.trainingRoute.upsert({
      where: { organizationId_code: { organizationId: org.id, code } },
      update: { name: `Ruta ${code}`, order: i + 1, active: true },
      create: {
        organizationId: org.id,
        code,
        name: `Ruta ${code}`,
        description: `Ruta de formación ${code}`,
        order: i + 1,
        active: true,
      },
    });
  }

  // 1 Instructor
  const instructor = await prisma.trainingUser.upsert({
    where: {
      organizationId_identifier: { organizationId: org.id, identifier: 'instructor-1' },
    },
    update: {},
    create: {
      organizationId: org.id,
      role: TrainingRole.INSTRUCTOR,
      displayName: 'Instructor Formación',
      identifier: 'instructor-1',
      active: true,
    },
  });

  // 1 Admin Training
  const adminTraining = await prisma.trainingUser.upsert({
    where: {
      organizationId_identifier: { organizationId: org.id, identifier: 'admin-training-1' },
    },
    update: {},
    create: {
      organizationId: org.id,
      role: TrainingRole.ADMIN_TRAINING,
      displayName: 'Admin Training',
      identifier: 'admin-training-1',
      active: true,
    },
  });

  // 2 Alumnos (167 y 102)
  const alumno167 = await prisma.trainingUser.upsert({
    where: {
      organizationId_identifier: { organizationId: org.id, identifier: '167' },
    },
    update: {},
    create: {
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
    create: { uid: uid167, trainingUserId: alumno167.id, active: true },
  });
  await prisma.trainingRfidCard.upsert({
    where: { uid: uid102 },
    update: { trainingUserId: alumno102.id, active: true },
    create: { uid: uid102, trainingUserId: alumno102.id, active: true },
  });

  console.log('Training seed completado:');
  console.log('- Rutas R1..R20');
  console.log('- 1 Instructor, 1 Admin Training');
  console.log('- 2 Alumnos (167, 102)');
  console.log('- RFID dummy: uid', uid167, 'y', uid102);
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
