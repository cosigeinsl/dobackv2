/**
 * Ejecuta la regeneración completa (datos sesiones + violaciones + KPIs).
 * Invocable desde API o CLI.
 *
 * Uso CLI: npx ts-node src/scripts/run-regeneration.ts <orgId> [--from-date YYYY-MM-DD]
 * Uso programático: runRegeneration(orgId, { fromDate?: string })
 */

import * as path from 'path';
import { spawn } from 'child_process';
import { logger } from '../utils/logger';

const BACKEND_DIR = path.resolve(__dirname, '../..');

function runNpmScript(
    scriptName: string,
    args: string[],
    description: string
): Promise<{ success: boolean; output?: string; error?: string }> {
    return new Promise((resolve) => {
        const fullArgs = ['run', scriptName, '--', ...args];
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
    options: { fromDate?: string; concurrency?: number } = {}
): Promise<{ success: boolean; steps: Array<{ name: string; success: boolean; error?: string }> }> {
    const { fromDate, concurrency = 2 } = options;
    const steps: Array<{ name: string; success: boolean; error?: string }> = [];

    const baseArgs = [organizationId];
    const fromDateArgs = fromDate ? ['--from-date', fromDate] : [];

    logger.info('🔄 Iniciando regeneración completa', { organizationId, fromDate });

    // 1. Preflight
    const preflight = await runNpmScript(
        'preflight:org',
        [organizationId],
        'Preflight'
    );
    steps.push({ name: 'Preflight', success: preflight.success, error: preflight.error });
    if (!preflight.success) {
        return { success: false, steps };
    }

    // 2. Regenerar datos sesiones
    const datosArgs = [...baseArgs, '--force', '--skip-violations', ...fromDateArgs];
    const datos = await runNpmScript(
        'regenerar:datos-sesiones',
        datosArgs,
        'Regenerar datos sesiones'
    );
    steps.push({ name: 'Regenerar datos sesiones', success: datos.success, error: datos.error });
    if (!datos.success) {
        return { success: false, steps };
    }

    // 3. Regenerar violaciones
    const violArgs = [...baseArgs, '--concurrency', String(concurrency), ...fromDateArgs];
    const viol = await runNpmScript(
        'regenerar:violaciones',
        violArgs,
        'Regenerar violaciones'
    );
    steps.push({ name: 'Regenerar violaciones', success: viol.success, error: viol.error });
    if (!viol.success) {
        return { success: false, steps };
    }

    // 4. Recalcular KPIs
    const kpis = await runNpmScript(
        'recalcular:kpis',
        [organizationId],
        'Recalcular KPIs'
    );
    steps.push({ name: 'Recalcular KPIs', success: kpis.success, error: kpis.error });
    if (!kpis.success) {
        return { success: false, steps };
    }

    // 5. Postcheck
    const postcheck = await runNpmScript(
        'postcheck:org',
        [organizationId],
        'Postcheck'
    );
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
