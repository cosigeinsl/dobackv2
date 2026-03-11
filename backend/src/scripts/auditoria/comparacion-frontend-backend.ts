/**
 * 🔍 COMPARACIÓN FRONTEND vs BACKEND - VALIDACIÓN EXACTA
 * 
 * Este script simula EXACTAMENTE lo que hace el endpoint /api/kpis/summary
 * y compara con los datos reales en BD para detectar discrepancias
 * 
 * Ejecutar: npx ts-node --esm backend/src/scripts/auditoria/comparacion-frontend-backend.ts
 */

import { PrismaClient, Prisma } from '@prisma/client';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';
import * as fs from 'fs';
import { logger } from '../../utils/logger';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

const prisma = new PrismaClient();

interface ComparisonResult {
    metric: string;
    frontendValue: any;
    backendValue: any;
    rawDataValue: any;
    match: boolean;
    discrepancy: string;
}

class FrontendBackendComparator {
    private results: ComparisonResult[] = [];

    /**
     * Normaliza SI igual que el endpoint /api/kpis/summary
     */
    private normalizeSi(raw: unknown): number | null {
        if (raw === null || raw === undefined) return null;
        const value = Number(raw);
        if (!Number.isFinite(value)) {
            return null;
        }

        if (value < 0) {
            return Math.max(value, 0);
        }

        // Valores muy pequeños (0.009 → 0.9) se escalan cuando el resultado permanece bajo 1.2
        if (value > 0 && value < 0.2) {
            const scaled = value * 100;
            if (scaled <= 1.2) {
                return Math.min(Math.max(scaled, 0), 1);
            }
        }

        // Valores almacenados como porcentajes (90 → 0.9)
        if (value > 1 && value <= 120) {
            return value / 100;
        }

        // Valores ya normalizados [0, 1]
        if (value >= 0 && value <= 1) {
            return value;
        }

        return null;
    }

    /**
     * Simula EXACTAMENTE el cálculo de eventos del endpoint /api/kpis/summary
     */
    async simulateKPISummaryEndpoint(vehicleId: string, from: Date, to: Date) {
        logger.info('\n🔄 SIMULANDO: /api/kpis/summary');
        logger.info('='.repeat(80));

        // 1. Obtener sesiones (igual que el endpoint)
        const sessions = await prisma.session.findMany({
            where: {
                vehicleId,
                startTime: { gte: from, lte: to }
            },
            select: { id: true }
        });

        const sessionIds = sessions.map(s => s.id);
        logger.info(`  ✓ Sesiones: ${sessionIds.length}`);

        // 2. Obtener eventos con deduplicación (igual que el endpoint)
        const dedupQuery = Prisma.sql`
            WITH base AS (
                SELECT
                    se."session_id",
                    se."timestamp",
                    se.type,
                    se.severity,
                    COALESCE(
                        NULLIF(se.details->>'si', '')::numeric,
                        NULLIF(se.details#>>'{valores,si}', '')::numeric
                    ) AS raw_si,
                    floor(EXTRACT(EPOCH FROM se."timestamp") / 10) AS bucket_key,
                    ROW_NUMBER() OVER (
                        PARTITION BY se."session_id", se.type, floor(EXTRACT(EPOCH FROM se."timestamp") / 10)
                        ORDER BY
                            CASE
                                WHEN se.severity ILIKE '%cri%' OR se.severity ILIKE '%grav%' THEN 1
                                WHEN se.severity ILIKE '%mod%' THEN 2
                                ELSE 3
                            END,
                            se."timestamp"
                    ) AS rn
                FROM stability_events se
                WHERE se."session_id" = ANY(${sessionIds}::text[])
                    AND se."timestamp" >= ${from}
                    AND se."timestamp" < ${to}
            )
            SELECT
                b."session_id",
                to_timestamp(b.bucket_key * 10) AS bucket,
                b.type,
                b.severity,
                b.raw_si
            FROM base b
            WHERE b.rn = 1
            ORDER BY bucket DESC
        `;

        const dedupEvents = await prisma.$queryRaw<Array<{
            session_id: string;
            bucket: Date;
            type: string | null;
            severity: string | null;
            raw_si: number | null;
        }>>(dedupQuery);

        logger.info(`  ✓ Eventos después de deduplicación: ${dedupEvents.length}`);

        // 3. Clasificar por SI (igual que el endpoint)
        let critical = 0;
        let moderate = 0;
        let light = 0;
        let skipped = 0;

        for (const event of dedupEvents) {
            let normalizedSi = this.normalizeSi(event.raw_si);

            if (normalizedSi === null || normalizedSi === 0) {
                skipped++;
                continue;
            }

            if (normalizedSi >= 0.50) {
                continue; // Fuera de rango
            }

            const bucketKey = normalizedSi < 0.20 ? 'critical' : normalizedSi < 0.35 ? 'moderate' : 'light';

            if (bucketKey === 'critical') critical++;
            else if (bucketKey === 'moderate') moderate++;
            else light++;
        }

        logger.info(`  ✓ Clasificación: Critical: ${critical}, Moderate: ${moderate}, Light: ${light}`);
        logger.info(`  ✓ Omitidos (sin SI o SI>=0.50): ${skipped}`);

        return {
            critical,
            moderate,
            light,
            total: critical + moderate + light,
            skipped,
            dedupEvents: dedupEvents.length,
            rawEvents: 0 // Se calculará después
        };
    }

