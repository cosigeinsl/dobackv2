/**
 * 🔍 DIAGNÓSTICO PROFUNDO: Comparación de Tiempos por Clave
 * 
 * Compara los tiempos calculados por diferentes métodos:
 * 1. calcularTiemposPorClave() - Suma simple de segmentos
 * 2. buildTimelineAggregation() - Con recorte por día (Panel de Control)
 * 3. Cálculo directo desde BD - Para verificar
 * 
 * Uso: npx ts-node backend/src/scripts/diagnostico-tiempos-claves.ts
 */

import { prisma } from '../lib/prisma';
import { calcularTiemposPorClave } from '../services/keyCalculator';
import { kpiTimelineService } from '../services/kpis/KPITimelineService';
import { logger } from '../utils/logger';

interface DiagnosticoResult {
    metodo: string;
    clave0: number;
    clave1: number;
    clave2: number;
    clave3: number;
    clave5: number;
    total: number;
}

function formatearTiempo(segundos: number): string {
    const horas = Math.floor(segundos / 3600);
    const minutos = Math.floor((segundos % 3600) / 60);
    const segs = Math.floor(segundos % 60);
    return `${horas.toString().padStart(2, '0')}:${minutos.toString().padStart(2, '0')}:${segs.toString().padStart(2, '0')}`;
}

function formatearTiempoPanel(segundos: number): string {
    if (segundos < 0) segundos = 0;
    const totalMinutes = Math.floor(segundos / 60);
    const days = Math.floor(totalMinutes / (24 * 60));
    const hours = Math.floor((totalMinutes % (24 * 60)) / 60);
    const minutes = totalMinutes % 60;
    return `${days}d:${hours.toString().padStart(2, '0')}h:${minutes.toString().padStart(2, '0')}m`;
}

