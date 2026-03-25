const { logger } = require('./scripts/utils/logger');

import { GestorDeEventoService } from './src/services/GestorDeEventoService';

async function testEventCreation() {
    try {
        logger.info('🚀 Iniciando prueba de creación de eventos...');

        const service = new GestorDeEventoService();

        const testData = {
            name: 'Evento de Prueba',
            description: 'Evento para probar la funcionalidad',
            tipo: 'STABILITY',
            autoEvaluate: true,
            conditions: [
                {
                    variable: 'roll',
                    operator: 'GREATER_THAN',
                    value: '15',
                    unit: 'degrees'
                }
            ],
            vehicles: [],
            createdById: 'test-user-123'
        };

        logger.info('📤 Datos de prueba:', JSON.stringify(testData, null, 2));

        const result = await service.crearEvento(testData);

        logger.info('✅ Evento creado exitosamente:', JSON.stringify(result, null, 2));
    } catch (error) {
        logger.error('❌ Error creando evento:', error);
        logger.error('Stack:', error.stack);
    }
}

testEventCreation();
