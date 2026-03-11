/**
 * Crea en la org demo:
 * - 2 zonas (Zona Parque 1, Zona Parque 2) vinculadas a los parques y con la geometría de las geocercas p01/p02.
 * - OrganizationConfig por defecto (mismo esquema que CMadrid: reportes, notificaciones, umbrales).
 *
 * Ejecutar desde backend: npx ts-node src/scripts/crear-zonas-y-config-demo.ts
 */

import { PrismaClient } from '@prisma/client';
import { logger } from '../utils/logger';

const prisma = new PrismaClient();

async function main() {
    const demo = await prisma.organization.findFirst({
        where: { name: { equals: 'demo', mode: 'insensitive' } },
        select: { id: true, name: true }
    });
    if (!demo) {
        logger.error('No se encontró organización demo.');
        process.exit(1);
    }

    const cmadrid = await prisma.organization.findFirst({
        where: {
            OR: [
                { name: { contains: 'CMadrid', mode: 'insensitive' } },
                { name: { contains: 'Bomberos', mode: 'insensitive' } },
                { id: 'a5dfb0b4-c608-4a9e-b47b-d57a2e4d8c26' }
            ]
        },
        select: { id: true }
    });

    // --- 1. Zonas: una por parque en demo, con geometría de la geocerca correspondiente ---
    const parks = await prisma.park.findMany({
        where: { organizationId: demo.id },
        select: { id: true, name: true, identifier: true },
        orderBy: { identifier: 'asc' }
    });
    const geofences = await prisma.geofence.findMany({
        where: { organizationId: demo.id, externalId: { in: ['p01', 'p02'] } },
        select: { id: true, name: true, externalId: true, geometry: true },
        orderBy: { externalId: 'asc' }
    });

    if (parks.length < 2 || geofences.length < 2) {
        logger.info('Demo necesita al menos 2 parques y 2 geocercas (p01, p02). Parques:', parks.length, 'Geocercas:', geofences.length);
    } else {
        const zoneNames = ['Zona Parque 1', 'Zona Parque 2'];
        for (let i = 0; i < 2; i++) {
            const park = parks[i];
            const gf = geofences[i];
            const zoneName = zoneNames[i];
            const existing = await prisma.zone.findFirst({
                where: { organizationId: demo.id, name: zoneName }
            });
            if (existing) {
                logger.info('Zona ya existe:', zoneName);
                continue;
            }
            const zone = await prisma.zone.create({
                data: {
                    name: zoneName,
                    type: 'PARK',
                    geometry: (gf.geometry as object) ?? { type: 'Polygon', coordinates: [] },
                    organizationId: demo.id,
                    parkId: park.id,
                    updatedAt: new Date()
                }
            });
            await prisma.$executeRaw`
                UPDATE "Zone"
                SET geometry_postgis = (SELECT geometry_postgis FROM "Geofence" WHERE id::text = ${gf.id})
                WHERE id::text = ${zone.id}
            `;
            logger.info('Zona creada:', zoneName, '(parque', park.name + ')');
        }
    }

    // --- 2. OrganizationConfig para demo (copiar de CMadrid o valores por defecto) ---
    let existingConfig = await prisma.organizationConfig.findUnique({
        where: { organizationId: demo.id }
    });
    if (existingConfig) {
        logger.info('OrganizationConfig de demo ya existe.');
    } else {
        const defaults = {
            reportSchedule: 'MONTHLY' as const,
            notificationSettings: {},
            stabilityThresholds: {},
            telemetryThresholds: {},
            automatedReportsEnabled: false,
            automatedReportsFrequency: null as string | null,
            automatedReportsRecipients: [] as string[],
            updatedAt: new Date()
        };
        if (cmadrid) {
            const src = await prisma.organizationConfig.findUnique({
                where: { organizationId: cmadrid.id }
            });
            if (src) {
                await prisma.organizationConfig.create({
                    data: {
                        organizationId: demo.id,
                        reportSchedule: src.reportSchedule,
                        notificationSettings: src.notificationSettings as object,
                        stabilityThresholds: src.stabilityThresholds as object,
                        telemetryThresholds: src.telemetryThresholds as object,
                        automatedReportsEnabled: src.automatedReportsEnabled,
                        automatedReportsFrequency: src.automatedReportsFrequency,
                        automatedReportsRecipients: src.automatedReportsRecipients ?? [],
                        updatedAt: new Date()
                    }
                });
                logger.info('OrganizationConfig creado para demo (copiado de CMadrid).');
            } else {
                await prisma.organizationConfig.create({
                    data: {
                        organizationId: demo.id,
                        ...defaults
                    }
                });
                logger.info('OrganizationConfig creado para demo (valores por defecto).');
            }
        } else {
            await prisma.organizationConfig.create({
                data: {
                    organizationId: demo.id,
                    ...defaults
                }
            });
            logger.info('OrganizationConfig creado para demo (valores por defecto).');
        }
    }

    logger.info('\nListo.');
}

main()
    .catch((e) => {
        logger.error(e);
        process.exit(1);
    })
    .finally(() => prisma.$disconnect());
