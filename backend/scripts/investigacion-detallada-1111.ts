/**
 * Investigación detallada: ¿qué le pasa al 11.11 y cuándo?
 */
import * as dotenv from 'dotenv';
import * as path from 'path';
dotenv.config({ path: path.join(__dirname, '../.env') });
dotenv.config({ path: path.join(__dirname, '../../.env') });

import { prisma } from '../src/lib/prisma';

const ORG_ID = '9d91c088-5941-40d7-8ff0-7bcd104fd563';

async function main() {
    const v1111 = await prisma.vehicle.findFirst({
        where: { organizationId: ORG_ID, name: '11.11' },
        select: { id: true, name: true, identifier: true }
    });
    const v4111 = await prisma.vehicle.findFirst({
        where: { organizationId: ORG_ID, name: '41.11' },
        select: { id: true, name: true }
    });
    if (!v1111 || !v4111) {
        console.error('Vehículos no encontrados');
        process.exit(1);
    }

    console.log('=== INVESTIGACIÓN DETALLADA: ¿QUÉ LE PASA AL 11.11? ===\n');

    // 1. ¿Siempre o a veces? Evolución por mes
    console.log('--- 1. EVOLUCIÓN MENSUAL (¿siempre le pasa o hay meses peores?) ---\n');
    const porMes: any[] = await prisma.$queryRawUnsafe(`
        SELECT 
            to_char(s."startTime", 'YYYY-MM') as mes,
            COUNT(DISTINCT s.id)::int as sesiones,
            COUNT(sm.id)::int as mediciones,
            PERCENTILE_CONT(0.5) WITHIN GROUP (ORDER BY sm.si)::numeric(10,4) as si_mediana,
            STDDEV(sm.si)::numeric(10,4) as si_stddev,
            MIN(sm.roll)::numeric(12,1) as roll_min,
            MAX(sm.roll)::numeric(12,1) as roll_max,
            COUNT(CASE WHEN ABS(sm.roll) > 10000 THEN 1 END)::int as roll_extremo,
            COUNT(CASE WHEN sm.si < 0.50 THEN 1 END)::int as si_bajo_050
        FROM "StabilityMeasurement" sm
        INNER JOIN "Session" s ON s.id = sm."sessionId"
        WHERE s."vehicleId" = $1
            AND s."startTime" >= '2025-10-01'
            AND s."startTime" < '2026-03-01'
        GROUP BY to_char(s."startTime", 'YYYY-MM')
        ORDER BY mes
    `, v1111.id);

    for (const r of porMes) {
        const pctBajo = r.mediciones > 0 ? ((r.si_bajo_050 / r.mediciones) * 100).toFixed(2) : '0';
        console.log(`${r.mes}: ${r.sesiones} sesiones, ${r.mediciones} meds`);
        console.log(`  SI: mediana=${r.si_mediana} stddev=${r.si_stddev} | ${r.si_bajo_050} con SI<0.50 (${pctBajo}%)`);
        console.log(`  Roll: min=${r.roll_min} max=${r.roll_max} | ${r.roll_extremo} con |roll|>10000°`);
        console.log('');
    }

    // 2. ¿Cada sesión tiene el problema o solo algunas?
    console.log('--- 2. ¿CADA SESIÓN O SOLO ALGUNAS? (últimas 50 sesiones) ---\n');
    const porSesion: any[] = await prisma.$queryRawUnsafe(`
        SELECT 
            s.id,
            s."startTime"::text,
            COUNT(sm.id)::int as meds,
            STDDEV(sm.si)::numeric(10,4) as si_stddev,
            MAX(ABS(sm.roll))::numeric(12,1) as roll_max_abs,
            COUNT(CASE WHEN ABS(sm.roll) > 10000 THEN 1 END)::int as roll_extremo,
            COUNT(CASE WHEN sm.si < 0.50 THEN 1 END)::int as si_bajo
        FROM "Session" s
        INNER JOIN "StabilityMeasurement" sm ON sm."sessionId" = s.id
        WHERE s."vehicleId" = $1
            AND s."startTime" >= '2025-10-01'
        GROUP BY s.id, s."startTime"
        ORDER BY s."startTime" DESC
        LIMIT 50
    `, v1111.id);

    const conProblema = porSesion.filter(r => (r.si_stddev > 0.12) || (r.roll_extremo > 100));
    const sinProblema = porSesion.filter(r => (r.si_stddev <= 0.12) && (r.roll_extremo <= 100));
    console.log(`Sesiones CON patrón anómalo (stddev>0.12 o roll_extremo>100): ${conProblema.length}`);
    console.log(`Sesiones SIN patrón anómalo: ${sinProblema.length}`);
    if (sinProblema.length > 0) {
        console.log('\nEjemplo sesión "normal":');
        const ej = sinProblema[0];
        console.log(`  ${ej.startTime}: stddev=${ej.si_stddev} roll_max=${ej.roll_max_abs} roll_extremo=${ej.roll_extremo}`);
    }
    if (conProblema.length > 0) {
        console.log('\nEjemplo sesión "anómala":');
        const ej = conProblema[0];
        console.log(`  ${ej.startTime}: stddev=${ej.si_stddev} roll_max=${ej.roll_max_abs} roll_extremo=${ej.roll_extremo}`);
    }

    // 3. Comparación directa 11.11 vs 41.11 (misma sesión típica)
    console.log('\n--- 3. COMPARACIÓN 11.11 vs 41.11 (estadísticas globales) ---\n');
    for (const v of [v1111, v4111]) {
        const stats: any[] = await prisma.$queryRawUnsafe(`
            SELECT 
                COUNT(sm.id)::int as total,
                AVG(sm.si)::numeric(10,4) as si_avg,
                STDDEV(sm.si)::numeric(10,4) as si_stddev,
                MIN(sm.roll)::numeric(12,1) as roll_min,
                MAX(sm.roll)::numeric(12,1) as roll_max,
                COUNT(CASE WHEN ABS(sm.roll) > 100000 THEN 1 END)::int as roll_gt_100k
            FROM "StabilityMeasurement" sm
            INNER JOIN "Session" s ON s.id = sm."sessionId"
            WHERE s."vehicleId" = $1 AND s."startTime" >= '2025-10-01'
        `, v.id);
        const r = stats[0];
        console.log(`${v.name}: ${r.total} meds | SI avg=${r.si_avg} stddev=${r.si_stddev}`);
        console.log(`  Roll: ${r.roll_min}° a ${r.roll_max}° | con |roll|>100k: ${r.roll_gt_100k}`);
    }

    // 4. ¿Coincide con condiciones? (temperatura, hora, etc - no tenemos esos datos)
    // Podríamos ver si hay patrón por hora del día
    console.log('\n--- 4. ¿PATRÓN POR HORA DEL DÍA? (mediciones con roll extremo) ---\n');
    const porHora: any[] = await prisma.$queryRawUnsafe(`
        SELECT 
            EXTRACT(HOUR FROM sm.timestamp)::int as hora,
            COUNT(CASE WHEN ABS(sm.roll) > 10000 THEN 1 END)::int as extremos
        FROM "StabilityMeasurement" sm
        INNER JOIN "Session" s ON s.id = sm."sessionId"
        WHERE s."vehicleId" = $1 AND s."startTime" >= '2025-10-01'
        GROUP BY EXTRACT(HOUR FROM sm.timestamp)
        ORDER BY hora
    `, v1111.id);
    const maxH = porHora.reduce((a, b) => (b.extremos > (a?.extremos || 0) ? b : a), { hora: 0, extremos: 0 });
    console.log(`Hora con más roll extremo: ${maxH.hora}:00 (${maxH.extremos} mediciones)`);
    console.log('(Si hubiera patrón claro por hora, indicaría causa externa)');

    await prisma.$disconnect();
}

main().catch(e => { console.error(e); process.exit(1); });
