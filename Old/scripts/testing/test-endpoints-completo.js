/**
 * SCRIPT DE VERIFICACIÓN COMPLETA DE ENDPOINTS
 * Prueba todos los endpoints modificados
 */

const http = require('http');
const { PrismaClient } = require('@prisma/client');
const { logger } = require('../utils/logger');

const prisma = new PrismaClient();

const API_BASE = 'http://localhost:9998';

// Función para hacer peticiones HTTP
function makeRequest(path, token) {
    return new Promise((resolve, reject) => {
        const options = {
            hostname: 'localhost',
            port: 9998,
            path: path,
            method: 'GET',
            headers: {
                'Authorization': token ? `Bearer ${token}` : '',
                'Content-Type': 'application/json'
            }
        };

        const req = http.request(options, (res) => {
            let data = '';

            res.on('data', (chunk) => {
                data += chunk;
            });

            res.on('end', () => {
                try {
                    resolve({
                        statusCode: res.statusCode,
                        data: JSON.parse(data)
                    });
                } catch (e) {
                    resolve({
                        statusCode: res.statusCode,
                        data: data
                    });
                }
            });
        });

        req.on('error', (error) => {
            reject(error);
        });

        req.end();
    });
}

// Función para obtener token de admin
async function getAdminToken() {
    const user = await prisma.user.findFirst({
        where: { email: 'admin@doback.com' }
    });

    if (!user) {
        logger.info('❌ Usuario admin no encontrado');
        return null;
    }

    logger.info(`✅ Usuario encontrado: ${user.email} (${user.id})`);
    logger.info(`   Organización: ${user.organizationId}`);

    // Simular token (en producción se obtendría del login)
    return `fake-token-${user.id}`;
}

