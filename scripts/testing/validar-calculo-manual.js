/**
 * Validar cálculo de KPIs comparando cálculo manual vs backend
 */

const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();
const http = require('http');
const { logger } = require('../utils/logger');

// Función Haversine
function haversine(lat1, lon1, lat2, lon2) {
    const R = 6371;
    const dLat = (lat2 - lat1) * Math.PI / 180;
    const dLon = (lon2 - lon1) * Math.PI / 180;
    const a = Math.sin(dLat/2) * Math.sin(dLat/2) +
              Math.cos(lat1 * Math.PI / 180) * Math.cos(lat2 * Math.PI / 180) *
              Math.sin(dLon/2) * Math.sin(dLon/2);
    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1-a));
    return R * c;
}

function consultarBackend(vehicleId, fecha) {
    return new Promise((resolve, reject) => {
        const options = {
            hostname: 'localhost',
            port: 9998,
            path: `/api/kpis/summary?vehicleIds[]=${vehicleId}&from=${fecha}&to=${fecha}`,
            method: 'GET',
            headers: {
                'Content-Type': 'application/json',
                'x-organization-id': 'a5dfb0b4-c608-4a9e-b47b-d57a2e4d8c26'
            }
        };

        const req = http.request(options, (res) => {
            let data = '';
            res.on('data', (chunk) => { data += chunk; });
            res.on('end', () => {
                try {
                    resolve(JSON.parse(data));
                } catch (error) {
                    resolve({ error: 'Invalid JSON' });
                }
            });
        });

        req.on('error', reject);
        req.setTimeout(5000, () => reject(new Error('Timeout')));
        req.end();
    });
}

