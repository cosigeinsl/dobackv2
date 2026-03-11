/**
 * 🧪 TEST DE FOREIGN KEYS
 * 
 * Verifica que podemos:
 * 1. Validar User y Organization
 * 2. Crear vehículo
 * 3. Crear sesión
 */

const { PrismaClient } = require('@prisma/client');
const { logger } = require('../utils/logger');
const prisma = new PrismaClient();

const SYSTEM_USER_ID = '00000000-0000-0000-0000-000000000001';
const SYSTEM_ORG_ID = '00000000-0000-0000-0000-000000000002';

async function testForeignKeys() {
    logger.info('🧪 TEST DE FOREIGN KEYS\n');
    logger.info('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n');

    try {
        // TEST 1: Validar User
        logger.info('1️⃣  Validando User...');
        const user = await prisma.user.findUnique({
            where: { id: SYSTEM_USER_ID }
        });

        if (!user) {
            logger.info('❌ Usuario SYSTEM no encontrado\n');
            return;
        }
        logger.info(`✅ User encontrado: ${user.email}\n`);

        // TEST 2: Validar Organization
        logger.info('2️⃣  Validando Organization...');
        const org = await prisma.organization.findUnique({
            where: { id: SYSTEM_ORG_ID }
        });

        if (!org) {
            logger.info('❌ Organización SYSTEM no encontrada\n');
            return;
        }
        logger.info(`✅ Organization encontrada: ${org.name}\n`);

        // TEST 3: Crear o encontrar vehículo
        logger.info('3️⃣  Creando/encontrando vehículo TEST...');
        
        const testIdentifier = 'doback024';
        let vehicle = await prisma.vehicle.findFirst({
            where: { identifier: testIdentifier }
        });

        if (vehicle) {
            logger.info(`✅ Vehículo ya existe: ${vehicle.identifier} (${vehicle.id})\n`);
        } else {
            logger.info(`⚠️  Vehículo no existe, creando...`);
            
            vehicle = await prisma.vehicle.create({
                data: {
                    identifier: testIdentifier,
                    name: testIdentifier,
                    model: 'TEST',
                    licensePlate: `TEST-${testIdentifier}`,
                    organizationId: SYSTEM_ORG_ID,
                    type: 'OTHER',
                    status: 'ACTIVE',
                    updatedAt: new Date()
                }
            });

            logger.info(`✅ Vehículo creado: ${vehicle.identifier} (${vehicle.id})\n`);
        }

        // TEST 4: Crear sesión de prueba
        logger.info('4️⃣  Creando sesión de prueba...');
        
        const testStartTime = new Date('2025-09-30T09:33:37.000Z');
        
        // Verificar si ya existe
        const existingSession = await prisma.session.findFirst({
            where: {
                vehicleId: vehicle.id,
                startTime: testStartTime,
                organizationId: SYSTEM_ORG_ID
            }
        });

        if (existingSession) {
            logger.info(`⚠️  Sesión de prueba ya existe (${existingSession.id})`);
            logger.info(`   Eliminando para rehacer el test...\n`);
            
            await prisma.session.delete({
                where: { id: existingSession.id }
            });
        }

        const session = await prisma.session.create({
            data: {
                vehicleId: vehicle.id,
                userId: SYSTEM_USER_ID,
                organizationId: SYSTEM_ORG_ID,
                startTime: testStartTime,
                endTime: new Date('2025-09-30T10:38:25.000Z'),
                sessionNumber: 1,
                sequence: 1,
                source: 'TEST',
                parkId: null,
                zoneId: null,
                updatedAt: new Date()
            }
        });

        logger.info(`✅ Sesión creada exitosamente:`);
        logger.info(`   ID: ${session.id}`);
        logger.info(`   Vehicle: ${testIdentifier}`);
        logger.info(`   Start: ${session.startTime.toISOString()}`);
        logger.info(`   End: ${session.endTime.toISOString()}\n`);

        // TEST 5: Limpiar sesión de prueba
        logger.info('5️⃣  Limpiando sesión de prueba...');
        await prisma.session.delete({
            where: { id: session.id }
        });
        logger.info('✅ Sesión de prueba eliminada\n');

        logger.info('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
        logger.info('✅ TODOS LOS TESTS PASARON EXITOSAMENTE');
        logger.info('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n');

        logger.info('📋 RESUMEN:\n');
        logger.info('   • User SYSTEM: ✅ Válido');
        logger.info('   • Organization SYSTEM: ✅ Válida');
        logger.info('   • Crear vehículo: ✅ Funciona');
        logger.info('   • Crear sesión: ✅ Funciona');
        logger.info('   • Foreign keys: ✅ Todas correctas\n');

        logger.info('🎉 El sistema está listo para procesar archivos\n');

        // Información del vehículo que quedó
        logger.info('📝 NOTA: Vehículo de test quedó en BD:');
        logger.info(`   Identifier: ${vehicle.identifier}`);
        logger.info(`   ID: ${vehicle.id}\n`);

    } catch (error) {
        logger.error('\n❌ ERROR EN TEST:', error.message);
        logger.error('\nStack trace:', error.stack);
        process.exit(1);
    } finally {
        await prisma.$disconnect();
    }
}

testForeignKeys();

