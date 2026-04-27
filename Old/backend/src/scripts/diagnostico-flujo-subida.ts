/**
 * 🔍 DIAGNÓSTICO DEL FLUJO DE SUBIDA
 *
 * Verifica que todas las tablas y datos necesarios existan tras una migración de BD.
 * Ejecutar: npx tsx src/scripts/diagnostico-flujo-subida.ts [organizationId]
 */

import { prisma } from '../lib/prisma';
import { createLogger } from '../utils/logger';

const logger = createLogger('DiagnosticoFlujoSubida');

async function diagnostico(organizationId?: string) {
    logger.info('\n🔍 DIAGNÓSTICO DEL FLUJO DE SUBIDA');
    logger.info('='.repeat(70));

    const problemas: string[] = [];
    const advertencias: string[] = [];

    try {
        // 1. Verificar que las tablas críticas existan
        const tablasCriticas = [
            'Session',
            'GpsMeasurement',
            'RotativoMeasurement',
            'StabilityMeasurement',
            'operational_state_segments',
            'stability_events',
            'Geofence',
            'Organization',
            'Vehicle'
        ];

        logger.info('\n📋 1. VERIFICACIÓN DE TABLAS');
        for (const tabla of tablasCriticas) {
            try {
                const result = await prisma.$queryRawUnsafe<Array<{ count: bigint }>>(
                    `SELECT COUNT(*)::bigint as count FROM "${tabla}" LIMIT 1`
                );
                logger.info(`   ✅ ${tabla}: existe`);
            } catch (e: unknown) {
                const err = e as Record<string, unknown>;
                if (err?.code === '42P01') {
                    problemas.push(`Tabla "${tabla}" NO EXISTE`);
                    logger.error(`   ❌ ${tabla}: NO EXISTE`);
                } else {
                    advertencias.push(`${tabla}: ${err?.message}`);
                    logger.warn(`   ⚠️ ${tabla}: ${(e as Error)?.message}`);
                }
            }
        }

        // 2. Organizaciones
        logger.info('\n📋 2. ORGANIZACIONES');
        const orgs = await prisma.organization.findMany({
            select: { id: true, name: true }
        });
        logger.info(`   Total organizaciones: ${orgs.length}`);
        orgs.forEach(o => logger.info(`   - ${o.id}: ${o.name}`));

        const orgId = organizationId || orgs[0]?.id;
        if (!orgId) {
            problemas.push('No hay organizaciones en la BD');
        } else {
            logger.info(`\n   Usando organización: ${orgId}`);
        }

        // 3. Geocercas (CRÍTICO para clave 1)
        logger.info('\n📋 3. GEOCERCAS (necesarias para clave 1 - en parque)');
        if (orgId) {
            const geofences = await prisma.geofence.findMany({
                where: { organizationId: orgId, enabled: true },
                select: { id: true, name: true, tag: true, geometry: true }
            });
            logger.info(`   Geocercas para org ${orgId}: ${geofences.length}`);
            const parques = geofences.filter(g => {
                const t = (g.tag ?? '').trim().toUpperCase();
                return t === 'PARQUE' || t.startsWith('PARQUE');
            });
            logger.info(`   Geocercas con tag PARQUE/parque: ${parques.length}`);
            if (parques.length === 0) {
                problemas.push('No hay geocercas con tag PARQUE. La clave 1 (en parque) nunca se detectará.');
                advertencias.push('Importar geocercas con POST /api/geofences/import-radar o crear en Administración');
            }
            parques.forEach(p => logger.info(`   - ${p.name} (tag: ${p.tag})`));

            // Parques (tabla Park - fallback)
            const parks = await prisma.park.findMany({
                where: { organizationId: orgId },
                select: { id: true, name: true, geometry: true }
            });
            logger.info(`   Parques (tabla Park): ${parks.length}`);
        }

        // 4. Sesiones y datos asociados
        logger.info('\n📋 4. SESIONES Y DATOS');
        if (orgId) {
            const sessions = await prisma.session.findMany({
                where: { organizationId: orgId },
                select: { id: true, startTime: true, organizationId: true },
                take: 5,
                orderBy: { startTime: 'desc' }
            });

            const totalSessions = await prisma.session.count({
                where: { organizationId: orgId }
            });
            logger.info(`   Total sesiones: ${totalSessions}`);

            const sessionsSinOrg = await prisma.$queryRaw<Array<{ count: bigint }>>`
                SELECT COUNT(*)::bigint as count FROM "Session" WHERE "organizationId" IS NULL
            `.then(r => Number(r[0]?.count || 0));
            if (sessionsSinOrg > 0) {
                advertencias.push(`${sessionsSinOrg} sesiones tienen organizationId NULL`);
                logger.warn(`   ⚠️ Sesiones sin organizationId: ${sessionsSinOrg}`);
            }

            if (sessions.length > 0) {
                const sampleSession = sessions[0];
                const [gpsCount, rotCount, stabCount, segCount] = await Promise.all([
                    prisma.gpsMeasurement.count({ where: { sessionId: sampleSession.id } }),
                    prisma.rotativoMeasurement.count({ where: { sessionId: sampleSession.id } }),
                    prisma.stabilityMeasurement.count({ where: { sessionId: sampleSession.id } }),
                    prisma.$queryRaw<Array<{ count: bigint }>>`
                        SELECT COUNT(*)::bigint as count FROM operational_state_segments WHERE "sessionId" = ${sampleSession.id}
                    `.then(r => Number(r[0]?.count || 0))
                ]);

                logger.info(`   Sesión muestra ${sampleSession.id.substring(0, 8)}...:`);
                logger.info(`     - GPS: ${gpsCount} | Rotativo: ${rotCount} | Estabilidad: ${stabCount} | Segmentos: ${segCount}`);

                if (gpsCount === 0) {
                    problemas.push('Sesiones sin datos GPS - no se pueden generar segmentos');
                }
                if (stabCount === 0) {
                    advertencias.push('Sesiones sin StabilityMeasurement - no se detectarán eventos de estabilidad');
                }
            }
        }

        // 5. Resumen
        logger.info('\n' + '='.repeat(70));
        logger.info('📊 RESUMEN');
        if (problemas.length > 0) {
            logger.error('\n❌ PROBLEMAS CRÍTICOS:');
            problemas.forEach(p => logger.error(`   - ${p}`));
        }
        if (advertencias.length > 0) {
            logger.warn('\n⚠️ ADVERTENCIAS:');
            advertencias.forEach(a => logger.warn(`   - ${a}`));
        }
        if (problemas.length === 0 && advertencias.length === 0) {
            logger.info('\n✅ No se detectaron problemas. El flujo debería funcionar.');
        }

        logger.info('\n' + '='.repeat(70));
    } catch (error: unknown) {
        logger.error('Error en diagnóstico:', error);
        throw error;
    } finally {
        await prisma.$disconnect();
    }
}

const orgId = process.argv[2];
diagnostico(orgId)
    .then(() => process.exit(0))
    .catch(() => process.exit(1));
