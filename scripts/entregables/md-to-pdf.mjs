#!/usr/bin/env node
/**
 * Convierte los entregables en Markdown del paquete del día a PDF profesional.
 *
 * Uso:
 *   node scripts/entregables/md-to-pdf.mjs <fecha>
 *   node scripts/entregables/md-to-pdf.mjs 2026-04-23
 *   node scripts/entregables/md-to-pdf.mjs            # usa la fecha de hoy
 *
 * Convierte todos los ficheros `.md` del paquete
 * `docs/entregables/antonio-hermoso/<fecha>/` a `.pdf` con el mismo nombre base.
 */
import { readFileSync, readdirSync, statSync } from 'node:fs';
import path from 'node:path';
import { marked } from '../../backend/node_modules/marked/lib/marked.esm.js';
import puppeteer from '../../backend/node_modules/puppeteer/lib/esm/puppeteer/puppeteer.js';

const REPO_ROOT = path.resolve(new URL(import.meta.url).pathname, '../../..');
const fecha = process.argv[2] || new Date().toISOString().slice(0, 10);
const PAQUETE = path.join(REPO_ROOT, 'docs/entregables/antonio-hermoso', fecha);

if (!statSync(PAQUETE, { throwIfNoEntry: false })?.isDirectory()) {
  console.error(`ERROR: no existe el paquete ${PAQUETE}`);
  process.exit(1);
}

const CHROME = '/Users/antoniohermoso/.cache/puppeteer/chrome/mac_arm-147.0.7727.57/chrome-mac-arm64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing';

const TITULOS = {
  'diario-revision-datos': (f) => `E1 — Revisión diaria de datos · ${f}`,
  'informe-semanal': (f, n) => `E2 — Informe semanal de actividad · W${n} (${f})`,
  'historico-consolidado': (f) => `Informe histórico consolidado · CMadrid (${f})`,
};

const CSS = `
  @page { size: A4; margin: 20mm 18mm 18mm 18mm; }
  body { font-family: -apple-system, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif; color: #1a1a1a; line-height: 1.5; font-size: 10.5pt; }
  h1 { font-size: 18pt; margin: 0 0 4pt 0; color: #0b3d91; border-bottom: 2px solid #0b3d91; padding-bottom: 4pt; }
  h2 { font-size: 13pt; margin: 14pt 0 6pt 0; color: #0b3d91; border-bottom: 1px solid #cbd5e1; padding-bottom: 2pt; page-break-after: avoid; }
  h3 { font-size: 11pt; margin: 10pt 0 4pt 0; color: #334155; page-break-after: avoid; }
  p, li { font-size: 10pt; }
  strong { color: #0b3d91; }
  code { background: #f1f5f9; padding: 0 3px; border-radius: 3px; font-family: 'SF Mono', Menlo, Consolas, monospace; font-size: 9pt; }
  table { border-collapse: collapse; width: 100%; margin: 8pt 0; font-size: 9pt; page-break-inside: avoid; }
  th, td { border: 1px solid #cbd5e1; padding: 4pt 6pt; text-align: left; vertical-align: top; }
  th { background: #e2e8f0; color: #0b3d91; font-weight: 600; }
  tr:nth-child(even) td { background: #f8fafc; }
  ul, ol { padding-left: 18pt; margin: 4pt 0; }
  li { margin: 2pt 0; }
  blockquote { border-left: 3px solid #0b3d91; padding-left: 10pt; margin: 8pt 0; color: #475569; }
  hr { border: none; border-top: 1px solid #cbd5e1; margin: 12pt 0; }
`;

function tituloFor(baseName) {
  if (baseName.startsWith('informe-semanal')) {
    const nn = baseName.match(/W(\d+)/)?.[1] || '';
    return TITULOS['informe-semanal'](fecha, nn);
  }
  if (baseName === 'historico-consolidado') return TITULOS['historico-consolidado'](fecha);
  if (baseName === 'diario-revision-datos') return TITULOS['diario-revision-datos'](fecha);
  return `${baseName} · ${fecha}`;
}

async function run() {
  const mdFiles = readdirSync(PAQUETE)
    .filter((f) => f.endsWith('.md') && f !== 'README.md');

  if (mdFiles.length === 0) {
    console.error('No hay ficheros .md canónicos en el paquete');
    process.exit(1);
  }

  const browser = await puppeteer.launch({
    headless: 'new',
    executablePath: CHROME,
    args: ['--no-sandbox'],
  });

  for (const f of mdFiles) {
    const baseName = path.basename(f, '.md');
    const mdPath = path.join(PAQUETE, f);
    const pdfPath = path.join(PAQUETE, `${baseName}.pdf`);
    const title = tituloFor(baseName);
    const md = readFileSync(mdPath, 'utf8');
    const htmlBody = marked.parse(md);
    const html = `<!doctype html><html lang="es"><head><meta charset="utf-8"><title>${title}</title><style>${CSS}</style></head><body>${htmlBody}</body></html>`;
    const page = await browser.newPage();
    await page.setContent(html, { waitUntil: 'domcontentloaded', timeout: 15000 });
    await page.pdf({
      path: pdfPath,
      format: 'A4',
      printBackground: true,
      margin: { top: '20mm', right: '18mm', bottom: '18mm', left: '18mm' },
      displayHeaderFooter: true,
      headerTemplate: `<div style="font-size:8pt;color:#64748b;width:100%;padding:0 18mm;display:flex;justify-content:space-between;"><span>${title}</span><span>DobackSoft V3 · CMadrid</span></div>`,
      footerTemplate: `<div style="font-size:8pt;color:#64748b;width:100%;padding:0 18mm;display:flex;justify-content:space-between;"><span>Antonio Hermoso · ${fecha}</span><span>Página <span class="pageNumber"></span> / <span class="totalPages"></span></span></div>`,
    });
    await page.close();
    console.log(`OK ${baseName}.pdf`);
  }
  await browser.close();
}

run().catch((e) => { console.error(e); process.exit(1); });