async function validarCalculo() {
    logger.info('\n═══════════════════════════════════════════════════════════');
    logger.info('VALIDACIÓN DE CÁLCULO DE KPIs');
    logger.info('═══════════════════════════════════════════════════════════\n');
    
    try {
        // Tomar 1 vehículo con sesiones
        const primeraSession = await prisma.session.findFirst({
            where: {
                GpsMeasurement: {
                    some: {}
                }
            },
            include: {
                Vehicle: {
                    select: {
                        name: true,
                        id: true
                    }
                }
            }
        });

        if (!primeraSession) {
            logger.info('❌ No se encontró sesión con GPS\n');
            return;
        }

        const vehicleId = primeraSession.Vehicle.id;
        const fecha = primeraSession.startTime.toISOString().split('T')[0];

        // Obtener TODAS las sesiones de ese vehículo ese día
        const sesiones = await prisma.session.findMany({
            where: {
                vehicleId: vehicleId,
                startTime: {
                    gte: new Date(fecha + 'T00:00:00'),
                    lte: new Date(fecha + 'T23:59:59')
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
                stability_events: {
                    select: {
                        type: true,
                        timestamp: true
                    }
                },
                RotativoMeasurement: {
                    orderBy: { timestamp: 'asc' },
                    select: {
                        state: true,
                        timestamp: true
                    }
                }
            }
        });

        if (sesiones.length === 0) {
            logger.info('❌ No se encontraron sesiones\n');
            return;
        }

        logger.info(`📍 ANÁLISIS SELECCIONADO:\n`);
        logger.info(`   Vehículo: ${primeraSession.Vehicle.name}`);
        logger.info(`   Fecha: ${fecha}`);
        logger.info(`   Total Sesiones: ${sesiones.length}\n`);

        // CÁLCULO MANUAL
        logger.info('═══════════════════════════════════════════════════════════');
        logger.info('CÁLCULO MANUAL (TODAS LAS SESIONES DEL DÍA)');
        logger.info('═══════════════════════════════════════════════════════════\n');

        let kmTotal = 0;
        let tiempoMovimiento = 0;
        let tiempoParado = 0;
        let totalIncidencias = 0;
        let totalCriticas = 0;
        let totalModeradas = 0;
        let sesionesOperacion = 0;

        for (const sesion of sesiones) {
            const gpsData = sesion.GpsMeasurement;
            let kmSesion = 0;
            
            // Calcular distancia y tiempos
            for (let i = 0; i < gpsData.length - 1; i++) {
                const curr = gpsData[i];
                const next = gpsData[i + 1];

                if (curr.latitude && curr.longitude && next.latitude && next.longitude &&
                    curr.latitude !== 0 && curr.longitude !== 0 &&
                    Math.abs(curr.latitude) <= 90 && Math.abs(curr.longitude) <= 180) {
                    
                    const dist = haversine(curr.latitude, curr.longitude, next.latitude, next.longitude);
                    
                    if (dist > 0 && dist < 5) {
                        kmTotal += dist;
                        kmSesion += dist;
                    }

                    const timeDiff = (new Date(next.timestamp) - new Date(curr.timestamp)) / 1000;
                    
                    if (curr.speed < 5) {
                        tiempoParado += timeDiff;
                    } else {
                        tiempoMovimiento += timeDiff;
                    }
                }
            }

            const esOperacion = kmSesion >= 0.5;
            if (esOperacion) sesionesOperacion++;

            // Contar incidencias
            totalIncidencias += sesion.stability_events.length;
            totalCriticas += sesion.stability_events.filter(e => 
                e.type?.includes('rollover') || e.type?.includes('CRITICAL')).length;
            totalModeradas += sesion.stability_events.filter(e => 
                e.type?.includes('drift') || e.type?.includes('MODERATE')).length;
        }

        const totalLeves = totalIncidencias - totalCriticas - totalModeradas;

        logger.info(`   Sesiones Totales: ${sesiones.length}`);
        logger.info(`   Sesiones con Operación (>0.5km): ${sesionesOperacion}`);
        logger.info(`   Distancia Total: ${kmTotal.toFixed(2)} km`);
        logger.info(`   Tiempo Movimiento: ${Math.round(tiempoMovimiento/60)} min`);
        logger.info(`   Tiempo Parado: ${Math.round(tiempoParado/60)} min\n`);

        logger.info(`   📊 INCIDENCIAS:\n`);
        logger.info(`      Total: ${totalIncidencias}`);
        logger.info(`      Críticas: ${totalCriticas}`);
        logger.info(`      Moderadas: ${totalModeradas}`);
        logger.info(`      Leves: ${totalLeves}\n`);

        // CONSULTAR BACKEND
        logger.info('═══════════════════════════════════════════════════════════');
        logger.info('CONSULTANDO BACKEND');
        logger.info('═══════════════════════════════════════════════════════════\n');

        const respuesta = await consultarBackend(vehicleId, fecha);

        if (respuesta.error) {
            logger.info('❌ Error consultando backend\n');
            return;
        }

        const backend = respuesta.data;

        logger.info(`   Kilómetros: ${backend.activity.km_total} km`);
        logger.info(`   Horas Conducción: ${backend.activity.driving_hours_formatted}`);
        logger.info(`   % Rotativo: ${backend.activity.rotativo_on_percentage}%`);
        logger.info(`   Incidencias: ${backend.stability.total_incidents}\n`);

        // COMPARACIÓN
        logger.info('═══════════════════════════════════════════════════════════');
        logger.info('COMPARACIÓN');
        logger.info('═══════════════════════════════════════════════════════════\n');

        const toleranciaKm = 10; // 10% tolerancia
        const difKm = Math.abs(backend.activity.km_total - kmTotal);
        const difPorcentaje = (difKm / kmTotal) * 100;

        logger.info(`   Kilómetros:`);
        logger.info(`      Manual: ${kmTotal.toFixed(2)} km`);
        logger.info(`      Backend: ${backend.activity.km_total} km`);
        logger.info(`      Diferencia: ${difKm.toFixed(2)} km (${difPorcentaje.toFixed(1)}%)`);
        
        if (difPorcentaje < toleranciaKm) {
            logger.info(`      ✅ CORRECTO (tolerancia ${toleranciaKm}%)\n`);
        } else {
            logger.info(`      ❌ DESVIACIÓN ALTA\n`);
        }

        logger.info(`   Incidencias:`);
        logger.info(`      Manual: ${totalIncidencias}`);
        logger.info(`      Backend: ${backend.stability.total_incidents}`);
        
        if (backend.stability.total_incidents === totalIncidencias) {
            logger.info(`      ✅ CORRECTO\n`);
        } else {
            logger.info(`      ⚠️  DIFERENCIA\n`);
        }

        logger.info('═══════════════════════════════════════════════════════════\n');

    } catch (error) {
        logger.error('❌ Error:', error.message);
    } finally {
        await prisma.$disconnect();
    }
}

validarCalculo();

