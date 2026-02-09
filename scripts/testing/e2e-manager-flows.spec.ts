/**
 * E2E: Flujos completos vista Manager (DobackSoft/StabilSafe V3)
 * Automatiza login como Manager y todas las rutas accesibles.
 *
 * Variables de entorno:
 *   FRONTEND_URL (ej: http://localhost:5174)
 *   BACKEND_URL  (ej: http://localhost:9998)
 *   E2E_MANAGER_EMAIL    (ej: manager@demo.com)
 *   E2E_MANAGER_PASSWORD (ej: admin123)
 *
 * Ejecución (desde raíz del proyecto):
 *   $env:FRONTEND_URL="http://localhost:5174"; $env:BACKEND_URL="http://localhost:9998"
 *   $env:E2E_MANAGER_EMAIL="manager@demo.com"; $env:E2E_MANAGER_PASSWORD="admin123"
 *   npx playwright test scripts/testing/e2e-manager-flows.spec.ts
 */

import { expect, test } from '@playwright/test';

const FRONTEND_URL = process.env.FRONTEND_URL || 'http://localhost:5174';
const BACKEND_URL = process.env.BACKEND_URL || 'http://localhost:9998';
const MANAGER_EMAIL = process.env.E2E_MANAGER_EMAIL || 'manager@demo.com';
const MANAGER_PASSWORD = process.env.E2E_MANAGER_PASSWORD || 'admin123';

async function loginAsManager(request: any, page: any) {
    const loginResp = await request.post(`${BACKEND_URL}/api/auth/login`, {
        data: { email: MANAGER_EMAIL, password: MANAGER_PASSWORD },
    });
    expect(loginResp.ok(), 'Login Manager debe responder OK').toBeTruthy();
    const body = await loginResp.json();
    const token = body?.access_token;
    expect(token, 'Debe devolver access_token').toBeTruthy();
    await page.addInitScript((t: string) => {
        window.localStorage.setItem('access_token', t);
    }, token);
    return token;
}

test.describe('Vista Manager - Flujos E2E', () => {
    test('Login como Manager y redirección a dashboard', async ({ page, request }) => {
        await page.goto(`${FRONTEND_URL}/login`);
        await page.getByLabel(/correo electrónico|email/i).fill(MANAGER_EMAIL);
        await page.getByLabel(/contraseña/i).fill(MANAGER_PASSWORD);
        await page.getByRole('button', { name: /iniciar sesión|iniciar sesion/i }).click();
        await page.waitForURL(/\/dashboard/, { timeout: 15000 });
        await expect(page).toHaveURL(/\/(dashboard|dashboard\/panel)/);
    });

    test('Manager: Dashboard con pestañas (KPIs, Puntos Negros, Velocidad, Sesiones)', async ({
        page,
        request,
    }) => {
        await loginAsManager(request, page);
        await page.goto(`${FRONTEND_URL}/dashboard`);
        await page.waitForLoadState('networkidle');

        await expect(page.getByRole('button', { name: /KPIs|panel/i }).first()).toBeVisible();
        await expect(page.getByRole('button', { name: /puntos negros/i }).first()).toBeVisible();
        await expect(page.getByRole('button', { name: /velocidad/i }).first()).toBeVisible();
        await expect(page.getByRole('button', { name: /sesiones/i }).first()).toBeVisible();
    });

    test('Manager: Navegación a Formación Visor', async ({ page, request }) => {
        await loginAsManager(request, page);
        await page.goto(`${FRONTEND_URL}/formacion/visor`);
        await page.waitForLoadState('networkidle');
        await expect(page).toHaveURL(/\/formacion\/visor/);
    });

    test('Manager: Navegación a Formación Casos de estudio', async ({ page, request }) => {
        await loginAsManager(request, page);
        await page.goto(`${FRONTEND_URL}/formacion/casos`);
        await page.waitForLoadState('networkidle');
        await expect(page).toHaveURL(/\/formacion\/casos/);
    });

    test('Manager: Navegación a Formación Comparador', async ({ page, request }) => {
        await loginAsManager(request, page);
        await page.goto(`${FRONTEND_URL}/formacion/comparador`);
        await page.waitForLoadState('networkidle');
        await expect(page).toHaveURL(/\/formacion\/comparador/);
    });

    test('Manager: Navegación a Formación Subida manual', async ({ page, request }) => {
        await loginAsManager(request, page);
        await page.goto(`${FRONTEND_URL}/formacion/subida-manual`);
        await page.waitForLoadState('networkidle');
        await expect(page).toHaveURL(/\/formacion\/subida-manual/);
    });

    test('Manager: Navegación a Ingesta (si visible)', async ({ page, request }) => {
        await loginAsManager(request, page);
        await page.goto(`${FRONTEND_URL}/ingestion`);
        await page.waitForLoadState('networkidle');
        await expect(page).toHaveURL(/\/ingestion/);
    });

    test('Manager: Mi Cuenta / Perfil', async ({ page, request }) => {
        await loginAsManager(request, page);
        await page.goto(`${FRONTEND_URL}/profile`);
        await page.waitForLoadState('networkidle');
        await expect(page).toHaveURL(/\/profile/);
    });

    test('Manager: Pestaña Puntos Negros carga contenido', async ({ page, request }) => {
        await loginAsManager(request, page);
        await page.goto(`${FRONTEND_URL}/dashboard/puntos-negros`);
        await page.waitForLoadState('networkidle');
        await expect(page).toHaveURL(/\/dashboard\/puntos-negros/);
    });

    test('Manager: Pestaña Velocidad carga contenido', async ({ page, request }) => {
        await loginAsManager(request, page);
        await page.goto(`${FRONTEND_URL}/dashboard/velocidad`);
        await page.waitForLoadState('networkidle');
        await expect(page).toHaveURL(/\/dashboard\/velocidad/);
    });

    test('Manager: Pestaña Sesiones carga contenido', async ({ page, request }) => {
        await loginAsManager(request, page);
        await page.goto(`${FRONTEND_URL}/dashboard/sesiones`);
        await page.waitForLoadState('networkidle');
        await expect(page).toHaveURL(/\/dashboard\/sesiones/);
    });
});
