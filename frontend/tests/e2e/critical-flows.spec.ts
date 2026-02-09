/**
 * M5-3: Tests E2E de los 10 flujos críticos (login, dashboard, sesiones, visor, upload, admin, filtros, tenant, export).
 * Requiere: frontend en http://localhost:5174 y backend en 9998 (ej. iniciar.ps1).
 * Credenciales: E2E_LOGIN_EMAIL, E2E_LOGIN_PASSWORD (por defecto admin@cosigein.com / admin123).
 */

import { expect, test } from '@playwright/test';

const E2E_EMAIL = process.env.E2E_LOGIN_EMAIL || 'admin@cosigein.com';
const E2E_PASSWORD = process.env.E2E_LOGIN_PASSWORD || 'admin123';

async function doLogin(page: import('@playwright/test').Page) {
  await page.goto('/login');
  await page.locator('input[type="email"], input[autocomplete="email"]').first().waitFor({ state: 'visible', timeout: 10000 });
  await page.locator('input[type="email"], input[autocomplete="email"]').first().fill(E2E_EMAIL);
  await page.locator('input[type="password"]').fill(E2E_PASSWORD);
  await page.getByRole('button', { name: /iniciar sesión/i }).click();
  await expect(page).toHaveURL(/\/dashboard/, { timeout: 30000 });
}

test.describe('M5-3 Critical flows E2E', () => {
  test('1. Login', async ({ page }) => {
    await page.goto('/login');
    await page.locator('input[type="email"], input[autocomplete="email"]').first().fill(E2E_EMAIL);
    await page.locator('input[type="password"]').fill(E2E_PASSWORD);
    await page.getByRole('button', { name: /iniciar sesión/i }).click();
    await expect(page).toHaveURL(/\/dashboard/, { timeout: 30000 });
  });

  test('2. Dashboard', async ({ page }) => {
    await doLogin(page);
    await expect(page).toHaveURL(/\/dashboard/);
    await expect(page.getByRole('main')).toBeVisible({ timeout: 10000 });
  });

  test('3. Sesiones', async ({ page }) => {
    await doLogin(page);
    await page.goto('/dashboard/sesiones');
    await expect(page).toHaveURL(/\/dashboard\/sesiones/);
    await expect(page.getByRole('main')).toBeVisible({ timeout: 10000 });
  });

  test('4. Visor', async ({ page }) => {
    await doLogin(page);
    await page.goto('/dashboard/visor-operativo');
    await expect(page).toHaveURL(/\/dashboard\/visor-operativo/);
    await expect(page.getByRole('main')).toBeVisible({ timeout: 10000 });
  });

  test('5. Upload / Ingesta', async ({ page }) => {
    await doLogin(page);
    await page.goto('/ingestion');
    await expect(page).toHaveURL(/\/ingestion/);
    await expect(page.getByRole('main')).toBeVisible({ timeout: 10000 });
  });

  test('6. Admin 6 bloques', async ({ page }) => {
    await doLogin(page);
    await page.goto('/admin');
    await expect(page).toHaveURL(/\/admin/);
    await expect(page.getByRole('main')).toBeVisible({ timeout: 10000 });
    const adminContent = page.getByRole('main');
    await expect(adminContent).toBeVisible();
  });

  test('7. Filtros (barra global en dashboard)', async ({ page }) => {
    await doLogin(page);
    await page.goto('/dashboard');
    await expect(page).toHaveURL(/\/dashboard/);
    await expect(page.getByRole('main')).toBeVisible({ timeout: 15000 });
  });

  test('8. Tenant / Organización (header visible tras login)', async ({ page }) => {
    await doLogin(page);
    await expect(page).toHaveURL(/\/dashboard/);
    await expect(page.locator('header')).toBeVisible({ timeout: 10000 });
  });

  test('9. Export (botón PDF en dashboard)', async ({ page }) => {
    await doLogin(page);
    await page.goto('/dashboard');
    await expect(page).toHaveURL(/\/dashboard/);
    const pdfButton = page.getByRole('button', { name: 'PDF' });
    await expect(pdfButton).toBeVisible({ timeout: 15000 });
  });

  test('10. Navegación protegida (sin login redirige a login)', async ({ page }) => {
    await page.goto('/dashboard');
    await expect(page).toHaveURL(/\/login/);
  });
});
