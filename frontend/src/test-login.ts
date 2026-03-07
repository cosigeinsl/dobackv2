import { authService } from './services/auth';
import { t as _t } from "./i18n";
import { logger } from '@/utils/logger';

async function testLogin() {
    try {
        logger.info('Iniciando prueba de login...');
        const result = await authService.login('admin@cosigein.com', 'admin123');
        logger.info('Login exitoso:', result);
        logger.info('Usuario autenticado:', result.user);
        logger.info('Token de acceso:', result.access_token);
    } catch (error) {
        logger.error('Error en el login:', error);
    }
}

testLogin(); 