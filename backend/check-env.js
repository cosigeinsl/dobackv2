// Verificar variables de entorno
const { logger } = require('./scripts/utils/logger');
logger.info('🔍 Verificando configuración...');

// Verificar DATABASE_URL
const databaseUrl = process.env.DATABASE_URL;
if (databaseUrl) {
    logger.info('✅ DATABASE_URL encontrada');
    logger.info('📊 Tipo de BD:', databaseUrl.includes('postgresql') ? 'PostgreSQL' : 'Otro');
} else {
    logger.info('❌ DATABASE_URL no encontrada');
}

// Verificar directorio de datos
const fs = require('fs');
const path = require('path');

const dataPath = path.join(__dirname, 'data/datosDoback/CMadrid');
if (fs.existsSync(dataPath)) {
    logger.info('✅ Directorio de datos encontrado');
    
    const vehicles = fs.readdirSync(dataPath, { withFileTypes: true })
        .filter(dirent => dirent.isDirectory())
        .map(dirent => dirent.name);
    
    logger.info(`📁 Vehículos: ${vehicles.join(', ')}`);
    
    // Contar archivos
    let totalFiles = 0;
    for (const vehicle of vehicles) {
        const vehiclePath = path.join(dataPath, vehicle);
        for (const type of ['GPS', 'CAN', 'estabilidad', 'rotativo']) {
            const typePath = path.join(vehiclePath, type);
            if (fs.existsSync(typePath)) {
                const files = fs.readdirSync(typePath).filter(f => f.endsWith('.txt'));
                totalFiles += files.length;
            }
        }
    }
    logger.info(`📊 Total archivos: ${totalFiles}`);
    
} else {
    logger.info('❌ Directorio de datos no encontrado');
}

logger.info('✅ Verificación completada');