/**
 * AUDITORÍA COMPLETA DEL SISTEMA DOBACKSOFT
 * Analiza base de datos, geocercas, sesiones y cálculos de KPIs
 */

const { PrismaClient } = require('@prisma/client');
const { logger } = require('../utils/logger');
const prisma = new PrismaClient();

// Función para formatear duración
function formatDuration(seconds) {
    const h = Math.floor(seconds / 3600);
    const m = Math.floor((seconds % 3600) / 60);
    const s = Math.floor(seconds % 60);
    return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

// Función Haversine para calcular distancia entre coordenadas GPS
function haversine(lat1, lon1, lat2, lon2) {
    const R = 6371; // Radio de la Tierra en km
    const dLat = (lat2 - lat1) * Math.PI / 180;
    const dLon = (lon2 - lon1) * Math.PI / 180;
    const a = Math.sin(dLat/2) * Math.sin(dLat/2) +
              Math.cos(lat1 * Math.PI / 180) * Math.cos(lat2 * Math.PI / 180) *
              Math.sin(dLon/2) * Math.sin(dLon/2);
    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1-a));
    return R * c;
}

async function auditoriaSistema() {
    logger.info('╔══════════════════════════════════════════════════════════════╗');
    logger.info('║  AUDITORÍA COMPLETA DEL SISTEMA DOBACKSOFT                   ║');
    logger.info('╚══════════════════════════════════════════════════════════════╝\n');

    try {
        // ============================================================
        // 1. ANÁLISIS DE BASE DE DATOS
        // ============================================================
        logger.info('📊 1. ANÁLISIS DE BASE DE DATOS\n');
        logger.info('─'.repeat(60));

        // Contar registros por tabla
        const sessionCount = await prisma.session.count();
        const vehicleCount = await prisma.vehicle.count();
        const rotativoCount = await prisma.rotativoMeasurement.count();
        const gpsCount = await prisma.gpsMeasurement.count();
        const stabilityEventCount = await prisma.stability_events.count();
        const geofenceCount = await prisma.geofence.count();

        logger.info(`✅ Sesiones (Session): ${sessionCount}`);
        logger.info(`✅ Vehículos (Vehicle): ${vehicleCount}`);
        logger.info(`✅ Mediciones Rotativo: ${rotativoCount}`);
        logger.info(`✅ Puntos GPS: ${gpsCount}`);
        logger.info(`✅ Eventos de Estabilidad: ${stabilityEventCount}`);
        logger.info(`✅ Geocercas (Geofence): ${geofenceCount}\n`);

        // ============================================================
        // 2. ANÁLISIS DE GEOCERCAS
        // ============================================================
        logger.info('🗺️  2. ANÁLISIS DE GEOCERCAS\n');
        logger.info('─'.repeat(60));

        const geofences = await prisma.geofence.findMany({
            select: {
                id: true,
                name: true,
                type: true,
                coordinates: true
            }
        });

        if (geofences.length === 0) {
            logger.info('⚠️  NO HAY GEOCERCAS CONFIGURADAS');
            logger.info('   → Sin geocercas, NO se puede determinar "Tiempo en Parque"');
            logger.info('   → Sin geocercas, NO se puede determinar "Tiempo en Taller"');
            logger.info('   → Las claves del rotativo NO tienen contexto geográfico\n');
        } else {
            logger.info(`✅ Geocercas configuradas: ${geofences.length}\n`);
            geofences.forEach(g => {
                logger.info(`   • ${g.name} (${g.type})`);
                logger.info(`     ID: ${g.id}`);
            });
            logger.info();
        }

        // ============================================================
        // 3. ANÁLISIS DE VEHÍCULOS
        // ============================================================
        logger.info('🚒 3. ANÁLISIS DE VEHÍCULOS\n');
        logger.info('─'.repeat(60));

        const vehicles = await prisma.vehicle.findMany({
            select: {
                id: true,
                name: true,
                licensePlate: true,
                organizationId: true,
                _count: {
                    select: { sessions: true }
                }
            },
            orderBy: { name: 'asc' }
        });

        logger.info(`Total de vehículos: ${vehicles.length}\n`);
        vehicles.forEach(v => {
            logger.info(`   • ${v.name} (${v.licensePlate})`);
            logger.info(`     Sesiones: ${v._count.sessions}`);
            logger.info(`     ID: ${v.id}`);
        });
        logger.info();

        // ============================================================
        // 4. ANÁLISIS DE SESIONES (MUESTRA)
        // ============================================================
        logger.info('📋 4. ANÁLISIS DE SESIONES (últimas 5)\n');
        logger.info('─'.repeat(60));

        const sessions = await prisma.session.findMany({
            take: 5,
            orderBy: { startTime: 'desc' },
            include: {
                vehicle: { select: { name: true, licensePlate: true } },
                _count: {
                    select: {
                        RotativoMeasurement: true,
                        GpsMeasurement: true,
                        stability_events: true
                    }
                }
            }
        });

        if (sessions.length === 0) {
            logger.info('⚠️  NO HAY SESIONES EN LA BASE DE DATOS\n');
        } else {
            sessions.forEach((s, idx) => {
                const duration = s.endTime && s.startTime
                    ? (new Date(s.endTime) - new Date(s.startTime)) / 1000
                    : 0;

                logger.info(`\n📍 Sesión ${idx + 1}:`);
                logger.info(`   ID: ${s.id}`);
                logger.info(`   Vehículo: ${s.vehicle.name} (${s.vehicle.licensePlate})`);
                logger.info(`   Inicio: ${s.startTime?.toLocaleString() || 'N/A'}`);
                logger.info(`   Fin: ${s.endTime?.toLocaleString() || 'N/A'}`);
                logger.info(`   Duración: ${formatDuration(duration)}`);
                logger.info(`   Mediciones Rotativo: ${s._count.RotativoMeasurement}`);
                logger.info(`   Puntos GPS: ${s._count.GpsMeasurement}`);
                logger.info(`   Eventos Estabilidad: ${s._count.stability_events}`);
            });
            logger.info();
        }

        // ============================================================
        // 5. ANÁLISIS DETALLADO DE UNA SESIÓN ESPECÍFICA
        // ============================================================
        logger.info('🔬 5. ANÁLISIS DETALLADO DE UNA SESIÓN COMPLETA\n');
        logger.info('─'.repeat(60));

        const sessionDetail = await prisma.session.findFirst({
            where: {
                RotativoMeasurement: { some: {} }, // Que tenga datos de rotativo
                GpsMeasurement: { some: {} }        // Y de GPS
            },
            include: {
                vehicle: true,
                RotativoMeasurement: {
                    select: { state: true, timestamp: true },
                    orderBy: { timestamp: 'asc' }
                },
                GpsMeasurement: {
                    select: { latitude: true, longitude: true, speed: true, timestamp: true },
                    orderBy: { timestamp: 'asc' }
                },
                stability_events: {
                    select: { type: true, severity: true, speed: true, timestamp: true }
                }
            }
        });

        if (!sessionDetail) {
            logger.info('⚠️  NO HAY SESIONES CON DATOS COMPLETOS (Rotativo + GPS)\n');
        } else {
            logger.info(`\n🎯 SESIÓN SELECCIONADA PARA ANÁLISIS:`);
            logger.info(`   ID: ${sessionDetail.id}`);
            logger.info(`   Vehículo: ${sessionDetail.vehicle.name}`);
            logger.info(`   Inicio: ${sessionDetail.startTime?.toLocaleString()}`);
            logger.info(`   Fin: ${sessionDetail.endTime?.toLocaleString()}\n`);

            // Analizar datos de Rotativo (Claves 0-5)
            logger.info('🔑 ANÁLISIS DE CLAVES (ROTATIVO):\n');
            
            const statesDuration = { 0: 0, 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 };
            const rotativoData = sessionDetail.RotativoMeasurement;

            if (rotativoData.length < 2) {
                logger.info('   ⚠️  Datos insuficientes para calcular duraciones\n');
            } else {
                for (let i = 0; i < rotativoData.length - 1; i++) {
                    const current = rotativoData[i];
                    const next = rotativoData[i + 1];
                    const duration = (new Date(next.timestamp) - new Date(current.timestamp)) / 1000;
                    const state = parseInt(current.state);
                    
                    if (statesDuration.hasOwnProperty(state)) {
                        statesDuration[state] += duration;
                    }
                }

                logger.info(`   Clave 0 (Taller): ${formatDuration(statesDuration[0])}`);
                logger.info(`   Clave 1 (En Parque): ${formatDuration(statesDuration[1])}`);
                logger.info(`   Clave 2 (Emergencia con rotativo): ${formatDuration(statesDuration[2])}`);
                logger.info(`   Clave 3 (En Siniestro): ${formatDuration(statesDuration[3])}`);
                logger.info(`   Clave 4 (Traslado/Fin Actuación): ${formatDuration(statesDuration[4])}`);
                logger.info(`   Clave 5 (Regreso sin rotativo): ${formatDuration(statesDuration[5])}`);
                
                const totalTime = Object.values(statesDuration).reduce((a, b) => a + b, 0);
                logger.info(`   TOTAL: ${formatDuration(totalTime)}\n`);

                // Calcular tiempo fuera de parque (2+3+4+5)
                const timeOutside = statesDuration[2] + statesDuration[3] + statesDuration[4] + statesDuration[5];
                logger.info(`   ⏱️  Tiempo Fuera de Parque (2+3+4+5): ${formatDuration(timeOutside)}\n`);
            }

            // Analizar GPS y calcular kilómetros
            logger.info('🛰️  ANÁLISIS DE GPS Y KILÓMETROS:\n');
            
            const gpsData = sessionDetail.GpsMeasurement;
            let totalKm = 0;
            let validPoints = 0;
            let invalidPoints = 0;

            if (gpsData.length < 2) {
                logger.info('   ⚠️  Datos GPS insuficientes para calcular distancia\n');
            } else {
                for (let i = 0; i < gpsData.length - 1; i++) {
                    const current = gpsData[i];
                    const next = gpsData[i + 1];

                    // Validar coordenadas
                    if (!current.latitude || !current.longitude || !next.latitude || !next.longitude) {
                        invalidPoints++;
                        continue;
                    }

                    if (current.latitude === 0 && current.longitude === 0) {
                        invalidPoints++;
                        continue;
                    }

                    // Calcular distancia
                    const distance = haversine(current.latitude, current.longitude, next.latitude, next.longitude);

                    // Filtrar distancias imposibles (>5km entre puntos consecutivos)
                    if (distance > 5) {
                        invalidPoints++;
                        continue;
                    }

                    totalKm += distance;
                    validPoints++;
                }

                logger.info(`   Puntos GPS totales: ${gpsData.length}`);
                logger.info(`   Puntos válidos: ${validPoints}`);
                logger.info(`   Puntos inválidos: ${invalidPoints}`);
                logger.info(`   Kilómetros recorridos: ${totalKm.toFixed(2)} km\n`);

                // Calcular velocidad promedio
                if (timeOutside > 0) {
                    const avgSpeed = (totalKm / (timeOutside / 3600)).toFixed(2);
                    logger.info(`   Velocidad promedio: ${avgSpeed} km/h\n`);
                }
            }

            // Analizar eventos de estabilidad
            logger.info('⚠️  ANÁLISIS DE EVENTOS DE ESTABILIDAD:\n');
            
            const events = sessionDetail.stability_events;
            if (events.length === 0) {
                logger.info('   ℹ️  No hay eventos de estabilidad registrados\n');
            } else {
                const eventTypes = {};
                events.forEach(e => {
                    eventTypes[e.type] = (eventTypes[e.type] || 0) + 1;
                });

                logger.info(`   Total eventos: ${events.length}`);
                logger.info('   Distribución por tipo:');
                Object.entries(eventTypes).forEach(([type, count]) => {
                    logger.info(`      • ${type}: ${count}`);
                });
                logger.info();
            }
        }

        // ============================================================
        // 6. RESUMEN DE PROBLEMAS DETECTADOS
        // ============================================================
        logger.info('🚨 6. PROBLEMAS DETECTADOS\n');
        logger.info('─'.repeat(60));

        const problemas = [];

        if (geofenceCount === 0) {
            problemas.push('❌ NO HAY GEOCERCAS configuradas → Tiempo en Parque/Taller NO se puede determinar correctamente');
        }

        if (sessionCount === 0) {
            problemas.push('❌ NO HAY SESIONES → No hay datos para calcular KPIs');
        }

        if (rotativoCount === 0) {
            problemas.push('❌ NO HAY DATOS DE ROTATIVO → No se pueden calcular tiempos por clave');
        }

        if (gpsCount === 0) {
            problemas.push('❌ NO HAY DATOS GPS → No se pueden calcular kilómetros');
        }

        if (problemas.length === 0) {
            logger.info('✅ No se detectaron problemas críticos en la estructura de datos\n');
        } else {
            problemas.forEach(p => logger.info(p));
            logger.info();
        }

        // ============================================================
        // 7. RECOMENDACIONES
        // ============================================================
        logger.info('💡 7. RECOMENDACIONES\n');
        logger.info('─'.repeat(60));

        if (geofenceCount === 0) {
            logger.info('1. CREAR GEOCERCAS de parques de bomberos');
            logger.info('   → Usar frontend: Sección "Geofences"');
            logger.info('   → O ejecutar script SQL para crear geocercas\n');
        }

        if (sessionCount === 0 || rotativoCount === 0 || gpsCount === 0) {
            logger.info('2. PROCESAR ARCHIVOS DOBACK');
            logger.info('   → Ejecutar: node backend/src/scripts/process-files.js');
            logger.info('   → O subir archivos mediante UI\n');
        }

        logger.info('3. VERIFICAR CÁLCULO DE KPIs');
        logger.info('   → Endpoint: GET /api/kpis/summary');
        logger.info('   → Comparar con cálculos manuales de esta auditoría\n');

        logger.info('═'.repeat(60));
        logger.info('AUDITORÍA COMPLETADA');
        logger.info('═'.repeat(60));

    } catch (error) {
        logger.error('❌ Error durante auditoría:', error);
    } finally {
        await prisma.$disconnect();
    }
}

// Ejecutar auditoría
auditoriaSistema();

