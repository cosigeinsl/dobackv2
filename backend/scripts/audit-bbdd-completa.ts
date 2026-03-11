/**
 * Auditoría BBDD completa - Pre-producción
 *
 * Ejecuta: cd backend && npx ts-node --transpile-only scripts/audit-bbdd-completa.ts
 *
 * Verifica: huérfanos, integridad multi-tenant, formación, índices, FKs sin índice,
 * estadísticas (ANALYZE), bloat. Inspirado en supabase-postgres-best-practices.
 */

import * as dotenv from 'dotenv';
import path from 'path';

dotenv.config({ path: path.join(__dirname, '../.env') });
dotenv.config({ path: path.join(__dirname, '../../.env') });

import { PrismaClient } from '@prisma/client';
import { logger } from '../src/utils/logger';

const prisma = new PrismaClient();

interface AuditResult {
    check: string;
    status: 'OK' | 'WARNING' | 'ERROR';
    count?: number;
    details?: string;
}

const results: AuditResult[] = [];

async function runAudits() {
    logger.info('=== Auditoría BBDD DobackSoft - Pre-producción ===\n');

    // 1. Huérfanos Vehicle
    const vehiclesOrphan = await prisma.$queryRaw<[{ count: string }]>`
        SELECT COUNT(*)::text as count FROM "Vehicle" v
        WHERE NOT EXISTS (SELECT 1 FROM "Organization" o WHERE o.id = v."organizationId")
    `;
    const vCount = parseInt(vehiclesOrphan[0]?.count || '0', 10);
    results.push({
        check: 'Vehicle huérfanos (sin org)',
        status: vCount === 0 ? 'OK' : 'ERROR',
        count: vCount,
        details: vCount > 0 ? 'Vehículos sin organización válida' : undefined
    });

    // 2. Huérfanos Session
    const sessionsOrphan = await prisma.$queryRaw<[{ count: string }]>`
        SELECT COUNT(*)::text as count FROM "Session" s
        WHERE NOT EXISTS (SELECT 1 FROM "Organization" o WHERE o.id = s."organizationId")
    `;
    const sCount = parseInt(sessionsOrphan[0]?.count || '0', 10);
    results.push({
        check: 'Session huérfanos (sin org)',
        status: sCount === 0 ? 'OK' : 'ERROR',
        count: sCount,
        details: sCount > 0 ? 'Sesiones sin organización válida' : undefined
    });

    // 3. User sin organizationId
    const usersNoOrg = await prisma.user.count({
        where: { organizationId: null }
    });
    results.push({
        check: 'User sin organizationId',
        status: usersNoOrg === 0 ? 'OK' : 'WARNING',
        count: usersNoOrg,
        details: usersNoOrg > 0 ? 'Usuarios ADMIN pueden tener null' : undefined
    });

    // 4. case_studies sin organization_id
    const caseStudiesOrphan = await prisma.$queryRaw<[{ count: string }]>`
        SELECT COUNT(*)::text as count FROM case_studies WHERE organization_id IS NULL
    `;
    const csCount = parseInt(caseStudiesOrphan[0]?.count || '0', 10);
    results.push({
        check: 'case_studies sin organization_id',
        status: csCount === 0 ? 'OK' : 'ERROR',
        count: csCount,
        details: csCount > 0 ? 'Requiere corrección antes de migración' : undefined
    });

    // 5. evaluations sin organization_id válida
    const evalOrphan = await prisma.$queryRaw<[{ count: string }]>`
        SELECT COUNT(*)::text as count FROM evaluations e
        WHERE NOT EXISTS (SELECT 1 FROM "Organization" o WHERE o.id = e.organization_id)
    `;
    const eCount = parseInt(evalOrphan[0]?.count || '0', 10);
    results.push({
        check: 'evaluations huérfanos (org inexistente)',
        status: eCount === 0 ? 'OK' : 'ERROR',
        count: eCount
    });

    // 6. conductores huérfanos
    const conductoresOrphan = await prisma.$queryRaw<[{ count: string }]>`
        SELECT COUNT(*)::text as count FROM conductores st
        WHERE NOT EXISTS (SELECT 1 FROM "Organization" o WHERE o.id = st.organization_id)
    `;
    const stCount = parseInt(conductoresOrphan[0]?.count || '0', 10);
    results.push({
        check: 'conductores huérfanos (org inexistente)',
        status: stCount === 0 ? 'OK' : 'ERROR',
        count: stCount
    });

    // 7. conductor_exercises huérfanos
    const seOrphan = await prisma.$queryRaw<[{ count: string }]>`
        SELECT COUNT(*)::text as count FROM conductor_exercises se
        WHERE NOT EXISTS (SELECT 1 FROM "Organization" o WHERE o.id = se.organization_id)
    `;
    const seCount = parseInt(seOrphan[0]?.count || '0', 10);
    results.push({
        check: 'conductor_exercises huérfanos (org inexistente)',
        status: seCount === 0 ? 'OK' : 'ERROR',
        count: seCount
    });

    // 8. Resumen formación
    const orgsFormacion = await prisma.organization.count({
        where: { formacionHabilitada: true }
    });
    const totalOrgs = await prisma.organization.count();
    results.push({
        check: 'Organizaciones con formación habilitada',
        status: orgsFormacion >= 0 ? 'OK' : 'WARNING',
        count: orgsFormacion,
        details: `${orgsFormacion}/${totalOrgs} organizaciones`
    });

    // 9. Índices en use (sample)
    const indexUsage = await prisma.$queryRaw<{ indexrelname: string; idx_scan: bigint }[]>`
        SELECT indexrelname, idx_scan
        FROM pg_stat_user_indexes
        WHERE schemaname = 'public'
        ORDER BY idx_scan DESC
        LIMIT 5
    `;
    results.push({
        check: 'Top 5 índices más usados',
        status: 'OK',
        details: indexUsage.map((i) => `${i.indexrelname}: ${i.idx_scan}`).join(', ')
    });

    // 10. Tablas sin índices en organizationId (multi-tenant críticas)
    const sessionOrgIdx = await prisma.$queryRaw<[{ exists: boolean }]>`
        SELECT EXISTS (
            SELECT 1 FROM pg_indexes
            WHERE tablename = 'Session' AND indexdef LIKE '%organizationId%'
        ) as exists
    `;
    results.push({
        check: 'Session: índice organizationId',
        status: sessionOrgIdx[0]?.exists ? 'OK' : 'WARNING',
        details: sessionOrgIdx[0]?.exists ? 'Presente' : 'Revisar índices'
    });

    // 11. Bloat (tablas con muchos dead tuples)
    const bloat = await prisma.$queryRaw<{ relname: string; n_dead_tup: string; n_live_tup: string }[]>`
        SELECT relname, n_dead_tup::text, n_live_tup::text
        FROM pg_stat_user_tables
        WHERE schemaname = 'public' AND n_live_tup > 0
        ORDER BY n_dead_tup DESC
        LIMIT 5
    `;
    const highBloat = bloat.filter((b) => {
        const dead = parseInt(b.n_dead_tup, 10);
        const live = parseInt(b.n_live_tup, 10);
        return dead > 100 && live > 0 && dead / live > 0.1;
    });
    results.push({
        check: 'Bloat (dead tuples > 10% live)',
        status: highBloat.length === 0 ? 'OK' : 'WARNING',
        count: highBloat.length,
        details: highBloat.length > 0 ? highBloat.map((b) => `${b.relname}: ${b.n_dead_tup} dead`).join('; ') : 'Ninguna tabla con bloat significativo'
    });

    // 12. Índices no usados (idx_scan = 0, excluir PKs)
    const unusedIdx = await prisma.$queryRaw<{ indexrelname: string; relname: string }[]>`
        SELECT indexrelname, relname
        FROM pg_stat_user_indexes
        WHERE schemaname = 'public' AND idx_scan = 0
        AND indexrelname NOT LIKE '%_pkey'
        ORDER BY pg_relation_size(indexrelid) DESC
        LIMIT 5
    `;
    results.push({
        check: 'Índices no usados (idx_scan=0)',
        status: unusedIdx.length === 0 ? 'OK' : 'WARNING',
        count: unusedIdx.length,
        details: unusedIdx.length > 0 ? unusedIdx.map((i) => `${i.relname}.${i.indexrelname}`).join(', ') : 'Ninguno'
    });

    // 13. Volumen de datos (tablas principales)
    const sessionCount = await prisma.session.count();
    const vehicleCount = await prisma.vehicle.count();
    const orgCount = await prisma.organization.count();
    results.push({
        check: 'Volumen de datos',
        status: 'OK',
        details: `Sessions: ${sessionCount}, Vehicles: ${vehicleCount}, Orgs: ${orgCount}`
    });

    // 14. FKs sin índice (multi-tenant críticas)
    const sessionOrgIndexExists = await prisma.$queryRaw<[{ count: string }]>`
        SELECT COUNT(*)::text FROM pg_indexes
        WHERE schemaname = 'public'
        AND (tablename = 'Session' AND indexdef LIKE '%organizationId%')
        OR (tablename = 'Vehicle' AND indexdef LIKE '%organizationId%')
    `;
    const fkIdxCount = parseInt(sessionOrgIndexExists[0]?.count || '0', 10);
    results.push({
        check: 'Índices organizationId (Session, Vehicle)',
        status: fkIdxCount >= 2 ? 'OK' : 'WARNING',
        count: fkIdxCount,
        details: `${fkIdxCount}/2 tablas críticas con índice org`
    });

    // 15. FKs sin índice (supabase-postgres-best-practices: schema-foreign-key-indexes)
    const fkWithoutIdx = await prisma.$queryRaw<{ table_name: string; fk_column: string }[]>`
        SELECT
            c.conrelid::regclass::text as table_name,
            a.attname as fk_column
        FROM pg_constraint c
        JOIN pg_attribute a ON a.attrelid = c.conrelid AND a.attnum = ANY(c.conkey)
        WHERE c.contype = 'f'
          AND a.attnum > 0
          AND NOT a.attisdropped
          AND NOT EXISTS (
            SELECT 1 FROM pg_index i
            WHERE i.indrelid = c.conrelid AND a.attnum = ANY(i.indkey)
          )
    `;
    const fkMissing = fkWithoutIdx.filter((r) => !r.table_name.includes('_prisma_'));
    results.push({
        check: 'FKs sin índice (JOINs/cascadas lentas)',
        status: fkMissing.length === 0 ? 'OK' : 'WARNING',
        count: fkMissing.length,
        details:
            fkMissing.length > 0
                ? fkMissing.map((r) => `${r.table_name}.${r.fk_column}`).join(', ')
                : 'Todas las FKs tienen índice'
    });

    // 16. Estadísticas (ANALYZE) - supabase-postgres-best-practices: monitor-vacuum-analyze
    const staleStats = await prisma.$queryRaw<
        { relname: string; last_analyze: Date | null; n_live_tup: string }[]
    >`
        SELECT relname, last_analyze, n_live_tup::text
        FROM pg_stat_user_tables
        WHERE schemaname = 'public'
          AND n_live_tup > 100
          AND (last_analyze IS NULL OR last_analyze < NOW() - INTERVAL '7 days')
        ORDER BY n_live_tup DESC
        LIMIT 5
    `;
    results.push({
        check: 'Estadísticas (last_analyze)',
        status: staleStats.length === 0 ? 'OK' : 'WARNING',
        count: staleStats.length,
        details:
            staleStats.length > 0
                ? `Tablas sin ANALYZE reciente: ${staleStats.map((s) => s.relname).join(', ')}`
                : 'Todas las tablas con ANALYZE reciente'
    });

    return results;
}

async function main() {
    try {
        const auditResults = await runAudits();

        logger.info('--- Resultados ---\n');
        for (const r of auditResults) {
            const icon = r.status === 'OK' ? '✅' : r.status === 'WARNING' ? '⚠️' : '❌';
            logger.info(`${icon} ${r.check}: ${r.status}`);
            if (r.count !== undefined) logger.info(`   Count: ${r.count}`);
            if (r.details) logger.info(`   ${r.details}`);
            logger.info('');
        }

        const errors = auditResults.filter((r) => r.status === 'ERROR').length;
        const warnings = auditResults.filter((r) => r.status === 'WARNING').length;

        logger.info('--- Resumen ---');
        logger.info(`OK: ${auditResults.filter((r) => r.status === 'OK').length}`);
        logger.info(`Warnings: ${warnings}`);
        logger.info(`Errors: ${errors}`);

        if (errors > 0) {
            logger.warn('\n⚠️ Se detectaron errores. Corregir antes de subida masiva.');
            process.exit(1);
        }
    } catch (e) {
        logger.error('Error en auditoría:', e);
        process.exit(1);
    } finally {
        await prisma.$disconnect();
    }
}

main();
