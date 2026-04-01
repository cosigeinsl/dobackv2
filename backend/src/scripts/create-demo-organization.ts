/**
 * Crea la organización "demo" totalmente aislada, un usuario demo y vehículos de ejemplo.
 * Ejecutar desde la raíz del backend:
 *   npx ts-node src/scripts/create-demo-organization.ts
 *   o: npx tsx src/scripts/create-demo-organization.ts
 *
 * Requiere: SEED_PASSWORD=<contraseña-segura> npx tsx src/scripts/create-demo-organization.ts
 * Después de ejecutar, iniciar sesión con demo@demo.com y la contraseña configurada para obtener
 * un JWT con organizationId de la org "demo" y ver solo datos de esa organización.
 */

import { PrismaClient } from '@prisma/client';
import * as bcrypt from 'bcrypt';
import { logger } from '../utils/logger';

if (!process.env.SEED_PASSWORD) {
    console.error('ERROR: SEED_PASSWORD env var required');
    process.exit(1);
}

const prisma = new PrismaClient();

const DEMO_ORG_NAME = 'demo';
const DEMO_USER_EMAIL = 'demo@demo.com';
const DEMO_USER_NAME = 'Usuario Demo';
const DEMO_USER_PASSWORD = process.env.SEED_PASSWORD;
const DEMO_USER_ROLE = 'MANAGER' as const;

/** Crea un parque con geometry_postgis para que el trigger de la BD rellene geometry (evita NULL). */
async function createParkWithPostgis(organizationId: string, identifier: string): Promise<string> {
    const result = await prisma.$queryRaw<[{ id: string }]>`
        INSERT INTO "Park" (id, name, identifier, "organizationId", "createdAt", "updatedAt", geometry_postgis)
        VALUES (
            gen_random_uuid(),
            'Parque 1',
            ${identifier},
            ${organizationId}::uuid,
            NOW(),
            NOW(),
            ST_SetSRID(ST_GeomFromText('POINT(0 0)'), 4326)
        )
        RETURNING id
    `;
    return result[0]?.id ?? '';
}

/** Asegura que la organización demo tenga al menos una geocerca habilitada con geometry_postgis (detección al subir archivos). */
async function ensureDemoGeofence(organizationId: string): Promise<void> {
    const withPostgis = await prisma.$queryRaw<[{ count: bigint }]>`
        SELECT COUNT(*)::bigint as count
        FROM "Geofence"
        WHERE "organizationId" = ${organizationId}::uuid
          AND enabled = true
          AND geometry_postgis IS NOT NULL
    `;
    if (Number(withPostgis[0]?.count ?? 0) > 0) {
        return;
    }
    const demoPolygonGeoJson = {
        type: 'Polygon' as const,
        coordinates: [[[-3.71, 40.41], [-3.69, 40.41], [-3.69, 40.43], [-3.71, 40.43], [-3.71, 40.41]]]
    };
    const geofence = await prisma.geofence.create({
        data: {
            name: 'Zona demo',
            description: 'Geocerca de ejemplo para la organización demo',
            type: 'POLYGON',
            mode: 'CAR',
            enabled: true,
            live: true,
            geometry: demoPolygonGeoJson,
            organizationId,
            updatedAt: new Date()
        }
    });
    const wkt = 'POLYGON((-3.71 40.41, -3.69 40.41, -3.69 40.43, -3.71 40.43, -3.71 40.41))';
    await prisma.$executeRaw`
        UPDATE "Geofence"
        SET geometry_postgis = ST_SetSRID(ST_GeomFromText(${wkt}), 4326)
        WHERE id = ${geofence.id}::uuid
    `;
    // eslint-disable-next-line no-console -- script CLI
    logger.info('Geocerca demo creada (Zona demo) para detección en subida de archivos');
}