    /**
     * Obtiene eventos SIN deduplicación (datos crudos)
     */
    async getRawEvents(vehicleId: string, from: Date, to: Date) {
        const sessions = await prisma.session.findMany({
            where: {
                vehicleId,
                startTime: { gte: from, lte: to }
            },
            select: { id: true }
        });

        const events = await prisma.stability_events.findMany({
            where: {
                session_id: { in: sessions.map(s => s.id) },
                timestamp: { gte: from, lte: to }
            },
            select: {
                id: true,
                severity: true,
                details: true
            }
        });

        let graves = 0;
        let moderadas = 0;
        let leves = 0;

        for (const event of events) {
            const severity = (event.severity || '').toString().toUpperCase();
            const details = event.details as any;
            const si = details?.valores?.si ?? details?.si ?? details?.SI ?? null;
            const normalizedSi = si !== null ? this.normalizeSi(si) : null;

            if (normalizedSi !== null) {
                if (normalizedSi < 0.20) graves++;
                else if (normalizedSi >= 0.20 && normalizedSi < 0.35) moderadas++;
                else if (normalizedSi >= 0.35 && normalizedSi < 0.50) leves++;
            } else {
                // Usar severity si no hay SI
                if (severity === 'GRAVE' || severity === 'G') graves++;
                else if (severity === 'MODERADA' || severity === 'M') moderadas++;
                else leves++;
            }
        }

        return {
            graves,
            moderadas,
            leves,
            total: events.length
        };
    }

    /**
     * Compara valores
     */
    async compare(vehicleId: string, from: Date, to: Date) {
        logger.info('\n🔍 COMPARACIÓN FRONTEND vs BACKEND');
        logger.info(`Vehículo: ${vehicleId}`);
        logger.info(`Período: ${from.toISOString()} - ${to.toISOString()}`);
        logger.info('='.repeat(80));

        // Simular endpoint
        const endpointResult = await this.simulateKPISummaryEndpoint(vehicleId, from, to);

        // Obtener datos crudos
        const rawEvents = await this.getRawEvents(vehicleId, from, to);

        logger.info('\n📊 COMPARACIÓN:');
        logger.info(`  Endpoint /api/kpis/summary:`);
        logger.info(`    - Critical: ${endpointResult.critical}`);
        logger.info(`    - Moderate: ${endpointResult.moderate}`);
        logger.info(`    - Light: ${endpointResult.light}`);
        logger.info(`    - Total: ${endpointResult.total}`);
        logger.info(`    - Eventos después de dedup: ${endpointResult.dedupEvents}`);

        logger.info(`\n  Datos crudos (sin deduplicación):`);
        logger.info(`    - Graves: ${rawEvents.graves}`);
        logger.info(`    - Moderadas: ${rawEvents.moderadas}`);
        logger.info(`    - Leves: ${rawEvents.leves}`);
        logger.info(`    - Total eventos: ${rawEvents.total}`);

        // Comparar
        const discrepancies: string[] = [];

        if (endpointResult.critical !== rawEvents.graves) {
            discrepancies.push(`Critical/Graves: Endpoint=${endpointResult.critical}, Crudo=${rawEvents.graves} (diferencia: ${Math.abs(endpointResult.critical - rawEvents.graves)})`);
        }

        if (endpointResult.moderate !== rawEvents.moderadas) {
            discrepancies.push(`Moderate/Moderadas: Endpoint=${endpointResult.moderate}, Crudo=${rawEvents.moderadas} (diferencia: ${Math.abs(endpointResult.moderate - rawEvents.moderadas)})`);
        }

        if (endpointResult.light !== rawEvents.leves) {
            discrepancies.push(`Light/Leves: Endpoint=${endpointResult.light}, Crudo=${rawEvents.leves} (diferencia: ${Math.abs(endpointResult.light - rawEvents.leves)})`);
        }

        if (endpointResult.dedupEvents < rawEvents.total) {
            discrepancies.push(`Deduplicación: ${rawEvents.total - endpointResult.dedupEvents} eventos fueron deduplicados (agrupados en ventanas de 10 segundos)`);
        }

        if (discrepancies.length > 0) {
            logger.warn('\n⚠️  DISCREPANCIAS ENCONTRADAS:');
            discrepancies.forEach((d, i) => {
                logger.warn(`  ${i + 1}. ${d}`);
            });
        } else {
            logger.info('\n✅ Sin discrepancias');
        }

        // Guardar reporte
        const report = {
            timestamp: new Date().toISOString(),
            vehicleId,
            from: from.toISOString(),
            to: to.toISOString(),
            endpointResult,
            rawEvents,
            discrepancies
        };

        const reportDir = join(__dirname, '../../../../docs/AUDITORIA');
        if (!fs.existsSync(reportDir)) {
            fs.mkdirSync(reportDir, { recursive: true });
        }
        const reportPath = join(reportDir, 'COMPARACION_FRONTEND_BACKEND.json');
        fs.writeFileSync(reportPath, JSON.stringify(report, null, 2));

        logger.info(`\n📄 Reporte guardado en: ${reportPath}`);

        return report;
    }
}

// Ejecutar
async function main() {
    const comparator = new FrontendBackendComparator();

    const vehicleId = '57fb462e-129a-4d4b-b6d2-414deadc5ba6';
    const from = new Date('2025-10-01T00:00:00Z');
    const to = new Date('2025-10-31T23:59:59Z');

    await comparator.compare(vehicleId, from, to);

    await prisma.$disconnect();
}

const isMainModule = import.meta.url === `file://${process.argv[1]}` || 
                     process.argv[1]?.endsWith('comparacion-frontend-backend.ts');

if (isMainModule) {
    main().catch((err) => logger.error(err));
}

export { FrontendBackendComparator };

