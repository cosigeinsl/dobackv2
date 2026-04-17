import { chromium } from 'playwright';
const browser = await chromium.launch({ headless: true });
const ctx = await browser.newContext();
const page = await ctx.newPage();

await page.goto('http://localhost:5174/login', { waitUntil: 'networkidle' });
await page.fill('input[type="email"]', 'admin@cmadrid.com');
await page.fill('input[type="password"]', 'admin123');
await page.click('button[type="submit"]');
await page.waitForTimeout(5000);

console.log('URL after login wait:', page.url());

const storage = await page.evaluate(() => {
  const ls = {};
  for (let i=0; i<localStorage.length; i++) {
    const k = localStorage.key(i);
    ls[k] = (localStorage.getItem(k) || '').substring(0, 60);
  }
  return { localStorage: ls, cookies: document.cookie };
});
console.log('localStorage keys:', Object.keys(storage.localStorage));
console.log('localStorage values:', JSON.stringify(storage.localStorage, null, 2));
console.log('Cookies:', storage.cookies || 'NONE');

await browser.close();
