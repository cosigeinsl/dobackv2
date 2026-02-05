/**
 * Rutas API para KPIs operativos.
 * 
 * ✅ REFACTORED: 2026-01-05 - Lógica movida a services/kpis/
 * Router solo parsea, valida, cachea y responde.
 * 
 * @version 2.0 - Refactor Profundo
 */
import { Request, Response, Router } from 'express';
import fs from 'fs';
import path from 'path';
import { authenticate } from '../middleware/auth';
import { requireOrg } from '../middleware/requireOrg';
import { kpisRepository } from '../repositories/KPIsRepository';
import { kpiCacheService } from '../services/KPICacheService';
import { kpisSummaryService } from '../services/kpis/KPIsSummaryService';
import { kpiTimelineService } from '../services/kpis/KPITimelineService';
import { createLogger } from '../utils/logger';
import { getOrgId, parseDates, parseFilters } from './kpis/helpers';
import { sendSuccess, sendError, sendValidationError, sendNotFoundError } from '../utils/apiResponse';

const router = Router();
const logger = createLogger('KPIRoutes');

/**
 * GET /api/v1/kpis/test
 * ✅ CORRECCIÓN 2026-01-05: Añadido requireOrg para consistencia
 */
router.get('/test', authenticate, requireOrg, async (req: Request, res: Response) => {
    try {
        // ✅ CORRECCIÓN P1: Usar formato estandarizado
        sendSuccess(res, {
            message: 'Endpoint de prueba funcionando',
            timestamp: new Date().toISOString()
        });
    } catch (error: any) {
        logger.error('Error en endpoint de prueba:', error);
        sendError(res, error, 500);
    }
});

/**
 * GET /api/v1/kpis/summary
 * Retorna resumen completo con todos los KPIs
 */
router.get('/summary', authenticate, requireOrg, async (req: Request, res: Response) => {
    try {
        const orgId = getOrgId(req);
        if (!orgId) {
            return sendValidationError(res, 'Organization ID not found');
        }

        const { from, to, vehicleIds, force } = parseFilters(req);

        if (!from || !to) {
            return sendValidationError(res, 'Rango de fechas obligatorio: from y to (YYYY-MM-DD)');
        }

        const { dateFrom, dateToExclusive } = parseDates(from, to);

        // Cache
        const cacheFilters = {
            organizationId: orgId,
            from: dateFrom,
            to: dateToExclusive,
            vehicleIds: vehicleIds && vehicleIds.length > 0 ? [...vehicleIds].sort() : undefined
        };

        if (!force) {
            const cached = await kpiCacheService.get(cacheFilters);
            if (cached) {
                logger.info('♻️ Respondiendo con KPIs desde cache');
                return sendSuccess(res, cached);
            }
        }

        if (force) {
            await kpiCacheService.invalidate(orgId);
            logger.info('Cache de KPIs invalidado por force=true');
        }

        // Obtener sesiones
        const sessions = await kpisRepository.fetchSessions({
            organizationId: orgId,
            vehicleIds,
            dateFrom,
            dateToExclusive
        });

        const sessionIds = sessions.map(s => s.id);

        // ✅ LOG: Verificar qué se está consultando
        logger.info('📊 Panel de Control - Consultando KPIs', {
            organizationId: orgId,
            from,
            to,
            dateFrom: dateFrom?.toISOString(),
            dateToExclusive: dateToExclusive?.toISOString(),
            vehicleIds: vehicleIds?.length || 0,
            vehicleIdsList: vehicleIds,
            sessionsFound: sessions.length,
            sessionIds: sessionIds.slice(0, 3),
            force
        });
        
        // ✅ LOG ADICIONAL: Mostrar valores en formato legible
        console.log('📊 Panel de Control - Parámetros de consulta:', {
            fecha: `${from} a ${to}`,
            dateFrom: dateFrom?.toISOString(),
            dateToExclusive: dateToExclusive?.toISOString(),
            vehicleIds: vehicleIds,
            sessions: sessions.length
        });

        // Calcular resumen completo (usa precomputados si están disponibles y KPI_USE_PRECOMPUTED=true)
        const summary = await kpisSummaryService.getSummary({
            organizationId: orgId,
            vehicleIds,
            dateFrom,
            dateToExclusive,
            sessionIds
        });

        // ✅ LOG: Verificar qué se está devolviendo
        logger.info('📊 Panel de Control - KPIs calculados (RESUMEN FINAL):', {
            fecha: `${from} a ${to}`,
            sesiones: sessionIds.length,
            estados: summary.states?.states?.map((s: any) => ({
                clave: s.key,
                nombre: s.name,
                segundos: s.duration_seconds,
                formateado: s.duration_formatted
            })),
            total_segundos: summary.states?.total_time_seconds,
            total_formateado: summary.states?.total_time_formatted
        });

        // Guardar en cache
        if (!force) {
            try {
                await kpiCacheService.set(cacheFilters, summary);
            } catch (cacheError: any) {
                logger.warn('⚠️ No se pudo almacenar KPIs en cache', { error: cacheError?.message });
            }
        }

        return sendSuccess(res, summary);
    } catch (error: any) {
        const orgId = getOrgId(req);
        const { from, to, vehicleIds: vehicleIdsFromReq } = parseFilters(req);
        logger.error('Error obteniendo resumen de KPIs:', {
            message: error?.message,
            stack: error?.stack,
            name: error?.name,
            code: error?.code,
            orgId,
            from,
            to,
            vehicleIdsCount: vehicleIdsFromReq?.length || 0
        });
        sendError(res, error, 500, 'KPI_SUMMARY_ERROR');
    }
});

