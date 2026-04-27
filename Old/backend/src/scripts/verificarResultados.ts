/**
 * VERIFICACIÓN DE RESULTADOS DEL POST-PROCESAMIENTO
 * 
 * Script para verificar qué datos se procesaron correctamente:
 * - Violaciones de velocidad
 * - KPIs diarios
 * - Eventos de geocercas
 * - Datos generales de sesiones
 */

import { PrismaClient } from '@prisma/client';
import { logger } from '../utils/logger';

const prisma = new PrismaClient();

async function verificarResultados() {
  try {
    logger.info('\n========================================');
    logger.info('   VERIFICACIÓN DE POST-PROCESAMIENTO');
    logger.info('========================================\n');

    // 1. Buscar el vehículo
    const vehicle = await prisma.vehicle.findFirst({
      where: { identifier: 'DOBACK028' },
      select: { id: true, name: true, identifier: true }
    });

    if (!vehicle) {
      logger.info('❌ Vehículo DOBACK028 no encontrado');
      return;
    }

    logger.info(`✅ Vehículo encontrado: ${vehicle.name} (${vehicle.identifier})\n`);

    // 2. SESIONES
    logger.info('1. SESIONES PROCESADAS');
    logger.info('----------------------------------------');
    
    const sessions = await prisma.session.findMany({
      where: {
        vehicleId: vehicle.id,
        startTime: {
          gte: new Date('2025-09-30'),
          lt: new Date('2025-11-03')
        }
      },
      orderBy: { startTime: 'asc' }
    });

    logger.info(`Total de sesiones: ${sessions.length}`);
    if (sessions.length > 0) {
      logger.info(`Primera sesión: ${sessions[0].startTime.toISOString()}`);
      logger.info(`Última sesión: ${sessions[sessions.length - 1].startTime.toISOString()}`);
      
      // Agrupar por día
      const sessionsByDay = sessions.reduce((acc, session) => {
        const date = session.startTime.toISOString().split('T')[0];
        acc[date] = (acc[date] || 0) + 1;
        return acc;
      }, {} as Record<string, number>);
      
      logger.info(`\nDistribución por día:`);
      Object.entries(sessionsByDay)
        .sort(([a], [b]) => a.localeCompare(b))
        .forEach(([date, count]) => {
          logger.info(`  ${date}: ${count} sesiones`);
        });
    }

    // 3. DATOS GPS
    logger.info('\n2. DATOS GPS');
    logger.info('----------------------------------------');
    
    const gpsCount = await prisma.gpsMeasurement.count({
      where: {
        Session: {
          vehicleId: vehicle.id,
          startTime: {
            gte: new Date('2025-09-30'),
            lt: new Date('2025-11-03')
          }
        }
      }
    });

    logger.info(`Total de puntos GPS: ${gpsCount}`);
    logger.info(`Promedio por sesión: ${Math.round(gpsCount / sessions.length)}`);

    // 4. DATOS DE ESTABILIDAD
    logger.info('\n3. DATOS DE ESTABILIDAD');
    logger.info('----------------------------------------');
    
    const stabilityCount = await prisma.stabilityMeasurement.count({
      where: {
        Session: {
          vehicleId: vehicle.id,
          startTime: {
            gte: new Date('2025-09-30'),
            lt: new Date('2025-11-03')
          }
        }
      }
    });

    logger.info(`Total de mediciones: ${stabilityCount}`);
    logger.info(`Promedio por sesión: ${Math.round(stabilityCount / sessions.length)}`);

    // 5. SEGMENTOS OPERACIONALES
    logger.info('\n4. SEGMENTOS OPERACIONALES');
    logger.info('----------------------------------------');
    
    const operationalKeys = await prisma.operationalKey.findMany({
      where: {
        Session: {
          vehicleId: vehicle.id,
          startTime: {
            gte: new Date('2025-09-30'),
            lt: new Date('2025-11-03')
          }
        }
      }
    });

    if (operationalKeys.length > 0) {
      // Agrupar manualmente
      const grouped = operationalKeys.reduce((acc, key) => {
        if (!acc[key.keyType]) {
          acc[key.keyType] = { count: 0, totalSeconds: 0 };
        }
        acc[key.keyType].count++;
        acc[key.keyType].totalSeconds += key.duration || 0;
        return acc;
      }, {} as Record<number, { count: number; totalSeconds: number }>);
      
      Object.entries(grouped)
        .sort(([a], [b]) => Number(a) - Number(b))
        .forEach(([keyType, data]) => {
          const hours = data.totalSeconds / 3600;
          logger.info(`  Clave ${keyType}: ${data.count} segmentos, ${hours.toFixed(2)} horas`);
        });
    } else {
      logger.info('  ⚠️ No hay segmentos operacionales');
    }

    // 6. KPIs DIARIOS
    logger.info('\n5. KPIs DIARIOS');
    logger.info('----------------------------------------');
    
    try {
      const kpis: any[] = await prisma.$queryRaw`
        SELECT *
        FROM daily_kpi
        WHERE "vehicleId" = ${vehicle.id}::uuid
          AND date >= '2025-09-30'::date
          AND date < '2025-11-03'::date
        ORDER BY date ASC
      `;

      logger.info(`Total de días con KPIs: ${kpis.length}`);
      
      if (kpis.length > 0) {
        const totals = kpis.reduce((acc, kpi) => {
          acc.distanceKm += Number(kpi.totalDistanceKm) || 0;
          acc.timeInPark += Number(kpi.totalTimeInPark) || 0;
          acc.timeInWorkshop += Number(kpi.totalTimeInWorkshop) || 0;
          return acc;
        }, { distanceKm: 0, timeInPark: 0, timeInWorkshop: 0 });

        logger.info(`\nResumen:`);
        logger.info(`  Distancia total: ${totals.distanceKm.toFixed(2)} km`);
        logger.info(`  Tiempo en parque: ${(totals.timeInPark / 60).toFixed(2)} horas`);
        logger.info(`  Tiempo en taller: ${(totals.timeInWorkshop / 60).toFixed(2)} horas`);
        
        logger.info(`\nPrimeros 5 días con KPIs:`);
        kpis.slice(0, 5).forEach((kpi: any) => {
          const date = new Date(kpi.date).toISOString().split('T')[0];
          const distance = Number(kpi.totalDistanceKm) || 0;
          const parkTime = Number(kpi.totalTimeInPark) || 0;
          logger.info(`  ${date}: ${distance.toFixed(2)} km, ${(parkTime / 60).toFixed(2)}h parque`);
        });
      } else {
        logger.info('  ⚠️ No se encontraron KPIs calculados');
      }
    } catch (error) {
      logger.info('  ⚠️ Tabla daily_kpi no existe o no tiene datos');
    }

    // 7. VIOLACIONES DE VELOCIDAD (si existe la tabla)
    logger.info('\n6. VIOLACIONES DE VELOCIDAD');
    logger.info('----------------------------------------');
    
    try {
      // Intentar consultar la tabla speed_violations
      const violations: any[] = await prisma.$queryRaw`
        SELECT COUNT(*) as count
        FROM speed_violations sv
        JOIN "Session" s ON s.id = sv.session_id
        WHERE s."vehicleId" = ${vehicle.id}::uuid
          AND s."startTime" >= '2025-09-30'::timestamp
          AND s."startTime" < '2025-11-03'::timestamp
      `;
      
      if (violations && violations[0]) {
        logger.info(`Total de violaciones: ${violations[0].count}`);
      }
    } catch (error) {
      logger.info('  ⚠️ Tabla speed_violations no existe o no tiene datos');
    }

    // 8. EVENTOS DE GEOCERCAS
    logger.info('\n7. EVENTOS DE GEOCERCAS');
    logger.info('----------------------------------------');
    
    const geofenceEvents = await prisma.geofenceEvent.findMany({
      where: {
        vehicleId: vehicle.id,
        timestamp: {
          gte: new Date('2025-09-30'),
          lt: new Date('2025-11-03')
        }
      }
    });

    logger.info(`Total de eventos: ${geofenceEvents.length}`);
    
    if (geofenceEvents.length > 0) {
      const eventsByType = geofenceEvents.reduce((acc, event) => {
        acc[event.type] = (acc[event.type] || 0) + 1;
        return acc;
      }, {} as Record<string, number>);
      
      logger.info(`\nDistribución por tipo:`);
      Object.entries(eventsByType).forEach(([type, count]) => {
        logger.info(`  ${type}: ${count} eventos`);
      });
    } else {
      logger.info('  ⚠️ No se encontraron eventos de geocercas');
    }

    logger.info('\n========================================');
    logger.info('   FIN DE VERIFICACIÓN');
    logger.info('========================================\n');

  } catch (error: any) {
    logger.error('❌ Error durante la verificación:', error.message);
    throw error;
  } finally {
    await prisma.$disconnect();
  }
}

// Ejecutar
verificarResultados()
  .then(() => {
    logger.info('✅ Verificación completada');
    process.exit(0);
  })
  .catch((error) => {
    logger.error('❌ Error fatal:', error);
    process.exit(1);
  });

