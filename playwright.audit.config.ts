import { defineConfig } from '@playwright/test';

/**
 * Playwright config for PRODUCT AUDIT tests.
 * Runs against production or local environment.
 *
 * Usage:
 *   npx playwright test --config=playwright.audit.config.ts
 *   FRONTEND_URL=https://srv844849.hstgr.cloud npx playwright test --config=playwright.audit.config.ts
 */
export default defineConfig({
    testDir: './tests/e2e',
    testMatch: /product-audit\.spec\.ts/,
    timeout: 30000,
    retries: 0,
    workers: 1,
    reporter: [
        ['html', { outputFolder: 'tests/e2e/audit-report' }],
        ['list']
    ],
    use: {
        baseURL: process.env.FRONTEND_URL || 'http://localhost:5174',
        trace: 'retain-on-failure',
        screenshot: 'on',
        video: 'retain-on-failure',
        headless: true,
    },
    expect: { timeout: 10000 },
    // Run tests in 3 viewports via test.describe
});
