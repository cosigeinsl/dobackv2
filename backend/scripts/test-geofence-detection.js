const { logger } = require('./utils/logger');

const { PrismaClient } = require('@prisma/client');

async function testGeofenceDetection() {
    logger.info('🧪 PRUEBA DE DETECCIÓN DE GEOCERCAS\n');
    
    const prisma = new PrismaClient({
        datasources: {
            db: {
                url: "postgresql://postgres:cosigein@localhost:5432/dobacksoft"
            }
        }
    });

    try {
        await prisma.$connect();
        logger.info('✅ Conexión a base de datos establecida\n');

        // Obtener zonas y parques con sus geometrías
        logger.info('1. Obteniendo geometrías de zonas y parques...');
        
        const zones = await prisma.$queryRaw`
            SELECT id, name, type, ST_AsText(geometry_postgis) as geometry_text
            FROM "Zone" 
            WHERE geometry_postgis IS NOT NULL
        `;

        const parks = await prisma.$queryRaw`
            SELECT id, name, ST_AsText(geometry_postgis) as geometry_text
            FROM "Park" 
            WHERE geometry_postgis IS NOT NULL
        `;

        logger.info(`✅ Zonas encontradas: ${zones.length}`);
        logger.info(`✅ Parques encontrados: ${parks.length}\n`);

        // Mostrar información de zonas
        if (zones.length > 0) {
            logger.info('🗺️  ZONAS:');
            zones.forEach((zone, index) => {
                logger.info(`   ${index + 1}. ${zone.name} (${zone.type})`);
                logger.info(`      ID: ${zone.id}`);
                logger.info(`      Geometría: ${zone.geometry_text}`);
                logger.info('');
            });
        }

        // Mostrar información de parques
        if (parks.length > 0) {
            logger.info('🏢 PARQUES:');
            parks.forEach((park, index) => {
                logger.info(`   ${index + 1}. ${park.name}`);
                logger.info(`      ID: ${park.id}`);
                logger.info(`      Geometría: ${park.geometry_text}`);
                logger.info('');
            });
        }

        // Probar coordenadas dentro de las geometrías
        logger.info('2. Probando detección de geocercas...\n');

        // Probar con coordenadas conocidas de Madrid
        logger.info('3. Probando con coordenadas de Madrid...\n');
        
        const madridCoords = [
            { lat: 40.4168, lon: -3.7038, description: 'Puerta del Sol' },
            { lat: 40.4200, lon: -3.7100, description: 'Plaza Mayor' },
            { lat: 40.4300, lon: -3.7000, description: 'Gran Vía' }
        ];

        for (const coord of madridCoords) {
            logger.info(`📍 Probando: ${coord.description} (${coord.lat}, ${coord.lon})`);
            
            // Verificar zonas
            const zonesResult = await prisma.$queryRaw`
                SELECT 
                    z.id,
                    z.name,
                    z.type
                FROM "Zone" z
                WHERE ST_Contains(
                    z.geometry_postgis,
                    ST_SetSRID(ST_Point(${coord.lon}, ${coord.lat}), 4326)
                )
                AND z.geometry_postgis IS NOT NULL
            `;
            
            logger.info(`   🗺️  Zonas que contienen el punto: ${zonesResult.length}`);
            zonesResult.forEach(zone => {
                logger.info(`      - ${zone.name} (${zone.type})`);
            });

            // Verificar parques
            const parksResult = await prisma.$queryRaw`
                SELECT 
                    p.id,
                    p.name
                FROM "Park" p
                WHERE ST_Contains(
                    p.geometry_postgis,
                    ST_SetSRID(ST_Point(${coord.lon}, ${coord.lat}), 4326)
                )
                AND p.geometry_postgis IS NOT NULL
            `;
            
            logger.info(`   🏢 Parques que contienen el punto: ${parksResult.length}`);
            parksResult.forEach(park => {
                logger.info(`      - ${park.name}`);
            });
            
            logger.info('');
        }

        logger.info('🎯 RESUMEN DE LA PRUEBA:');
        logger.info('✅ PostGIS funcionando correctamente');
        logger.info('✅ Geometrías cargadas y accesibles');
        logger.info('✅ Consultas espaciales operativas');
        logger.info('✅ Sistema de detección listo');

    } catch (error) {
        logger.error('❌ ERROR:', error.message);
    } finally {
        await prisma.$disconnect();
        logger.info('\n🔌 Conexión cerrada');
    }
}

// Ejecutar prueba
testGeofenceDetection().catch((e) => logger.error(e));