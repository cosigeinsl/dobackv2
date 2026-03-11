const fetch = require('node-fetch');
const { logger } = require('./utils/logger');

async function checkSystemStatus() {
    try {
        logger.info('🔍 Verificando estado del sistema automático...');
        
        // Verificar que el servidor backend está corriendo
        try {
            const response = await fetch('http://localhost:3001/test');
            const data = await response.json();
            
            if (data.success) {
                logger.info('✅ Servidor backend funcionando correctamente');
            } else {
                logger.info('❌ Servidor backend no responde correctamente');
                return;
            }
        } catch (error) {
            logger.info('❌ No se puede conectar al servidor backend:', error.message);
            logger.info('💡 Asegúrate de que el servidor backend esté ejecutándose en el puerto 3001');
            return;
        }
        
        // Verificar estado del servicio automático
        try {
            const response = await fetch('http://localhost:3001/api/automatic-upload/status');
            const data = await response.json();
            
            if (data.success) {
                logger.info('📊 Estado del servicio automático:', data.status);
                logger.info('📈 Estadísticas:', {
                    sesionesProcesadas: data.stats.sessionsProcessed,
                    archivosProcesados: data.stats.filesProcessed,
                    errores: data.stats.errors,
                    ultimaActividad: data.stats.lastActivity
                });
            } else {
                logger.info('❌ Error obteniendo estado del servicio automático');
            }
        } catch (error) {
            logger.warn('⚠️ No se puede obtener el estado del servicio automático:', error.message);
            logger.info('💡 El servicio puede no estar iniciado o no estar configurado correctamente');
        }
        
        // Verificar archivos pendientes
        try {
            const response = await fetch('http://localhost:3001/api/automatic-upload/pending-files');
            const data = await response.json();
            
            if (data.success) {
                logger.info(`📋 Archivos pendientes: ${data.pendingFiles}`);
            } else {
                logger.info('❌ Error obteniendo archivos pendientes');
            }
        } catch (error) {
            logger.warn('⚠️ No se puede obtener archivos pendientes:', error.message);
        }
        
        // Verificar archivos con errores
        try {
            const response = await fetch('http://localhost:3001/api/automatic-upload/error-files');
            const data = await response.json();
            
            if (data.success) {
                logger.info(`❌ Archivos con errores: ${data.errorFiles}`);
            } else {
                logger.info('❌ Error obteniendo archivos con errores');
            }
        } catch (error) {
            logger.warn('⚠️ No se puede obtener archivos con errores:', error.message);
        }
        
        logger.info('✅ Verificación completada');
        
    } catch (error) {
        logger.error('💥 Error en la verificación:', error);
    }
}

// Ejecutar la verificación
checkSystemStatus().catch((err) => logger.error(err));