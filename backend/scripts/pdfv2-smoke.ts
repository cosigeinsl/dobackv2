import express from 'express';
import request from 'supertest';
import zlib from 'zlib';
import { pdfV2Controller } from '../src/modules/pdfv2/controllers/pdfV2Controller';

function assert(condition: unknown, message: string): void {
    if (!condition) {
        throw new Error(message);
    }
}

function countPages(pdfBuffer: Buffer): number {
    const content = pdfBuffer.toString('latin1');
    const matches = content.match(/\/Type\s*\/Page\b/g);
    return matches?.length ?? 0;
}

function extractPdfSearchCorpus(pdfBuffer: Buffer): string {
    const content = pdfBuffer.toString('latin1');
    const parts: string[] = [content];
    const streamRegex = /stream\r?\n([\s\S]*?)\r?\nendstream/g;

    let match: RegExpExecArray | null;
    while ((match = streamRegex.exec(content)) !== null) {
        const raw = Buffer.from(match[1] || '', 'latin1');

        try {
            parts.push(zlib.inflateSync(raw).toString('latin1'));
        } catch {
            parts.push(raw.toString('latin1'));
        }
    }

    return parts.join('\n');
}

async function main(): Promise<void> {
    const app = express();
    app.get('/download', (req, res, next) => {
        (req as any).user = { id: 'smoke-user', role: 'ADMIN', organizationId: 'smoke-org' };
        (req as any).orgId = 'smoke-org';
        pdfV2Controller.downloadHelloPdf(req as any, res as any).catch(next);
    });

    const response = await request(app).get('/download').buffer();

    assert(response.status === 200, `Código HTTP inesperado: ${response.status}`);
    assert(response.headers['content-type']?.includes('application/pdf'), 'Content-Type no es application/pdf');
    assert(response.headers['x-pdfv2-renderer'], 'No se recibió header X-PDFV2-Renderer');

    const pdfBuffer = Buffer.from(response.body);
    assert(pdfBuffer.subarray(0, 4).toString() === '%PDF', 'El archivo no es un PDF válido (%PDF)');

    const pages = countPages(pdfBuffer);
    assert(pages >= 1, `Número de páginas inválido: ${pages}`);

    const searchCorpus = extractPdfSearchCorpus(pdfBuffer);
    const hasPdfv2Token = /PDFV2/i.test(searchCorpus);
    const hasOkToken = /\bOK\b/i.test(searchCorpus);
    assert(hasPdfv2Token && hasOkToken, 'No se encontró texto esperado dentro del contenido PDF real (PDFV2 OK)');

    process.stdout.write('PDFV2 smoke OK\n');
}

main().catch((error: unknown) => {
    process.stderr.write(`PDFV2 smoke FAIL: ${error instanceof Error ? error.message : String(error)}\n`);
    process.exit(1);
});
