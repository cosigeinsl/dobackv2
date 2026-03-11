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

async function agregarColumnas() {
    try {
        logger.info('🔧 Agregando columnas faltantes a OperationalKey...');
        const sql = fs.readFileSync('./agregar-columnas-faltantes.sql', 'utf8');
        await pool.query(sql);
        logger.info('✅ Columnas agregadas correctamente\n');
    } catch (error) {
        logger.error('❌ Error:', error.message);
    } finally {
        await pool.end();
    }
}

agregarColumnas();

