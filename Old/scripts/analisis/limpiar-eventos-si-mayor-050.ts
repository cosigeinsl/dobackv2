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

const { logger } = require('../utils/logger');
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
    logger.info('🧹 LIMPIEZA DE EVENTOS CON SI > 0.50\n');
    logger.info('='.repeat(80));
    
    if (dryRun) {
        logger.info('⚠️ MODO DRY-RUN: Solo se reportarán eventos, NO se eliminarán\n');
    } else {
        logger.info('⚠️ MODO EJECUCIÓN: Los eventos serán ELIMINADOS permanentemente\n');
    }
    
    try {
        // 1. Identificar eventos con SI > 0.50
        logger.info('🔍 Identificando eventos con SI > 0.50...\n');
        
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
        
        logger.info(`📊 Eventos encontrados con SI > 0.50: ${eventsToDelete.length}\n`);
        
        if (eventsToDelete.length === 0) {
            logger.info('✅ No hay eventos con SI > 0.50 para eliminar\n');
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
        
        logger.info(`📦 Sesiones afectadas: ${bySession.size}\n`);
        
        // 3. Obtener información de sesiones
        const sessionIds = Array.from(bySession.keys());
        const sessions = await prisma.session.findMany({
            where: { id: { in: sessionIds } },
            include: { Vehicle: true }
        });
        
        const sessionMap = new Map(sessions.map(s => [s.id, s]));
        
        // 4. Mostrar resumen por sesión
        logger.info('='.repeat(80));
        logger.info('📋 RESUMEN POR SESIÓN\n');
        
        for (const [sessionId, events] of bySession.entries()) {
            const session = sessionMap.get(sessionId);
            const vehicle = session?.Vehicle;
            
            logger.info(`Sesión: ${sessionId.substring(0, 8)}...`);
            logger.info(`   Vehículo: ${vehicle?.identifier || 'N/A'} (${vehicle?.name || 'N/A'})`);
            logger.info(`   Fecha: ${session?.startTime.toISOString() || 'N/A'}`);
            logger.info(`   Eventos a eliminar: ${events.length}`);
            
            const siValues = events.map(e => e.rawSi).filter(si => si !== null) as number[];
            if (siValues.length > 0) {
                logger.info(`   SI mínimo: ${Math.min(...siValues).toFixed(4)}`);
                logger.info(`   SI máximo: ${Math.max(...siValues).toFixed(4)}`);
                logger.info(`   SI promedio: ${(siValues.reduce((a, b) => a + b, 0) / siValues.length).toFixed(4)}`);
            }
            logger.info();
        }
        
        // 5. Estadísticas generales
        logger.info('='.repeat(80));
        logger.info('📊 ESTADÍSTICAS GENERALES\n');
        
        const siValues = eventsToDelete.map(e => e.rawSi).filter(si => si !== null && !isNaN(si)) as number[];
        if (siValues.length > 0) {
            logger.info(`SI mínimo: ${Math.min(...siValues).toFixed(4)}`);
            logger.info(`SI máximo: ${Math.max(...siValues).toFixed(4)}`);
            logger.info(`SI promedio: ${(siValues.reduce((a, b) => a + b, 0) / siValues.length).toFixed(4)}`);
            logger.info(`SI mediano: ${siValues.sort((a, b) => a - b)[Math.floor(siValues.length / 2)].toFixed(4)}`);
        }
        
        const severityBreakdown = eventsToDelete.reduce((acc, e) => {
            const sev = e.severity || 'NULL';
            acc[sev] = (acc[sev] || 0) + 1;
            return acc;
        }, {} as Record<string, number>);
        
        logger.info('\nDesglose por severity guardada:');
        Object.entries(severityBreakdown).forEach(([sev, count]) => {
            logger.info(`   ${sev}: ${count}`);
        });
        logger.info();
        
        // 6. Muestra de eventos
        logger.info('='.repeat(80));
        logger.info('🔍 MUESTRA DE EVENTOS (primeros 20)\n');
        
        logger.info('ID (corto) | SI | Severity | Timestamp');
        logger.info('-'.repeat(80));
        
        eventsToDelete.slice(0, 20).forEach(e => {
            const idShort = e.id.substring(0, 8);
            const si = e.rawSi.toFixed(4);
            const severity = e.severity || 'NULL';
            
            logger.info(
                `${idShort}... | ${si.padEnd(6)} | ${severity.padEnd(9)} | ${e.timestamp.toISOString()}`
            );
        });
        logger.info();
        
        // 7. Eliminar eventos si no es dry-run
        if (!dryRun) {
            logger.info('='.repeat(80));
            logger.info('🗑️  ELIMINANDO EVENTOS...\n');
            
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
                logger.info(`   Eliminados ${deleted} de ${eventIds.length} eventos...`);
            }
            
            logger.info(`\n✅ Eliminados ${deleted} eventos con SI > 0.50\n`);
        } else {
            logger.info('='.repeat(80));
            logger.info('ℹ️  DRY-RUN: No se eliminaron eventos\n');
            logger.info('Para eliminar los eventos, ejecuta sin --dry-run:');
            logger.info('   npx ts-node scripts/analisis/limpiar-eventos-si-mayor-050.ts\n');
        }
        
        logger.info('='.repeat(80));
        logger.info('✅ LIMPIEZA COMPLETADA\n');
        
    } catch (error) {
        logger.error('❌ Error en limpieza:', error);
        throw error;
    } finally {
        await prisma.$disconnect();
    }
}

// Ejecutar
const dryRun = process.argv.includes('--dry-run') || !process.argv.includes('--execute');
cleanEventsWithHighSI(dryRun).catch(logger.error);
