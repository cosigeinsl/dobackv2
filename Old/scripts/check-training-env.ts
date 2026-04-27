/**
 * CI check: Training env vars must be safe for production.
 * Fails if env.example or frontend/env.example contain unsafe values.
 *
 * Run: npx ts-node scripts/check-training-env.ts
 */
import * as fs from 'fs';
import * as path from 'path';

const { logger } = require('./utils/logger');
const ROOT = process.cwd();

function readFileSafe(p: string): string {
    try {
        return fs.readFileSync(p, 'utf8');
    } catch {
        return '';
    }
}

function checkFile(filePath: string, content: string): string[] {
    const errors: string[] = [];
    const lines = content.split('\n');
    for (let i = 0; i < lines.length; i++) {
        const line = lines[i];
        const trimmed = line.trim();
        // Skip comments (lines starting with #)
        if (trimmed.startsWith('#')) continue;
        if (trimmed.startsWith('//')) continue;
        if (trimmed === '') continue;

        if (/^TRAINING_DEV_LOGIN\s*=\s*['"]?true['"]?\s*(?:#|$)/i.test(trimmed)) {
            errors.push(`${filePath}:${i + 1}: TRAINING_DEV_LOGIN=true is unsafe for production. Use false in env.example.`);
        }
        if (/^TRAINING_ADMIN_PIN\s*=\s*['"]?123['"]?\s*(?:#|$)/.test(trimmed)) {
            errors.push(`${filePath}:${i + 1}: TRAINING_ADMIN_PIN=123 is unsafe. Use a strong PIN in production.`);
        }
    }
    return errors;
}

function main(): void {
    const allErrors: string[] = [];
    const files = ['env.example', 'frontend/env.example'];
    for (const f of files) {
        const fullPath = path.join(ROOT, f);
        const content = readFileSafe(fullPath);
        if (content) {
            allErrors.push(...checkFile(fullPath, content));
        }
    }
    if (allErrors.length > 0) {
        logger.error('❌ Training env check FAILED:\n');
        allErrors.forEach((e) => logger.error('  ' + e));
        logger.error('\nFix: set TRAINING_DEV_LOGIN=false and TRAINING_ADMIN_PIN to a strong value in env.example.');
        process.exit(1);
    }
    logger.info('✅ Training env check passed');
}

main();
