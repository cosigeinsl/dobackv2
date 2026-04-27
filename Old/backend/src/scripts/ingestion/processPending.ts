/**
 * Script de Procesamiento de Jobs Pendientes
 * 
 * Procesa IngestionJob con status PENDING.
 * Este script se ejecuta desde los cron jobs en horarios nocturnos.
 * 
 * @version 1.0
 * @date 2025-01-15
 */

import { ingestionService } from '../../services/IngestionService';
import { logger } from '../../utils/logger';

/**
 * Ejecutar procesamiento de jobs pendientes
 */
async function main(limit: number = 10) {
    try {
        logger.info(`🔄 Iniciando procesamiento de jobs pendientes (límite: ${limit})`);

        const result = await ingestionService.processPendingJobs(limit);

        logger.info('✅ Procesamiento completado', {
            jobsProcessed: result.jobsProcessed,
            jobsCompleted: result.jobsCompleted,
            jobsFailed: result.jobsFailed,
            sessionsCreated: result.sessionIds.length,
            errors: result.errors.length
        });

        if (result.errors.length > 0) {
            logger.warn('⚠️ Errores durante el procesamiento', {
                errors: result.errors
            });
        }

        process.exit(0);
    } catch (error: unknown) {
        logger.error('❌ Error fatal en procesamiento', error);
        process.exit(1);
    }
}

// Ejecutar si se llama directamente
if (require.main === module) {
    const limit = process.argv[2] ? parseInt(process.argv[2], 10) : 10;
    main(limit);
}

export { main as processPending };

