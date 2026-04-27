require('dotenv').config({ path: require('path').join(__dirname, '../.env') });
const { logger } = require('./scripts/utils/logger');

/**
 * Verificar estructura de tabla OperationalKey en PostgreSQL
 */

const { Pool } = require('pg');

async function checkTable() {
    const pool = new Pool({
        connectionString: process.env.DATABASE_URL || 'postgresql://postgres@localhost:5432/dobacksoft'
    });
    
    try {
        // Verificar si la tabla existe
        const tableExists = await pool.query(`
            SELECT EXISTS (
                SELECT FROM information_schema.tables 
                WHERE table_name = 'OperationalKey'
            );
        `);
        
        logger.info('\n📊 Verificando tabla OperationalKey\n');
        logger.info(`Tabla existe: ${tableExists.rows[0].exists}`);
        
        if (tableExists.rows[0].exists) {
            // Obtener columnas
            const columns = await pool.query(`
                SELECT column_name, data_type 
                FROM information_schema.columns
                WHERE table_name = 'OperationalKey'
                ORDER BY ordinal_position;
            `);
            
            logger.info('\n📋 Columnas de la tabla:\n');
            columns.rows.forEach(col => {
                logger.info(`  ${col.column_name}: ${col.data_type}`);
            });
            
            // Buscar si existe columna "existe"
            const existeCol = columns.rows.find(c => c.column_name === 'existe');
            logger.info(`\n🔍 Columna "existe": ${existeCol ? '✅ SÍ existe' : '❌ NO existe'}`);
        }
        
    } catch (error) {
        logger.error('❌ Error:', error.message);
    } finally {
        await pool.end();
    }
}

checkTable();

