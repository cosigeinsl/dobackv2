/**
 * Revisa en la BD las geocercas de CMadrid y de demo para comparar.
 * Ejecutar desde backend: npx ts-node src/scripts/revisar-geocercas-cmadrid-demo.ts
 */

import { PrismaClient } from '@prisma/client';
import { logger } from '../utils/logger';

const prisma = new PrismaClient();

async function main() {
    logger.info('=== ORGANIZACIONES ===\n');

    const cmadrid = await prisma.organization.findFirst({
        where: {
            OR: [
                { name: { contains: 'CMadrid', mode: 'insensitive' } },
                { name: { contains: 'Bomberos', mode: 'insensitive' } },
                { name: { contains: 'Madrid', mode: 'insensitive' } },
                { id: 'a5dfb0b4-c608-4a9e-b47b-d57a2e4d8c26' }
            ]
        },
        select: { id: true, name: true }
    });

    const demo = await prisma.organization.findFirst({
        where: { name: { equals: 'demo', mode: 'insensitive' } },
        select: { id: true, name: true }
    });

    if (!cmadrid) {
        logger.info('No se encontró organización CMadrid/Bomberos Madrid.');
    } else {
        logger.info('CMadrid:', cmadrid.id, '-', cmadrid.name);
    }
    if (!demo) {
        logger.info('No se encontró organización demo.');
    } else {
        logger.info('Demo:   ', demo.id, '-', demo.name);
    }

    logger.info('\n=== GEOCERCAS (con geometry_postgis) ===\n');

    for (const org of [cmadrid, demo].filter(Boolean)) {
        if (!org) continue;
        logger.info(`--- ${org!.name} (${org!.id}) ---`);

        const geofences = await prisma.$queryRaw<
            Array<{
                id: string;
                name: string;
                externalId: string | null;
                tag: string | null;
                enabled: boolean;
                has_postgis: boolean;
                wkt_preview: string | null;
            }>
        >`
            SELECT
                g.id,
                g.name,
                g."externalId",
                g.tag,
                g.enabled,
                (g.geometry_postgis IS NOT NULL) AS has_postgis,
                CASE WHEN g.geometry_postgis IS NOT NULL
                    THEN LEFT(ST_AsText(g.geometry_postgis), 80) || '...'
                    ELSE NULL
                END AS wkt_preview
            FROM "Geofence" g
            WHERE g."organizationId"::text = ${org!.id}
            ORDER BY g.name
        `;

        if (geofences.length === 0) {
            logger.info('  (ninguna geocerca)\n');
            continue;
        }
        for (const g of geofences) {
            logger.info(`  ${g.name}`);
            logger.info(`    id: ${g.id}`);
            logger.info(`    externalId: ${g.externalId ?? '—'}`);
            logger.info(`    tag: ${g.tag ?? '—'}`);
            logger.info(`    enabled: ${g.enabled}`);
            logger.info(`    geometry_postgis: ${g.has_postgis ? 'SÍ' : 'NO'}`);
            if (g.wkt_preview) logger.info(`    WKT: ${g.wkt_preview}`);
            logger.info('');
        }
    }

    logger.info('=== FIN ===');
}

main()
    .catch((err) => {
        logger.error(err);
        process.exit(1);
    })
    .finally(() => prisma.$disconnect());
