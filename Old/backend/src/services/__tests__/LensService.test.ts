/**
 * Tests Unitarios para LensService (mocked Prisma)
 */

// Mock prisma BEFORE importing the service
jest.mock('../../lib/prisma', () => ({
    prisma: {
        lens: {
            findFirst: jest.fn(),
            findUnique: jest.fn(),
            findMany: jest.fn(),
            create: jest.fn(),
            update: jest.fn(),
            updateMany: jest.fn(),
            deleteMany: jest.fn()
        }
    }
}));

// Mock del logger
jest.mock('../../utils/logger', () => ({
    createLogger: jest.fn(() => ({
        debug: jest.fn(),
        info: jest.fn(),
        warn: jest.fn(),
        error: jest.fn()
    }))
}));

import { getDefaultLens, getLensById, createLens, updateLens, clearLensCache, LensConfig } from '../LensService';
import { prisma } from '../../lib/prisma';

const mockLens = prisma.lens as unknown as {
    findFirst: jest.Mock;
    findUnique: jest.Mock;
    findMany: jest.Mock;
    create: jest.Mock;
    update: jest.Mock;
    updateMany: jest.Mock;
    deleteMany: jest.Mock;
};

describe('LensService', () => {
    beforeEach(() => {
        jest.clearAllMocks();
        clearLensCache();
    });

    describe('getDefaultLens', () => {
        it('deberia crear lente por defecto si no existe', async () => {
            // No org lens, no global lens, no existing same-name lens
            mockLens.findFirst
                .mockResolvedValueOnce(null)  // global default search
                .mockResolvedValueOnce(null)  // find existing same name/version
            ;
            mockLens.updateMany.mockResolvedValue({ count: 0 });
            mockLens.create.mockResolvedValue({
                id: 'new-default-id',
                name: 'STABILITY_LENS_V1',
                version: '1.0',
                isDefault: true,
                isActive: true,
                config: {
                    thresholds: {
                        event: 0.50,
                        grave: 0.20,
                        moderada: 0.35,
                        leve: 0.50
                    },
                    rules: {
                        episodeGapMs: 700,
                        maxEpisodeMs: 30000,
                        minSamples: 3
                    },
                    metadata: {
                        description: 'Lente por defecto con valores actuales del sistema',
                        author: 'PLASMA',
                        version: '1.0'
                    }
                }
            });

            const lens = await getDefaultLens();

            expect(lens).toBeDefined();
            expect(lens.name).toBe('STABILITY_LENS_V1');
            expect(lens.isDefault).toBe(true);
            expect(lens.isActive).toBe(true);
            expect(lens.config.thresholds.event).toBe(0.50);
        });

        it('deberia retornar lente por defecto existente (global)', async () => {
            const existingLens = {
                id: 'existing-global-id',
                name: 'STABILITY_LENS_V1',
                version: '1.0',
                isDefault: true,
                isActive: true,
                organizationId: null,
                config: { thresholds: { event: 0.50, grave: 0.20, moderada: 0.35, leve: 0.50 } }
            };

            // First call: global default search → found
            mockLens.findFirst.mockResolvedValueOnce(existingLens);

            const lens = await getDefaultLens();

            expect(lens.id).toBe('existing-global-id');
            expect(lens.isDefault).toBe(true);
        });

        it('deberia retornar lente por defecto de organizacion si existe', async () => {
            const orgLens = {
                id: 'org-lens-id',
                name: 'ORG_LENS',
                version: '1.0',
                isDefault: true,
                isActive: true,
                organizationId: 'org-1',
                config: { thresholds: { event: 0.45, grave: 0.18, moderada: 0.32, leve: 0.45 } }
            };

            // First call: org default → found
            mockLens.findFirst.mockResolvedValueOnce(orgLens);

            const lens = await getDefaultLens('org-1');

            expect(lens.id).toBe('org-lens-id');
            expect(lens.organizationId).toBe('org-1');
        });

        it('deberia usar fallback hardcodeado si BD falla con tabla inexistente', async () => {
            mockLens.findFirst.mockRejectedValue(new Error('table does not exist'));

            const lens = await getDefaultLens();

            expect(lens.id).toBe('default-hardcoded');
            expect(lens.name).toBe('STABILITY_LENS_V1');
            expect(lens.config.thresholds.event).toBe(0.50);
        });
    });

    describe('getLensById', () => {
        it('deberia obtener lente por ID', async () => {
            const lensData = {
                id: 'lens-123',
                name: 'TEST_LENS_BY_ID',
                version: '1.0',
                config: { thresholds: { event: 0.50, grave: 0.20, moderada: 0.35, leve: 0.50 } }
            };

            mockLens.findUnique.mockResolvedValue(lensData);

            const lens = await getLensById('lens-123');

            expect(lens.id).toBe('lens-123');
            expect(lens.name).toBe('TEST_LENS_BY_ID');
            expect(mockLens.findUnique).toHaveBeenCalledWith({ where: { id: 'lens-123' } });
        });

        it('deberia lanzar error si lente no existe', async () => {
            mockLens.findUnique.mockResolvedValue(null);

            await expect(getLensById('non-existent-id')).rejects.toThrow('Lente no encontrado');
        });
    });

    describe('createLens', () => {
        it('deberia crear nuevo lente', async () => {
            const newLens = {
                id: 'new-lens-id',
                name: 'NEW_TEST_LENS',
                version: '1.0',
                isActive: true,
                isDefault: false,
                config: { thresholds: { event: 0.55, grave: 0.25, moderada: 0.40, leve: 0.55 } }
            };

            mockLens.create.mockResolvedValue(newLens);

            const lens = await createLens({
                name: 'NEW_TEST_LENS',
                version: '1.0',
                config: {
                    thresholds: { event: 0.55, grave: 0.25, moderada: 0.40, leve: 0.55 }
                }
            });

            expect(lens.id).toBeDefined();
            expect(lens.name).toBe('NEW_TEST_LENS');
            expect(lens.isActive).toBe(true);
            expect(lens.isDefault).toBe(false);
        });

        it('deberia desmarcar otros defaults al crear uno nuevo como default', async () => {
            mockLens.updateMany.mockResolvedValue({ count: 1 });
            mockLens.create.mockResolvedValue({
                id: 'default-2-id',
                name: 'DEFAULT_2',
                version: '1.0',
                isDefault: true,
                isActive: true,
                config: { thresholds: { event: 0.50, grave: 0.20, moderada: 0.35, leve: 0.50 } }
            });

            await createLens({
                name: 'DEFAULT_2',
                version: '1.0',
                config: { thresholds: { event: 0.50, grave: 0.20, moderada: 0.35, leve: 0.50 } },
                isDefault: true
            });

            // Should have called updateMany to unset previous defaults
            expect(mockLens.updateMany).toHaveBeenCalledWith({
                where: {
                    organizationId: null,
                    isDefault: true
                },
                data: { isDefault: false }
            });
        });

        it('deberia crear lente con organizacion', async () => {
            const orgLens = {
                id: 'org-lens-id',
                name: 'ORG_TEST_LENS',
                version: '1.0',
                isActive: true,
                isDefault: false,
                organizationId: 'org-1',
                config: { thresholds: { event: 0.50, grave: 0.20, moderada: 0.35, leve: 0.50 } }
            };

            mockLens.create.mockResolvedValue(orgLens);

            const lens = await createLens({
                name: 'ORG_TEST_LENS',
                version: '1.0',
                config: { thresholds: { event: 0.50, grave: 0.20, moderada: 0.35, leve: 0.50 } },
                organizationId: 'org-1'
            });

            expect(lens.organizationId).toBe('org-1');
        });
    });

    describe('updateLens', () => {
        it('deberia actualizar configuracion del lente', async () => {
            const newConfig: LensConfig = {
                thresholds: { event: 0.60, grave: 0.25, moderada: 0.40, leve: 0.60 }
            };

            mockLens.update.mockResolvedValue({
                id: 'lens-id',
                name: 'TEST_LENS',
                organizationId: null,
                config: newConfig
            });

            const updated = await updateLens('lens-id', { config: newConfig });

            expect(updated.config.thresholds.event).toBe(0.60);
            expect(updated.config.thresholds.grave).toBe(0.25);
        });

        it('deberia actualizar descripcion', async () => {
            mockLens.update.mockResolvedValue({
                id: 'lens-id',
                name: 'TEST_LENS',
                organizationId: null,
                description: 'Nueva descripcion'
            });

            const updated = await updateLens('lens-id', { description: 'Nueva descripcion' });

            expect(updated.description).toBe('Nueva descripcion');
        });

        it('deberia actualizar isActive', async () => {
            mockLens.update.mockResolvedValue({
                id: 'lens-id',
                name: 'TEST_LENS',
                organizationId: null,
                isActive: false
            });

            const updated = await updateLens('lens-id', { isActive: false });

            expect(updated.isActive).toBe(false);
        });

        it('deberia desmarcar otros defaults al marcar como default', async () => {
            mockLens.findUnique.mockResolvedValue({
                id: 'lens-id',
                organizationId: 'org-1'
            });
            mockLens.updateMany.mockResolvedValue({ count: 1 });
            mockLens.update.mockResolvedValue({
                id: 'lens-id',
                name: 'TEST_LENS',
                organizationId: 'org-1',
                isDefault: true
            });

            await updateLens('lens-id', { isDefault: true });

            expect(mockLens.updateMany).toHaveBeenCalledWith({
                where: {
                    organizationId: 'org-1',
                    isDefault: true,
                    id: { not: 'lens-id' }
                },
                data: { isDefault: false }
            });
        });
    });

    describe('clearLensCache', () => {
        it('deberia limpiar cache de organizacion especifica', () => {
            // clearLensCache is a sync function, just verify it doesn't throw
            expect(() => clearLensCache('org-1')).not.toThrow();
        });

        it('deberia limpiar todo el cache si no se especifica organizacion', () => {
            expect(() => clearLensCache()).not.toThrow();
        });
    });
});
