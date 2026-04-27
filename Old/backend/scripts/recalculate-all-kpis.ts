import * as dotenv from 'dotenv';
import * as path from 'path';

// ORDEN ALINEADO CON env.ts (API) — dotenv no sobreescribe vars ya definidas,
// la primera carga gana. root/.env debe cargarse antes que backend/.env para
// que este script conecte a la misma BD que la API.
// __dirname = backend/scripts → rutas relativas al layout del repo:
dotenv.config({ path: path.join(__dirname, '../config.env') });  // backend/config.env
dotenv.config({ path: path.join(__dirname, '../../.env') });     // root/.env  ← DATABASE_URL activa
dotenv.config({ path: path.join(__dirname, '../.env') });        // backend/.env (override)

import { PrismaClient } from '@prisma/client';
import { AdvancedKPICalculationService } from '../src/services/AdvancedKPICalculationService';
import { invalidateCachesByOrganization } from '../src/services/UnifiedCacheService';
import { logger } from '../src/utils/logger';

const prisma = new PrismaClient();
const kpiService = new AdvancedKPICalculationService(prisma);

// Org ID: process.argv[2] o variable ORG_ID
// --from-date YYYY-MM-DD: solo recalcular KPIs desde esa fecha (opcional)
// Tras fix de conteo de eventos (resolveStabilitySeverityForEvent en AdvancedKPICalculationService),
// ejecutar para org afectada: npm run recalcular:kpis -- <orgId>
const args = process.argv.slice(2);
const fromDateIdx = args.indexOf('--from-date');
const fromDateStr = fromDateIdx >= 0 && args[fromDateIdx + 1] ? args[fromDateIdx + 1] : undefined;
const vehicleIdIdx = args.indexOf('--vehicle-id');
const vehicleIdFilter = vehicleIdIdx >= 0 && args[vehicleIdIdx + 1] ? args[vehicleIdIdx + 1] : undefined;
const orgIdFilter = args.find((a) => !a.startsWith('--') && a !== fromDateStr && a !== vehicleIdFilter) || process.env.ORG_ID;
const fromDate = fromDateStr
    ? (() => {
          const d = new Date(fromDateStr + 'T00:00:00.000Z');
          return isNaN(d.getTime()) ? undefined : d;
      })()
    : undefined;

async function recalculateAllKPIs() {
    try {
        logger.info(orgIdFilter
            ? `🔄 Iniciando recálculo de KPIs para org ${orgIdFilter}${fromDate ? ` desde ${fromDateStr}` : ''}...`
            : '🔄 Iniciando recálculo completo de KPIs...');

        // 1. Eliminar KPIs existentes (org, opcional fromDate, opcional vehicleId)
        const deleteWhere: { organizationId?: string; date?: { gte: Date }; vehicleId?: string } = orgIdFilter ? { organizationId: orgIdFilter } : {};
        if (fromDate) {
            deleteWhere.date = { gte: fromDate };
        }
        if (vehicleIdFilter) {
            deleteWhere.vehicleId = vehicleIdFilter;
        }
        logger.info(
            orgIdFilter
                ? fromDate
                    ? `🗑️ Eliminando KPIs existentes de la organización desde ${fromDateStr}...`
                    : '🗑️ Eliminando KPIs existentes de la organización...'
                : '🗑️ Eliminando KPIs existentes...'
        );
        const deletedCount = await prisma.advancedVehicleKPI.deleteMany({ where: deleteWhere });
        logger.info(`✅ Eliminados ${deletedCount.count} KPIs existentes`);

        // 2. Obtener organizaciones (una sola si se especificó org)
        const orgWhere = orgIdFilter ? { id: orgIdFilter } : {};
        const organizations = await prisma.organization.findMany({
            where: orgWhere,
            select: { id: true, name: true }
        });

        if (organizations.length === 0) {
            logger.error(orgIdFilter
                ? `❌ No se encontró la organización ${orgIdFilter}`
                : '❌ No hay organizaciones en la base de datos');
            return;
        }

        logger.info(`📊 Organizaciones a procesar: ${organizations.length}`);

        for (const org of organizations) {
            logger.info(`🏢 Procesando organización: ${org.name} (${org.id})`);

            // 3. Obtener vehículos de la organización (opcionalmente filtrados por vehicleId)
            const vehicleWhere = { organizationId: org.id } as { organizationId: string; id?: string };
            if (vehicleIdFilter) vehicleWhere.id = vehicleIdFilter;
            const vehicles = await prisma.vehicle.findMany({
                where: vehicleWhere,
                select: { id: true, name: true, licensePlate: true }
            });

            logger.info(`🚗 Vehículos a procesar: ${vehicles.length}${vehicleIdFilter ? ` (filtro: ${vehicleIdFilter})` : ''}`);

            for (const vehicle of vehicles) {
                logger.info(`🔧 Procesando vehículo: ${vehicle.name} (${vehicle.licensePlate})`);

                // 4. Obtener todas las fechas con sesiones para este vehículo
                const sessions = await prisma.session.findMany({
                    where: { vehicleId: vehicle.id },
                    select: { startTime: true },
                    orderBy: { startTime: 'asc' }
                });

                if (sessions.length === 0) {
                    logger.info(`⚠️ No hay sesiones para el vehículo ${vehicle.name}`);
                    continue;
                }

                // 5. Agrupar sesiones por fecha (filtrar por fromDate si aplica)
                const datesByDay = new Map<string, Date>();
                for (const session of sessions) {
                    const dateKey = session.startTime.toISOString().split('T')[0];
                    const sessionDate = new Date(session.startTime);
                    if (fromDate && sessionDate < fromDate) continue;
                    if (!datesByDay.has(dateKey)) {
                        datesByDay.set(dateKey, sessionDate);
                    }
                }

                logger.info(`📅 Fechas con sesiones: ${datesByDay.size}`);

                // 6. Recalcular KPIs para cada fecha
                let calculatedCount = 0;
                let errorCount = 0;

                for (const [dateKey, date] of datesByDay) {
                    try {
                        logger.info(`📊 Recalculando KPIs para ${vehicle.name} en ${dateKey}...`);

                        const kpiData = await kpiService.calculateAndStoreDailyKPIs(
                            vehicle.id,
                            date,
                            org.id
                        );

                        // Validar que los datos sean reales
                        if (validateKPIData(kpiData, vehicle.name, dateKey)) {
                            calculatedCount++;
                            logger.info(`✅ KPIs recalculados correctamente para ${vehicle.name} en ${dateKey}`);
                        } else {
                            logger.warn(`⚠️ KPIs con datos sospechosos para ${vehicle.name} en ${dateKey}`);
                            calculatedCount++;
                        }

                    } catch (error) {
                        errorCount++;
                        logger.error(`❌ Error recalculando KPIs para ${vehicle.name} en ${dateKey}:`, error);
                    }
                }

                logger.info(`📈 Resumen para ${vehicle.name}: ${calculatedCount} calculados, ${errorCount} errores`);
            }
        }

        // 7. Verificar resultados finales
        await verifyFinalResults(orgIdFilter);

        // 8. Invalidar caché de KPIs para las organizaciones procesadas
        for (const org of organizations) {
            const orgId = org.id;
            try {
                await invalidateCachesByOrganization(orgId);
                logger.info(`✅ Caché invalidada para organización ${orgId}`);
            } catch (cacheErr: any) {
                logger.warn(`⚠️ Error invalidando caché para ${orgId}: ${cacheErr?.message}`);
            }
        }

        logger.info('🎉 Recálculo de KPIs finalizado');

    } catch (error) {
        logger.error('💥 Error en el recálculo de KPIs:', error);
    } finally {
        await prisma.$disconnect();
    }
}

