/**
 * ✅ PLASMA: Setup Global para Tests
 * 
 * Se ejecuta antes de todos los tests
 */

import { setupTestDatabase } from './utils/testDatabase';

export default async function globalSetup() {
    console.log('🔧 Setting up test database for PLASMA tests...');
    
    try {
        await setupTestDatabase();
        console.log('✅ Test database setup complete');
    } catch (error: any) {
        console.error('❌ Error setting up test database:', error.message);
        throw error;
    }
}
