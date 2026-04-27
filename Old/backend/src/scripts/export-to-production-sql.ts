/**
 * Genera SQL con INSERT para exportar datos de local a producción.
 * Orden correcto respetando FKs. Usa ON CONFLICT DO NOTHING para idempotencia.
 *
 * Uso: npm run export:to-production:sql [-- --orgId=xxx] [-- --output=export.sql]
 * Salida por defecto: scripts/export-to-production/export_to_prod_completo.sql
 */

import * as dotenv from 'dotenv';
import * as fs from 'fs';
import path from 'path';

dotenv.config({ path: path.join(__dirname, '../../.env') });

import { PrismaClient } from '@prisma/client';
import { logger } from '../utils/logger';

function parseArgs(): { orgId?: string; output?: string } {
    const args = process.argv.slice(2);
    let orgId: string | undefined;
    let output: string | undefined;
    for (const a of args) {
        if (a.startsWith('--orgId=')) orgId = a.split('=')[1];
        if (a.startsWith('--output=')) output = a.split('=')[1];
    }
    return { orgId, output };
}

function escapeSql(val: unknown): string {
    if (val === null || val === undefined) return 'NULL';
    if (typeof val === 'boolean') return val ? 'true' : 'false';
    if (typeof val === 'number') return String(val);
    if (val instanceof Date) return `'${val.toISOString()}'`;
    if (Array.isArray(val)) {
        if (val.length === 0) return `ARRAY[]::text[]`;
        const parts = val.map((v) => (typeof v === 'string' ? `'${String(v).replace(/'/g, "''")}'` : String(v)));
        return `ARRAY[${parts.join(',')}]`;
    }
    // Prisma Decimal y objetos numéricos: emitir como número, no como string
    if (typeof val === 'object' && val !== null) {
        const n = Number(val);
        if (Number.isFinite(n)) return String(n);
    }
    if (typeof val === 'object') return `'${JSON.stringify(val).replace(/'/g, "''")}'`;
    return `'${String(val).replace(/'/g, "''")}'`;
}

