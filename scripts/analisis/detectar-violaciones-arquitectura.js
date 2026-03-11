#!/usr/bin/env node

/**
 * 🔍 DETECTOR DE VIOLACIONES DE ARQUITECTURA - DOBACKSOFT
 * 
 * Script automático para detectar violaciones de las reglas de arquitectura:
 * - URLs hardcodeadas (excepto en tests y scripts de desarrollo)
 * - logger.info en código core (excepto en tests y scripts)
 * - Falta de logger imports
 * - organizationId no filtrado (TODO)
 * 
 * Uso:
 *   node scripts/analisis/detectar-violaciones-arquitectura.js
 *   node scripts/analisis/detectar-violaciones-arquitectura.js --json
 *   node scripts/analisis/detectar-violaciones-arquitectura.js --fix
 */

const fs = require('fs');
const path = require('path');
const { logger } = require('../utils/logger');

// ============================================================================
// CONFIGURACIÓN
// ============================================================================

const CONFIG = {
    // Directorios a escanear
    scanDirs: [
        'frontend/src',
        'backend/src'
    ],

    // Directorios a excluir
    excludeDirs: [
        'node_modules',
        'dist',
        'build',
        '.git',
        'coverage',
        'test',
        'tests',
        '__tests__',
        'scripts',
        'backup',
        'historico'
    ],

    // Archivos a excluir
    excludeFiles: [
        '.test.ts',
        '.test.tsx',
        '.spec.ts',
        '.spec.tsx',
        '.test.js',
        '.spec.js',
        'setupTests',
        'test-utils',
        'mock'
    ],

    // Extensiones válidas
    validExtensions: ['.ts', '.tsx', '.js', '.jsx'],

    // Patrones de URLs a detectar (excepto las permitidas)
    urlPatterns: [
        /http:\/\/localhost:\d+/g,
        /https?:\/\/[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}[^\s\'"]*(?=['"\s])/g
    ],

    // URLs permitidas (externas, CDN, etc.)
    allowedUrls: [
        'https://api.tomtom.com',
        'https://api.openstreetmap.org',
        'https://nominatim.openstreetmap.org',
        'https://unpkg.com/leaflet',
        'https://cdnjs.cloudflare.com/ajax/libs/leaflet',
        'https://raw.githubusercontent.com/pointhi/leaflet-color-markers',
        'http://www.w3.org',
        'http://json-schema.org',
        'http://alembic.zzzcomputing.com'
    ],

    // Patrones de console
    consolePatterns: [
        /console\.(log|error|warn|info|debug)\s*\(/g
    ]
};

// ============================================================================
// ESTADO GLOBAL
// ============================================================================

const violations = {
    hardcodedUrls: [],
    consoleUsage: [],
    missingLogger: [],
    summary: {
        totalFiles: 0,
        scannedFiles: 0,
        filesWithViolations: 0
    }
};

// ============================================================================
// UTILIDADES
// ============================================================================

/**
 * Verifica si una ruta debe ser excluida
 */
function shouldExclude(filePath) {
    const normalizedPath = filePath.replace(/\\/g, '/');
    
    // Excluir directorios
    for (const dir of CONFIG.excludeDirs) {
        if (normalizedPath.includes(`/${dir}/`) || normalizedPath.includes(`/${dir}`)) {
            return true;
        }
    }
    
    // Excluir archivos específicos
    for (const pattern of CONFIG.excludeFiles) {
        if (normalizedPath.includes(pattern)) {
            return true;
        }
    }
    
    return false;
}

/**
 * Verifica si la extensión es válida
 */
function hasValidExtension(filePath) {
    const ext = path.extname(filePath);
    return CONFIG.validExtensions.includes(ext);
}

/**
 * Verifica si una URL está en la lista de permitidas
 */
function isAllowedUrl(url) {
    return CONFIG.allowedUrls.some(allowed => url.startsWith(allowed));
}

/**
 * Detecta URLs hardcodeadas en el contenido
 */
function detectHardcodedUrls(content, filePath) {
    const lines = content.split('\n');
    const found = [];
    
    lines.forEach((line, index) => {
        // Ignorar comentarios
        if (line.trim().startsWith('//') || line.trim().startsWith('*') || line.trim().startsWith('/*')) {
            return;
        }
        
        // Buscar URLs
        for (const pattern of CONFIG.urlPatterns) {
            const matches = line.matchAll(pattern);
            for (const match of matches) {
                const url = match[0];
                
                // Verificar si es una URL permitida
                if (!isAllowedUrl(url)) {
                    found.push({
                        file: filePath,
                        line: index + 1,
                        content: line.trim(),
                        url: url,
                        type: 'hardcoded_url'
                    });
                }
            }
        }
    });
    
    return found;
}

/**
 * Detecta uso de console en el contenido
 */
function detectConsoleUsage(content, filePath) {
    const lines = content.split('\n');
    const found = [];
    
    lines.forEach((line, index) => {
        // Ignorar comentarios
        if (line.trim().startsWith('//') || line.trim().startsWith('*') || line.trim().startsWith('/*')) {
            return;
        }
        
        // Buscar console
        for (const pattern of CONFIG.consolePatterns) {
            if (pattern.test(line)) {
                found.push({
                    file: filePath,
                    line: index + 1,
                    content: line.trim(),
                    type: 'console_usage'
                });
            }
        }
    });
    
    return found;
}

/**
 * Verifica si el archivo importa logger cuando usa console
 */
function checkLoggerImport(content, hasConsole) {
    if (!hasConsole) return true;
    
    const hasLoggerImport = /import.*logger.*from.*['"](\.\.\/)*utils\/logger['"]/.test(content);
    return hasLoggerImport;
}

/**
 * Escanea un archivo
 */
function scanFile(filePath) {
    violations.summary.totalFiles++;
    
    // Verificar si debe ser excluido
    if (shouldExclude(filePath) || !hasValidExtension(filePath)) {
        return;
    }
    
    violations.summary.scannedFiles++;
    
    try {
        const content = fs.readFileSync(filePath, 'utf-8');
        
        // Detectar violaciones
        const urlViolations = detectHardcodedUrls(content, filePath);
        const consoleViolations = detectConsoleUsage(content, filePath);
        
        // Verificar import de logger
        const hasConsole = consoleViolations.length > 0;
        const hasLogger = checkLoggerImport(content, hasConsole);
        
        // Agregar al reporte
        if (urlViolations.length > 0) {
            violations.hardcodedUrls.push(...urlViolations);
        }
        
        if (consoleViolations.length > 0) {
            violations.consoleUsage.push(...consoleViolations);
            
            if (!hasLogger) {
                violations.missingLogger.push({
                    file: filePath,
                    type: 'missing_logger_import'
                });
            }
        }
        
        // Actualizar resumen
        if (urlViolations.length > 0 || consoleViolations.length > 0) {
            violations.summary.filesWithViolations++;
        }
        
    } catch (error) {
        logger.error(`Error escaneando ${filePath}:`, error.message);
    }
}

/**
 * Escanea un directorio recursivamente
 */
function scanDirectory(dirPath) {
    if (!fs.existsSync(dirPath)) {
        logger.error(`Directorio no existe: ${dirPath}`);
        return;
    }
    
    const entries = fs.readdirSync(dirPath, { withFileTypes: true });
    
    for (const entry of entries) {
        const fullPath = path.join(dirPath, entry.name);
        
        if (entry.isDirectory()) {
            if (!shouldExclude(fullPath)) {
                scanDirectory(fullPath);
            }
        } else if (entry.isFile()) {
            scanFile(fullPath);
        }
    }
}

/**
 * Genera reporte en formato texto
 */
function generateTextReport() {
    logger.info('\n' + '='.repeat(80));
    logger.info('🔍 REPORTE DE VIOLACIONES DE ARQUITECTURA - DOBACKSOFT');
    logger.info('='.repeat(80) + '\n');
    
    // Resumen
    logger.info('📊 RESUMEN:');
    logger.info(`   Archivos totales:         ${violations.summary.totalFiles}`);
    logger.info(`   Archivos escaneados:      ${violations.summary.scannedFiles}`);
    logger.info(`   Archivos con violaciones: ${violations.summary.filesWithViolations}`);
    logger.info(`   URLs hardcodeadas:        ${violations.hardcodedUrls.length}`);
    logger.info(`   Uso de console:           ${violations.consoleUsage.length}`);
    logger.info(`   Sin import de logger:     ${violations.missingLogger.length}`);
    logger.info('');
    
    // URLs hardcodeadas
    if (violations.hardcodedUrls.length > 0) {
        logger.info('🚨 URLs HARDCODEADAS:\n');
        
        const byFile = {};
        violations.hardcodedUrls.forEach(v => {
            if (!byFile[v.file]) byFile[v.file] = [];
            byFile[v.file].push(v);
        });
        
        Object.entries(byFile).forEach(([file, items]) => {
            logger.info(`   📄 ${file}:`);
            items.forEach(item => {
                logger.info(`      Línea ${item.line}: ${item.url}`);
            });
            logger.info('');
        });
    }
    
    // Console usage
    if (violations.consoleUsage.length > 0) {
        logger.info('⚠️  USO DE CONSOLE (primeros 20):\n');
        
        const byFile = {};
        violations.consoleUsage.slice(0, 20).forEach(v => {
            if (!byFile[v.file]) byFile[v.file] = [];
            byFile[v.file].push(v);
        });
        
        Object.entries(byFile).forEach(([file, items]) => {
            logger.info(`   📄 ${file}:`);
            items.forEach(item => {
                logger.info(`      Línea ${item.line}`);
            });
            logger.info('');
        });
        
        if (violations.consoleUsage.length > 20) {
            logger.info(`   ... y ${violations.consoleUsage.length - 20} más\n`);
        }
    }
    
    // Missing logger
    if (violations.missingLogger.length > 0) {
        logger.info('📝 ARCHIVOS SIN IMPORT DE LOGGER:\n');
        violations.missingLogger.forEach(v => {
            logger.info(`   - ${v.file}`);
        });
        logger.info('');
    }
    
    logger.info('='.repeat(80));
    logger.info('');
    
    // Conclusión
    if (violations.summary.filesWithViolations === 0) {
        logger.info('✅ No se encontraron violaciones. ¡Excelente trabajo!');
    } else {
        logger.info('❌ Se encontraron violaciones. Revisa el reporte anterior.');
        logger.info('');
        logger.info('💡 Para corregir automáticamente (próximamente):');
        logger.info('   node scripts/analisis/detectar-violaciones-arquitectura.js --fix');
    }
    
    logger.info('');
}

/**
 * Genera reporte en formato JSON
 */
function generateJsonReport() {
    logger.info(JSON.stringify(violations, null, 2));
}

// ============================================================================
// MAIN
// ============================================================================

function main() {
    const args = process.argv.slice(2);
    const jsonOutput = args.includes('--json');
    const fixMode = args.includes('--fix');
    
    if (fixMode) {
        logger.info('❌ Modo --fix aún no implementado');
        logger.info('💡 Usa el script manual por ahora');
        process.exit(1);
    }
    
    // Escanear directorios
    for (const dir of CONFIG.scanDirs) {
        if (fs.existsSync(dir)) {
            scanDirectory(dir);
        }
    }
    
    // Generar reporte
    if (jsonOutput) {
        generateJsonReport();
    } else {
        generateTextReport();
    }
    
    // Exit code
    process.exit(violations.summary.filesWithViolations > 0 ? 1 : 0);
}

// Ejecutar
if (require.main === module) {
    main();
}

module.exports = { scanFile, scanDirectory, violations };































