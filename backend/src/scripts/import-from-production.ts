// @ts-nocheck
/**
 * Importa datos desde producción a local.
 * - Usa DATABASE_URL (local) y DATABASE_URL_PROD (producción).
 * - createMany con skipDuplicates para mediciones (mucho más rápido que upsert uno a uno).
 * - Importa Organization, Vehicle, User primero para evitar FK en Session.
 *
 * Uso: npm run import:from-production
 * Requiere: DATABASE_URL_PROD en .env
 *
 * @see scripts/import-from-production/README.md
 */

import * as dotenv from 'dotenv';
import path from 'path';

dotenv.config({ path: path.join(__dirname, '../../.env') });

import { PrismaClient } from '@prisma/client';
import { logger } from '../utils/logger';

const CREATE_MANY_BATCH = 5000; // createMany óptimo por lote
const FETCH_BATCH = 50000; // cuántos leer de prod por iteración

async function main() {
    const prodUrl = process.env.DATABASE_URL_PROD;
    if (!prodUrl) {
        logger.error('DATABASE_URL_PROD no configurada. Añádela a backend/.env');
        process.exit(1);
    }

    const localPrisma = new PrismaClient();
    const prodPrisma = new PrismaClient({
        datasources: { db: { url: prodUrl } }
    });

    try {
        await localPrisma.$connect();
        await prodPrisma.$connect();
        logger.info('Conectado a local y producción');

        // 0. Obtener IDs únicos de org/vehicle/user que usan las sesiones
        const prodSessions = await prodPrisma.session.findMany({
            select: { organizationId: true, vehicleId: true, userId: true }
        });
        const orgIds = [...new Set(prodSessions.map((s) => s.organizationId))];
        const vehicleIds = [...new Set(prodSessions.map((s) => s.vehicleId))];
        const userIds = [...new Set(prodSessions.map((s) => s.userId))];

        // 1. Organization (createMany skipDuplicates) - si ya existen en local, se omiten
        try {
            const orgs = await prodPrisma.organization.findMany({
                where: { id: { in: orgIds } }
            });
            if (orgs.length > 0) {
                const orgData = orgs.map((o) => ({
                    id: o.id,
                    name: o.name,
                    apiKey: o.apiKey,
                    formacionHabilitada: o.formacionHabilitada ?? false,
                    viewMode: o.viewMode ?? 'STANDARD',
                    anonymize: o.anonymize ?? false,
                    createdAt: o.createdAt,
                    updatedAt: o.updatedAt
                }));
                for (let i = 0; i < orgData.length; i += CREATE_MANY_BATCH) {
                    const chunk = orgData.slice(i, i + CREATE_MANY_BATCH);
                    const r = await localPrisma.organization.createMany({ data: chunk, skipDuplicates: true });
                    if (r.count > 0) logger.info(`Organization: +${r.count}`);
                }
            }
        } catch (e: any) {
            logger.warn(`Organization: ${e.message} (puede que ya existan)`);
        }

        // 2. Vehicle (createMany skipDuplicates)
        try {
            const vehicles = await prodPrisma.vehicle.findMany({
                where: { id: { in: vehicleIds } }
            });
            if (vehicles.length > 0) {
                const vehicleData = vehicles.map((v) => ({
                    id: v.id,
                    name: v.name,
                    model: v.model,
                    licensePlate: v.licensePlate,
                    brand: v.brand,
                    organizationId: v.organizationId,
                    createdAt: v.createdAt,
                    updatedAt: v.updatedAt,
                    userId: v.userId,
                    identifier: v.identifier,
                    type: v.type,
                    status: v.status ?? 'ACTIVE',
                    parkId: v.parkId,
                    active: v.active ?? true
                }));
                for (let i = 0; i < vehicleData.length; i += CREATE_MANY_BATCH) {
                    const chunk = vehicleData.slice(i, i + CREATE_MANY_BATCH);
                    const r = await localPrisma.vehicle.createMany({ data: chunk, skipDuplicates: true });
                    if (r.count > 0) logger.info(`Vehicle: +${r.count}`);
                }
            }
        } catch (e: any) {
            logger.warn(`Vehicle: ${e.message} (puede que ya existan)`);
        }

        // 3. User (createMany skipDuplicates)
        try {
            const users = await prodPrisma.user.findMany({
                where: { id: { in: userIds } }
            });
            if (users.length > 0) {
                const userData = users.map((u) => ({
                    id: u.id,
                    email: u.email,
                    name: u.name,
                    password: u.password,
                    organizationId: u.organizationId,
                    createdAt: u.createdAt,
                    updatedAt: u.updatedAt,
                    role: u.role ?? 'VIEWER',
                    status: u.status ?? 'ACTIVE',
                    permissions: u.permissions ?? [],
                    managedParks: u.managedParks ?? [],
                    viewModeOverride: u.viewModeOverride,
                    lastLoginAt: u.lastLoginAt,
                    passwordChangedAt: u.passwordChangedAt,
                    failedLoginAttempts: u.failedLoginAttempts ?? 0,
                    lockedUntil: u.lockedUntil,
                    googleId: u.googleId
                }));
                for (let i = 0; i < userData.length; i += CREATE_MANY_BATCH) {
                    const chunk = userData.slice(i, i + CREATE_MANY_BATCH);
                    const r = await localPrisma.user.createMany({ data: chunk, skipDuplicates: true });
                    if (r.count > 0) logger.info(`User: +${r.count}`);
                }
            }
        } catch (e: any) {
            logger.warn(`User: ${e.message} (puede que ya existan)`);
        }

        // 4. Session (upsert uno a uno por posibles diferencias de schema)
        const sessionsFull = await prodPrisma.session.findMany({
            select: {
                id: true, vehicleId: true, userId: true, endTime: true, startTime: true,
                createdAt: true, sequence: true, sessionNumber: true, status: true, updatedAt: true,
                type: true, weatherConditions: true, organizationId: true, parkId: true, zoneId: true,
                source: true, matcheddistance: true, matchedduration: true, matchedgeometry: true,
                matchedconfidence: true, processingversion: true, trainingMetadata: true, conductorId: true
            }
        });
        const importedSessionIds: string[] = [];
        for (const s of sessionsFull) {
            try {
                await localPrisma.session.upsert({
                    where: { id: s.id },
                    create: {
                        id: s.id, vehicleId: s.vehicleId, userId: s.userId, endTime: s.endTime,
                        startTime: s.startTime, createdAt: s.createdAt, sequence: s.sequence,
                        sessionNumber: s.sessionNumber, status: s.status, updatedAt: s.updatedAt,
                        type: s.type, weatherConditions: s.weatherConditions, organizationId: s.organizationId,
                        parkId: s.parkId, zoneId: s.zoneId, source: s.source,
                        matcheddistance: s.matcheddistance, matchedduration: s.matchedduration,
                        matchedgeometry: s.matchedgeometry, matchedconfidence: s.matchedconfidence,
                        processingversion: s.processingversion ?? '1.0', trainingMetadata: s.trainingMetadata,
                        conductorId: s.conductorId
                    },
                    update: {}
                });
                importedSessionIds.push(s.id);
            } catch (e: any) {
                if (e.code === 'P2003') logger.warn(`Session ${s.id} omitida: FK inexistente`);
                else throw e;
            }
        }
        logger.info(`Session: ${importedSessionIds.length}/${sessionsFull.length} importadas`);

        if (importedSessionIds.length === 0) {
            logger.warn('No hay sesiones importadas. Abortando mediciones.');
            return;
        }

        // 5. GpsMeasurement (createMany por lotes - mucho más rápido)
        let totalGps = 0;
        let gpsCursor: string | undefined;
        let gpsBatchLength = FETCH_BATCH;
        while (gpsBatchLength === FETCH_BATCH) {
            const batch = await prodPrisma.gpsMeasurement.findMany({
                where: { sessionId: { in: importedSessionIds } },
                take: FETCH_BATCH,
                ...(gpsCursor ? { cursor: { id: gpsCursor }, skip: 1 } : {}),
                orderBy: { id: 'asc' }
            });
            gpsBatchLength = batch.length;
            if (batch.length === 0) break;
            const data = batch.map((g) => {
                const { Session, Evidence, ...rest } = g as any;
                return rest;
            });
            for (let i = 0; i < data.length; i += CREATE_MANY_BATCH) {
                const chunk = data.slice(i, i + CREATE_MANY_BATCH);
                try {
                    const r = await localPrisma.gpsMeasurement.createMany({ data: chunk, skipDuplicates: true });
                    totalGps += r.count;
                } catch (e: any) {
                    if (e.message?.includes('geog') || e.code === 'P2003') {
                        const chunkNoGeog = chunk.map(({ geog, ...c }) => c);
                        const r = await localPrisma.gpsMeasurement.createMany({
                            data: chunkNoGeog as any,
                            skipDuplicates: true
                        });
                        totalGps += r.count;
                    } else throw e;
                }
            }
            logger.info(`GpsMeasurement: +${batch.length} (total ${totalGps})`);
            gpsCursor = batch[batch.length - 1].id;
        }
        logger.info(`GpsMeasurement: ${totalGps} importadas`);

        // 6. RotativoMeasurement (createMany)
        let totalRot = 0;
        let rotCursor: string | undefined;
        let rotBatchLength = FETCH_BATCH;
        while (rotBatchLength === FETCH_BATCH) {
            const batch = await prodPrisma.rotativoMeasurement.findMany({
                where: { sessionId: { in: importedSessionIds } },
                take: FETCH_BATCH,
                ...(rotCursor ? { cursor: { id: rotCursor }, skip: 1 } : {}),
                orderBy: { id: 'asc' }
            });
            rotBatchLength = batch.length;
            if (batch.length === 0) break;
            const data = batch.map((row) => {
                const { Session, ...rest } = row as typeof row & { Session?: unknown };
                return rest;
            });
            for (let i = 0; i < data.length; i += CREATE_MANY_BATCH) {
                const chunk = data.slice(i, i + CREATE_MANY_BATCH);
                const r = await localPrisma.rotativoMeasurement.createMany({ data: chunk, skipDuplicates: true });
                totalRot += r.count;
            }
            logger.info(`RotativoMeasurement: +${batch.length} (total ${totalRot})`);
            rotCursor = batch[batch.length - 1].id;
        }
        logger.info(`RotativoMeasurement: ${totalRot} importadas`);

        // 7. StabilityMeasurement (createMany)
        let totalStb = 0;
        let stbCursor: string | undefined;
        let stbBatchLength = FETCH_BATCH;
        while (stbBatchLength === FETCH_BATCH) {
            const batch = await prodPrisma.stabilityMeasurement.findMany({
                where: { sessionId: { in: importedSessionIds } },
                take: FETCH_BATCH,
                ...(stbCursor ? { cursor: { id: stbCursor }, skip: 1 } : {}),
                orderBy: { id: 'asc' }
            });
            stbBatchLength = batch.length;
            if (batch.length === 0) break;
            const data = batch.map((row) => {
                const { Session, Evidence, ...rest } = row as typeof row & { Session?: unknown; Evidence?: unknown };
                return rest;
            });
            for (let i = 0; i < data.length; i += CREATE_MANY_BATCH) {
                const chunk = data.slice(i, i + CREATE_MANY_BATCH);
                const r = await localPrisma.stabilityMeasurement.createMany({ data: chunk, skipDuplicates: true });
                totalStb += r.count;
            }
            logger.info(`StabilityMeasurement: +${batch.length} (total ${totalStb})`);
            stbCursor = batch[batch.length - 1].id;
        }
        logger.info(`StabilityMeasurement: ${totalStb} importadas`);

        logger.info('Importación completada.');
        logger.info('Ejecutar: .\\scripts\\post-import-regenerar.ps1');
    } catch (err) {
        logger.error('Error en importación', err);
        process.exit(1);
    } finally {
        await localPrisma.$disconnect();
        await prodPrisma.$disconnect();
    }
}

main();
