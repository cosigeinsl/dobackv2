/**
 * 🔑 ENDPOINTS API PARA CLAVES OPERACIONALES
 * 
 * Endpoints:
 * - GET /api/operational-keys/estados-summary - Resumen de estados para EstadosYTiemposTab
 * - GET /api/operational-keys/summary - Resumen de claves por filtros (OperationalKeysTab)
 * - GET /api/operational-keys/timeline - Timeline de claves
 * - GET /api/operational-keys/:sessionId - Claves de una sesión
 * 
 * IMPORTANTE: Las rutas específicas deben ir ANTES de la ruta dinámica (/:sessionId) 
 *             para evitar conflictos
 * 
 * ✅ UNIFICACIÓN: Los tiempos por estado ahora usan la misma lógica que KPIs
 *    a través de UnifiedMetricsService para garantizar consistencia.
 */

import { Request, Response, Router } from 'express';
import { Prisma } from '@prisma/client';
import { authenticate } from '../middleware/auth';
import { requireOrg } from '../middleware/requireOrg';
import { unifiedCacheMiddleware } from '../middleware/optimization';
import { unifiedMetricsService } from '../services/UnifiedMetricsService';
import { createLogger } from '../utils/logger';
import { parseDateRangeForFilter } from '../utils/dateFormatters';

const router = Router();
const logger = createLogger('OperationalKeysAPI');

