/**
 * ✅ PLASMA: Script de Inicialización de Lente por Defecto
 * 
 * Crea el lente por defecto con los valores actuales del sistema
 * si no existe ya uno.
 * 
 * Ejecutar después de migraciones:
 * npx ts-node backend/src/scripts/initialize-default-lens.ts
 */

import { prisma } from '../lib/prisma';
import { createLens } from '../services/LensService';
import { createLogger } from '../utils/logger';

const logger = createLogger('InitializeDefaultLens');

async function main() {
    try {
        logger.info('🔍 Verificando si existe lente por defecto...');
        
        // Verificar si ya existe un lente por defecto global
        const existingLens = await prisma.lens.findFirst({
            where: {
                organizationId: null,
                isDefault: true,
                isActive: true
            }
        });
        
        if (existingLens) {
            logger.info(`✅ Lente por defecto ya existe: ${existingLens.name} v${existingLens.version} (ID: ${existingLens.id})`);
            return;
        }
        
        logger.info('📝 Creando lente por defecto con valores actuales del sistema...');
        
        const defaultLens = await createLens({
            name: 'STABILITY_LENS_V1',
            version: '1.0',
            description: 'Lente por defecto con umbrales actuales del sistema DobackSoft',
            config: {
                thresholds: {
                    event: 0.50,    // SI < 0.50 para detectar evento
                    grave: 0.20,   // SI < 0.20 para severidad GRAVE
                    moderada: 0.35, // 0.20 ≤ SI < 0.35 para severidad MODERADA
                    leve: 0.50      // 0.35 ≤ SI < 0.50 para severidad LEVE
                },
                rules: {
                    episodeGapMs: 700,      // Cerrar episodio si SI ≥ 0.50 durante 700ms
                    maxEpisodeMs: 30000,    // Máximo 30s de duración de episodio
                    minSamples: 3           // Mínimo 3 muestras (~300ms) para evento válido (evita micro-dips/ruido)
                },
                metadata: {
                    description: 'Lente por defecto con valores actuales del sistema',
                    author: 'PLASMA',
                    version: '1.0',
                    createdAt: new Date().toISOString()
                }
            },
            organizationId: undefined, // Global (null)
            isDefault: true
        });
        
        logger.info(`✅ Lente por defecto creado exitosamente:`, {
            id: defaultLens.id,
            name: defaultLens.name,
            version: defaultLens.version,
            isDefault: defaultLens.isDefault
        });
        
    } catch (error: unknown) {
        logger.error(`❌ Error inicializando lente por defecto: ${error instanceof Error ? error.message : String(error)}`, {
            error: error instanceof Error ? error.stack : undefined
        });
        process.exit(1);
    } finally {
        await prisma.$disconnect();
    }
}

main();
