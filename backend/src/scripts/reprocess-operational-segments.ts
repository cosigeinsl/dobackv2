/**
 * Script para reprocesar segmentos operacionales de TODAS las sesiones.
 * Usa generateOperationalSegments del OperationalKeyCalculator actual.
 *
 * Motivo: fix del TTL de rotativo (de 5 min hardcodeado a 15 min ON / 12h OFF).
 * Los segmentos existentes fueron calculados con el TTL incorrecto — Clave 3 no se generaba.
 *
 * Uso:
 *   npx ts-node backend/src/scripts/reprocess-operational-segments.ts              # todas las sesiones
 *   npx ts-node backend/src/scripts/reprocess-operational-segments.ts <sessionId>  # una sesión específica
 */

import { PrismaClient } from '@prisma/client';
import { generateOperationalSegments } from '../services/OperationalKeyCalculator';
import { createLogger } from '../utils/logger';

const prisma = new PrismaClient();
const logger = createLogger('ReprocessSegments');

async function main() {
    const singleSessionId = process.argv[2];

    logger.info('Iniciando reprocesamiento de segmentos operacionales...');
    logger.info(`Modo: ${singleSessionId ? `sesión ${singleSessionId}` : 'TODAS las sesiones'}`);

    // Snapshot ANTES
    const antes = await prisma.$queryRaw<Array<{ clave: number; count: bigint; hours: number }>>`
        SELECT
            clave,
            COUNT(*) as count,
            ROUND(SUM("durationSeconds")::numeric / 3600, 2) as hours
        FROM operational_state_segments
        GROUP BY clave
        ORDER BY clave
    `;

    logger.info('\nEstado ANTES del reprocesamiento:');
    printClaveTable(antes);

    // Obtener sesiones a procesar
    let sessions: Array<{ id: string; vehicleId: string; startTime: Date }>;

    if (singleSessionId) {
        const session = await prisma.session.findUnique({
            where: { id: singleSessionId },
            select: { id: true, vehicleId: true, startTime: true }
        });
        if (!session) {
            logger.error(`Sesión ${singleSessionId} no encontrada`);
            process.exit(1);
        }
        sessions = [session];
    } else {
        // Todas las sesiones que tienen GPS (sin GPS no hay nada que procesar)
        sessions = await prisma.$queryRaw<Array<{ id: string; vehicleId: string; startTime: Date }>>`
            SELECT DISTINCT s.id, s."vehicleId", s."startTime"
            FROM "Session" s
            INNER JOIN "GpsMeasurement" g ON g."sessionId" = s.id
            ORDER BY s."startTime" ASC
        `;
    }

    logger.info(`Sesiones a procesar: ${sessions.length}\n`);

    let procesados = 0;
    let conSegmentos = 0;
    let errors = 0;
    const errorDetails: string[] = [];

    for (const session of sessions) {
        try {
            // generateOperationalSegments ya hace delete + insert internamente
            const segments = await generateOperationalSegments(session.id);
            procesados++;

            if (segments.length > 0) {
                conSegmentos++;
            }

            // Progreso cada 20 sesiones
            if (procesados % 20 === 0) {
                logger.info(`Progreso: ${procesados}/${sessions.length} (${((procesados / sessions.length) * 100).toFixed(1)}%)`);
            }
        } catch (error: unknown) {
            errors++;
            const msg = error instanceof Error ? error.message : String(error);
            errorDetails.push(`${session.id.substring(0, 8)}: ${msg}`);
        }
    }

    // Resultados
    logger.info('\n========================================');
    logger.info('  REPROCESAMIENTO COMPLETADO');
    logger.info('========================================');
    logger.info(`Total sesiones: ${sessions.length}`);
    logger.info(`Procesadas OK: ${procesados}`);
    logger.info(`Con segmentos: ${conSegmentos}`);
    logger.info(`Errores: ${errors}`);

    if (errors > 0) {
        logger.warn('\nErrores:');
        errorDetails.slice(0, 10).forEach(e => logger.warn(`  - ${e}`));
        if (errorDetails.length > 10) {
            logger.warn(`  ... y ${errorDetails.length - 10} más`);
        }
    }

    // Snapshot DESPUÉS
    const despues = await prisma.$queryRaw<Array<{ clave: number; count: bigint; hours: number }>>`
        SELECT
            clave,
            COUNT(*) as count,
            ROUND(SUM("durationSeconds")::numeric / 3600, 2) as hours
        FROM operational_state_segments
        GROUP BY clave
        ORDER BY clave
    `;

    logger.info('\nEstado DESPUÉS del reprocesamiento:');
    printClaveTable(despues);

    // Comparación
    logger.info('\nComparación (ANTES → DESPUÉS):');
    const claveNames: Record<number, string> = {
        0: 'Taller', 1: 'Parque', 2: 'Emergencia',
        3: 'Siniestro', 4: 'Retirada', 5: 'Regreso'
    };
    for (const clave of [0, 1, 2, 3, 5]) {
        const a = antes.find(r => r.clave === clave);
        const d = despues.find(r => r.clave === clave);
        const horasAntes = a?.hours ?? 0;
        const horasDespues = d?.hours ?? 0;
        const diff = horasDespues - horasAntes;
        const signo = diff >= 0 ? '+' : '';
        logger.info(`  Clave ${clave} (${claveNames[clave]}): ${horasAntes}h → ${horasDespues}h (${signo}${diff.toFixed(2)}h)`);
    }

    await prisma.$disconnect();
}

function printClaveTable(rows: Array<{ clave: number; count: bigint; hours: number }>) {
    const claveNames: Record<number, string> = {
        0: 'Taller', 1: 'Parque', 2: 'Emergencia',
        3: 'Siniestro', 4: 'Retirada', 5: 'Regreso'
    };
    if (rows.length === 0) {
        logger.info('  (sin segmentos)');
        return;
    }
    for (const r of rows) {
        logger.info(`  Clave ${r.clave} (${claveNames[r.clave] ?? '?'}): ${r.count} segmentos, ${r.hours}h`);
    }
}

main()
    .then(() => {
        logger.info('\nScript completado.');
        process.exit(0);
    })
    .catch((error) => {
        logger.error('Error fatal:', error);
        process.exit(1);
    });
