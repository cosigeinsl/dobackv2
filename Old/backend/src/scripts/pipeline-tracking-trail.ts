/**
 * Pipeline Tracking — Trail Inspector
 *
 * Muestra los últimos N eventos de processing_events agrupados por archivo,
 * con su trail completo de fases. Útil después de un upload real para
 * verificar que UnifiedFileProcessorV2 está dejando rastro.
 *
 * Uso:
 *   npm run pipeline:trail              # últimos 20 eventos
 *   npm run pipeline:trail -- --limit 50
 *   npm run pipeline:trail -- --vehicle <vehicleId>
 *   npm run pipeline:trail -- --status FAILED
 *
 * Requiere: DATABASE_URL apuntando a una BD viva.
 */

import { prisma } from '../lib/prisma';

interface Args {
    limit: number;
    vehicleId?: string;
    status?: string;
}

function parseArgs(): Args {
    const args: Args = { limit: 20 };
    const argv = process.argv.slice(2);
    for (let i = 0; i < argv.length; i++) {
        const a = argv[i];
        if (a === '--limit' && argv[i + 1]) {
            args.limit = Number.parseInt(argv[++i], 10);
        } else if (a === '--vehicle' && argv[i + 1]) {
            args.vehicleId = argv[++i];
        } else if (a === '--status' && argv[i + 1]) {
            args.status = argv[++i];
        }
    }
    return args;
}

function formatStatus(s: string): string {
    const colors: Record<string, string> = {
        STARTED: '🟡',
        PROCESSING: '🔵',
        COMPLETED: '🟢',
        FAILED: '🔴',
        SKIPPED: '⚪'
    };
    return `${colors[s] ?? '·'} ${s}`;
}

async function main() {
    const args = parseArgs();

    const where: Record<string, unknown> = {};
    if (args.vehicleId) where.vehicleId = args.vehicleId;
    if (args.status) where.status = args.status;

    const events = await prisma.processingEvent.findMany({
        where,
        orderBy: { timestamp: 'desc' },
        take: args.limit,
        include: {
            Vehicle: { select: { identifier: true, name: true } },
            Organization: { select: { name: true } }
        }
    });

    console.log('═══════════════════════════════════════════════════════════════');
    console.log(`  PIPELINE TRACKING — TRAIL  (mostrando ${events.length} eventos)`);
    if (args.vehicleId) console.log(`  filtro vehicleId=${args.vehicleId}`);
    if (args.status) console.log(`  filtro status=${args.status}`);
    console.log('═══════════════════════════════════════════════════════════════\n');

    if (events.length === 0) {
        console.log('Sin eventos. Posibles causas:');
        console.log('  1. La tabla processing_events está vacía (no ha entrado ningún archivo aún).');
        console.log('  2. UnifiedFileProcessorV2.procesarGrupo no ha sido invocado todavía.');
        console.log('  3. Las migraciones no están aplicadas (verifica con `prisma migrate status`).');
        await prisma.$disconnect();
        return;
    }

    for (const e of events) {
        const meta = (e.metadata as Record<string, unknown> | null) ?? {};
        const step = meta.step as string | undefined;
        const veh = e.Vehicle as { identifier?: string; name?: string } | null;
        const org = e.Organization as { name?: string } | null;
        const vehLabel = veh ? `${veh.identifier ?? '??'}/${veh.name ?? ''}` : e.vehicleId;
        const orgLabel = org?.name ?? e.organizationId.slice(0, 8);

        console.log(`┌─ ${formatStatus(e.status)}  ${e.fileType.padEnd(11)} ${e.fileName}`);
        console.log(`│  ts=${e.timestamp.toISOString()}  dur=${e.processingTime ?? 0}ms  points=${e.dataPointsProcessed ?? 0}`);
        console.log(`│  vehicle=${vehLabel}  org=${orgLabel}`);
        if (step) console.log(`│  lastStep=${step}`);
        if (e.errorMessage) console.log(`│  ❌ error=${e.errorCode ?? '?'}: ${e.errorMessage}`);

        // Pretty-print metadata sin spam (solo claves útiles).
        const interestingKeys = [
            'sesionesCreadas', 'sesionesOmitidas', 'sesionesRechazadasPorFiltro',
            'estSessionsCount', 'gpsSessionsCount', 'rotSessionsCount',
            'correlatedSessionsCount', 'rejectedSessionsCount',
            'validSessionsCount', 'invalidSessionsCount',
            'problemasCount', 'warningsCount',
            'groupKey', 'smokeRun', 'sessionsDetected'
        ];
        const interesting: Record<string, unknown> = {};
        for (const k of interestingKeys) if (meta[k] !== undefined) interesting[k] = meta[k];
        if (Object.keys(interesting).length > 0) {
            console.log(`│  meta=${JSON.stringify(interesting)}`);
        }
        console.log(`└─ id=${e.id}\n`);
    }

    // Resumen agregado.
    const byStatus = new Map<string, number>();
    const byType = new Map<string, number>();
    for (const e of events) {
        byStatus.set(e.status, (byStatus.get(e.status) ?? 0) + 1);
        byType.set(e.fileType, (byType.get(e.fileType) ?? 0) + 1);
    }
    console.log('━━━ Resumen ━━━');
    console.log('  Por status:');
    for (const [s, n] of byStatus) console.log(`    ${formatStatus(s)}: ${n}`);
    console.log('  Por tipo:');
    for (const [t, n] of byType) console.log(`    ${t.padEnd(11)}: ${n}`);

    // Detección de health: si todos están STARTED hace mucho rato, hay un cuelgue.
    const stale = events.filter(e =>
        e.status === 'STARTED' &&
        Date.now() - e.timestamp.getTime() > 10 * 60 * 1000
    );
    if (stale.length > 0) {
        console.log(`\n⚠️  ${stale.length} eventos en STARTED por más de 10min — posible cuelgue del pipeline`);
    }

    await prisma.$disconnect();
}

main().catch(async err => {
    console.error('💥 Error:', err);
    await prisma.$disconnect();
    process.exit(1);
});