/**
 * GET /api/v1/kpis/states
 * Retorna resumen de estados (claves 0-5)
 * ✅ REFACTOR: Usa mismo servicio que /summary (elimina duplicidad)
 */
router.get('/states', authenticate, requireOrg, async (req: Request, res: Response) => {
    try {
        const orgId = getOrgId(req);
        if (!orgId) {
            return sendValidationError(res, 'Organization ID not found');
        }

        const { from, to, vehicleIds } = parseFilters(req);
        const { dateFrom, dateToExclusive } = parseDates(from, to);

        // Obtener sesiones
        const sessions = await kpisRepository.fetchSessions({
            organizationId: orgId,
            vehicleIds,
            dateFrom,
            dateToExclusive
        });

        const sessionIds = sessions.map(s => s.id);

        // Usar timeline service (mismo código que /summary)
        const states = await kpiTimelineService.getStates({
            organizationId: orgId,
            sessionIds,
            vehicleIds,
            dateFrom,
            dateToExclusive
        });

        return sendSuccess(res, states);
    } catch (error: any) {
        logger.error('Error obteniendo estados:', error);
        sendError(res, error, 500);
    }
});

/**
 * GET /api/v1/kpis/ingestion-summary
 * Resumen de ingesta por sesión (solo lectura) con conteos de mediciones
 * ✅ FIX: Eliminado N+1 queries, usa groupBy
 */
router.get('/ingestion-summary', authenticate, requireOrg, async (req: Request, res: Response) => {
    try {
        const orgId = getOrgId(req);
        if (!orgId) {
            return sendValidationError(res, 'Organization ID not found');
        }

        const { from, to, vehicleIds } = parseFilters(req);
        const { dateFrom, dateToExclusive } = parseDates(from, to);

        // Obtener sesiones
        const sessions = await kpisRepository.fetchSessions({
            organizationId: orgId,
            vehicleIds,
            dateFrom,
            dateToExclusive
        });

        const sessionIds = sessions.map(s => s.id);

        // ✅ FIX: Usar groupBy en lugar de N+1 queries
        const countsBySession = await kpisRepository.fetchMeasurementCountsBySession(sessionIds);

        const results = sessions.map(s => {
            const counts = countsBySession.get(s.id) || { gpsCount: 0, stabilityCount: 0, rotativoCount: 0 };
            return {
                sessionId: s.id,
                vehicleId: s.vehicleId,
                startTime: s.startTime,
                endTime: s.endTime,
                ...counts
            };
        });

        const totals = results.reduce((acc, r) => {
            acc.sessions += 1;
            acc.gps += r.gpsCount;
            acc.stability += r.stabilityCount;
            acc.rotativo += r.rotativoCount;
            return acc;
        }, { sessions: 0, gps: 0, stability: 0, rotativo: 0 });

        logger.info('[IngestionSummary] Resumen generado', {
            organizationId: orgId,
            sessions: totals.sessions,
            gps: totals.gps,
            stability: totals.stability,
            rotativo: totals.rotativo
        });

        return sendSuccess(res, { totals, sessions: results });
    } catch (error: any) {
        logger.error('Error obteniendo resumen de ingesta:', error);
        sendError(res, error, 500, 'KPI_INGESTION_ERROR');
    }
});

/**
 * GET /api/v1/kpis/geofences-report
 * Devuelve el reporte generado en temp/analisis/geocercas-rotativo-gps
 */
