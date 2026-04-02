import { chromium } from 'playwright';

async function test() {
    const browser = await chromium.launch({ headless: true });
    const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } });

    // LOGIN
    await page.goto('http://localhost:5174/login', { timeout: 20000 }).catch(() => {});
    await page.waitForTimeout(5000);

    const email = await page.$('input[type="text"]');
    const pass = await page.$('input[type="password"]');
    if (!email || !pass) { console.log('❌ No login form'); await browser.close(); return; }

    await email.fill('manager@cmadrid.com');
    await pass.fill('admin123');
    await page.waitForTimeout(500);

    // Find and click login button
    const buttons = await page.$$('button');
    for (const b of buttons) {
        const t = await b.textContent().catch(() => '');
        if (t && t.includes('Iniciar')) { await b.click(); break; }
    }

    await page.waitForTimeout(10000);
    console.log(`After login: ${page.url()}`);

    if (!page.url().includes('dashboard')) {
        await page.screenshot({ path: '/tmp/ds-login-debug.png' });
        console.log('❌ Not on dashboard');
        await browser.close();
        return;
    }

    // Wait for data
    console.log('Waiting 25s for dashboard data...');
    await page.waitForTimeout(25000);
    await page.screenshot({ path: '/tmp/ds-FINAL-dashboard.png', fullPage: true });
    console.log('📸 /tmp/ds-FINAL-dashboard.png');

    // Check dates shown
    const dates = await page.evaluate(() => {
        return Array.from(document.querySelectorAll('input')).map(i => i.value).filter(v => v.includes('/'));
    });
    console.log(`Date range: ${dates.join(' — ')}`);

    // Check visible data
    const text = await page.textContent('body');
    const nums = text.match(/\d{2,}/g) || [];
    console.log(`Numbers visible: ${[...new Set(nums)].slice(0,15).join(', ')}`);
    console.log(`Has "560": ${text.includes('560')}`);
    console.log(`Has "0.0": ${text.includes('0.0')}`);
    console.log(`Has "km": ${text.includes('km')}`);
    console.log(`Has "Conducción": ${text.includes('Conducción')}`);

    // Vehicles page
    await page.goto('http://localhost:5174/vehicles', { timeout: 10000 }).catch(() => {});
    await page.waitForTimeout(5000);
    await page.screenshot({ path: '/tmp/ds-FINAL-vehicles.png', fullPage: true });
    console.log('📸 /tmp/ds-FINAL-vehicles.png');

    // Sesiones
    await page.goto('http://localhost:5174/sesiones', { timeout: 10000 }).catch(() => {});
    await page.waitForTimeout(8000);
    await page.screenshot({ path: '/tmp/ds-FINAL-sesiones.png', fullPage: true });
    console.log('📸 /tmp/ds-FINAL-sesiones.png');

    await browser.close();
    console.log('✅ Done');
}

test().catch(e => { console.error(e); process.exit(1); });
