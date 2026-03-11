/**
 * Script de Validación: Episodios de Eventos
 * 
 * Valida que el detector event-based con episodios funcione correctamente:
 * - Reducción de eventos duplicados
 * - Cobertura de picos críticos
 * - Canonicalización correcta
 * - Métricas de episodios
 * 
 * Uso: npx ts-node scripts/analisis/validar-episodios-eventos.ts [sessionId]
 */

import { PrismaClient } from '@prisma/client';
import * as readline from 'readline';

const { logger } = require('../utils/logger');
const prisma = new PrismaClient();

interface ValidationMetrics {
    totalEvents: number;
    sameSecondDuplicates: number;
    duplicatePercentage: number;
    eventsWithMultipleTypes: number;
    eventsWithEpisodeInfo: number;
    averageEpisodeDuration: number | null;
    minSIGlobal: number | null;
    coverage: {
        total: number;
        withEvent: number;
        percentage: number;
    };
}

/**
 * Analiza eventos de una sesión y calcula métricas de validación
 */
async function validateEpisodeEvents(sessionId: string): Promise<ValidationMetrics> {
    logger.info(`\n🔍 Validando episodios de eventos para sesión: ${sessionId.substring(0, 8)}...\n`);

    // 1. Obtener eventos de la sesión
    const events = await prisma.stability_events.findMany({
        where: { session_id: sessionId },
        orderBy: { timestamp: 'asc' },
        select: {
            id: true,
            timestamp: true,
            type: true,
            severity: true,
            details: true
        }
    });

    logger.info(`📊 Total de eventos: ${events.length}`);

    // 2. Calcular duplicados en el mismo segundo
    const eventsBySecond = new Map<string, number>();
    for (const event of events) {
        const secondKey = event.timestamp.toISOString().substring(0, 19); // Hasta el segundo
        eventsBySecond.set(secondKey, (eventsBySecond.get(secondKey) || 0) + 1);
    }

    const sameSecondDuplicates = Array.from(eventsBySecond.values())
        .filter(count => count > 1)
        .reduce((sum, count) => sum + (count - 1), 0);

    const duplicatePercentage = events.length > 0 
        ? ((sameSecondDuplicates / events.length) * 100).toFixed(2)
        : '0.00';

    logger.info(`📊 Eventos duplicados en mismo segundo: ${sameSecondDuplicates} (${duplicatePercentage}%)`);

    // 3. Contar eventos con múltiples tipos
    const eventsWithMultipleTypes = events.filter(e => 
        e.type.includes(',')
    ).length;

    logger.info(`📊 Eventos con múltiples tipos: ${eventsWithMultipleTypes} (${((eventsWithMultipleTypes / events.length) * 100).toFixed(2)}%)`);

    // 4. Contar eventos con información de episodio
    const eventsWithEpisodeInfo = events.filter(e => {
        const details = e.details as any;
        return details?.episodeStartTs && details?.episodeEndTs;
    }).length;

    logger.info(`📊 Eventos con información de episodio: ${eventsWithEpisodeInfo} (${((eventsWithEpisodeInfo / events.length) * 100).toFixed(2)}%)`);

    // 5. Calcular duración promedio de episodios
    const episodeDurations: number[] = [];
    for (const event of events) {
        const details = event.details as any;
        if (details?.episodeStartTs && details?.episodeEndTs) {
            const duration = (details.episodeEndTs - details.episodeStartTs) / 1000; // en segundos
            episodeDurations.push(duration);
        }
    }

    const averageEpisodeDuration = episodeDurations.length > 0
        ? episodeDurations.reduce((a, b) => a + b, 0) / episodeDurations.length
        : null;

    if (averageEpisodeDuration) {
        logger.info(`📊 Duración promedio de episodios: ${averageEpisodeDuration.toFixed(2)}s`);
    }

    // 6. Obtener SI mínimo global de la sesión
    const measurements = await prisma.stabilityMeasurement.findMany({
        where: { sessionId },
        select: { si: true },
        orderBy: { si: 'asc' },
        take: 1
    });

    const minSIGlobal = measurements.length > 0 ? measurements[0].si : null;

    if (minSIGlobal !== null) {
        logger.info(`📊 SI mínimo global de la sesión: ${minSIGlobal.toFixed(4)}`);
    }

    // 7. Verificar cobertura: todos los picos críticos (SI < 0.20) deben tener evento asociado
    const criticalMeasurements = await prisma.stabilityMeasurement.findMany({
        where: {
            sessionId,
            si: { lt: 0.20 }
        },
        select: {
            timestamp: true,
            si: true
        },
        orderBy: { timestamp: 'asc' }
    });

    logger.info(`📊 Mediciones críticas (SI < 0.20): ${criticalMeasurements.length}`);

    // Agrupar mediciones críticas por episodio (ventana de 2 segundos)
    const criticalEpisodes: Array<{ start: Date; end: Date; siMin: number }> = [];
    let currentEpisode: { start: Date; end: Date; siMin: number } | null = null;

    for (const measurement of criticalMeasurements) {
        if (!currentEpisode) {
            currentEpisode = {
                start: measurement.timestamp,
                end: measurement.timestamp,
                siMin: measurement.si
            };
        } else {
            const timeDiff = measurement.timestamp.getTime() - currentEpisode.end.getTime();
            if (timeDiff <= 2000) { // 2 segundos
                currentEpisode.end = measurement.timestamp;
                currentEpisode.siMin = Math.min(currentEpisode.siMin, measurement.si);
            } else {
                criticalEpisodes.push(currentEpisode);
                currentEpisode = {
                    start: measurement.timestamp,
                    end: measurement.timestamp,
                    siMin: measurement.si
                };
            }
        }
    }

    if (currentEpisode) {
        criticalEpisodes.push(currentEpisode);
    }

    logger.info(`📊 Episodios críticos detectados: ${criticalEpisodes.length}`);

    // Verificar que cada episodio crítico tiene un evento asociado
    let coveredEpisodes = 0;
    for (const episode of criticalEpisodes) {
        const hasEvent = events.some(event => {
            const eventTime = event.timestamp.getTime();
            const episodeStart = episode.start.getTime();
            const episodeEnd = episode.end.getTime();
            return eventTime >= episodeStart - 1000 && eventTime <= episodeEnd + 1000; // ±1 segundo de tolerancia
        });

        if (hasEvent) {
            coveredEpisodes++;
        }
    }

    const coveragePercentage = criticalEpisodes.length > 0
        ? ((coveredEpisodes / criticalEpisodes.length) * 100).toFixed(2)
        : '100.00';

    logger.info(`📊 Cobertura de episodios críticos: ${coveredEpisodes}/${criticalEpisodes.length} (${coveragePercentage}%)`);

    return {
        totalEvents: events.length,
        sameSecondDuplicates,
        duplicatePercentage: parseFloat(duplicatePercentage),
        eventsWithMultipleTypes,
        eventsWithEpisodeInfo,
        averageEpisodeDuration,
        minSIGlobal,
        coverage: {
            total: criticalEpisodes.length,
            withEvent: coveredEpisodes,
            percentage: parseFloat(coveragePercentage)
        }
    };
}

