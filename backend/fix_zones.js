const { PrismaClient } = require('@prisma/client');

const { logger } = require('./scripts/utils/logger');
const prisma = new PrismaClient();
async function fixZones() {
    try {
        logger.info('🔧 Corrigiendo zonas problemáticas...\n');
        
        // 1. Verificar zonas actuales
        const zones = await prisma.zone.findMany();
        logger.info(`📊 Zonas encontradas: ${zones.length}`);
        
        zones.forEach(zone => {
            logger.info(`  - ${zone.name || 'Sin nombre'} (${zone.type}) - ${zone.id}`);
        });
        
        // 2. Eliminar zonas problemáticas (sin nombre o con datos corruptos)
        const problematicZones = zones.filter(zone => 
            !zone.name || 
            zone.name.includes('GMT') || 
            zone.name.includes('2025') ||
            zone.geometry === null ||
            !zone.geometry.coordinates
        );
        
        if (problematicZones.length > 0) {
            logger.info(`\n🗑️ Eliminando ${problematicZones.length} zonas problemáticas...`);
            
            for (const zone of problematicZones) {
                logger.info(`  - Eliminando: ${zone.name || 'Sin nombre'} (${zone.id})`);
                await prisma.zone.delete({
                    where: { id: zone.id }
                });
            }
        }
        
        // 3. Verificar zonas restantes
        const remainingZones = await prisma.zone.findMany();
        logger.info(`\n✅ Zonas restantes: ${remainingZones.length}`);
        
        remainingZones.forEach(zone => {
            logger.info(`  - ${zone.name} (${zone.type}) - ${zone.organizationId}`);
        });
        
        // 4. Crear zonas de ejemplo si no hay suficientes
        if (remainingZones.length < 2) {
            logger.info('\n➕ Creando zonas de ejemplo...');
            
            const organizations = await prisma.organization.findMany();
            if (organizations.length > 0) {
                const org = organizations[0];
                
                // Parque de ejemplo
                await prisma.zone.create({
                    data: {
                        name: 'Parque Central',
                        type: 'parque',
                        organizationId: org.id,
                        geometry: {
                            type: 'Polygon',
                            coordinates: [[
                                [-3.7038, 40.4168], // Madrid centro
                                [-3.7038, 40.4268],
                                [-3.6938, 40.4268],
                                [-3.6938, 40.4168],
                                [-3.7038, 40.4168]
                            ]]
                        }
                    }
                });
                
                // Taller de ejemplo
                await prisma.zone.create({
                    data: {
                        name: 'Taller Principal',
                        type: 'taller',
                        organizationId: org.id,
                        geometry: {
                            type: 'Polygon',
                            coordinates: [[
                                [-3.7138, 40.4068],
                                [-3.7138, 40.4168],
                                [-3.7038, 40.4168],
                                [-3.7038, 40.4068],
                                [-3.7138, 40.4068]
                            ]]
                        }
                    }
                });
                
                logger.info('  ✅ Zonas de ejemplo creadas');
            }
        }
        
        // 5. Verificación final
        const finalZones = await prisma.zone.findMany();
        logger.info(`\n🎯 Verificación final: ${finalZones.length} zonas válidas`);
        
        finalZones.forEach(zone => {
            logger.info(`  - ${zone.name} (${zone.type}) - ${zone.organizationId}`);
        });
        
        logger.info('\n✅ Corrección de zonas completada');
        
    } catch (error) {
        logger.error('❌ Error:', error);
    } finally {
        await prisma.$disconnect();
    }
}

fixZones(); 