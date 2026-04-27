import path from 'path';
import dotenv from 'dotenv';

// Cargar .env de la raíz del proyecto (Prisma busca por defecto en backend/prisma/)
dotenv.config({ path: path.join(__dirname, '../../.env') });

import { PrismaClient, UserRole, TrainingRole } from '@prisma/client';
import bcrypt from 'bcrypt';
import { logger } from '../src/utils/logger';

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
    const password = await bcrypt.hash(process.env.SEED_PASSWORD ?? 'admin123', 10);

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
        logger.warn('⚠️ Park upsert falló:', (err as Error).message);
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

    // Training module seeds (R1..R20, instructor, admin, 2 alumnos, RFID dummy)
    const orgTraining = await prisma.organization.findFirst({
        where: { OR: [{ apiKey: 'formacion-key' }, { apiKey: 'demo-org-key' }] },
    });
    if (orgTraining) {
        for (let i = 0; i < 20; i++) {
            const code = `R${i + 1}`;
            await prisma.trainingRoute.upsert({
                where: { organizationId_code: { organizationId: orgTraining.id, code } },
                update: { name: `Ruta ${code}`, order: i + 1, active: true },
                create: {
                    organizationId: orgTraining.id,
                    code,
                    name: `Ruta ${code}`,
                    description: `Ruta ${code}`,
                    order: i + 1,
                    active: true,
                },
            }).catch(() => {});
        }
        const instructor = await prisma.trainingUser.upsert({
            where: { organizationId_identifier: { organizationId: orgTraining.id, identifier: 'instructor-1' } },
            update: {},
            create: { organizationId: orgTraining.id, role: TrainingRole.INSTRUCTOR, displayName: 'Instructor Formación', identifier: 'instructor-1', active: true },
        }).catch(() => null);
        await prisma.trainingUser.upsert({
            where: { organizationId_identifier: { organizationId: orgTraining.id, identifier: 'admin-training-1' } },
            update: {},
            create: { organizationId: orgTraining.id, role: TrainingRole.ADMIN_TRAINING, displayName: 'Admin Training', identifier: 'admin-training-1', active: true },
        }).catch(() => null);
        const alumno167 = await prisma.trainingUser.upsert({
            where: { organizationId_identifier: { organizationId: orgTraining.id, identifier: '167' } },
            update: {},
            create: { organizationId: orgTraining.id, role: TrainingRole.ALUMNO, displayName: 'Alumno 167', identifier: '167', active: true },
        }).catch(() => null);
        const alumno102 = await prisma.trainingUser.upsert({
            where: { organizationId_identifier: { organizationId: orgTraining.id, identifier: '102' } },
            update: {},
            create: { organizationId: orgTraining.id, role: TrainingRole.ALUMNO, displayName: 'Alumno 102', identifier: '102', active: true },
        }).catch(() => null);
        if (alumno167) {
            await prisma.trainingRfidCard.upsert({
                where: { uid: 'dummy-rfid-167' },
                update: { trainingUserId: alumno167.id, active: true },
                create: { uid: 'dummy-rfid-167', trainingUserId: alumno167.id, active: true },
            }).catch(() => {});
        }
        if (alumno102) {
            await prisma.trainingRfidCard.upsert({
                where: { uid: 'dummy-rfid-102' },
                update: { trainingUserId: alumno102.id, active: true },
                create: { uid: 'dummy-rfid-102', trainingUserId: alumno102.id, active: true },
            }).catch(() => {});
        }
        // Vehículo de formación para que los alumnos puedan iniciar sesiones
        const orgWithKey = await prisma.organization.findUnique({
            where: { id: orgTraining.id },
            select: { apiKey: true },
        });
        const plate = `TRN-${(orgWithKey?.apiKey ?? orgTraining.id).replace(/[^a-zA-Z0-9]/g, '')}`;
        const trainVehicle = await prisma.vehicle.upsert({
            where: { identifier: `TRAIN-01-${orgTraining.id.slice(0, 8)}` },
            update: { organizationId: orgTraining.id },
            create: {
                name: 'Vehículo Formación 01',
                identifier: `TRAIN-01-${orgTraining.id.slice(0, 8)}`,
                model: 'BOMBERO',
                licensePlate: plate,
                type: 'TRUCK',
                status: 'ACTIVE',
                organizationId: orgTraining.id,
                updatedAt: new Date(),
            },
        }).catch(() => null);
        if (trainVehicle) {
            await prisma.trainingKiosk.upsert({
                where: { kioskCode: 'KIOSK_01' },
                update: { vehicleId: trainVehicle.id, organizationId: orgTraining.id, active: true },
                create: {
                    kioskCode: 'KIOSK_01',
                    vehicleId: trainVehicle.id,
                    organizationId: orgTraining.id,
                    active: true,
                },
            }).catch(() => {});
            await prisma.trainingKiosk.upsert({
                where: { kioskCode: 'KIOSK_02' },
                update: { vehicleId: trainVehicle.id, organizationId: orgTraining.id, active: true },
                create: {
                    kioskCode: 'KIOSK_02',
                    vehicleId: trainVehicle.id,
                    organizationId: orgTraining.id,
                    active: true,
                },
            }).catch(() => {});
        }
    }
}

main().catch((e) => logger.error(e)).finally(() => prisma.$disconnect()); 