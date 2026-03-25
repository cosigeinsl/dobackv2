import { PrismaClient } from '@prisma/client';

const { logger } = require('./scripts/utils/logger');
const prisma = new PrismaClient();
async function testConnection() {
    try {
        logger.info('🔍 Probando conexión a la base de datos...');

        // Test basic connection
        const userCount = await prisma.user.count();
        logger.info('✅ Conexión exitosa! Usuarios en BD:', userCount);

        // Test GestorDeEvento model
        logger.info('\n🔍 Probando modelo GestorDeEvento...');
        const eventCount = await prisma.gestorDeEvento.count();
        logger.info('✅ Eventos en BD:', eventCount);

        // List existing events
        const events = await prisma.gestorDeEvento.findMany({
            include: {
                conditions: true,
                vehicles: true,
                createdBy: true
            },
            take: 5
        });

        logger.info('\n📋 Eventos existentes:');
        events.forEach((event) => {
            logger.info(`- ${event.name} (autoEvaluate: ${event.autoEvaluate})`);
        });

        // Test creating a simple event
        logger.info('\n🆕 Creando evento de prueba...');
        const testEvent = await prisma.gestorDeEvento.create({
            data: {
                name: 'Evento de Prueba F2',
                description: 'Prueba de funcionalidad autoEvaluate',
                type: 'STABILITY',
                status: 'ACTIVE',
                autoEvaluate: true,
                createdById: '123', // Usuario de prueba
                conditions: {
                    create: {
                        type: 'STABILITY',
                        variable: 'roll',
                        operator: 'GREATER_THAN',
                        value: 30.0,
                        unit: 'degrees'
                    }
                }
            },
            include: {
                conditions: true
            }
        });

        logger.info('✅ Evento creado exitosamente:', testEvent.name);
        logger.info('   ID:', testEvent.id);
        logger.info('   autoEvaluate:', testEvent.autoEvaluate);

        return testEvent;
    } catch (error) {
        logger.error('❌ Error:', error);
        throw error;
    } finally {
        await prisma.$disconnect();
    }
}

testConnection().catch((e) => logger.error(e));
