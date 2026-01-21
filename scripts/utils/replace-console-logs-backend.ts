/**
 * Script para reemplazar console.log por logger en backend
 * 
 * Uso: npx ts-node scripts/utils/replace-console-logs-backend.ts
 */

import * as fs from 'fs';
import * as path from 'path';
import { glob } from 'glob';

const BACKEND_SRC = path.join(__dirname, '../../backend/src');

// Patrones de reemplazo
const replacements = [
    {
        pattern: /console\.log\(/g,
        replacement: 'logger.info(',
        level: 'info'
    },
    {
        pattern: /console\.error\(/g,
        replacement: 'logger.error(',
        level: 'error'
    },
    {
        pattern: /console\.warn\(/g,
        replacement: 'logger.warn(',
        level: 'warn'
    },
    {
        pattern: /console\.debug\(/g,
        replacement: 'logger.debug(',
        level: 'debug'
    }
];

async function processFile(filePath: string): Promise<{ replaced: number; hasLogger: boolean }> {
    let content = fs.readFileSync(filePath, 'utf-8');
    const originalContent = content;
    let replaced = 0;
    let hasLogger = false;

    // Verificar si ya tiene logger importado
    const hasLoggerImport = /import.*logger.*from.*['"]/i.test(content) || 
                           /import.*createLogger.*from.*['"]/i.test(content) ||
                           /from.*['"]\.\.\/.*logger['"]/i.test(content);

    // Si no tiene logger, añadir import
    if (!hasLoggerImport && (content.includes('console.log') || content.includes('console.error') || 
        content.includes('console.warn') || content.includes('console.debug'))) {
        
        // Determinar ruta relativa a utils/logger.ts
        const relativePath = path.relative(path.dirname(filePath), path.join(BACKEND_SRC, 'utils', 'logger.ts'));
        const importPath = relativePath.replace(/\\/g, '/').replace(/\.ts$/, '');
        const normalizedPath = importPath.startsWith('.') ? importPath : `./${importPath}`;
        
        // Añadir import después de otros imports
        const importMatch = content.match(/(import\s+.*?from\s+['"].*?['"];?\s*\n)+/);
        if (importMatch) {
            const lastImport = importMatch[0].trim().split('\n').pop() || '';
            const insertIndex = content.indexOf(lastImport) + lastImport.length;
            content = content.slice(0, insertIndex) + 
                     `\nimport { createLogger } from '${normalizedPath}';\n` +
                     `const logger = createLogger('${path.basename(filePath, '.ts')}');\n` +
                     content.slice(insertIndex);
        } else {
            // Si no hay imports, añadir al inicio
            content = `import { createLogger } from '${normalizedPath}';\nconst logger = createLogger('${path.basename(filePath, '.ts')}');\n\n${content}`;
        }
        hasLogger = true;
    } else if (hasLoggerImport) {
        hasLogger = true;
    }

    // Reemplazar console.log, console.error, console.warn, console.debug
    for (const { pattern, replacement } of replacements) {
        const matches = content.match(pattern);
        if (matches) {
            content = content.replace(pattern, replacement);
            replaced += matches.length;
        }
    }

    // Solo escribir si hubo cambios
    if (content !== originalContent) {
        fs.writeFileSync(filePath, content, 'utf-8');
    }

    return { replaced, hasLogger };
}

async function main() {
    console.log('🔍 Buscando archivos con console.log en backend/src/...\n');

    // Buscar todos los archivos TypeScript en backend/src
    const files = await glob('**/*.ts', {
        cwd: BACKEND_SRC,
        ignore: ['**/*.test.ts', '**/*.spec.ts', '**/node_modules/**', '**/dist/**']
    });

    let totalReplaced = 0;
    let filesProcessed = 0;
    const results: Array<{ file: string; replaced: number; hasLogger: boolean }> = [];

    for (const file of files) {
        const filePath = path.join(BACKEND_SRC, file);
        
        // Verificar si el archivo tiene console.log
        const content = fs.readFileSync(filePath, 'utf-8');
        if (content.includes('console.log') || content.includes('console.error') || 
            content.includes('console.warn') || content.includes('console.debug')) {
            
            const result = await processFile(filePath);
            if (result.replaced > 0) {
                results.push({ file, replaced: result.replaced, hasLogger: result.hasLogger });
                totalReplaced += result.replaced;
                filesProcessed++;
                console.log(`✅ ${file}: ${result.replaced} reemplazos`);
            }
        }
    }

    console.log(`\n📊 Resumen:`);
    console.log(`   Archivos procesados: ${filesProcessed}`);
    console.log(`   Total reemplazos: ${totalReplaced}`);
    console.log(`\n✅ Proceso completado`);
}

main().catch(console.error);
