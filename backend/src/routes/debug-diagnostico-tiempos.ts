/**
 * 🔍 ENDPOINT DE DIAGNÓSTICO: Comparación de Tiempos por Clave
 * 
 * Compara los tiempos calculados por diferentes métodos para identificar discrepancias
 * 
 * GET /api/debug/diagnostico-tiempos?date=2025-12-07&vehicleId=XXX
 */

import { Request, Response, Router } from 'express';
import { prisma } from '../lib/prisma';
import { authenticate } from '../middleware/auth';
import { requireOrg } from '../middleware/requireOrg';
import { calcularTiemposPorClave } from '../services/keyCalculator';
import { kpiTimelineService } from '../services/kpis/KPITimelineService';
import { formatDuration } from '../utils/kpisTime';
import { logger } from '../utils/logger';

const router = Router();

function formatearTiempo(segundos: number): string {
    const horas = Math.floor(segundos / 3600);
    const minutos = Math.floor((segundos % 3600) / 60);
    const segs = Math.floor(segundos % 60);
    return `${horas.toString().padStart(2, '0')}:${minutos.toString().padStart(2, '0')}:${segs.toString().padStart(2, '0')}`;
}

router.get('/diagnostico-tiempos', authenticate, requireOrg, async (req: Request, res: Response) => {
    try {
        const organizationId = req.orgId;
        const dateStr = req.query.date as string; // YYYY-MM-DD
        const vehicleId = req.query.vehicleId as string;

        if (!dateStr) {
            return res.status(400).json({
                success: false,
                error: 'Parámetro date requerido (YYYY-MM-DD)'
            });
        }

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

        // 1. Buscar sesiones
        const sessionsWhere: Record<string, unknown> = {
            organizationId,
            startTime: {
                gte: dateFrom,
                lt: dateToExclusive
            }
        };

        if (vehicleId) {
            // Intentar buscar por identifier/name primero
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
                sessionsWhere.vehicleId = vehicle.id;
                logger.info(`✅ Vehículo encontrado: "${vehicleId}" -> ${vehicle.id} (${vehicle.identifier || vehicle.name})`);
            } else {
                sessionsWhere.vehicleId = vehicleId;
            }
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

        const sessionIds = sessions.map(s => s.id);

        logger.info(`📋 Sesiones encontradas: ${sessions.length}`, {
            sessionIds: sessionIds.slice(0, 5),
            vehicles: [...new Set(sessions.map(s => s.Vehicle?.identifier || s.Vehicle?.name || s.vehicleId))]
        });

        if (sessionIds.length === 0) {
            return res.json({
                success: true,
                data: {
                    error: 'No se encontraron sesiones para esta fecha/vehículo',
                    sessions: [],
                    methods: {}
                }
            });
        }

        // 2. Método 1: calcularTiemposPorClave (suma simple)
        const tiemposKeyCalculator = await calcularTiemposPorClave(sessionIds, dateFrom, dateToExclusive);

        // 3. Método 2: kpiTimelineService (Panel de Control)
        const vehicleIds = vehicleId ? [sessions[0].vehicleId] : [...new Set(sessions.map(s => s.vehicleId))];
        const timelineResult = await kpiTimelineService.getOperationalTimelineAggregation({
            organizationId,
            sessionIds,
            vehicleIds: vehicleIds.length > 0 ? vehicleIds : undefined,
            dateFrom,
            dateToExclusive
        });

        // 4. Método 3: Consulta directa SQL (sin recortes)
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
            tiemposDirectos[seg.clave] += seg.duracion_segundos;
        });

        // 5. Comparación
        const comparacion = {
            metodo1_calcularTiemposPorClave: {
                clave0: tiemposKeyCalculator.clave0_segundos,
                clave1: tiemposKeyCalculator.clave1_segundos,
                clave2: tiemposKeyCalculator.clave2_segundos,
                clave3: tiemposKeyCalculator.clave3_segundos,
                clave5: tiemposKeyCalculator.clave5_segundos,
                total: tiemposKeyCalculator.total_segundos
            },
            metodo2_kpiTimelineService: {
                clave0: timelineResult.durations[0],
                clave1: timelineResult.durations[1],
                clave2: timelineResult.durations[2],
                clave3: timelineResult.durations[3],
                clave5: timelineResult.durations[5],
                total: timelineResult.totalSeconds
            },
            metodo3_directoSQL: {
                clave0: tiemposDirectos[0],
                clave1: tiemposDirectos[1],
                clave2: tiemposDirectos[2],
                clave3: tiemposDirectos[3],
                clave5: tiemposDirectos[5],
                total: Object.values(tiemposDirectos).reduce((a, b) => a + b, 0)
            },
            diferencias: {
                metodo1_vs_metodo2: {
                    clave0: tiemposKeyCalculator.clave0_segundos - timelineResult.durations[0],
                    clave1: tiemposKeyCalculator.clave1_segundos - timelineResult.durations[1],
                    clave2: tiemposKeyCalculator.clave2_segundos - timelineResult.durations[2],
                    clave3: tiemposKeyCalculator.clave3_segundos - timelineResult.durations[3],
                    clave5: tiemposKeyCalculator.clave5_segundos - timelineResult.durations[5],
                    total: tiemposKeyCalculator.total_segundos - timelineResult.totalSeconds
                },
                metodo1_vs_metodo3: {
                    clave0: tiemposKeyCalculator.clave0_segundos - tiemposDirectos[0],
                    clave1: tiemposKeyCalculator.clave1_segundos - tiemposDirectos[1],
                    clave2: tiemposKeyCalculator.clave2_segundos - tiemposDirectos[2],
                    clave3: tiemposKeyCalculator.clave3_segundos - tiemposDirectos[3],
                    clave5: tiemposKeyCalculator.clave5_segundos - tiemposDirectos[5],
                    total: tiemposKeyCalculator.total_segundos - Object.values(tiemposDirectos).reduce((a, b) => a + b, 0)
                },
                metodo2_vs_metodo3: {
                    clave0: timelineResult.durations[0] - tiemposDirectos[0],
                    clave1: timelineResult.durations[1] - tiemposDirectos[1],
                    clave2: timelineResult.durations[2] - tiemposDirectos[2],
                    clave3: timelineResult.durations[3] - tiemposDirectos[3],
                    clave5: timelineResult.durations[5] - tiemposDirectos[5],
                    total: timelineResult.totalSeconds - Object.values(tiemposDirectos).reduce((a, b) => a + b, 0)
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

        // Formatear resultados para legibilidad
        const resultadosFormateados = {
            fecha: dateStr,
            sesiones: {
                total: sessions.length,
                ids: sessionIds,
                detalles: sessions.map(s => ({
                    id: s.id,
                    vehicleId: s.vehicleId,
                    vehicleIdentifier: s.Vehicle?.identifier || s.Vehicle?.name,
                    startTime: s.startTime.toISOString(),
                    endTime: s.endTime?.toISOString() || null
                }))
            },
            metodos: {
                metodo1_calcularTiemposPorClave: {
                    descripcion: 'Suma simple de segmentos (sin recortes por día)',
                    tiempos: {
                        clave0: {
                            segundos: comparacion.metodo1_calcularTiemposPorClave.clave0,
                            formateado: formatearTiempo(comparacion.metodo1_calcularTiemposPorClave.clave0),
                            formateadoPanel: formatDuration(comparacion.metodo1_calcularTiemposPorClave.clave0)
                        },
                        clave1: {
                            segundos: comparacion.metodo1_calcularTiemposPorClave.clave1,
                            formateado: formatearTiempo(comparacion.metodo1_calcularTiemposPorClave.clave1),
                            formateadoPanel: formatDuration(comparacion.metodo1_calcularTiemposPorClave.clave1)
                        },
                        clave2: {
                            segundos: comparacion.metodo1_calcularTiemposPorClave.clave2,
                            formateado: formatearTiempo(comparacion.metodo1_calcularTiemposPorClave.clave2),
                            formateadoPanel: formatDuration(comparacion.metodo1_calcularTiemposPorClave.clave2)
                        },
                        clave3: {
                            segundos: comparacion.metodo1_calcularTiemposPorClave.clave3,
                            formateado: formatearTiempo(comparacion.metodo1_calcularTiemposPorClave.clave3),
                            formateadoPanel: formatDuration(comparacion.metodo1_calcularTiemposPorClave.clave3)
                        },
                        clave5: {
                            segundos: comparacion.metodo1_calcularTiemposPorClave.clave5,
                            formateado: formatearTiempo(comparacion.metodo1_calcularTiemposPorClave.clave5),
                            formateadoPanel: formatDuration(comparacion.metodo1_calcularTiemposPorClave.clave5)
                        },
                        total: {
                            segundos: comparacion.metodo1_calcularTiemposPorClave.total,
                            formateado: formatearTiempo(comparacion.metodo1_calcularTiemposPorClave.total),
                            formateadoPanel: formatDuration(comparacion.metodo1_calcularTiemposPorClave.total)
                        }
                    }
                },
                metodo2_kpiTimelineService: {
                    descripcion: 'Panel de Control (con recortes por día)',
                    tiempos: {
                        clave0: {
                            segundos: comparacion.metodo2_kpiTimelineService.clave0,
                            formateado: formatearTiempo(comparacion.metodo2_kpiTimelineService.clave0),
                            formateadoPanel: formatDuration(comparacion.metodo2_kpiTimelineService.clave0),
                            cantidad: timelineResult.counts[0]
                        },
                        clave1: {
                            segundos: comparacion.metodo2_kpiTimelineService.clave1,
                            formateado: formatearTiempo(comparacion.metodo2_kpiTimelineService.clave1),
                            formateadoPanel: formatDuration(comparacion.metodo2_kpiTimelineService.clave1),
                            cantidad: timelineResult.counts[1]
                        },
                        clave2: {
                            segundos: comparacion.metodo2_kpiTimelineService.clave2,
                            formateado: formatearTiempo(comparacion.metodo2_kpiTimelineService.clave2),
                            formateadoPanel: formatDuration(comparacion.metodo2_kpiTimelineService.clave2),
                            cantidad: timelineResult.counts[2]
                        },
                        clave3: {
                            segundos: comparacion.metodo2_kpiTimelineService.clave3,
                            formateado: formatearTiempo(comparacion.metodo2_kpiTimelineService.clave3),
                            formateadoPanel: formatDuration(comparacion.metodo2_kpiTimelineService.clave3),
                            cantidad: timelineResult.counts[3]
                        },
                        clave5: {
                            segundos: comparacion.metodo2_kpiTimelineService.clave5,
                            formateado: formatearTiempo(comparacion.metodo2_kpiTimelineService.clave5),
                            formateadoPanel: formatDuration(comparacion.metodo2_kpiTimelineService.clave5),
                            cantidad: timelineResult.counts[5]
                        },
                        total: {
                            segundos: comparacion.metodo2_kpiTimelineService.total,
                            formateado: formatearTiempo(comparacion.metodo2_kpiTimelineService.total),
                            formateadoPanel: formatDuration(comparacion.metodo2_kpiTimelineService.total),
                            gaps: timelineResult.totalGapSeconds
                        }
                    }
                },
                metodo3_directoSQL: {
                    descripcion: 'Consulta SQL directa (sin recortes, sin filtros)',
                    tiempos: {
                        clave0: {
                            segundos: comparacion.metodo3_directoSQL.clave0,
                            formateado: formatearTiempo(comparacion.metodo3_directoSQL.clave0),
                            formateadoPanel: formatDuration(comparacion.metodo3_directoSQL.clave0)
                        },
                        clave1: {
                            segundos: comparacion.metodo3_directoSQL.clave1,
                            formateado: formatearTiempo(comparacion.metodo3_directoSQL.clave1),
                            formateadoPanel: formatDuration(comparacion.metodo3_directoSQL.clave1)
                        },
                        clave2: {
                            segundos: comparacion.metodo3_directoSQL.clave2,
                            formateado: formatearTiempo(comparacion.metodo3_directoSQL.clave2),
                            formateadoPanel: formatDuration(comparacion.metodo3_directoSQL.clave2)
                        },
                        clave3: {
                            segundos: comparacion.metodo3_directoSQL.clave3,
                            formateado: formatearTiempo(comparacion.metodo3_directoSQL.clave3),
                            formateadoPanel: formatDuration(comparacion.metodo3_directoSQL.clave3)
                        },
                        clave5: {
                            segundos: comparacion.metodo3_directoSQL.clave5,
                            formateado: formatearTiempo(comparacion.metodo3_directoSQL.clave5),
                            formateadoPanel: formatDuration(comparacion.metodo3_directoSQL.clave5)
                        },
                        total: {
                            segundos: comparacion.metodo3_directoSQL.total,
                            formateado: formatearTiempo(comparacion.metodo3_directoSQL.total),
                            formateadoPanel: formatDuration(comparacion.metodo3_directoSQL.total)
                        }
                    }
                }
            },
            diferencias: {
                metodo1_vs_metodo2: {
                    descripcion: 'Diferencia entre suma simple y Panel de Control (debe ser por recortes)',
                    diferencias: {
                        clave0: {
                            segundos: comparacion.diferencias.metodo1_vs_metodo2.clave0,
                            formateado: formatearTiempo(Math.abs(comparacion.diferencias.metodo1_vs_metodo2.clave0))
                        },
                        clave1: {
                            segundos: comparacion.diferencias.metodo1_vs_metodo2.clave1,
                            formateado: formatearTiempo(Math.abs(comparacion.diferencias.metodo1_vs_metodo2.clave1))
                        },
                        clave2: {
                            segundos: comparacion.diferencias.metodo1_vs_metodo2.clave2,
                            formateado: formatearTiempo(Math.abs(comparacion.diferencias.metodo1_vs_metodo2.clave2))
                        },
                        clave3: {
                            segundos: comparacion.diferencias.metodo1_vs_metodo2.clave3,
                            formateado: formatearTiempo(Math.abs(comparacion.diferencias.metodo1_vs_metodo2.clave3))
                        },
                        clave5: {
                            segundos: comparacion.diferencias.metodo1_vs_metodo2.clave5,
                            formateado: formatearTiempo(Math.abs(comparacion.diferencias.metodo1_vs_metodo2.clave5))
                        },
                        total: {
                            segundos: comparacion.diferencias.metodo1_vs_metodo2.total,
                            formateado: formatearTiempo(Math.abs(comparacion.diferencias.metodo1_vs_metodo2.total))
                        }
                    }
                }
            },
            segmentos: comparacion.segmentos
        };

        logger.info('✅ Diagnóstico completado', {
            sesiones: sessions.length,
            metodo1_total: comparacion.metodo1_calcularTiemposPorClave.total,
            metodo2_total: comparacion.metodo2_kpiTimelineService.total,
            metodo3_total: comparacion.metodo3_directoSQL.total,
            diferencia_metodo1_vs_2: comparacion.diferencias.metodo1_vs_metodo2.total
        });

        return res.json({
            success: true,
            data: resultadosFormateados
        });

    } catch (error: unknown) {
        logger.error('❌ Error en diagnóstico de tiempos:', error);
        return res.status(500).json({
            success: false,
            error: error instanceof Error ? error.message : 'Error desconocido'
        });
    }
});

export default router;
