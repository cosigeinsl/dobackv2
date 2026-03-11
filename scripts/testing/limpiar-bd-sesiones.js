/**
 * 🧹 LIMPIAR BASE DE DATOS - SESIONES Y MEDICIONES
 * 
 * Elimina todas las sesiones y mediciones para empezar limpio
 */

const { PrismaClient } = require('@prisma/client');
const { logger } = require('../utils/logger');
const prisma = new PrismaClient();

async function limpiarBD() {
    logger.info('🧹 LIMPIANDO BASE DE DATOS\n');
    logger.info('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n');

    try {
        // Contar antes de eliminar
        const countBefore = {
            sessions: await prisma.session.count({}),
            stability: await prisma.stabilityMeasurement.count({}),
            gps: await prisma.gpsMeasurement.count({}),
            rotativo: await prisma.rotativoMeasurement.count({})
        };

        logger.info('📊 ANTES DE LIMPIAR:\n');
        logger.info(`   • Sesiones: ${countBefore.sessions}`);
        logger.info(`   • Mediciones ESTABILIDAD: ${countBefore.stability}`);
        logger.info(`   • Mediciones GPS: ${countBefore.gps}`);
        logger.info(`   • Mediciones ROTATIVO: ${countBefore.rotativo}\n`);

        if (countBefore.sessions === 0) {
            logger.info('✅ La base de datos ya está limpia\n');
            return;
        }

        logger.info('🗑️  ELIMINANDO DATOS...\n');

        // Orden correcto para respetar foreign keys
        logger.info('   1️⃣  Eliminando mediciones ESTABILIDAD...');
        const deletedStability = await prisma.stabilityMeasurement.deleteMany({});
        logger.info(`   ✅ ${deletedStability.count} eliminadas\n`);

        logger.info('   2️⃣  Eliminando mediciones GPS...');
        const deletedGPS = await prisma.gpsMeasurement.deleteMany({});
        logger.info(`   ✅ ${deletedGPS.count} eliminadas\n`);

        logger.info('   3️⃣  Eliminando mediciones ROTATIVO...');
        const deletedRotativo = await prisma.rotativoMeasurement.deleteMany({});
        logger.info(`   ✅ ${deletedRotativo.count} eliminadas\n`);

        logger.info('   4️⃣  Eliminando sesiones...');
        const deletedSessions = await prisma.session.deleteMany({});
        logger.info(`   ✅ ${deletedSessions.count} eliminadas\n`);

        // Verificar que todo se eliminó
        const countAfter = {
            sessions: await prisma.session.count({}),
            stability: await prisma.stabilityMeasurement.count({}),
            gps: await prisma.gpsMeasurement.count({}),
            rotativo: await prisma.rotativoMeasurement.count({})
        };

        logger.info('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
        logger.info('✅ LIMPIEZA COMPLETADA');
        logger.info('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n');

        logger.info('📊 DESPUÉS DE LIMPIAR:\n');
        logger.info(`   • Sesiones: ${countAfter.sessions}`);
        logger.info(`   • Mediciones ESTABILIDAD: ${countAfter.stability}`);
        logger.info(`   • Mediciones GPS: ${countAfter.gps}`);
        logger.info(`   • Mediciones ROTATIVO: ${countAfter.rotativo}\n`);

        if (countAfter.sessions === 0 && countAfter.stability === 0 && 
            countAfter.gps === 0 && countAfter.rotativo === 0) {
            logger.info('🎉 Base de datos limpia exitosamente\n');
        } else {
            logger.info('⚠️  Algunos datos no se eliminaron correctamente\n');
        }

    } catch (error) {
        logger.error('\n❌ ERROR LIMPIANDO BD:', error.message);
        process.exit(1);
    } finally {
        await prisma.$disconnect();
    }
}

limpiarBD();

