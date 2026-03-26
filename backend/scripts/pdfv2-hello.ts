import fs from 'fs';
import path from 'path';
import { pdfV2Engine } from '../src/modules/pdfv2/engine/pdfV2Engine';

async function main(): Promise<void> {
    const { buffer, renderer } = await pdfV2Engine.generateHelloPdf();
    const outDir = path.resolve(process.cwd(), 'reports', 'pdfv2');
    fs.mkdirSync(outDir, { recursive: true });
    const filePath = path.join(outDir, `pdfv2-hello-${Date.now()}.pdf`);
    fs.writeFileSync(filePath, buffer);
    process.stdout.write(`${filePath} [renderer=${renderer}]\n`);
}

main().catch((error: unknown) => {
    process.stderr.write(`pdfv2-hello error: ${error instanceof Error ? error.message : String(error)}\n`);
    process.exit(1);
});
