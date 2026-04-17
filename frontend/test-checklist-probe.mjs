import { chromium } from 'playwright';
const browser = await chromium.launch({ headless: true });
const ctx = await browser.newContext();
const page = await ctx.newPage();
const errors = [];
const consoleMsgs = [];
page.on('pageerror', e => errors.push(`PAGEERROR: ${e.message}`));
page.on('console', m => { if (['error','warning'].includes(m.type())) consoleMsgs.push(`[${m.type()}] ${m.text().substring(0,200)}`); });
// 1. Login
await page.goto('http://localhost:5174/login', { waitUntil: 'networkidle' });
await page.fill('input[type="email"]', 'admin@cmadrid.com');
await page.fill('input[type="password"]', 'admin123');
await Promise.all([ page.waitForURL(/.*\/(dashboard|test-checklist|home)/, { timeout: 15000 }).catch(()=>null), page.click('button[type="submit"]') ]);
console.log('URL after login:', page.url());
// 2. Navegar a /test-checklist
await page.goto('http://localhost:5174/test-checklist', { waitUntil: 'networkidle' });
await page.waitForTimeout(2000);
console.log('URL at /test-checklist:', page.url());
console.log('Title:', await page.title());
// 3. Capturar contenido visible
const bodyText = await page.locator('body').innerText().catch(()=>'');
console.log('Body (first 500):', bodyText.substring(0,500).replace(/\n+/g,' | '));
console.log('Errors:', errors.length ? errors.join('\n') : 'none');
console.log('Console errors/warns:', consoleMsgs.slice(0,5).join('\n'));
await browser.close();
