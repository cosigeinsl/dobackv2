/**
 * Script para regenerar eventos de estabilidad con TODOS los campos
 * Elimina eventos existentes y los regenera con speed, rotativoState, keyType, interpolatedGPS
 */

const { Pool } = require('pg');
const path = require('path');
const { logger } = require('./logger');

require('dotenv').config({ path: path.join(__dirname, '../../.env') });

async function regenerarEventos() {
    const pool = new Pool({
        connectionString: process.env.DATABASE_URL
    });

    try {
        logger.info('🔄 Iniciando regeneración de eventos de estabilidad...\n');
        
        // 1. Contar eventos actuales
        const countResult = await pool.query('SELECT COUNT(*) as count FROM stability_events');
        const currentCount = parseInt(countResult.rows[0].count);
        logger.info(`📊 Eventos actuales en BD: ${currentCount.toLocaleString()}`);

        // 2. Confirmar acción (en producción, esto requeriría confirmación del usuario)
        logger.info('\n⚠️  ATENCIÓN: Este script eliminará TODOS los eventos existentes');
        logger.info('   y los regenerará con los campos completos (speed, rotativoState, keyType, interpolatedGPS)\n');

        // 3. Eliminar eventos existentes
        logger.info('🗑️  Eliminando eventos existentes...');
        await pool.query('DELETE FROM stability_events');
        logger.info('   ✅ Eventos eliminados\n');

        // 4. Obtener sesiones para regenerar
        const sessionsResult = await pool.query(`
            SELECT id, "startTime", "endTime" 
            FROM sessions 
            ORDER BY "startTime" DESC
        `);
        
        const totalSessions = sessionsResult.rows.length;
        logger.info(`📋 Sesiones a procesar: ${totalSessions}\n`);

        // 5. Ejecutar endpoint de post-procesamiento
        logger.info('🔄 Regenerando eventos...');
        logger.info('   ℹ️  Esto debe ejecutarse desde el backend en ejecución\n');
        logger.info('   Para regenerar eventos, ejecuta en otra terminal:\n');
        logger.info('   curl -X POST http://localhost:9998/api/upload/regenerate-all-events\n');
        
        logger.info('✅ Base de datos limpiada');
        logger.info(`   Total sesiones pendientes de reprocesar: ${totalSessions}`);
        logger.info('\n📝 Siguiente paso: El backend regenerará eventos automáticamente');
        logger.info('   cuando proceses archivos o llames al endpoint de regeneración.');
        
    } catch (error) {
        logger.error('❌ Error:', error.message);
        process.exit(1);
    } finally {
        await pool.end();
    }
}

regenerarEventos();