router.get('/geofences-report', authenticate, requireOrg, async (req: Request, res: Response) => {
    try {
        const orgId = getOrgId(req);
        if (!orgId) {
            return sendValidationError(res, 'Organization ID not found');
        }

        const candidatePaths = [
            path.resolve(process.cwd(), 'temp', 'analisis', 'geocercas-rotativo-gps', 'reporte_geocercas_rotativo_gps.json'),
            path.resolve(process.cwd(), '..', 'temp', 'analisis', 'geocercas-rotativo-gps', 'reporte_geocercas_rotativo_gps.json'),
            path.resolve(process.cwd(), '..', '..', 'temp', 'analisis', 'geocercas-rotativo-gps', 'reporte_geocercas_rotativo_gps.json'),
            path.resolve(__dirname, '../../..', 'temp', 'analisis', 'geocercas-rotativo-gps', 'reporte_geocercas_rotativo_gps.json'),
            path.resolve(__dirname, '../../../../', 'temp', 'analisis', 'geocercas-rotativo-gps', 'reporte_geocercas_rotativo_gps.json')
        ];

        const reportPath = candidatePaths.find(candidate => fs.existsSync(candidate));

        if (!reportPath) {
            logger.warn('Reporte geocercas no encontrado en rutas candidatas', { candidatePaths });
            return sendNotFoundError(res, 'Reporte de geocercas');
        }

        const rawContent = await fs.promises.readFile(reportPath, 'utf8');
        const payload = JSON.parse(rawContent);

        return sendSuccess(res, { organizationId: orgId, ...payload });
    } catch (error: any) {
        logger.error('Error leyendo reporte geocercas + rotativo + GPS', { error: error?.message || error });
        return sendError(res, 'No se pudo leer el reporte solicitado', 500, 'GEOFENCES_REPORT_ERROR');
    }
});

/**
 * GET /api/v1/kpis/activity
 * Retorna métricas de actividad
 * ✅ REFACTOR: Usa /summary internamente y extrae solo la parte de activity
 */
router.get('/activity', authenticate, requireOrg, async (req: Request, res: Response) => {
    try {
        const orgId = getOrgId(req);
        if (!orgId) {
            return sendValidationError(res, 'Organization ID not found');
        }

        const { from, to, vehicleIds } = parseFilters(req);

        if (!from || !to) {
            return sendValidationError(res, 'Rango de fechas obligatorio: from y to (YYYY-MM-DD)');
        }

        const { dateFrom, dateToExclusive } = parseDates(from, to);

        // Obtener sesiones
        const sessions = await kpisRepository.fetchSessions({
            organizationId: orgId,
            vehicleIds,
            dateFrom,
            dateToExclusive
        });

        const sessionIds = sessions.map(s => s.id);

        // Obtener summary completo y extraer solo activity
        const summary = await kpisSummaryService.getSummary({
            organizationId: orgId,
            vehicleIds,
            dateFrom,
            dateToExclusive,
            sessionIds
        });

        return sendSuccess(res, summary.activity);
    } catch (error: any) {
        logger.error('Error obteniendo métricas de actividad:', error);
        sendError(res, error, 500, 'KPI_ACTIVITY_ERROR');
    }
});

/**
 * GET /api/v1/kpis/stability
 * Retorna métricas de estabilidad
 * ✅ REFACTOR: Usa /summary internamente y extrae solo la parte de stability
 */
router.get('/stability', authenticate, requireOrg, async (req: Request, res: Response) => {
    try {
        const orgId = getOrgId(req);
        if (!orgId) {
            return sendValidationError(res, 'Organization ID not found');
        }

        const { from, to, vehicleIds } = parseFilters(req);

        if (!from || !to) {
            return sendValidationError(res, 'Rango de fechas obligatorio: from y to (YYYY-MM-DD)');
        }

        const { dateFrom, dateToExclusive } = parseDates(from, to);

        // Obtener sesiones
        const sessions = await kpisRepository.fetchSessions({
            organizationId: orgId,
            vehicleIds,
            dateFrom,
            dateToExclusive
        });

        const sessionIds = sessions.map(s => s.id);

        // Obtener summary completo y extraer solo stability
        const summary = await kpisSummaryService.getSummary({
            organizationId: orgId,
            vehicleIds,
            dateFrom,
            dateToExclusive,
            sessionIds
        });

        return sendSuccess(res, summary.stability);
    } catch (error: any) {
        logger.error('Error obteniendo métricas de estabilidad:', error);
        sendError(res, error, 500, 'KPI_STABILITY_ERROR');
    }
});

export default router;
