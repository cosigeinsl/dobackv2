import { chromium, FullConfig } from '@playwright/test';
import * as path from 'path';

/**
 * Global setup: hace login UNA VEZ y persiste storageState en auth.json.
 * Los tests reusan la sesión para evitar disparar el rate limit de /api/*.
 */
export default async function globalSetup(_config: FullConfig) {
    const baseURL = process.env.FRONTEND_URL || 'http://localhost:5174';
    const email = process.env.TEST_ADMIN_EMAIL || 'admin@cmadrid.com';
    const password = process.env.TEST_ADMIN_PASSWORD || '';

    if (!password) {
        throw new Error('TEST_ADMIN_PASSWORD is required for global-setup');
    }

    const browser = await chromium.launch();
    const context = await browser.newContext();
    const page = await context.newPage();

    await page.goto(`${baseURL}/login`, { waitUntil: 'domcontentloaded' });
    // Login espera i18n ready; usamos data-testid (T11-01) que aparece solo
    // cuando el form está montado.
    await page.waitForSelector('[data-testid="login-email"]', { timeout: 30000 });
    await page.fill('[data-testid="login-email"]', email);
    await page.fill('input[type="password"]', password);

    // Esperamos la respuesta del endpoint de login en vez de la navegación
    // del SPA (que puede tardar por translations, context hydration, etc).
    const loginResponse = page.waitForResponse(
        (res) => res.url().includes('/api/auth/login') && res.request().method() === 'POST',
        { timeout: 30000 }
    );
    await page.click('button[type="submit"]');
    const res = await loginResponse;
    if (!res.ok()) {
        throw new Error(`Login API rejected with status ${res.status()}: ${await res.text()}`);
    }

    // Navegación SPA: forzamos goto al dashboard. Si ya estamos logueados
    // (AuthContext hydrated), el redirect funciona; si no, damos tiempo extra.
    await page.waitForURL(/\/(inicio|dashboard|admin)/, { timeout: 30000 }).catch(async () => {
        await page.goto(`${baseURL}/dashboard`);
        await page.waitForURL(/\/(inicio|dashboard|admin)/, { timeout: 15000 });
    });

    const authFile = path.join(__dirname, 'auth.json');
    await context.storageState({ path: authFile });
    await browser.close();
}
