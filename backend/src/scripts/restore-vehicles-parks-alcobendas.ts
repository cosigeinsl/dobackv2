/**
 * Restaura parques y vehículos de Alcobendas y Las Rozas para CMadrid, Demo y Formación.
 * Ejecutar desde backend: npm run restore-vehicles-parks
 *
 * 1. Borra todos los vehículos y sesiones de CMadrid, Demo y Formación
 * 2. Crea parques (Alcobendas, Las Rozas) para cada org
 * 3. CMadrid: 7 vehículos con nombres reales (11.11, 41.11, etc.)
 * 4. Demo y Formación: copias con nombres demo22-demo28
 */

import { PrismaClient } from '@prisma/client';
import { logger } from '../utils/logger';

const prisma = new PrismaClient();

function log(msg: string) {
  logger.info(msg);
}

// Datos reales CMadrid (p001=Las Rozas, p002=Alcobendas)
const CMADRID_VEHICLES = [
  { identifier: 'DOBACK024', name: '11.11', model: 'BRP Alcobendas', licensePlate: '0696MXZ', parkKey: 'ALCOBENDAS' },
  { identifier: 'DOBACK026', name: 'TEST', model: 'TEST PARQUE', licensePlate: 'Matricula', parkKey: 'LAS_ROZAS' },
  { identifier: 'DOBACK028', name: '41.11', model: 'BRP Rozas', licensePlate: '7343JST', parkKey: 'LAS_ROZAS' },
  { identifier: 'DOBACK027', name: '11.30', model: 'Escala Alcobendas', licensePlate: '5925MMH', parkKey: 'ALCOBENDAS' },
  { identifier: 'DOBACK022', name: '41.30', model: 'Escala Rozas', licensePlate: '4780KWM', parkKey: 'LAS_ROZAS' },
  { identifier: 'DOBACK023', name: '41.21', model: 'Forestal Rozas', licensePlate: '3377JNJ', parkKey: 'LAS_ROZAS' },
  { identifier: 'DOBACK025', name: '11.21', model: 'Forestal Alcobendas', licensePlate: '8093GPB', parkKey: 'ALCOBENDAS' }
];

const PARKS_BY_KEY: Record<string, { name: string; identifier: string; lng: number; lat: number }> = {
  ALCOBENDAS: { name: 'Alcobendas', identifier: 'ALCOBENDAS', lng: -3.618328905581324, lat: 40.53553949812811 },
  LAS_ROZAS: { name: 'Las Rozas', identifier: 'LAS_ROZAS', lng: -3.8738, lat: 40.4919 }
};

const ORG_PARK_PREFIX: Record<string, string> = {
  CMadrid: '',
  Demo: 'DEMO_',
  Formación: 'FORMACION_'
};

