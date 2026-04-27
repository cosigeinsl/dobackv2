/**
 * Script para generar PDF desde Markdown.
 * Uso: npx ts-node scripts/md-to-pdf.ts <ruta.md>
 */
import * as fs from 'fs';
import * as path from 'path';
import { marked } from 'marked';
import puppeteer from 'puppeteer';

function mdToHtml(md: string): string {
  const body = marked.parse(md, { async: false }) as string;
  const style = `
    body { font-family: 'Segoe UI', Arial, sans-serif; font-size: 12pt; line-height: 1.5; max-width: 800px; margin: 40px; }
    h1 { font-size: 18pt; margin-top: 24px; }
    h2 { font-size: 15pt; margin-top: 20px; }
    h3 { font-size: 13pt; margin-top: 16px; }
    table { border-collapse: collapse; margin: 12px 0; width: 100%; }
    td, th { border: 1px solid #ccc; padding: 6px; text-align: left; }
    th { background: #f0f0f0; }
    hr { margin: 20px 0; border: none; border-top: 1px solid #ccc; }
    ul, ol { margin: 8px 0; padding-left: 24px; }
    p { margin: 8px 0; }
  `;
  return `<!DOCTYPE html><html><head><meta charset="utf-8"><style>${style}</style></head><body>${body}</body></html>`;
}

async function main() {
  const mdPath = process.argv[2] || path.join(__dirname, '../../docs/AUDITORIA/RESUMEN-INFORME-DOBACK024-CLIENTE-V2.md');
  const absPath = path.resolve(mdPath);
  if (!fs.existsSync(absPath)) {
    console.error('Archivo no encontrado:', absPath);
    process.exit(1);
  }
  const md = fs.readFileSync(absPath, 'utf-8');
  const html = mdToHtml(md);
  const outPath = absPath.replace(/\.md$/i, '.pdf');
  const browser = await puppeteer.launch({ headless: 'new' });
  try {
    const page = await browser.newPage();
    await page.setContent(html, { waitUntil: 'networkidle0' });
    await page.pdf({
      path: outPath,
      format: 'A4',
      margin: { top: '20mm', right: '20mm', bottom: '20mm', left: '20mm' }
    });
    console.log('PDF generado:', outPath);
  } finally {
    await browser.close();
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
