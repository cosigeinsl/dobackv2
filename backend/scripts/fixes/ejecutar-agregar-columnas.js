const { Pool } = require('pg');
require('dotenv').config({ path: require('path').join(__dirname, '../.env') });
const { logger } = require('./scripts/utils/logger');
const fs = require('fs');
const pool = new Pool({
    connectionString: process.env.DATABASE_URL || 'postgresql://postgres@localhost:5432/dobacksoft'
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

