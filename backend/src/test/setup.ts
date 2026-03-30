const { logger } = require('./scripts/utils/logger');

/**
 * ✅ PLASMA: Setup Global para Tests
 * 
 * Se ejecuta antes de todos los tests
 */

import { setupTestDatabase } from './utils/testDatabase';

export default async function globalSetup() {
    logger.info('🔧 Setting up test database for PLASMA tests...');
    
    try {
        await setupTestDatabase();
        logger.info('✅ Test database setup complete');
    } catch (error: unknown) {
        logger.error('❌ Error setting up test database:', error instanceof Error ? error.message : String(error));
        throw error;
    }
}
