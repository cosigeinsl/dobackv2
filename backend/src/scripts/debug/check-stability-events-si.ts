/**
 * Script para verificar valores de SI en stability_events
 * Diagnóstico del problema de incidencias graves que no se muestran
 */

import { prisma } from '../../lib/prisma';
import { createLogger } from '../../utils/logger';
import { normalizeSI } from '../../utils/severity';

const logger = createLogger('CheckStabilityEventsSI');

async function checkStabilityEventsSI() {
    try {
        // Obtener eventos de ejemplo para la fecha y vehículo específico
        const organizationId = 'a5dfb0b4-c608-4a9e-b47b-d57a2e4d8c26';
        const vehicleId = '57fb462e-129a-4d4b-b6d2-414deadc5ba6'; // 41.11 BRP Rozas
        const dateFrom = new Date('2025-12-07T00:00:00Z');
        const dateTo = new Date('2025-12-08T00:00:00Z');

        logger.info('🔍 Consultando eventos de estabilidad...', {
            organizationId,
            vehicleId,
            dateFrom: dateFrom.toISOString(),
            dateTo: dateTo.toISOString()
        });

        // Obtener sesiones primero
        const sessions = await prisma.session.findMany({
            where: {
                organizationId,
                vehicleId,
                startTime: {
                    gte: dateFrom,
                    lt: dateTo
                }
            },
            select: {
                id: true,
                startTime: true,
                endTime: true
            }
        });

        logger.info(`📊 Sesiones encontradas: ${sessions.length}`, {
            sessionIds: sessions.map(s => s.id)
        });

        if (sessions.length === 0) {
            logger.warn('⚠️ No se encontraron sesiones para los filtros especificados');
            return;
        }

        const sessionIds = sessions.map(s => s.id);

        // Obtener eventos con sus valores de SI
        const events = await prisma.$queryRaw<Array<{
            id: string;
            session_id: string;
            timestamp: Date;
            type: string | null;
            severity: string | null;
            details: Record<string, unknown>;
            si_direct: string | null;
            si_valores: string | null;
            raw_si: number | null;
        }>>`
            SELECT
                se.id,
                se."session_id",
                se."timestamp",
                se.type,
                se.severity,
                se.details,
                se.details->>'si' AS si_direct,
                se.details#>>'{valores,si}' AS si_valores,
                COALESCE(
                    NULLIF(se.details->>'si', '')::numeric,
                    NULLIF(se.details#>>'{valores,si}', '')::numeric
                ) AS raw_si
            FROM stability_events se
            WHERE se."session_id" = ANY(${sessionIds}::text[])
            ORDER BY se."timestamp" DESC
            LIMIT 100
        `;

        logger.info(`📊 Eventos encontrados: ${events.length}`);

        // Analizar eventos
        let criticalCount = 0;
        let moderateCount = 0;
        let lightCount = 0;
        let skippedCount = 0;
        const criticalEvents: Array<{ id: string; rawSi: number | null; normalizedSi: number; details: Record<string, unknown> }> = [];
        const moderateEvents: Array<{ id: string; rawSi: number | null; normalizedSi: number }> = [];
        const lightEvents: Array<{ id: string; rawSi: number | null; normalizedSi: number }> = [];
        const skippedEvents: Array<{ id: string; rawSi: number | null; reason: string }> = [];

        for (const event of events) {
            const rawSi = event.raw_si;
            const normalizedSi = normalizeSI(rawSi);

            if (normalizedSi === null || normalizedSi === 0) {
                skippedCount++;
                skippedEvents.push({
                    id: event.id,
                    rawSi,
                    reason: 'SI inválido o cero'
                });
                continue;
            }

            if (normalizedSi >= 0.50) {
                skippedCount++;
                skippedEvents.push({
                    id: event.id,
                    rawSi,
                    reason: 'SI >= 0.50 (fuera de rango)'
                });
                continue;
            }

            if (normalizedSi < 0.20) {
                criticalCount++;
                criticalEvents.push({
                    id: event.id,
                    rawSi,
                    normalizedSi,
                    details: event.details
                });
            } else if (normalizedSi < 0.35) {
                moderateCount++;
                moderateEvents.push({
                    id: event.id,
                    rawSi,
                    normalizedSi
                });
            } else {
                lightCount++;
                lightEvents.push({
                    id: event.id,
                    rawSi,
                    normalizedSi
                });
            }
        }

        // Mostrar resumen
        logger.info('📊 RESUMEN DE CLASIFICACIÓN:', {
            total: events.length,
            critical: criticalCount,
            moderate: moderateCount,
            light: lightCount,
            skipped: skippedCount
        });

        // Mostrar ejemplos de eventos críticos
        if (criticalEvents.length > 0) {
            logger.info('🔴 EVENTOS CRÍTICOS (primeros 10):', {
                events: criticalEvents.slice(0, 10).map(e => ({
                    id: e.id,
                    rawSi: e.rawSi,
                    normalizedSi: e.normalizedSi,
                    si_direct: e.details?.si,
                    si_valores: (e.details?.valores as { si: number } | undefined)?.si
                }))
            });
        } else {
            logger.warn('⚠️ NO HAY EVENTOS CRÍTICOS - Esto es el problema!');
        }

        // Mostrar ejemplos de eventos moderados (para comparar)
        if (moderateEvents.length > 0) {
            logger.info('🟠 EVENTOS MODERADOS (primeros 10):', {
                events: moderateEvents.slice(0, 10).map(e => ({
                    id: e.id,
                    rawSi: e.rawSi,
                    normalizedSi: e.normalizedSi
                }))
            });
        }

        // Mostrar eventos saltados
        if (skippedEvents.length > 0) {
            logger.info('⏭️ EVENTOS SALTADOS (primeros 10):', {
                events: skippedEvents.slice(0, 10)
            });
        }

        // Verificar si hay eventos con SI raw < 0.20 que no se están clasificando como críticos
        const eventsWithLowRawSi = events.filter(e => {
            const rawSi = e.raw_si;
            if (rawSi === null) return false;
            const normalizedSi = normalizeSI(rawSi);
            return rawSi < 0.20 && (normalizedSi === null || normalizedSi >= 0.20);
        });

        if (eventsWithLowRawSi.length > 0) {
            logger.error('🚨 PROBLEMA DETECTADO: Eventos con SI raw < 0.20 que NO se clasifican como críticos:', {
                count: eventsWithLowRawSi.length,
                events: eventsWithLowRawSi.slice(0, 5).map(e => ({
                    id: e.id,
                    rawSi: e.raw_si,
                    normalizedSi: normalizeSI(e.raw_si),
                    si_direct: e.si_direct,
                    si_valores: e.si_valores,
                    details: e.details
                }))
            });
        }

    } catch (error: unknown) {
        logger.error('❌ Error verificando eventos:', error);
        throw error;
    } finally {
        await prisma.$disconnect();
    }
}

// Ejecutar si se llama directamente
if (require.main === module) {
    checkStabilityEventsSI()
        .then(() => {
            logger.info('✅ Verificación completada');
            process.exit(0);
        })
        .catch((error) => {
            logger.error('❌ Error en verificación:', error);
            process.exit(1);
        });
}

export { checkStabilityEventsSI };
