/**
 * Script para hacer que los campos lat/lon sean opcionales en stability_events
 * Corrige el error de NOT NULL constraint violation
 */

const { Pool } = require('pg');
const fs = require('fs');
const path = require('path');
const { logger } = require('./logger');

// Leer la configuración de la base de datos desde .env
require('dotenv').config({ path: path.join(__dirname, '../../.env') });

async function fixStabilityEventsCoords() {
    const pool = new Pool({
        connectionString: process.env.DATABASE_URL
    });

    try {
        logger.info('🔧 Conectando a la base de datos...');
        
        // Leer el SQL de migración
        const sqlPath = path.join(__dirname, '../../database/fix_stability_events_nullable_coords.sql');
        const sql = fs.readFileSync(sqlPath, 'utf-8');
        
        logger.info('📝 Ejecutando migración para hacer lat/lon opcionales...');
        await pool.query(sql);
        
        logger.info('✅ Migración completada exitosamente');
        logger.info('   - Campo lat ahora permite NULL');
        logger.info('   - Campo lon ahora permite NULL');
        
    } catch (error) {
        logger.error('❌ Error ejecutando la migración:', error.message);
        process.exit(1);
    } finally {
        await pool.end();
    }
}

fixStabilityEventsCoords();

