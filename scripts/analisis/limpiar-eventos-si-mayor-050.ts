/**
 * 🧹 LIMPIEZA DE EVENTOS CON SI > 0.50
 * 
 * Identifica y elimina eventos con SI > 0.50 de la base de datos.
 * 
 * Uso: 
 *   npx ts-node scripts/analisis/limpiar-eventos-si-mayor-050.ts --dry-run  # Solo reportar
 *   npx ts-node scripts/analisis/limpiar-eventos-si-mayor-050.ts            # Eliminar
 */

import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

interface EventToDelete {
    id: string;
    sessionId: string;
    timestamp: Date;
    type: string | null;
    severity: string | null;
    rawSi: number;
    lat: number | null;
    lon: number | null;
}

async function cleanEventsWithHighSI(dryRun: boolean = true) {
    console.log('🧹 LIMPIEZA DE EVENTOS CON SI > 0.50\n');
    console.log('='.repeat(80));
    
    if (dryRun) {
        console.log('⚠️ MODO DRY-RUN: Solo se reportarán eventos, NO se eliminarán\n');
    } else {
        console.log('⚠️ MODO EJECUCIÓN: Los eventos serán ELIMINADOS permanentemente\n');
    }
    
    try {
        // 1. Identificar eventos con SI > 0.50
        console.log('🔍 Identificando eventos con SI > 0.50...\n');
        
        const eventsToDelete = await prisma.$queryRaw<EventToDelete[]>`
            SELECT 
                se.id,
                se."session_id" as "sessionId",
                se."timestamp",
                se.type,
                se.severity,
                COALESCE(
                    NULLIF(se.details->>'si', '')::numeric,
                    NULLIF(se.details#>>'{valores,si}', '')::numeric
                ) as "rawSi",
                se.lat,
                se.lon
            FROM stability_events se
            WHERE COALESCE(
                NULLIF(se.details->>'si', '')::numeric,
                NULLIF(se.details#>>'{valores,si}', '')::numeric
            ) > 0.50
            ORDER BY se."timestamp" DESC
        `;
        
        console.log(`📊 Eventos encontrados con SI > 0.50: ${eventsToDelete.length}\n`);
        
        if (eventsToDelete.length === 0) {
            console.log('✅ No hay eventos con SI > 0.50 para eliminar\n');
            return;
        }
        
        // 2. Agrupar por sesión
        const bySession = new Map<string, EventToDelete[]>();
        for (const event of eventsToDelete) {
            if (!bySession.has(event.sessionId)) {
                bySession.set(event.sessionId, []);
            }
            bySession.get(event.sessionId)!.push(event);
        }
        
        console.log(`📦 Sesiones afectadas: ${bySession.size}\n`);
        
        // 3. Obtener información de sesiones
        const sessionIds = Array.from(bySession.keys());
        const sessions = await prisma.session.findMany({
            where: { id: { in: sessionIds } },
            include: { Vehicle: true }
        });
        
        const sessionMap = new Map(sessions.map(s => [s.id, s]));
        
        // 4. Mostrar resumen por sesión
        console.log('='.repeat(80));
        console.log('📋 RESUMEN POR SESIÓN\n');
        
        for (const [sessionId, events] of bySession.entries()) {
            const session = sessionMap.get(sessionId);
            const vehicle = session?.Vehicle;
            
            console.log(`Sesión: ${sessionId.substring(0, 8)}...`);
            console.log(`   Vehículo: ${vehicle?.identifier || 'N/A'} (${vehicle?.name || 'N/A'})`);
            console.log(`   Fecha: ${session?.startTime.toISOString() || 'N/A'}`);
            console.log(`   Eventos a eliminar: ${events.length}`);
            
            const siValues = events.map(e => e.rawSi).filter(si => si !== null) as number[];
            if (siValues.length > 0) {
                console.log(`   SI mínimo: ${Math.min(...siValues).toFixed(4)}`);
                console.log(`   SI máximo: ${Math.max(...siValues).toFixed(4)}`);
                console.log(`   SI promedio: ${(siValues.reduce((a, b) => a + b, 0) / siValues.length).toFixed(4)}`);
            }
            console.log();
        }
        
        // 5. Estadísticas generales
        console.log('='.repeat(80));
        console.log('📊 ESTADÍSTICAS GENERALES\n');
        
        const siValues = eventsToDelete.map(e => e.rawSi).filter(si => si !== null && !isNaN(si)) as number[];
        if (siValues.length > 0) {
            console.log(`SI mínimo: ${Math.min(...siValues).toFixed(4)}`);
            console.log(`SI máximo: ${Math.max(...siValues).toFixed(4)}`);
            console.log(`SI promedio: ${(siValues.reduce((a, b) => a + b, 0) / siValues.length).toFixed(4)}`);
            console.log(`SI mediano: ${siValues.sort((a, b) => a - b)[Math.floor(siValues.length / 2)].toFixed(4)}`);
        }
        
        const severityBreakdown = eventsToDelete.reduce((acc, e) => {
            const sev = e.severity || 'NULL';
            acc[sev] = (acc[sev] || 0) + 1;
            return acc;
        }, {} as Record<string, number>);
        
        console.log('\nDesglose por severity guardada:');
        Object.entries(severityBreakdown).forEach(([sev, count]) => {
            console.log(`   ${sev}: ${count}`);
        });
        console.log();
        
        // 6. Muestra de eventos
        console.log('='.repeat(80));
        console.log('🔍 MUESTRA DE EVENTOS (primeros 20)\n');
        
        console.log('ID (corto) | SI | Severity | Timestamp');
        console.log('-'.repeat(80));
        
        eventsToDelete.slice(0, 20).forEach(e => {
            const idShort = e.id.substring(0, 8);
            const si = e.rawSi.toFixed(4);
            const severity = e.severity || 'NULL';
            
            console.log(
                `${idShort}... | ${si.padEnd(6)} | ${severity.padEnd(9)} | ${e.timestamp.toISOString()}`
            );
        });
        console.log();
        
        // 7. Eliminar eventos si no es dry-run
        if (!dryRun) {
            console.log('='.repeat(80));
            console.log('🗑️  ELIMINANDO EVENTOS...\n');
            
            const eventIds = eventsToDelete.map(e => e.id);
            
            // Eliminar en lotes de 1000 para evitar bloqueos
            const batchSize = 1000;
            let deleted = 0;
            
            for (let i = 0; i < eventIds.length; i += batchSize) {
                const batch = eventIds.slice(i, i + batchSize);
                
                const result = await prisma.stability_events.deleteMany({
                    where: { id: { in: batch } }
                });
                
                deleted += result.count;
                console.log(`   Eliminados ${deleted} de ${eventIds.length} eventos...`);
            }
            
            console.log(`\n✅ Eliminados ${deleted} eventos con SI > 0.50\n`);
        } else {
            console.log('='.repeat(80));
            console.log('ℹ️  DRY-RUN: No se eliminaron eventos\n');
            console.log('Para eliminar los eventos, ejecuta sin --dry-run:');
            console.log('   npx ts-node scripts/analisis/limpiar-eventos-si-mayor-050.ts\n');
        }
        
        console.log('='.repeat(80));
        console.log('✅ LIMPIEZA COMPLETADA\n');
        
    } catch (error) {
        console.error('❌ Error en limpieza:', error);
        throw error;
    } finally {
        await prisma.$disconnect();
    }
}

// Ejecutar
const dryRun = process.argv.includes('--dry-run') || !process.argv.includes('--execute');
cleanEventsWithHighSI(dryRun).catch(console.error);
