import fs from 'fs';
import path from 'path';

/**
 * Raíz del paquete backend (donde está package.json dobacksoft-backend).
 * Funciona con código compilado en dist/src/* y con ts-node desde src/*.
 */
export function getBackendRoot(): string {
    let dir = __dirname;
    for (let i = 0; i < 12; i++) {
        const pkgPath = path.join(dir, 'package.json');
        if (fs.existsSync(pkgPath)) {
            try {
                const raw = fs.readFileSync(pkgPath, 'utf8');
                const pkg = JSON.parse(raw) as { name?: string };
                if (pkg.name === 'dobacksoft-backend') {
                    return dir;
                }
            } catch {
                /* ignore */
            }
        }
        const parent = path.dirname(dir);
        if (parent === dir) {
            break;
        }
        dir = parent;
    }
    return process.cwd();
}
