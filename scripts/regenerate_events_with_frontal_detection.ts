/**
 * Script para regenerar eventos con detección frontal
 * 
 * Regenera eventos para sesiones existentes usando EventDetectorWithGPS
 * que ahora incluye detección de eventos frontales (RIESGO_VUELCO_FRONTAL, VUELCO_FRONTAL_CRITICO)
 * 
 * Uso: npx ts-node scripts/regenerate_events_with_frontal_detection.ts [--dry-run] [--limit=N]
 */

import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

// Import dinámico para evitar problemas de módulos
async function getEventDetector() {
    const { EventDetectorWithGPS } = await import('../backend/src/services/EventDetectorWithGPS.js');
    return EventDetectorWithGPS;
}

interface Options {
    dryRun: boolean;
    limit?: number;
    force: boolean;
}

async function regenerateEvents(options: Options = { dryRun: false, force: false }) {
    console.log('🔄 Regenerando eventos con detección frontal...\n');
    if (options.dryRun) {
        console.log('⚠️ MODO DRY-RUN: No se realizarán cambios\n');
    }

    try {
        await prisma.$connect();
        console.log('✅ Conectado a base de datos\n');

        // Obtener sesiones con eventos existentes
        const sessionsQuery = `
            SELECT DISTINCT s.id, s."startTime", s."vehicleId"
            FROM "Session" s
            INNER JOIN stability_events e ON e.session_id = s.id
            ORDER BY s."startTime" DESC
            ${options.limit ? `LIMIT ${options.limit}` : ''}
        `;

        const sessions = await prisma.$queryRawUnsafe<Array<{
            id: string;
            startTime: Date;
            vehicleId: string;
        }>>(sessionsQuery);

        console.log(`📊 Sesiones encontradas: ${sessions.length}\n`);

        if (sessions.length === 0) {
            console.log('ℹ️ No hay sesiones con eventos para regenerar');
            return;
        }

        const EventDetectorWithGPS = await getEventDetector();
        const detector = new EventDetectorWithGPS();
        let processed = 0;
        let totalEvents = 0;
        let frontalEvents = 0;

        for (let i = 0; i < sessions.length; i++) {
            const session = sessions[i];
            const progress = `[${i + 1}/${sessions.length}]`;

            try {
                if (options.dryRun) {
                    console.log(`${progress} [DRY-RUN] Se regenerarían eventos para sesión ${session.id}`);
                    processed++;
                    continue;
                }

                // Eliminar eventos existentes si force=true
                if (options.force) {
                    await prisma.stability_events.deleteMany({
                        where: { session_id: session.id }
                    });
                }

                // Regenerar eventos
                const resultado = await detector.detectarYGuardarEventos(session.id);

                // Contar eventos frontales
                const frontalCount = await prisma.stability_events.count({
                    where: {
                        session_id: session.id,
                        type: { contains: 'FRONTAL' }
                    }
                });

                totalEvents += resultado.guardados;
                frontalEvents += frontalCount;

                if (resultado.guardados > 0 || frontalCount > 0) {
                    console.log(`${progress} ✅ Sesión ${session.id.substring(0, 8)}...: ${resultado.guardados} eventos (${frontalCount} frontales)`);
                }

                processed++;

                // Mostrar progreso cada 10 sesiones
                if (processed % 10 === 0) {
                    console.log(`   Progreso: ${processed}/${sessions.length} sesiones procesadas`);
                }

            } catch (error: any) {
                console.error(`${progress} ❌ Error en sesión ${session.id}: ${error.message}`);
            }
        }

        console.log('\n📊 Resumen:');
        console.log(`   Sesiones procesadas: ${processed}`);
        console.log(`   Total eventos generados: ${totalEvents}`);
        console.log(`   Eventos frontales detectados: ${frontalEvents}`);

        // Estadísticas finales
        const finalStats = await prisma.$queryRaw<Array<{
            total: bigint;
            frontales: bigint;
            vuelco_frontal_critico: bigint;
            riesgo_vuelco_frontal: bigint;
        }>>`
            SELECT 
                COUNT(*) as total,
                COUNT(CASE WHEN type LIKE '%FRONTAL%' THEN 1 END) as frontales,
                COUNT(CASE WHEN type LIKE '%VUELCO_FRONTAL_CRITICO%' THEN 1 END) as vuelco_frontal_critico,
                COUNT(CASE WHEN type LIKE '%RIESGO_VUELCO_FRONTAL%' THEN 1 END) as riesgo_vuelco_frontal
            FROM stability_events;
        `;

        if (finalStats.length > 0) {
            const stats = finalStats[0];
            console.log('\n📈 Estadísticas globales de eventos:');
            console.log(`   Total eventos: ${Number(stats.total).toLocaleString()}`);
            console.log(`   Eventos frontales: ${Number(stats.frontales).toLocaleString()}`);
            console.log(`   - VUELCO_FRONTAL_CRITICO: ${Number(stats.vuelco_frontal_critico).toLocaleString()}`);
            console.log(`   - RIESGO_VUELCO_FRONTAL: ${Number(stats.riesgo_vuelco_frontal).toLocaleString()}`);
        }

        console.log('\n✅ Regeneración completada');

    } catch (error: any) {
        console.error('❌ Error durante regeneración:', error.message);
        console.error(error);
    } finally {
        await prisma.$disconnect();
        console.log('\n✅ Desconectado de base de datos');
        process.exit(0);
    }
}

// Parsear argumentos
const args = process.argv.slice(2);
const options: Options = {
    dryRun: args.includes('--dry-run'),
    force: args.includes('--force'),
    limit: args.find(arg => arg.startsWith('--limit='))?.split('=')[1] ? 
        parseInt(args.find(arg => arg.startsWith('--limit='))!.split('=')[1]) : undefined
};

regenerateEvents(options).catch(console.error);
