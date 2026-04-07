/**
 * Pipeline Tracking — Smoke Test
 *
 * Valida end-to-end que ProcessingTrackingService escribe en la tabla
 * processing_events y que el ciclo start → update × N → complete deja
 * un trail consistente.
 *
 * NO toca el processor real ni el filesystem. Llama al service standalone
 * con datos sintéticos para verificar el plumbing service ↔ Prisma.
 *
 * Uso:
 *   npm run pipeline:smoke
 *
 * Requiere: DATABASE_URL apuntando a una BD viva (Postgres + Prisma migrado).
 * No requiere stack levantado, no requiere Redis, no requiere HTTP.
 */

import { ProcessingTrackingService } from '../services/ProcessingTrackingService';
import { prisma } from '../lib/prisma';

interface SmokeFile {
    fileType: 'CAN' | 'ESTABILIDAD' | 'GPS' | 'ROTATIVO';
    fileName: string;
}

async function pickSmokeOrgAndVehicle(): Promise<{ orgId: string; vehicleId: string } | null> {
    // Buscamos cualquier vehicle activo de cualquier org para no inventar IDs.
    const existing = await prisma.vehicle.findFirst({
        where: { active: true },
        select: { id: true, organizationId: true, identifier: true, name: true }
    });
    if (existing) {
        return { orgId: existing.organizationId, vehicleId: existing.id };
    }

    // Si no hay vehicles, intentamos crear uno mínimo en cualquier org existente.
    const org = await prisma.organization.findFirst({ select: { id: true, name: true } });
    if (!org) return null;

    const stamp = Date.now().toString(36);
    const created = await prisma.vehicle.create({
        data: {
            name: `SMOKE-${stamp}`,
            model: 'SmokeTest',
            licensePlate: `SMOKE-${stamp}`,
            identifier: `SMOKE${stamp.toUpperCase()}`,
            organizationId: org.id,
            type: 'FIRE_TRUCK',
            status: 'ACTIVE',
            active: true,
            updatedAt: new Date()
        },
        select: { id: true, organizationId: true }
    });
    console.log(`▶ No había vehicles, creado smoke vehicle: ${created.id} en org ${org.name}`);
    return { orgId: created.organizationId, vehicleId: created.id };
}

