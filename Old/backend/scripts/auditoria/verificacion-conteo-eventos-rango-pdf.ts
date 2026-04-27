/**
 * Cuenta stability_events como el PDF de fichas (timestamp evento + parseDateRangeForFilter Madrid).
 * Uso: npx ts-node --transpile-only scripts/auditoria/verificacion-conteo-eventos-rango-pdf.ts
 */
import * as dotenv from 'dotenv';
import * as path from 'path';

dotenv.config({ path: path.join(__dirname, '../../.env') });
dotenv.config({ path: path.join(__dirname, '../../../.env') });

import { PrismaClient, Prisma } from '@prisma/client';
import { parseDateRangeForFilter } from '../../src/utils/dateFormatters';

const prisma = new PrismaClient();

const ORG = '9d91c088-5941-40d7-8ff0-7bcd104fd563';
const VEHICLE = '8d4b386b-1a6e-4365-a46b-cb5ba5c90c47';
const FROM = '2025-10-01';
const TO = '2026-03-01';

async function main() {
    const { dateFrom, dateToExclusive } = parseDateRangeForFilter(FROM, TO);
    if (!dateFrom || !dateToExclusive) {
        throw new Error('Rango inválido');
    }
    const rows = await prisma.$queryRaw<Array<{ severity: string | null; c: bigint }>>(Prisma.sql`
        SELECT se.severity, COUNT(*)::bigint AS c
        FROM stability_events se
        INNER JOIN "Session" s ON s.id = se.session_id
        WHERE s."organizationId" = ${ORG}
          AND s."vehicleId" = ${VEHICLE}
          AND se.timestamp >= ${dateFrom}::timestamptz
          AND se.timestamp < ${dateToExclusive}::timestamptz
        GROUP BY se.severity
        ORDER BY se.severity
    `);
    const total = rows.reduce((a, r) => a + Number(r.c), 0);
    // eslint-disable-next-line no-console
    console.log(
        JSON.stringify(
            {
                vehicleId: VEHICLE,
                from: FROM,
                to: TO,
                dateFromUtc: dateFrom.toISOString(),
                dateToExclusiveUtc: dateToExclusive.toISOString(),
                bySeverity: rows.map((r) => ({ severity: r.severity, count: Number(r.c) })),
                total,
            },
            null,
            2
        )
    );
}

main()
    .catch((e) => {
        console.error(e);
        process.exit(1);
    })
    .finally(() => prisma.$disconnect());
