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

    await page.goto(`${baseURL}/login`);
    await page.fill('input[type="email"], input[name="email"]', email);
    await page.fill('input[type="password"], input[name="password"]', password);
    await page.click('button[type="submit"]');
    await page.waitForURL(/\/(inicio|dashboard|admin)/, { timeout: 20000 });

    const authFile = path.join(__dirname, 'auth.json');
    await context.storageState({ path: authFile });
    await browser.close();
}
