/**
 * Test: Generar segmentos para UNA sesión para debugging
 */

const { logger } = require('../utils/logger');

async function testSingleSession() {
    logger.info('🧪 Test de generación de segmentos para una sesión\n');

    const { PrismaClient } = require('@prisma/client');
    const prisma = new PrismaClient();

    try {
        // 1. Obtener una sesión con GPS y rotativo
        const session = await prisma.session.findFirst({
            where: {
                organizationId: 'a5dfb0b4-c608-4a9e-b47b-d57a2e4d8c26'
            },
            include: {
                GpsMeasurement: { take: 5 },
                RotativoMeasurement: { take: 5 }
            }
        });

        if (!session) {
            logger.info('❌ No se encontró sesión');
            return;
        }

        logger.info(`✅ Sesión encontrada: ${session.id}`);
        logger.info(`   GPS points: ${session.GpsMeasurement.length}`);
        logger.info(`   Rotativo points: ${session.RotativoMeasurement.length}\n`);

        // 2. Importar y ejecutar función
        logger.info('⚙️ Ejecutando calcularYGuardarSegmentos...\n');
        
        const keyCalc = require('../../backend/src/services/keyCalculatorBackup');
        const numSegmentos = await keyCalc.calcularYGuardarSegmentos(session.id);

        logger.info(`\n✅ Resultado: ${numSegmentos} segmentos generados`);

        // 3. Ver segmentos generados
        const segmentos = await prisma.$queryRaw`
            SELECT clave, "startTime", "endTime", "durationSeconds"
            FROM operational_state_segments
            WHERE "sessionId" = ${session.id}
            ORDER BY "startTime"
        `;

        logger.info(`\n📊 Segmentos generados:\n`);
        segmentos.forEach((s, i) => {
            const horas = (s.durationSeconds / 3600).toFixed(2);
            logger.info(`  ${i+1}. Clave ${s.clave}: ${horas}h (${s.startTime.toISOString().substring(11,19)} - ${s.endTime.toISOString().substring(11,19)})`);
        });

    } catch (error) {
        logger.error('\n❌ Error:', error.message);
        logger.error(error.stack);
    } finally {
        await prisma.$disconnect();
    }
}

testSingleSession();

