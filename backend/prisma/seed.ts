import { PrismaClient, UserRole } from '@prisma/client';
import bcrypt from 'bcrypt';

const prisma = new PrismaClient();

async function main() {
    // CMadrid: org principal para demo/testing (carpeta datosDoback/CMadrid)
    const orgCMadrid = await prisma.organization.upsert({
        where: { apiKey: 'demo-key' },
        update: { name: 'CMadrid', formacionHabilitada: false },
        create: { name: 'CMadrid', apiKey: 'demo-key', formacionHabilitada: false, updatedAt: new Date() },
    });

    // Demo: org secundaria (carpeta datosDoback/demo) - demo con Formación
    const orgDemo = await prisma.organization.upsert({
        where: { apiKey: 'demo-org-key' },
        update: { name: 'Demo', formacionHabilitada: true },
        create: { name: 'Demo', apiKey: 'demo-org-key', formacionHabilitada: true, updatedAt: new Date() },
    });

    // Formación: org específica para ascensos (carpeta datosDoback/Formacion)
    const orgFormacion = await prisma.organization.upsert({
        where: { apiKey: 'formacion-key' },
        update: { name: 'Formación', formacionHabilitada: true },
        create: { name: 'Formación', apiKey: 'formacion-key', formacionHabilitada: true, updatedAt: new Date() },
    });

    const org = orgCMadrid;
    const password = await bcrypt.hash('admin123', 10);

    // Usuarios de CMadrid
    await prisma.user.upsert({
        where: { email: 'admin@cmadrid.com' },
        update: { organizationId: org.id },
        create: {
            email: 'admin@cmadrid.com',
            name: 'Admin CMadrid',
            password,
            role: UserRole.ADMIN,
            organizationId: org.id,
            updatedAt: new Date(),
        },
    });
    await prisma.user.upsert({
        where: { email: 'manager@cmadrid.com' },
        update: { organizationId: org.id },
        create: {
            email: 'manager@cmadrid.com',
            name: 'Manager CMadrid',
            password,
            role: UserRole.MANAGER,
            organizationId: org.id,
            updatedAt: new Date(),
        },
    });

    // Usuarios de Demo
    await prisma.user.upsert({
        where: { email: 'admin@demo.com' },
        update: { organizationId: orgDemo.id },
        create: {
            email: 'admin@demo.com',
            name: 'Admin Demo',
            password,
            role: UserRole.ADMIN,
            organizationId: orgDemo.id,
            updatedAt: new Date(),
        },
    });
    await prisma.user.upsert({
        where: { email: 'manager@demo.com' },
        update: { organizationId: orgDemo.id },
        create: {
            email: 'manager@demo.com',
            name: 'Manager Demo',
            password,
            role: UserRole.MANAGER,
            organizationId: orgDemo.id,
            updatedAt: new Date(),
        },
    });

    // Usuarios de Formación
    if (orgFormacion) {
        await prisma.user.upsert({
            where: { email: 'admin@formacion.com' },
            update: {},
            create: {
                email: 'admin@formacion.com',
                name: 'Admin Formación',
                password,
                role: UserRole.ADMIN,
                organizationId: orgFormacion.id,
                updatedAt: new Date(),
            },
        });
        await prisma.user.upsert({
            where: { email: 'manager@formacion.com' },
            update: {},
            create: {
                email: 'manager@formacion.com',
                name: 'Manager Formación',
                password,
                role: UserRole.MANAGER,
                organizationId: orgFormacion.id,
                updatedAt: new Date(),
            },
        });
    }

    // Parques: usar geometry_postgis (el trigger park_geom_to_json rellena geometry desde PostGIS)
    const upsertParkWithPostgis = async (name: string, identifier: string, lng: number, lat: number) => {
        await prisma.$executeRaw`
            INSERT INTO "Park" (id, name, identifier, "organizationId", "createdAt", "updatedAt", geometry_postgis)
            VALUES (gen_random_uuid(), ${name}, ${identifier}, ${org.id}, NOW(), NOW(), ST_SetSRID(ST_MakePoint(${lng}, ${lat}), 4326))
            ON CONFLICT ("identifier") DO UPDATE SET
                name = EXCLUDED.name,
                geometry_postgis = EXCLUDED.geometry_postgis,
                "updatedAt" = NOW()
        `;
        const park = await prisma.park.findUnique({ where: { identifier } });
        if (!park) throw new Error(`Park ${identifier} no creado`);
        return park;
    };

    let lozoyuela: { id: string } | null = null;
    let mostoles: { id: string } | null = null;
    try {
        lozoyuela = await upsertParkWithPostgis('Lozoyuela PB', '13', -3.634, 40.950);
        mostoles = await upsertParkWithPostgis('Móstoles', '38', -3.864, 40.322);
    } catch (err) {
        // eslint-disable-next-line no-console -- seed CLI
        console.warn('⚠️ Park upsert falló:', (err as Error).message);
        const existing = await prisma.park.findFirst({ where: { organizationId: org.id } });
        if (existing) {
            lozoyuela = mostoles = existing;
        }
    }
    if (lozoyuela && mostoles) {
        const zoneGeom = { type: 'Point' as const, coordinates: [-3.700, 40.400] as [number, number], radius: 80 };
        await prisma.zone.upsert({
            where: { id: 'taller-central' },
            update: { geometry: zoneGeom, updatedAt: new Date() },
            create: {
                id: 'taller-central',
                name: 'Taller Central',
                type: 'taller',
                geometry: zoneGeom,
                organizationId: org.id,
                updatedAt: new Date(),
            },
        }).catch(() => {});

        // Vehículos
        await prisma.vehicle.upsert({
            where: { identifier: '13.11' },
            update: {},
            create: {
                name: 'Vehículo Primario 13',
                identifier: '13.11',
                model: 'BOMBERO',
                licensePlate: 'MAT1311',
                type: 'TRUCK',
                status: 'ACTIVE',
                organizationId: org.id,
                parkId: lozoyuela.id,
                updatedAt: new Date(),
            },
        }).catch(() => {});
        await prisma.vehicle.upsert({
            where: { identifier: '13.30' },
            update: {},
            create: {
                name: 'Vehículo Secundario 13',
                identifier: '13.30',
                model: 'BOMBERO',
                licensePlate: 'MAT1330',
                type: 'TRUCK',
                status: 'ACTIVE',
                organizationId: org.id,
                parkId: lozoyuela.id,
                updatedAt: new Date(),
            },
        }).catch(() => {});
        await prisma.vehicle.upsert({
            where: { identifier: '38.11' },
            update: {},
            create: {
                name: 'Vehículo Primario 38',
                identifier: '38.11',
                model: 'BOMBERO',
                licensePlate: 'MAT3811',
                type: 'TRUCK',
                status: 'ACTIVE',
                organizationId: org.id,
                parkId: mostoles.id,
                updatedAt: new Date(),
            },
        }).catch(() => {});
        await prisma.vehicle.upsert({
            where: { identifier: '38.30' },
            update: {},
            create: {
                name: 'Vehículo Secundario 38',
                identifier: '38.30',
                model: 'BOMBERO',
                licensePlate: 'MAT3830',
                type: 'TRUCK',
                status: 'ACTIVE',
                organizationId: org.id,
                parkId: mostoles.id,
                updatedAt: new Date(),
            },
        }).catch(() => {});
    }
}

main().catch(console.error).finally(() => prisma.$disconnect()); 