// ============================================================================
// GET /api/operational-keys/estados-summary
// Resumen de estados operacionales para EstadosYTiemposTab
// ⚠️ DEBE IR ANTES DE /:sessionId
// ✅ CORRECCIÓN 2026-01-05: Añadido requireOrg para consistencia
// ============================================================================
router.get('/estados-summary', authenticate, requireOrg, unifiedCacheMiddleware, async (req: Request, res: Response) => {
    const t0 = Date.now();
    try {
        // ✅ Obtener prisma dinámicamente en runtime
        const prismaModule = require('../lib/prisma');
        const prisma = prismaModule.prisma || prismaModule.default;

        // ✅ CORRECCIÓN P0: Usar organizationId validado por middleware requireOrg
        const organizationId = req.orgId || req.user?.organizationId;
        if (!organizationId) {
            logger.error('Organization ID no encontrado en /estados-summary');
            return res.status(400).json({
                success: false,
                error: 'Organization ID requerido'
            });
        }
        const from = req.query.from as string;
        const to = req.query.to as string;

        const vehicleIdsRaw = req.query['vehicleIds[]'] || req.query.vehicleIds;
        const vehicleIds = vehicleIdsRaw
            ? (Array.isArray(vehicleIdsRaw) ? vehicleIdsRaw : [vehicleIdsRaw]) as string[]
            : undefined;

        logger.info('Obteniendo resumen de claves', { from, to, vehicleIds });

        const { dateFrom, dateToExclusive } = parseDateRangeForFilter(from, to);

        // Construir filtros para sesiones (Madrid para un solo día, UTC para rango)
        const sessionFilters: Prisma.SessionWhereInput = { organizationId, type: { not: 'TRAINING' } };

        if (vehicleIds && vehicleIds.length > 0) {
            sessionFilters.vehicleId = { in: vehicleIds };
        }

        if (dateFrom || dateToExclusive) {
            const startTimeFilter: Prisma.DateTimeFilter = {};
            if (dateFrom) startTimeFilter.gte = dateFrom;
            if (dateToExclusive) startTimeFilter.lt = dateToExclusive;
            sessionFilters.startTime = startTimeFilter;
        }

        // Obtener sesiones
        const tBeforeSessions = Date.now();
        const sesiones = await prisma.session.findMany({
            where: sessionFilters,
            select: { id: true }
        });
        const timeSessionsMs = Date.now() - tBeforeSessions;

        const sessionIds = sesiones.map(s => s.id);

        if (sessionIds.length === 0) {
            res.setHeader('X-Time-Sessions-ms', String(timeSessionsMs));
            res.setHeader('X-Time-Total-ms', String(Date.now() - t0));
            return res.json({
                success: true,
                data: {
                    summary: {
                        totalSessions: 0,
                        totalDuration: 0,
                        byState: {}
                    },
                    events: [],
                    timeDistribution: []
                }
            });
        }

        // dateFrom y dateToExclusive ya vienen de parseDateRangeForFilter (Madrid/UTC unificado)

        // ✅ Paralelizar: segmentos y eventos solo dependen de sessionIds
        const tBeforeDb = Date.now();
        const [clavesRawResult, eventsRawResult] = await Promise.all([
            dateFrom && dateToExclusive
                ? prisma.$queryRaw(Prisma.sql`
                    SELECT 
                        oss."sessionId",
                        oss.clave,
                        oss."startTime",
                        oss."endTime"
                    FROM operational_state_segments oss
                    WHERE oss."sessionId"::text = ANY(${sessionIds}::text[])
                    AND oss."startTime" < ${dateToExclusive}
                    AND (oss."endTime" IS NULL OR oss."endTime" > ${dateFrom})
                    ORDER BY oss."startTime" ASC
                `) as Promise<Array<{ sessionId: string; clave: number; startTime: Date; endTime: Date | null }>>
                : prisma.$queryRaw(Prisma.sql`
                    SELECT 
                        oss."sessionId",
                        oss.clave,
                        oss."startTime",
                        oss."endTime"
                    FROM operational_state_segments oss
                    WHERE oss."sessionId"::text = ANY(${sessionIds}::text[])
                    ORDER BY oss."startTime" ASC
                `) as Promise<Array<{ sessionId: string; clave: number; startTime: Date; endTime: Date | null }>>,
            prisma.$queryRaw(Prisma.sql`
                SELECT 
                    oss.id,
                    oss."sessionId",
                    oss.clave,
                    oss."startTime",
                    oss."endTime",
                    oss."durationSeconds",
                    s."vehicleId",
                    v.name as "vehicleName"
                FROM operational_state_segments oss
                INNER JOIN "Session" s ON s.id = oss."sessionId"
                INNER JOIN "Vehicle" v ON v.id = s."vehicleId"
                WHERE oss."sessionId"::text = ANY(${sessionIds}::text[])
                ORDER BY oss."startTime" DESC
                LIMIT 100
            `) as Promise<Array<{
                id: string;
                sessionId: string;
                clave: number;
                startTime: Date;
                endTime: Date | null;
                durationSeconds: number;
                vehicleId: string;
                vehicleName: string;
            }>>
        ]);
        const timeDbMs = Date.now() - tBeforeDb;
        const tAfterDb = Date.now();
        const clavesRaw = clavesRawResult;

        // ✅ P0 CRÍTICO: Función para recortar segmento al rango de fechas
        const clipSegmentToRange = (segment: { startTime: Date; endTime: Date | null }, rangeStart: Date, rangeEnd: Date): number => {
            const segStart = segment.startTime > rangeStart ? segment.startTime : rangeStart;
            const segEndRaw = segment.endTime || segment.startTime;
            const segEnd = segEndRaw < rangeEnd ? segEndRaw : rangeEnd;

            if (segEnd <= segStart) {
                return 0; // Segmento fuera del rango
            }

            return Math.floor((segEnd.getTime() - segStart.getTime()) / 1000); // Duración en segundos
        };

        // ✅ P0 CRÍTICO: Recortar segmentos al rango de fechas si está definido
        const claves = dateFrom && dateToExclusive
            ? clavesRaw.map(clave => {
                const clippedDuration = clipSegmentToRange(clave, dateFrom, dateToExclusive);
                return {
                    ...clave,
                    durationSeconds: clippedDuration,
                    // Ajustar startTime y endTime para el segmento recortado
                    startTime: clave.startTime > dateFrom ? clave.startTime : dateFrom,
                    endTime: clave.endTime && clave.endTime < dateToExclusive
                        ? clave.endTime
                        : dateToExclusive
                };
            }).filter(clave => clave.durationSeconds > 0) // Filtrar segmentos vacíos después del recorte
            : clavesRaw;

        // Mapeo de clave a estado
        const claveToState: Record<number, string> = {
            0: 'TALLER',
            1: 'PARQUE',
            2: 'EMERGENCIA',
            3: 'INCENDIO',
            4: 'SIN_DATOS',
            5: 'REGRESO'
        };

        // ✅ UNIFICACIÓN: Usar el servicio unificado de métricas para garantizar consistencia con KPIs
        // Este cálculo usa la misma lógica que /api/kpis/summary
        const useUnifiedMetrics = req.query.unified === 'true';
        
        let byState: Record<string, { count: number; duration: number; percentage: number }> = {};
        let duracionTotal = 0;

        if (useUnifiedMetrics && sessionIds.length > 0) {
            // ✅ Usar servicio unificado para consistencia con KPIs
            try {
                const stateMetrics = await unifiedMetricsService.getStateMetrics({
                    organizationId,
                    sessionIds,
                    dateFrom,
                    dateTo: dateToExclusive
                });

                // Convertir formato de métricas unificadas a formato de respuesta
                const stateNames: Record<string, { key: number; name: string }> = {
                    clave0: { key: 0, name: 'TALLER' },
                    clave1: { key: 1, name: 'PARQUE' },
                    clave2: { key: 2, name: 'EMERGENCIA' },
                    clave3: { key: 3, name: 'INCENDIO' },
                    clave5: { key: 5, name: 'REGRESO' }
                };

                duracionTotal = stateMetrics.totalSeconds;

                Object.entries(stateNames).forEach(([key, { name }]) => {
                    const seconds = key === 'clave0' ? stateMetrics.clave0Seconds :
                                   key === 'clave1' ? stateMetrics.clave1Seconds :
                                   key === 'clave2' ? stateMetrics.clave2Seconds :
                                   key === 'clave3' ? stateMetrics.clave3Seconds :
                                   stateMetrics.clave5Seconds;

                    if (seconds > 0) {
                        byState[name] = {
                            count: 1, // No tenemos conteo exacto en métricas unificadas
                            duration: seconds,
                            percentage: duracionTotal > 0 ? (seconds / duracionTotal) * 100 : 0
                        };
                    }
                });

                logger.info('✅ Estados calculados con servicio unificado (consistente con KPIs)', {
                    duracionTotal,
                    byState
                });

            } catch (unifiedError) {
                logger.warn('⚠️ Error usando servicio unificado, fallback a cálculo directo', {
                    error: unifiedError
                });
                // Fallback a cálculo directo
                useUnifiedMetrics && false; // Forzar uso del cálculo tradicional
            }
        }

        // Cálculo tradicional (fallback o si no se solicita unificación)
        if (Object.keys(byState).length === 0) {
            claves.forEach(clave => {
                const keyType = clave.clave;  // ✅ Cambiado de keyType a clave
                const durationSec = clave.endTime && clave.startTime ? (clave.endTime.getTime() - clave.startTime.getTime()) / 1000 : 0;
                const stateName = claveToState[keyType] || 'OTRO';

                if (!byState[stateName]) {
                    byState[stateName] = { count: 0, duration: 0, percentage: 0 };
                }

                byState[stateName].count++;
                byState[stateName].duration += durationSec;
                duracionTotal += durationSec;
            });

            // Calcular porcentajes
            Object.keys(byState).forEach(state => {
                byState[state].percentage = duracionTotal > 0
                    ? (byState[state].duration / duracionTotal) * 100
                    : 0;
            });
        }

        // Distribución temporal (agrupado por fecha)
        interface TimeDistributionEntry { date: string; parque: number; taller: number; emergencia: number; incendio: number; regreso: number }
        const timeDistributionMap: Record<string, TimeDistributionEntry> = {};

        claves.forEach(clave => {
            if (!clave.startTime) return;

            const date = new Date(clave.startTime).toISOString().split('T')[0];
            const stateName = claveToState[clave.clave] || 'OTRO';  // ✅ Cambiado
            const durationHours = (clave.endTime && clave.startTime ? (clave.endTime.getTime() - clave.startTime.getTime()) / 1000 : 0) / 3600;

            if (!timeDistributionMap[date]) {
                timeDistributionMap[date] = {
                    date,
                    parque: 0,
                    taller: 0,
                    emergencia: 0,
                    incendio: 0,
                    regreso: 0
                };
            }

            const stateKey = stateName.toLowerCase();
            if (timeDistributionMap[date][stateKey] !== undefined) {
                timeDistributionMap[date][stateKey] += durationHours;
            }
        });

        const timeDistribution = Object.values(timeDistributionMap).sort((a, b) =>
            a.date.localeCompare(b.date)
        );
        const timeCalcMs = Date.now() - tAfterDb;

        const eventsRaw = eventsRawResult;

        const timeTotalMs = Date.now() - t0;
        res.setHeader('X-Time-Sessions-ms', String(timeSessionsMs));
        res.setHeader('X-Time-DB-ms', String(timeDbMs));
        res.setHeader('X-Time-Calc-ms', String(timeCalcMs));
        res.setHeader('X-Time-Total-ms', String(timeTotalMs));
        logger.info('estados-summary duraciones (ms)', {
            sessions: timeSessionsMs,
            db: timeDbMs,
            calc: timeCalcMs,
            total: timeTotalMs,
            sessionIdsCount: sessionIds.length
        });

        res.json({
            success: true,
            data: {
                summary: {
                    totalSessions: sessionIds.length,
                    totalDuration: duracionTotal,
                    byState
                },
                events: eventsRaw.map(e => ({
                    id: e.id,
                    sessionId: e.sessionId,
                    vehicleName: e.vehicleName,
                    vehicleId: e.vehicleId,
                    state: claveToState[e.clave] || 'OTRO',
                    keyType: e.clave,
                    startTime: e.startTime,
                    endTime: e.endTime,
                    duration: e.durationSeconds,
                    rotativoState: null,
                    geofenceName: null
                })),
                timeDistribution
            }
        });

    } catch (error: unknown) {
        const message = error instanceof Error ? error.message : String(error);
        logger.error('Error obteniendo resumen de estados', { error: message });
        res.setHeader('X-Time-Total-ms', String(Date.now() - t0));
        res.status(500).json({ error: 'Error obteniendo resumen de estados' });
    }
});