async function deleteOrgVehiclesAndSessions(orgId: string) {
  const sessionIds = (await prisma.session.findMany({
    where: { organizationId: orgId },
    select: { id: true }
  })).map((s) => s.id);

  if (sessionIds.length > 0) {
    await prisma.stability_events.deleteMany({ where: { session_id: { in: sessionIds } } });
    await prisma.speedViolation.deleteMany({ where: { sessionId: { in: sessionIds } } });
    await prisma.operationalKey.deleteMany({ where: { sessionId: { in: sessionIds } } }).catch(() => {});
    await prisma.dataQualityMetrics.deleteMany({ where: { sessionId: { in: sessionIds } } }).catch(() => {});
    await prisma.operationalStateSegment.deleteMany({ where: { sessionId: { in: sessionIds } } });
    await prisma.gpsMeasurement.deleteMany({ where: { sessionId: { in: sessionIds } } });
    await prisma.canMeasurement.deleteMany({ where: { sessionId: { in: sessionIds } } });
    await prisma.rotativoMeasurement.deleteMany({ where: { sessionId: { in: sessionIds } } });
    await prisma.stabilityMeasurement.deleteMany({ where: { sessionId: { in: sessionIds } } });
    const ejecIds = (await prisma.ejecucionEvento.findMany({
      where: { sessionId: { in: sessionIds } },
      select: { id: true }
    })).map((e) => e.id);
    if (ejecIds.length > 0) {
      await prisma.accionDisparada.deleteMany({ where: { ejecucionId: { in: ejecIds } } });
    }
    await prisma.ejecucionEvento.deleteMany({ where: { sessionId: { in: sessionIds } } });
    await prisma.evidence.deleteMany({ where: { sessionId: { in: sessionIds } } });
    await prisma.sessionProcessingReport.deleteMany({ where: { sessionId: { in: sessionIds } } });
    await prisma.sessionUploadLog.deleteMany({ where: { sessionId: { in: sessionIds } } });
    await prisma.auditLog.deleteMany({ where: { sessionId: { in: sessionIds } } });
    await prisma.sugerenciaIA.deleteMany({ where: { sessionId: { in: sessionIds } } });
    await prisma.informeGenerado.deleteMany({ where: { sessionId: { in: sessionIds } } });
    await prisma.archivoSubido.deleteMany({ where: { sessionId: { in: sessionIds } } });
    await prisma.case_studies.deleteMany({ where: { session_id: { in: sessionIds } } });
    await prisma.evaluations.deleteMany({ where: { session_id: { in: sessionIds } } });
    await prisma.processing_log.deleteMany({ where: { session_id: { in: sessionIds } } });
    await prisma.geofenceEvent.deleteMany({ where: { organizationId: orgId } });
  }

  await prisma.session.deleteMany({ where: { organizationId: orgId } });

  const vehicleIds = (await prisma.vehicle.findMany({
    where: { organizationId: orgId },
    select: { id: true }
  })).map((v) => v.id);

  if (vehicleIds.length > 0) {
    await prisma.advancedVehicleKPI.deleteMany({ where: { vehicleId: { in: vehicleIds } } });
    await prisma.vehicleKPI.deleteMany({ where: { vehicleId: { in: vehicleIds } } });
    await prisma.daily_kpi.deleteMany({ where: { vehicleId: { in: vehicleIds } } });
    await prisma.vehicleConfiguration.deleteMany({ where: { vehicleId: { in: vehicleIds } } });
    await prisma.eventVehicle.deleteMany({ where: { vehicleId: { in: vehicleIds } } });
    await prisma.gestorDeEventoVehicle.deleteMany({ where: { vehicleId: { in: vehicleIds } } });
    await prisma.realtimePosition.deleteMany({ where: { vehicleId: { in: vehicleIds } } });
    await prisma.maintenanceRecord.deleteMany({ where: { vehicleId: { in: vehicleIds } } });
    await prisma.ingestionJob.deleteMany({ where: { organizationId: orgId } });
    await prisma.fileState.deleteMany({ where: { organizationId: orgId } });
    await prisma.processingEvent.deleteMany({ where: { organizationId: orgId } });
    await prisma.dailyProcessingReport.deleteMany({ where: { organizationId: orgId } });
    await prisma.missingFileAlert.deleteMany({ where: { organizationId: orgId } });
  }

  await prisma.vehicle.deleteMany({ where: { organizationId: orgId } });

  await prisma.parkKPI.deleteMany({ where: { Park: { organizationId: orgId } } });
  await prisma.park.deleteMany({ where: { organizationId: orgId } });
}

async function ensureParks(
  org: { id: string; name: string },
  prefix: string
): Promise<Map<string, string>> {
  const parkMap = new Map<string, string>();

  for (const [key, p] of Object.entries(PARKS_BY_KEY)) {
    const identifier = prefix ? `${prefix}${p.identifier}` : p.identifier;
    try {
      await prisma.$executeRaw`
        INSERT INTO "Park" (id, name, identifier, "organizationId", "createdAt", "updatedAt", geometry_postgis)
        VALUES (gen_random_uuid(), ${p.name}, ${identifier}, ${org.id}, NOW(), NOW(), ST_SetSRID(ST_MakePoint(${p.lng}, ${p.lat}), 4326))
        ON CONFLICT ("identifier") DO UPDATE SET
          name = EXCLUDED.name,
          "organizationId" = EXCLUDED."organizationId",
          geometry_postgis = EXCLUDED.geometry_postgis,
          "updatedAt" = NOW()
      `;
    } catch (err: unknown) {
      log(`  ⚠️ Parque ${identifier}: ${(err as Error)?.message}`);
    }
    const park = await prisma.park.findUnique({ where: { identifier }, select: { id: true } });
    if (park) {
      parkMap.set(key, park.id);
      log(`  🏢 Parque: ${p.name} (${identifier})`);
    }
  }
  return parkMap;
}

