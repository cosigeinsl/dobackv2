/**
 * ¿En cuántas sesiones aparece el problema? ¿Cuántos episodios por sesión?
 */
import * as dotenv from 'dotenv';
import * as path from 'path';
dotenv.config({ path: path.join(__dirname, '../.env') });
dotenv.config({ path: path.join(__dirname, '../../.env') });

import { prisma } from '../src/lib/prisma';

const ORG_ID = '9d91c088-5941-40d7-8ff0-7bcd104fd563';

async function main() {
    const vehicles = await prisma.vehicle.findMany({
        where: { organizationId: ORG_ID, name: { in: ['11.11', '41.11'] } },
        select: { id: true, name: true }
    });

    console.log('=== EPISODIOS POR SESIÓN: 11.11 vs 41.11 ===\n');

    for (const v of vehicles) {
        const sesionesConEventos: any[] = await prisma.$queryRawUnsafe(`
            SELECT 
                s.id,
                s."startTime"::text,
                COUNT(se.id)::int as eventos
            FROM "Session" s
            LEFT JOIN stability_events se ON se.session_id = s.id
            WHERE s."vehicleId" = $1
                AND s."startTime" >= '2025-10-01'
                AND s."startTime" < '2026-03-01'
            GROUP BY s.id, s."startTime"
            ORDER BY COUNT(se.id) DESC
        `, v.id);

        const conEventos = sesionesConEventos.filter(r => r.eventos > 0);
        const sinEventos = sesionesConEventos.filter(r => r.eventos === 0);
        const totalEv = conEventos.reduce((s, r) => s + r.eventos, 0);
        const media = conEventos.length > 0 ? (totalEv / conEventos.length).toFixed(1) : '0';
        const max = conEventos.length > 0 ? Math.max(...conEventos.map(r => r.eventos)) : 0;
        const top5 = conEventos.slice(0, 5);

        console.log(`--- ${v.name} ---`);
        console.log(`Sesiones con ≥1 evento: ${conEventos.length}`);
        console.log(`Sesiones con 0 eventos: ${sinEventos.length}`);
        console.log(`Total eventos: ${totalEv} | Media por sesión (con eventos): ${media}`);
        console.log(`Máximo eventos en una sesión: ${max}`);
        console.log('Top 5 sesiones con más eventos:');
        for (const t of top5) {
            console.log(`  ${t.startTime?.substring(0, 10)}: ${t.eventos} eventos`);
        }
        console.log('');
    }

    // ¿Las sesiones con más eventos del 11.11 tienen roll extremo?
    const v1111 = vehicles.find(v => v.name === '11.11')!;
    const topSesiones: any[] = await prisma.$queryRawUnsafe(`
        SELECT s.id
        FROM "Session" s
        INNER JOIN stability_events se ON se.session_id = s.id
        WHERE s."vehicleId" = $1 AND s."startTime" >= '2025-10-01'
        GROUP BY s.id
        ORDER BY COUNT(se.id) DESC
        LIMIT 5
    `, v1111.id);

    console.log('--- ¿Las sesiones con MÁS eventos tienen roll extremo? ---\n');
    for (const row of topSesiones) {
        const rollStats: any[] = await prisma.$queryRawUnsafe(`
            SELECT 
                COUNT(*)::int as meds,
                COUNT(CASE WHEN ABS(sm.roll) > 10000 THEN 1 END)::int as extremos,
                MAX(ABS(sm.roll))::numeric(12,1) as max_roll
            FROM "StabilityMeasurement" sm
            WHERE sm."sessionId" = $1
        `, row.id);
        const evCount: any[] = await prisma.$queryRawUnsafe(`
            SELECT COUNT(*)::int as c FROM stability_events WHERE session_id = $1
        `, row.id);
        const r = rollStats[0];
        console.log(`Sesión ${row.id.substring(0, 8)}...: ${evCount[0].c} eventos | ${r.extremos} meds con |roll|>10k (de ${r.meds}) | max_roll=${r.max_roll}°`);
    }

    await prisma.$disconnect();
}

main().catch(e => { console.error(e); process.exit(1); });
