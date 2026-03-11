import { PrismaClient } from '@prisma/client';
import { logger } from './src/utils/logger';

const prisma = new PrismaClient();

async function testEventCreation() {
    try {
        logger.info('🔍 Probando creación de evento...');

        // Primero, obtener un usuario existente
        const user = await prisma.user.findFirst();
        if (!user) {
            logger.error('❌ No hay usuarios en la base de datos');
            return;
        }

        logger.info('✅ Usuario encontrado:', user.email);

        // Datos de prueba
        const eventData = {
            nombre: 'Evento de Prueba desde Script',
            descripcion: 'Este es un evento de prueba creado desde script',
            tipo: 'TELEMETRIA',
            autoEvaluate: true,
            createdById: user.id
        };

        logger.info('📤 Datos del evento:', eventData);

        // Crear el evento
        const evento = await prisma.gestorDeEvento.create({
            data: {
                name: eventData.nombre,
                description: eventData.descripcion,
                type: eventData.tipo as any,
                status: 'ACTIVE' as any,
                isPredefined: false,
                autoEvaluate: eventData.autoEvaluate,
                logicOperator: 'AND' as any,
                createdById: eventData.createdById
            },
            include: {
                createdBy: true
            }
        });

        logger.info('✅ Evento creado exitosamente:');
        logger.info('   ID:', evento.id);
        logger.info('   Nombre:', evento.name);
        logger.info('   AutoEvaluate:', evento.autoEvaluate);
        logger.info('   Creado por:', evento.createdBy.email);

        // Eliminar el evento de prueba
        await prisma.gestorDeEvento.delete({
            where: { id: evento.id }
        });

        logger.info('🗑️ Evento de prueba eliminado');
        logger.info('🎉 ¡Prueba exitosa!');
    } catch (error) {
        logger.error('❌ Error en la prueba:', error);
    } finally {
        await prisma.$disconnect();
    }
}

testEventCreation();
