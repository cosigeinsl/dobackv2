const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();

async function checkQueryIssue() {
    try {
        const organizationId = 'a5dfb0b4-c608-4a9e-b47b-d57a2e4d8c26';
        const vehicleId = '57fb462e-129a-4d4b-b6d2-414deadc5ba6';
        const dateFrom = new Date('2025-12-07T00:00:00Z');
        const dateTo = new Date('2025-12-08T00:00:00Z');

        console.log('\n🔍 Verificando consulta exacta que usa el servicio...\n');

        // Obtener sesiones primero (como lo hace el servicio)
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
        const sessionIds = sessions.map(s => s.id);
        console.log(`   Session IDs: ${sessionIds.join(', ')}\n`);

        if (sessionIds.length === 0) {
            console.log('⚠️ No hay sesiones');
            return;
        }

        // Consulta exacta que usa el servicio
        const events = await prisma.$queryRaw`
            SELECT
                se."session_id",
                se."timestamp" AS bucket,
                se.type,
                se.severity,
                s."vehicleId",
                s."startTime" AS session_start,
                COALESCE(
                    NULLIF(se.details->>'si', '')::numeric,
                    NULLIF(se.details#>>'{valores,si}', '')::numeric
                ) AS raw_si,
                v.identifier AS vehicle_identifier,
                v.name AS vehicle_name
            FROM stability_events se
            JOIN "Session" s ON se."session_id" = s.id
            JOIN "Vehicle" v ON v.id = s."vehicleId"
            WHERE s."organizationId" = ${organizationId}
                AND s."vehicleId" = ${vehicleId}
                AND se."timestamp" >= ${dateFrom}
                AND se."timestamp" < ${dateTo}
            ORDER BY se."timestamp" DESC
        `;

        console.log(`📊 Eventos encontrados con consulta del servicio: ${events.length}\n`);

        // Clasificar
        function normalizeSI(rawSi) {
            if (rawSi === null || rawSi === undefined) return null;
            const value = Number(rawSi);
            if (!Number.isFinite(value) || value < 0) return null;
            if (value > 1 && value <= 120) return Math.min(Math.max(value / 100, 0), 1);
            if (value >= 0 && value <= 1) return value;
            return Math.min(Math.max(value, 0), 1);
        }

        let critical = 0;
        let moderate = 0;
        let light = 0;
        const criticalSIs = [];
        const moderateSIs = [];
        const lightSIs = [];

        for (const event of events) {
            const normalizedSi = normalizeSI(event.raw_si);
            if (normalizedSi === null || normalizedSi === 0 || normalizedSi >= 0.50) continue;

            if (normalizedSi < 0.20) {
                critical++;
                criticalSIs.push({ raw: event.raw_si, normalized: normalizedSi });
            } else if (normalizedSi < 0.35) {
                moderate++;
                moderateSIs.push({ raw: event.raw_si, normalized: normalizedSi });
            } else {
                light++;
                lightSIs.push({ raw: event.raw_si, normalized: normalizedSi });
            }
        }

        console.log('📊 CLASIFICACIÓN:');
        console.log(`   🔴 Críticos: ${critical}`);
        console.log(`   🟠 Moderados: ${moderate}`);
        console.log(`   🟡 Leves: ${light}\n`);

        if (critical > 0) {
            console.log('🔴 Ejemplos de eventos críticos:');
            criticalSIs.slice(0, 10).forEach((e, i) => {
                console.log(`   ${i + 1}. Raw: ${e.raw}, Normalized: ${e.normalized}`);
            });
            console.log('');
        }

        // Comparar con consulta directa por sessionIds
        const eventsBySessionIds = await prisma.$queryRaw`
            SELECT
                se."session_id",
                se."timestamp" AS bucket,
                COALESCE(
                    NULLIF(se.details->>'si', '')::numeric,
                    NULLIF(se.details#>>'{valores,si}', '')::numeric
                ) AS raw_si
            FROM stability_events se
            WHERE se."session_id" = ANY(${sessionIds}::text[])
            ORDER BY se."timestamp" DESC
        `;

        console.log(`📊 Eventos encontrados por sessionIds: ${eventsBySessionIds.length}\n`);

        let critical2 = 0;
        for (const event of eventsBySessionIds) {
            const normalizedSi = normalizeSI(event.raw_si);
            if (normalizedSi !== null && normalizedSi > 0 && normalizedSi < 0.20 && normalizedSi < 0.50) {
                critical2++;
            }
        }

        console.log(`🔴 Críticos por sessionIds: ${critical2}\n`);

    } catch (error) {
        console.error('❌ Error:', error);
    } finally {
        await prisma.$disconnect();
    }
}

checkQueryIssue();
