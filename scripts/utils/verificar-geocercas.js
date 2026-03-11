/**
 * Verificar geocercas existentes en BD
 */

const { PrismaClient } = require('@prisma/client');
const { logger } = require('./logger');
const prisma = new PrismaClient();

async function verificarGeocercas() {
    logger.info('\n🗺️  VERIFICANDO GEOCERCAS EXISTENTES\n');
    
    try {
        const zones = await prisma.zone.findMany({
            select: {
                id: true,
                name: true,
                type: true,
                geometry: true,
                organizationId: true,
                createdAt: true
            }
        });

        logger.info(`📊 Total de geocercas: ${zones.length}\n`);

        if (zones.length === 0) {
            logger.info('⚠️  NO HAY GEOCERCAS CREADAS\n');
            return;
        }

        // Agrupar por tipo
        const porTipo = {};
        zones.forEach(z => {
            if (!porTipo[z.type]) porTipo[z.type] = [];
            porTipo[z.type].push(z);
        });

        for (const [tipo, lista] of Object.entries(porTipo)) {
            logger.info(`\n📍 TIPO: ${tipo} (${lista.length})\n`);
            
            lista.forEach(z => {
                logger.info(`   🏷️  ${z.name}`);
                logger.info(`       ID: ${z.id}`);
                
                if (z.geometry) {
                    try {
                        const geom = typeof z.geometry === 'string' 
                            ? JSON.parse(z.geometry) 
                            : z.geometry;
                        
                        if (geom.type === 'circle' && geom.center) {
                            logger.info(`       Centro: ${geom.center.lat}, ${geom.center.lng || geom.center.lon}`);
                            logger.info(`       Radio: ${geom.radius}m`);
                        } else if (geom.type === 'polygon' && geom.coordinates) {
                            logger.info(`       Polígono con ${geom.coordinates.length} puntos`);
                        }
                    } catch (e) {
                        logger.info(`       Geometría: ${JSON.stringify(z.geometry).substring(0, 50)}...`);
                    }
                }
                
                logger.info(`       Creada: ${z.createdAt.toISOString().split('T')[0]}\n`);
            });
        }

        // Verificar parques específicamente
        const parques = zones.filter(z => z.type === 'PARK' || z.type === 'park' || z.name.toLowerCase().includes('parque'));
        
        if (parques.length > 0) {
            logger.info(`\n✅ PARQUES DETECTADOS: ${parques.length}`);
            logger.info('   Sistema puede usar geocercas para detectar estados\n');
        } else {
            logger.info(`\n⚠️  NO HAY PARQUES DE BOMBEROS DEFINIDOS`);
            logger.info('   Estados 1 (En Parque) no se validarán geográficamente\n');
        }

    } catch (error) {
        logger.error('❌ Error:', error.message);
    } finally {
        await prisma.$disconnect();
    }
}

verificarGeocercas();
