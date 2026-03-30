const { logger } = require('./scripts/utils/logger');

/**
 * ✅ PLASMA: Teardown Global para Tests
 * 
 * Se ejecuta después de todos los tests
 */

import { teardownTestDatabase } from './utils/testDatabase';

export default async function globalTeardown() {
    logger.info('🧹 Tearing down test database...');
    
    try {
        await teardownTestDatabase();
        logger.info('✅ Test database teardown complete');
    } catch (error: unknown) {
        logger.error('❌ Error tearing down test database:', error instanceof Error ? error.message : String(error));
        // No lanzar error en teardown para no ocultar errores de tests
    }
}
