/**
 * 🔧 SCRIPT DE CORRECCIÓN DE VIOLACIONES
 * 
 * Corrige violaciones con violationType='moderado' a 'moderada'
 * 
 * Uso:
 *   npx tsx src/scripts/corregir-violaciones-moderado.ts [organizationId]
 */

import { prisma } from '../lib/prisma';
import { logger } from '../utils/logger';

async function corregirViolacionesModerado(organizationId?: string) {
    logger.info('🔧 Iniciando corrección de violaciones con violationType="moderado"...');

    try {
        const whereClause: Record<string, unknown> = {
            violationType: 'moderado'
        };
        
        if (organizationId) {
            whereClause.organizationId = organizationId;
            logger.info(`📋 Filtrando por organización: ${organizationId}`);
        }

        // Contar violaciones a corregir
        const count = await prisma.speedViolation.count({
            where: whereClause
        });

        logger.info(`📊 Encontradas ${count} violaciones con violationType="moderado"`);

        if (count === 0) {
            logger.info('✅ No hay violaciones para corregir');
            return;
        }

        // Corregir violaciones
        const result = await prisma.speedViolation.updateMany({
            where: whereClause,
            data: {
                violationType: 'moderada'
            }
        });

        logger.info(`✅ ${result.count} violaciones corregidas de "moderado" a "moderada"`);

        // Verificar corrección
        const countAfter = await prisma.speedViolation.count({
            where: whereClause
        });

        if (countAfter === 0) {
            logger.info('✅ Todas las violaciones fueron corregidas exitosamente');
        } else {
            logger.warn(`⚠️ Aún quedan ${countAfter} violaciones con "moderado"`);
        }

    } catch (error: unknown) {
        logger.error('❌ Error corrigiendo violaciones:', error);
        throw error;
    } finally {
        await prisma.$disconnect();
    }
}

// Ejecutar script
const organizationId = process.argv[2];

if (organizationId && organizationId !== '--help' && organizationId !== '-h') {
    corregirViolacionesModerado(organizationId)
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
🔧 SCRIPT DE CORRECCIÓN DE VIOLACIONES

Uso:
  npx tsx src/scripts/corregir-violaciones-moderado.ts [organizationId]

Parámetros:
  organizationId  (opcional) ID de la organización. Si no se proporciona, 
                  corrige para todas las organizaciones.

Ejemplos:
  # Corregir para todas las organizaciones
  npx tsx src/scripts/corregir-violaciones-moderado.ts

  # Corregir para una organización específica
  npx tsx src/scripts/corregir-violaciones-moderado.ts a5dfb0b4-c608-4a9e-b47b-d57a2e4d8c26
    `);
    process.exit(0);
} else {
    corregirViolacionesModerado()
        .then(() => {
            logger.info('✅ Script completado exitosamente');
            process.exit(0);
        })
        .catch((error) => {
            logger.error('❌ Script falló:', error);
            process.exit(1);
        });
}