async function createVehicles(
  org: { id: string; name: string },
  parkMap: Map<string, string>,
  orgKey: 'CMadrid' | 'Demo' | 'Formación'
) {
  const num = (s: string) => s.replace('DOBACK', '');
  for (const v of CMADRID_VEHICLES) {
    const parkId = parkMap.get(v.parkKey) ?? null;
    const isDemo = orgKey !== 'CMadrid';
    const displayName = isDemo ? `demo${num(v.identifier)}` : v.name;
    const identifier = orgKey === 'CMadrid' ? v.identifier : orgKey === 'Demo' ? `demo${num(v.identifier)}` : `formacion${num(v.identifier)}`;
    const licensePlate = orgKey === 'CMadrid' ? v.licensePlate : orgKey === 'Demo' ? `DEM-${num(v.identifier)}` : `F-${num(v.identifier)}`;

    const data = {
      name: displayName,
      licensePlate,
      organizationId: org.id,
      parkId,
      model: v.model,
      type: 'TRUCK' as const,
      status: 'ACTIVE' as const,
      brand: v.identifier,
      updatedAt: new Date()
    };

    try {
      await prisma.vehicle.upsert({
        where: { identifier },
        update: data,
        create: { identifier, ...data }
      });
      log(`  🚗 Vehículo: ${displayName} (${identifier})`);
    } catch (err: unknown) {
      const byPlate = await prisma.vehicle.findUnique({ where: { licensePlate } });
      if (byPlate) {
        await prisma.vehicle.update({ where: { id: byPlate.id }, data: { ...data, identifier } });
        log(`  🚗 Vehículo actualizado: ${displayName} (${identifier})`);
      } else {
        log(`  ⚠️ Vehículo ${identifier}: ${(err as Error)?.message}`);
      }
    }
  }
}

async function main() {
  log('🔄 Iniciando restauración de parques y vehículos (CMadrid + Demo + Formación)');

  // FUSE: abortar si BD está vacía
  const [orgCount, sessionCount] = await Promise.all([
    prisma.organization.count(),
    prisma.session.count()
  ]);
  log(`📊 Recuento: ${orgCount} organizaciones, ${sessionCount} sesiones`);
  if (orgCount === 0) {
    log('❌ FUSE: Abortando. No hay organizaciones.');
    process.exit(1);
  }

  const orgCmadrid = await prisma.organization.findFirst({
    where: { OR: [{ apiKey: 'demo-key' }, { name: { in: ['CMadrid', 'Bomberos Madrid'] } }] },
    select: { id: true, name: true }
  });

  const orgDemo = await prisma.organization.findFirst({
    where: { OR: [{ apiKey: 'demo-org-key' }, { name: { equals: 'Demo', mode: 'insensitive' } }] },
    select: { id: true, name: true }
  });

  const orgFormacion = await prisma.organization.findFirst({
    where: { OR: [{ apiKey: 'formacion-key' }, { name: { equals: 'Formación', mode: 'insensitive' } }] },
    select: { id: true, name: true }
  });

  if (!orgCmadrid) {
    log('❌ No se encontró organización CMadrid. Ejecuta primero: npm run prisma:seed');
    process.exit(1);
  }

  const orgs = [
    { org: orgCmadrid, name: 'CMadrid' },
    ...(orgDemo ? [{ org: orgDemo, name: 'Demo' }] : []),
    ...(orgFormacion ? [{ org: orgFormacion, name: 'Formación' }] : [])
  ];

  for (const { org, name } of orgs) {
    log('');
    const sessionsToDelete = await prisma.session.count({ where: { organizationId: org.id } });
    const vehiclesToDelete = await prisma.vehicle.count({ where: { organizationId: org.id } });
    log(`🗑️ Borrando vehículos y sesiones de ${name}... (${sessionsToDelete} sesiones, ${vehiclesToDelete} vehículos)`);
    await deleteOrgVehiclesAndSessions(org.id);
  }

  for (const { org, name } of orgs) {
    log('');
    log(`📦 ${name}`);
    log(`✅ Organización: ${org.name} (${org.id})`);
    const prefix = ORG_PARK_PREFIX[name] ?? '';
    const parkMap = await ensureParks(org, prefix);
    await createVehicles(org, parkMap, name as 'CMadrid' | 'Demo' | 'Formación');
  }

  log('');
  log('✅ Restauración completada. CMadrid: 7 vehículos (11.11, 41.11, etc.). Demo y Formación: demo22-demo28.');
}

main()
  .catch((err) => {
    logger.error('Error en restauración:', err);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
