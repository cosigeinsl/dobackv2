/**
 * Copia las geocercas Alcobendas y Las Rozas de CMadrid a la org demo
 * como "Parque 1" (p01) y "Parque 2" (p02) con las mismas geometrías.
 *
 * Ejecutar desde backend: npx ts-node src/scripts/copiar-geocercas-cmadrid-a-demo.ts
 */

import { PrismaClient } from '@prisma/client';
import { logger } from '../utils/logger';

const prisma = new PrismaClient();

async function main() {
    const cmadrid = await prisma.organization.findFirst({
        where: {
            OR: [
                { name: { contains: 'CMadrid', mode: 'insensitive' } },
                { name: { contains: 'Bomberos', mode: 'insensitive' } },
                { id: 'a5dfb0b4-c608-4a9e-b47b-d57a2e4d8c26' }
            ]
        },
        select: { id: true, name: true }
    });

    const demo = await prisma.organization.findFirst({
        where: { name: { equals: 'demo', mode: 'insensitive' } },
        select: { id: true, name: true }
    });

    if (!cmadrid || !demo) {
        logger.error('Faltan organizaciones: CMadrid=', !!cmadrid, ', demo=', !!demo);
        process.exit(1);
    }

    const alcobendas = await prisma.geofence.findFirst({
        where: {
            organizationId: cmadrid.id,
            OR: [
                { name: { contains: 'Alcobendas', mode: 'insensitive' } },
                { externalId: '68db36628bca41a4743fe196' }
            ]
        }
    });

    const lasRozas = await prisma.geofence.findFirst({
        where: {
            organizationId: cmadrid.id,
            OR: [
                { name: { contains: 'Las Rozas', mode: 'insensitive' } },
                { name: { contains: 'Rozas', mode: 'insensitive' } },
                { externalId: '68db4b4aeff6af4d34e55b39' }
            ]
        }
    });

    if (!alcobendas || !lasRozas) {
        logger.error('Faltan geocercas en CMadrid: Alcobendas=', !!alcobendas, ', Las Rozas=', !!lasRozas);
        process.exit(1);
    }

    const mapping: Array<{ sourceId: string; demoName: string; externalId: string }> = [
        { sourceId: alcobendas.id, demoName: 'Parque 1', externalId: 'p01' },
        { sourceId: lasRozas.id, demoName: 'Parque 2', externalId: 'p02' }
    ];

    for (const { sourceId, demoName, externalId } of mapping) {
        const existing = await prisma.geofence.findFirst({
            where: { organizationId: demo.id, externalId }
        });
        if (existing) {
            logger.info(`Ya existe en demo: ${demoName} (${externalId}), omitiendo.`);
            continue;
        }

        const source = await prisma.geofence.findUnique({
            where: { id: sourceId }
        });
        if (!source) continue;

        const created = await prisma.geofence.create({
            data: {
                name: demoName,
                description: `Geocerca ${demoName} (misma geometría que en CMadrid)`,
                tag: 'parque',
                type: source.type,
                mode: source.mode,
                enabled: true,
                live: true,
                geometry: source.geometry as object,
                geometryCenter: source.geometryCenter as object | undefined,
                geometryRadius: source.geometryRadius ?? undefined,
                organizationId: demo.id,
                externalId,
                updatedAt: new Date()
            }
        });

        await prisma.$executeRaw`
            UPDATE "Geofence"
            SET geometry_postgis = (SELECT geometry_postgis FROM "Geofence" WHERE id::text = ${sourceId})
            WHERE id::text = ${created.id}
        `;

        logger.info(`Creada en demo: ${demoName} (${externalId}), id ${created.id}`);
    }

    logger.info('\nListo. Geocercas demo: Parque 1 (p01), Parque 2 (p02).');
}

main()
    .catch((e) => {
        logger.error(e);
        process.exit(1);
    })
    .finally(() => prisma.$disconnect());
