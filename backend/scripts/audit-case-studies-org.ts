/**
 * Auditoría: case_studies con organization_id NULL
 *
 * Detecta y reporta casos de estudio sin organización asignada.
 * Si tienen session_id, intenta inferir organization_id desde Session.
 *
 * Uso: cd backend && npx ts-node --transpile-only scripts/audit-case-studies-org.ts
 * Con corrección: npx ts-node --transpile-only scripts/audit-case-studies-org.ts --fix
 *
 * @see docs/00-GENERAL/FORMACION-ORGANIZACIONES-ANALISIS.md
 * @see Plan Verificación Formación BBDD
 */

import * as dotenv from 'dotenv';
import path from 'path';
const { logger } = require('./utils/logger');

dotenv.config({ path: path.join(__dirname, '../.env') });
dotenv.config({ path: path.join(__dirname, '../../.env') });

import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

interface CaseStudyOrphan {
    id: string;
    title: string;
    session_id: string | null;
    vehicle_id: string;
    created_at: Date | null;
}

async function main() {
    logger.info('=== Auditoría: case_studies sin organization_id ===\n');

    // 1. Buscar case_studies con organization_id NULL
    const orphanCases = await prisma.$queryRaw<CaseStudyOrphan[]>`
        SELECT id, title, session_id, vehicle_id, created_at
        FROM case_studies
        WHERE organization_id IS NULL
    `;

    const count = orphanCases.length;
    logger.info(`Encontrados: ${count} caso(s) de estudio sin organization_id\n`);

    if (count === 0) {
        logger.info('✅ No hay casos huérfanos. Es seguro aplicar migración NOT NULL.');
        return;
    }

    // 2. Para cada huérfano con session_id, intentar obtener organizationId desde Session
    const fixable: Array<{ id: string; orgId: string; title: string }> = [];
    const unfixable: Array<{ id: string; title: string; reason: string }> = [];

    for (const c of orphanCases) {
        if (!c.session_id) {
            unfixable.push({
                id: c.id,
                title: c.title || '(sin título)',
                reason: 'No tiene session_id; no se puede inferir organización'
            });
            continue;
        }

        const session = await prisma.session.findUnique({
            where: { id: c.session_id },
            select: { organizationId: true }
        });

        if (session?.organizationId) {
            fixable.push({
                id: c.id,
                orgId: session.organizationId,
                title: c.title || '(sin título)'
            });
        } else {
            unfixable.push({
                id: c.id,
                title: c.title || '(sin título)',
                reason: `session_id ${c.session_id} no existe o no tiene organizationId`
            });
        }
    }

    // 3. Reportar
    logger.info('--- Casos corregibles (tienen session_id con org) ---');
    if (fixable.length > 0) {
        fixable.forEach((f) => {
            logger.info(`  - ${f.id}: "${f.title}" → org ${f.orgId}`);
        });
        logger.info('\nPara corregir automáticamente, ejecute con --fix');
    } else if (unfixable.length > 0) {
        logger.info('  (ninguno)\n');
    } else {
        logger.info('  (ninguno)\n');
    }

    logger.info('--- Casos no corregibles ---');
    if (unfixable.length > 0) {
        unfixable.forEach((u) => {
            logger.info(`  - ${u.id}: "${u.title}" | ${u.reason}`);
        });
    } else {
        logger.info('  (ninguno)');
    }

    // 4. Si --fix, aplicar correcciones
    if (process.argv.includes('--fix') && fixable.length > 0) {
        logger.info('\n--- Aplicando correcciones ---');
        for (const f of fixable) {
            await prisma.$executeRaw`
                UPDATE case_studies
                SET organization_id = ${f.orgId}, updated_at = NOW()
                WHERE id = ${f.id}
            `;
            logger.info(`  ✓ ${f.id} actualizado`);
        }
        logger.info('\n✅ Correcciones aplicadas.');
    } else if (fixable.length > 0) {
        logger.info('\n⚠️ Ejecute con --fix para aplicar correcciones automáticas.');
    }

    if (unfixable.length > 0) {
        logger.info('\n⚠️ Quedan casos sin corregir. Revise manualmente antes de migración NOT NULL.');
    }
}

main()
    .catch((e) => {
        logger.error(e);
        process.exit(1);
    })
    .finally(() => prisma.$disconnect());
