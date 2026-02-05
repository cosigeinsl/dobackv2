/**
 * Script para buscar eventos de velocidad de un vehículo específico el 07/12/2025
 * Ejecutar con: npx ts-node scripts/analisis/buscar-eventos-velocidad-vehiculo-especifico.ts
 */

import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

async function buscarEventosVelocidadVehiculo() {
    try {
        // Vehículo del log: 57fb462e-129a-4d4b-b6d2-414deadc5ba6
        const vehicleId = '57fb462e-129a-4d4b-b6d2-414deadc5ba6';
        
        // Fecha: 07/12/2025 (formato: 2025-12-07)
        const fechaInicio = new Date('2025-12-07T00:00:00.000Z');
        const fechaFin = new Date('2025-12-08T00:00:00.000Z'); // Día siguiente para incluir todo el día

        console.log('🔍 Buscando eventos de velocidad del vehículo:', vehicleId);
        console.log('📅 Fecha:', fechaInicio.toISOString().split('T')[0]);

        // Buscar violaciones de velocidad
        const violaciones = await prisma.speedViolation.findMany({
            where: {
                vehicleId: vehicleId,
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

        console.log(`\n✅ Encontradas ${violaciones.length} violaciones de velocidad`);

        if (violaciones.length === 0) {
            // Buscar en todas las violaciones del día para ver qué vehículos tienen
            const todasViolaciones = await prisma.speedViolation.findMany({
                where: {
                    timestamp: {
                        gte: fechaInicio,
                        lt: fechaFin
                    }
                },
                select: {
                    vehicleId: true,
                    timestamp: true,
                    speed: true,
                    speedLimit: true,
                    violationType: true
                },
                orderBy: {
                    timestamp: 'asc'
                },
                take: 20
            });

            console.log(`\n📊 Total de violaciones del día (muestra de 20):`);
            const porVehiculo = todasViolaciones.reduce((acc, v) => {
                if (!acc[v.vehicleId]) {
                    acc[v.vehicleId] = [];
                }
                acc[v.vehicleId].push(v);
                return acc;
            }, {} as Record<string, typeof todasViolaciones>);

            Object.entries(porVehiculo).forEach(([vid, violations]) => {
                console.log(`\n  Vehículo ${vid}: ${violations.length} violaciones`);
            });

            // Buscar el vehículo en la tabla de vehículos
            const vehiculo = await prisma.vehicle.findUnique({
                where: { id: vehicleId },
                select: {
                    id: true,
                    name: true,
                    identifier: true,
                    organizationId: true
                }
            });

            if (vehiculo) {
                console.log(`\n✅ Vehículo encontrado:`, vehiculo);
            } else {
                console.log(`\n❌ Vehículo ${vehicleId} no encontrado en la base de datos`);
            }
        } else {
            // Mostrar detalles de las violaciones encontradas
            console.log('\n📋 VIOLACIONES ENCONTRADAS:');
            console.log('='.repeat(80));
            
            violaciones.forEach((v, idx) => {
                const vehicleName = v.Session?.Vehicle?.name || v.Session?.Vehicle?.identifier || v.vehicleId || 'Desconocido';
                console.log(`\n${idx + 1}. ${vehicleName}`);
                console.log(`   Hora: ${v.timestamp.toISOString()}`);
                console.log(`   Velocidad: ${v.speed.toFixed(1)} km/h | Límite: ${v.speedLimit} km/h | Exceso: ${(v.speed - v.speedLimit).toFixed(1)} km/h`);
                console.log(`   Tipo: ${v.violationType} | Rotativo: ${v.rotativoOn ? 'Sí' : 'No'} | En parque: ${v.inPark ? 'Sí' : 'No'}`);
                console.log(`   Coordenadas: ${v.lat?.toFixed(6) || 'N/A'}, ${v.lon?.toFixed(6) || 'N/A'}`);
            });

            // Estadísticas
            const graves = violaciones.filter(v => v.violationType === 'grave').length;
            const moderadas = violaciones.filter(v => v.violationType === 'moderada').length;
            const leves = violaciones.filter(v => v.violationType === 'leve').length;

            console.log('\n📈 ESTADÍSTICAS:');
            console.log(`Total: ${violaciones.length}`);
            console.log(`Graves: ${graves}, Moderadas: ${moderadas}, Leves: ${leves}`);
        }

        // También verificar si hay eventos de estabilidad con velocidad
        const eventosEstabilidad = await prisma.stability_events.findMany({
            where: {
                Session: {
                    vehicleId: vehicleId
                },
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
            take: 10
        });

        if (eventosEstabilidad.length > 0) {
            console.log(`\n✅ Encontrados ${eventosEstabilidad.length} eventos de estabilidad con velocidad (mostrando primeros 10):`);
            eventosEstabilidad.forEach((e, idx) => {
                const vehicleName = e.Session?.Vehicle?.name || e.Session?.Vehicle?.identifier || 'Desconocido';
                console.log(`\n${idx + 1}. ${vehicleName}`);
                console.log(`   Hora: ${e.timestamp.toISOString()}`);
                console.log(`   Velocidad: ${e.speed?.toFixed(1) || 'N/A'} km/h`);
                console.log(`   Tipo: ${e.type} | Severidad: ${e.severity}`);
            });
        }

        await prisma.$disconnect();
    } catch (error) {
        console.error('❌ Error:', error);
        await prisma.$disconnect();
        process.exit(1);
    }
}

// Ejecutar
buscarEventosVelocidadVehiculo();
