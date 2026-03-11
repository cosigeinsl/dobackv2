/**
 * Verificar si las geocercas de parques tienen coordenadas válidas
 */

const { PrismaClient } = require('@prisma/client');
const { logger } = require('./logger');
const prisma = new PrismaClient();

async function verificarCoordenadasParques() {
    logger.info('\n🗺️  VERIFICACIÓN DE GEOCERCAS DE PARQUES\n');
    
    try {
        const parques = await prisma.zone.findMany({
            where: {
                type: 'PARK'
            },
            select: {
                id: true,
                name: true,
                geometry: true
            }
        });

        logger.info(`📊 Parques encontrados: ${parques.length}\n`);

        if (parques.length === 0) {
            logger.info('❌ NO HAY PARQUES DE BOMBEROS DEFINIDOS');
            logger.info('\n⚠️  SIN GEOCERCAS NO SE PUEDEN CALCULAR:');
            logger.info('   - Tiempo en parque');
            logger.info('   - Tiempo fuera de parque');
            logger.info('   - Detección de salidas/regresos');
            logger.info('   - Clave 2 y Clave 5\n');
            return;
        }

        for (const parque of parques) {
            logger.info(`📍 ${parque.name}`);
            logger.info(`   ID: ${parque.id}`);
            
            try {
                const geom = typeof parque.geometry === 'string' 
                    ? JSON.parse(parque.geometry) 
                    : parque.geometry;
                
                logger.info(`   Tipo: ${geom.type || 'NO DEFINIDO'}`);
                
                if (geom.type === 'circle') {
                    logger.info(`   Centro: ${geom.center?.lat}, ${geom.center?.lng || geom.center?.lon}`);
                    logger.info(`   Radio: ${geom.radius}m`);
                    
                    if (!geom.center || !geom.center.lat || (!geom.center.lng && !geom.center.lon) || !geom.radius) {
                        logger.info(`   ❌ GEOCERCA INCOMPLETA - Faltan coordenadas`);
                    } else {
                        logger.info(`   ✅ Geocerca válida y utilizable`);
                        
                        // Enlace a Google Maps
                        const lat = geom.center.lat;
                        const lng = geom.center.lng || geom.center.lon;
                        logger.info(`   🗺️  Google Maps: https://www.google.com/maps?q=${lat},${lng}`);
                    }
                } else if (geom.type === 'polygon') {
                    logger.info(`   Vértices: ${geom.coordinates?.length || 0}`);
                    
                    if (!geom.coordinates || geom.coordinates.length < 3) {
                        logger.info(`   ❌ POLÍGONO INVÁLIDO - Mínimo 3 vértices`);
                    } else {
                        logger.info(`   ✅ Polígono válido`);
                        
                        // Mostrar primeros 3 vértices
                        logger.info(`   Vértices:`);
                        geom.coordinates.slice(0, 3).forEach((v, i) => {
                            logger.info(`      ${i + 1}: ${v.lat}, ${v.lng || v.lon}`);
                        });
                        if (geom.coordinates.length > 3) {
                            logger.info(`      ... y ${geom.coordinates.length - 3} más`);
                        }
                    }
                } else {
                    logger.info(`   ❌ TIPO DESCONOCIDO: ${geom.type}`);
                }
                
            } catch (error) {
                logger.info(`   ❌ ERROR parseando geometry: ${error.message}`);
            }
            
            logger.info();
        }

        // Resumen
        logger.info('═══════════════════════════════════════════════════════════\n');
        logger.info('📋 RESUMEN:\n');
        
        const validas = parques.filter(p => {
            try {
                const geom = typeof p.geometry === 'string' ? JSON.parse(p.geometry) : p.geometry;
                if (geom.type === 'circle') {
                    return geom.center && geom.center.lat && (geom.center.lng || geom.center.lon) && geom.radius;
                } else if (geom.type === 'polygon') {
                    return geom.coordinates && geom.coordinates.length >= 3;
                }
                return false;
            } catch {
                return false;
            }
        });

        logger.info(`   Total parques: ${parques.length}`);
        logger.info(`   Geocercas válidas: ${validas.length}`);
        logger.info(`   Geocercas inválidas: ${parques.length - validas.length}`);
        
        if (validas.length > 0) {
            logger.info(`\n   ✅ Sistema puede detectar salidas/regresos de parques`);
            logger.info(`   ✅ Se pueden calcular Clave 2 y Clave 5 correctamente\n`);
        } else {
            logger.info(`\n   ❌ NO SE PUEDE USAR LÓGICA DE BOMBEROS SIN GEOCERCAS VÁLIDAS`);
            logger.info(`   ⚠️  Necesitas configurar las geocercas de los parques\n`);
        }

    } catch (error) {
        logger.error('❌ Error:', error.message);
    } finally {
        await prisma.$disconnect();
    }
}

verificarCoordenadasParques();

