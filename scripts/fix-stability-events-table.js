/**
 * Script para corregir todas las referencias a prisma.stabilityEvent
 * y cambiarlas por prisma.stability_events
 */

const fs = require('fs');
const path = require('path');
const { logger } = require('./utils/logger');

// Directorio del backend
const backendDir = path.join(__dirname, '..', 'backend', 'src');

// Función para procesar un archivo
function processFile(filePath) {
    try {
        const content = fs.readFileSync(filePath, 'utf8');
        const originalContent = content;
        
        // Reemplazar prisma.stabilityEvent por prisma.stability_events
        const newContent = content.replace(/prisma\.stabilityEvent/g, 'prisma.stability_events');
        
        // Solo escribir si hubo cambios
        if (newContent !== originalContent) {
            fs.writeFileSync(filePath, newContent, 'utf8');
            logger.info(`✅ Corregido: ${filePath}`);
            return true;
        }
        
        return false;
    } catch (error) {
        logger.error(`❌ Error procesando ${filePath}:`, error.message);
        return false;
    }
}

// Función para recorrer directorios recursivamente
function processDirectory(dir) {
    let totalFiles = 0;
    let modifiedFiles = 0;
    
    try {
        const items = fs.readdirSync(dir);
        
        for (const item of items) {
            const fullPath = path.join(dir, item);
            const stat = fs.statSync(fullPath);
            
            if (stat.isDirectory()) {
                const result = processDirectory(fullPath);
                totalFiles += result.totalFiles;
                modifiedFiles += result.modifiedFiles;
            } else if (stat.isFile() && item.endsWith('.ts')) {
                totalFiles++;
                if (processFile(fullPath)) {
                    modifiedFiles++;
                }
            }
        }
    } catch (error) {
        logger.error(`❌ Error accediendo al directorio ${dir}:`, error.message);
    }
    
    return { totalFiles, modifiedFiles };
}

// Ejecutar el script
logger.info('🔧 CORRIGIENDO REFERENCIAS A TABLA DE EVENTOS DE ESTABILIDAD');
logger.info('============================================================\n');

logger.info(`📁 Procesando directorio: ${backendDir}`);

const result = processDirectory(backendDir);

logger.info('\n📊 RESUMEN:');
logger.info(`   Total de archivos .ts procesados: ${result.totalFiles}`);
logger.info(`   Archivos modificados: ${result.modifiedFiles}`);

if (result.modifiedFiles > 0) {
    logger.info('\n✅ Corrección completada exitosamente');
    logger.info('💡 Reinicia el backend para aplicar los cambios');
} else {
    logger.info('\n⚠️ No se encontraron archivos que necesiten corrección');
}
