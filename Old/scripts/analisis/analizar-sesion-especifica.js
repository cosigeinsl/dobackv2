/**
 * Analizar una sesión específica en detalle
 */

const { PrismaClient } = require('@prisma/client');
const { logger } = require('../utils/logger');
const prisma = new PrismaClient();

async function analizarSesion(sessionId) {
    logger.info('\n═══════════════════════════════════════════════════════════');
    logger.info('ANÁLISIS DETALLADO DE SESIÓN');
    logger.info('═══════════════════════════════════════════════════════════\n');

    try {
        // Obtener sesión con todos los datos
        const session = await prisma.session.findUnique({
            where: { id: sessionId },
            include: {
                vehicle: true,
                RotativoMeasurement: {
                    orderBy: { timestamp: 'asc' }
                },
                GpsMeasurement: {
                    orderBy: { timestamp: 'asc' }
                },
                stability_events: true
            }
        });

        if (!session) {
            logger.info('❌ Sesión no encontrada');
            return;
        }

        logger.info('📍 INFORMACIÓN DE LA SESIÓN:');
        logger.info(`   ID: ${session.id}`);
        logger.info(`   Vehículo: ${session.vehicle.name} (${session.vehicle.licensePlate})`);
        logger.info(`   Inicio: ${session.startTime?.toLocaleString()}`);
        logger.info(`   Fin: ${session.endTime?.toLocaleString()}\n`);

        // Analizar ROTATIVO
        logger.info('🔑 ANÁLISIS DE MEDICIONES ROTATIVO:');
        logger.info(`   Total mediciones: ${session.RotativoMeasurement.length}\n`);

        if (session.RotativoMeasurement.length === 0) {
            logger.info('   ⚠️  NO HAY MEDICIONES DE ROTATIVO\n');
        } else {
            // Contar por clave
            const countByState = {};
            session.RotativoMeasurement.forEach(m => {
                const state = m.state;
                countByState[state] = (countByState[state] || 0) + 1;
            });

            logger.info('   Distribución por clave:');
            Object.entries(countByState).sort((a, b) => a[0] - b[0]).forEach(([state, count]) => {
                const percentage = ((count / session.RotativoMeasurement.length) * 100).toFixed(2);
                logger.info(`      Clave ${state}: ${count} mediciones (${percentage}%)`);
            });

            // Mostrar primeras 10 mediciones
            logger.info('\n   Primeras 10 mediciones:');
            session.RotativoMeasurement.slice(0, 10).forEach((m, idx) => {
                logger.info(`      ${idx + 1}. ${m.timestamp.toISOString()} - Clave ${m.state}`);
            });

            // Mostrar últimas 10 mediciones
            if (session.RotativoMeasurement.length > 10) {
                logger.info('\n   Últimas 10 mediciones:');
                session.RotativoMeasurement.slice(-10).forEach((m, idx) => {
                    logger.info(`      ${idx + 1}. ${m.timestamp.toISOString()} - Clave ${m.state}`);
                });
            }
        }

        // Analizar GPS
        logger.info('\n\n🛰️  ANÁLISIS DE PUNTOS GPS:');
        logger.info(`   Total puntos: ${session.GpsMeasurement.length}\n`);

        if (session.GpsMeasurement.length === 0) {
            logger.info('   ⚠️  NO HAY PUNTOS GPS\n');
        } else {
            // Validar coordenadas
            let validPoints = 0;
            let invalidPoints = 0;

            session.GpsMeasurement.forEach(g => {
                if (g.latitude !== 0 && g.longitude !== 0 && 
                    g.latitude >= -90 && g.latitude <= 90 &&
                    g.longitude >= -180 && g.longitude <= 180) {
                    validPoints++;
                } else {
                    invalidPoints++;
                }
            });

            logger.info(`   Puntos válidos: ${validPoints}`);
            logger.info(`   Puntos inválidos: ${invalidPoints}\n`);

            // Mostrar primeros 5 puntos
            logger.info('   Primeros 5 puntos GPS:');
            session.GpsMeasurement.slice(0, 5).forEach((g, idx) => {
                logger.info(`      ${idx + 1}. ${g.timestamp.toISOString()}`);
                logger.info(`         Coords: (${g.latitude}, ${g.longitude})`);
                logger.info(`         Speed: ${g.speed} km/h`);
            });
        }

        // Analizar eventos
        logger.info('\n\n⚠️  ANÁLISIS DE EVENTOS:');
        logger.info(`   Total eventos: ${session.stability_events.length}\n`);

        if (session.stability_events.length > 0) {
            // Contar por tipo
            const countByType = {};
            session.stability_events.forEach(e => {
                countByType[e.type] = (countByType[e.type] || 0) + 1;
            });

            logger.info('   Distribución por tipo:');
            Object.entries(countByType).forEach(([type, count]) => {
                logger.info(`      ${type}: ${count}`);
            });
        }

        logger.info('\n═══════════════════════════════════════════════════════════');
        logger.info('ANÁLISIS COMPLETADO');
        logger.info('═══════════════════════════════════════════════════════════\n');

    } catch (error) {
        logger.error('❌ Error:', error);
    } finally {
        await prisma.$disconnect();
    }
}

// Ejecutar con el primer sessionId del diagnóstico
const sessionId = process.argv[2] || '96b50bd0-d948-4b7a-b52a-fcdfc8bd7673';

logger.info(`\n🔍 Analizando sesión: ${sessionId}\n`);
analizarSesion(sessionId);

