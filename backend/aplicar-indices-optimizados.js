/**
 * Aplicar índices optimizados a la BD
 */

const { PrismaClient } = require('@prisma/client');
const fs = require('fs');
const path = require('path');
const { logger } = require('./scripts/utils/logger');

const prisma = new PrismaClient();

async function aplicarIndices() {
    logger.info('\n🔧 APLICANDO ÍNDICES OPTIMIZADOS A LA BD\n');
    
    try {
        // Leer script SQL
        const sqlPath = path.join(__dirname, 'optimizar-indices-bd.sql');
        const sql = fs.readFileSync(sqlPath, 'utf8');
        
        // Separar comandos (cada CREATE INDEX)
        const comandos = sql
            .split(';')
            .map(cmd => cmd.trim())
            .filter(cmd => cmd.startsWith('CREATE INDEX'));
        
        logger.info(`📊 Total índices a crear: ${comandos.length}\n`);
        
        let creados = 0;
        let existentes = 0;
        
        for (const comando of comandos) {
            try {
                const nombreMatch = comando.match(/idx_\w+/);
                const nombreIndice = nombreMatch ? nombreMatch[0] : '?';
                
                await prisma.$executeRawUnsafe(comando);
                logger.info(`✅ Creado: ${nombreIndice}`);
                creados++;
            } catch (error) {
                if (error.message.includes('already exists')) {
                    const nombreMatch = comando.match(/idx_\w+/);
                    const nombreIndice = nombreMatch ? nombreMatch[0] : '?';
                    logger.info(`⚠️  Ya existe: ${nombreIndice}`);
                    existentes++;
                } else {
                    logger.info(`❌ Error: ${error.message.substring(0, 100)}`);
                }
            }
        }
        
        logger.info('\n' + '='.repeat(80));
        logger.info(`📊 RESUMEN:`);
        logger.info(`   Índices creados: ${creados}`);
        logger.info(`   Índices ya existentes: ${existentes}`);
        logger.info(`   Total: ${creados + existentes}/${comandos.length}`);
        logger.info('='.repeat(80));
        
        // Verificar índices creados
        logger.info('\n📊 VERIFICANDO ÍNDICES CREADOS:\n');
        
        const indices = await prisma.$queryRaw`
            SELECT 
                tablename,
                indexname,
                pg_size_pretty(pg_relation_size(indexname::text::regclass)) as size
            FROM pg_indexes
            WHERE 
                schemaname = 'public'
                AND indexname LIKE 'idx_%'
            ORDER BY tablename, indexname
        `;
        
        let tablaActual = '';
        indices.forEach(idx => {
            if (idx.tablename !== tablaActual) {
                logger.info(`\n📦 ${idx.tablename}:`);
                tablaActual = idx.tablename;
            }
            logger.info(`   - ${idx.indexname.padEnd(40)} (${idx.size})`);
        });
        
        logger.info('\n✅ ÍNDICES OPTIMIZADOS APLICADOS CORRECTAMENTE\n');
        
    } catch (error) {
        logger.error('❌ ERROR:', error.message);
    } finally {
        await prisma.$disconnect();
    }
}

aplicarIndices();

