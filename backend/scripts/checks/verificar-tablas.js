const { Pool } = require('pg');
require('dotenv').config({ path: require('path').join(__dirname, '../.env') });
const { logger } = require('./scripts/utils/logger');
const pool = new Pool({
    connectionString: process.env.DATABASE_URL || 'postgresql://postgres@localhost:5432/dobacksoft'
});

async function verificarTablas() {
    try {
        logger.info('🔍 Verificando tablas en BD...\n');
        
        const tables = await pool.query(`
            SELECT table_name 
            FROM information_schema.tables 
            WHERE table_schema = 'public' 
            AND table_name IN ('OperationalKey', 'DataQualityMetrics')
            ORDER BY table_name;
        `);
        
        logger.info('Tablas encontradas:');
        tables.rows.forEach(row => {
            logger.info(`  ✅ ${row.table_name}`);
        });
        
        if (tables.rows.length === 0) {
            logger.info('  ❌ Ninguna tabla encontrada');
        }
        
        logger.info('\n🔍 Verificando columnas de OperationalKey...\n');
        const cols = await pool.query(`
            SELECT column_name, data_type 
            FROM information_schema.columns 
            WHERE table_name = 'OperationalKey'
            ORDER BY ordinal_position;
        `);
        
        if (cols.rows.length > 0) {
            logger.info('Columnas:');
            cols.rows.forEach(row => {
                logger.info(`  - ${row.column_name}: ${row.data_type}`);
            });
        } else {
            logger.info('  ❌ Tabla OperationalKey no existe o no tiene columnas');
        }
        
    } catch (error) {
        logger.error('❌ Error:', error.message);
    } finally {
        await pool.end();
    }
}

verificarTablas();

