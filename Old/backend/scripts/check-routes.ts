/**
 * Verifica rutas por org con alumnos
 * Ejecutar: cd backend && npx ts-node scripts/check-routes.ts
 */
import * as path from 'path';
import * as dotenv from 'dotenv';
dotenv.config({ path: path.join(__dirname, '../.env') });
dotenv.config({ path: path.join(__dirname, '../../.env') });

import { PrismaClient } from '@prisma/client';

const { logger } = require('./utils/logger');
const prisma = new PrismaClient();
async function main() {
  const result = await prisma.$queryRaw<
    { name: string; rutas: bigint }[]
  >`
    SELECT o.name, COUNT(tr.id)::int as rutas
    FROM "Organization" o
    LEFT JOIN "TrainingRoute" tr ON tr."organizationId" = o.id AND tr.active = true
    WHERE EXISTS (SELECT 1 FROM "TrainingUser" tu WHERE tu."organizationId" = o.id AND tu.role = 'ALUMNO')
    GROUP BY o.id, o.name
  `;
  logger.info('Rutas por organización (con alumnos):');
  console.table(result);
}

main()
  .catch((e) => logger.error(e))
  .finally(() => prisma.$disconnect());
