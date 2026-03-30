/**
 * 🔍 SCRIPT DE VERIFICACIÓN DE VIOLACIONES MODERADAS
 * 
 * Verifica violaciones con exceso entre 10-20 km/h y su clasificación
 * 
 * Uso:
 *   npx tsx src/scripts/verificar-violaciones-moderadas.ts [organizationId]
 */

import { prisma } from '../lib/prisma';
import { logger } from '../utils/logger';

async function verificarViolacionesModeradas(organizationId?: string) {
    logger.info('🔍 Verificando violaciones moderadas...');

    try {
        const whereClause: { organizationId?: string } = {};

        if (organizationId) {
            whereClause.organizationId = organizationId;
            logger.info(`📋 Filtrando por organización: ${organizationId}`);
        }

        // Obtener todas las violaciones
        const allViolations = await prisma.speedViolation.findMany({
            where: whereClause,
            select: {
                id: true,
                excess: true,
                violationType: true,
                speed: true,
                speedLimit: true
            }
        });

        logger.info(`📊 Total de violaciones: ${allViolations.length}`);

        // Clasificar por exceso
        const graves = allViolations.filter(v => v.excess > 20);
        const moderadas = allViolations.filter(v => v.excess > 10 && v.excess <= 20);
        const leves = allViolations.filter(v => v.excess > 0 && v.excess <= 10);

        logger.info(`📊 Clasificación por exceso:`);
        logger.info(`   - Graves (>20 km/h): ${graves.length}`);
        logger.info(`   - Moderadas (10-20 km/h): ${moderadas.length}`);
        logger.info(`   - Leves (1-10 km/h): ${leves.length}`);

        // Verificar clasificación actual
        const gravesCorrectas = graves.filter(v => v.violationType === 'grave').length;
        const moderadasCorrectas = moderadas.filter(v => v.violationType === 'moderada').length;
        const levesCorrectas = leves.filter(v => v.violationType === 'leve').length;

        logger.info(`📊 Clasificación actual:`);
        logger.info(`   - Graves correctas: ${gravesCorrectas}/${graves.length}`);
        logger.info(`   - Moderadas correctas: ${moderadasCorrectas}/${moderadas.length}`);
        logger.info(`   - Leves correctas: ${levesCorrectas}/${leves.length}`);

        // Encontrar violaciones mal clasificadas
        const malClasificadas = allViolations.filter(v => {
            if (v.excess > 20 && v.violationType !== 'grave') return true;
            if (v.excess > 10 && v.excess <= 20 && v.violationType !== 'moderada') return true;
            if (v.excess > 0 && v.excess <= 10 && v.violationType !== 'leve') return true;
            return false;
        });

        if (malClasificadas.length > 0) {
            logger.warn(`⚠️ Encontradas ${malClasificadas.length} violaciones mal clasificadas:`);
            malClasificadas.slice(0, 10).forEach(v => {
                logger.warn(`   - ID: ${v.id}, Exceso: ${v.excess} km/h, Tipo actual: ${v.violationType}`);
            });
            if (malClasificadas.length > 10) {
                logger.warn(`   ... y ${malClasificadas.length - 10} más`);
            }
        } else {
            logger.info('✅ Todas las violaciones están correctamente clasificadas');
        }

        // Estadísticas de moderadas
        if (moderadas.length > 0) {
            logger.info(`📊 Estadísticas de violaciones moderadas:`);
            logger.info(`   - Total: ${moderadas.length}`);
            logger.info(`   - Correctamente clasificadas: ${moderadasCorrectas}`);
            logger.info(`   - Mal clasificadas: ${moderadas.length - moderadasCorrectas}`);
            logger.info(`   - Exceso promedio: ${(moderadas.reduce((sum, v) => sum + v.excess, 0) / moderadas.length).toFixed(2)} km/h`);
            logger.info(`   - Exceso mínimo: ${Math.min(...moderadas.map(v => v.excess))} km/h`);
            logger.info(`   - Exceso máximo: ${Math.max(...moderadas.map(v => v.excess))} km/h`);
        } else {
            logger.warn('⚠️ No se encontraron violaciones con exceso entre 10-20 km/h');
        }

    } catch (error: unknown) {
        logger.error('❌ Error verificando violaciones:', error);
        throw error;
    } finally {
        await prisma.$disconnect();
    }
}

// Ejecutar script
const organizationId = process.argv[2];

if (organizationId && organizationId !== '--help' && organizationId !== '-h') {
    verificarViolacionesModeradas(organizationId)
        .then(() => {
            logger.info('✅ Script completado exitosamente');
            process.exit(0);
        })
        .catch((error) => {
            logger.error('❌ Script falló:', error);
            process.exit(1);
        });
} else if (organizationId === '--help' || organizationId === '-h') {
    logger.info(`
🔍 SCRIPT DE VERIFICACIÓN DE VIOLACIONES MODERADAS

Uso:
  npx tsx src/scripts/verificar-violaciones-moderadas.ts [organizationId]

Parámetros:
  organizationId  (opcional) ID de la organización. Si no se proporciona, 
                  verifica para todas las organizaciones.
    `);
    process.exit(0);
} else {
    verificarViolacionesModeradas()
        .then(() => {
            logger.info('✅ Script completado exitosamente');
            process.exit(0);
        })
        .catch((error) => {
            logger.error('❌ Script falló:', error);
            process.exit(1);
        });
}


