const { logger } = require('./scripts/utils/logger');
const FormData = require('form-data');
const fs = require('fs');
const path = require('path');

logger.info('🧪 TEST FINAL - SUBIDA REAL DE SESIÓN');
logger.info('='.repeat(50));

async function testUpload() {
    const basePath = 'backend/data/datosDoback/CMadrid - copia';
    const files = {
        GPS: path.join(basePath, 'GPS_DOBACK022_20250710_0.txt'),
        CAN: path.join(basePath, 'CAN_DOBACK022_20250710_0_TRADUCIDO.csv'),
        ESTABILIDAD: path.join(basePath, 'ESTABILIDAD_DOBACK022_20250710_0.txt'),
        ROTATIVO: path.join(basePath, 'ROTATIVO_DOBACK022_20250710_0.txt')
    };

    // Verificar archivos
    logger.info('📁 Verificando archivos...');
    for (const [type, filePath] of Object.entries(files)) {
        if (fs.existsSync(filePath)) {
            const stats = fs.statSync(filePath);
            logger.info(`✅ ${type}: ${filePath} (${(stats.size / 1024).toFixed(1)} KB)`);
        } else {
            logger.info(`❌ ${type}: NO ENCONTRADO - ${filePath}`);
            return;
        }
    }

    logger.info('\n🚀 RECOMENDACIONES PARA PRUEBA MANUAL:');
    logger.info('='.repeat(50));
    
    logger.info('1. Asegúrate de que el backend esté ejecutándose:');
    logger.info('   cd backend && npm run dev');
    
    logger.info('\n2. Usa Postman o curl para probar:');
    logger.info('   URL: http://localhost:3001/api/sesion/upload');
    logger.info('   Method: POST');
    logger.info('   Headers:');
    logger.info('     - Content-Type: multipart/form-data');
    logger.info('     - Authorization: Bearer <tu-jwt-token>');
    
    logger.info('\n3. Form Data:');
    logger.info('   - vehicleId: doback022');
    logger.info('   - stabilityFile: backend/data/datosDoback/CMadrid - copia/ESTABILIDAD_DOBACK022_20250710_0.txt');
    logger.info('   - canFile: backend/data/datosDoback/CMadrid - copia/CAN_DOBACK022_20250710_0_TRADUCIDO.csv');
    logger.info('   - gpsFile: backend/data/datosDoback/CMadrid - copia/GPS_DOBACK022_20250710_0.txt');
    logger.info('   - rotativoFile: backend/data/datosDoback/CMadrid - copia/ROTATIVO_DOBACK022_20250710_0.txt');
    
    logger.info('\n4. Ejemplo de comando curl:');
    logger.info(`curl -X POST http://localhost:3001/api/sesion/upload \\`);
    logger.info(`  -H "Authorization: Bearer TU_JWT_TOKEN_AQUI" \\`);
    logger.info(`  -F "vehicleId=doback022" \\`);
    logger.info(`  -F "stabilityFile=@${files.ESTABILIDAD}" \\`);
    logger.info(`  -F "canFile=@${files.CAN}" \\`);
    logger.info(`  -F "gpsFile=@${files.GPS}" \\`);
    logger.info(`  -F "rotativoFile=@${files.ROTATIVO}"`);
    
    logger.info('\n📊 RESULTADOS ESPERADOS:');
    logger.info('='.repeat(50));
    logger.info('✅ Status: 200 OK');
    logger.info('✅ GPS: ~900+ puntos válidos (con correcciones aplicadas)');
    logger.info('✅ CAN: Cientos de puntos válidos');
    logger.info('✅ ESTABILIDAD: Miles de puntos válidos');
    logger.info('✅ ROTATIVO: Decenas de puntos válidos');
    logger.info('✅ Correcciones aplicadas:');
    logger.info('   - Timestamps GPS malformados corregidos');
    logger.info('   - Desfase de tiempo GPS (+2 horas) corregido');
    logger.info('   - Coordenadas GPS corruptas reparadas');
    logger.info('   - Velocidades anómalas detectadas');
    
    logger.info('\n🔧 LOGS A OBSERVAR:');
    logger.info('='.repeat(50));
    logger.info('En el backend deberías ver logs como:');
    logger.info('🔧 GPS timestamp corregido línea X: "06:20:2." -> "06:20:20"');
    logger.info('⏰ GPS desfase corregido línea X: +2h -> "08:20:20"');
    logger.info('🔧 GPS latitud corrupta línea X: "402960.1000000" -> "40.4960100"');
    logger.info('🔧 GPS longitud corrupta línea X: "-35774.5500000" -> "-3.5774550"');
    logger.info('⚠️ GPS velocidad anómala línea X: 544.86 km/h');
    
    logger.info('\n🎯 PRÓXIMOS PASOS SI FUNCIONA:');
    logger.info('='.repeat(50));
    logger.info('1. Verificar en la base de datos que los datos se guardaron');
    logger.info('2. Probar el frontend SubirSesion.tsx');
    logger.info('3. Verificar que el dashboard muestre los datos correctamente');
    logger.info('4. Aplicar las mismas correcciones a los otros archivos del proyecto');
    
    logger.info('\n✅ TEST PREPARADO - EJECUTA LA SUBIDA MANUAL');
}

testUpload().catch((e) => logger.error(e)); 