async function verificarEndpoints() {
    logger.info('\n' + '='.repeat(80));
    logger.info('🧪 VERIFICACIÓN COMPLETA DE ENDPOINTS');
    logger.info('='.repeat(80) + '\n');

    try {
        // 1. Verificar que hay sesiones en BD
        logger.info('📊 1. VERIFICANDO BASE DE DATOS...\n');
        
        const totalSessions = await prisma.session.count();
        const totalGPS = await prisma.gpsMeasurement.count();
        const totalStability = await prisma.stabilityMeasurement.count();
        const totalRotativo = await prisma.rotativoMeasurement.count();

        logger.info(`   ✅ Sesiones: ${totalSessions}`);
        logger.info(`   ✅ GPS Measurements: ${totalGPS}`);
        logger.info(`   ✅ Stability Measurements: ${totalStability}`);
        logger.info(`   ✅ Rotativo Measurements: ${totalRotativo}`);

        if (totalSessions === 0) {
            logger.info('\n❌ ERROR: No hay sesiones en la BD');
            logger.info('   Ejecuta: node process-multi-session-correct.js');
            return;
        }

        // Obtener una sesión de ejemplo
        const sampleSession = await prisma.session.findFirst({
            include: {
                Vehicle: true
            }
        });

        logger.info(`\n   📍 Sesión de ejemplo:`);
        logger.info(`      ID: ${sampleSession.id}`);
        logger.info(`      Vehículo: ${sampleSession.Vehicle?.name || sampleSession.vehicleId}`);
        logger.info(`      Fecha: ${sampleSession.startTime.toISOString().split('T')[0]}`);
        logger.info(`      OrganizationId: ${sampleSession.organizationId}`);

        const orgId = sampleSession.organizationId;
        const vehicleId = sampleSession.vehicleId;

        // 2. Probar endpoint /api/kpis/summary
        logger.info('\n' + '-'.repeat(80));
        logger.info('📊 2. PROBANDO /api/kpis/summary...\n');

        try {
            const token = await getAdminToken();
            const result = await makeRequest(`/api/kpis/summary?organizationId=${orgId}`, token);

            logger.info(`   Status: ${result.statusCode}`);

            if (result.statusCode === 200 && result.data.success) {
                const data = result.data.data;
                logger.info(`   ✅ Endpoint responde correctamente`);
                logger.info(`\n   📊 DATOS RECIBIDOS:`);
                logger.info(`      States - Total time: ${data.states?.total_time_formatted || 'N/A'}`);
                logger.info(`      Activity - KM total: ${data.activity?.km_total || 0}`);
                logger.info(`      Activity - Horas conducción: ${data.activity?.driving_hours_formatted || 'N/A'}`);
                logger.info(`      Stability - Total incidencias: ${data.stability?.total_incidents || 0}`);
                logger.info(`      Quality - Índice promedio: ${data.quality?.indice_promedio ? (data.quality.indice_promedio * 100).toFixed(1) + '%' : 'N/A'}`);
                logger.info(`      Quality - Calificación: ${data.quality?.calificacion || 'N/A'} ${data.quality?.estrellas || ''}`);

                if (data.stability?.por_tipo) {
                    logger.info(`\n      Eventos por tipo:`);
                    Object.entries(data.stability.por_tipo).forEach(([tipo, count]) => {
                        logger.info(`         - ${tipo}: ${count}`);
                    });
                }

                // Validar valores
                if (data.activity?.km_total === 0) {
                    logger.info(`\n   ⚠️  ADVERTENCIA: KM total es 0 (puede ser que no hay datos GPS)`);
                }
                if (!data.quality) {
                    logger.info(`\n   ⚠️  ADVERTENCIA: quality es undefined (índice SI no se está calculando)`);
                }
                if (!data.stability?.por_tipo) {
                    logger.info(`\n   ⚠️  ADVERTENCIA: por_tipo es undefined (eventos no se están detectando)`);
                }
            } else {
                logger.info(`   ❌ Error: ${result.statusCode}`);
                logger.info(`   Respuesta:`, result.data);
            }
        } catch (error) {
            logger.info(`   ❌ ERROR: ${error.message}`);
        }

        // 3. Probar endpoint /api/kpis/states
        logger.info('\n' + '-'.repeat(80));
        logger.info('🔑 3. PROBANDO /api/kpis/states...\n');

        try {
            const token = await getAdminToken();
            logger.info(`   Llamando a: /api/kpis/states?organizationId=${orgId}`);
            const result = await makeRequest(`/api/kpis/states?organizationId=${orgId}`, token);

            logger.info(`   Status: ${result.statusCode}`);

            if (result.statusCode === 200 && result.data.success) {
                const states = result.data.data.states;
                logger.info(`   ✅ Endpoint responde correctamente`);
                logger.info(`\n   🔑 CLAVES OPERATIVAS:`);
                states.forEach(state => {
                    logger.info(`      Clave ${state.key} - ${state.name}: ${state.duration_formatted} (${state.duration_seconds}s)`);
                });

                // Validar que no todos están en 0
                const algunoConValor = states.some(s => s.duration_seconds > 0);
                if (!algunoConValor) {
                    logger.info(`\n   ⚠️  ADVERTENCIA: Todas las claves están en 0 (keyCalculator no está calculando)`);
                } else {
                    logger.info(`\n   ✅ Al menos una clave tiene valor (keyCalculator funciona)`);
                }
            } else {
                logger.info(`   ❌ Error: ${result.statusCode}`);
                logger.info(`   Respuesta:`, result.data);
            }
        } catch (error) {
            logger.info(`   ❌ ERROR: ${error.message}`);
        }

        // 4. Probar endpoint /api/hotspots/critical-points
        logger.info('\n' + '-'.repeat(80));
        logger.info('📍 4. PROBANDO /api/hotspots/critical-points...\n');

        try {
            const token = await getAdminToken();
            const result = await makeRequest(`/api/hotspots/critical-points?organizationId=${orgId}&severity=all`, token);

            logger.info(`   Status: ${result.statusCode}`);

            if (result.statusCode === 200 && result.data.success) {
                const clusters = result.data.data.clusters || [];
                const eventosDetectados = result.data.data.eventosDetectados;

                logger.info(`   ✅ Endpoint responde correctamente`);
                logger.info(`\n   📍 PUNTOS NEGROS:`);
                logger.info(`      Total clusters: ${clusters.length}`);
                logger.info(`      Total eventos: ${result.data.data.totalEvents || 0}`);

                if (eventosDetectados) {
                    logger.info(`\n      Eventos detectados por eventDetector:`);
                    logger.info(`         Total: ${eventosDetectados.total}`);
                    logger.info(`         Por tipo:`, eventosDetectados.por_tipo);
                    logger.info(`         Por severidad:`, eventosDetectados.por_severidad);
                }

                if (clusters.length > 0) {
                    logger.info(`\n      Ejemplo de cluster:`);
                    logger.info(`         Location: ${clusters[0].location}`);
                    logger.info(`         Frequency: ${clusters[0].frequency}`);
                    logger.info(`         Severity: ${clusters[0].dominantSeverity}`);
                }

                if (clusters.length === 0) {
                    logger.info(`\n   ⚠️  ADVERTENCIA: No hay clusters (puede ser que no hay eventos detectados)`);
                }
            } else {
                logger.info(`   ❌ Error: ${result.statusCode}`);
                logger.info(`   Respuesta:`, result.data);
            }
        } catch (error) {
            logger.info(`   ❌ ERROR: ${error.message}`);
        }

        // 5. Probar endpoint /api/speed/violations
        logger.info('\n' + '-'.repeat(80));
        logger.info('🚗 5. PROBANDO /api/speed/violations...\n');

        try {
            const token = await getAdminToken();
            const result = await makeRequest(`/api/speed/violations?organizationId=${orgId}`, token);

            logger.info(`   Status: ${result.statusCode}`);

            if (result.statusCode === 200 && result.data.success) {
                const violations = result.data.data.violations || [];
                const stats = result.data.data.stats;
                const summary = result.data.data.summary;

                logger.info(`   ✅ Endpoint responde correctamente`);
                logger.info(`\n   🚗 ANÁLISIS DE VELOCIDAD:`);
                logger.info(`      Total violaciones: ${violations.length}`);
                logger.info(`      Graves: ${stats?.graves || 0}`);
                logger.info(`      Leves: ${stats?.leves || 0}`);
                logger.info(`      Con rotativo: ${stats?.withRotativo || 0}`);
                logger.info(`      Sin rotativo: ${stats?.withoutRotativo || 0}`);

                if (summary) {
                    logger.info(`\n      Summary de speedAnalyzer:`);
                    logger.info(`         Velocidad máxima: ${summary.velocidad_maxima} km/h`);
                    logger.info(`         Velocidad promedio: ${summary.velocidad_promedio} km/h`);
                    logger.info(`         Excesos totales: ${summary.excesos_totales}`);
                    logger.info(`         Excesos graves: ${summary.excesos_graves}`);
                }

                if (violations.length > 0) {
                    logger.info(`\n      Ejemplo de violación:`);
                    logger.info(`         Vehículo: ${violations[0].vehicleName}`);
                    logger.info(`         Velocidad: ${violations[0].speed} km/h`);
                    logger.info(`         Límite: ${violations[0].speedLimit} km/h`);
                    logger.info(`         Exceso: ${violations[0].excess} km/h`);
                    logger.info(`         Rotativo: ${violations[0].rotativoOn ? 'ON' : 'OFF'}`);
                }

                if (violations.length === 0) {
                    logger.info(`\n   ℹ️  INFO: No hay violaciones (puede ser normal si todos cumplen límites)`);
                }
            } else {
                logger.info(`   ❌ Error: ${result.statusCode}`);
                logger.info(`   Respuesta:`, result.data);
            }
        } catch (error) {
            logger.info(`   ❌ ERROR: ${error.message}`);
        }

        logger.info('\n' + '='.repeat(80));
        logger.info('✅ VERIFICACIÓN COMPLETADA');
        logger.info('='.repeat(80) + '\n');

    } catch (error) {
        logger.error('❌ ERROR FATAL:', error);
    } finally {
        await prisma.$disconnect();
    }
}

// Ejecutar verificación
verificarEndpoints()
    .then(() => {
        logger.info('\n✅ Script completado');
        process.exit(0);
    })
    .catch((error) => {
        logger.error('\n❌ Error fatal:', error);
        process.exit(1);
    });

