/**
 * KPI Diagnostics Service
 *
 * Compares three KPI calculation methods for operational time per key:
 *   1. calcularTiemposPorClave  — simple sum, no day clipping
 *   2. kpiTimelineService       — Panel de Control (with day clipping)
 *   3. Direct SQL query         — raw segments, no filters
 *
 * @version 1.0
 */

import { Prisma } from '@prisma/client';
import { prisma } from '../../lib/prisma';
import { logger } from '../../utils/logger';
import { kpisRepository } from '../../repositories/KPIsRepository';
import { calcularTiemposPorClave } from '../keyCalculator';
import { kpiTimelineService } from '../kpis/KPITimelineService';
import { formatDuration } from '../../utils/kpisTime';

// Local pure utility — mirrors the same helper in debug.ts
function formatearTiempo(segundos: number): string {
    const horas = Math.floor(segundos / 3600);
    const minutos = Math.floor((segundos % 3600) / 60);
    const segs = Math.floor(segundos % 60);
    return `${horas.toString().padStart(2, '0')}:${minutos.toString().padStart(2, '0')}:${segs.toString().padStart(2, '0')}`;
}

export interface KPIDiagnosticsParams {
    organizationId: string;
    dateStr: string;
    vehicleId?: string;
}

export interface KPIDiagnosticsResult {
    fecha: string;
    sesiones: {
        total: number;
        ids: string[];
        detalles: Array<{
            id: string;
            vehicleId: string;
            vehicleIdentifier: string | undefined;
            startTime: string;
            endTime: string | null;
        }>;
    };
    metodos: {
        metodo1_calcularTiemposPorClave: {
            descripcion: string;
            tiempos: Record<string, { segundos: number; formateado: string; formateadoPanel: string }>;
        };
        metodo2_kpiTimelineService: {
            descripcion: string;
            tiempos: Record<string, { segundos: number; formateado: string; formateadoPanel: string; cantidad?: number; gaps?: number }>;
        };
        metodo3_directoSQL: {
            descripcion: string;
            tiempos: Record<string, { segundos: number; formateado: string; formateadoPanel: string }>;
        };
    };
    diferencias: {
        metodo1_vs_metodo2: {
            descripcion: string;
            diferencias: Record<string, { segundos: number; formateado: string }>;
        };
    };
    segmentos: {
        total: number;
        porClave: Record<number, number>;
        muestra: Array<{
            clave: number;
            startTime: string;
            endTime: string;
            duracion_segundos: number;
            duracion_formateado: string;
        }>;
    };
}

