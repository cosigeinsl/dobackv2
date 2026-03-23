/**
 * Trazabilidad BD ↔ metadatos de archivo subido (ArchivoSubido.nombre).
 * Compara primeras filas StabilityMeasurement con lo esperable del formato parser (19 campos).
 * Si existe DATOS_DOBACK_BASE + ruta relativa, intenta leer líneas del .txt (opcional).
 * Uso: npx ts-node --transpile-only scripts/auditoria/verificacion-trazabilidad-crudo-muestra.ts
 */
import * as dotenv from 'dotenv';
import * as fs from 'fs';
import * as path from 'path';
dotenv.config({ path: path.join(__dirname, '../../.env') });
dotenv.config({ path: path.join(__dirname, '../../../.env') });

import { prisma } from '../../src/lib/prisma';
import { createLogger } from '../../src/utils/logger';

const logger = createLogger('verificacion-trazabilidad');

async function main() {
    const orgName = process.argv[2] || 'CMadrid';
    const org = await prisma.organization.findFirst({
        where: { name: { contains: orgName, mode: 'insensitive' } },
        select: { id: true, name: true }
    });
    if (!org) {
        logger.error(`Organización no encontrada: ${orgName}`);
        process.exit(1);
    }

    const v024 = await prisma.vehicle.findFirst({
        where: { organizationId: org.id, identifier: 'DOBACK024' },
        select: { id: true }
    });
    if (!v024) {
        logger.error('Vehículo DOBACK024 no encontrado');
        process.exit(1);
    }

    const sessions = await prisma.session.findMany({
        where: {
            vehicleId: v024.id,
            organizationId: org.id,
            type: { not: 'TRAINING' }
        },
        select: { id: true, startTime: true },
        orderBy: { startTime: 'desc' },
        take: 2
    });

    console.log('\n=== Trazabilidad: 2 sesiones recientes DOBACK024 ===\n');

    for (const ses of sessions) {
        const archivos = await prisma.archivoSubido.findMany({
            where: {
                sessionId: ses.id,
                OR: [
                    { nombre: { startsWith: 'ESTABILIDAD', mode: 'insensitive' } },
                    { nombre: { contains: 'ESTABILIDAD', mode: 'insensitive' } }
                ]
            },
            select: { nombre: true, tipo: true, lineasValidas: true, lineasTotales: true }
        });
        const meds = await prisma.stabilityMeasurement.findMany({
            where: { sessionId: ses.id },
            orderBy: { timestamp: 'asc' },
            take: 3,
            select: { timestamp: true, si: true, roll: true, ax: true, ay: true, az: true }
        });

        console.log(`Session ${ses.id} start=${ses.startTime.toISOString()}`);
        console.log(`  Archivos ESTABILIDAD: ${archivos.map((a) => a.nombre).join(', ') || '(ninguno en ArchivoSubido)'}`);
        for (const a of archivos) {
            console.log(`    lineasTotales=${a.lineasTotales} lineasValidas=${a.lineasValidas}`);
        }
        console.log('  Primeras 3 StabilityMeasurement (BD):');
        for (const m of meds) {
            console.log(
                `    ts=${m.timestamp.toISOString()} si=${m.si} roll=${m.roll} ax=${m.ax} ay=${m.ay} az=${m.az}`
            );
        }

        const base = process.env.DATOS_DOBACK_BASE || '';
        for (const a of archivos) {
            if (!base || !a.nombre) continue;
            const full = path.join(base, a.nombre);
            if (fs.existsSync(full)) {
                const lines = fs.readFileSync(full, 'utf-8').split('\n').filter((l) => l.trim() && !l.startsWith('ESTABILIDAD'));
                const dataLine = lines.find((l) => l.split(';').filter(Boolean).length >= 19);
                if (dataLine) {
                    const p = dataLine.split(';').filter((x) => x.trim());
                    const vals = p.slice(0, 19).map((x) => parseFloat(x.trim()));
                    const siRaw = vals[15];
                    const siParsed = siRaw > 1 ? siRaw / 100 : Math.max(0, Math.min(1, siRaw));
                    console.log(`  Archivo en disco ${full}: primer dato parseado si=${siParsed} roll=${vals[6]} ax=${vals[0] / 100}`);
                }
            }
        }
        console.log('');
    }

    console.log(
        'Sin DATOS_DOBACK_BASE en .env no se lee disco; BD sigue siendo fuente para comparar con informe.\n'
    );
}

main()
    .catch((e) => {
        logger.error(e);
        process.exit(1);
    })
    .finally(() => prisma.$disconnect());
