/**
 * Script simple para verificar valores de SI en stability_events
 * Usa JavaScript puro para evitar problemas de TypeScript
 */

const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();

function normalizeSI(rawSi) {
    if (rawSi === null || rawSi === undefined) return null;
    
    const value = Number(rawSi);
    if (!Number.isFinite(value) || value < 0) return null;

    // Valores almacenados como porcentajes (90 → 0.9)
    if (value > 1 && value <= 120) {
        return Math.min(Math.max(value / 100, 0), 1);
    }

    // Si está en [0, 1], usarlo directamente
    if (value >= 0 && value <= 1) {
        return value;
    }

    // Si está fuera de rango, clamp a [0, 1]
    return Math.min(Math.max(value, 0), 1);
}

async function checkStabilityEventsSI() {
    try {
        const organizationId = 'a5dfb0b4-c608-4a9e-b47b-d57a2e4d8c26';
        const vehicleId = '57fb462e-129a-4d4b-b6d2-414deadc5ba6'; // 41.11 BRP Rozas
        const dateFrom = new Date('2025-12-07T00:00:00Z');
        const dateTo = new Date('2025-12-08T00:00:00Z');

        console.log('\n🔍 Consultando eventos de estabilidad...');
        console.log(`   Organization: ${organizationId}`);
        console.log(`   Vehicle: ${vehicleId}`);
        console.log(`   Date: ${dateFrom.toISOString()} - ${dateTo.toISOString()}\n`);

        // Obtener sesiones
        const sessions = await prisma.session.findMany({
            where: {
                organizationId,
                vehicleId,
                startTime: {
                    gte: dateFrom,
                    lt: dateTo
                }
            },
            select: {
                id: true,
                startTime: true,
                endTime: true
            }
        });

        console.log(`📊 Sesiones encontradas: ${sessions.length}`);
        if (sessions.length === 0) {
            console.log('⚠️ No se encontraron sesiones');
            return;
        }

        const sessionIds = sessions.map(s => s.id);
        console.log(`   Session IDs: ${sessionIds.join(', ')}\n`);

        // Obtener eventos
        const events = await prisma.$queryRaw`
            SELECT
                se.id,
                se."session_id",
                se."timestamp",
                se.type,
                se.severity,
                se.details,
                se.details->>'si' AS si_direct,
                se.details#>>'{valores,si}' AS si_valores,
                COALESCE(
                    NULLIF(se.details->>'si', '')::numeric,
                    NULLIF(se.details#>>'{valores,si}', '')::numeric
                ) AS raw_si
            FROM stability_events se
            WHERE se."session_id" = ANY(${sessionIds}::text[])
            ORDER BY se."timestamp" DESC
            LIMIT 100
        `;

        console.log(`📊 Eventos encontrados: ${events.length}\n`);

        // Analizar eventos
        let criticalCount = 0;
        let moderateCount = 0;
        let lightCount = 0;
        let skippedCount = 0;
        const criticalEvents = [];
        const moderateEvents = [];
        const lightEvents = [];
        const skippedEvents = [];

        for (const event of events) {
            const rawSi = event.raw_si;
            const normalizedSi = normalizeSI(rawSi);

            if (normalizedSi === null || normalizedSi === 0) {
                skippedCount++;
                skippedEvents.push({
                    id: event.id,
                    rawSi,
                    reason: 'SI inválido o cero'
                });
                continue;
            }

            if (normalizedSi >= 0.50) {
                skippedCount++;
                skippedEvents.push({
                    id: event.id,
                    rawSi,
                    normalizedSi,
                    reason: 'SI >= 0.50 (fuera de rango)'
                });
                continue;
            }

            if (normalizedSi < 0.20) {
                criticalCount++;
                criticalEvents.push({
                    id: event.id,
                    rawSi,
                    normalizedSi,
                    si_direct: event.si_direct,
                    si_valores: event.si_valores
                });
            } else if (normalizedSi < 0.35) {
                moderateCount++;
                moderateEvents.push({
                    id: event.id,
                    rawSi,
                    normalizedSi
                });
            } else {
                lightCount++;
                lightEvents.push({
                    id: event.id,
                    rawSi,
                    normalizedSi
                });
            }
        }

        // Mostrar resumen
        console.log('📊 RESUMEN DE CLASIFICACIÓN:');
        console.log(`   Total: ${events.length}`);
        console.log(`   🔴 Críticos (SI < 0.20): ${criticalCount}`);
        console.log(`   🟠 Moderados (0.20 ≤ SI < 0.35): ${moderateCount}`);
        console.log(`   🟡 Leves (0.35 ≤ SI < 0.50): ${lightCount}`);
        console.log(`   ⏭️  Saltados: ${skippedCount}\n`);

        // Mostrar ejemplos de eventos críticos
        if (criticalEvents.length > 0) {
            console.log('🔴 EVENTOS CRÍTICOS (primeros 10):');
            criticalEvents.slice(0, 10).forEach((e, i) => {
                console.log(`   ${i + 1}. ID: ${e.id}`);
                console.log(`      Raw SI: ${e.rawSi}, Normalized: ${e.normalizedSi}`);
                console.log(`      SI direct: ${e.si_direct}, SI valores: ${e.si_valores}`);
            });
            console.log('');
        } else {
            console.log('⚠️ NO HAY EVENTOS CRÍTICOS - Esto es el problema!\n');
        }

        // Mostrar ejemplos de eventos moderados
        if (moderateEvents.length > 0) {
            console.log('🟠 EVENTOS MODERADOS (primeros 5):');
            moderateEvents.slice(0, 5).forEach((e, i) => {
                console.log(`   ${i + 1}. Raw SI: ${e.rawSi}, Normalized: ${e.normalizedSi}`);
            });
            console.log('');
        }

        // Verificar si hay eventos con SI raw < 0.20 que no se están clasificando como críticos
        const eventsWithLowRawSi = events.filter(e => {
            const rawSi = e.raw_si;
            if (rawSi === null) return false;
            const normalizedSi = normalizeSI(rawSi);
            return rawSi < 0.20 && (normalizedSi === null || normalizedSi >= 0.20);
        });

        if (eventsWithLowRawSi.length > 0) {
            console.log('🚨 PROBLEMA DETECTADO: Eventos con SI raw < 0.20 que NO se clasifican como críticos:');
            eventsWithLowRawSi.slice(0, 5).forEach((e, i) => {
                console.log(`   ${i + 1}. ID: ${e.id}`);
                console.log(`      Raw SI: ${e.raw_si}, Normalized: ${normalizeSI(e.raw_si)}`);
                console.log(`      SI direct: ${e.si_direct}, SI valores: ${e.si_valores}`);
            });
        }

    } catch (error) {
        console.error('❌ Error:', error);
        throw error;
    } finally {
        await prisma.$disconnect();
    }
}

checkStabilityEventsSI()
    .then(() => {
        console.log('\n✅ Verificación completada\n');
        process.exit(0);
    })
    .catch((error) => {
        console.error('\n❌ Error en verificación:', error);
        process.exit(1);
    });
