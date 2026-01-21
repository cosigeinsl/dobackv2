import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

const ORG_ID = 'a5dfb0b4-c608-4a9e-b47b-d57a2e4d8c26';

async function monitorProgress() {
    console.log('📊 MONITOREO DE REGENERACIÓN DE EVENTOS\n');
    console.log('='.repeat(60));
    
    // 1. Total de sesiones
    const totalSessions = await prisma.session.count({
        where: { organizationId: ORG_ID }
    });
    
    // 2. Eventos totales (usando query raw para evitar problemas de tipos)
    const totalEventsResult = await prisma.$queryRaw<Array<{ count: bigint }>>`
        SELECT COUNT(*) as count
        FROM stability_events
        WHERE session_id IN (
            SELECT id FROM "Session" WHERE "organizationId" = ${ORG_ID}
        );
    `;
    const totalEvents = Number(totalEventsResult[0].count);
    
    // 3. Eventos frontales
    const frontalEventsResult = await prisma.$queryRaw<Array<{ count: bigint }>>`
        SELECT COUNT(*) as count
        FROM stability_events
        WHERE session_id IN (
            SELECT id FROM "Session" WHERE "organizationId" = ${ORG_ID}
        )
        AND type LIKE '%FRONTAL%';
    `;
    const frontalEvents = Number(frontalEventsResult[0].count);
    
    // 4. Eventos por tipo
    const eventsByType = await prisma.$queryRaw<Array<{ type: string; count: bigint }>>`
        SELECT type, COUNT(*) as count
        FROM stability_events
        WHERE session_id IN (
            SELECT id FROM "Session" WHERE "organizationId" = ${ORG_ID}
        )
        GROUP BY type
        ORDER BY count DESC
        LIMIT 10;
    `;
    
    // 5. Eventos recientes (últimos 5 minutos)
    const recentEventsResult = await prisma.$queryRaw<Array<{ count: bigint }>>`
        SELECT COUNT(*) as count
        FROM stability_events
        WHERE session_id IN (
            SELECT id FROM "Session" WHERE "organizationId" = ${ORG_ID}
        )
        AND timestamp >= NOW() - INTERVAL '5 minutes';
    `;
    const recentEvents = Number(recentEventsResult[0].count);
    
    // 6. Sesiones con eventos
    const sessionsWithEvents = await prisma.$queryRaw<Array<{ count: bigint }>>`
        SELECT COUNT(DISTINCT session_id) as count
        FROM stability_events
        WHERE session_id IN (
            SELECT id FROM "Session" WHERE "organizationId" = ${ORG_ID}
        );
    `;
    
    console.log(`\n📈 ESTADÍSTICAS GENERALES:`);
    console.log(`   Total sesiones: ${totalSessions.toLocaleString()}`);
    console.log(`   Sesiones con eventos: ${Number(sessionsWithEvents[0].count).toLocaleString()}`);
    console.log(`   Eventos totales: ${totalEvents.toLocaleString()}`);
    console.log(`   Eventos frontales: ${frontalEvents.toLocaleString()}`);
    console.log(`   Eventos últimos 5 min: ${recentEvents.toLocaleString()}`);
    
    if (frontalEvents > 0) {
        console.log(`\n✅ ¡EVENTOS FRONTALES DETECTADOS!`);
        
        const frontalExamples = await prisma.$queryRaw<Array<{ type: string; severity: string; timestamp: Date }>>`
            SELECT type, severity, timestamp
            FROM stability_events
            WHERE session_id IN (
                SELECT id FROM "Session" WHERE "organizationId" = ${ORG_ID}
            )
            AND type LIKE '%FRONTAL%'
            ORDER BY timestamp DESC
            LIMIT 5;
        `;
        
        console.log(`\n📋 Ejemplos de eventos frontales:`);
        frontalExamples.forEach((e, i) => {
            console.log(`   ${i + 1}. ${e.type} - ${e.severity || 'N/A'} - ${e.timestamp.toISOString()}`);
        });
    }
    
    console.log(`\n📊 TOP 10 TIPOS DE EVENTOS:`);
    eventsByType.forEach((e, i) => {
        const count = Number(e.count);
        const percentage = totalEvents > 0 ? ((count / totalEvents) * 100).toFixed(1) : '0.0';
        console.log(`   ${(i + 1).toString().padStart(2)}. ${e.type.padEnd(30)} ${count.toString().padStart(8)} (${percentage}%)`);
    });
    
    // 7. Progreso estimado (si hay eventos recientes, asumimos que está corriendo)
    const sessionsWithEventsCount = Number(sessionsWithEvents[0].count);
    if (recentEvents > 0) {
        const progress = totalSessions > 0 ? (sessionsWithEventsCount / totalSessions) * 100 : 0;
        console.log(`\n🔄 PROGRESO ESTIMADO:`);
        console.log(`   ${progress.toFixed(1)}% completado (${sessionsWithEventsCount}/${totalSessions} sesiones)`);
        console.log(`   ⚡ Proceso activo (eventos recientes detectados)`);
    } else {
        const progress = totalSessions > 0 ? (sessionsWithEventsCount / totalSessions) * 100 : 0;
        console.log(`\n⏸️  PROGRESO:`);
        console.log(`   ${progress.toFixed(1)}% completado (${sessionsWithEventsCount}/${totalSessions} sesiones)`);
        console.log(`   ⚠️  Sin eventos recientes (puede estar pausado o completado)`);
    }
    
    console.log('\n' + '='.repeat(60));
    console.log(`\n⏰ Última actualización: ${new Date().toLocaleString()}`);
    
    await prisma.$disconnect();
}

// Ejecutar monitoreo
monitorProgress().catch(console.error);