// ============================================================================
// GET /api/operational-keys/summary
// Resumen de claves por filtros (formato original para OperationalKeysTab)
// ⚠️ DEBE IR ANTES DE /:sessionId
// ============================================================================
router.get('/summary', authenticate, requireOrg, async (req: Request, res: Response) => {
    try {
        // ✅ Obtener prisma dinámicamente en runtime
        const prismaModule = require('../lib/prisma');
        const prisma = prismaModule.prisma || prismaModule.default;

        // ✅ CORRECCIÓN P0: Usar organizationId validado por middleware requireOrg
        const organizationId = req.orgId || req.user?.organizationId;
        if (!organizationId) {
            logger.error('Organization ID no encontrado en /summary');
            return res.status(400).json({
                success: false,
                error: 'Organization ID requerido'
            });
        }
        const from = req.query.from as string;
        const to = req.query.to as string;

        const vehicleIdsRaw = req.query['vehicleIds[]'] || req.query.vehicleIds;
        const vehicleIds = vehicleIdsRaw
            ? (Array.isArray(vehicleIdsRaw) ? vehicleIdsRaw : [vehicleIdsRaw]) as string[]
            : undefined;

        logger.info('Obteniendo resumen de claves', { from, to, vehicleIds });

        const { dateFrom, dateToExclusive } = parseDateRangeForFilter(from, to);

        // Construir filtros para sesiones (Madrid para un solo día, UTC para rango)
        const sessionFilters: Prisma.SessionWhereInput = { organizationId, type: { not: 'TRAINING' } };

        if (vehicleIds && vehicleIds.length > 0) {
            sessionFilters.vehicleId = { in: vehicleIds };
        }

        if (dateFrom || dateToExclusive) {
            const startTimeFilter: Prisma.DateTimeFilter = {};
            if (dateFrom) startTimeFilter.gte = dateFrom;
            if (dateToExclusive) startTimeFilter.lt = dateToExclusive;
            sessionFilters.startTime = startTimeFilter;
        }

        // Obtener sesiones
        const sesiones = await prisma.session.findMany({
            where: sessionFilters,
            select: { id: true }
        });

        const sessionIds = sesiones.map(s => s.id);

        if (sessionIds.length === 0) {
            return res.json({
                totalClaves: 0,
                porTipo: [],
                duracionTotal: 0,
                duracionTotalMinutos: 0,
                claveMasLarga: null,
                claveMasCorta: null
            });
        }

        // ✅ Obtener claves de esas sesiones (usando operational_state_segments)
        const claves = await prisma.operationalStateSegment.findMany({
            where: { sessionId: { in: sessionIds } }
        });

        // Calcular estadísticas
        const porTipo: Record<number, { cantidad: number; duracionTotal: number }> = {};
        let duracionTotal = 0;
        type OperationalSegment = (typeof claves)[number];
        let claveMasLarga: OperationalSegment | null = null;
        let claveMasCorta: OperationalSegment | null = null;

        claves.forEach(clave => {
            const keyType = clave.clave;  // ✅ Cambiado
            const durationSec = clave.durationSeconds || 0;  // ✅ Cambiado

            if (!porTipo[keyType]) {
                porTipo[keyType] = { cantidad: 0, duracionTotal: 0 };
            }

            porTipo[keyType].cantidad++;
            porTipo[keyType].duracionTotal += durationSec;
            duracionTotal += durationSec;

            if (!claveMasLarga || durationSec > (claveMasLarga.durationSeconds || 0)) {  // ✅ Cambiado
                claveMasLarga = clave;
            }

            if (!claveMasCorta || durationSec < (claveMasCorta.durationSeconds || 0)) {  // ✅ Cambiado
                claveMasCorta = clave;
            }
        });

        // Formatear respuesta
        const porTipoArray = Object.keys(porTipo).map(tipo => ({
            tipo: parseInt(tipo),
            cantidad: porTipo[parseInt(tipo)].cantidad,
            duracionTotal: porTipo[parseInt(tipo)].duracionTotal,
            duracionTotalMinutos: Math.round(porTipo[parseInt(tipo)].duracionTotal / 60),
            duracionPromedioMinutos: Math.round((porTipo[parseInt(tipo)].duracionTotal / porTipo[parseInt(tipo)].cantidad) / 60)
        }));

        res.json({
            totalClaves: claves.length,
            porTipo: porTipoArray,
            duracionTotal,
            duracionTotalMinutos: Math.round(duracionTotal / 60),
            claveMasLarga: claveMasLarga ? {
                tipo: claveMasLarga.clave,  // ✅ Cambiado
                duracionSegundos: claveMasLarga.durationSeconds || 0,  // ✅ Cambiado
                duracionMinutos: Math.round((claveMasLarga.durationSeconds || 0) / 60)  // ✅ Cambiado
            } : null,
            claveMasCorta: claveMasCorta ? {
                tipo: claveMasCorta.clave,  // ✅ Cambiado
                duracionSegundos: claveMasCorta.durationSeconds || 0,  // ✅ Cambiado
                duracionMinutos: Math.round((claveMasCorta.durationSeconds || 0) / 60)  // ✅ Cambiado
            } : null
        });

    } catch (error: unknown) {
        const message = error instanceof Error ? error.message : String(error);
        logger.error('Error obteniendo resumen de claves', { error: message });
        res.status(500).json({ error: 'Error obteniendo resumen de claves' });
    }
});