async function main() {
    const { orgId: filterOrgId, output: outputPath } = parseArgs();
    const outFile = outputPath || path.join(__dirname, '../../../scripts/export-to-production/export_to_prod_completo.sql');

    const prisma = new PrismaClient();
    const orgFilter = filterOrgId ? { organizationId: filterOrgId } : {};
    const orgFilterConductores = filterOrgId ? { organization_id: filterOrgId } : {};
    const orgFilterExercises = filterOrgId ? { organization_id: filterOrgId } : {};

    const lines: string[] = [
        '-- Exportación completa local → producción',
        `-- Generado: ${new Date().toISOString()}`,
        '-- Ejecutar en la BD de producción: psql -h HOST -U USER -d dobacksoft -f export_to_prod_completo.sql',
        '',
        'BEGIN;',
        ''
    ];

    try {
        await prisma.$connect();
        logger.info('Conectado a local. Generando SQL...');

        // 1. Organization
        const orgs = filterOrgId
            ? await prisma.organization.findMany({ where: { id: filterOrgId } })
            : await prisma.organization.findMany();
        for (const o of orgs) {
            const cols = ['id', 'name', 'apiKey', 'formacionHabilitada', 'viewMode', 'anonymize', 'createdAt', 'updatedAt'];
            const vals = cols.map((c) => escapeSql((o as Record<string, unknown>)[c]));
            lines.push(`INSERT INTO "Organization" (${cols.map((c) => `"${c}"`).join(', ')}) VALUES (${vals.join(', ')}) ON CONFLICT (id) DO NOTHING;`);
        }
        logger.info(`Organization: ${orgs.length}`);

        // 2. User
        const users = await prisma.user.findMany({ where: filterOrgId ? { organizationId: filterOrgId } : {} });
        for (const u of users) {
            const cols = ['id', 'email', 'name', 'password', 'organizationId', 'createdAt', 'updatedAt', 'role', 'status', 'permissions', 'managedParks', 'viewModeOverride', 'lastLoginAt', 'passwordChangedAt', 'failedLoginAttempts', 'lockedUntil', 'googleId'];
            const vals = cols.map((c) => escapeSql((u as Record<string, unknown>)[c]));
            lines.push(`INSERT INTO "User" (${cols.map((c) => `"${c}"`).join(', ')}) VALUES (${vals.join(', ')}) ON CONFLICT (email) DO NOTHING;`);
        }
        logger.info(`User: ${users.length}`);

        // 3. Park
        const parks = await prisma.park.findMany({ where: orgFilter });
        for (const p of parks) {
            const cols = ['id', 'name', 'identifier', 'geometry', 'organizationId', 'createdAt', 'updatedAt', 'geometry_postgis'];
            const vals = cols.map((c) => escapeSql((p as Record<string, unknown>)[c]));
            lines.push(`INSERT INTO "Park" (${cols.map((c) => `"${c}"`).join(', ')}) VALUES (${vals.join(', ')}) ON CONFLICT (id) DO NOTHING;`);
        }
        logger.info(`Park: ${parks.length}`);

        // 4. Zone
        const zones = await prisma.zone.findMany({ where: orgFilter });
        for (const z of zones) {
            const cols = ['id', 'name', 'type', 'geometry', 'organizationId', 'parkId', 'createdAt', 'updatedAt', 'geometry_postgis'];
            const vals = cols.map((c) => escapeSql((z as Record<string, unknown>)[c]));
            lines.push(`INSERT INTO "Zone" (${cols.map((c) => `"${c}"`).join(', ')}) VALUES (${vals.join(', ')}) ON CONFLICT (id) DO NOTHING;`);
        }
        logger.info(`Zone: ${zones.length}`);

        // 5. Vehicle
        const vehicles = await prisma.vehicle.findMany({ where: orgFilter });
        for (const v of vehicles) {
            const cols = ['id', 'name', 'model', 'licensePlate', 'brand', 'organizationId', 'createdAt', 'updatedAt', 'userId', 'identifier', 'type', 'status', 'parkId', 'active'];
            const vals = cols.map((c) => escapeSql((v as Record<string, unknown>)[c]));
            lines.push(`INSERT INTO "Vehicle" (${cols.map((c) => `"${c}"`).join(', ')}) VALUES (${vals.join(', ')}) ON CONFLICT (identifier) DO NOTHING;`);
        }
        logger.info(`Vehicle: ${vehicles.length}`);

        // 6. TrainingUser
        const trainingUsers = await prisma.trainingUser.findMany({ where: orgFilter });
        for (const tu of trainingUsers) {
            const cols = ['id', 'organizationId', 'role', 'displayName', 'identifier', 'active', 'createdAt', 'defaultVehicleId'];
            const vals = cols.map((c) => escapeSql((tu as Record<string, unknown>)[c]));
            lines.push(`INSERT INTO "TrainingUser" (${cols.map((c) => `"${c}"`).join(', ')}) VALUES (${vals.join(', ')}) ON CONFLICT (id) DO NOTHING;`);
        }
        logger.info(`TrainingUser: ${trainingUsers.length}`);

        // 7. TrainingRfidCard
        const rfidCards = await prisma.trainingRfidCard.findMany({
            where: { TrainingUser: orgFilter }
        });
        for (const r of rfidCards) {
            const cols = ['id', 'uid', 'trainingUserId', 'active', 'assignedAt'];
            const vals = cols.map((c) => escapeSql((r as Record<string, unknown>)[c]));
            lines.push(`INSERT INTO "TrainingRfidCard" (${cols.map((c) => `"${c}"`).join(', ')}) VALUES (${vals.join(', ')}) ON CONFLICT (id) DO NOTHING;`);
        }
        logger.info(`TrainingRfidCard: ${rfidCards.length}`);

        // 8. TrainingRoute
        const routes = await prisma.trainingRoute.findMany({ where: orgFilter });
        for (const r of routes) {
            const cols = ['id', 'organizationId', 'code', 'name', 'description', 'order', 'active', 'createdAt', 'vehicleId', 'routeUrl', 'geometry', 'kmzFileKey'];
            const vals = cols.map((c) => escapeSql((r as Record<string, unknown>)[c]));
            lines.push(`INSERT INTO "TrainingRoute" (${cols.map((c) => `"${c}"`).join(', ')}) VALUES (${vals.join(', ')}) ON CONFLICT (id) DO NOTHING;`);
        }
        logger.info(`TrainingRoute: ${routes.length}`);

        // 9. TrainingKiosk
        const kiosks = await prisma.trainingKiosk.findMany({ where: orgFilter });
        for (const k of kiosks) {
            const cols = ['id', 'kioskCode', 'vehicleId', 'organizationId', 'active', 'lastSeenAt', 'createdAt', 'updatedAt'];
            const vals = cols.map((c) => escapeSql((k as Record<string, unknown>)[c]));
            lines.push(`INSERT INTO "TrainingKiosk" (${cols.map((c) => `"${c}"`).join(', ')}) VALUES (${vals.join(', ')}) ON CONFLICT (id) DO NOTHING;`);
        }
        logger.info(`TrainingKiosk: ${kiosks.length}`);

        // 10. TrainingExamConfig
        const examConfigs = await prisma.trainingExamConfig.findMany({ where: orgFilter });
        for (const e of examConfigs) {
            const cols = ['id', 'organizationId', 'trainingRouteId', 'maxStabilityLeve', 'maxStabilityModerada', 'maxStabilityGrave', 'maxSpeedLeveSeconds', 'maxSpeedModeradaSeconds', 'maxSpeedGraveSeconds', 'createdAt', 'updatedAt'];
            const vals = cols.map((c) => escapeSql((e as Record<string, unknown>)[c]));
            lines.push(`INSERT INTO "TrainingExamConfig" (${cols.map((c) => `"${c}"`).join(', ')}) VALUES (${vals.join(', ')}) ON CONFLICT (id) DO NOTHING;`);
        }
        logger.info(`TrainingExamConfig: ${examConfigs.length}`);

        // 11. case_studies
        const caseStudies = await prisma.case_studies.findMany({ where: filterOrgId ? { organization_id: filterOrgId } : {} });
        for (const cs of caseStudies) {
            const cols = ['id', 'title', 'description', 'type', 'tags', 'score', 'session_id', 'vehicle_id', 'vehicle_name', 'event_count', 'duration', 'distance', 'avg_speed', 'max_speed', 'rotativo_time', 'session_date', 'thumbnail_url', 'is_favorite', 'created_by', 'organization_id', 'created_at', 'updated_at', 'correct_answers'];
            const vals = cols.map((c) => escapeSql((cs as Record<string, unknown>)[c]));
            lines.push(`INSERT INTO case_studies (${cols.join(', ')}) VALUES (${vals.join(', ')}) ON CONFLICT (id) DO NOTHING;`);
        }
        logger.info(`case_studies: ${caseStudies.length}`);

        // 12. conductores
        const conductores = await prisma.conductores.findMany({ where: orgFilterConductores });
        for (const c of conductores) {
            const cols = ['id', 'name', 'email', 'phone', 'dni', 'license_type', 'license_number', 'license_expiry', 'status', 'level', 'notes', 'photo_url', 'organization_id', 'instructor_id', 'created_at', 'updated_at'];
            const vals = cols.map((col) => escapeSql((c as Record<string, unknown>)[col]));
            lines.push(`INSERT INTO conductores (${cols.join(', ')}) VALUES (${vals.join(', ')}) ON CONFLICT (id) DO NOTHING;`);
        }
        logger.info(`conductores: ${conductores.length}`);

        // 13. conductor_badges
        const conductorIds = conductores.map((c) => c.id);
        const badges = conductorIds.length > 0
            ? await prisma.conductor_badges.findMany({ where: { conductor_id: { in: conductorIds } } })
            : [];
        for (const b of badges) {
            const cols = ['id', 'conductor_id', 'badge_code', 'badge_name', 'badge_description', 'badge_icon', 'badge_category', 'earned_at', 'session_id'];
            const vals = cols.map((c) => escapeSql((b as Record<string, unknown>)[c]));
            lines.push(`INSERT INTO conductor_badges (${cols.join(', ')}) VALUES (${vals.join(', ')}) ON CONFLICT (id) DO NOTHING;`);
        }
        logger.info(`conductor_badges: ${badges.length}`);

        // 14. conductor_exercises
        const exercises = await prisma.conductor_exercises.findMany({ where: orgFilterExercises });
        for (const ex of exercises) {
            const cols = ['id', 'case_study_id', 'conductor_id', 'conductor_name', 'identified_events', 'identified_issues', 'status', 'organization_id', 'submitted_at', 'reviewed_at', 'reviewed_by', 'created_at', 'updated_at'];
            const vals = cols.map((c) => escapeSql((ex as Record<string, unknown>)[c]));
            lines.push(`INSERT INTO conductor_exercises (${cols.join(', ')}) VALUES (${vals.join(', ')}) ON CONFLICT (id) DO NOTHING;`);
        }
        logger.info(`conductor_exercises: ${exercises.length}`);

        // 15. conductor_progress
        const progress = conductorIds.length > 0
            ? await prisma.conductor_progress.findMany({ where: { conductor_id: { in: conductorIds } } })
            : [];
        for (const p of progress) {
            const cols = ['id', 'conductor_id', 'total_hours', 'total_km', 'total_sessions', 'total_evaluations', 'average_score', 'best_score', 'worst_score', 'last_score', 'approved_sessions', 'failed_sessions', 'improvement_rate', 'xp_points', 'badges', 'first_session_date', 'last_session_date', 'updated_at'];
            const vals = cols.map((c) => escapeSql((p as Record<string, unknown>)[c]));
            lines.push(`INSERT INTO conductor_progress (${cols.join(', ')}) VALUES (${vals.join(', ')}) ON CONFLICT (id) DO NOTHING;`);
        }
        logger.info(`conductor_progress: ${progress.length}`);

        lines.push('');
        lines.push('COMMIT;');

        fs.mkdirSync(path.dirname(outFile), { recursive: true });
        fs.writeFileSync(outFile, lines.join('\n'), 'utf8');
        logger.info(`✅ SQL generado: ${outFile}`);
    } catch (err) {
        logger.error('Error generando SQL', err);
        process.exit(1);
    } finally {
        await prisma.$disconnect();
    }
}

main();
