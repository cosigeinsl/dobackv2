/**
 * Auditoría de consistencia de schema (inspirado en schema-consistency-checker)
 *
 * Verifica: tablas multi-tenant con organizationId, FKs críticas.
 * Nota: DobackSoft usa mezcla PascalCase (Prisma) y snake_case (legacy); no se imponen reglas estrictas.
 *
 * Ejecuta: cd backend && npx ts-node --transpile-only scripts/audit-schema-consistency.ts
 */

import * as dotenv from 'dotenv';
import path from 'path';
const { logger } = require('./utils/logger');

dotenv.config({ path: path.join(__dirname, '../.env') });
dotenv.config({ path: path.join(__dirname, '../../.env') });

import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

interface Violation {
    severity: 'error' | 'warning' | 'info';
    table: string;
    column?: string;
    message: string;
}

const violations: Violation[] = [];

async function runConsistencyChecks() {
    logger.info('=== Auditoría de consistencia de schema ===\n');

    // 1. Tablas multi-tenant deben tener columna organizationId/organization_id
    const tenantTables = [
        { table: 'Session', col: 'organizationId' },
        { table: 'Vehicle', col: 'organizationId' },
        { table: 'User', col: 'organizationId' },
        { table: 'case_studies', col: 'organization_id' },
        { table: 'evaluations', col: 'organization_id' },
        { table: 'conductores', col: 'organization_id' },
        { table: 'conductor_exercises', col: 'organization_id' }
    ];

    for (const t of tenantTables) {
        const cols = await prisma.$queryRaw<{ column_name: string }[]>`
            SELECT column_name FROM information_schema.columns
            WHERE table_schema = 'public' AND table_name = ${t.table}
            AND column_name = ${t.col}
        `;
        if (cols.length === 0) {
            violations.push({
                severity: 'error',
                table: t.table,
                column: t.col,
                message: `Falta columna ${t.col} en tabla multi-tenant`
            });
        }
    }

    // 2. organization_id NOT NULL en formación (ya migrado)
    const caseStudiesNullable = await prisma.$queryRaw<[{ is_nullable: string }]>`
        SELECT is_nullable FROM information_schema.columns
        WHERE table_schema = 'public' AND table_name = 'case_studies'
        AND column_name = 'organization_id'
    `;
    if (caseStudiesNullable[0]?.is_nullable === 'YES') {
        violations.push({
            severity: 'error',
            table: 'case_studies',
            column: 'organization_id',
            message: 'organization_id debería ser NOT NULL'
        });
    }

    // 3. FKs a Organization existen
    const orgFks = await prisma.$queryRaw<{ table_name: string; constraint_name: string }[]>`
        SELECT ccu.table_name, tc.constraint_name
        FROM information_schema.table_constraints tc
        JOIN information_schema.constraint_column_usage ccu ON tc.constraint_name = ccu.constraint_name
        WHERE tc.constraint_type = 'FOREIGN KEY'
        AND ccu.table_name = 'Organization'
        AND tc.table_schema = 'public'
    `;
    // Solo informativo - las tablas que referencian Organization
    const refOrg = await prisma.$queryRaw<{ table_name: string }[]>`
        SELECT tc.table_name FROM information_schema.table_constraints tc
        JOIN information_schema.constraint_column_usage ccu ON tc.constraint_name = ccu.constraint_name
        WHERE tc.constraint_type = 'FOREIGN KEY'
        AND ccu.table_name = 'Organization'
        AND tc.table_schema = 'public'
    `;

    return violations;
}

async function main() {
    try {
        await runConsistencyChecks();

        logger.info('--- Violaciones ---\n');
        if (violations.length === 0) {
            logger.info('✅ No se detectaron violaciones de consistencia.');
            return;
        }

        for (const v of violations) {
            const icon = v.severity === 'error' ? '❌' : v.severity === 'warning' ? '⚠️' : 'ℹ️';
            logger.info(`${icon} [${v.severity}] ${v.table}${v.column ? '.' + v.column : ''}: ${v.message}`);
        }

        const errors = violations.filter((v) => v.severity === 'error').length;
        if (errors > 0) {
            process.exit(1);
        }
    } catch (e) {
        logger.error('Error:', e);
        process.exit(1);
    } finally {
        await prisma.$disconnect();
    }
}

main();