/**
 * Valida canonicalización de tipos
 */
async function validateCanonicalization(): Promise<void> {
    logger.info(`\n🔍 Validando canonicalización de tipos...\n`);

    const events = await prisma.stability_events.findMany({
        where: {
            type: {
                contains: ','
            }
        },
        select: {
            type: true,
            details: true
        },
        take: 100 // Muestra de 100 eventos
    });

    logger.info(`📊 Analizando ${events.length} eventos con múltiples tipos...`);

    let redundantTypes = 0;
    let contradictoryTypes = 0;

    for (const event of events) {
        const types = event.type.split(',').map(t => t.trim());
        const details = event.details as any;

        // Verificar redundancias (mismo tipo con diferentes niveles)
        const hasRedundancy = (
            (types.includes('VUELCO_FRONTAL_CRITICO') && types.includes('VUELCO_FRONTAL')) ||
            (types.includes('VUELCO_CRITICO') && types.includes('RIESGO_VUELCO')) ||
            (types.includes('FRENADA_SEVERA') && types.includes('FRENADA_BRUSCA')) ||
            (types.includes('ACELERACION_SEVERA') && types.includes('ACELERACION_FUERTE'))
        );

        if (hasRedundancy) {
            redundantTypes++;
        }

        // Verificar contradicciones (direcciones opuestas)
        const hasContradiction = (
            (types.includes('VUELCO_LATERAL_DERECHA') && types.includes('VUELCO_LATERAL_IZQUIERDA')) ||
            (types.includes('DERIVA_PELIGROSA_DERECHA') && types.includes('DERIVA_PELIGROSA_IZQUIERDA')) ||
            (types.includes('CURVA_RAPIDA_DERECHA') && types.includes('CURVA_RAPIDA_IZQUIERDA'))
        );

        if (hasContradiction) {
            contradictoryTypes++;
        }
    }

    logger.info(`📊 Eventos con tipos redundantes: ${redundantTypes} (${((redundantTypes / events.length) * 100).toFixed(2)}%)`);
    logger.info(`📊 Eventos con tipos contradictorios: ${contradictoryTypes} (${((contradictoryTypes / events.length) * 100).toFixed(2)}%)`);

    if (redundantTypes > 0 || contradictoryTypes > 0) {
        logger.info(`\n⚠️  ADVERTENCIA: Se encontraron tipos redundantes o contradictorios.`);
        logger.info(`   Esto indica que la canonicalización no está funcionando correctamente.`);
    } else {
        logger.info(`\n✅ Canonicalización funcionando correctamente.`);
    }
}

