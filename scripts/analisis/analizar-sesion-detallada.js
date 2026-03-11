/**
 * Analizar una sesión específica en detalle
 */

const { PrismaClient } = require('@prisma/client');
const { logger } = require('../utils/logger');
const prisma = new PrismaClient();

async function analizarSesion() {
    logger.info('\n🔍 ANÁLISIS DETALLADO DE SESIÓN\n');
    
    try {
        // Buscar sesión con más GPS
        const sesion = await prisma.session.findFirst({
            where: {
                GpsMeasurement: {
                    some: {}
                }
            },
            include: {
                GpsMeasurement: {
                    orderBy: { timestamp: 'asc' },
                    select: {
                        latitude: true,
                        longitude: true,
                        speed: true,
                        timestamp: true
                    }
                },
                Vehicle: {
                    select: {
                        name: true
                    }
                }
            },
            orderBy: {
                startTime: 'desc'
            }
        });

        if (!sesion) {
            logger.info('❌ No se encontró sesión\n');
            return;
        }

        const gpsData = sesion.GpsMeasurement;

        logger.info(`📍 SESIÓN: ${sesion.Vehicle.name}`);
        logger.info(`   Fecha: ${sesion.startTime.toISOString().split('T')[0]}`);
        logger.info(`   Inicio: ${sesion.startTime.toISOString().split('T')[1].substring(0,8)}`);
        logger.info(`   Fin: ${sesion.endTime ? sesion.endTime.toISOString().split('T')[1].substring(0,8) : 'N/A'}`);
        logger.info(`   Puntos GPS: ${gpsData.length}\n`);

        if (gpsData.length < 2) {
            logger.info('⚠️  Muy pocos puntos GPS\n');
            return;
        }

        // Analizar velocidades
        let tiempoParado = 0;
        let tiempoMovimiento = 0;
        let velocidades = [];

        logger.info('📊 ANÁLISIS DE VELOCIDADES:\n');

        for (let i = 0; i < gpsData.length - 1; i++) {
            const current = gpsData[i];
            const next = gpsData[i + 1];
            
            const timeDiff = (new Date(next.timestamp) - new Date(current.timestamp)) / 1000;
            velocidades.push(current.speed);

            if (current.speed < 5) {
                tiempoParado += timeDiff;
            } else {
                tiempoMovimiento += timeDiff;
            }
        }

        // Estadísticas
        const velPromedio = velocidades.reduce((a,b) => a+b, 0) / velocidades.length;
        const velMax = Math.max(...velocidades);
        const velMin = Math.min(...velocidades);

        logger.info(`   Velocidad Promedio: ${velPromedio.toFixed(1)} km/h`);
        logger.info(`   Velocidad Máxima: ${velMax.toFixed(1)} km/h`);
        logger.info(`   Velocidad Mínima: ${velMin.toFixed(1)} km/h\n`);

        logger.info(`   Tiempo en Movimiento (>5 km/h): ${Math.round(tiempoMovimiento/60)} minutos`);
        logger.info(`   Tiempo Parado (<5 km/h): ${Math.round(tiempoParado/60)} minutos\n`);

        // Primera y última coordenada
        const primera = gpsData[0];
        const ultima = gpsData[gpsData.length - 1];

        logger.info(`📍 COORDENADAS:\n`);
        logger.info(`   Primera: ${primera.latitude}, ${primera.longitude}`);
        logger.info(`   Última:  ${ultima.latitude}, ${ultima.longitude}\n`);

        // Distancia entre primera y última
        const R = 6371;
        const dLat = (ultima.latitude - primera.latitude) * Math.PI / 180;
        const dLon = (ultima.longitude - primera.longitude) * Math.PI / 180;
        const a = Math.sin(dLat/2) * Math.sin(dLat/2) +
                  Math.cos(primera.latitude * Math.PI / 180) * Math.cos(ultima.latitude * Math.PI / 180) *
                  Math.sin(dLon/2) * Math.sin(dLon/2);
        const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1-a));
        const distancia = R * c;

        logger.info(`   Distancia inicio-fin: ${(distancia * 1000).toFixed(0)} metros\n`);

        if (distancia < 0.2) {
            logger.info('✅ VUELVE AL PARQUE (ida y vuelta en misma sesión)\n');
            logger.info('   Estados inferidos:');
            logger.info(`   - Estado 2 (Ida): ${Math.round(tiempoMovimiento * 0.5 / 60)} min`);
            logger.info(`   - Estado 3 (Siniestro): ${Math.round(tiempoParado / 60)} min`);
            logger.info(`   - Estado 5 (Regreso): ${Math.round(tiempoMovimiento * 0.5 / 60)} min\n`);
        } else {
            logger.info('⚠️  NO VUELVE AL PARQUE (solo ida, otra sesión para vuelta)\n');
            logger.info('   Estados inferidos:');
            logger.info(`   - Estado 2 (Ida): ${Math.round(tiempoMovimiento / 60)} min`);
            logger.info(`   - Estado 3 (Siniestro): ${Math.round(tiempoParado / 60)} min`);
            logger.info(`   - Estado 5 (Regreso): 0 min\n`);
        }

        // Distribución de velocidades
        logger.info('📈 DISTRIBUCIÓN DE VELOCIDADES:\n');
        const velocidadParada = velocidades.filter(v => v < 5).length;
        const velocidadLenta = velocidades.filter(v => v >= 5 && v < 30).length;
        const velocidadMedia = velocidades.filter(v => v >= 30 && v < 60).length;
        const velocidadRapida = velocidades.filter(v => v >= 60).length;

        const total = velocidades.length;
        logger.info(`   Parado (<5 km/h):     ${velocidadParada} puntos (${Math.round(velocidadParada/total*100)}%)`);
        logger.info(`   Lento (5-30 km/h):    ${velocidadLenta} puntos (${Math.round(velocidadLenta/total*100)}%)`);
        logger.info(`   Medio (30-60 km/h):   ${velocidadMedia} puntos (${Math.round(velocidadMedia/total*100)}%)`);
        logger.info(`   Rápido (>60 km/h):    ${velocidadRapida} puntos (${Math.round(velocidadRapida/total*100)}%)\n`);

    } catch (error) {
        logger.error('❌ Error:', error.message);
    } finally {
        await prisma.$disconnect();
    }
}

analizarSesion();

