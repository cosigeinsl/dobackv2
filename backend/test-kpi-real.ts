/**
 * TEST REAL DE kpiCalculator
 * Verifica que devuelve quality y por_tipo
 */

import { PrismaClient } from '@prisma/client';
import { kpiCalculator } from './src/services/kpiCalculator';
import { createLogger } from './src/utils/logger';

const prisma = new PrismaClient();
const logger = createLogger('TestKPICalculator');

async function testKPICalculator() {
    logger.info('\n' + '='.repeat(80));
    logger.info('🧪 TEST DIRECTO DE kpiCalculator');
    logger.info('='.repeat(80) + '\n');

    try {
        // Obtener organizationId real
        const session = await prisma.session.findFirst({
            select: { id: true, organizationId: true, vehicleId: true, startTime: true }
        });

        if (!session) {
            logger.info('❌ No hay sesiones en la BD');
            return;
        }

        logger.info(`📍 Sesión de prueba:`);
        logger.info(`   ID: ${session.id}`);
        logger.info(`   OrganizationId: ${session.organizationId}`);
        logger.info(`   VehícleId: ${session.vehicleId}`);
        logger.info(`   Fecha: ${session.startTime.toISOString().split('T')[0]}\n`);

        logger.info('⏳ Llamando a kpiCalculator.calcularKPIsCompletos()...\n');

        const startTime = Date.now();
        const result = await kpiCalculator.calcularKPIsCompletos({
            organizationId: session.organizationId
        });
        const duration = Date.now() - startTime;

        logger.info(`✅ Ejecutado en ${duration}ms\n`);

        logger.info('─'.repeat(80));
        logger.info('📊 RESULTADO:\n');

        // States
        logger.info(`✅ states:`);
        logger.info(`   total_time: ${result.states?.total_time_formatted || 'undefined'}`);
        if (result.states?.states) {
            result.states.states.forEach((s: any) => {
                logger.info(`   Clave ${s.key} (${s.name}): ${s.duration_formatted}`);
            });
        }

        // Activity
        logger.info(`\n✅ activity:`);
        logger.info(`   km_total: ${result.activity?.km_total || 'undefined'}`);
        logger.info(`   driving_hours: ${result.activity?.driving_hours_formatted || 'undefined'}`);
        logger.info(`   rotativo_on: ${result.activity?.rotativo_on_formatted || 'undefined'} (${result.activity?.rotativo_on_percentage || 0}%)`);

        // Stability
        logger.info(`\n✅ stability:`);
        logger.info(`   total_incidents: ${result.stability?.total_incidents || 'undefined'}`);
        logger.info(`   critical: ${result.stability?.critical || 0}`);
        logger.info(`   moderate: ${result.stability?.moderate || 0}`);
        logger.info(`   light: ${result.stability?.light || 0}`);
        logger.info(`   por_tipo: ${result.stability?.por_tipo ? 'EXISTE ✅' : 'undefined ❌'}`);

        if (result.stability?.por_tipo) {
            logger.info(`\n   📊 Eventos por tipo:`);
            Object.entries(result.stability.por_tipo).forEach(([tipo, count]) => {
                logger.info(`      ${tipo}: ${count}`);
            });
        }

        // Quality (ÍNDICE SI)
        logger.info(`\n${result.quality ? '✅' : '❌'} quality: ${result.quality ? 'EXISTE' : 'undefined'}`);

        if (result.quality) {
            logger.info(`   indice_promedio: ${result.quality.indice_promedio}`);
            logger.info(`   calificacion: ${result.quality.calificacion}`);
            logger.info(`   estrellas: ${result.quality.estrellas}`);
            logger.info(`   total_muestras: ${result.quality.total_muestras}`);
        } else {
            logger.info(`   ⚠️  PROBLEMA: quality no se está calculando`);
        }

        // Metadata
        logger.info(`\n✅ metadata:`);
        logger.info(`   sesiones_analizadas: ${result.metadata?.sesiones_analizadas || 'undefined'}`);
        logger.info(`   cobertura_gps: ${result.metadata?.cobertura_gps || 'undefined'}%`);

        logger.info('\n' + '='.repeat(80));
        logger.info('✅ TEST COMPLETADO');
        logger.info('='.repeat(80) + '\n');

    } catch (error: any) {
        logger.error('\n❌ ERROR:', error.message);
        logger.error('\nStack:', error.stack);
    } finally {
        await prisma.$disconnect();
    }
}

testKPICalculator().catch((err: any) => logger.error(err));

