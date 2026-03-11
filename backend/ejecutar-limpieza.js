const { Pool } = require('pg');
const { logger } = require('./scripts/utils/logger');
const fs = require('fs');
const pool = new Pool({
    host: 'localhost',
    port: 5432,
    database: 'dobacksoft',
    user: 'postgres',
    password: 'cosigein'
});

async function limpiarTrigger() {
    try {
        logger.info('🔧 Eliminando trigger existente...');
        const sql = fs.readFileSync('./limpiar-trigger.sql', 'utf8');
        await pool.query(sql);
        logger.info('✅ Trigger eliminado correctamente\n');
    } catch (error) {
        logger.error('❌ Error:', error.message);
    } finally {
        await pool.end();
    }
}

limpiarTrigger();

