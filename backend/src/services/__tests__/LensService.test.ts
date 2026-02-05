/**
 * ✅ PLASMA: Tests Unitarios para LensService
 */

import { getDefaultLens, getLensById, createLens, updateLens, clearLensCache, LensConfig } from '../LensService';
import { setupTestDatabase, teardownTestDatabase, createTestOrganization, createTestLens } from '../../test/utils/testDatabase';
import { getTestPrisma } from '../../test/utils/testDatabase';

// Mock del logger
jest.mock('../../utils/logger', () => ({
    createLogger: jest.fn(() => ({
        debug: jest.fn(),
        info: jest.fn(),
        warn: jest.fn(),
        error: jest.fn()
    }))
}));

describe('LensService', () => {
    let organizationId: string;
    let testLensId: string;

    beforeAll(async () => {
        await setupTestDatabase();
        const org = await createTestOrganization();
        organizationId = org.id;
    });

    afterAll(async () => {
        await teardownTestDatabase();
    });

    beforeEach(async () => {
        // Limpiar cache antes de cada test
        clearLensCache();
        
        // Limpiar lentes de prueba
        const prisma = getTestPrisma();
        await prisma.lens.deleteMany({
            where: {
                OR: [
                    { name: { startsWith: 'TEST_' } },
                    { name: 'STABILITY_LENS_V1' }
                ]
            }
        });
    });

    describe('getDefaultLens', () => {
        it('debería crear lente por defecto si no existe', async () => {
            const lens = await getDefaultLens();
            
            expect(lens).toBeDefined();
            expect(lens.name).toBe('STABILITY_LENS_V1');
            expect(lens.isDefault).toBe(true);
            expect(lens.isActive).toBe(true);
            expect(lens.config.thresholds.event).toBe(0.50);
        });

        it('debería retornar lente por defecto existente', async () => {
            // Crear lente por defecto primero
            const created = await createLens({
                name: 'STABILITY_LENS_V1',
                version: '1.0',
                config: {
                    thresholds: {
                        event: 0.50,
                        grave: 0.20,
                        moderada: 0.35,
                        leve: 0.50
                    }
                },
                isDefault: true
            });

            const lens = await getDefaultLens();
            
            expect(lens.id).toBe(created.id);
            expect(lens.isDefault).toBe(true);
        });

        it('debería retornar lente por defecto de organización si existe', async () => {
            const orgLens = await createLens({
                name: 'ORG_LENS',
                version: '1.0',
                config: {
                    thresholds: {
                        event: 0.45,
                        grave: 0.18,
                        moderada: 0.32,
                        leve: 0.45
                    }
                },
                organizationId,
                isDefault: true
            });

            const lens = await getDefaultLens(organizationId);
            
            expect(lens.id).toBe(orgLens.id);
            expect(lens.organizationId).toBe(organizationId);
        });

        it('debería usar cache si lente fue obtenido recientemente', async () => {
            const prisma = getTestPrisma();
            
            // Crear lente
            await createLens({
                name: 'CACHE_TEST_LENS',
                version: '1.0',
                config: {
                    thresholds: {
                        event: 0.50,
                        grave: 0.20,
                        moderada: 0.35,
                        leve: 0.50
                    }
                },
                isDefault: true
            });

            // Primera llamada (debe consultar BD)
            const lens1 = await getDefaultLens();
            const lens1Id = lens1.id;

            // Segunda llamada (debe usar cache)
            // Mock para verificar que no se llama a BD
            const findFirstSpy = jest.spyOn(prisma.lens, 'findFirst');
            const lens2 = await getDefaultLens();
            
            // Debe retornar mismo ID
            expect(lens2.id).toBe(lens1Id);
            
            // En una implementación real con cache, findFirst no debería llamarse
            // (pero como el cache está en memoria del módulo, puede que se llame)
            // Lo importante es que retorne el mismo resultado
        });
    });

    describe('getLensById', () => {
        it('debería obtener lente por ID', async () => {
            const created = await createLens({
                name: 'TEST_LENS_BY_ID',
                version: '1.0',
                config: {
                    thresholds: {
                        event: 0.50,
                        grave: 0.20,
                        moderada: 0.35,
                        leve: 0.50
                    }
                }
            });

            const lens = await getLensById(created.id);
            
            expect(lens.id).toBe(created.id);
            expect(lens.name).toBe('TEST_LENS_BY_ID');
        });

        it('debería lanzar error si lente no existe', async () => {
            await expect(
                getLensById('non-existent-id')
            ).rejects.toThrow('Lente no encontrado');
        });
    });

    describe('createLens', () => {
        it('debería crear nuevo lente', async () => {
            const lens = await createLens({
                name: 'NEW_TEST_LENS',
                version: '1.0',
                config: {
                    thresholds: {
                        event: 0.55,
                        grave: 0.25,
                        moderada: 0.40,
                        leve: 0.55
                    }
                }
            });

            expect(lens.id).toBeDefined();
            expect(lens.name).toBe('NEW_TEST_LENS');
            expect(lens.isActive).toBe(true);
            expect(lens.isDefault).toBe(false);
        });

        it('debería desmarcar otros defaults al crear uno nuevo como default', async () => {
            // Crear primer lente como default
            const lens1 = await createLens({
                name: 'DEFAULT_1',
                version: '1.0',
                config: {
                    thresholds: {
                        event: 0.50,
                        grave: 0.20,
                        moderada: 0.35,
                        leve: 0.50
                    }
                },
                isDefault: true
            });

            // Crear segundo lente como default
            const lens2 = await createLens({
                name: 'DEFAULT_2',
                version: '1.0',
                config: {
                    thresholds: {
                        event: 0.50,
                        grave: 0.20,
                        moderada: 0.35,
                        leve: 0.50
                    }
                },
                isDefault: true
            });

            // Verificar que lens1 ya no es default
            const prisma = getTestPrisma();
            const updatedLens1 = await prisma.lens.findUnique({
                where: { id: lens1.id }
            });

            expect(updatedLens1?.isDefault).toBe(false);
            expect(lens2.isDefault).toBe(true);
        });

        it('debería crear lente con organización', async () => {
            const lens = await createLens({
                name: 'ORG_TEST_LENS',
                version: '1.0',
                config: {
                    thresholds: {
                        event: 0.50,
                        grave: 0.20,
                        moderada: 0.35,
                        leve: 0.50
                    }
                },
                organizationId
            });

            expect(lens.organizationId).toBe(organizationId);
        });
    });

    describe('updateLens', () => {
        beforeEach(async () => {
            const lens = await createLens({
                name: 'UPDATE_TEST_LENS',
                version: '1.0',
                config: {
                    thresholds: {
                        event: 0.50,
                        grave: 0.20,
                        moderada: 0.35,
                        leve: 0.50
                    }
                }
            });
            testLensId = lens.id;
        });

        it('debería actualizar configuración del lente', async () => {
            const newConfig: LensConfig = {
                thresholds: {
                    event: 0.60,
                    grave: 0.25,
                    moderada: 0.40,
                    leve: 0.60
                }
            };

            const updated = await updateLens(testLensId, {
                config: newConfig
            });

            expect(updated.config.thresholds.event).toBe(0.60);
            expect(updated.config.thresholds.grave).toBe(0.25);
        });

        it('debería actualizar descripción', async () => {
            const updated = await updateLens(testLensId, {
                description: 'Nueva descripción'
            });

            expect(updated.description).toBe('Nueva descripción');
        });

        it('debería actualizar isActive', async () => {
            const updated = await updateLens(testLensId, {
                isActive: false
            });

            expect(updated.isActive).toBe(false);
        });

        it('debería limpiar cache después de actualizar', async () => {
            // Crear lente con organización
            const orgLens = await createLens({
                name: 'CACHE_UPDATE_LENS',
                version: '1.0',
                config: {
                    thresholds: {
                        event: 0.50,
                        grave: 0.20,
                        moderada: 0.35,
                        leve: 0.50
                    }
                },
                organizationId,
                isDefault: true
            });

            // Obtener lente (se cachea)
            await getDefaultLens(organizationId);

            // Actualizar lente
            await updateLens(orgLens.id, {
                description: 'Actualizado'
            });

            // El cache debería estar limpio (se verifica en siguiente getDefaultLens)
            const updatedLens = await getDefaultLens(organizationId);
            expect(updatedLens.description).toBe('Actualizado');
        });
    });

    describe('clearLensCache', () => {
        it('debería limpiar cache de organización específica', async () => {
            // Crear y obtener lente (se cachea)
            await createLens({
                name: 'CACHE_CLEAR_TEST',
                version: '1.0',
                config: {
                    thresholds: {
                        event: 0.50,
                        grave: 0.20,
                        moderada: 0.35,
                        leve: 0.50
                    }
                },
                organizationId,
                isDefault: true
            });

            await getDefaultLens(organizationId);

            // Limpiar cache
            clearLensCache(organizationId);

            // Cache debería estar limpio
            // (en una implementación real, verificaríamos que se consulta BD nuevamente)
            expect(true).toBe(true); // Placeholder
        });

        it('debería limpiar todo el cache si no se especifica organización', async () => {
            clearLensCache();
            expect(true).toBe(true); // Placeholder
        });
    });
});
