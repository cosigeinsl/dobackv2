/**
 * 🔍 SCRIPT DE REVISIÓN DE GEOCERCAS EN BASE DE DATOS
 * 
 * Verifica todas las geocercas y identifica:
 * - Geocercas con geometrías inválidas
 * - Geocercas sin geometry_postgis
 * - Geocercas con geometry JSON mal formado
 * - Problemas de parsing que causan errores
 */

import { PrismaClient } from '@prisma/client';

const { logger } = require('../utils/logger');
const prisma = new PrismaClient();

interface GeofenceCheck {
    id: string;
    name: string;
    type: string;
    enabled: boolean;
    organizationId: string;
    hasGeometryPostgis: boolean;
    hasGeometryJson: boolean;
    geometryJsonValid: boolean;
    geometryPostgisValid: boolean;
    errors: string[];
}

async function revisarGeocercas() {
    logger.info('\n🔍 REVISIÓN DE GEOCERCAS EN BASE DE DATOS');
    logger.info('═══════════════════════════════════════════════════════════════\n');

    try {
        // Obtener todas las geocercas
        const geofences = await prisma.geofence.findMany({
            select: {
                id: true,
                name: true,
                type: true,
                enabled: true,
                organizationId: true,
                geometry: true,
                geometryCenter: true,
                geometryRadius: true
            }
        });

        logger.info(`📊 Total de geocercas encontradas: ${geofences.length}\n`);

        const resultados: GeofenceCheck[] = [];
        const problemas: GeofenceCheck[] = [];

        // Verificar cada geocerca
        for (const geofence of geofences) {
            const check: GeofenceCheck = {
                id: geofence.id,
                name: geofence.name || 'Sin nombre',
                type: geofence.type || 'UNKNOWN',
                enabled: geofence.enabled,
                organizationId: geofence.organizationId,
                hasGeometryPostgis: false,
                hasGeometryJson: false,
                geometryJsonValid: false,
                geometryPostgisValid: false,
                errors: []
            };

            // Verificar geometry_postgis
            try {
                const postgisCheck = await prisma.$queryRaw<Array<{ has_postgis: boolean; is_valid: boolean }>>`
                    SELECT 
                        geometry_postgis IS NOT NULL as has_postgis,
                        CASE 
                            WHEN geometry_postgis IS NOT NULL 
                            THEN ST_IsValid(geometry_postgis)
                            ELSE false
                        END as is_valid
                    FROM "Geofence"
                    WHERE id = ${geofence.id}
                `;

                if (postgisCheck[0]) {
                    check.hasGeometryPostgis = postgisCheck[0].has_postgis;
                    check.geometryPostgisValid = postgisCheck[0].is_valid;
                    
                    if (check.hasGeometryPostgis && !check.geometryPostgisValid) {
                        check.errors.push('geometry_postgis inválida');
                    }
                }
            } catch (error: any) {
                check.errors.push(`Error verificando geometry_postgis: ${error.message}`);
            }

            // Verificar geometry JSON
            if (geofence.geometry) {
                check.hasGeometryJson = true;
                
                try {
                    const geometryText = typeof geofence.geometry === 'string' 
                        ? geofence.geometry 
                        : JSON.stringify(geofence.geometry);
                    
                    if (geometryText === 'null' || geometryText === '' || geometryText === '{}') {
                        check.errors.push('geometry JSON es null o vacío');
                    } else {
                        // Intentar parsear JSON
                        const parsed = typeof geofence.geometry === 'string' 
                            ? JSON.parse(geofence.geometry) 
                            : geofence.geometry;
                        
                        if (parsed && typeof parsed === 'object') {
                            // Verificar que sea un GeoJSON válido
                            if (parsed.type && (parsed.type === 'Polygon' || parsed.type === 'MultiPolygon')) {
                                if (parsed.coordinates && Array.isArray(parsed.coordinates)) {
                                    check.geometryJsonValid = true;
                                } else {
                                    check.errors.push('geometry JSON no tiene coordinates válidas');
                                }
                            } else {
                                check.errors.push(`geometry JSON tiene tipo inválido: ${parsed.type || 'undefined'}`);
                            }
                        } else {
                            check.errors.push('geometry JSON no es un objeto válido');
                        }
                    }
                } catch (error: any) {
                    check.errors.push(`Error parseando geometry JSON: ${error.message}`);
                }
            } else {
                check.errors.push('No tiene geometry JSON');
            }

            // Verificar CIRCLE
            if (geofence.type === 'CIRCLE') {
                if (!geofence.geometryCenter) {
                    check.errors.push('CIRCLE sin geometryCenter');
                } else {
                    const center = typeof geofence.geometryCenter === 'string'
                        ? JSON.parse(geofence.geometryCenter)
                        : geofence.geometryCenter;
                    
                    if (!center.lat || (!center.lng && !center.lon)) {
                        check.errors.push('CIRCLE con geometryCenter incompleto');
                    }
                }
                
                if (!geofence.geometryRadius || geofence.geometryRadius <= 0) {
                    check.errors.push('CIRCLE sin geometryRadius válido');
                }
            }

            // Verificar si puede parsearse con PostGIS (igual que en el código real)
            if (geofence.type === 'POLYGON' && geofence.geometry) {
                try {
                    const geometryText = typeof geofence.geometry === 'string' 
                        ? geofence.geometry 
                        : JSON.stringify(geofence.geometry);
                    
                    if (geometryText !== 'null' && geometryText !== '' && geometryText !== '{}') {
                        // Probar la consulta EXACTA que se usa en el código real
                        const testPoint = { lon: -3.8767, lat: 40.4942 }; // Punto de prueba
                        
                        try {
                            // Primero verificar si geometry_postgis existe y funciona
                            if (check.hasGeometryPostgis) {
                                const postgisTest = await prisma.$queryRaw<Array<{ is_inside: boolean }>>`
                                    SELECT ST_Within(
                                        ST_SetSRID(ST_MakePoint(${testPoint.lon}::float, ${testPoint.lat}::float), 4326),
                                        geometry_postgis
                                    ) as is_inside
                                    FROM "Geofence"
                                    WHERE id = ${geofence.id}
                                `;
                                // Si funciona, está bien
                            }
                            
                            // Probar con geometry JSON (fallback)
                            const jsonTest = await prisma.$queryRaw<Array<{ is_valid: boolean }>>`
                                SELECT ST_IsValid(
                                    ST_SetSRID(ST_GeomFromGeoJSON(${geometryText}), 4326)
                                ) as is_valid
                            `;
                            
                            if (!jsonTest[0]?.is_valid) {
                                check.errors.push('geometry JSON no es válido para PostGIS');
                            }
                            
                            // Probar la consulta completa que se usa en violaciones de velocidad
                            const fullTest = await prisma.$queryRaw<Array<{ count: bigint }>>`
                                SELECT COUNT(*)::bigint as count
                                FROM "Geofence"
                                WHERE id = ${geofence.id}
                                  AND enabled = true
                                  AND type = 'POLYGON' 
                                  AND geometry IS NOT NULL 
                                  AND geometry::text != 'null' 
                                  AND geometry::text != ''
                                  AND jsonb_typeof(geometry) = 'object'
                                  AND ST_Within(
                                      ST_SetSRID(ST_MakePoint(${testPoint.lon}::float, ${testPoint.lat}::float), 4326),
                                      ST_SetSRID(ST_GeomFromGeoJSON(geometry::text), 4326)
                                  )
                            `;
                            
                        } catch (parseError: any) {
                            check.errors.push(`Error en consulta real de PostGIS: ${parseError.message}`);
                            if (parseError.message.includes('parse error') || parseError.message.includes('invalid geometry')) {
                                check.errors.push('⚠️ PROBLEMA CRÍTICO: Esta geocerca causa el error de parsing');
                            }
                        }
                    }
                } catch (error: any) {
                    check.errors.push(`Error parseando con PostGIS: ${error.message}`);
                }
            }

            resultados.push(check);
            
            if (check.errors.length > 0 || !check.geometryPostgisValid || !check.geometryJsonValid) {
                problemas.push(check);
            }
        }

        // Mostrar resumen
        logger.info('📋 RESUMEN:\n');
        logger.info(`   Total geocercas: ${resultados.length}`);
        logger.info(`   Geocercas válidas: ${resultados.length - problemas.length}`);
        logger.info(`   Geocercas con problemas: ${problemas.length}\n`);

        // Mostrar TODAS las geocercas con detalles
        logger.info('📋 DETALLES DE TODAS LAS GEOCERCAS:\n');
        resultados.forEach((check, idx) => {
            logger.info(`${idx + 1}. ${check.name} (ID: ${check.id})`);
            logger.info(`   Tipo: ${check.type}`);
            logger.info(`   Habilitada: ${check.enabled ? 'Sí' : 'No'}`);
            logger.info(`   Organización: ${check.organizationId}`);
            logger.info(`   geometry_postgis: ${check.hasGeometryPostgis ? 'Sí' : 'No'} ${check.geometryPostgisValid ? '(válida)' : '(inválida o ausente)'}`);
            logger.info(`   geometry JSON: ${check.hasGeometryJson ? 'Sí' : 'No'} ${check.geometryJsonValid ? '(válido)' : '(inválido o ausente)'}`);
            
            // Mostrar muestra de geometry JSON
            const geofence = geofences.find(g => g.id === check.id);
            if (geofence?.geometry) {
                try {
                    const geom = typeof geofence.geometry === 'string' 
                        ? JSON.parse(geofence.geometry) 
                        : geofence.geometry;
                    if (geom.type) {
                        logger.info(`   Geometry tipo: ${geom.type}`);
                        if (geom.coordinates && Array.isArray(geom.coordinates)) {
                            logger.info(`   Coordinates: ${geom.coordinates.length} anillo(s)`);
                            if (geom.coordinates[0] && Array.isArray(geom.coordinates[0])) {
                                logger.info(`   Primer anillo: ${geom.coordinates[0].length} puntos`);
                            }
                        }
                    }
                } catch (e) {
                    logger.info(`   ⚠️ No se pudo parsear geometry JSON`);
                }
            }
            
            if (check.errors.length > 0) {
                logger.info(`   Errores:`);
                check.errors.forEach(error => {
                    logger.info(`     - ${error}`);
                });
            } else {
                logger.info(`   ✅ Sin errores detectados`);
            }
            logger.info('');
        });

        // Mostrar geocercas con problemas
        if (problemas.length > 0) {
            logger.info('❌ GEOCERCAS CON PROBLEMAS:\n');
            problemas.forEach((check, idx) => {
                logger.info(`${idx + 1}. ${check.name} (ID: ${check.id.substring(0, 8)}...)`);
                logger.info(`   Tipo: ${check.type}`);
                logger.info(`   Habilitada: ${check.enabled ? 'Sí' : 'No'}`);
                logger.info(`   geometry_postgis: ${check.hasGeometryPostgis ? 'Sí' : 'No'} ${check.geometryPostgisValid ? '(válida)' : '(inválida o ausente)'}`);
                logger.info(`   geometry JSON: ${check.hasGeometryJson ? 'Sí' : 'No'} ${check.geometryJsonValid ? '(válido)' : '(inválido o ausente)'}`);
                logger.info(`   Errores:`);
                check.errors.forEach(error => {
                    logger.info(`     - ${error}`);
                });
                logger.info('');
            });

            logger.info('\n🔧 RECOMENDACIONES:\n');
            logger.info('   1. Revisar y corregir las geocercas con errores');
            logger.info('   2. Asegurar que todas las geocercas POLYGON tengan geometry_postgis válida');
            logger.info('   3. Eliminar o deshabilitar geocercas con geometrías irrecuperables');
            logger.info('   4. Regenerar geometry_postgis para geocercas que solo tienen geometry JSON\n');
        } else {
            logger.info('✅ Todas las geocercas están correctas\n');
        }

        // Mostrar estadísticas por tipo
        logger.info('📊 ESTADÍSTICAS POR TIPO:\n');
        const porTipo = resultados.reduce((acc, check) => {
            if (!acc[check.type]) {
                acc[check.type] = { total: 0, problemas: 0 };
            }
            acc[check.type].total++;
            if (check.errors.length > 0) {
                acc[check.type].problemas++;
            }
            return acc;
        }, {} as Record<string, { total: number; problemas: number }>);

        Object.entries(porTipo).forEach(([tipo, stats]) => {
            logger.info(`   ${tipo}: ${stats.total} total, ${stats.problemas} con problemas`);
        });

        logger.info('\n═══════════════════════════════════════════════════════════════\n');

    } catch (error: any) {
        logger.error('❌ Error revisando geocercas:', error);
    } finally {
        await prisma.$disconnect();
    }
}

// Ejecutar
revisarGeocercas()
    .then(() => {
        logger.info('✅ Revisión completada');
        process.exit(0);
    })
    .catch((error) => {
        logger.error('❌ Error fatal:', error);
        process.exit(1);
    });
