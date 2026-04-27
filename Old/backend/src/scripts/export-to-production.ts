// @ts-nocheck
/**
 * Exporta datos desde LOCAL a PRODUCCIÓN.
 * - Usa DATABASE_URL (local/origen) y DATABASE_URL_PROD (producción/destino).
 * - Orden correcto respetando FKs.
 * - Upsert para ser idempotente.
 *
 * Uso: npm run export:to-production [-- --orgId=xxx] [-- --dry-run]
 * Requiere: DATABASE_URL_PROD en backend/.env
 *
 * Tablas exportadas (orden FK):
 * Organization, User, Park, Zone, Vehicle,
 * TrainingUser, TrainingRfidCard, TrainingRoute, TrainingKiosk, TrainingExamConfig,
 * conductores, conductor_badges, conductor_exercises, conductor_progress
 */

import * as dotenv from 'dotenv';
import path from 'path';

dotenv.config({ path: path.join(__dirname, '../../.env') });

import { PrismaClient, Prisma } from '@prisma/client';
import { logger } from '../utils/logger';

function parseArgs(): { orgId?: string; dryRun: boolean } {
    const args = process.argv.slice(2);
    let orgId: string | undefined;
    let dryRun = false;
    for (const a of args) {
        if (a.startsWith('--orgId=')) orgId = a.split('=')[1];
        if (a === '--dry-run') dryRun = true;
    }
    return { orgId, dryRun };
}

