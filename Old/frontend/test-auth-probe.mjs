import { chromium } from 'playwright';
const browser = await chromium.launch({ headless: true });
const ctx = await browser.newContext();
const page = await ctx.newPage();

const requests = [];
page.on('request', req => {
  if (req.url().includes('/api/')) {
    const auth = req.headers()['authorization'] || null;
    requests.push(`${req.method()} ${req.url().replace('http://localhost:9998', '')} | auth: ${auth ? auth.substring(0,30)+'...' : 'NONE'}`);
  }
});
page.on('response', r => {
  if (r.url().includes('/api/') && r.status() >= 400) {
    requests.push(`  -> ${r.status()} ${r.url().replace('http://localhost:9998', '')}`);
  }
});

// Login
await page.goto('http://localhost:5174/login', { waitUntil: 'networkidle' });
await page.fill('input[type="email"]', 'admin@cmadrid.com');
await page.fill('input[type="password"]', 'admin123');
await page.click('button[type="submit"]');
await page.waitForTimeout(4000);

console.log('URL after login:', page.url());
console.log('--- Requests during login ---');
console.log(requests.slice(0, 20).join('\n'));

// Check token state
const tokState = await page.evaluate(() => ({
  auth_token: !!localStorage.getItem('auth_token'),
  refresh_token: !!localStorage.getItem('refresh_token'),
  token_cookie: document.cookie.includes('token=')
}));
console.log('Token state pre-navigation:', JSON.stringify(tokState));

requests.length = 0;
await page.goto('http://localhost:5174/test-checklist', { waitUntil: 'networkidle' });
await page.waitForTimeout(3000);

console.log('URL after /test-checklist:', page.url());
console.log('--- Requests on /test-checklist ---');
console.log(requests.slice(0, 30).join('\n'));

const tokState2 = await page.evaluate(() => ({
  auth_token: !!localStorage.getItem('auth_token'),
  refresh_token: !!localStorage.getItem('refresh_token'),
  token_cookie: document.cookie.includes('token=')
}));
console.log('Token state after /test-checklist:', JSON.stringify(tokState2));

await browser.close();
