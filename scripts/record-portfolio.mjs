#!/usr/bin/env node
/**
 * DobackSoft Portfolio — Video Recorder
 *
 * Uses Playwright to navigate the portfolio and record a smooth video.
 * Output: docs/reports/portfolio-video.webm
 *
 * Usage: node scripts/record-portfolio.mjs
 */

import { chromium } from 'playwright';
import { resolve, dirname } from 'path';
import { fileURLToPath } from 'url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(__dirname, '..');
const PORTFOLIO = `file://${resolve(ROOT, 'docs/reports/dobacksoft-portfolio.html')}`;
const VIDEO_DIR = resolve(ROOT, 'docs/reports');

console.log('\n🎬 DobackSoft Portfolio — Video Recorder\n');

const browser = await chromium.launch({ headless: true });
const context = await browser.newContext({
  viewport: { width: 1920, height: 1080 },
  recordVideo: {
    dir: VIDEO_DIR,
    size: { width: 1920, height: 1080 }
  }
});

const page = await context.newPage();

// Helper: smooth scroll to element
async function scrollTo(selector, delay = 2000) {
  await page.evaluate(sel => {
    const el = document.querySelector(sel);
    if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }, selector);
  await page.waitForTimeout(delay);
}

// Helper: slow scroll down by pixels
async function scrollDown(px, duration = 1500) {
  const steps = 30;
  const stepPx = px / steps;
  const stepDelay = duration / steps;
  for (let i = 0; i < steps; i++) {
    await page.evaluate(d => window.scrollBy(0, d), stepPx);
    await page.waitForTimeout(stepDelay);
  }
}

// Helper: pause for reading
async function pause(ms = 3000) {
  await page.waitForTimeout(ms);
}

console.log('   Loading portfolio...');
await page.goto(PORTFOLIO, { waitUntil: 'networkidle' });

// Wait for hero animations
console.log('   Recording hero...');
await pause(4000); // Let counters animate and particles float

// Slowly scroll past hero
console.log('   Scrolling through story...');
await scrollDown(400, 2000);
await pause(1500);

// Section 1: La Historia
await scrollTo('#story', 3000);
await scrollDown(300, 2000);
await pause(2500);
await scrollDown(400, 2500); // Story cards + 10K hours
await pause(3000);

// Section 2: Método
console.log('   Method section...');
await scrollTo('#method', 3000);
await scrollDown(200, 1500);
await pause(2500);

// Section 3: El Proyecto
console.log('   Project section...');
await scrollTo('#project', 3000);
await scrollDown(200, 1500);
await pause(2500);

// Section 4: Transformación
console.log('   Transformation...');
await scrollTo('#transformation', 3500);
await scrollDown(300, 2000);
await pause(3000);

// Section 5: Problemas Resueltos
console.log('   Issues resolved...');
await scrollTo('#issues', 3000);
await scrollDown(200, 1500);
await pause(2500);

// Section 6: Features
console.log('   Features...');
await scrollTo('#features', 3000);
await scrollDown(200, 1500);
await pause(2500);

// Section 7: Horas Verificadas
console.log('   Verified hours...');
await scrollTo('#hours', 3500);
await scrollDown(300, 2000);
await pause(3000);

// Section 8: Timeline
console.log('   Timeline...');
await scrollTo('#timeline', 3000);
await scrollDown(600, 4000); // Long section, scroll slowly
await pause(2000);

// Section 9: Datos
console.log('   Data section...');
await scrollTo('#data', 3000);
await scrollDown(400, 2500);
await pause(2500);

// Section 10: Closing
console.log('   Closing...');
await scrollTo('#closing', 4000);
await pause(3000);

// Scroll back to top slowly for dramatic finish
console.log('   Scrolling back to top...');
await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'smooth' }));
await pause(4000);

// Close and save
console.log('   Saving video...');
await page.close();
await context.close();
await browser.close();

console.log(`\n✅ Video recorded: docs/reports/`);
console.log(`   Look for the .webm file in docs/reports/`);
console.log(`   Convert to MP4 if needed: ffmpeg -i video.webm -c:v libx264 portfolio.mp4\n`);