async function main() {
    const prodUrl = process.env.DATABASE_URL_PROD;
    if (!prodUrl) {
        logger.error('DATABASE_URL_PROD no configurada. Añádela a backend/.env');
        process.exit(1);
    }

    const { orgId: filterOrgId, dryRun } = parseArgs();
    if (dryRun) logger.info('🔍 Modo DRY-RUN: no se escribirá en producción');

    const localPrisma = new PrismaClient();
    const prodPrisma = new PrismaClient({
        datasources: { db: { url: prodUrl } }
    });

    const orgFilter = filterOrgId ? { organizationId: filterOrgId } : {};
    const orgFilterConductores = filterOrgId ? { organization_id: filterOrgId } : {};
    const orgFilterExercises = filterOrgId ? { organization_id: filterOrgId } : {};

    try {
        await localPrisma.$connect();
        await prodPrisma.$connect();
        logger.info('Conectado a local (origen) y producción (destino)');
        if (filterOrgId) logger.info(`Filtro organización: ${filterOrgId}`);

        let totalExported = 0;

        // 1. Organization (solo las que tienen datos de training/conductores si hay filtro)
        const orgs = filterOrgId
            ? await localPrisma.organization.findMany({ where: { id: filterOrgId } })
            : await localPrisma.organization.findMany();
        for (const o of orgs) {
            if (dryRun) {
                logger.info(`[DRY] Organization: ${o.id} - ${o.name}`);
                totalExported++;
                continue;
            }
            try {
                await prodPrisma.organization.upsert({
                    where: { id: o.id },
                    create: o,
                    update: { name: o.name, formacionHabilitada: o.formacionHabilitada, viewMode: o.viewMode, anonymize: o.anonymize, updatedAt: o.updatedAt }
                });
                totalExported++;
            } catch (e: unknown) {
                const err = e as { code?: string; message?: string };
                if (err.code !== 'P2002') logger.warn(`Organization ${o.id}:`, err.message);
            }
        }
        logger.info(`Organization: ${orgs.length} exportadas`);

        // 2. User (de las orgs exportadas)
        const userIds = new Set(orgs.map((o) => o.id));
        const users = await localPrisma.user.findMany({
            where: filterOrgId ? { organizationId: filterOrgId } : {}
        });
        for (const u of users) {
            if (dryRun) {
                totalExported++;
                continue;
            }
            try {
                await prodPrisma.user.upsert({
                    where: { id: u.id },
                    create: u,
                    update: {}
                });
                totalExported++;
            } catch (e: unknown) {
                const err = e as { code?: string; message?: string };
                if (err.code !== 'P2002') logger.warn(`User ${u.id}:`, err.message);
            }
        }
        logger.info(`User: ${users.length} exportados`);

        // 3. Park
        const parks = await localPrisma.park.findMany({ where: orgFilter });
        for (const p of parks) {
            if (!dryRun) {
                try {
                    await prodPrisma.park.upsert({
                        where: { id: p.id },
                        create: p,
                        update: {}
                    });
                    totalExported++;
                } catch (e: unknown) {
                    const err = e as { code?: string; message?: string };
                    if (err.code !== 'P2002') logger.warn(`Park ${p.id}:`, err.message);
                }
            } else totalExported++;
        }
        logger.info(`Park: ${parks.length} exportados`);

        // 4. Zone
        const zones = await localPrisma.zone.findMany({ where: orgFilter });
        for (const z of zones) {
            if (!dryRun) {
                try {
                    await prodPrisma.zone.upsert({
                        where: { id: z.id },
                        create: z,
                        update: {}
                    });
                    totalExported++;
                } catch (e: unknown) {
                    const err = e as { code?: string; message?: string };
                    if (err.code !== 'P2002') logger.warn(`Zone ${z.id}:`, err.message);
                }
            } else totalExported++;
        }
        logger.info(`Zone: ${zones.length} exportados`);

        // 5. Vehicle
        const vehicles = await localPrisma.vehicle.findMany({ where: orgFilter });
        for (const v of vehicles) {
            if (!dryRun) {
                try {
                    await prodPrisma.vehicle.upsert({
                        where: { id: v.id },
                        create: v,
                        update: {}
                    });
                    totalExported++;
                } catch (e: unknown) {
                    const err = e as { code?: string; message?: string };
                    if (err.code !== 'P2002') logger.warn(`Vehicle ${v.id}:`, err.message);
                }
            } else totalExported++;
        }
        logger.info(`Vehicle: ${vehicles.length} exportados`);

        // 6. TrainingUser
        const trainingUsers = await localPrisma.trainingUser.findMany({ where: orgFilter, include: { TrainingRfidCard: true } });
        for (const tu of trainingUsers) {
            if (!dryRun) {
                try {
                    const { TrainingRfidCard, ...data } = tu;
                    await prodPrisma.trainingUser.upsert({
                        where: { id: tu.id },
                        create: data,
                        update: {}
                    });
                    totalExported++;
                } catch (e: unknown) {
                    const err = e as { code?: string; message?: string };
                    if (err.code !== 'P2002') logger.warn(`TrainingUser ${tu.id}:`, err.message);
                }
            } else totalExported++;
        }
        logger.info(`TrainingUser: ${trainingUsers.length} exportados`);

        // 7. TrainingRfidCard
        const rfidCards = await localPrisma.trainingRfidCard.findMany({
            where: { TrainingUser: orgFilter }
        });
        for (const r of rfidCards) {
            if (!dryRun) {
                try {
                    await prodPrisma.trainingRfidCard.upsert({
                        where: { id: r.id },
                        create: r,
                        update: {}
                    });
                    totalExported++;
                } catch (e: unknown) {
                    const err = e as { code?: string; message?: string };
                    if (err.code !== 'P2002') logger.warn(`TrainingRfidCard ${r.id}:`, err.message);
                }
            } else totalExported++;
        }
        logger.info(`TrainingRfidCard: ${rfidCards.length} exportados`);

        // 8. TrainingRoute
        const routes = await localPrisma.trainingRoute.findMany({ where: orgFilter });
        for (const r of routes) {
            if (!dryRun) {
                try {
                    await prodPrisma.trainingRoute.upsert({
                        where: { id: r.id },
                        create: r,
                        update: {}
                    });
                    totalExported++;
                } catch (e: unknown) {
                    const err = e as { code?: string; message?: string };
                    if (err.code !== 'P2002') logger.warn(`TrainingRoute ${r.id}:`, err.message);
                }
            } else totalExported++;
        }
        logger.info(`TrainingRoute: ${routes.length} exportados`);

        // 9. TrainingKiosk
        const kiosks = await localPrisma.trainingKiosk.findMany({ where: orgFilter });
        for (const k of kiosks) {
            if (!dryRun) {
                try {
                    await prodPrisma.trainingKiosk.upsert({
                        where: { id: k.id },
                        create: k,
                        update: {}
                    });
                    totalExported++;
                } catch (e: unknown) {
                    const err = e as { code?: string; message?: string };
                    if (err.code !== 'P2002') logger.warn(`TrainingKiosk ${k.id}:`, err.message);
                }
            } else totalExported++;
        }
        logger.info(`TrainingKiosk: ${kiosks.length} exportados`);

        // 10. TrainingExamConfig
        const examConfigs = await localPrisma.trainingExamConfig.findMany({ where: orgFilter });
        for (const e of examConfigs) {
            if (!dryRun) {
                try {
                    await prodPrisma.trainingExamConfig.upsert({
                        where: { id: e.id },
                        create: e,
                        update: {}
                    });
                    totalExported++;
                } catch (err: unknown) {
                    const prismaErr = err as { code?: string; message?: string };
                    if (prismaErr.code !== 'P2002') logger.warn(`TrainingExamConfig ${e.id}:`, prismaErr.message);
                }
            } else totalExported++;
        }
        logger.info(`TrainingExamConfig: ${examConfigs.length} exportados`);

        // 11. case_studies (requerido para conductor_exercises)
        const caseStudiesFilter = filterOrgId ? { organization_id: filterOrgId } : {};
        const caseStudies = await localPrisma.case_studies.findMany({ where: caseStudiesFilter });
        for (const cs of caseStudies) {
            if (!dryRun) {
                try {
                    await prodPrisma.case_studies.upsert({
                        where: { id: cs.id },
                        create: cs,
                        update: {}
                    });
                    totalExported++;
                } catch (e: unknown) {
                    const err = e as { code?: string; message?: string };
                    if (err.code === 'P2003') {
                        logger.warn(`case_studies ${cs.id}: FK session/vehicle inexistente en prod, omitiendo`);
                    } else if (err.code !== 'P2002') logger.warn(`case_studies ${cs.id}:`, err.message);
                }
            } else totalExported++;
        }
        logger.info(`case_studies: ${caseStudies.length} exportados`);

        // 12. conductores
        const conductores = await localPrisma.conductores.findMany({ where: orgFilterConductores });
        for (const c of conductores) {
            if (!dryRun) {
                try {
                    await prodPrisma.conductores.upsert({
                        where: { id: c.id },
                        create: c,
                        update: {}
                    });
                    totalExported++;
                } catch (e: unknown) {
                    const err = e as { code?: string; message?: string };
                    if (err.code !== 'P2002') logger.warn(`conductores ${c.id}:`, err.message);
                }
            } else totalExported++;
        }
        logger.info(`conductores: ${conductores.length} exportados`);

        // 13. conductor_badges
        const conductorIds = conductores.map((c) => c.id);
        const badges = conductorIds.length > 0
            ? await localPrisma.conductor_badges.findMany({ where: { conductor_id: { in: conductorIds } } })
            : [];
        for (const b of badges) {
            if (!dryRun) {
                try {
                    await prodPrisma.conductor_badges.upsert({
                        where: { id: b.id },
                        create: b,
                        update: {}
                    });
                    totalExported++;
                } catch (e: unknown) {
                    const err = e as { code?: string; message?: string };
                    if (err.code !== 'P2002') logger.warn(`conductor_badges ${b.id}:`, err.message);
                }
            } else totalExported++;
        }
        logger.info(`conductor_badges: ${badges.length} exportados`);

        // 14. conductor_exercises
        const exercises = await localPrisma.conductor_exercises.findMany({ where: orgFilterExercises });
        for (const ex of exercises) {
            if (!dryRun) {
                try {
                    await prodPrisma.conductor_exercises.upsert({
                        where: { id: ex.id },
                        create: ex,
                        update: {}
                    });
                    totalExported++;
                } catch (e: unknown) {
                    const err = e as { code?: string; message?: string };
                    if (err.code !== 'P2002') logger.warn(`conductor_exercises ${ex.id}:`, err.message);
                }
            } else totalExported++;
        }
        logger.info(`conductor_exercises: ${exercises.length} exportados`);

        // 15. conductor_progress
        const progress = conductorIds.length > 0
            ? await localPrisma.conductor_progress.findMany({ where: { conductor_id: { in: conductorIds } } })
            : [];
        for (const p of progress) {
            if (!dryRun) {
                try {
                    await prodPrisma.conductor_progress.upsert({
                        where: { id: p.id },
                        create: p,
                        update: {}
                    });
                    totalExported++;
                } catch (e: unknown) {
                    const err = e as { code?: string; message?: string };
                    if (err.code !== 'P2002') logger.warn(`conductor_progress ${p.id}:`, err.message);
                }
            } else totalExported++;
        }
        logger.info(`conductor_progress: ${progress.length} exportados`);

        logger.info(dryRun ? `[DRY-RUN] Total registros a exportar: ${totalExported}` : `✅ Exportación completada. Total: ${totalExported} registros`);
    } catch (err) {
        logger.error('Error en exportación', err);
        process.exit(1);
    } finally {
        await localPrisma.$disconnect();
        await prodPrisma.$disconnect();
    }
}

main();
