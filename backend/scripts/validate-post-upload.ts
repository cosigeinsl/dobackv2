/**
 * Validación post-subida masiva
 *
 * Ejecutar tras subir datos para verificar integridad.
 * Ejecuta: cd backend && npx ts-node --transpile-only scripts/validate-post-upload.ts
 */

import * as dotenv from 'dotenv';
import path from 'path';
const { logger } = require('./utils/logger');

dotenv.config({ path: path.join(__dirname, '../.env') });
dotenv.config({ path: path.join(__dirname, '../../.env') });

import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

async function main() {
    logger.info('=== Validación post-subida ===\n');

    const issues: string[] = [];
    let ok = true;

    // 1. Session sin organizationId
    const sessionsNoOrg = await prisma.$queryRaw<[{ count: string }]>`
        SELECT COUNT(*)::text FROM "Session" WHERE "organizationId" IS NULL
    `;
    if (parseInt(sessionsNoOrg[0]?.count || '0', 10) > 0) {
        issues.push(`Sessions sin organizationId: ${sessionsNoOrg[0]?.count}`);
        ok = false;
    }

    // 2. Conteo por organización
    const byOrg = await prisma.$queryRaw<{ organizationId: string; count: string }[]>`
        SELECT "organizationId", COUNT(*)::text as count
        FROM "Session"
        GROUP BY "organizationId"
        ORDER BY count DESC
    `;
    logger.info('--- Sesiones por organización ---');
    for (const row of byOrg) {
        logger.info(`  ${row.organizationId}: ${row.count} sesiones`);
    }
    logger.info('');

    // 3. Sesiones sin Vehicle o User
    const orphanSessions = await prisma.$queryRaw<[{ count: string }]>`
        SELECT COUNT(*)::text FROM "Session" s
        WHERE NOT EXISTS (SELECT 1 FROM "Vehicle" v WHERE v.id = s."vehicleId")
        OR NOT EXISTS (SELECT 1 FROM "User" u WHERE u.id = s."userId")
    `;
    const orphanCount = parseInt(orphanSessions[0]?.count || '0', 10);
    if (orphanCount > 0) {
        issues.push(`Sessions huérfanas (Vehicle/User inexistente): ${orphanCount}`);
        ok = false;
    }

    // 4. Resumen
    const totalSessions = await prisma.session.count();
    const totalVehicles = await prisma.vehicle.count();
    const totalOrgs = await prisma.organization.count();
    logger.info('--- Resumen ---');
    logger.info(`Organizaciones: ${totalOrgs}`);
    logger.info(`Vehículos: ${totalVehicles}`);
    logger.info(`Sesiones: ${totalSessions}`);
    logger.info('');

    if (issues.length > 0) {
        logger.info('--- Problemas detectados ---');
        issues.forEach((i) => logger.info(`  ❌ ${i}`));
        process.exit(1);
    }

    logger.info('✅ Validación OK. Datos coherentes.');
}

main()
    .catch((e) => {
        logger.error(e);
        process.exit(1);
    })
    .finally(() => prisma.$disconnect());
