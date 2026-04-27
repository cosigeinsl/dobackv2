import { eventService } from '../services/events';
import { logger } from '../utils/logger';
import './setupLocalStorage';

async function createTestEvent() {
    logger.info('Iniciando creación de evento de prueba...');
    try {
        const result = await eventService.createTestEvent();
        logger.info('Evento creado exitosamente', { result });
    } catch (error) {
        logger.error('Error al crear el evento', { error });
    }
}

createTestEvent().then(() => {
    logger.info('Proceso completado');
}); 