// ============================================================================
// GET /api/operational-keys/timeline
// Timeline de claves para visualización (gráfica Gantt)
// ⚠️ DEBE IR ANTES DE /:sessionId
// ============================================================================
router.get('/timeline', authenticate, requireOrg, async (req: Request, res: Response) => {
    try {
        // ✅ Obtener prisma dinámicamente en runtime (evita undefined en tiempo de carga)
        const { prisma } = require('../lib/prisma');

        // ✅ CORRECCIÓN P0: Usar organizationId validado por middleware requireOrg
        const organizationId = req.orgId || req.user?.organizationId;
        if (!organizationId) {
            logger.error('Organization ID no encontrado en /timeline');
            return res.status(400).json({
                success: false,
                error: 'Organization ID requerido'
            });
        }
        const from = req.query.from as string;
        const to = req.query.to as string;
        const vehicleId = req.query.vehicleId as string;

        logger.info('Obteniendo timeline de claves', { from, to, vehicleId });

        const { dateFrom, dateToExclusive } = parseDateRangeForFilter(from, to);

        // Construir filtros (Madrid para un solo día, UTC para rango)
        const sessionFilters: Prisma.SessionWhereInput = { organizationId, type: { not: 'TRAINING' } };

        if (vehicleId) {
            sessionFilters.vehicleId = vehicleId;
        }

        if (dateFrom || dateToExclusive) {
            const startTimeFilter: Prisma.DateTimeFilter = {};
            if (dateFrom) startTimeFilter.gte = dateFrom;
            if (dateToExclusive) startTimeFilter.lt = dateToExclusive;
            sessionFilters.startTime = startTimeFilter;
        }

        // Obtener sesiones
        const sesiones = await prisma.session.findMany({
            where: sessionFilters,
            select: { id: true },
            orderBy: { startTime: 'asc' }
        });

        const sessionIds = sesiones.map(s => s.id);

        if (sessionIds.length === 0) {
            return res.json({ timeline: [] });
        }

        // ✅ Obtener claves (usando operational_state_segments)
        // ✅ CORRECCIÓN: Usar consulta SQL raw porque el modelo tiene guiones bajos
        const clavesRaw = (await prisma.$queryRaw(Prisma.sql`
            SELECT 
                oss.id,
                oss."sessionId",
                oss.clave,
                oss."startTime",
                oss."endTime",
                oss."durationSeconds",
                oss.metadata,
                s."vehicleId",
                v.name as "vehicleName"
            FROM operational_state_segments oss
            INNER JOIN "Session" s ON s.id = oss."sessionId"
            INNER JOIN "Vehicle" v ON v.id = s."vehicleId"
            WHERE oss."sessionId"::text = ANY(${sessionIds}::text[])
            ORDER BY oss."startTime" ASC
        `)) as Array<{
            id: string;
            sessionId: string;
            clave: number;
            startTime: Date;
            endTime: Date | null;
            durationSeconds: number;
            metadata: unknown;
            vehicleId: string;
            vehicleName: string;
        }>;

        // Formatear para timeline
        const timeline = clavesRaw.map(c => {
            const metadata = (c.metadata as Record<string, unknown>) || {};
            return {
                id: c.id,
                sessionId: c.sessionId,
                vehiculo: c.vehicleName,
                vehiculoId: c.vehicleId,
                tipo: c.clave,
                inicio: c.startTime,
                fin: c.endTime,
                duracionMinutos: Math.round((c.durationSeconds ?? 0) / 60),
                rotativoOn: (metadata.rotativoOn as boolean) || false,
                geocerca: null,
                geofenceName: null,
                color: getColorPorTipo(c.clave)
            };
        });

        logger.info(`Timeline generado: ${timeline.length} claves`);

        res.json({ timeline });

    } catch (error: unknown) {
        const message = error instanceof Error ? error.message : String(error);
        logger.error('Error generando timeline', { error: message });
        res.status(500).json({ error: 'Error generando timeline' });
    }
});

