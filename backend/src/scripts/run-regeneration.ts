/**
 * Ejecuta la regeneración completa (datos sesiones + violaciones + KPIs).
 * Invocable desde API o CLI.
 *
 * En producción (Docker): usa node con dist/*.js (sin ts-node).
 * En desarrollo: usa node con dist/*.js si existe, sino npm run (ts-node).
 *
 * Uso CLI: npx ts-node src/scripts/run-regeneration.ts <orgId> [--from-date YYYY-MM-DD]
 * Uso programático: runRegeneration(orgId, { fromDate?: string })
 */

import * as path from 'path';
import * as fs from 'fs';
import { spawn } from 'child_process';
import { logger } from '../utils/logger';

// __dirname en prod = .../backend/dist/src/scripts → ../../.. = backend
const BACKEND_DIR = path.resolve(__dirname, '../../..');
const DIST_SCRIPTS = path.join(BACKEND_DIR, 'dist', 'src', 'scripts');
const DIST_SCRIPTS_ROOT = path.join(BACKEND_DIR, 'dist', 'scripts');

function runNodeScript(
    scriptPath: string,
    args: string[],
    description: string
): Promise<{ success: boolean; output?: string; error?: string }> {
    const absPath = path.resolve(scriptPath);
    logger.info(`▶️ Ejecutando: node ${absPath} ${args.join(' ')}`);
    return new Promise((resolve) => {
        const proc = spawn('node', [absPath, ...args], {
            cwd: BACKEND_DIR,
            stdio: ['ignore', 'pipe', 'pipe'],
            env: { ...process.env, NODE_ENV: process.env.NODE_ENV || 'production' }
        });

        let stdout = '';
        let stderr = '';

        const forwardLine = (s: string, isErr: boolean) => {
            const lines = s.split(/\r?\n/).filter(Boolean);
            for (const line of lines) {
                if (line.trim().length > 0) {
                    (isErr ? logger.warn : logger.info)(`[${description}] ${line}`);
                }
            }
        };

        proc.stdout?.on('data', (chunk) => {
            const s = chunk.toString();
            stdout += s;
            forwardLine(s, false);
        });
        proc.stderr?.on('data', (chunk) => {
            const s = chunk.toString();
            stderr += s;
            forwardLine(s, true);
        });

        proc.on('close', (code) => {
            if (code === 0) {
                logger.info(`✅ ${description} completado`);
                resolve({ success: true, output: stdout });
            } else {
                const errSnippet = (stderr || stdout).trim().slice(-1500);
                logger.error(`❌ ${description} falló (exit ${code})`, { stderr: errSnippet });
                resolve({ success: false, error: stderr || stdout });
            }
        });

        proc.on('error', (err) => {
            logger.error(`❌ Error ejecutando ${description}:`, err);
            resolve({ success: false, error: err.message });
        });
    });
}

const NPM_SCRIPT_MAP: Record<string, string> = {
    'preflight-org': 'preflight:org',
    'postcheck-org': 'postcheck:org',
    'regenerar-datos-sesiones': 'regenerar:datos-sesiones',
    'regenerar-violaciones-velocidad': 'regenerar:violaciones',
    'recalculate-all-kpis': 'recalcular:kpis'
};

function runStep(
    scriptPath: string,
    args: string[],
    description: string
): Promise<{ success: boolean; output?: string; error?: string }> {
    const absPath = path.resolve(scriptPath);
    if (!fs.existsSync(absPath)) {
        logger.error(`❌ Script no encontrado: ${absPath}`);
        return Promise.resolve({
            success: false,
            error: `Script no encontrado: ${absPath}`
        });
    }
    return runNodeScript(absPath, args, description);
    // Fallback: npm run (solo en dev con ts-node, cuando dist no existe)
    const baseName = path.basename(scriptPath, '.js');
    const npmName = NPM_SCRIPT_MAP[baseName];
    if (!npmName) {
        return Promise.resolve({
            success: false,
            error: `Script no encontrado: ${scriptPath} y sin mapeo npm para ${baseName}`
        });
    }
    return new Promise((resolve) => {
        const fullArgs = ['run', npmName, '--', ...args];
        const proc = spawn('npm', fullArgs, {
            cwd: BACKEND_DIR,
            shell: true,
            stdio: ['ignore', 'pipe', 'pipe']
        });
        let stdout = '';
        let stderr = '';
        proc.stdout?.on('data', (chunk) => { stdout += chunk.toString(); });
        proc.stderr?.on('data', (chunk) => { stderr += chunk.toString(); });
        proc.on('close', (code) => {
            if (code === 0) {
                logger.info(`✅ ${description} completado`);
                resolve({ success: true, output: stdout });
            } else {
                logger.error(`❌ ${description} falló (exit ${code})`, { stderr });
                resolve({ success: false, error: stderr || stdout });
            }
        });
        proc.on('error', (err) => {
            logger.error(`❌ Error ejecutando ${description}:`, err);
            resolve({ success: false, error: err.message });
        });
    });
}

