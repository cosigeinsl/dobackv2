/**
 * 🧪 SCRIPT DE PRUEBA DE CONSULTAS DE GEOCERCAS
 * 
 * Prueba las consultas exactas que se usan en el código para identificar
 * qué geocerca o qué valores causan el error de parsing
 */

import { PrismaClient } from '@prisma/client';

const { logger } = require('../utils/logger');
const prisma = new PrismaClient();

async function probarConsultas() {
    logger.info('\n🧪 PROBANDO CONSULTAS DE GEOCERCAS');
    logger.info('═══════════════════════════════════════════════════════════════\n');

    try {
        // Obtener todas las geocercas habilitadas
        const geofences = await prisma.geofence.findMany({
            where: { enabled: true },
            select: {
                id: true,
                name: true,
                type: true,
                organizationId: true,
                geometry: true,
                geometryCenter: true,
                geometryRadius: true
            }
        });

        logger.info(`📊 Geocercas habilitadas: ${geofences.length}\n`);

        // Puntos de prueba (simulando violaciones de velocidad)
        const puntosPrueba = [
            { lon: -3.8767, lat: 40.4942 },
            { lon: -3.8000, lat: 40.5000 },
            { lon: -3.9000, lat: 40.4000 }
        ];

        for (const geofence of geofences) {
            logger.info(`\n🔍 Probando geocerca: ${geofence.name} (${geofence.type})`);
            logger.info(`   ID: ${geofence.id}`);
            logger.info(`   Organización: ${geofence.organizationId}`);

            // Probar cada punto
            for (const punto of puntosPrueba) {
                logger.info(`\n   📍 Probando punto (${punto.lat}, ${punto.lon}):`);

                if (geofence.type === 'CIRCLE') {
                    try {
                        const result = await prisma.$queryRaw<Array<{ count: bigint }>>`
                            SELECT COUNT(*)::bigint as count
                            FROM "Geofence"
                            WHERE id = ${geofence.id}
                              AND "organizationId" = ${geofence.organizationId}
                              AND enabled = true
                              AND type = 'CIRCLE'
                              AND "geometryCenter" IS NOT NULL 
                              AND "geometryRadius" IS NOT NULL
                              AND ("geometryCenter"->>'lng') IS NOT NULL
                              AND ("geometryCenter"->>'lat') IS NOT NULL
                              AND (("geometryCenter"->>'lng')::text)::float IS NOT NULL
                              AND (("geometryCenter"->>'lat')::text)::float IS NOT NULL
                              AND ("geometryRadius"::float)::int > 0
                              AND ST_DWithin(
                                  ST_SetSRID(ST_MakePoint(${punto.lon}::float, ${punto.lat}::float), 4326)::geography,
                                  ST_SetSRID(ST_MakePoint(
                                      (("geometryCenter"->>'lng')::text)::float,
                                      (("geometryCenter"->>'lat')::text)::float
                                  ), 4326)::geography,
                                  ("geometryRadius"::float)::int
                              )
                        `;
                        logger.info(`     ✅ CIRCLE OK: ${result[0]?.count || 0} coincidencias`);
                    } catch (error: any) {
                        logger.info(`     ❌ ERROR en CIRCLE: ${error.message}`);
                        if (error.message.includes('parse error') || error.message.includes('invalid geometry')) {
                            logger.info(`     ⚠️  PROBLEMA CRÍTICO DETECTADO`);
                        }
                    }
                }

                if (geofence.type === 'POLYGON') {
                    // Probar con geometry_postgis primero
                    try {
                        const postgisResult = await prisma.$queryRaw<Array<{ count: bigint }>>`
                            SELECT COUNT(*)::bigint as count
                            FROM "Geofence"
                            WHERE id = ${geofence.id}
                              AND "organizationId" = ${geofence.organizationId}
                              AND enabled = true
                              AND type = 'POLYGON'
                              AND geometry_postgis IS NOT NULL
                              AND ST_Within(
                                  ST_SetSRID(ST_MakePoint(${punto.lon}::float, ${punto.lat}::float), 4326),
                                  geometry_postgis
                              )
                        `;
                        logger.info(`     ✅ POLYGON (geometry_postgis) OK: ${postgisResult[0]?.count || 0} coincidencias`);
                    } catch (error: any) {
                        logger.info(`     ❌ ERROR en POLYGON (geometry_postgis): ${error.message}`);
                        if (error.message.includes('parse error') || error.message.includes('invalid geometry')) {
                            logger.info(`     ⚠️  PROBLEMA CRÍTICO DETECTADO`);
                        }
                    }

                    // Probar con geometry JSON (fallback)
                    if (geofence.geometry) {
                        try {
                            const geometryText = typeof geofence.geometry === 'string' 
                                ? geofence.geometry 
                                : JSON.stringify(geofence.geometry);
                            
                            const jsonResult = await prisma.$queryRaw<Array<{ count: bigint }>>`
                                SELECT COUNT(*)::bigint as count
                                FROM "Geofence"
                                WHERE id = ${geofence.id}
                                  AND "organizationId" = ${geofence.organizationId}
                                  AND enabled = true
                                  AND type = 'POLYGON'
                                  AND geometry IS NOT NULL 
                                  AND geometry::text != 'null' 
                                  AND geometry::text != ''
                                  AND jsonb_typeof(geometry) = 'object'
                                  AND ST_IsValid(ST_SetSRID(ST_GeomFromGeoJSON(geometry::text), 4326))
                                  AND ST_Within(
                                      ST_SetSRID(ST_MakePoint(${punto.lon}::float, ${punto.lat}::float), 4326),
                                      ST_SetSRID(ST_GeomFromGeoJSON(geometry::text), 4326)
                                  )
                            `;
                            logger.info(`     ✅ POLYGON (geometry JSON) OK: ${jsonResult[0]?.count || 0} coincidencias`);
                        } catch (error: any) {
                            logger.info(`     ❌ ERROR en POLYGON (geometry JSON): ${error.message}`);
                            if (error.message.includes('parse error') || error.message.includes('invalid geometry')) {
                                logger.info(`     ⚠️  PROBLEMA CRÍTICO DETECTADO - Esta es la causa del error`);
                                
                                // Mostrar detalles del geometry
                                const geom = typeof geofence.geometry === 'string' 
                                    ? JSON.parse(geofence.geometry) 
                                    : geofence.geometry;
                                logger.info(`     📋 Geometry tipo: ${geom.type}`);
                                logger.info(`     📋 Geometry preview: ${JSON.stringify(geom).substring(0, 200)}...`);
                            }
                        }
                    }
                }
            }
        }

        // Probar consulta combinada (como en el código real)
        logger.info(`\n\n🔍 Probando consulta combinada (CIRCLE + POLYGON):`);
        for (const punto of puntosPrueba) {
            logger.info(`\n   📍 Punto (${punto.lat}, ${punto.lon}):`);
            try {
                const combinedResult = await prisma.$queryRaw<Array<{ count: bigint }>>`
                    SELECT COUNT(*)::bigint as count
                    FROM "Geofence"
                    WHERE "organizationId" = ${geofences[0]?.organizationId || ''}
                      AND enabled = true
                      AND (
                        (type = 'CIRCLE' AND "geometryCenter" IS NOT NULL AND "geometryRadius" IS NOT NULL
                         AND ST_DWithin(
                             ST_SetSRID(ST_MakePoint(${punto.lon}::float, ${punto.lat}::float), 4326)::geography,
                             ST_SetSRID(ST_MakePoint(
                                 (("geometryCenter"->>'lng')::text)::float,
                                 (("geometryCenter"->>'lat')::text)::float
                             ), 4326)::geography,
                             ("geometryRadius"::float)::int
                         ))
                        OR
                        (type = 'POLYGON' AND geometry IS NOT NULL 
                         AND geometry::text != 'null' 
                         AND geometry::text != ''
                         AND jsonb_typeof(geometry) = 'object'
                         AND ST_Within(
                             ST_SetSRID(ST_MakePoint(${punto.lon}::float, ${punto.lat}::float), 4326),
                             ST_SetSRID(ST_GeomFromGeoJSON(geometry::text), 4326)
                         ))
                      )
                `;
                logger.info(`     ✅ Consulta combinada OK: ${combinedResult[0]?.count || 0} coincidencias`);
            } catch (error: any) {
                logger.info(`     ❌ ERROR en consulta combinada: ${error.message}`);
                if (error.message.includes('parse error') || error.message.includes('invalid geometry')) {
                    logger.info(`     ⚠️  PROBLEMA CRÍTICO DETECTADO - Esta es la consulta que falla`);
                    logger.info(`     📋 Mensaje completo: ${error.message}`);
                }
            }
        }

        logger.info('\n═══════════════════════════════════════════════════════════════\n');

    } catch (error: any) {
        logger.error('❌ Error en pruebas:', error);
    } finally {
        await prisma.$disconnect();
    }
}

probarConsultas()
    .then(() => {
        logger.info('✅ Pruebas completadas');
        process.exit(0);
    })
    .catch((error) => {
        logger.error('❌ Error fatal:', error);
        process.exit(1);
    });
