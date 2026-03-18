/**
 * Pistas de revisión multi-tenant: archivos en routes que leen organizationId
 * desde query/body (debe ser excepción; la norma es req.orgId vía requireOrg).
 *
 * Uso: cd backend && npm run audit:tenant-routes-hints
 * Exit 0 siempre; revisar salida manualmente.
 */
import * as fs from 'fs';
import * as path from 'path';

const ROUTES_DIR = path.join(__dirname, '../src/routes');
const PATTERN = /req\.(query|body)\.organizationId/g;

function walkTsFiles(dir: string, out: string[] = []): string[] {
    if (!fs.existsSync(dir)) return out;
    for (const name of fs.readdirSync(dir)) {
        const full = path.join(dir, name);
        if (fs.statSync(full).isDirectory()) {
            walkTsFiles(full, out);
        } else if (name.endsWith('.ts') && !name.endsWith('.d.ts')) {
            out.push(full);
        }
    }
    return out;
}

function main(): void {
    const files = walkTsFiles(ROUTES_DIR);
    const hits: { file: string; matches: number }[] = [];
    for (const file of files) {
        const lines = fs.readFileSync(file, 'utf8').split(/\r?\n/);
        let matches = 0;
        for (const line of lines) {
            const codeOnly = line.includes('//') ? line.slice(0, line.indexOf('//')) : line;
            const m = codeOnly.match(PATTERN);
            if (m) matches += m.length;
        }
        if (matches > 0) {
            hits.push({ file: path.relative(path.join(__dirname, '..'), file), matches });
        }
    }
    console.log('--- audit-tenant-route-hints ---');
    console.log(`Rutas escaneadas: ${files.length}`);
    console.log(`Archivos con req.query|body.organizationId: ${hits.length}`);
    if (hits.length === 0) {
        console.log('OK: ningún match en backend/src/routes (revisar igualmente servicios/workers).');
        return;
    }
    for (const h of hits) {
        console.log(`  ${h.matches}x  ${h.file}`);
    }
    console.log('\nRevisar cada archivo: solo middleware requireOrg o override ADMIN documentado.');
}

main();
