import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

const ORG_ID = 'a5dfb0b4-c608-4a9e-b47b-d57a2e4d8c26';

async function diagnoseIssue() {
    console.log('🔍 DIAGNÓSTICO: Por qué se detiene el proceso de regeneración\n');
    console.log('='.repeat(70));
    
    // 1. Verificar última sesión con eventos
    const lastEvent = await prisma.stability_events.findFirst({
        orderBy: { timestamp: 'desc' },
        select: {
            session_id: true,
            timestamp: true,
            type: true
        }
    });
    
    console.log('\n📊 ÚLTIMA SESIÓN PROCESADA:');
    if (lastEvent) {
        console.log(`   Sesión: ${lastEvent.session_id}`);
        console.log(`   Último evento: ${lastEvent.timestamp.toISOString()}`);
        console.log(`   Tipo: ${lastEvent.type}`);
        
        // Verificar cuánto tiempo hace
        const timeDiff = Date.now() - lastEvent.timestamp.getTime();
        const minutesAgo = Math.floor(timeDiff / 60000);
        console.log(`   Hace: ${minutesAgo} minutos`);
    } else {
        console.log('   ❌ No hay eventos en la base de datos');
    }
    
    // 2. Verificar sesiones con eventos vs sin eventos
    const sessionsWithEvents = await prisma.$queryRaw<Array<{ count: bigint }>>`
        SELECT COUNT(DISTINCT session_id) as count
        FROM stability_events
        WHERE session_id IN (
            SELECT id FROM "Session" WHERE "organizationId" = ${ORG_ID}
        );
    `;
    
    const totalSessions = await prisma.session.count({
        where: { organizationId: ORG_ID }
    });
    
    const sessionsWithoutEvents = totalSessions - Number(sessionsWithEvents[0].count);
    
    console.log('\n📈 ESTADÍSTICAS DE SESIONES:');
    console.log(`   Total sesiones: ${totalSessions}`);
    console.log(`   Con eventos: ${Number(sessionsWithEvents[0].count)}`);
    console.log(`   Sin eventos: ${sessionsWithoutEvents}`);
    
    // 3. Identificar sesiones grandes (pueden causar timeout)
    const largeSessions = await prisma.$queryRaw<Array<{ 
        sessionId: string; 
        count: bigint;
        hasEvents: boolean;
    }>>`
        SELECT 
            sm."sessionId",
            COUNT(*) as count,
            EXISTS(
                SELECT 1 FROM stability_events se 
                WHERE se.session_id = sm."sessionId"
            ) as "hasEvents"
        FROM "StabilityMeasurement" sm
        WHERE sm."sessionId" IN (
            SELECT id FROM "Session" WHERE "organizationId" = ${ORG_ID}
        )
        GROUP BY sm."sessionId"
        HAVING COUNT(*) > 50000
        ORDER BY count DESC
        LIMIT 10;
    `;
    
    console.log('\n⚠️  SESIONES GRANDES (>50,000 mediciones):');
    if (largeSessions.length > 0) {
        largeSessions.forEach((s, i) => {
            const status = s.hasEvents ? '✅' : '❌';
            console.log(`   ${i + 1}. ${s.sessionId.substring(0, 8)}... - ${Number(s.count).toLocaleString()} mediciones ${status}`);
        });
    } else {
        console.log('   ✅ No hay sesiones excepcionalmente grandes');
    }
    
    // 4. Verificar sesiones sin datos de estabilidad
    const sessionsWithoutStability = await prisma.$queryRaw<Array<{ 
        sessionId: string;
        hasGPS: boolean;
        hasRotativo: boolean;
    }>>`
        SELECT 
            s.id as "sessionId",
            EXISTS(SELECT 1 FROM "GpsMeasurement" WHERE "sessionId" = s.id) as "hasGPS",
            EXISTS(SELECT 1 FROM "RotativoMeasurement" WHERE "sessionId" = s.id) as "hasRotativo"
        FROM "Session" s
        WHERE s."organizationId" = ${ORG_ID}
        AND NOT EXISTS(
            SELECT 1 FROM "StabilityMeasurement" WHERE "sessionId" = s.id
        )
        LIMIT 10;
    `;
    
    console.log('\n📋 SESIONES SIN DATOS DE ESTABILIDAD:');
    if (sessionsWithoutStability.length > 0) {
        console.log(`   Total: ${sessionsWithoutStability.length} sesiones`);
        sessionsWithoutStability.slice(0, 5).forEach((s, i) => {
            console.log(`   ${i + 1}. ${s.sessionId.substring(0, 8)}... - GPS: ${s.hasGPS ? '✅' : '❌'} Rotativo: ${s.hasRotativo ? '✅' : '❌'}`);
        });
    } else {
        console.log('   ✅ Todas las sesiones tienen datos de estabilidad');
    }
    
    // 5. Verificar sesiones que podrían estar causando problemas
    const problematicSessions = await prisma.$queryRaw<Array<{ 
        sessionId: string;
        measurementCount: bigint;
        eventCount: bigint;
        lastEventTime: Date | null;
    }>>`
        SELECT 
            s.id as "sessionId",
            COUNT(DISTINCT sm.id) as "measurementCount",
            COUNT(DISTINCT se.id) as "eventCount",
            MAX(se.timestamp) as "lastEventTime"
        FROM "Session" s
        LEFT JOIN "StabilityMeasurement" sm ON sm."sessionId" = s.id
        LEFT JOIN stability_events se ON se.session_id = s.id
        WHERE s."organizationId" = ${ORG_ID}
        AND EXISTS(SELECT 1 FROM "StabilityMeasurement" WHERE "sessionId" = s.id)
        GROUP BY s.id
        HAVING COUNT(DISTINCT sm.id) > 0 
        AND (COUNT(DISTINCT se.id) = 0 OR MAX(se.timestamp) < NOW() - INTERVAL '10 minutes')
        ORDER BY "measurementCount" DESC
        LIMIT 10;
    `;
    
    console.log('\n🔴 SESIONES POTENCIALMENTE PROBLEMÁTICAS:');
    console.log('   (Sesiones con datos pero sin eventos recientes)');
    if (problematicSessions.length > 0) {
        problematicSessions.forEach((s, i) => {
            const status = Number(s.eventCount) === 0 ? '❌ Sin eventos' : '⚠️  Eventos antiguos';
            const lastEventStr = s.lastEventTime ? ` (último: ${new Date(s.lastEventTime).toISOString().substring(0, 10)})` : '';
            console.log(`   ${i + 1}. ${s.sessionId.substring(0, 8)}... - ${Number(s.measurementCount).toLocaleString()} mediciones - ${status}${lastEventStr}`);
        });
    } else {
        console.log('   ✅ No se encontraron sesiones problemáticas obvias');
    }
    
    // 5.1. Listar las próximas 10 sesiones sin eventos para procesar
    const nextSessionsToProcess = await prisma.$queryRaw<Array<{ 
        sessionId: string;
        measurementCount: bigint;
        startTime: Date;
    }>>`
        SELECT 
            s.id as "sessionId",
            COUNT(DISTINCT sm.id) as "measurementCount",
            s."startTime"
        FROM "Session" s
        LEFT JOIN "StabilityMeasurement" sm ON sm."sessionId" = s.id
        WHERE s."organizationId" = ${ORG_ID}
        AND EXISTS(SELECT 1 FROM "StabilityMeasurement" WHERE "sessionId" = s.id)
        AND NOT EXISTS(SELECT 1 FROM stability_events WHERE session_id = s.id)
        GROUP BY s.id, s."startTime"
        ORDER BY s."startTime" DESC
        LIMIT 10;
    `;
    
    console.log('\n📋 PRÓXIMAS 10 SESIONES A PROCESAR:');
    if (nextSessionsToProcess.length > 0) {
        nextSessionsToProcess.forEach((s, i) => {
            console.log(`   ${i + 1}. ${s.sessionId.substring(0, 8)}... - ${Number(s.measurementCount).toLocaleString()} mediciones - ${s.startTime.toISOString().substring(0, 10)}`);
        });
    } else {
        console.log('   ✅ Todas las sesiones con datos ya tienen eventos');
    }
    
    // 6. Verificar si hay locks en la base de datos
    const locks = await prisma.$queryRaw<Array<{ 
        pid: number;
        locktype: string;
        relation: string;
        mode: string;
    }>>`
        SELECT 
            l.pid,
            l.locktype,
            l.relation::regclass::text as relation,
            l.mode
        FROM pg_locks l
        WHERE l.locktype = 'relation'
        AND l.relation::regclass::text LIKE '%stability%'
        LIMIT 10;
    `;
    
    console.log('\n🔒 LOCKS EN BASE DE DATOS:');
    if (locks.length > 0) {
        console.log(`   ⚠️  Hay ${locks.length} locks activos`);
        locks.forEach((l, i) => {
            console.log(`   ${i + 1}. PID ${l.pid} - ${l.relation} - ${l.mode}`);
        });
    } else {
        console.log('   ✅ No hay locks activos');
    }
    
    // 7. Recomendaciones
    console.log('\n💡 RECOMENDACIONES:');
    
    if (largeSessions.length > 0) {
        console.log('   1. ⚠️  Hay sesiones grandes que pueden causar timeout');
        console.log('      → Considerar aumentar timeout a 10-15 minutos');
        console.log('      → O procesar sesiones grandes de forma secuencial');
    }
    
    if (problematicSessions.length > 0) {
        console.log('   2. ⚠️  Hay sesiones que no se han procesado');
        console.log('      → Verificar logs de errores para esas sesiones');
        console.log('      → Intentar procesarlas individualmente');
    }
    
    if (sessionsWithoutEvents > 0) {
        console.log(`   3. ⚠️  Hay ${sessionsWithoutEvents} sesiones sin eventos`);
        console.log('      → Algunas pueden no tener datos de estabilidad');
        console.log('      → Otras pueden estar causando errores silenciosos');
    }
    
    console.log('   4. ✅ Verificar logs del proceso para errores específicos');
    console.log('   5. ✅ Considerar procesar en lotes más pequeños (2 sesiones)');
    console.log('   6. ✅ Añadir retry logic para errores transitorios');
    
    console.log('\n' + '='.repeat(70));
    
    await prisma.$disconnect();
}

diagnoseIssue().catch(console.error);
