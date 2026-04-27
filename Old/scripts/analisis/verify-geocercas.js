/**
 * VERIFICACIÓN DE EXACTITUD DE GEOCERCAS
 * Verifica parques, zonas y cálculos de distancia
 */

const { PrismaClient } = require('@prisma/client');
const { logger } = require('../utils/logger');
const prisma = new PrismaClient();

// Función Haversine para verificar cálculos
function haversineDistance(lat1, lon1, lat2, lon2) {
    const R = 6371000; // Radio Tierra en metros
    const dLat = (lat2 - lat1) * Math.PI / 180;
    const dLon = (lon2 - lon1) * Math.PI / 180;
    const a = 
        Math.sin(dLat / 2) * Math.sin(dLat / 2) +
        Math.cos(lat1 * Math.PI / 180) * 
        Math.cos(lat2 * Math.PI / 180) *
        Math.sin(dLon / 2) * Math.sin(dLon / 2);
    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
    return R * c; // Metros
}

async function verifyGeocercas() {
    logger.info('═══════════════════════════════════════════════════════════════');
    logger.info('🗺️  VERIFICACIÓN DE GEOCERCAS');
    logger.info('═══════════════════════════════════════════════════════════════\n');

    try {
        // 1. Listar todos los parques
        logger.info('🏢 PARQUES DE BOMBEROS:\n');
        
        const parks = await prisma.park.findMany({
            select: {
                id: true,
                name: true,
                geometry: true,
                organizationId: true
            }
        });

        logger.info(`  Total parques: ${parks.length}\n`);

        parks.forEach((park, idx) => {
            logger.info(`  ${idx + 1}. ${park.name}`);
            logger.info(`     ID: ${park.id.substring(0, 13)}...`);
            
            const geom = typeof park.geometry === 'string' ? 
                JSON.parse(park.geometry) : park.geometry;
            
            logger.info(`     Tipo geometría: ${geom.type}`);
            
            if (geom.type === 'Polygon') {
                const coords = geom.coordinates[0];
                logger.info(`     Polígono con ${coords.length} vértices`);
                logger.info(`     Primer vértice: [${coords[0][1]}, ${coords[0][0]}]`);
                
                // Calcular centro aproximado
                const lats = coords.map(c => c[1]);
                const lons = coords.map(c => c[0]);
                const centerLat = lats.reduce((a,b) => a+b, 0) / lats.length;
                const centerLon = lons.reduce((a,b) => a+b, 0) / lons.length;
                logger.info(`     Centro aproximado: [${centerLat.toFixed(6)}, ${centerLon.toFixed(6)}]`);
                
            } else if (geom.type === 'Circle' || geom.type === 'circle') {
                const center = Array.isArray(geom.center) ?
                    { lat: geom.center[0], lon: geom.center[1] } :
                    { lat: geom.center.lat, lon: geom.center.lng };
                logger.info(`     Centro: [${center.lat}, ${center.lon}]`);
                logger.info(`     Radio: ${geom.radius || 'No definido'} metros`);
            }
            
            logger.info('');
        });

        // 2. Listar zonas (talleres, etc.)
        logger.info('🔧 ZONAS (Talleres, etc.):\n');
        
        const zones = await prisma.zone.findMany({
            select: {
                id: true,
                name: true,
                type: true,
                geometry: true
            }
        });

        logger.info(`  Total zonas: ${zones.length}\n`);

        const zonesByType = {};
        zones.forEach(z => {
            if (!zonesByType[z.type]) zonesByType[z.type] = [];
            zonesByType[z.type].push(z);
        });

        Object.entries(zonesByType).forEach(([type, zonesOfType]) => {
            logger.info(`  ${type}: ${zonesOfType.length} zonas`);
            zonesOfType.forEach(z => {
                logger.info(`    - ${z.name}`);
            });
        });

        // 3. Prueba de cálculo de distancia
        logger.info('\n📐 PRUEBA DE CÁLCULO DE DISTANCIAS:\n');

        // Tomar un punto GPS real
        const sampleGPS = await prisma.gpsMeasurement.findFirst({
            where: {
                latitude: { not: 0 },
                longitude: { not: 0 }
            },
            select: {
                latitude: true,
                longitude: true,
                timestamp: true
            }
        });

        if (sampleGPS && parks.length > 0) {
            logger.info(`  Punto GPS de prueba: [${sampleGPS.latitude}, ${sampleGPS.longitude}]`);
            logger.info(`  Timestamp: ${sampleGPS.timestamp.toISOString()}\n`);
            logger.info(`  DISTANCIAS A PARQUES:\n`);

            parks.forEach(park => {
                const geom = typeof park.geometry === 'string' ? 
                    JSON.parse(park.geometry) : park.geometry;
                
                let distance = null;

                if (geom.type === 'Polygon') {
                    const coords = geom.coordinates[0];
                    const lats = coords.map(c => c[1]);
                    const lons = coords.map(c => c[0]);
                    const centerLat = lats.reduce((a,b) => a+b, 0) / lats.length;
                    const centerLon = lons.reduce((a,b) => a+b, 0) / lons.length;
                    
                    distance = haversineDistance(
                        sampleGPS.latitude, sampleGPS.longitude,
                        centerLat, centerLon
                    );
                } else if (geom.type === 'Circle' || geom.type === 'circle') {
                    const center = Array.isArray(geom.center) ?
                        { lat: geom.center[0], lon: geom.center[1] } :
                        { lat: geom.center.lat, lon: geom.center.lng };
                    
                    distance = haversineDistance(
                        sampleGPS.latitude, sampleGPS.longitude,
                        center.lat, center.lon
                    );
                }

                if (distance !== null) {
                    const km = (distance / 1000).toFixed(2);
                    const inRange = distance <= 100; // 100 metros
                    logger.info(`    ${park.name}: ${km} km ${inRange ? '✅ DENTRO' : ''}`);
                }
            });
        }

        logger.info('\n═══════════════════════════════════════════════════════════════');
        logger.info('✅ VERIFICACIÓN DE GEOCERCAS COMPLETADA');
        logger.info('═══════════════════════════════════════════════════════════════\n');

    } catch (error) {
        logger.error('❌ Error:', error.message);
    } finally {
        await prisma.$disconnect();
    }
}

verifyGeocercas();