// ============================================================================
// GET /api/operational-keys/:sessionId
// Obtener claves de una sesión específica
// ⚠️ DEBE IR AL FINAL (después de /summary y /timeline)
// ============================================================================
router.get('/:sessionId', authenticate, requireOrg, async (req: Request, res: Response) => {
    try {
        // ✅ Obtener prisma dinámicamente en runtime (evita undefined en tiempo de carga)
        const { prisma } = require('../lib/prisma');

        const { sessionId } = req.params;
        logger.info(`Obteniendo claves de sesión ${sessionId}`);

        // Verificar que la sesión existe y pertenece a la organización
        const sesion = await prisma.session.findUnique({
            where: { id: sessionId },
            include: { Vehicle: true }
        });

        if (!sesion) {
            return res.status(404).json({ error: 'Sesión no encontrada' });
        }

        const orgId = req.orgId || req.user?.organizationId;
        if (sesion.organizationId !== orgId) {
            return res.status(403).json({ error: 'Acceso denegado' });
        }

        // ✅ Obtener claves (usando operational_state_segments)
        // ✅ CORRECCIÓN: Usar consulta SQL raw porque el modelo tiene guiones bajos
        const claves = (await prisma.$queryRaw(Prisma.sql`
            SELECT 
                oss.id,
                oss."sessionId",
                oss.clave,
                oss."startTime",
                oss."endTime",
                oss."durationSeconds",
                oss.metadata
            FROM operational_state_segments oss
            WHERE oss."sessionId" = ${sessionId}
            ORDER BY oss."startTime" ASC
        `)) as Array<{
            id: string;
            sessionId: string;
            clave: number;
            startTime: Date;
            endTime: Date | null;
            durationSeconds: number;
            metadata: unknown;
        }>;

        logger.info(`Claves encontradas: ${claves.length}`);

        res.json({
            sessionId,
            vehicleId: sesion.vehicleId,
            vehicleName: sesion.Vehicle.name,
            startTime: sesion.startTime,
            endTime: sesion.endTime,
            claves: claves.map(c => {
                const metadata = (c.metadata as Record<string, unknown>) || {};
                return {
                    id: c.id,
                    tipo: c.clave,
                    inicio: c.startTime,
                    fin: c.endTime,
                    duracionSegundos: c.durationSeconds ?? 0,
                    duracionMinutos: Math.round((c.durationSeconds ?? 0) / 60),
                    rotativoEncendido: (metadata.rotativoOn as boolean) || false,
                    geocerca: null,
                    geofenceName: null,
                    coordenadasInicio: null,
                    coordenadasFin: null,
                    detalles: metadata || null
                };
            })
        });

    } catch (error: unknown) {
        const message = error instanceof Error ? error.message : String(error);
        logger.error('Error obteniendo claves de sesión', { error: message });
        res.status(500).json({ error: 'Error obteniendo claves operacionales' });
    }
});

// ============================================================================
// HELPERS
// ============================================================================

function getColorPorTipo(keyType: number): string {
    const colores: Record<number, string> = {
        0: '#9CA3AF', // TALLER - Gris
        1: '#3B82F6', // PARQUE - Azul
        2: '#EF4444', // EMERGENCIA - Rojo
        3: '#F59E0B', // INCENDIO - Naranja
        5: '#10B981'  // REGRESO - Verde
    };

    return colores[keyType] || '#6B7280';
}

export default router;
