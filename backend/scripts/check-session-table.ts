const { logger } = require('./utils/logger');

/**
 * Script para verificar la estructura real de la tabla Session en PostgreSQL
 */

import { prisma } from '../src/lib/prisma';

async function checkSessionTable() {
    try {
        logger.info('🔍 Verificando estructura de la tabla Session...\n');
        
        // Conectar a Prisma
        await prisma.$connect();
        
        // Consultar estructura real de la tabla usando SQL directo
        const columns = await prisma.$queryRaw<Array<{
            column_name: string;
            data_type: string;
            is_nullable: string;
        }>>`
            SELECT 
                column_name, 
                data_type, 
                is_nullable
            FROM information_schema.columns 
            WHERE table_name = 'Session' 
            AND table_schema = 'public'
            ORDER BY ordinal_position;
        `;
        
        logger.info('📊 Columnas encontradas en la tabla Session:');
        logger.info('='.repeat(60));
        columns.forEach(col => {
            logger.info(`  ${col.column_name.padEnd(30)} ${col.data_type.padEnd(20)} ${col.is_nullable}`);
        });
        
        // Verificar específicamente si existe la columna "existe"
        const existeColumn = columns.find(col => col.column_name.toLowerCase() === 'existe');
        if (existeColumn) {
            logger.info('\n⚠️  ADVERTENCIA: Se encontró la columna "existe" en la base de datos');
            logger.info('   Esta columna NO está en el schema de Prisma y debe eliminarse');
        } else {
            logger.info('\n✅ No se encontró la columna "existe" en la base de datos');
        }
        
        // Verificar que todas las columnas del schema existen
        const schemaColumns = [
            'id', 'vehicleId', 'userId', 'endTime', 'startTime', 'createdAt',
            'sequence', 'sessionNumber', 'status', 'updatedAt', 'type',
            'weatherConditions', 'organizationId', 'parkId', 'zoneId', 'source',
            'parser_version', 'processing_version', 'matched_distance', 'matched_duration',
            'matched_geometry', 'matched_confidence'
        ];
        
        logger.info('\n🔍 Verificando columnas del schema...');
        const missingColumns: string[] = [];
        schemaColumns.forEach(colName => {
            const found = columns.find(col => col.column_name === colName);
            if (!found) {
                missingColumns.push(colName);
            }
        });
        
        if (missingColumns.length > 0) {
            logger.info(`\n⚠️  Columnas del schema que NO existen en la BD: ${missingColumns.join(', ')}`);
        } else {
            logger.info('\n✅ Todas las columnas del schema existen en la base de datos');
        }
        
        // Intentar una consulta simple
        logger.info('\n🧪 Probando consulta simple...');
        try {
            const testSession = await prisma.session.findFirst({
                take: 1,
                select: { id: true, vehicleId: true, createdAt: true }
            });
            logger.info('✅ Consulta exitosa');
            if (testSession) {
                logger.info(`   Sesión de prueba: ${testSession.id}`);
            }
        } catch (error: any) {
            logger.info(`❌ Error en consulta: ${error.message}`);
            if (error.message?.includes('existe')) {
                logger.info('\n🔧 SOLUCIÓN:');
                logger.info('   1. Regenerar Prisma Client: npx prisma generate');
                logger.info('   2. Si persiste, verificar migraciones pendientes');
                logger.info('   3. Verificar que no haya columnas extra en la BD');
            }
        }
        
    } catch (error: any) {
        logger.error('❌ Error:', error.message);
        logger.error(error);
    } finally {
        await prisma.$disconnect();
    }
}

checkSessionTable();
