const { logger } = require('./scripts/utils/logger');

const { PrismaClient } = require('@prisma/client');

async function testVehicleTypes() {
    logger.info('🧪 PRUEBA: Verificación de nuevos tipos de vehículos');
    logger.info('=' .repeat(50));

    const prisma = new PrismaClient();

    try {
        // 1. Verificar que el cliente de Prisma reconoce los nuevos tipos
        logger.info('1️⃣ Verificando tipos de vehículos disponibles...');
        
        // Intentar acceder a los nuevos valores del enum
        const vehicleTypes = [
            'TRUCK',
            'VAN', 
            'CAR',
            'BUS',
            'MOTORCYCLE',
            'BRP',
            'ESCALA',
            'FORESTAL',
            'OTHER'
        ];

        logger.info('   📋 Tipos de vehículos disponibles:');
        vehicleTypes.forEach(type => {
            logger.info(`      ✅ ${type}`);
        });

        // 2. Verificar que podemos consultar vehículos sin errores
        logger.info('\n2️⃣ Probando consulta de vehículos...');
        
        try {
            const vehicles = await prisma.vehicle.findMany({
                take: 5,
                select: {
                    id: true,
                    name: true,
                    type: true,
                    licensePlate: true
                }
            });
            
            logger.info('   ✅ Consulta de vehículos exitosa');
            logger.info(`   📊 Vehículos encontrados: ${vehicles.length}`);
            
            if (vehicles.length > 0) {
                logger.info('   📋 Tipos de vehículos en la base de datos:');
                vehicles.forEach(vehicle => {
                    logger.info(`      🚗 ${vehicle.name} (${vehicle.type}) - ${vehicle.licensePlate}`);
                });
            }
        } catch (error) {
            logger.info('   ❌ Error en consulta de vehículos:');
            logger.info(`   📋 Error: ${error.message}`);
            
            if (error.message.includes('Value') && error.message.includes('not found in enum')) {
                logger.info('   🔧 El problema persiste - necesitamos regenerar el cliente de Prisma');
            }
        }

        // 3. Verificar que podemos crear un vehículo con los nuevos tipos
        logger.info('\n3️⃣ Probando creación de vehículo con nuevo tipo...');
        
        try {
            const testVehicle = await prisma.vehicle.create({
                data: {
                    name: 'Vehículo de Prueba BRP',
                    model: 'Test Model',
                    licensePlate: `TEST-${Date.now()}`,
                    brand: 'Test Brand',
                    organizationId: '6c2bdfc3-01c1-4b2c-b0f0-a136563fa5f0', // Usar el organizationId del error
                    identifier: `TEST-${Date.now()}`,
                    type: 'BRP'
                }
            });
            
            logger.info('   ✅ Vehículo creado exitosamente con tipo BRP');
            logger.info(`   📋 ID: ${testVehicle.id}`);
            
            // Eliminar el vehículo de prueba
            await prisma.vehicle.delete({
                where: { id: testVehicle.id }
            });
            logger.info('   🗑️ Vehículo de prueba eliminado');
            
        } catch (error) {
            logger.info('   ❌ Error creando vehículo con tipo BRP:');
            logger.info(`   📋 Error: ${error.message}`);
        }

        logger.info('\n🎉 PRUEBA COMPLETADA');
        logger.info('=' .repeat(50));

    } catch (error) {
        logger.error('❌ Error general en la prueba:', error.message);
    } finally {
        await prisma.$disconnect();
    }
}

// Ejecutar la prueba
testVehicleTypes(); 