/**
 * Valida que los datos de KPI sean realistas
 */
function validateKPIData(kpiData: any, vehicleName: string, date: string): boolean {
    const issues: string[] = [];

    // Validar velocidades
    if (kpiData.maxVelocidadAlcanzada > 200) {
        issues.push(`Velocidad máxima muy alta: ${kpiData.maxVelocidadAlcanzada} km/h`);
    }

    if (kpiData.velocidadPromedio > 150) {
        issues.push(`Velocidad promedio muy alta: ${kpiData.velocidadPromedio} km/h`);
    }

    // Validar distancias
    if (kpiData.distanciaRecorrida > 1000) {
        issues.push(`Distancia muy alta: ${kpiData.distanciaRecorrida} km`);
    }

    // Validar tiempos
    const totalTime = kpiData.tiempoEnParque + kpiData.tiempoEnTaller + kpiData.tiempoFueraParque + kpiData.tiempoEnZonaSensible;
    if (totalTime > 1440) { // Más de 24 horas
        issues.push(`Tiempo total excesivo: ${totalTime} minutos`);
    }

    // Validar eventos
    if (kpiData.eventosCriticos > 100) {
        issues.push(`Demasiados eventos críticos: ${kpiData.eventosCriticos}`);
    }

    if (issues.length > 0) {
        logger.warn(`⚠️ Datos sospechosos para ${vehicleName} en ${date}:`, issues);
        return false;
    }

    return true;
}

async function verifyFinalResults(orgId?: string) {
    try {
        logger.info('🔍 Verificando resultados finales...');

        const whereFilter = orgId ? { organizationId: orgId } : {};

        // Estadísticas de los KPIs (filtrados por org si aplica)
        const stats = await prisma.advancedVehicleKPI.aggregate({
            where: whereFilter,
            _count: { id: true },
            _avg: {
                maxVelocidadAlcanzada: true,
                velocidadPromedio: true,
                distanciaRecorrida: true
            },
            _max: {
                maxVelocidadAlcanzada: true,
                velocidadPromedio: true,
                distanciaRecorrida: true
            }
        });

        logger.info('📊 Estadísticas finales de KPIs:');
        logger.info(`  - Total de KPIs: ${stats._count.id}`);
        logger.info(`  - Velocidad máxima promedio: ${stats._avg.maxVelocidadAlcanzada?.toFixed(2)} km/h`);
        logger.info(`  - Velocidad promedio: ${stats._avg.velocidadPromedio?.toFixed(2)} km/h`);
        logger.info(`  - Distancia promedio: ${stats._avg.distanciaRecorrida?.toFixed(2)} km`);
        logger.info(`  - Velocidad máxima registrada: ${stats._max.maxVelocidadAlcanzada?.toFixed(2)} km/h`);
        logger.info(`  - Distancia máxima registrada: ${stats._max.distanciaRecorrida?.toFixed(2)} km`);

        // Verificar si hay datos irreales
        const unrealisticSpeeds = await prisma.advancedVehicleKPI.count({
            where: { ...whereFilter, maxVelocidadAlcanzada: { gt: 200 } }
        });

        const unrealisticDistances = await prisma.advancedVehicleKPI.count({
            where: { ...whereFilter, distanciaRecorrida: { gt: 1000 } }
        });

        if (unrealisticSpeeds === 0 && unrealisticDistances === 0) {
            logger.info('✅ ¡Todos los KPIs tienen datos realistas!');
        } else {
            logger.warn(`⚠️ Aún hay ${unrealisticSpeeds} KPIs con velocidades irreales y ${unrealisticDistances} con distancias irreales`);
        }

    } catch (error) {
        logger.error('Error verificando resultados finales:', error);
    }
}

// Ejecutar el recálculo
recalculateAllKPIs().catch((e) => logger.error(e));