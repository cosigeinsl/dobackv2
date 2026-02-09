/**
 * Revisa en la BD las geocercas de CMadrid y de demo para comparar.
 * Ejecutar desde backend: npx ts-node src/scripts/revisar-geocercas-cmadrid-demo.ts
 */

import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

async function main() {
    console.log('=== ORGANIZACIONES ===\n');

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
        console.log('No se encontró organización CMadrid/Bomberos Madrid.');
    } else {
        console.log('CMadrid:', cmadrid.id, '-', cmadrid.name);
    }
    if (!demo) {
        console.log('No se encontró organización demo.');
    } else {
        console.log('Demo:   ', demo.id, '-', demo.name);
    }

    console.log('\n=== GEOCERCAS (con geometry_postgis) ===\n');

    for (const org of [cmadrid, demo].filter(Boolean)) {
        if (!org) continue;
        console.log(`--- ${org!.name} (${org!.id}) ---`);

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
            console.log('  (ninguna geocerca)\n');
            continue;
        }
        for (const g of geofences) {
            console.log(`  ${g.name}`);
            console.log(`    id: ${g.id}`);
            console.log(`    externalId: ${g.externalId ?? '—'}`);
            console.log(`    tag: ${g.tag ?? '—'}`);
            console.log(`    enabled: ${g.enabled}`);
            console.log(`    geometry_postgis: ${g.has_postgis ? 'SÍ' : 'NO'}`);
            if (g.wkt_preview) console.log(`    WKT: ${g.wkt_preview}`);
            console.log('');
        }
    }

    console.log('=== FIN ===');
}

main()
    .catch((e) => {
        console.error(e);
        process.exit(1);
    })
    .finally(() => prisma.$disconnect());