class KPIDiagnosticsService {
    async compare(params: KPIDiagnosticsParams): Promise<KPIDiagnosticsResult | { error: string; sessions: never[]; methods: Record<string, never> }> {
        const { organizationId, dateStr, vehicleId } = params;

        const dateFrom = new Date(dateStr);
        dateFrom.setHours(0, 0, 0, 0);
        const dateToExclusive = new Date(dateStr);
        dateToExclusive.setDate(dateToExclusive.getDate() + 1);

        logger.info('🔍 DIAGNÓSTICO: Iniciando comparación de tiempos', {
            organizationId,
            dateStr,
            vehicleId,
            dateFrom: dateFrom.toISOString(),
            dateToExclusive: dateToExclusive.toISOString()
        });

        // 1. Resolve vehicle filter
        let vehicleFilter: string | undefined;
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
                vehicleFilter = vehicle.id;
                logger.info(`✅ Vehículo encontrado: "${vehicleId}" -> ${vehicle.id} (${vehicle.identifier || vehicle.name})`);
            } else {
                vehicleFilter = vehicleId;
            }
        }

        // 2. Fetch sessions
        const sessions = await prisma.session.findMany({
            where: {
                organizationId,
                startTime: { gte: dateFrom, lt: dateToExclusive },
                ...(vehicleFilter ? { vehicleId: vehicleFilter } : {})
            },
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
            orderBy: { startTime: 'asc' }
        });

        const sessionIds = sessions.map(s => s.id);

        logger.info(`📋 Sesiones encontradas: ${sessions.length}`, {
            sessionIds: sessionIds.slice(0, 5),
            vehicles: [...new Set(sessions.map(s => s.Vehicle?.identifier || s.Vehicle?.name || s.vehicleId))]
        });

        if (sessionIds.length === 0) {
            return {
                error: 'No se encontraron sesiones para esta fecha/vehículo',
                sessions: [],
                methods: {}
            };
        }

        // 3. Method 1: calcularTiemposPorClave (simple sum)
        const tiemposKeyCalculator = await calcularTiemposPorClave(sessionIds, dateFrom, dateToExclusive);

        // 4. Method 2: kpiTimelineService (Panel de Control)
        const vehicleIds = vehicleId
            ? [sessions[0].vehicleId]
            : [...new Set(sessions.map(s => s.vehicleId))];

        const timelineResult = await kpiTimelineService.getOperationalTimelineAggregation({
            organizationId,
            sessionIds,
            vehicleIds: vehicleIds.length > 0 ? vehicleIds : undefined,
            dateFrom,
            dateToExclusive
        });

        // 5. Method 3: Direct SQL (no clipping)
        const segmentosDirectos = await prisma.$queryRaw<Array<{
            clave: number;
            startTime: Date;
            endTime: Date;
            duracion_segundos: number;
        }>>`
            SELECT
                CASE WHEN clave = 4 THEN 5 ELSE clave END as clave,
                "startTime",
                COALESCE("endTime", "startTime") as "endTime",
                EXTRACT(EPOCH FROM (COALESCE("endTime", "startTime") - "startTime")) as duracion_segundos
            FROM operational_state_segments
            WHERE "sessionId"::text = ANY(${sessionIds}::text[])
            ORDER BY "startTime" ASC
        `;

        const tiemposDirectos: Record<number, number> = { 0: 0, 1: 0, 2: 0, 3: 0, 5: 0 };
        segmentosDirectos.forEach(seg => {
            tiemposDirectos[seg.clave] = (tiemposDirectos[seg.clave] ?? 0) + seg.duracion_segundos;
        });

        // 6. Build comparison
        const m1 = {
            clave0: tiemposKeyCalculator.clave0_segundos,
            clave1: tiemposKeyCalculator.clave1_segundos,
            clave2: tiemposKeyCalculator.clave2_segundos,
            clave3: tiemposKeyCalculator.clave3_segundos,
            clave5: tiemposKeyCalculator.clave5_segundos,
            total: tiemposKeyCalculator.total_segundos
        };
        const m2 = {
            clave0: timelineResult.durations[0],
            clave1: timelineResult.durations[1],
            clave2: timelineResult.durations[2],
            clave3: timelineResult.durations[3],
            clave5: timelineResult.durations[5],
            total: timelineResult.totalSeconds
        };
        const m3 = {
            clave0: tiemposDirectos[0],
            clave1: tiemposDirectos[1],
            clave2: tiemposDirectos[2],
            clave3: tiemposDirectos[3],
            clave5: tiemposDirectos[5],
            total: Object.values(tiemposDirectos).reduce((a, b) => a + b, 0)
        };

        const buildTiempos = (vals: Record<string, number>, extraPerKey?: Record<string, unknown>) => {
            const keys = ['clave0', 'clave1', 'clave2', 'clave3', 'clave5', 'total'];
            return Object.fromEntries(keys.map(k => [k, {
                segundos: vals[k],
                formateado: formatearTiempo(vals[k]),
                formateadoPanel: formatDuration(vals[k]),
                ...(extraPerKey?.[k] ?? {})
            }]));
        };

        logger.info('✅ Diagnóstico completado', {
            sesiones: sessions.length,
            metodo1_total: m1.total,
            metodo2_total: m2.total,
            metodo3_total: m3.total,
            diferencia_metodo1_vs_2: m1.total - m2.total
        });

        return {
            fecha: dateStr,
            sesiones: {
                total: sessions.length,
                ids: sessionIds,
                detalles: sessions.map(s => ({
                    id: s.id,
                    vehicleId: s.vehicleId,
                    vehicleIdentifier: s.Vehicle?.identifier || s.Vehicle?.name,
                    startTime: s.startTime!.toISOString(),
                    endTime: s.endTime?.toISOString() || null
                }))
            },
            metodos: {
                metodo1_calcularTiemposPorClave: {
                    descripcion: 'Suma simple de segmentos (sin recortes por día)',
                    tiempos: buildTiempos(m1)
                },
                metodo2_kpiTimelineService: {
                    descripcion: 'Panel de Control (con recortes por día)',
                    tiempos: buildTiempos(m2, {
                        clave0: { cantidad: timelineResult.counts[0] },
                        clave1: { cantidad: timelineResult.counts[1] },
                        clave2: { cantidad: timelineResult.counts[2] },
                        clave3: { cantidad: timelineResult.counts[3] },
                        clave5: { cantidad: timelineResult.counts[5] },
                        total: { gaps: timelineResult.totalGapSeconds }
                    })
                },
                metodo3_directoSQL: {
                    descripcion: 'Consulta SQL directa (sin recortes, sin filtros)',
                    tiempos: buildTiempos(m3)
                }
            },
            diferencias: {
                metodo1_vs_metodo2: {
                    descripcion: 'Diferencia entre suma simple y Panel de Control (debe ser por recortes)',
                    diferencias: Object.fromEntries(
                        ['clave0', 'clave1', 'clave2', 'clave3', 'clave5', 'total'].map(k => [k, {
                            segundos: m1[k as keyof typeof m1] - m2[k as keyof typeof m2],
                            formateado: formatearTiempo(Math.abs(m1[k as keyof typeof m1] - m2[k as keyof typeof m2]))
                        }])
                    )
                }
            },
            segmentos: {
                total: segmentosDirectos.length,
                porClave: {
                    0: segmentosDirectos.filter(s => s.clave === 0).length,
                    1: segmentosDirectos.filter(s => s.clave === 1).length,
                    2: segmentosDirectos.filter(s => s.clave === 2).length,
                    3: segmentosDirectos.filter(s => s.clave === 3).length,
                    5: segmentosDirectos.filter(s => s.clave === 5).length
                },
                muestra: segmentosDirectos.slice(0, 20).map(s => ({
                    clave: s.clave,
                    startTime: s.startTime.toISOString(),
                    endTime: s.endTime.toISOString(),
                    duracion_segundos: s.duracion_segundos,
                    duracion_formateado: formatearTiempo(s.duracion_segundos)
                }))
            }
        };
    }
}

export const kpiDiagnosticsService = new KPIDiagnosticsService();
