/**
 * Compara en la BD las entidades de CMadrid y demo (parques, vehículos, geocercas, usuarios, etc.).
 * Ejecutar desde backend: npx ts-node src/scripts/comparar-cmadrid-demo-bbdd.ts
 */

import { PrismaClient } from '@prisma/client';
import { logger } from '../utils/logger';

const prisma = new PrismaClient();

function byOrg(orgId: string) {
    return { organizationId: orgId };
}

function byOrgText(orgId: string) {
    return orgId; // for raw queries
}

async function main() {
    const cmadrid = await prisma.organization.findFirst({
        where: {
            OR: [
                { name: { contains: 'CMadrid', mode: 'insensitive' } },
                { name: { contains: 'Bomberos', mode: 'insensitive' } },
                { id: 'a5dfb0b4-c608-4a9e-b47b-d57a2e4d8c26' }
            ]
        },
        select: { id: true, name: true }
    });

    const demo = await prisma.organization.findFirst({
        where: { name: { equals: 'demo', mode: 'insensitive' } },
        select: { id: true, name: true }
    });

    if (!cmadrid || !demo) {
        logger.error('Faltan organizaciones.');
        process.exit(1);
    }

    const cId = cmadrid.id;
    const dId = demo.id;

    logger.info('========================================');
    logger.info('  COMPARACIÓN CMADRID vs DEMO (BD)');
    logger.info('========================================\n');
    logger.info('CMadrid:', cId, '|', cmadrid.name);
    logger.info('Demo:   ', dId, '|', demo.name);
    logger.info('');

    // --- Parks ---
    const parksC = await prisma.park.findMany({ where: byOrg(cId), select: { id: true, name: true, identifier: true } });
    const parksD = await prisma.park.findMany({ where: byOrg(dId), select: { id: true, name: true, identifier: true } });
    logger.info('--- PARQUES ---');
    logger.info('CMadrid:', parksC.length, '| Demo:', parksD.length);
    logger.info('CMadrid:', parksC.map((p) => `${p.name} (${p.identifier})`).join(', ') || '(ninguno)');
    logger.info('Demo:   ', parksD.map((p) => `${p.name} (${p.identifier})`).join(', ') || '(ninguno)');
    logger.info('');

    // --- Vehicles ---
    const vehiclesC = await prisma.vehicle.findMany({
        where: byOrg(cId),
        select: { id: true, name: true, identifier: true, brand: true, licensePlate: true, parkId: true }
    });
    const vehiclesD = await prisma.vehicle.findMany({
        where: byOrg(dId),
        select: { id: true, name: true, identifier: true, brand: true, licensePlate: true, parkId: true }
    });
    logger.info('--- VEHÍCULOS ---');
    logger.info('CMadrid:', vehiclesC.length, '| Demo:', vehiclesD.length);
    for (let i = 0; i < Math.max(vehiclesC.length, vehiclesD.length); i++) {
        const vc = vehiclesC[i];
        const vd = vehiclesD[i];
        const lineC = vc ? `${vc.name} | ${vc.identifier} | ${vc.brand ?? '-'} | ${vc.licensePlate}` : '—';
        const lineD = vd ? `${vd.name} | ${vd.identifier} | ${vd.brand ?? '-'} | ${vd.licensePlate}` : '—';
        logger.info('  CMadrid:', lineC);
        logger.info('  Demo:   ', lineD);
        if (vc && vd) logger.info('  → Misma estructura, nombres/identifiers distintos (esperado)');
        logger.info('');
    }
    if (vehiclesC.length !== vehiclesD.length) {
        logger.info('  ⚠ Diferencia de cantidad: CMadrid', vehiclesC.length, ', Demo', vehiclesD.length);
        logger.info('');
    }

    // --- Geofences ---
    const geofencesC = await prisma.geofence.findMany({
        where: byOrg(cId),
        select: { id: true, name: true, externalId: true, enabled: true }
    });
    const geofencesD = await prisma.geofence.findMany({
        where: byOrg(dId),
        select: { id: true, name: true, externalId: true, enabled: true }
    });
    const withPostgisC = await prisma.$queryRaw<[{ n: bigint }]>`
        SELECT COUNT(*)::bigint n FROM "Geofence" WHERE "organizationId"::text = ${cId} AND geometry_postgis IS NOT NULL
    `;
    const withPostgisD = await prisma.$queryRaw<[{ n: bigint }]>`
        SELECT COUNT(*)::bigint n FROM "Geofence" WHERE "organizationId"::text = ${dId} AND geometry_postgis IS NOT NULL
    `;
    logger.info('--- GEOCERCAS ---');
    logger.info('CMadrid:', geofencesC.length, '(con geometry_postgis:', Number(withPostgisC[0]?.n ?? 0), ')');
    logger.info('Demo:   ', geofencesD.length, '(con geometry_postgis:', Number(withPostgisD[0]?.n ?? 0), ')');
    logger.info('CMadrid:', geofencesC.map((g) => `${g.name} (${g.externalId ?? '-'})`).join(', '));
    logger.info('Demo:   ', geofencesD.map((g) => `${g.name} (${g.externalId ?? '-'})`).join(', '));
    logger.info('');

    // --- Users ---
    const usersC = await prisma.user.findMany({
        where: byOrg(cId),
        select: { id: true, email: true, name: true, role: true, status: true }
    });
    const usersD = await prisma.user.findMany({
        where: byOrg(dId),
        select: { id: true, email: true, name: true, role: true, status: true }
    });
    logger.info('--- USUARIOS ---');
    logger.info('CMadrid:', usersC.length, '| Demo:', usersD.length);
    logger.info('CMadrid:', usersC.map((u) => `${u.email} (${u.role})`).join(', '));
    logger.info('Demo:   ', usersD.map((u) => `${u.email} (${u.role})`).join(', '));
    logger.info('');

    // --- Zones ---
    const zonesC = await prisma.zone.findMany({ where: byOrg(cId), select: { id: true, name: true, type: true } });
    const zonesD = await prisma.zone.findMany({ where: byOrg(dId), select: { id: true, name: true, type: true } });
    logger.info('--- ZONAS ---');
    logger.info('CMadrid:', zonesC.length, '| Demo:', zonesD.length);
    logger.info('CMadrid:', zonesC.map((z) => z.name).join(', ') || '(ninguna)');
    logger.info('Demo:   ', zonesD.map((z) => z.name).join(', ') || '(ninguna)');
    logger.info('');

    // --- GeofenceRule ---
    const rulesC = await prisma.geofenceRule.findMany({ where: { organizationId: cId }, select: { id: true } });
    const rulesD = await prisma.geofenceRule.findMany({ where: { organizationId: dId }, select: { id: true } });
    logger.info('--- REGLAS GEOCERCA ---');
    logger.info('CMadrid:', rulesC.length, '| Demo:', rulesD.length);
    logger.info('');

    // --- Sessions ---
    const sessionsC = await prisma.session.count({ where: byOrg(cId) });
    const sessionsD = await prisma.session.count({ where: byOrg(dId) });
    logger.info('--- SESIONES (total) ---');
    logger.info('CMadrid:', sessionsC, '| Demo:', sessionsD);
    logger.info('');

    // --- OrganizationConfig ---
    const configC = await prisma.organizationConfig.findUnique({ where: { organizationId: cId } });
    const configD = await prisma.organizationConfig.findUnique({ where: { organizationId: dId } });
    logger.info('--- ORGANIZATION CONFIG ---');
    logger.info('CMadrid:', configC ? 'Sí' : 'No', '| Demo:', configD ? 'Sí' : 'No');
    logger.info('');

    // --- Resumen diferencias ---
    logger.info('========================================');
    logger.info('  RESUMEN DIFERENCIAS');
    logger.info('========================================');
    const diffs: string[] = [];
    if (parksC.length !== parksD.length) diffs.push(`Parques: CMadrid ${parksC.length}, Demo ${parksD.length}`);
    if (vehiclesC.length !== vehiclesD.length) diffs.push(`Vehículos: CMadrid ${vehiclesC.length}, Demo ${vehiclesD.length}`);
    if (geofencesC.length !== geofencesD.length) diffs.push(`Geocercas: CMadrid ${geofencesC.length}, Demo ${geofencesD.length}`);
    if (Number(withPostgisC[0]?.n ?? 0) !== Number(withPostgisD[0]?.n ?? 0))
        diffs.push(`Geocercas con geometry_postgis: CMadrid ${withPostgisC[0]?.n ?? 0}, Demo ${withPostgisD[0]?.n ?? 0}`);
    if (zonesC.length !== zonesD.length) diffs.push(`Zonas: CMadrid ${zonesC.length}, Demo ${zonesD.length}`);
    if (rulesC.length !== rulesD.length) diffs.push(`Reglas geocerca: CMadrid ${rulesC.length}, Demo ${rulesD.length}`);
    if (!configC && configD) diffs.push('Solo Demo tiene OrganizationConfig');
    if (configC && !configD) diffs.push('Solo CMadrid tiene OrganizationConfig');

    if (diffs.length === 0) {
        logger.info('Estructura alineada en conteos (parques, vehículos, geocercas, zonas, reglas).');
    } else {
        diffs.forEach((d) => logger.info(' •', d));
    }
    logger.info('\n--- FIN ---');
}

main()
    .catch((err) => {
        logger.error(err);
        process.exit(1);
    })
    .finally(() => prisma.$disconnect());
