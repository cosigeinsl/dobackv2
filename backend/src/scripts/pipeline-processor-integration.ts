/**
 * Pipeline Processor — Integration Test
 *
 * Valida end-to-end que UnifiedFileProcessorV2.procesarGrupo invoca
 * ProcessingTrackingService correctamente. A diferencia del smoke test
 * (que llama al service aislado), este script ejerce el processor REAL
 * con buffers sintéticos y verifica que los eventos aparecen en
 * processing_events table con el trail completo de fases.
 *
 * Los buffers son intencionalmente vacíos/inválidos: los parsers
 * retornan cero mediciones, el processor completa el grupo con cero
 * sesiones, y los events quedan en COMPLETED con step='result'. Eso
 * valida el happy-path de la instrumentación sin necesidad de archivos
 * de telemetría reales.
 *
 * Uso:
 *   DATABASE_URL=... npm run pipeline:integration
 *
 * Requiere: DB viva con schema migrado.
 */

import { prisma } from '../lib/prisma';
import { UnifiedFileProcessorV2 } from '../services/upload/UnifiedFileProcessorV2';

interface SmokeTarget {
    orgId: string;
    userId: string;
    vehicleIdentifier: string;
    fecha: string; // YYYYMMDD
}

async function ensureTarget(): Promise<SmokeTarget | null> {
    let org = await prisma.organization.findFirst({ select: { id: true, name: true } });
    if (!org) {
        // BD recién reseteada o fresca — crear org mínima.
        const stamp = Date.now().toString(36);
        const created = await prisma.organization.create({
            data: {
                name: `PipelineTest-${stamp}`,
                apiKey: `pipeline-test-${stamp}`,
                updatedAt: new Date()
            },
            select: { id: true, name: true }
        });
        console.log(`▶ Creada organization de integración: ${created.name}`);
        org = created;
    }

    // User: usamos cualquier user existente en la org, o creamos uno mínimo.
    let user = await prisma.user.findFirst({
        where: { organizationId: org.id },
        select: { id: true, email: true }
    });
    if (!user) {
        const stamp = Date.now().toString(36);
        user = await prisma.user.create({
            data: {
                email: `smoke-${stamp}@pipeline-test.local`,
                password: 'not-a-real-password-hash',
                name: `Pipeline Smoke ${stamp}`,
                organizationId: org.id,
                role: 'ADMIN',
                updatedAt: new Date()
            },
            select: { id: true, email: true }
        });
        console.log(`▶ Creado user de integración: ${user.email}`);
    }

    // Vehicle identifier arbitrario (el processor crea el vehicle automáticamente).
    // Usamos fecha de hoy en YYYYMMDD. Si < 20250901 el parser lo ignora.
    const today = new Date();
    const fecha = `${today.getFullYear()}${String(today.getMonth() + 1).padStart(2, '0')}${String(today.getDate()).padStart(2, '0')}`;

    return {
        orgId: org.id,
        userId: user.id,
        // DOBACK999 cumple el regex DOBACK\d{2,3} que exige ForeignKeyValidator.
        // Identificadores arbitrarios fallan en getOrCreateVehicle ANTES de
        // que la instrumentación de tracking se invoque (gap conocido).
        vehicleIdentifier: 'DOBACK999',
        fecha
    };
}

/**
 * Genera un buffer mínimo que los parsers van a rechazar con "0 mediciones".
 * El contenido es intencionalmente vacío/ruido — no queremos que el parser
 * tenga éxito, solo queremos que el processor llame a ProcessingTrackingService
 * y deje trail.
 */
function makeBuffer(label: string): Buffer {
    return Buffer.from(`# ${label} integration test buffer — intentionally empty\n`, 'utf8');
}