/**
 * Función principal
 */
async function main() {
    const args = process.argv.slice(2);
    const sessionId = args[0];

    if (!sessionId) {
        logger.error('❌ Error: Se requiere sessionId como argumento');
        logger.info('Uso: npx ts-node scripts/analisis/validar-episodios-eventos.ts <sessionId>');
        process.exit(1);
    }

    try {
        await prisma.$connect();

        // Validar episodios de eventos
        const metrics = await validateEpisodeEvents(sessionId);

        // Validar canonicalización
        await validateCanonicalization();

        // Resumen final
        logger.info(`\n📋 RESUMEN DE VALIDACIÓN\n`);
        logger.info(`Total eventos: ${metrics.totalEvents}`);
        logger.info(`Duplicados mismo segundo: ${metrics.sameSecondDuplicates} (${metrics.duplicatePercentage.toFixed(2)}%)`);
        logger.info(`Eventos con múltiples tipos: ${metrics.eventsWithMultipleTypes}`);
        logger.info(`Eventos con info de episodio: ${metrics.eventsWithEpisodeInfo}`);
        if (metrics.averageEpisodeDuration) {
            logger.info(`Duración promedio episodios: ${metrics.averageEpisodeDuration.toFixed(2)}s`);
        }
        logger.info(`Cobertura episodios críticos: ${metrics.coverage.withEvent}/${metrics.coverage.total} (${metrics.coverage.percentage.toFixed(2)}%)`);

        // Verificar objetivos
        logger.info(`\n🎯 OBJETIVOS\n`);
        const duplicateOk = metrics.duplicatePercentage < 15;
        const coverageOk = metrics.coverage.percentage >= 95;
        
        logger.info(`${duplicateOk ? '✅' : '❌'} Duplicados < 15%: ${metrics.duplicatePercentage.toFixed(2)}%`);
        logger.info(`${coverageOk ? '✅' : '❌'} Cobertura ≥ 95%: ${metrics.coverage.percentage.toFixed(2)}%`);

        if (duplicateOk && coverageOk) {
            logger.info(`\n✅ Validación exitosa: Todos los objetivos cumplidos.`);
        } else {
            logger.info(`\n⚠️  Validación con advertencias: Algunos objetivos no cumplidos.`);
        }

    } catch (error: any) {
        logger.error('❌ Error:', error.message);
        process.exit(1);
    } finally {
        await prisma.$disconnect();
    }
}

main();
