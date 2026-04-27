/**
 * Script de prueba para ingesta automática
 * Ejecuta escaneo y procesamiento de archivos
 */

import { ingestionService } from '../../services/IngestionService';
import { createLogger } from '../../utils/logger';

const logger = createLogger('TestIngestion');

async function testIngestion() {
    try {

        logger.info('🔍 Paso 1: Ejecutando escaneo de archivos...');
        const scanResult = await ingestionService.scanAndEnqueue();
        
        logger.info('📊 Resultado del escaneo:', {
            filesDetected: scanResult.filesDetected,
            jobsCreated: scanResult.jobsCreated,
            errors: scanResult.errors.length
        });

        if (scanResult.errors.length > 0) {
            logger.warn('⚠️ Errores en escaneo:', scanResult.errors);
        }

        if (scanResult.jobsCreated === 0) {
            logger.warn('⚠️ No se crearon nuevos jobs. Puede que todos los archivos ya estén procesados.');
            return;
        }

        logger.info('⚙️ Paso 2: Procesando jobs pendientes...');
        const processResult = await ingestionService.processPendingJobs(30); // Procesar hasta 30 jobs

        logger.info('📊 Resultado del procesamiento:', {
            jobsProcessed: processResult.jobsProcessed,
            jobsCompleted: processResult.jobsCompleted,
            jobsFailed: processResult.jobsFailed,
            sessionsCreated: processResult.sessionIds.length,
            errors: processResult.errors.length
        });

        if (processResult.sessionIds.length > 0) {
            logger.info('✅ Sesiones creadas:', processResult.sessionIds);
        }

        if (processResult.errors.length > 0) {
            logger.warn('⚠️ Errores en procesamiento:', processResult.errors);
        }

        logger.info('✅ Prueba completada');
    } catch (error: unknown) {
        logger.error('❌ Error en prueba de ingesta:', error);
        throw error;
    }
}

// Ejecutar
testIngestion()
    .then(() => {
        logger.info('✅ Script finalizado correctamente');
        process.exit(0);
    })
    .catch((error) => {
        logger.error('❌ Error fatal:', error);
        process.exit(1);
    });

