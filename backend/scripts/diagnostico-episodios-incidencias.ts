#!/usr/bin/env ts-node
/**
 * Diagnóstico: distribución de episodios e incidencias de estabilidad
 *
 * Analiza stability_events para validar el efecto del filtro minSamples
 * y entender la distribución de severidad, duración y confianza.
 *
 * Uso:
 *   npx ts-node --transpile-only scripts/diagnostico-episodios-incidencias.ts
 *   npx ts-node --transpile-only scripts/diagnostico-episodios-incidencias.ts <orgId>
 *   npx ts-node --transpile-only scripts/diagnostico-episodios-incidencias.ts <orgId> 2025-09-01 2026-03-11
 *
 * Args: [organizationId?] [fechaDesde?] [fechaHasta?]
 *   - Sin args: todas las orgs, últimos 6 meses
 *   - orgId: filtrar por organización
 *   - fechaDesde/fechaHasta: rango (YYYY-MM-DD)
 */

import * as path from 'path';
import * as dotenv from 'dotenv';
dotenv.config({ path: path.join(__dirname, '../.env') });
dotenv.config({ path: path.join(__dirname, '../../.env') });

import { prisma } from '../src/lib/prisma';
import { createLogger } from '../src/utils/logger';

const logger = createLogger('DiagnosticoEpisodios');

const DEFAULT_MONTHS = 6;

function parseArgs(): { orgId?: string; from: Date; to: Date } {
    const args = process.argv.slice(2);
    const orgId = args[0] && args[0].length > 10 ? args[0] : undefined;
    let from: Date;
    let to: Date;

    if (args.length >= 3) {
        from = new Date(args[1]);
        to = new Date(args[2]);
    } else {
        to = new Date();
        from = new Date();
        from.setMonth(from.getMonth() - DEFAULT_MONTHS);
    }

    return { orgId, from, to };
}

async function main() {
    const { orgId, from, to } = parseArgs();

    logger.info('\n=== DIAGNÓSTICO EPISODIOS E INCIDENCIAS ===\n');
    logger.info(`Período: ${from.toISOString().slice(0, 10)} → ${to.toISOString().slice(0, 10)}`);
    if (orgId) logger.info(`Organización: ${orgId}`);
    else logger.info('Organización: todas');

    try {
        // 1. Obtener todos los eventos del período (Prisma)
        const events = await prisma.stability_events.findMany({
            where: {
                timestamp: { gte: from, lt: to },
                ...(orgId ? { Session: { organizationId: orgId } } : {})
            },
            select: {
                id: true,
                severity: true,
                confidence: true,
                details: true
            }
        });

        const bySev = events.reduce((acc, e) => {
            const s = e.severity ?? 'NULL';
            acc[s] = (acc[s] || 0) + 1;
            return acc;
        }, {} as Record<string, number>);

        logger.info('\n--- 1. Conteo por severidad ---');
        Object.entries(bySev)
            .sort((a, b) => b[1] - a[1])
            .forEach(([s, c]) => logger.info(`   ${s}: ${c}`));

        // 3. Distribución de samplesCount (desde details)
        const withSamples: number[] = [];
        const withoutSamples = events.filter((e) => {
            const d = e.details as Record<string, unknown> | null;
            const sc = d?.samplesCount;
            if (typeof sc === 'number') {
                withSamples.push(sc);
                return false;
            }
            return true;
        });

        logger.info('\n--- 2. Distribución de samplesCount (desde details) ---');
        logger.info(`   Eventos con samplesCount: ${withSamples.length}`);
        logger.info(`   Eventos sin samplesCount: ${withoutSamples.length}`);

        if (withSamples.length > 0) {
            const hist: Record<number, number> = {};
            for (const sc of withSamples) {
                hist[sc] = (hist[sc] || 0) + 1;
            }
            const sorted = Object.entries(hist).sort((a, b) => Number(a[0]) - Number(b[0]));
            logger.info('   Histograma (muestras → count):');
            for (const [samples, count] of sorted.slice(0, 20)) {
                const flag = parseInt(samples, 10) < 3 ? ' ← filtrado por minSamples' : '';
                logger.info(`      ${samples} muestras: ${count}${flag}`);
            }
            if (sorted.length > 20) logger.info(`      ... y ${sorted.length - 20} rangos más`);

            const wouldFilter = withSamples.filter((s) => s < 3).length;
            logger.info(`\n   Eventos que habrían sido filtrados por minSamples=3: ${wouldFilter}`);
            if (wouldFilter > 0) {
                logger.info(`   (≈ ${((wouldFilter / withSamples.length) * 100).toFixed(1)}% del total con samplesCount)`);
            }
        }

        // 4. Confianza
        const withConf = events.filter((e) => e.confidence != null);
        const lowConf = withConf.filter((e) => (e.confidence ?? 1) < 0.7);

        logger.info('\n--- 3. Confianza ---');
        logger.info(`   Eventos con confidence: ${withConf.length}`);
        if (withConf.length > 0) {
            const avg = withConf.reduce((s, e) => s + (e.confidence ?? 0), 0) / withConf.length;
            logger.info(`   Confianza media: ${avg.toFixed(3)}`);
            logger.info(`   Eventos con confidence < 0.7: ${lowConf.length}`);
        }

        // 5. Por severidad: confianza media y samplesCount
        const bySevDetails = events.reduce(
            (acc, e) => {
                const s = e.severity ?? 'NULL';
                if (!acc[s]) acc[s] = { count: 0, confSum: 0, confN: 0, samples: [] };
                acc[s].count++;
                if (e.confidence != null) {
                    acc[s].confSum += e.confidence;
                    acc[s].confN++;
                }
                const sc = (e.details as Record<string, unknown>)?.samplesCount;
                if (typeof sc === 'number') acc[s].samples.push(sc);
                return acc;
            },
            {} as Record<
                string,
                { count: number; confSum: number; confN: number; samples: number[] }
            >
        );

        logger.info('\n--- 4. Por severidad: confianza y samplesCount ---');
        for (const [sev, data] of Object.entries(bySevDetails).sort(
            (a, b) => b[1].count - a[1].count
        )) {
            const avgConf = data.confN > 0 ? (data.confSum / data.confN).toFixed(3) : '-';
            const avgSamples =
                data.samples.length > 0
                    ? (data.samples.reduce((a, b) => a + b, 0) / data.samples.length).toFixed(1)
                    : '-';
            const under3 = data.samples.filter((s) => s < 3).length;
            logger.info(
                `   ${sev}: ${data.count} eventos | conf.media=${avgConf} | samples.media=${avgSamples} | ${under3} con <3 muestras`
            );
        }

        logger.info('\n=== DIAGNÓSTICO COMPLETADO ===\n');
    } catch (err) {
        logger.error('Error en diagnóstico:', err instanceof Error ? err.message : err);
        throw err;
    } finally {
        await prisma.$disconnect();
    }
}

main();
