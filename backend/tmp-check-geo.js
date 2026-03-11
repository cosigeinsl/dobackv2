/**
 * 🔍 Script de diagnóstico de geocercas
 * 
 * Verifica geometría PostGIS, SRID y contención de puntos GPS
 * 
 * Uso: node backend/tmp-check-geo.js [geofenceId] [lat] [lon]
 * Ejemplo: node backend/tmp-check-geo.js 9874ad5a-beef-4294-8f3e-2bce62a3affd 40.52135 -3.88385
 */

const { PrismaClient } = require('@prisma/client');
const { logger } = require('./scripts/utils/logger');
const fs = require('fs');
const path = require('path');

// Cargar DATABASE_URL desde config.env
function loadDatabaseUrl() {
  const configPath = path.join(__dirname, 'config.env');
  if (fs.existsSync(configPath)) {
    const content = fs.readFileSync(configPath, 'utf-8');
    const match = content.match(/DATABASE_URL="?([^"\n]+)"?/);
    if (match) {
      return match[1];
    }
  }
  return process.env.DATABASE_URL || 'postgresql://postgres:cosigein@localhost:5432/dobacksoft';
}

const prisma = new PrismaClient({
  datasources: {
    db: {
      url: loadDatabaseUrl()
    }
  }
});

async function checkGeofence(geofenceId, pointLat, pointLon) {
  try {
    logger.info(`\n🔍 Verificando geocerca: ${geofenceId}`);
    logger.info(`📍 Punto de prueba: lat=${pointLat}, lon=${pointLon}\n`);

    // Conectar Prisma
    await prisma.$connect();
    logger.info('✅ Conectado a base de datos\n');

    // Consultar geocerca con ST_Contains
    const rows = await prisma.$queryRawUnsafe(`
      SELECT
        id,
        name,
        tag,
        ST_SRID(geometry_postgis) as srid,
        ST_AsText(geometry_postgis) as wkt_postgis,
        ST_AsGeoJSON(geometry_postgis) as geojson_postgis,
        geometry as geojson_raw,
        ST_Contains(geometry_postgis, ST_SetSRID(ST_MakePoint(${pointLon}, ${pointLat}), 4326)) as contains_postgis,
        ST_Contains(
          COALESCE(geometry_postgis, ST_SetSRID(ST_GeomFromGeoJSON(geometry::text), 4326)),
          ST_SetSRID(ST_MakePoint(${pointLon}, ${pointLat}), 4326)
        ) as contains_coalesce,
        ST_Distance(
          geometry_postgis,
          ST_SetSRID(ST_MakePoint(${pointLon}, ${pointLat}), 4326)
        ) * 111000 as distance_meters
      FROM "Geofence"
      WHERE id = '${geofenceId}';
    `);

    if (!rows || rows.length === 0) {
      logger.error(`❌ No se encontró geocerca con id: ${geofenceId}`);
      return;
    }

    const geo = rows[0];
    logger.info('📊 Resultados:');
    logger.info(`  ID: ${geo.id}`);
    logger.info(`  Nombre: ${geo.name}`);
    logger.info(`  Tag: ${geo.tag}`);
    logger.info(`  SRID: ${geo.srid}`);
    logger.info(`  Contiene punto (geometry_postgis): ${geo.contains_postgis}`);
    logger.info(`  Contiene punto (COALESCE): ${geo.contains_coalesce}`);
    logger.info(`  Distancia al punto: ${geo.distance_meters?.toFixed(2)} metros`);
    logger.info(`\n  WKT (primeros 200 chars): ${geo.wkt_postgis?.substring(0, 200)}...`);

    // Mostrar coordenadas del polígono (primeros puntos)
    if (geo.geojson_postgis) {
      const geojson = JSON.parse(geo.geojson_postgis);
      if (geojson.coordinates && geojson.coordinates[0] && geojson.coordinates[0][0]) {
        const firstRing = geojson.coordinates[0];
        logger.info(`\n  Primeros 3 puntos del polígono (GeoJSON):`);
        firstRing.slice(0, 3).forEach((pt, i) => {
          logger.info(`    [${i}]: [${pt[0]}, ${pt[1]}] (lon, lat)`);
        });
      }
    }

    // Probar pointInPolygonDebug con un punto conocido
    const testLat = 40.52135;
    const testLon = -3.88385;
    logger.info(`\n🧪 Probando pointInPolygonDebug con punto (${testLat}, ${testLon}):`);
    
    // Obtener polígono de la geocerca
    const geoPolygon = await prisma.$queryRawUnsafe(`
      SELECT ST_AsGeoJSON(geometry_postgis)::json as geojson
      FROM "Geofence"
      WHERE id = '${geofenceId}';
    `);
    
    if (geoPolygon && geoPolygon[0] && geoPolygon[0].geojson) {
      const geojson = geoPolygon[0].geojson;
      if (geojson.coordinates && geojson.coordinates[0] && geojson.coordinates[0][0]) {
        const ring = geojson.coordinates[0]; // Primer anillo [lon, lat]
        // Convertir a [lat, lon] como espera pointInPolygonDebug
        const polygonLatLon = ring.map(([lon, lat]) => [lat, lon]);
        
        // Implementar pointInPolygonDebug
        function pointInPolygonDebug(lat, lon, polygon) {
          if (!polygon || polygon.length < 3) return false;
          let inside = false;
          for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
            const lati = polygon[i][0], loni = polygon[i][1];
            const latj = polygon[j][0], lonj = polygon[j][1];
            const intersect = ((lati > lat) !== (latj > lat)) && (lon < (lonj - loni) * (lat - lati) / ((latj - lati) + 1e-12) + loni);
            if (intersect) inside = !inside;
          }
          return inside;
        }
        
        const result = pointInPolygonDebug(testLat, testLon, polygonLatLon);
        logger.info(`  - Resultado: ${result ? '✅ DENTRO' : '❌ FUERA'}`);
        logger.info(`  - Polígono tiene ${polygonLatLon.length} puntos`);
        logger.info(`  - Primeros 3 puntos: [${polygonLatLon[0][0]}, ${polygonLatLon[0][1]}], [${polygonLatLon[1][0]}, ${polygonLatLon[1][1]}], [${polygonLatLon[2][0]}, ${polygonLatLon[2][1]}]`);
      }
    }
    
    // Listar todas las geocercas de la organización para ver tags
    const orgId = 'a5dfb0b4-c608-4a9e-b47b-d57a2e4d8c26'; // DobackSoft
    const allGeofences = await prisma.$queryRawUnsafe(`
      SELECT id, name, tag, enabled, "organizationId"
      FROM "Geofence"
      WHERE "organizationId" = '${orgId}'
      ORDER BY tag, name;
    `);
    logger.info('\n📋 Todas las geocercas de la organización:');
    allGeofences.forEach((g) => {
      logger.info(`  - ${g.name}: tag="${g.tag}", enabled=${g.enabled}`);
    });

    // Probar con varios puntos del timeline si se proporciona un archivo de respuesta
    logger.info('\n💡 Para probar con puntos del timeline, usa:');
    logger.info('   node backend/tmp-check-geo.js <id> <lat> <lon>');

  } catch (error) {
    logger.error('❌ Error:', error.message);
    logger.error(error.stack);
  } finally {
    await prisma.$disconnect();
  }
}

// Ejecutar
const args = process.argv.slice(2);
const geofenceId = args[0] || '9874ad5a-beef-4294-8f3e-2bce62a3affd'; // Parque Las Rozas por defecto
const pointLat = parseFloat(args[1]) || 40.52135;
const pointLon = parseFloat(args[2]) || -3.88385;

checkGeofence(geofenceId, pointLat, pointLon)
  .then(() => process.exit(0))
  .catch((err) => {
    logger.error('Fatal error:', err);
    process.exit(1);
  });

