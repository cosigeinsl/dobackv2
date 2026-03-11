/**
 * Script para buscar todos los eventos de velocidad del día 07/12/2025
 * Ejecutar con: npx ts-node scripts/analisis/buscar-eventos-velocidad-07-12-25.ts
 */

import { PrismaClient } from '@prisma/client';
import * as path from 'path';

// Configurar Prisma
const { logger } = require('../utils/logger');
const prisma = new PrismaClient();

async function buscarEventosVelocidad() {
    try {
        // Fecha: 07/12/2025 (formato: 2025-12-07)
        const fechaInicio = new Date('2025-12-07T00:00:00.000Z');
        const fechaFin = new Date('2025-12-08T00:00:00.000Z'); // Día siguiente para incluir todo el día

        logger.info('🔍 Buscando eventos de velocidad del 07/12/2025', {
            fechaInicio: fechaInicio.toISOString(),
            fechaFin: fechaFin.toISOString()
        });

        // Buscar en la tabla speed_violations
        const violaciones = await prisma.speedViolation.findMany({
            where: {
                timestamp: {
                    gte: fechaInicio,
                    lt: fechaFin
                }
            },
            include: {
                Session: {
                    select: {
                        id: true,
                        vehicleId: true,
                        Vehicle: {
                            select: {
                                name: true,
                                identifier: true
                            }
                        }
                    }
                }
            },
            orderBy: {
                timestamp: 'asc'
            }
        });

        logger.info(`✅ Encontradas ${violaciones.length} violaciones de velocidad del 07/12/2025`);

        // Agrupar por vehículo
        const porVehiculo = violaciones.reduce((acc, v) => {
            const vehicleId = v.vehicleId || 'Desconocido';
            const vehicleName = v.Session?.Vehicle?.name || v.Session?.Vehicle?.identifier || vehicleId;
            if (!acc[vehicleName]) {
                acc[vehicleName] = [];
            }
            acc[vehicleName].push(v);
            return acc;
        }, {} as Record<string, typeof violaciones>);

        // Mostrar resumen
        logger.info('\n📊 RESUMEN DE VIOLACIONES DE VELOCIDAD - 07/12/2025');
        logger.info('='.repeat(80));
        logger.info(`Total de violaciones: ${violaciones.length}`);
        logger.info(`Vehículos involucrados: ${Object.keys(porVehiculo).length}`);
        logger.info('\n📋 Por vehículo:');
        Object.entries(porVehiculo).forEach(([vehicle, violations]) => {
            const graves = violations.filter(v => v.violationType === 'grave').length;
            const moderadas = violations.filter(v => v.violationType === 'moderada').length;
            const leves = violations.filter(v => v.violationType === 'leve').length;
            logger.info(`\n  🚒 ${vehicle}:`);
            logger.info(`     Total: ${violations.length}`);
            logger.info(`     Graves: ${graves}, Moderadas: ${moderadas}, Leves: ${leves}`);
        });

        // Mostrar primeras 10 violaciones como muestra
        logger.info('\n\n📋 PRIMERAS 10 VIOLACIONES (muestra):');
        logger.info('='.repeat(80));
        violaciones.slice(0, 10).forEach((v, idx) => {
            const vehicleName = v.Session?.Vehicle?.name || v.Session?.Vehicle?.identifier || v.vehicleId || 'Desconocido';
            logger.info(`\n${idx + 1}. ${vehicleName}`);
            logger.info(`   Hora: ${v.timestamp.toISOString()}`);
            logger.info(`   Velocidad: ${v.speed.toFixed(1)} km/h | Límite: ${v.speedLimit} km/h | Exceso: ${(v.speed - v.speedLimit).toFixed(1)} km/h`);
            logger.info(`   Tipo: ${v.violationType} | Rotativo: ${v.rotativoOn ? 'Sí' : 'No'} | En parque: ${v.inPark ? 'Sí' : 'No'}`);
            logger.info(`   Coordenadas: ${v.lat?.toFixed(6) || 'N/A'}, ${v.lon?.toFixed(6) || 'N/A'}`);
        });

        // Buscar también en stability_events que puedan tener información de velocidad
        logger.info('\n\n🔍 Buscando también eventos de estabilidad con velocidad del mismo día...');
        const eventosEstabilidad = await prisma.stability_events.findMany({
            where: {
                timestamp: {
                    gte: fechaInicio,
                    lt: fechaFin
                },
                speed: {
                    not: null,
                    gt: 0
                }
            },
            include: {
                Session: {
                    select: {
                        id: true,
                        vehicleId: true,
                        Vehicle: {
                            select: {
                                name: true,
                                identifier: true
                            }
                        }
                    }
                }
            },
            orderBy: {
                timestamp: 'asc'
            },
            take: 50 // Limitar a 50 para no sobrecargar
        });

        if (eventosEstabilidad.length > 0) {
            logger.info(`\n✅ Encontrados ${eventosEstabilidad.length} eventos de estabilidad con velocidad (mostrando primeros 10):`);
            eventosEstabilidad.slice(0, 10).forEach((e, idx) => {
                const vehicleName = e.Session?.Vehicle?.name || e.Session?.Vehicle?.identifier || e.Session?.vehicleId || 'Desconocido';
                logger.info(`\n${idx + 1}. ${vehicleName}`);
                logger.info(`   Hora: ${e.timestamp.toISOString()}`);
                logger.info(`   Velocidad: ${e.speed?.toFixed(1) || 'N/A'} km/h`);
                logger.info(`   Tipo: ${e.type} | Severidad: ${e.severity}`);
                logger.info(`   Coordenadas: ${e.lat?.toFixed(6) || 'N/A'}, ${e.lon?.toFixed(6) || 'N/A'}`);
            });
        }

        // Estadísticas finales
        logger.info('\n\n📈 ESTADÍSTICAS FINALES:');
        logger.info('='.repeat(80));
        const totalGraves = violaciones.filter(v => v.violationType === 'grave').length;
        const totalModeradas = violaciones.filter(v => v.violationType === 'moderada').length;
        const totalLeves = violaciones.filter(v => v.violationType === 'leve').length;
        const conRotativo = violaciones.filter(v => v.rotativoOn).length;
        const enParque = violaciones.filter(v => v.inPark).length;
        const velocidadPromedio = violaciones.length > 0 
            ? violaciones.reduce((sum, v) => sum + v.speed, 0) / violaciones.length 
            : 0;
        const excesoPromedio = violaciones.length > 0
            ? violaciones.reduce((sum, v) => sum + (v.speed - v.speedLimit), 0) / violaciones.length
            : 0;

        logger.info(`Total violaciones: ${violaciones.length}`);
        logger.info(`  - Graves: ${totalGraves} (${((totalGraves / violaciones.length) * 100).toFixed(1)}%)`);
        logger.info(`  - Moderadas: ${totalModeradas} (${((totalModeradas / violaciones.length) * 100).toFixed(1)}%)`);
        logger.info(`  - Leves: ${totalLeves} (${((totalLeves / violaciones.length) * 100).toFixed(1)}%)`);
        logger.info(`Con rotativo: ${conRotativo} (${((conRotativo / violaciones.length) * 100).toFixed(1)}%)`);
        logger.info(`En parque: ${enParque} (${((enParque / violaciones.length) * 100).toFixed(1)}%)`);
        logger.info(`Velocidad promedio: ${velocidadPromedio.toFixed(1)} km/h`);
        logger.info(`Exceso promedio: ${excesoPromedio.toFixed(1)} km/h`);

        await prisma.$disconnect();
    } catch (error) {
        logger.error('❌ Error buscando eventos de velocidad', error);
        await prisma.$disconnect();
        process.exit(1);
    }
}

// Ejecutar
buscarEventosVelocidad();
