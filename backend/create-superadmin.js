const fetch = require('node-fetch');
const { logger } = require('./scripts/utils/logger');

async function createSuperAdmin() {
    try {
        logger.info('🚀 Creando usuario Super Admin...');
        
        const response = await fetch('http://localhost:9998/api/auth/create-superadmin', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json'
            }
        });

        const data = await response.json();
        
        if (data.success) {
            logger.info('✅ Éxito:', data.message);
            if (data.user) {
                logger.info('👤 Usuario:', data.user);
            }
            if (data.credentials) {
                logger.info('🔑 Credenciales:', data.credentials);
            }
        } else {
            logger.error('❌ Error:', data.message);
        }
        
    } catch (error) {
        logger.error('❌ Error de conexión:', error.message);
        logger.info('💡 Asegúrate de que el servidor backend esté corriendo en http://localhost:9998');
    }
}

createSuperAdmin(); 