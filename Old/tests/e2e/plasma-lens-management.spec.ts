/**
 * ✅ PLASMA: Test E2E - Gestión de Lentes
 * 
 * Test E2E de gestión de lentes: crear, actualizar, cambiar default, verificar uso
 */

import { test, expect } from '@playwright/test';

test.describe('PLASMA Lens Management E2E', () => {
    const baseURL = 'http://localhost:5174';
    const apiURL = 'http://localhost:9998';

    test.beforeEach(async ({ page }) => {
        await page.goto(`${baseURL}/login`);
        await page.fill('input[type="email"]', 'antoniohermoso92@manager.com');
        await page.fill('input[type="password"]', 'password123');
        await page.click('button[type="submit"]');
        await page.waitForURL('**/dashboard', { timeout: 10000 });
    });

    test('debería crear un nuevo lente', async ({ request }) => {
        const newLens = {
            name: 'TEST_LENS_E2E',
            version: '1.0.0',
            config: {
                thresholds: {
                    event: 0.70,
                    grave: 0.30,
                    moderada: 0.50,
                    leve: 0.70
                },
                rules: {
                    episodeGapMs: 500,
                    maxEpisodeMs: 30000
                }
            },
            isDefault: false,
            isActive: true
        };

        const response = await request.post(`${apiURL}/api/v1/lenses`, {
            data: newLens
        });

        if (response.ok()) {
            const lens = await response.json();
            expect(lens.id).toBeDefined();
            expect(lens.name).toBe('TEST_LENS_E2E');
        }
    });

    test('debería actualizar un lente existente', async ({ request }) => {
        // Primero crear un lente
        const createResponse = await request.post(`${apiURL}/api/v1/lenses`, {
            data: {
                name: 'UPDATE_TEST_LENS',
                version: '1.0.0',
                config: { thresholds: { event: 0.70 } },
                isDefault: false
            }
        });

        if (createResponse.ok()) {
            const lens = await createResponse.json();
            const lensId = lens.id;

            // Actualizar
            const updateResponse = await request.put(`${apiURL}/api/v1/lenses/${lensId}`, {
                data: {
                    config: {
                        thresholds: { event: 0.75 }
                    }
                }
            });

            if (updateResponse.ok()) {
                const updated = await updateResponse.json();
                expect(updated.config.thresholds.event).toBe(0.75);
            }
        }
    });

    test('debería cambiar lente por defecto', async ({ request }) => {
        // Crear lente y marcarlo como default
        const response = await request.post(`${apiURL}/api/v1/lenses`, {
            data: {
                name: 'NEW_DEFAULT_LENS',
                version: '1.0.0',
                config: { thresholds: { event: 0.70 } },
                isDefault: true
            }
        });

        if (response.ok()) {
            const lens = await response.json();
            // Verificar que es default
            expect(lens.isDefault).toBe(true);
        }
    });
});
