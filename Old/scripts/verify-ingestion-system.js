/**
 * Script para verificar qué sistema de ingestion está siendo usado
 */

const { logger } = require('./utils/logger');

logger.info('🔍 VERIFICACIÓN DEL SISTEMA DE INGESTION');
logger.info('========================================');

// Verificar endpoints disponibles
const endpointsToCheck = [
    '/api/ingestion/summary',          // Sistema ANTIGUO
    '/api/ingestion/jobs',             // Sistema ANTIGUO
    '/api/ingestion/dashboard/summary', // Sistema ANTIGUO (dashboard)
    '/api/ingestion/dashboard/status',  // Sistema ANTIGUO (dashboard)
    '/api/automatic-upload/status',    // Sistema NUEVO
    '/api/automatic-upload/process-pending', // Sistema NUEVO
];

logger.info('\n📡 Verificando endpoints disponibles...');

endpointsToCheck.forEach(async (endpoint) => {
    try {
        const response = await fetch(`http://localhost:9998${endpoint}`, {
            method: 'GET',
            headers: {
                'Authorization': localStorage.getItem('auth_token') ? `Bearer ${localStorage.getItem('auth_token')}` : '',
                'Content-Type': 'application/json'
            }
        });

        if (response.ok) {
            logger.info(`   ✅ ${endpoint} - DISPONIBLE`);
        } else if (response.status === 401) {
            logger.info(`   🔒 ${endpoint} - REQUIERE AUTENTICACIÓN`);
        } else {
            logger.info(`   ❌ ${endpoint} - ERROR ${response.status}`);
        }
    } catch (error) {
        logger.info(`   🚫 ${endpoint} - NO DISPONIBLE (${error.message})`);
    }
});

logger.info('\n📊 INTERPRETACIÓN:');
logger.info('   • Si /api/ingestion/* funcionan → Sistema ANTIGUO (correcto)');
logger.info('   • Si /api/automatic-upload/* funcionan → Sistema NUEVO (problemas)');
logger.info('   • La página actual debería usar SOLO el sistema antiguo');

logger.info('\n🔧 RECOMENDACIONES:');
logger.info('   1. Verificar que la página use IngestionStatusDashboard (sistema antiguo)');
logger.info('   2. Verificar que use SingleSessionUpload para subida');
logger.info('   3. Verificar que use IngestionDashboard para gestión');