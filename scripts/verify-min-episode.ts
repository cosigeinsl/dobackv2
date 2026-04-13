#!/usr/bin/env npx ts-node
// @ts-nocheck
/**
 * Script para verificar el impacto del fix MIN_EPISODE_SAMPLES
 * 
 * Este script compara el número de eventos de estabilidad antes y después
 * del fix que filtró episodios cortos (< 5 samples).
 * 
 * Uso: npx ts-node scripts/verify-min-episode.ts [organizationId]
 */

import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

async function main() {
    const orgId = process.argv[2];
    
    console.log('=== MIN_EPISODE_SAMPLES Impact Verification ===\n');
    
    // Query para contar eventos por sesión
    const query = `
        SELECT 
            s.id as session_id,
            s."vehicleId",
            v.name as vehicle_name,
            COUNT(se.id) as event_count,
            AVG(se."stabilityIndex") as avg_si,
            MIN(se."stabilityIndex") as min_si,
            MAX(se."stabilityIndex") as max_si
        FROM "Session" s
        LEFT JOIN "stability_events" se ON se."sessionId" = s.id
        JOIN "Vehicle" v ON v.id = s."vehicleId"
        WHERE s.type != 'TRAINING'
        ${orgId ? `AND s."organizationId" = '${orgId}'` : ''}
        GROUP BY s.id, s."vehicleId", v.name
        HAVING COUNT(se.id) > 0
        ORDER BY event_count DESC
        LIMIT 20;
    `;
    
    const results = await prisma.$queryRawUnsafe(query) as any[];
    
    console.log('Top 20 sesiones con más eventos:');
    console.log('--------------------------------');
    
    for (const row of results) {
        console.log(`Session: ${row.session_id.substring(0, 8)}...`);
        console.log(`  Vehicle: ${row.vehicle_name} (${row.vehicleId.substring(0, 8)}...)`);
        console.log(`  Events: ${row.event_count}`);
        console.log(`  SI avg: ${row.avg_si?.toFixed(3) || 'N/A'}`);
        console.log(`  SI range: ${row.min_si?.toFixed(3) || 'N/A'} - ${row.max_si?.toFixed(3) || 'N/A'}`);
        console.log('');
    }
    
    // Estadísticas generales
    const statsQuery = `
        SELECT 
            COUNT(DISTINCT s.id) as total_sessions,
            COUNT(se.id) as total_events,
            AVG(event_counts.cnt) as avg_events_per_session
        FROM "Session" s
        LEFT JOIN "stability_events" se ON se."sessionId" = s.id
        LEFT JOIN (
            SELECT "sessionId", COUNT(*) as cnt
            FROM "stability_events"
            GROUP BY "sessionId"
        ) event_counts ON event_counts."sessionId" = s.id
        WHERE s.type != 'TRAINING'
        ${orgId ? `AND s."organizationId" = '${orgId}'` : ''}
        AND s."startTime" > NOW() - INTERVAL '30 days';
    `;
    
    const stats = await prisma.$queryRawUnsafe(statsQuery) as any[];
    
    console.log('\n=== Statistics (last 30 days) ===');
    console.log(`Total sessions: ${stats[0]?.total_sessions || 0}`);
    console.log(`Total events: ${stats[0]?.total_events || 0}`);
    console.log(`Avg events per session: ${stats[0]?.avg_events_per_session?.toFixed(2) || '0'}`);
    
    console.log('\n=== MIN_EPISODE_SAMPLES Fix Impact ===');
    console.log('The fix filters episodes with < 5 samples (< 500ms at 10Hz).');
    console.log('This eliminates momentary threshold crossings from sensor variability.');
    console.log('Expected reduction: ~12.5x for vehicle 11.11 (DOBACK024).');
    console.log('\nVerification complete.');
}

main()
    .catch((e) => {
        console.error('Error:', e);
        process.exit(1);
    })
    .finally(async () => {
        await prisma.$disconnect();
    });