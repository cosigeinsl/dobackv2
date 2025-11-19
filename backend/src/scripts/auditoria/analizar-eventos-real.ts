/**
 * 🔍 ANALIZAR EVENTOS REALES EN BD
 * 
 * Analiza la distribución de eventos y valores de SI en la BD
 * para entender por qué no hay eventos moderados ni graves
 */

import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

(async () => {
    try {
        const vehicleIdentifier = 'DOBACK028';
        const from = new Date('2025-10-01');
        const to = new Date('2025-10-31T23:59:59');

        console.log(`\n🔍 Analizando eventos para ${vehicleIdentifier} (${from.toISOString().substring(0, 10)} a ${to.toISOString().substring(0, 10)})\n`);

        // 1. Obtener vehículo
        const vehicle = await prisma.vehicle.findFirst({
            where: {
                identifier: { equals: vehicleIdentifier, mode: 'insensitive' }
            }
        });

        if (!vehicle) {
            console.error('❌ Vehículo no encontrado');
            process.exit(1);
        }

        // 2. Obtener sesiones primero
        const sessions = await prisma.session.findMany({
            where: {
                vehicleId: vehicle.id,
                startTime: { gte: from, lte: to }
            },
            select: { id: true }
        });

        const sessionIds = sessions.map(s => s.id);
        console.log(`   Sesiones encontradas: ${sessionIds.length}`);

        // 3. Obtener eventos
        const events = await prisma.stability_events.findMany({
            where: {
                session_id: { in: sessionIds }
            },
            select: {
                id: true,
                severity: true,
                type: true,
                timestamp: true,
                details: true,
                lat: true,
                lon: true
            },
            orderBy: { timestamp: 'asc' }
        });

        console.log(`📊 EVENTOS EN BD:`);
        console.log(`   Total: ${events.length}`);

        const bySeverity = events.reduce((acc, e) => {
            acc[e.severity] = (acc[e.severity] || 0) + 1;
            return acc;
        }, {} as Record<string, number>);

        console.log(`   Por severidad:`, bySeverity);

        // 4. Analizar valores de SI en eventos (desde details)
        const withSi = events.filter(e => {
            if (!e.details || typeof e.details !== 'object') return false;
            const details = e.details as any;
            return details.si !== null && details.si !== undefined;
        });
        if (withSi.length > 0) {
            const siValues = withSi.map(e => {
                const details = e.details as any;
                return details.si as number;
            });
            const minSi = Math.min(...siValues);
            const maxSi = Math.max(...siValues);
            const avgSi = siValues.reduce((a, b) => a + b, 0) / siValues.length;
            const sortedSi = [...siValues].sort((a, b) => a - b);
            const medianSi = sortedSi[Math.floor(sortedSi.length / 2)];

            console.log(`\n📊 VALORES DE SI EN EVENTOS:`);
            console.log(`   Total con SI: ${withSi.length}`);
            console.log(`   Min: ${minSi.toFixed(4)}`);
            console.log(`   Max: ${maxSi.toFixed(4)}`);
            console.log(`   Avg: ${avgSi.toFixed(4)}`);
            console.log(`   Mediana: ${medianSi.toFixed(4)}`);

            // Clasificar por umbrales
            const graves = siValues.filter(si => si < 0.20);
            const moderadas = siValues.filter(si => si >= 0.20 && si < 0.35);
            const leves = siValues.filter(si => si >= 0.35 && si < 0.50);

            console.log(`\n   Por umbrales SI:`);
            console.log(`     Graves (SI < 0.20): ${graves.length} (${((graves.length / siValues.length) * 100).toFixed(2)}%)`);
            console.log(`     Moderadas (0.20 ≤ SI < 0.35): ${moderadas.length} (${((moderadas.length / siValues.length) * 100).toFixed(2)}%)`);
            console.log(`     Leves (0.35 ≤ SI < 0.50): ${leves.length} (${((leves.length / siValues.length) * 100).toFixed(2)}%)`);

            if (graves.length > 0) {
                console.log(`\n   📊 GRAVES:`);
                console.log(`     Min: ${Math.min(...graves).toFixed(4)}`);
                console.log(`     Max: ${Math.max(...graves).toFixed(4)}`);
                console.log(`     Avg: ${(graves.reduce((a, b) => a + b, 0) / graves.length).toFixed(4)}`);
            }

            if (moderadas.length > 0) {
                console.log(`\n   📊 MODERADAS:`);
                console.log(`     Min: ${Math.min(...moderadas).toFixed(4)}`);
                console.log(`     Max: ${Math.max(...moderadas).toFixed(4)}`);
                console.log(`     Avg: ${(moderadas.reduce((a, b) => a + b, 0) / moderadas.length).toFixed(4)}`);
            }
        }

        // 5. Analizar mediciones de estabilidad (no solo eventos)
        console.log(`\n📊 MEDICIONES DE ESTABILIDAD (muestra de 10,000):`);
        const measurements = await prisma.stabilityMeasurement.findMany({
            where: {
                sessionId: { in: sessionIds }
            },
            select: { si: true },
            take: 10000
        });

        console.log(`   Total mediciones analizadas: ${measurements.length}`);

        const siValues = measurements.map(m => m.si).filter(si => si !== null && si !== undefined) as number[];
        if (siValues.length > 0) {
            const minSi = Math.min(...siValues);
            const maxSi = Math.max(...siValues);
            const avgSi = siValues.reduce((a, b) => a + b, 0) / siValues.length;
            const sortedSi = [...siValues].sort((a, b) => a - b);
            const p10 = sortedSi[Math.floor(sortedSi.length * 0.10)];
            const p25 = sortedSi[Math.floor(sortedSi.length * 0.25)];
            const p50 = sortedSi[Math.floor(sortedSi.length * 0.50)];
            const p75 = sortedSi[Math.floor(sortedSi.length * 0.75)];
            const p90 = sortedSi[Math.floor(sortedSi.length * 0.90)];

            console.log(`\n   Distribución de SI:`);
            console.log(`     Min: ${minSi.toFixed(4)}`);
            console.log(`     Max: ${maxSi.toFixed(4)}`);
            console.log(`     Avg: ${avgSi.toFixed(4)}`);
            console.log(`     P10: ${p10.toFixed(4)}`);
            console.log(`     P25: ${p25.toFixed(4)}`);
            console.log(`     P50: ${p50.toFixed(4)}`);
            console.log(`     P75: ${p75.toFixed(4)}`);
            console.log(`     P90: ${p90.toFixed(4)}`);

            // Clasificar por umbrales
            const graves = siValues.filter(si => si < 0.20);
            const moderadas = siValues.filter(si => si >= 0.20 && si < 0.35);
            const leves = siValues.filter(si => si >= 0.35 && si < 0.50);
            const sinEvento = siValues.filter(si => si >= 0.50);

            console.log(`\n   Por umbrales SI:`);
            console.log(`     Graves (SI < 0.20): ${graves.length} (${((graves.length / siValues.length) * 100).toFixed(2)}%)`);
            console.log(`     Moderadas (0.20 ≤ SI < 0.35): ${moderadas.length} (${((moderadas.length / siValues.length) * 100).toFixed(2)}%)`);
            console.log(`     Leves (0.35 ≤ SI < 0.50): ${leves.length} (${((leves.length / siValues.length) * 100).toFixed(2)}%)`);
            console.log(`     Sin evento (SI ≥ 0.50): ${sinEvento.length} (${((sinEvento.length / siValues.length) * 100).toFixed(2)}%)`);

            if (graves.length > 0) {
                console.log(`\n   📊 GRAVES (muestra):`);
                console.log(`     Min: ${Math.min(...graves).toFixed(4)}`);
                console.log(`     Max: ${Math.max(...graves).toFixed(4)}`);
                console.log(`     Avg: ${(graves.reduce((a, b) => a + b, 0) / graves.length).toFixed(4)}`);
                console.log(`     Primeros 10 valores: ${graves.slice(0, 10).map(si => si.toFixed(4)).join(', ')}`);
            }

            if (moderadas.length > 0) {
                console.log(`\n   📊 MODERADAS (muestra):`);
                console.log(`     Min: ${Math.min(...moderadas).toFixed(4)}`);
                console.log(`     Max: ${Math.max(...moderadas).toFixed(4)}`);
                console.log(`     Avg: ${(moderadas.reduce((a, b) => a + b, 0) / moderadas.length).toFixed(4)}`);
                console.log(`     Primeros 10 valores: ${moderadas.slice(0, 10).map(si => si.toFixed(4)).join(', ')}`);
            }
        }

        // 6. Verificar si hay eventos que deberían ser graves/moderadas pero están clasificados como leves
        const eventosLeves = events.filter(e => e.severity === 'LEVE');
        if (eventosLeves.length > 0) {
            const eventosLevesConSi = eventosLeves.filter(e => {
                if (!e.details || typeof e.details !== 'object') return false;
                const details = e.details as any;
                return details.si !== null && details.si !== undefined;
            });
            const siEnLeves = eventosLevesConSi.map(e => {
                const details = e.details as any;
                return details.si as number;
            });
            
            const deberianSerGraves = siEnLeves.filter(si => si < 0.20);
            const deberianSerModeradas = siEnLeves.filter(si => si >= 0.20 && si < 0.35);

            console.log(`\n🚨 ANÁLISIS DE CLASIFICACIÓN:`);
            console.log(`   Eventos LEVES con SI: ${eventosLevesConSi.length}`);
            if (deberianSerGraves.length > 0) {
                console.log(`   ⚠️ ${deberianSerGraves.length} eventos LEVES tienen SI < 0.20 (deberían ser GRAVES)`);
                console.log(`     Valores SI: ${deberianSerGraves.slice(0, 10).map(si => si.toFixed(4)).join(', ')}`);
            }
            if (deberianSerModeradas.length > 0) {
                console.log(`   ⚠️ ${deberianSerModeradas.length} eventos LEVES tienen 0.20 ≤ SI < 0.35 (deberían ser MODERADAS)`);
                console.log(`     Valores SI: ${deberianSerModeradas.slice(0, 10).map(si => si.toFixed(4)).join(', ')}`);
            }
        }

        process.exit(0);
    } catch (error: any) {
        console.error('❌ Error:', error);
        console.error(error.stack);
        process.exit(1);
    }
})();

