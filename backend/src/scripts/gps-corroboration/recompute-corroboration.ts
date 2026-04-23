/**
 * Recalcula la tabla `stability_event_corroboration` invocando el servicio
 * `StabilityEventCorroborationService` desde línea de comandos.
 *
 * Ver criterio y justificación en ADR-0018 + README del directorio.
 *
 * Uso:
 *   cd backend
 *   npx ts-node src/scripts/gps-corroboration/recompute-corroboration.ts \
 *       --orgId=<uuid> --from=2025-09-01 --to=2026-04-23
 *
 * Variables opcionales:
 *   --speedDelta    km/h  (default 5)
 *   --headingDelta  grados (default 15)
 *   --windowMs      milisegundos (default 2000)
 *   --incremental   sólo eventos sin fila en stability_event_corroboration
 */

import { prisma } from '../../lib/prisma';
import { corroborateStabilityEvents } from '../../services/StabilityEventCorroborationService';

function arg(name: string, fallback?: string): string | undefined {
    const found = process.argv.find((a) => a.startsWith(`--${name}=`));
    return found ? found.split('=').slice(1).join('=') : fallback;
}

async function main() {
    const orgId = arg('orgId');
    const from = arg('from');
    const to = arg('to');
    const speedDelta = Number(arg('speedDelta', '5'));
    const headingDelta = Number(arg('headingDelta', '15'));
    const windowMs = Number(arg('windowMs', '2000'));
    const incremental = process.argv.includes('--incremental');

    const fromDate = from ? new Date(from) : undefined;
    const toDate = to ? new Date(to) : undefined;
    if (fromDate && isNaN(fromDate.getTime())) {
        console.error('--from debe ser una fecha válida YYYY-MM-DD');
        process.exit(2);
    }
    if (toDate && isNaN(toDate.getTime())) {
        console.error('--to debe ser una fecha válida YYYY-MM-DD');
        process.exit(2);
    }

    console.log(`orgId=${orgId ?? 'todas'} from=${from ?? 'sin-limite'} to=${to ?? 'sin-limite'} speedDelta=${speedDelta}kmh headingDelta=${headingDelta}° window=±${windowMs}ms incremental=${incremental}`);

    const result = await corroborateStabilityEvents({
        organizationId: orgId,
        from: fromDate,
        to: toDate,
        speedDeltaKmh: speedDelta,
        headingDeltaDeg: headingDelta,
        windowMs,
        incrementalOnly: incremental,
    });

    console.log(`\nResultado:`);
    console.log(`  Eventos escaneados:    ${result.eventsScanned}`);
    console.log(`  Eventos corroborados:  ${result.eventsCorroborated}`);
    console.log(`  Eventos sin GPS:       ${result.eventsSkippedNoGps}`);
    console.log(`  Filas upserted:        ${result.upsertedRows}`);
    console.log(`  Duración:              ${result.durationMs} ms`);
}

main()
    .catch((e) => {
        console.error('FATAL:', e instanceof Error ? e.stack : e);
        process.exit(1);
    })
    .finally(async () => {
        await prisma.$disconnect();
    });
