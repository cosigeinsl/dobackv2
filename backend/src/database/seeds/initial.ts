import { PrismaClient } from '@prisma/client';
import { randomUUID } from 'crypto';
import { VehicleStatus, VehicleType } from '../../types/enums';
import { logger } from '../../utils/logger';

export async function seedInitialData(prisma: PrismaClient) {
    try {
        // Crear organización por defecto
        const defaultOrg = await prisma.organization.create({
            data: {
                name: 'Cosigein',
                apiKey: randomUUID(),
                updatedAt: new Date()
            }
        });

        logger.info('Organización creada:', defaultOrg);

        // Crear usuario administrador
        const adminUser = await prisma.user.create({
            data: {
                email: 'admin@cosigein.com',
                name: 'Administrador',
                password: '$2b$10$K7L1OJ45/4Y2nIvhRVpCe.FSmhDdWoXehVzJptJ/op0lSsvqNu9Uu', // 'admin123'
                role: 'ADMIN',
                Organization: { connect: { id: defaultOrg.id } },
                updatedAt: new Date()
            }
        });

        logger.info('Usuario administrador creado:', adminUser);

        // Crear al menos un parque para que los filtros tengan datos (formación/demo)
        const defaultPark = await prisma.park.create({
            data: {
                name: 'Parque Central',
                identifier: `PARK-${defaultOrg.id.slice(0, 8)}`,
                geometry: { type: 'Point', coordinates: [-3.7, 40.4], radius: 100 },
                organizationId: defaultOrg.id,
                updatedAt: new Date()
            }
        });
        logger.info('Parque creado:', defaultPark);

        // Crear vehículos de prueba (al menos uno con parkId para probar filtros)
        const vehicles = [
            {
                name: 'DOBACK001',
                model: 'Doback',
                licensePlate: 'DOBACK001',
                identifier: 'DOBACK001',
                type: VehicleType.TRUCK,
                status: VehicleStatus.ACTIVE,
                organizationId: defaultOrg.id,
                parkId: defaultPark.id
            },
            {
                name: 'DOBACK002',
                model: 'Doback',
                licensePlate: 'DOBACK002',
                identifier: 'DOBACK002',
                type: VehicleType.TRUCK,
                status: VehicleStatus.ACTIVE,
                organizationId: defaultOrg.id,
                parkId: defaultPark.id
            },
            {
                name: 'DOBACK003',
                model: 'Doback',
                licensePlate: 'DOBACK003',
                identifier: 'DOBACK003',
                type: VehicleType.TRUCK,
                status: VehicleStatus.ACTIVE,
                organizationId: defaultOrg.id,
                parkId: null as string | null
            }
        ];

        for (const vehicle of vehicles) {
            const { organizationId: _orgId, parkId, ...vehicleData } = vehicle;
            const createdVehicle = await prisma.vehicle.create({
                data: {
                    ...vehicleData,
                    Organization: { connect: { id: defaultOrg.id } },
                    ...(parkId ? { Park: { connect: { id: parkId } } } : {}),
                    updatedAt: new Date()
                }
            });
            logger.info('Vehículo creado:', createdVehicle);
        }

        logger.info('Datos iniciales de Cosigein restaurados correctamente');

        // =====================================================================
        // Organización DEMO
        // =====================================================================
        const demoOrg = await prisma.organization.create({
            data: {
                name: 'Demo',
                apiKey: randomUUID(),
                updatedAt: new Date()
            }
        });
        logger.info('Organización Demo creada:', demoOrg);

        // Usuario ADMIN de la org demo
        const demoAdmin = await prisma.user.create({
            data: {
                email: 'admin@demo.com',
                name: 'Admin Demo',
                password: '$2b$10$K7L1OJ45/4Y2nIvhRVpCe.FSmhDdWoXehVzJptJ/op0lSsvqNu9Uu', // 'admin123'
                role: 'ADMIN',
                Organization: { connect: { id: demoOrg.id } },
                updatedAt: new Date()
            }
        });
        logger.info('Usuario admin demo creado:', demoAdmin);

        // Usuario MANAGER de la org demo
        const demoManager = await prisma.user.create({
            data: {
                email: 'manager@demo.com',
                name: 'Manager Demo',
                password: '$2b$10$K7L1OJ45/4Y2nIvhRVpCe.FSmhDdWoXehVzJptJ/op0lSsvqNu9Uu', // 'admin123'
                role: 'MANAGER',
                Organization: { connect: { id: demoOrg.id } },
                updatedAt: new Date()
            }
        });
        logger.info('Usuario manager demo creado:', demoManager);

        // Parque para la org demo
        const demoPark = await prisma.park.create({
            data: {
                name: 'Parque Demo',
                identifier: `PARK-DEMO-${demoOrg.id.slice(0, 8)}`,
                geometry: { type: 'Point', coordinates: [-3.7038, 40.4168], radius: 200 },
                organizationId: demoOrg.id,
                updatedAt: new Date()
            }
        });
        logger.info('Parque demo creado:', demoPark);

        // Vehículos demo
        const demoVehicles = [
            {
                name: 'DEMO-V01',
                model: 'Demo Vehicle',
                licensePlate: 'DEMO-001',
                identifier: 'DEMO-V01',
                type: VehicleType.TRUCK,
                status: VehicleStatus.ACTIVE,
                parkId: demoPark.id
            },
            {
                name: 'DEMO-V02',
                model: 'Demo Vehicle',
                licensePlate: 'DEMO-002',
                identifier: 'DEMO-V02',
                type: VehicleType.TRUCK,
                status: VehicleStatus.ACTIVE,
                parkId: demoPark.id
            },
            {
                name: 'DEMO-V03',
                model: 'Demo Vehicle',
                licensePlate: 'DEMO-003',
                identifier: 'DEMO-V03',
                type: VehicleType.TRUCK,
                status: VehicleStatus.ACTIVE,
                parkId: null as string | null
            }
        ];

        for (const vehicle of demoVehicles) {
            const { parkId, ...vehicleData } = vehicle;
            await prisma.vehicle.create({
                data: {
                    ...vehicleData,
                    Organization: { connect: { id: demoOrg.id } },
                    ...(parkId ? { Park: { connect: { id: parkId } } } : {}),
                    updatedAt: new Date()
                }
            });
        }
        logger.info('Vehículos demo creados');

        logger.info('Datos iniciales restaurados correctamente (Cosigein + Demo)');
    } catch (error) {
        logger.error('Error restaurando datos iniciales:', error);
        throw error;
    }
}