async function main() {
    const existingOrg = await prisma.organization.findFirst({
        where: { name: { equals: DEMO_ORG_NAME, mode: 'insensitive' } }
    });

    if (existingOrg) {
        // eslint-disable-next-line no-console -- script CLI
        logger.info('La organización "demo" ya existe:', existingOrg.id);
        const parkId = `ingestion-default-${existingOrg.id}`;
        const park = await prisma.park.findFirst({
            where: { organizationId: existingOrg.id, identifier: parkId }
        });
        if (!park) {
            await createParkWithPostgis(existingOrg.id, parkId);
            // eslint-disable-next-line no-console -- script CLI
            logger.info('Parque 1 creado para org demo existente');
        }
        const existingUser = await prisma.user.findFirst({
            where: { organizationId: existingOrg.id, email: DEMO_USER_EMAIL }
        });
        if (existingUser) {
            // eslint-disable-next-line no-console -- script CLI
            logger.info('Usuario demo ya existe. Credenciales: email =', DEMO_USER_EMAIL, ', contraseña = [SEED_PASSWORD]');
        }
        return;
    }

    const organization = await prisma.organization.create({
        data: {
            name: DEMO_ORG_NAME,
            apiKey: `demo-org-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`,
            updatedAt: new Date()
        }
    });
    // eslint-disable-next-line no-console -- script CLI
    logger.info('Organización "demo" creada:', organization.id);

    // Parque por defecto para demo (mismo identifier que usará la ingesta)
    const parkIdentifier = `ingestion-default-${organization.id}`;
    let demoPark = await prisma.park.findFirst({
        where: { organizationId: organization.id, identifier: parkIdentifier },
        select: { id: true }
    });
    if (!demoPark) {
        const parkId = await createParkWithPostgis(organization.id, parkIdentifier);
        demoPark = { id: parkId };
        // eslint-disable-next-line no-console -- script CLI
        logger.info('Parque 1 creado para org demo');
    }

    const existingUser = await prisma.user.findUnique({
        where: { email: DEMO_USER_EMAIL }
    });
    if (existingUser) {
        await prisma.user.update({
            where: { id: existingUser.id },
            data: { organizationId: organization.id, updatedAt: new Date() }
        });
        // eslint-disable-next-line no-console -- script CLI
        logger.info('Usuario existente asociado a la org demo:', existingUser.id);
    } else {
        const hashedPassword = await bcrypt.hash(DEMO_USER_PASSWORD, 10);
        const user = await prisma.user.create({
            data: {
                email: DEMO_USER_EMAIL,
                name: DEMO_USER_NAME,
                password: hashedPassword,
                role: DEMO_USER_ROLE,
                status: 'ACTIVE',
                Organization: { connect: { id: organization.id } },
                updatedAt: new Date()
            }
        });
        // eslint-disable-next-line no-console -- script CLI
        logger.info('Usuario demo creado:', user.id, user.email);
    }

    const vehicles = [
        { name: 'Vehículo 1', model: 'Ejemplo', licensePlate: 'DEM-001', brand: 'Demo', identifier: 'DEMO_001', type: 'CAR' as const },
        { name: 'Vehículo 2', model: 'Ejemplo', licensePlate: 'DEM-002', brand: 'Demo', identifier: 'DEMO_002', type: 'TRUCK' as const }
    ];

    for (const v of vehicles) {
        const exists = await prisma.vehicle.findFirst({
            where: { identifier: v.identifier, organizationId: organization.id }
        });
        if (!exists) {
            await prisma.vehicle.create({
                data: {
                    ...v,
                    status: 'ACTIVE',
                    organizationId: organization.id,
                    ...(demoPark ? { parkId: demoPark.id } : {}),
                    updatedAt: new Date()
                }
            });
            // eslint-disable-next-line no-console -- script CLI
            logger.info('Vehículo creado:', v.name);
        }
    }

    // eslint-disable-next-line no-console -- script CLI
    logger.info('\n--- Organización "demo" lista ---');
    // eslint-disable-next-line no-console -- script CLI
    logger.info('Iniciar sesión con: email =', DEMO_USER_EMAIL, ', contraseña = [SEED_PASSWORD]');
    // eslint-disable-next-line no-console -- script CLI
    logger.info('Tras el login solo verás vehículos y datos de la organización demo.');
}

main()
    .catch((e) => {
        // eslint-disable-next-line no-console -- script CLI
        logger.error('Error creando organización demo:', e);
        process.exit(1);
    })
    .finally(async () => {
        await prisma.$disconnect();
    });
