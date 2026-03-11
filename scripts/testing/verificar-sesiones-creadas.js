/**
 * 🔍 VERIFICAR SESIONES CREADAS
 * 
 * Comprueba las sesiones guardadas en BD y compara con análisis real
 */

const { PrismaClient } = require('@prisma/client');
const { logger } = require('../utils/logger');
const prisma = new PrismaClient();

async function verificarSesiones() {
    logger.info('🔍 VERIFICACIÓN DE SESIONES CREADAS\n');
    logger.info('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n');

    try {
        // Contar sesiones
        const totalSessions = await prisma.session.count({});
        logger.info(`📊 Total sesiones en BD: ${totalSessions}\n`);

        if (totalSessions === 0) {
            logger.info('⚠️  No hay sesiones en la base de datos\n');
            return;
        }

        // Obtener sesiones por vehículo
        const sessions = await prisma.session.findMany({
            include: {
                Vehicle: true
            },
            orderBy: {
                startTime: 'asc'
            }
        });

        // Agrupar por vehículo
        const sessionsByVehicle = {};
        sessions.forEach(session => {
            const vehicleId = session.Vehicle.identifier;
            if (!sessionsByVehicle[vehicleId]) {
                sessionsByVehicle[vehicleId] = [];
            }
            sessionsByVehicle[vehicleId].push(session);
        });

        logger.info('📋 SESIONES POR VEHÍCULO:\n');

        for (const [vehicleId, vehicleSessions] of Object.entries(sessionsByVehicle)) {
            logger.info(`🚗 ${vehicleId.toUpperCase()} (${vehicleSessions.length} sesiones):\n`);

            // Agrupar por fecha
            const sessionsByDate = {};
            vehicleSessions.forEach(session => {
                const date = session.startTime.toISOString().split('T')[0];
                if (!sessionsByDate[date]) {
                    sessionsByDate[date] = [];
                }
                sessionsByDate[date].push(session);
            });

            for (const [date, dateSessions] of Object.entries(sessionsByDate)) {
                const [year, month, day] = date.split('-');
                logger.info(`   📅 ${day}/${month}/${year}:`);

                dateSessions.forEach((session, index) => {
                    const startTime = session.startTime.toTimeString().split(' ')[0];
                    const endTime = session.endTime ? session.endTime.toTimeString().split(' ')[0] : 'N/A';
                    const duration = session.endTime 
                        ? Math.round((session.endTime - session.startTime) / 1000 / 60)
                        : 0;

                    logger.info(`      • Sesión ${index + 1}: ${startTime} - ${endTime} (${duration} min)`);
                });
                logger.info();
            }
        }

        // Verificar mediciones
        logger.info('📊 MEDICIONES:\n');
        
        const stabilityCount = await prisma.stabilityMeasurement.count({});
        const gpsCount = await prisma.gpsMeasurement.count({});
        const rotativoCount = await prisma.rotativoMeasurement.count({});

        logger.info(`   • ESTABILIDAD: ${stabilityCount.toLocaleString()}`);
        logger.info(`   • GPS: ${gpsCount.toLocaleString()}`);
        logger.info(`   • ROTATIVO: ${rotativoCount.toLocaleString()}`);
        logger.info();

        // Comparación con análisis real
        logger.info('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
        logger.info('📊 COMPARACIÓN CON ANÁLISIS REAL');
        logger.info('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n');

        // Ejemplo esperado para DOBACK024 - 30/09/2025
        if (sessionsByVehicle['doback024']) {
            const doback024Sessions = sessionsByVehicle['doback024'];
            const sept30Sessions = doback024Sessions.filter(s => {
                const date = s.startTime.toISOString().split('T')[0];
                return date === '2025-09-30';
            });

            logger.info('🚗 DOBACK024 - 30/09/2025:\n');
            logger.info(`   Encontradas: ${sept30Sessions.length} sesiones`);
            logger.info(`   Esperadas (según análisis real): 2 sesiones\n`);

            if (sept30Sessions.length > 0) {
                logger.info('   Detalle:\n');
                sept30Sessions.forEach((s, i) => {
                    const start = s.startTime.toTimeString().split(' ')[0];
                    const end = s.endTime ? s.endTime.toTimeString().split(' ')[0] : 'N/A';
                    const duration = s.endTime 
                        ? Math.round((s.endTime - s.startTime) / 1000 / 60)
                        : 0;
                    logger.info(`      Sesión ${i + 1}: ${start} - ${end} (${duration} min)`);
                });
                logger.info();

                logger.info('   Esperado según análisis real:\n');
                logger.info('      Sesión 1: 09:33:37 - 10:38:25 (65 min) ✅ Con GPS');
                logger.info('      Sesión 2: 12:41:43 - 14:05:48 (84 min) ⚠️ Sin GPS\n');
            }
        }

        logger.info('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
        logger.info('✅ VERIFICACIÓN COMPLETADA');
        logger.info('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n');

    } catch (error) {
        logger.error('❌ ERROR:', error.message);
        process.exit(1);
    } finally {
        await prisma.$disconnect();
    }
}

verificarSesiones();

