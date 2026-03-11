/**
 * Script de auditoría completa del sistema
 * Verifica: archivos reales, BD, y coherencia con frontend
 * 
 * Uso: npx ts-node --esm scripts/analisis/auditoria-completa-sistema.ts
 */

import { PrismaClient } from '@prisma/client';
import * as fs from 'fs';
import * as path from 'path';
import { fileURLToPath } from 'url';

const { logger } = require('../utils/logger');
const prisma = new PrismaClient();

async function auditoriaCompleta() {
    logger.info('\n🔍 AUDITORÍA COMPLETA DEL SISTEMA\n');
    logger.info('='.repeat(80));

    try {
        await prisma.$connect();
        logger.info('✅ Conectado a la base de datos\n');

        // ============================================
        // 1. VERIFICAR ARCHIVOS REALES
        // ============================================
        logger.info('📁 1. VERIFICANDO ARCHIVOS REALES (doback028)...\n');

        const basePath = path.join(process.cwd(), 'backend', 'data', 'datosDoback', 'CMadrid', 'doback028');
        
        const archivosEstabilidad = fs.existsSync(path.join(basePath, 'estabilidad'))
            ? fs.readdirSync(path.join(basePath, 'estabilidad'))
            : [];
        const archivosGPS = fs.existsSync(path.join(basePath, 'GPS'))
            ? fs.readdirSync(path.join(basePath, 'GPS'))
            : [];
        const archivosRotativo = fs.existsSync(path.join(basePath, 'ROTATIVO'))
            ? fs.readdirSync(path.join(basePath, 'ROTATIVO'))
            : [];

        logger.info(`   Archivos ESTABILIDAD: ${archivosEstabilidad.length}`);
        archivosEstabilidad.forEach(archivo => {
            const filePath = path.join(basePath, 'estabilidad', archivo);
            const stats = fs.statSync(filePath);
            logger.info(`      - ${archivo} (${(stats.size / 1024 / 1024).toFixed(2)} MB)`);
        });

        logger.info(`\n   Archivos GPS: ${archivosGPS.length}`);
        archivosGPS.forEach(archivo => {
            const filePath = path.join(basePath, 'GPS', archivo);
            const stats = fs.statSync(filePath);
            logger.info(`      - ${archivo} (${(stats.size / 1024 / 1024).toFixed(2)} MB)`);
        });

        logger.info(`\n   Archivos ROTATIVO: ${archivosRotativo.length}`);
        archivosRotativo.forEach(archivo => {
            const filePath = path.join(basePath, 'ROTATIVO', archivo);
            const stats = fs.statSync(filePath);
            logger.info(`      - ${archivo} (${(stats.size / 1024 / 1024).toFixed(2)} MB)`);
        });

        // ============================================
        // 2. VERIFICAR SESIONES EN BD
        // ============================================
        logger.info('\n📊 2. VERIFICANDO SESIONES EN BASE DE DATOS...\n');

        // Fechas objetivo
        const fechaInicio = new Date('2025-12-07T00:00:00.000Z');
        const fechaFin = new Date('2025-12-08T00:00:00.000Z');

        // Buscar vehículo DOBACK028 (buscar por diferentes variantes del nombre)
        let vehiculo = await prisma.vehicle.findFirst({
            where: {
                name: { contains: 'DOBACK028', mode: 'insensitive' }
            }
        });

        // Si no se encuentra, buscar por "41.11" o "doback028" en minúsculas
        if (!vehiculo) {
            vehiculo = await prisma.vehicle.findFirst({
                where: {
                    OR: [
                        { name: { contains: '41.11', mode: 'insensitive' } },
                        { name: { contains: 'doback', mode: 'insensitive' } }
                    ]
                }
            });
        }

        let sesiones: any[] = [];

        if (!vehiculo) {
            logger.info('   ⚠️ No se encontró vehículo DOBACK028');
            logger.info('   Buscando todos los vehículos disponibles...');
            const todosVehiculos = await prisma.vehicle.findMany({
                take: 5,
                select: { id: true, name: true }
            });
            logger.info(`   Vehículos encontrados: ${todosVehiculos.length}`);
            todosVehiculos.forEach(v => {
                logger.info(`      - ${v.name} (${v.id.substring(0, 8)}...)`);
            });
        } else {
            logger.info(`   ✅ Vehículo encontrado: ${vehiculo.name} (${vehiculo.id})`);

            // Buscar sesiones del 2025-12-07
            sesiones = await prisma.session.findMany({
                where: {
                    vehicleId: vehiculo.id,
                    startTime: {
                        gte: fechaInicio,
                        lt: fechaFin
                    }
                },
                orderBy: { startTime: 'asc' }
            });

            logger.info(`\n   Sesiones encontradas: ${sesiones.length}`);

            for (let idx = 0; idx < sesiones.length; idx++) {
                const sesion = sesiones[idx];
                const estabilidadCount = await prisma.stabilityMeasurement.count({
                    where: { sessionId: sesion.id }
                });
                const gpsCount = await prisma.gpsMeasurement.count({
                    where: { sessionId: sesion.id }
                });
                const segmentosCount = await prisma.operational_state_segments.count({
                    where: { sessionId: sesion.id }
                });
                const eventosCount = await prisma.stability_events.count({
                    where: { session_id: sesion.id }
                });
                const violacionesCount = await prisma.speedViolation.count({
                    where: { sessionId: sesion.id }
                });

                logger.info(`\n   Sesión ${idx + 1}: ${sesion.id.substring(0, 8)}...`);
                logger.info(`      Inicio: ${sesion.startTime.toISOString()}`);
                logger.info(`      Fin: ${sesion.endTime?.toISOString() || 'N/A'}`);
                logger.info(`      Mediciones estabilidad: ${estabilidadCount}`);
                logger.info(`      Mediciones GPS: ${gpsCount}`);
                logger.info(`      Segmentos operacionales: ${segmentosCount}`);
                logger.info(`      Eventos de estabilidad: ${eventosCount}`);
                logger.info(`      Violaciones de velocidad: ${violacionesCount}`);
            }
        }

        // ============================================
        // 3. VERIFICAR EVENTOS DE ESTABILIDAD
        // ============================================
        logger.info('\n📊 3. VERIFICANDO EVENTOS DE ESTABILIDAD...\n');

        const totalEventos = await prisma.stability_events.count();
        const eventosFecha = await prisma.$queryRaw<Array<{ count: bigint }>>`
            SELECT COUNT(*) as count
            FROM stability_events
            WHERE DATE(timestamp) = '2025-12-07'
        `;
        const eventosFechaCount = Number(eventosFecha[0]?.count || 0);

        logger.info(`   Total eventos en BD: ${totalEventos}`);
        logger.info(`   Eventos del 2025-12-07: ${eventosFechaCount}`);

        // Verificar distribución por severidad (usando DATE para evitar problemas de zona horaria)
        const porSeveridad = await prisma.$queryRaw<Array<{ severity: string; count: bigint }>>`
            SELECT severity, COUNT(*) as count
            FROM stability_events
            WHERE DATE(timestamp) = '2025-12-07'
            GROUP BY severity
            ORDER BY count DESC
        `;

        logger.info(`\n   Distribución por severidad (2025-12-07):`);
        porSeveridad.forEach(sev => {
            logger.info(`      ${sev.severity || 'NULL'}: ${sev.count} eventos`);
        });

        // Verificar eventos con GPS (usando DATE)
        const eventosConGPSRaw = await prisma.$queryRaw<Array<{ count: bigint }>>`
            SELECT COUNT(*) as count
            FROM stability_events
            WHERE DATE(timestamp) = '2025-12-07'
            AND lat IS NOT NULL
            AND lon IS NOT NULL
            AND lat != 0
            AND lon != 0
        `;
        const eventosConGPS = Number(eventosConGPSRaw[0]?.count || 0);

        const eventosSinGPS = eventosFechaCount - eventosConGPS;
        logger.info(`\n   Eventos con GPS: ${eventosConGPS} (${((eventosConGPS / eventosFechaCount) * 100).toFixed(2)}%)`);
        logger.info(`   Eventos sin GPS: ${eventosSinGPS} (${((eventosSinGPS / eventosFechaCount) * 100).toFixed(2)}%)`);

        // ============================================
        // 4. VERIFICAR VIOLACIONES DE VELOCIDAD
        // ============================================
        logger.info('\n🚗 4. VERIFICANDO VIOLACIONES DE VELOCIDAD...\n');

        // Buscar violaciones usando Prisma directamente
        const violaciones = await prisma.speedViolation.findMany({
            where: {
                timestamp: {
                    gte: fechaInicio,
                    lt: fechaFin
                },
                ...(vehiculo ? { vehicleId: vehiculo.id } : {})
            },
            take: 10,
            orderBy: { timestamp: 'desc' },
            select: {
                id: true,
                timestamp: true,
                speed: true,
                speedLimit: true,
                violationType: true
            }
        });

        const totalViolaciones = await prisma.speedViolation.count({
            where: {
                timestamp: {
                    gte: fechaInicio,
                    lt: fechaFin
                },
                ...(vehiculo ? { vehicleId: vehiculo.id } : {})
            }
        });

        logger.info(`   Total violaciones (2025-12-07): ${totalViolaciones}`);
        logger.info(`\n   Primeras 10 violaciones:`);
        for (let idx = 0; idx < violaciones.length; idx++) {
            const v = violaciones[idx];
            logger.info(`   ${idx + 1}. ${v.timestamp.toISOString()} | ${v.speed} km/h (límite: ${v.speedLimit} km/h) | Tipo: ${v.violationType || 'N/A'}`);
        }

        // ============================================
        // 5. VERIFICAR PUNTOS NEGROS (HOTSPOTS)
        // ============================================
        logger.info('\n📍 5. VERIFICANDO PUNTOS NEGROS (HOTSPOTS)...\n');

        // Los puntos negros se calculan dinámicamente desde eventos
        // Verificar que hay eventos con coordenadas para generar hotspots (usando DATE)
        const eventosConCoordenadasRaw = await prisma.$queryRaw<Array<{ count: bigint }>>`
            SELECT COUNT(*) as count
            FROM stability_events
            WHERE DATE(timestamp) = '2025-12-07'
            AND lat IS NOT NULL
            AND lon IS NOT NULL
            AND lat != 0
            AND lon != 0
        `;
        const eventosConCoordenadas = Number(eventosConCoordenadasRaw[0]?.count || 0);

        logger.info(`   Eventos con coordenadas válidas: ${eventosConCoordenadas}`);
        logger.info(`   (Los puntos negros se calculan dinámicamente desde estos eventos)`);

        // Verificar distribución geográfica (usando DATE)
        const distribucionGeo = await prisma.$queryRaw<Array<{
            lat_rounded: number;
            lon_rounded: number;
            count: bigint;
        }>>`
            SELECT 
                ROUND(lat::numeric, 3) as lat_rounded,
                ROUND(lon::numeric, 3) as lon_rounded,
                COUNT(*) as count
            FROM stability_events
            WHERE DATE(timestamp) = '2025-12-07'
            AND lat IS NOT NULL
            AND lon IS NOT NULL
            AND lat != 0
            AND lon != 0
            GROUP BY lat_rounded, lon_rounded
            ORDER BY count DESC
            LIMIT 10
        `;

        logger.info(`\n   Top 10 zonas con más eventos:`);
        for (let idx = 0; idx < distribucionGeo.length; idx++) {
            const zona = distribucionGeo[idx];
            logger.info(`   ${idx + 1}. (${zona.lat_rounded}, ${zona.lon_rounded}): ${zona.count} eventos`);
        }

        // ============================================
        // 6. VERIFICAR COHERENCIA ARCHIVOS vs BD
        // ============================================
        logger.info('\n🔄 6. VERIFICANDO COHERENCIA ARCHIVOS vs BASE DE DATOS...\n');

        // Leer una muestra del archivo de estabilidad para verificar formato
        if (archivosEstabilidad.length > 0) {
            const archivoEstabilidad = path.join(basePath, 'estabilidad', archivosEstabilidad[0]);
            const contenido = fs.readFileSync(archivoEstabilidad, 'utf-8');
            const lineas = contenido.split('\n').filter(l => l.trim());
            const primeraLinea = lineas[0];
            const ultimaLinea = lineas[lineas.length - 1];

            logger.info(`   Archivo: ${archivosEstabilidad[0]}`);
            logger.info(`   Total líneas: ${lineas.length}`);
            logger.info(`   Primera línea: ${primeraLinea.substring(0, 100)}...`);
            logger.info(`   Última línea: ${ultimaLinea.substring(0, 100)}...`);

            // Estimar mediciones (aproximadamente 1 por línea si es formato estándar)
            const medicionesEstimadas = lineas.length;
            logger.info(`   Mediciones estimadas en archivo: ~${medicionesEstimadas}`);

            // Comparar con BD
            if (vehiculo) {
                const totalMedicionesBD = await prisma.stabilityMeasurement.count({
                    where: {
                        Session: {
                            vehicleId: vehiculo.id,
                            startTime: {
                                gte: fechaInicio,
                                lt: fechaFin
                            }
                        }
                    }
                });

                logger.info(`   Mediciones en BD: ${totalMedicionesBD}`);
                const diferencia = Math.abs(medicionesEstimadas - totalMedicionesBD);
                const porcentajeDiferencia = ((diferencia / Math.max(medicionesEstimadas, totalMedicionesBD)) * 100).toFixed(2);
                logger.info(`   Diferencia: ${diferencia} (${porcentajeDiferencia}%)`);

                if (porcentajeDiferencia < 5) {
                    logger.info(`   ✅ Coherencia aceptable (diferencia < 5%)`);
                } else {
                    logger.info(`   ⚠️ Diferencia significativa (revisar procesamiento)`);
                }
            }
        }

        // ============================================
        // 7. VERIFICAR ENDPOINTS DEL FRONTEND
        // ============================================
        logger.info('\n🌐 7. VERIFICANDO ENDPOINTS DEL FRONTEND...\n');

        logger.info('   Endpoints esperados por el frontend:');
        logger.info('   - /api/stats (Panel de Control - KPIs)');
        logger.info('   - /api/hotspots/critical-points (Puntos Negros)');
        logger.info('   - /api/speed/violations (Velocidad)');
        logger.info('   - /api/vehicles (Lista de vehículos)');

        // Verificar que hay datos para estos endpoints
        const hayDatosStats = totalEventos > 0 && sesiones.length > 0;
        const hayDatosHotspots = eventosConCoordenadas > 0;
        const hayDatosVelocidad = totalViolaciones > 0;

        logger.info(`\n   Datos disponibles para endpoints:`);
        logger.info(`   - /api/stats: ${hayDatosStats ? '✅' : '❌'} (${totalEventos} eventos, ${sesiones.length} sesiones)`);
        logger.info(`   - /api/hotspots/critical-points: ${hayDatosHotspots ? '✅' : '❌'} (${eventosConCoordenadas} eventos con GPS)`);
        logger.info(`   - /api/speed/violations: ${hayDatosVelocidad ? '✅' : '❌'} (${totalViolaciones} violaciones)`);

        // ============================================
        // 8. RESUMEN FINAL
        // ============================================
        logger.info('\n📊 8. RESUMEN FINAL...\n');

        logger.info('   ✅ ARCHIVOS:');
        logger.info(`      - Estabilidad: ${archivosEstabilidad.length} archivo(s)`);
        logger.info(`      - GPS: ${archivosGPS.length} archivo(s)`);
        logger.info(`      - Rotativo: ${archivosRotativo.length} archivo(s)`);

        logger.info('\n   ✅ BASE DE DATOS:');
        logger.info(`      - Sesiones: ${sesiones.length}`);
        logger.info(`      - Eventos estabilidad: ${eventosFechaCount}`);
        logger.info(`      - Violaciones velocidad: ${totalViolaciones}`);
        logger.info(`      - Eventos con GPS: ${eventosConCoordenadas}`);

        logger.info('\n   ✅ FRONTEND:');
        logger.info(`      - Panel de Control: ${hayDatosStats ? '✅ Datos disponibles' : '❌ Sin datos'}`);
        logger.info(`      - Puntos Negros: ${hayDatosHotspots ? '✅ Datos disponibles' : '❌ Sin datos'}`);
        logger.info(`      - Velocidad: ${hayDatosVelocidad ? '✅ Datos disponibles' : '❌ Sin datos'}`);

        const todoCorrecto = hayDatosStats && hayDatosHotspots && hayDatosVelocidad && sesiones.length > 0;

        if (todoCorrecto) {
            logger.info('\n   ✅ SISTEMA COMPLETO Y FUNCIONAL');
        } else {
            logger.info('\n   ⚠️ ALGUNOS COMPONENTES REQUIEREN ATENCIÓN');
        }

        logger.info('\n' + '='.repeat(80));
        logger.info('✅ Auditoría completada\n');

    } catch (error: any) {
        logger.error('\n❌ Error en auditoría:', error.message);
        if (error.code) {
            logger.error('Código de error:', error.code);
        }
        process.exit(1);
    } finally {
        await prisma.$disconnect();
    }
}

// Ejecutar auditoría
auditoriaCompleta();
