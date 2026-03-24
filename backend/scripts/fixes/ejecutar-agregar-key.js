const { Pool } = require('pg');
const fs = require('fs');
require('dotenv').config({ path: require('path').join(__dirname, '../.env') });
const { logger } = require('./scripts/utils/logger');

const pool = new Pool({
    connectionString: process.env.DATABASE_URL || 'postgresql://postgres@localhost:5432/dobacksoft'
});

async function agregarColumnaKey() {
    try {
        logger.info('🔧 Agregando columna "key" a RotativoMeasurement...');
        const sql = fs.readFileSync('./agregar-columna-key-rotativo.sql', 'utf8');
        await pool.query(sql);
        logger.info('✅ Columna "key" agregada correctamente\n');
        
        // Verificar
        const result = await pool.query(`
            SELECT column_name, data_type 
            FROM information_schema.columns 
            WHERE table_name = 'RotativoMeasurement' 
            AND column_name = 'key';
        `);
        
        if (result.rows.length > 0) {
            logger.info('✅ Verificación exitosa:');
            logger.info(`   Columna: ${result.rows[0].column_name}`);
            logger.info(`   Tipo: ${result.rows[0].data_type}\n`);
        }
    } catch (error) {
        logger.error('❌ Error:', error.message);
    } finally {
        await pool.end();
    }
}

agregarColumnaKey();

