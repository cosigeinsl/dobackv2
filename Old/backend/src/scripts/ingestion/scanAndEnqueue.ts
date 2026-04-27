/**
 * Script de Escaneo y Encolado de Archivos
 * 
 * Escanea carpetas configuradas y crea IngestionJob para archivos nuevos.
 * Este script se ejecuta desde los cron jobs en horarios nocturnos.
 * 
 * @version 1.0
 * @date 2025-01-15
 */

import { ingestionService } from '../../services/IngestionService';
import { logger } from '../../utils/logger';

/**
 * Ejecutar escaneo y encolado
 */
async function main() {
    try {
        logger.info('🔍 Iniciando escaneo de archivos para ingesta automática');

        const result = await ingestionService.scanAndEnqueue();

        logger.info('✅ Escaneo completado', {
            filesDetected: result.filesDetected,
            jobsCreated: result.jobsCreated,
            errors: result.errors.length
        });

        if (result.errors.length > 0) {
            logger.warn('⚠️ Errores durante el escaneo', {
                errors: result.errors
            });
        }

        process.exit(0);
    } catch (error: unknown) {
        logger.error('❌ Error fatal en escaneo', error);
        process.exit(1);
    }
}

// Ejecutar si se llama directamente
if (require.main === module) {
    main();
}

export { main as scanAndEnqueue };

