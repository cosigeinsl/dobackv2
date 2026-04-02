/**
 * LensVersioningService — Gestión de versiones de Lens con historial temporal.
 *
 * Cada cambio de Lens crea una nueva versión (append-only).
 * La versión anterior se marca como deprecated con expiryDate.
 * Patrón idéntico a TrainingEvaluationRule.createRuleFromConfig().
 */
import { Lens } from '@prisma/client';
import { prisma } from '../lib/prisma';
import { createLogger } from '../utils/logger';

const logger = createLogger('LensVersioningService');

export interface LensConfig {
    thresholds: {
        event: number;
        grave: number;
        moderada: number;
        leve: number;
    };
    rules?: {
        episodeGapMs?: number;
        maxEpisodeMs?: number;
        minSamples?: number;
    };
}

/**
 * Crea una nueva versión de Lens para una organización.
 * Depreca la versión anterior y establece effectiveDate/expiryDate.
 */
export async function createLensVersion(
    organizationId: string,
    newConfig: LensConfig,
    createdBy: string,
    description?: string
): Promise<Lens> {
    const currentLens = await prisma.lens.findFirst({
        where: {
            organizationId,
            isDefault: true,
            isActive: true,
            deprecated: false,
        },
        orderBy: { effectiveDate: 'desc' },
    });

    const now = new Date();
    const nextVersion = currentLens
        ? String(parseInt(currentLens.version || '0') + 1)
        : '1';
    const name = currentLens?.name ?? `${organizationId}-default`;

    return prisma.$transaction(async (tx) => {
        // Deprecar versión anterior
        if (currentLens) {
            await tx.lens.update({
                where: { id: currentLens.id },
                data: { deprecated: true, expiryDate: now },
            });
        }

        // Crear nueva versión
        const newLens = await tx.lens.create({
            data: {
                name,
                version: nextVersion,
                description: description ?? `Version ${nextVersion}`,
                config: newConfig as object,
                isActive: true,
                isDefault: true,
                organizationId,
                effectiveDate: now,
                createdBy,
                parentLensId: currentLens?.id,
            },
        });

        // Audit log
        await tx.trainingAuditLog.create({
            data: {
                action: 'LENS_VERSION_CREATED',
                organizationId,
                metadata: {
                    oldLensId: currentLens?.id ?? null,
                    newLensId: newLens.id,
                    oldVersion: currentLens?.version ?? null,
                    newVersion: nextVersion,
                    createdBy,
                } as object,
            },
        });

        logger.info(`Lens version created: ${name} v${nextVersion}`, {
            organizationId,
            oldLensId: currentLens?.id,
            newLensId: newLens.id,
        });

        return newLens;
    });
}

/**
 * Obtiene el Lens que estaba activo para una organización en una fecha específica.
 * Permite reconstruir qué umbrales se usaron en una evaluación pasada.
 */
export async function getLensAtDate(
    organizationId: string,
    date: Date
): Promise<Lens | null> {
    return prisma.lens.findFirst({
        where: {
            organizationId,
            isDefault: true,
            effectiveDate: { lte: date },
            OR: [
                { expiryDate: null },
                { expiryDate: { gt: date } },
            ],
        },
        orderBy: { effectiveDate: 'desc' },
    });
}

/**
 * Obtiene el historial completo de versiones de Lens para una organización.
 */
export async function getLensHistory(organizationId: string): Promise<Lens[]> {
    return prisma.lens.findMany({
        where: { organizationId, isDefault: true },
        orderBy: { effectiveDate: 'desc' },
    });
}