export async function runRegeneration(
    organizationId: string,
    options: {
        fromDate?: string;
        concurrency?: number;
        skipPreflight?: boolean;
        skipDatos?: boolean;
    } = {}
): Promise<{ success: boolean; steps: Array<{ name: string; success: boolean; error?: string }> }> {
    const { fromDate, concurrency = 2, skipPreflight = false, skipDatos = false } = options;
    const steps: Array<{ name: string; success: boolean; error?: string }> = [];

    const baseArgs = [organizationId];
    const fromDateArgs = fromDate ? ['--from-date', fromDate] : [];

    logger.info('🔄 Iniciando regeneración completa', { organizationId, fromDate, skipPreflight, skipDatos });

    // 1. Preflight (omitible si ya se validó, p. ej. desde regenerar-datos-sesiones --full)
    if (!skipPreflight) {
        logger.info('▶️ Paso 1/5: Preflight...');
        const preflightPath = path.resolve(DIST_SCRIPTS, 'preflight-org.js');
        const preflight = await runStep(preflightPath, [organizationId], 'Preflight');
        steps.push({ name: 'Preflight', success: preflight.success, error: preflight.error });
        if (!preflight.success) {
            return { success: false, steps };
        }
    } else {
        steps.push({ name: 'Preflight', success: true });
    }

    // 2. Regenerar datos sesiones (omitible si ya se ejecutó, p. ej. desde regenerar-datos-sesiones --full)
    if (!skipDatos) {
        logger.info('▶️ Paso 2/5: Regenerar datos sesiones (segmentos, eventos, geocercas)...');
        const datosArgs = [...baseArgs, '--force', '--skip-violations', ...fromDateArgs];
        const datosPath = path.resolve(DIST_SCRIPTS, 'regenerar-datos-sesiones.js');
        const datos = await runStep(datosPath, datosArgs, 'Regenerar datos sesiones');
        steps.push({ name: 'Regenerar datos sesiones', success: datos.success, error: datos.error });
        if (!datos.success) {
            return { success: false, steps };
        }
    } else {
        steps.push({ name: 'Regenerar datos sesiones', success: true });
    }

    // 3. Regenerar violaciones
    logger.info('▶️ Paso 3/5: Regenerar violaciones de velocidad...');
    const violArgs = [...baseArgs, '--concurrency', String(concurrency), ...fromDateArgs];
    const violPath = path.resolve(DIST_SCRIPTS, 'regenerar-violaciones-velocidad.js');
    const viol = await runStep(violPath, violArgs, 'Regenerar violaciones');
    steps.push({ name: 'Regenerar violaciones', success: viol.success, error: viol.error });
    if (!viol.success) {
        return { success: false, steps };
    }

    // 4. Recalcular KPIs
    logger.info('▶️ Paso 4/5: Recalcular KPIs...');
    const kpisPath = path.resolve(DIST_SCRIPTS_ROOT, 'recalculate-all-kpis.js');
    const kpis = await runStep(kpisPath, [organizationId], 'Recalcular KPIs');
    steps.push({ name: 'Recalcular KPIs', success: kpis.success, error: kpis.error });
    if (!kpis.success) {
        return { success: false, steps };
    }

    // 5. Postcheck
    logger.info('▶️ Paso 5/5: Postcheck...');
    const postcheckPath = path.resolve(DIST_SCRIPTS, 'postcheck-org.js');
    const postcheck = await runStep(postcheckPath, [organizationId], 'Postcheck');
    steps.push({ name: 'Postcheck', success: postcheck.success, error: postcheck.error });

    return {
        success: steps.every((s) => s.success),
        steps
    };
}

// CLI
if (require.main === module) {
    const orgId = process.argv[2];
    const fromDateIdx = process.argv.indexOf('--from-date');
    const fromDate = fromDateIdx >= 0 ? process.argv[fromDateIdx + 1] : undefined;

    if (!orgId) {
        logger.error('Uso: npx ts-node run-regeneration.ts <orgId> [--from-date YYYY-MM-DD]');
        process.exit(1);
    }

    runRegeneration(orgId, { fromDate })
        .then((r) => {
            if (r.success) {
                logger.info('✅ Regeneración completada');
                process.exit(0);
            } else {
                logger.error('❌ Regeneración falló');
                process.exit(1);
            }
        })
        .catch((err) => {
            logger.error('❌ Error:', err);
            process.exit(1);
        });
}