async function diagnosticoCompleto() {
    try {
        // Parámetros del día 07/12/25
        const dateStr = process.env.DATE || '2025-12-07';
        const vehicleId = process.env.VEHICLE_ID; // Opcional
        const organizationId = process.env.ORGANIZATION_ID || 'a5dfb0b4-c608-4a9e-b47b-d57a2e4d8c26';

        logger.info('\n🔍 DIAGNÓSTICO PROFUNDO DE TIEMPOS POR CLAVE');
        logger.info('='.repeat(80));
        logger.info(`📅 Fecha: ${dateStr}`);
        logger.info(`🏢 Organización: ${organizationId}\n`);

        // 1. Buscar sesiones del día
        const dateFrom = new Date(dateStr);
        dateFrom.setHours(0, 0, 0, 0);
        const dateToExclusive = new Date(dateStr);
        dateToExclusive.setDate(dateToExclusive.getDate() + 1);

        // Si hay vehicleId, buscar por identifier/name primero
        let realVehicleId: string | undefined = vehicleId;
        if (vehicleId) {
            const vehicle = await prisma.vehicle.findFirst({
                where: {
                    organizationId,
                    OR: [
                        { identifier: { equals: vehicleId, mode: 'insensitive' } },
                        { name: { equals: vehicleId, mode: 'insensitive' } },
                        { id: vehicleId }
                    ]
                },
                select: { id: true, identifier: true, name: true }
            });
            if (vehicle) {
                realVehicleId = vehicle.id;
                logger.info(`✅ Vehículo encontrado: "${vehicleId}" -> ${vehicle.id} (${vehicle.identifier || vehicle.name})`);
            }
        }

        logger.info('📋 PASO 1: Buscando sesiones en BD...');
        const sessionsWhere: Record<string, unknown> = {
            organizationId,
            startTime: {
                gte: dateFrom,
                lt: dateToExclusive
            }
        };
        if (realVehicleId) {
            sessionsWhere.vehicleId = realVehicleId;
        }
        const sessions = await prisma.session.findMany({
            where: sessionsWhere,
            select: {
                id: true,
                vehicleId: true,
                startTime: true,
                endTime: true,
                Vehicle: {
                    select: {
                        identifier: true,
                        name: true
                    }
                }
            },
            orderBy: {
                startTime: 'asc'
            }
        });

        logger.info(`   ✅ Encontradas ${sessions.length} sesiones`);
        if (sessions.length === 0) {
            logger.info('   ⚠️ No hay sesiones para esta fecha. Fin del diagnóstico.');
            return;
        }

        const sessionIds = sessions.map(s => s.id);
        const vehicleIds = realVehicleId ? [realVehicleId] : [...new Set(sessions.map(s => s.vehicleId))];

        logger.info(`   📊 Session IDs: ${sessionIds.slice(0, 5).join(', ')}${sessionIds.length > 5 ? '...' : ''}`);
        logger.info(`   🚗 Vehículos: ${vehicleIds.length} único(s) - ${vehicleIds.join(', ')}\n`);

        // 2. Consultar segmentos directamente desde BD
        logger.info('📋 PASO 2: Consultando segmentos directamente desde BD...');
        const segmentosBD = await prisma.$queryRaw<Array<{
            clave: number;
            startTime: Date;
            endTime: Date;
            sessionId: string;
        }>>`
            SELECT clave, "startTime", "endTime", "sessionId"
            FROM operational_state_segments
            WHERE "sessionId"::text = ANY(${sessionIds}::text[])
            ORDER BY "startTime" ASC
        `;

        logger.info(`   ✅ Encontrados ${segmentosBD.length} segmentos en BD\n`);

        // Calcular tiempos directos desde BD (sin recortes)
        const tiemposDirectosBD: Record<number, number> = { 0: 0, 1: 0, 2: 0, 3: 0, 5: 0 };
        segmentosBD.forEach(seg => {
            const duracion = (seg.endTime.getTime() - seg.startTime.getTime()) / 1000;
            const clave = seg.clave === 4 ? 5 : seg.clave;
            if ([0, 1, 2, 3, 5].includes(clave)) {
                tiemposDirectosBD[clave] += duracion;
            }
        });

        logger.info('📊 RESULTADO: Cálculo directo desde BD (sin recortes)');
        logger.info('-'.repeat(80));
        Object.entries(tiemposDirectosBD).forEach(([clave, segundos]) => {
            logger.info(`   Clave ${clave}: ${formatearTiempo(segundos)} (${segundos}s) = ${formatearTiempoPanel(segundos)}`);
        });
        const totalDirecto = Object.values(tiemposDirectosBD).reduce((a, b) => a + b, 0);
        logger.info(`   TOTAL: ${formatearTiempo(totalDirecto)} (${totalDirecto}s) = ${formatearTiempoPanel(totalDirecto)}\n`);

        // 3. Usar calcularTiemposPorClave()
        logger.info('📋 PASO 3: Calculando con calcularTiemposPorClave()...');
        const tiemposKeyCalculator = await calcularTiemposPorClave(sessionIds, dateFrom, dateToExclusive);

        logger.info('📊 RESULTADO: calcularTiemposPorClave()');
        logger.info('-'.repeat(80));
        logger.info(`   Clave 0: ${tiemposKeyCalculator.clave0_formateado} (${tiemposKeyCalculator.clave0_segundos}s) = ${formatearTiempoPanel(tiemposKeyCalculator.clave0_segundos)}`);
        logger.info(`   Clave 1: ${tiemposKeyCalculator.clave1_formateado} (${tiemposKeyCalculator.clave1_segundos}s) = ${formatearTiempoPanel(tiemposKeyCalculator.clave1_segundos)}`);
        logger.info(`   Clave 2: ${tiemposKeyCalculator.clave2_formateado} (${tiemposKeyCalculator.clave2_segundos}s) = ${formatearTiempoPanel(tiemposKeyCalculator.clave2_segundos)}`);
        logger.info(`   Clave 3: ${tiemposKeyCalculator.clave3_formateado} (${tiemposKeyCalculator.clave3_segundos}s) = ${formatearTiempoPanel(tiemposKeyCalculator.clave3_segundos)}`);
        logger.info(`   Clave 5: ${tiemposKeyCalculator.clave5_formateado} (${tiemposKeyCalculator.clave5_segundos}s) = ${formatearTiempoPanel(tiemposKeyCalculator.clave5_segundos)}`);
        logger.info(`   TOTAL: ${tiemposKeyCalculator.total_formateado} (${tiemposKeyCalculator.total_segundos}s) = ${formatearTiempoPanel(tiemposKeyCalculator.total_segundos)}\n`);

        // 4. Usar kpiTimelineService (Panel de Control)
        logger.info('📋 PASO 4: Calculando con kpiTimelineService.getOperationalTimelineAggregation() (Panel de Control)...');
        logger.info(`   Parámetros: organizationId=${organizationId}, sessionIds=${sessionIds.length}, vehicleIds=${vehicleIds.length}, dateFrom=${dateFrom.toISOString()}, dateToExclusive=${dateToExclusive.toISOString()}`);
        const timelineResult = await kpiTimelineService.getOperationalTimelineAggregation({
            organizationId,
            sessionIds,
            vehicleIds: vehicleIds.length > 0 ? vehicleIds : undefined,
            dateFrom,
            dateToExclusive
        });

        logger.info('📊 RESULTADO: kpiTimelineService (Panel de Control)');
        logger.info('-'.repeat(80));
        const { durations, counts, totalSeconds, totalGapSeconds } = timelineResult;
        logger.info(`   Clave 0: ${formatearTiempo(durations[0])} (${durations[0]}s) = ${formatearTiempoPanel(durations[0])} [${counts[0]} segmentos]`);
        logger.info(`   Clave 1: ${formatearTiempo(durations[1])} (${durations[1]}s) = ${formatearTiempoPanel(durations[1])} [${counts[1]} segmentos]`);
        logger.info(`   Clave 2: ${formatearTiempo(durations[2])} (${durations[2]}s) = ${formatearTiempoPanel(durations[2])} [${counts[2]} segmentos]`);
        logger.info(`   Clave 3: ${formatearTiempo(durations[3])} (${durations[3]}s) = ${formatearTiempoPanel(durations[3])} [${counts[3]} segmentos]`);
        logger.info(`   Clave 5: ${formatearTiempo(durations[5])} (${durations[5]}s) = ${formatearTiempoPanel(durations[5])} [${counts[5]} segmentos]`);
        logger.info(`   TOTAL: ${formatearTiempo(totalSeconds)} (${totalSeconds}s) = ${formatearTiempoPanel(totalSeconds)}`);
        logger.info(`   GAPS: ${formatearTiempo(totalGapSeconds)} (${totalGapSeconds}s) = ${formatearTiempoPanel(totalGapSeconds)}\n`);

        // 5. Comparación
        logger.info('📊 COMPARACIÓN DE RESULTADOS');
        logger.info('='.repeat(80));
        logger.info('Método                          | Clave 0    | Clave 1    | Clave 2    | Clave 3    | Clave 5    | Total');
        logger.info('-'.repeat(80));

        const resultados: DiagnosticoResult[] = [
            {
                metodo: 'Directo BD (sin recortes)',
                clave0: tiemposDirectosBD[0],
                clave1: tiemposDirectosBD[1],
                clave2: tiemposDirectosBD[2],
                clave3: tiemposDirectosBD[3],
                clave5: tiemposDirectosBD[5],
                total: totalDirecto
            },
            {
                metodo: 'calcularTiemposPorClave()',
                clave0: tiemposKeyCalculator.clave0_segundos,
                clave1: tiemposKeyCalculator.clave1_segundos,
                clave2: tiemposKeyCalculator.clave2_segundos,
                clave3: tiemposKeyCalculator.clave3_segundos,
                clave5: tiemposKeyCalculator.clave5_segundos,
                total: tiemposKeyCalculator.total_segundos
            },
            {
                metodo: 'kpiTimelineService (Panel)',
                clave0: durations[0],
                clave1: durations[1],
                clave2: durations[2],
                clave3: durations[3],
                clave5: durations[5],
                total: totalSeconds
            }
        ];

        resultados.forEach(r => {
            logger.info(
                `${r.metodo.padEnd(30)} | ${formatearTiempoPanel(r.clave0).padEnd(10)} | ${formatearTiempoPanel(r.clave1).padEnd(10)} | ${formatearTiempoPanel(r.clave2).padEnd(10)} | ${formatearTiempoPanel(r.clave3).padEnd(10)} | ${formatearTiempoPanel(r.clave5).padEnd(10)} | ${formatearTiempoPanel(r.total)}`
            );
        });

        // 6. Detalles de segmentos
        logger.info('\n📋 PASO 5: Detalles de segmentos por clave...');
        const segmentosPorClave: Record<number, typeof segmentosBD> = { 0: [], 1: [], 2: [], 3: [], 5: [] };
        segmentosBD.forEach(seg => {
            const clave = seg.clave === 4 ? 5 : seg.clave;
            if ([0, 1, 2, 3, 5].includes(clave)) {
                segmentosPorClave[clave].push(seg);
            }
        });

        Object.entries(segmentosPorClave).forEach(([clave, segs]) => {
            if (segs.length > 0) {
                logger.info(`\n   Clave ${clave} (${segs.length} segmentos):`);
                segs.slice(0, 10).forEach((seg, idx) => {
                    const duracion = (seg.endTime.getTime() - seg.startTime.getTime()) / 1000;
                    logger.info(`     ${idx + 1}. ${seg.startTime.toISOString()} → ${seg.endTime.toISOString()} = ${formatearTiempo(duracion)} (${duracion}s)`);
                });
                if (segs.length > 10) {
                    logger.info(`     ... y ${segs.length - 10} más`);
                }
            }
        });

        // 7. Verificar recortes por día
        logger.info('\n📋 PASO 6: Verificando recortes por día...');
        const segmentosRecortados: Array<{
            clave: number;
            original: { start: Date; end: Date; duracion: number };
            recortado: { start: Date; end: Date; duracion: number };
            diferencia: number;
        }> = [];

        segmentosBD.forEach(seg => {
            const clave = seg.clave === 4 ? 5 : seg.clave;
            if (![0, 1, 2, 3, 5].includes(clave)) return;

            const originalStart = seg.startTime;
            const originalEnd = seg.endTime;
            const originalDuracion = (originalEnd.getTime() - originalStart.getTime()) / 1000;

            // Recortar al día
            const recortadoStart = originalStart < dateFrom ? dateFrom : originalStart;
            const recortadoEnd = originalEnd > dateToExclusive ? dateToExclusive : originalEnd;
            const recortadoDuracion = Math.max((recortadoEnd.getTime() - recortadoStart.getTime()) / 1000, 0);

            if (Math.abs(originalDuracion - recortadoDuracion) > 1) {
                segmentosRecortados.push({
                    clave,
                    original: { start: originalStart, end: originalEnd, duracion: originalDuracion },
                    recortado: { start: recortadoStart, end: recortadoEnd, duracion: recortadoDuracion },
                    diferencia: originalDuracion - recortadoDuracion
                });
            }
        });

        if (segmentosRecortados.length > 0) {
            logger.info(`   ⚠️ Encontrados ${segmentosRecortados.length} segmentos que se recortan al día:`);
            segmentosRecortados.slice(0, 5).forEach((seg, idx) => {
                logger.info(`     ${idx + 1}. Clave ${seg.clave}:`);
                logger.info(`        Original: ${formatearTiempo(seg.original.duracion)} (${seg.original.start.toISOString()} → ${seg.original.end.toISOString()})`);
                logger.info(`        Recortado: ${formatearTiempo(seg.recortado.duracion)} (${seg.recortado.start.toISOString()} → ${seg.recortado.end.toISOString()})`);
                logger.info(`        Diferencia: ${formatearTiempo(seg.diferencia)} (${seg.diferencia}s)`);
            });
            if (segmentosRecortados.length > 5) {
                logger.info(`     ... y ${segmentosRecortados.length - 5} más`);
            }
        } else {
            logger.info('   ✅ No hay segmentos que se recorten (todos están dentro del día)');
        }

        // 8. Resumen final
        logger.info('\n📊 RESUMEN FINAL');
        logger.info('='.repeat(80));
        logger.info('✅ Cálculo directo BD: Suma todos los segmentos completos');
        logger.info('✅ calcularTiemposPorClave(): Suma segmentos con filtro de fecha');
        logger.info('✅ kpiTimelineService: Recorta segmentos a límites del día (Panel de Control)');
        logger.info('\n💡 CONCLUSIÓN:');
        const diffKeyCalc = Math.abs(tiemposKeyCalculator.total_segundos - totalDirecto);
        const diffTimeline = Math.abs(totalSeconds - totalDirecto);

        if (diffKeyCalc < 1 && diffTimeline < 1) {
            logger.info('   ✅ Todos los métodos dan el mismo resultado (diferencia < 1s)');
        } else {
            logger.info(`   ⚠️ Hay diferencias:`);
            logger.info(`      - Directo BD vs calcularTiemposPorClave(): ${diffKeyCalc}s`);
            logger.info(`      - Directo BD vs kpiTimelineService: ${diffTimeline}s`);

            if (diffTimeline > diffKeyCalc) {
                logger.info(`   💡 La diferencia viene del recorte por día en kpiTimelineService`);
            }
        }

    } catch (error: unknown) {
        logger.error('❌ Error en diagnóstico:', error);
        logger.error('Error en diagnóstico de tiempos', error);
    } finally {
        await prisma.$disconnect();
    }
}

// Ejecutar
diagnosticoCompleto().catch((err) => logger.error(err));
