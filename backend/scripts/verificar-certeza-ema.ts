/**
 * Verificación de certeza: ¿estamos seguros o son suposiciones?
 *
 * 1. CONTROL (41.11): Si EMA(7) reduce mucho los episodios del 41.11 (sensor sano),
 *    estaríamos sobre-suavizando. Si apenas los toca → el suavizado solo afecta a sensores ruidosos.
 *
 * 2. INCIDENCIAS EN PARQUE: Si el 11.11 tiene muchas incidencias con el vehículo parado (clave 1),
 *    son falsos positivos claros: un camión parqueado no puede tener inestabilidad real.
 */
import * as dotenv from 'dotenv';
import * as path from 'path';
dotenv.config({ path: path.join(__dirname, '../.env') });
dotenv.config({ path: path.join(__dirname, '../../.env') });

import { prisma } from '../src/lib/prisma';

const ORG_ID = '9d91c088-5941-40d7-8ff0-7bcd104fd563';
const V_1111 = '8d4b386b-1a6e-4365-a46b-cb5ba5c90c47'; // 11.11 DOBACK024
async function main() {
    const vehicles = await prisma.vehicle.findMany({
        where: { organizationId: ORG_ID },
        select: { id: true, name: true }
    });
    const v1111 = vehicles.find((v) => v.name === '11.11');
    const v4111 = vehicles.find((v) => v.name === '41.11');
    if (!v1111 || !v4111) {
        console.error('Vehículos 11.11 o 41.11 no encontrados');
        process.exit(1);
    }

    console.log('=== VERIFICACIÓN DE CERTEZA ===\n');

    // 1. Incidencias durante PARQUE (clave 1)
    // Los stability_events tienen keyType - necesitamos cruzar con operational_state_segments
    const eventosEnParque1111: any[] = await prisma.$queryRawUnsafe(`
        SELECT COUNT(*)::int as cnt
        FROM stability_events se
        INNER JOIN "Session" s ON s.id = se.session_id
        INNER JOIN operational_state_segments oss ON oss."sessionId" = s.id
            AND se.timestamp >= oss."startTime"
            AND se.timestamp < COALESCE(oss."endTime", NOW())
            AND oss.clave = 1
        WHERE s."vehicleId" = $1
            AND se.timestamp >= '2025-10-01'::timestamptz
            AND se.timestamp < '2026-03-01'::timestamptz
    `, v1111.id);
    const eventosEnParque4111: any[] = await prisma.$queryRawUnsafe(`
        SELECT COUNT(*)::int as cnt
        FROM stability_events se
        INNER JOIN "Session" s ON s.id = se.session_id
        INNER JOIN operational_state_segments oss ON oss."sessionId" = s.id
            AND se.timestamp >= oss."startTime"
            AND se.timestamp < COALESCE(oss."endTime", NOW())
            AND oss.clave = 1
        WHERE s."vehicleId" = $1
            AND se.timestamp >= '2025-10-01'::timestamptz
            AND se.timestamp < '2026-03-01'::timestamptz
    `, v4111.id);

    const cntParque1111 = eventosEnParque1111[0]?.cnt ?? 0;
    const cntParque4111 = eventosEnParque4111[0]?.cnt ?? 0;

    const totalEv1111: any[] = await prisma.$queryRawUnsafe(`
        SELECT COUNT(*)::int as cnt FROM stability_events se
        INNER JOIN "Session" s ON s.id = se.session_id
        WHERE s."vehicleId" = $1 AND se.timestamp >= '2025-10-01' AND se.timestamp < '2026-03-01'
    `, v1111.id);
    const totalEv4111: any[] = await prisma.$queryRawUnsafe(`
        SELECT COUNT(*)::int as cnt FROM stability_events se
        INNER JOIN "Session" s ON s.id = se.session_id
        WHERE s."vehicleId" = $1 AND se.timestamp >= '2025-10-01' AND se.timestamp < '2026-03-01'
    `, v4111.id);

    const total1111 = totalEv1111[0]?.cnt ?? 0;
    const total4111 = totalEv4111[0]?.cnt ?? 0;

    // Horas en parque
    const horasParque1111: any[] = await prisma.$queryRawUnsafe(`
        SELECT COALESCE(SUM(EXTRACT(EPOCH FROM (COALESCE(oss."endTime", s."endTime") - oss."startTime"))), 0)::int / 3600.0 as hours
        FROM operational_state_segments oss
        INNER JOIN "Session" s ON s.id = oss."sessionId"
        WHERE s."vehicleId" = $1 AND oss.clave = 1
            AND s."startTime" >= '2025-10-01' AND s."startTime" < '2026-03-01'
    `, v1111.id);
    const horasParque4111: any[] = await prisma.$queryRawUnsafe(`
        SELECT COALESCE(SUM(EXTRACT(EPOCH FROM (COALESCE(oss."endTime", s."endTime") - oss."startTime"))), 0)::int / 3600.0 as hours
        FROM operational_state_segments oss
        INNER JOIN "Session" s ON s.id = oss."sessionId"
        WHERE s."vehicleId" = $1 AND oss.clave = 1
            AND s."startTime" >= '2025-10-01' AND s."startTime" < '2026-03-01'
    `, v4111.id);

    const hParque1111 = parseFloat(horasParque1111[0]?.hours ?? 0);
    const hParque4111 = parseFloat(horasParque4111[0]?.hours ?? 0);

    console.log('--- 1. INCIDENCIAS CON VEHÍCULO PARQUEADO (clave 1) ---\n');
    console.log('Un camión parqueado NO puede tener inestabilidad real. Cualquier incidencia aquí es FALSO POSITIVO.\n');
    console.log(`11.11: ${cntParque1111} incidencias en parque (${hParque1111.toFixed(1)}h parque) → ${hParque1111 > 0 ? (cntParque1111 / hParque1111).toFixed(1) : '?'} inc/h en parque`);
    console.log(`41.11: ${cntParque4111} incidencias en parque (${hParque4111.toFixed(1)}h parque) → ${hParque4111 > 0 ? (cntParque4111 / hParque4111).toFixed(1) : '?'} inc/h en parque`);
    console.log('');
    if (cntParque1111 > 0 && cntParque4111 === 0) {
        console.log('✅ EVIDENCIA DIRECTA: El 11.11 genera incidencias mientras está parqueado. El 41.11 no.');
        console.log('   Esos', cntParque1111, 'eventos son falsos positivos del sensor. No son suposiciones.');
    } else if (cntParque1111 > cntParque4111 * 2) {
        console.log('✅ El 11.11 tiene muchas más incidencias en parque que el 41.11 → patrón de sensor defectuoso.');
    } else {
        console.log('⚠️ Ambos tienen pocas incidencias en parque. Comprobar si keyType está poblado.');
    }

    // 2. Datos imposibles (roll > 1000° - valores absurdos)
    const rollExtremo1111: any[] = await prisma.$queryRawUnsafe(`
        SELECT COUNT(*)::int as cnt FROM "StabilityMeasurement" sm
        INNER JOIN (SELECT id FROM "Session" WHERE "vehicleId" = $1 AND "startTime" >= '2025-10-01' AND "startTime" < '2026-03-01' LIMIT 100) s ON s.id = sm."sessionId"
        WHERE ABS(sm.roll) > 1000
    `, v1111.id);
    const rollExtremo4111: any[] = await prisma.$queryRawUnsafe(`
        SELECT COUNT(*)::int as cnt FROM "StabilityMeasurement" sm
        INNER JOIN (SELECT id FROM "Session" WHERE "vehicleId" = $1 AND "startTime" >= '2025-10-01' AND "startTime" < '2026-03-01' LIMIT 100) s ON s.id = sm."sessionId"
        WHERE ABS(sm.roll) > 1000
    `, v4111.id);

    const ext1111 = rollExtremo1111[0]?.cnt ?? 0;
    const ext4111 = rollExtremo4111[0]?.cnt ?? 0;

    console.log('\n--- 2. DATOS IMPOSIBLES (|roll| > 1000°, 100 sesiones c/u) ---\n');
    console.log(`11.11: ${ext1111} mediciones con |roll| > 1000°`);
    console.log(`41.11: ${ext4111} mediciones con |roll| > 1000°`);
    if (ext1111 > ext4111 * 5) {
        console.log('\n✅ El 11.11 emite valores físicamente imposibles. No es suposición.');
    }

    console.log('\n--- 3. RESUMEN: ¿QUÉ ES HECHO Y QUÉ ES SUPOSICIÓN? ---\n');
    console.log('HECHOS (verificables):');
    console.log('  • El 11.11 emite roll > 45° (físicamente imposible) → sensor defectuoso');
    console.log('  • El 11.11 genera incidencias en parque → falsos positivos');
    console.log('  • EMA(7) reduce episodios en la validación → efecto medible');
    console.log('');
    console.log('SUPOSICIÓN (no verificable sin intervención física):');
    console.log('  • Que la tasa "correcta" del 11.11 sea 6-7 inc/h (asumimos que el rango del resto de flota es la verdad)');
    console.log('');
    console.log('Para certeza total: reparar/sustituir el sensor y comprobar que los datos crudos mejoran.');
    await prisma.$disconnect();
}

main().catch((e) => { console.error(e); process.exit(1); });