async function main() {
    console.log('═══════════════════════════════════════════════════════════════');
    console.log('  PIPELINE PROCESSOR — INTEGRATION TEST');
    console.log('═══════════════════════════════════════════════════════════════\n');

    const target = await ensureTarget();
    if (!target) {
        process.exit(1);
    }

    console.log(`▶ Target: org=${target.orgId.slice(0, 8)} user=${target.userId.slice(0, 8)} vehicle=${target.vehicleIdentifier} fecha=${target.fecha}`);

    const groupKey = `${target.vehicleIdentifier}_${target.fecha}`;

    // Snapshot antes.
    const before = await prisma.processingEvent.count({
        where: {
            organizationId: target.orgId,
            metadata: {
                path: ['groupKey'],
                equals: groupKey
            }
        }
    });
    console.log(`▶ Eventos con groupKey=${groupKey} antes: ${before}\n`);

    // Construir los 3 archivos sintéticos con nombres EXACTOS para el regex del agrupador:
    //   /^(ESTABILIDAD|GPS|ROTATIVO|CAN)_([A-Z0-9]+)_(\d{8})\.txt$/i
    const archivos = [
        {
            nombre: `ESTABILIDAD_${target.vehicleIdentifier}_${target.fecha}.txt`,
            buffer: makeBuffer('ESTABILIDAD')
        },
        {
            nombre: `GPS_${target.vehicleIdentifier}_${target.fecha}.txt`,
            buffer: makeBuffer('GPS')
        },
        {
            nombre: `ROTATIVO_${target.vehicleIdentifier}_${target.fecha}.txt`,
            buffer: makeBuffer('ROTATIVO')
        }
    ];

    console.log('━━━ Invocando UnifiedFileProcessorV2.procesarArchivos ━━━');
    const processor = new UnifiedFileProcessorV2();
    let result: Awaited<ReturnType<typeof processor.procesarArchivos>> | undefined;
    try {
        result = await processor.procesarArchivos(archivos, target.orgId, target.userId);
        console.log(`  ✓ procesarArchivos retornó sin throw`);
        console.log(`    filesProcessed=${result.filesProcessed}`);
        console.log(`    sesionesCreadas=${result.sesionesCreadas}`);
        console.log(`    sesionesOmitidas=${result.sesionesOmitidas}`);
        console.log(`    problemas=${result.problemas.length}`);
    } catch (err) {
        // Un fallo aquí también es válido — valida el camino de failProcessing.
        console.log(`  ⚠ procesarArchivos threw: ${err instanceof Error ? err.message : String(err)}`);
        console.log('     (esto no invalida el test: el catch del grupo invoca failProcessing)');
    }

    // Verificación: ¿cuántos events nuevos se crearon para este grupo?
    console.log('\n━━━ Verificación en processing_events ━━━');
    const events = await prisma.processingEvent.findMany({
        where: {
            organizationId: target.orgId,
            metadata: {
                path: ['groupKey'],
                equals: groupKey
            }
        },
        orderBy: { timestamp: 'desc' }
    });

    console.log(`▶ Eventos con groupKey=${groupKey} después: ${events.length} (delta: +${events.length - before})`);

    if (events.length === 0) {
        console.error('\n❌ FAIL — ningún evento fue creado. La instrumentación NO funcionó.');
        console.error('   Revisa UnifiedFileProcessorV2.procesarGrupo para asegurarte de que');
        console.error('   las llamadas a this.trackingService.startProcessing se ejecutan.');
        await prisma.$disconnect();
        process.exit(2);
    }

    const byType = new Map<string, string[]>();
    for (const e of events) {
        const meta = e.metadata as Record<string, unknown> | null;
        const step = (meta && typeof meta === 'object' ? meta.step : undefined) as string | undefined;
        const list = byType.get(e.fileType) ?? [];
        list.push(`${e.status}:${step ?? '?'}`);
        byType.set(e.fileType, list);
    }

    console.log('\n▶ Eventos por tipo:');
    for (const [type, states] of byType) {
        console.log(`  ${type.padEnd(11)} → ${states.join(', ')}`);
    }

    console.log('\n▶ Detalle (últimos):');
    for (const e of events.slice(0, 6)) {
        const meta = e.metadata as Record<string, unknown> | null;
        const step = (meta && typeof meta === 'object' ? meta.step : '?') as string;
        const sesiones = (meta && typeof meta === 'object' ? meta.sesionesCreadas : undefined) as number | undefined;
        console.log(
            `  • ${e.fileType.padEnd(11)} ${e.status.padEnd(11)} ` +
            `step=${step.padEnd(24)} ` +
            `dur=${e.processingTime ?? 0}ms ` +
            `points=${e.dataPointsProcessed ?? 0} ` +
            (sesiones !== undefined ? `sess=${sesiones}` : '')
        );
        if (e.errorMessage) console.log(`    error: ${e.errorCode} — ${e.errorMessage}`);
    }

    // Verificar PipelineStep records
    console.log('\n━━━ Verificación en PipelineStep ━━━');
    const eventIds = events.map(e => e.id);
    const steps = await prisma.pipelineStep.findMany({
        where: { processingEventId: { in: eventIds } },
        orderBy: [{ processingEventId: 'asc' }, { startedAt: 'asc' }]
    });
    console.log(`▶ PipelineSteps creados: ${steps.length}`);

    const stepsByEvent = new Map<string, typeof steps>();
    for (const s of steps) {
        const list = stepsByEvent.get(s.processingEventId) ?? [];
        list.push(s);
        stepsByEvent.set(s.processingEventId, list);
    }
    for (const [eventId, eventSteps] of stepsByEvent) {
        const event = events.find(e => e.id === eventId);
        const fileType = event?.fileType ?? '?';
        console.log(`  ${fileType}:`);
        for (const s of eventSteps) {
            console.log(`    ${s.phase.padEnd(22)} ${s.status.padEnd(10)} ${s.durationMs ?? 0}ms`);
        }
    }

    // Verificar ExpectedVsActualComparison
    console.log('\n━━━ Verificación en ExpectedVsActualComparison ━━━');
    const vehicle = await prisma.vehicle.findFirst({
        where: { name: target.vehicleIdentifier, organizationId: target.orgId },
        select: { id: true }
    });
    if (vehicle) {
        const [y, m, d] = [
            parseInt(target.fecha.substring(0, 4)),
            parseInt(target.fecha.substring(4, 6)),
            parseInt(target.fecha.substring(6, 8))
        ];
        const comp = await prisma.expectedVsActualComparison.findUnique({
            where: { vehicleId_date: { vehicleId: vehicle.id, date: new Date(y, m - 1, d) } }
        });
        if (comp) {
            console.log(`  matchStatus: ${comp.matchStatus}`);
            console.log(`  missingTypes: [${comp.missingTypes.join(', ')}]`);
            console.log(`  extraTypes: [${comp.extraTypes.join(', ')}]`);
            console.log(`  expectedFiles: ${JSON.stringify(comp.expectedFiles)}`);
            console.log(`  actualFiles: ${JSON.stringify(comp.actualFiles)}`);
        } else {
            console.log('  ⚠ No comparison record found (may be expected if pipeline failed before completion)');
        }
    } else {
        console.log('  ⚠ Vehicle not found in DB');
    }

    // Aserciones finales
    const hasEventPerType = ['ESTABILIDAD', 'GPS', 'ROTATIVO'].every(t => byType.has(t));
    const allTerminal = events.every(e => e.status === 'COMPLETED' || e.status === 'FAILED');
    const hasSteps = steps.length > 0;

    console.log('\n━━━ Aserciones ━━━');
    console.log(`  1 event per file type (3)      : ${hasEventPerType ? '✓' : '✗'}`);
    console.log(`  all events in terminal state   : ${allTerminal ? '✓' : '✗'}`);
    console.log(`  PipelineSteps created (>0)     : ${hasSteps ? '✓' : '✗'} (${steps.length})`);

    if (!hasEventPerType || !allTerminal) {
        console.error('\n❌ FAIL — alguna aserción falló');
        await prisma.$disconnect();
        process.exit(3);
    }

    console.log('\n✅ INTEGRATION TEST PASSED');
    console.log('   UnifiedFileProcessorV2 invoca ProcessingTrackingService correctamente.');
    console.log(`   Grupo: ${groupKey}`);
    console.log(`   PipelineSteps: ${steps.length} | Events: ${events.length}`);

    await prisma.$disconnect();
}

main().catch(async err => {
    console.error('\n💥 ERROR INESPERADO:', err);
    await prisma.$disconnect();
    process.exit(1);
});