async function main() {
    console.log('═══════════════════════════════════════════════════════════════');
    console.log('  PIPELINE TRACKING — SMOKE TEST');
    console.log('═══════════════════════════════════════════════════════════════\n');

    // 1) Resolver org+vehicle reales (no inventar IDs).
    const target = await pickSmokeOrgAndVehicle();
    if (!target) {
        console.error('❌ No hay ningún vehicle activo en BD. Crea uno antes de correr el smoke test.');
        process.exit(1);
    }
    console.log(`▶ Target: vehicleId=${target.vehicleId} orgId=${target.orgId}`);

    // 2) Snapshot pre-test: cuántos eventos hay para este vehicle ANTES.
    const eventsBefore = await prisma.processingEvent.count({
        where: { vehicleId: target.vehicleId, organizationId: target.orgId }
    });
    console.log(`▶ Eventos en BD antes del smoke test: ${eventsBefore}\n`);

    const tracking = new ProcessingTrackingService();
    const runTag = `smoke-${Date.now()}`;
    const smokeFiles: SmokeFile[] = [
        { fileType: 'ESTABILIDAD', fileName: `ESTABILIDAD_SMOKE_${runTag}.txt` },
        { fileType: 'GPS', fileName: `GPS_SMOKE_${runTag}.txt` },
        { fileType: 'ROTATIVO', fileName: `ROTATIVO_SMOKE_${runTag}.txt` }
    ];

    const eventIds: string[] = [];
    const startedAt = Date.now();

    // 3) Fase ingestion: startProcessing por archivo.
    console.log('━━━ Fase 1: ingestion (startProcessing) ━━━');
    for (const f of smokeFiles) {
        const eventId = await tracking.startProcessing({
            fileName: f.fileName,
            filePath: `smoke://${target.orgId}/${target.vehicleId}/${f.fileType}.txt`,
            fileType: f.fileType,
            vehicleId: target.vehicleId,
            organizationId: target.orgId,
            metadata: { step: 'ingestion', smokeRun: runTag }
        });
        eventIds.push(eventId);
        console.log(`  ✓ ${f.fileType.padEnd(11)} eventId=${eventId}`);
    }

    // 4) Fases de progreso (parsing → correlation → validation).
    const phases: Array<{ step: string; payload: Record<string, unknown> }> = [
        { step: 'processing.parsing', payload: { sessionsDetected: 3 } },
        { step: 'processing.correlation', payload: { correlatedSessions: 2, rejectedSessions: 1 } },
        { step: 'validation', payload: { validSessions: 2, invalidSessions: 0 } }
    ];
    for (const phase of phases) {
        console.log(`━━━ Fase: ${phase.step} (updateProgress) ━━━`);
        for (const eventId of eventIds) {
            await tracking.updateProgress(eventId, 0, { step: phase.step, ...phase.payload });
            console.log(`  ✓ updated ${eventId}`);
        }
    }

    // 5) Fase result: completeProcessing.
    console.log('━━━ Fase 5: result (completeProcessing) ━━━');
    const totalTime = Date.now() - startedAt;
    for (const eventId of eventIds) {
        await tracking.completeProcessing(eventId, 1500, totalTime, {
            step: 'result',
            sesionesCreadas: 2,
            sesionesOmitidas: 0,
            smokeRun: runTag
        });
        console.log(`  ✓ completed ${eventId}`);
    }

    // 6) Verificación post-test.
    console.log('\n━━━ Verificación ━━━');
    const eventsAfter = await prisma.processingEvent.count({
        where: { vehicleId: target.vehicleId, organizationId: target.orgId }
    });
    const delta = eventsAfter - eventsBefore;
    console.log(`▶ Eventos en BD después: ${eventsAfter} (delta: +${delta})`);

    if (delta !== smokeFiles.length) {
        console.error(`\n❌ FAIL — Esperaba +${smokeFiles.length} eventos, obtuve +${delta}`);
        process.exit(2);
    }

    // 7) Leer los eventos creados y mostrar su estado final.
    const created = await prisma.processingEvent.findMany({
        where: {
            vehicleId: target.vehicleId,
            organizationId: target.orgId,
            id: { in: eventIds }
        },
        orderBy: { timestamp: 'asc' }
    });

    console.log(`\n▶ Eventos creados (${created.length}):`);
    for (const e of created) {
        const meta = e.metadata as Record<string, unknown> | null;
        const lastStep = meta && typeof meta === 'object' ? (meta.step as string | undefined) : undefined;
        console.log(
            `  • ${e.fileType.padEnd(11)} ${e.status.padEnd(11)} ` +
            `points=${e.dataPointsProcessed ?? 0} ` +
            `time=${e.processingTime ?? 0}ms ` +
            `lastStep=${lastStep ?? 'n/a'}`
        );
    }

    const allCompleted = created.every(e => e.status === 'COMPLETED');
    const allHaveTime = created.every(e => (e.processingTime ?? 0) > 0);

    console.log('\n━━━ Resultado ━━━');
    console.log(`  events created           : ${delta === smokeFiles.length ? '✓' : '✗'}`);
    console.log(`  all status = COMPLETED   : ${allCompleted ? '✓' : '✗'}`);
    console.log(`  all have processingTime  : ${allHaveTime ? '✓' : '✗'}`);

    if (!allCompleted || !allHaveTime) {
        console.error('\n❌ FAIL — alguna verificación falló (ver arriba)');
        process.exit(3);
    }

    console.log('\n✅ SMOKE TEST PASSED');
    console.log('   ProcessingTrackingService escribe correctamente en processing_events.');
    console.log(`   Run tag: ${runTag} (filtra con metadata->>'smokeRun' = '${runTag}')\n`);

    await prisma.$disconnect();
}

main().catch(async err => {
    console.error('\n💥 ERROR INESPERADO en smoke test:', err);
    await prisma.$disconnect();
    process.exit(1);
});
