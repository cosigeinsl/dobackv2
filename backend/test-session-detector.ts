/**
 * TEST: SessionDetector
 * 
 * Prueba rápida para verificar que el detector funciona con archivos reales
 */

import fs
const { logger } = require('./scripts/utils/logger'); from 'fs';
import path from 'path';
import { SessionDetector } from './src/services/upload/SessionDetector';

async function main() {
    logger.info('🧪 TEST: SessionDetector con archivos reales\n');

    // Rutas a archivos reales
    const estabilidadPath = path.join(__dirname, 'data/datosDoback/CMadrid/doback024/estabilidad/ESTABILIDAD_DOBACK024_20250930.txt');
    const gpsPath = path.join(__dirname, 'data/datosDoback/CMadrid/doback024/GPS/GPS_DOBACK024_20250930.txt');
    const rotativoPath = path.join(__dirname, 'data/datosDoback/CMadrid/doback024/ROTATIVO/ROTATIVO_DOBACK024_20250930.txt');

    // Test ESTABILIDAD
    logger.info('📊 Test ESTABILIDAD:');
    const estContent = fs.readFileSync(estabilidadPath, 'utf8');
    const estResult = SessionDetector.detectSessions(estContent, 'ESTABILIDAD', 'ESTABILIDAD_DOBACK024_20250930.txt');

    logger.info(`   Total líneas: ${estResult.totalLines}`);
    logger.info(`   Líneas válidas: ${estResult.validLines}`);
    logger.info(`   Sesiones detectadas: ${estResult.sessions.length}`);

    if (estResult.sessions.length > 0) {
        estResult.sessions.forEach((s, i) => {
            logger.info(`   Sesión ${i + 1}: ${s.startTime.toLocaleTimeString()} - ${s.endTime.toLocaleTimeString()} (${s.measurementCount} mediciones)`);
        });
    }

    if (estResult.errors.length > 0) {
        logger.info(`   ❌ Errores: ${estResult.errors.join(', ')}`);
    }

    // Test GPS
    logger.info('\n📍 Test GPS:');
    const gpsContent = fs.readFileSync(gpsPath, 'utf8');
    const gpsResult = SessionDetector.detectSessions(gpsContent, 'GPS', 'GPS_DOBACK024_20250930.txt');

    logger.info(`   Total líneas: ${gpsResult.totalLines}`);
    logger.info(`   Líneas válidas: ${gpsResult.validLines}`);
    logger.info(`   Sesiones detectadas: ${gpsResult.sessions.length}`);

    if (gpsResult.sessions.length > 0) {
        gpsResult.sessions.forEach((s, i) => {
            logger.info(`   Sesión ${i + 1}: ${s.startTime.toLocaleTimeString()} - ${s.endTime.toLocaleTimeString()} (${s.measurementCount} mediciones)`);
        });
    }

    // Test ROTATIVO
    logger.info('\n🔄 Test ROTATIVO:');
    const rotContent = fs.readFileSync(rotativoPath, 'utf8');
    const rotResult = SessionDetector.detectSessions(rotContent, 'ROTATIVO', 'ROTATIVO_DOBACK024_20250930.txt');

    logger.info(`   Total líneas: ${rotResult.totalLines}`);
    logger.info(`   Líneas válidas: ${rotResult.validLines}`);
    logger.info(`   Sesiones detectadas: ${rotResult.sessions.length}`);

    if (rotResult.sessions.length > 0) {
        rotResult.sessions.forEach((s, i) => {
            logger.info(`   Sesión ${i + 1}: ${s.startTime.toLocaleTimeString()} - ${s.endTime.toLocaleTimeString()} (${s.measurementCount} mediciones)`);
        });
    }

    // Resultado esperado según análisis real
    logger.info('\n📋 RESULTADO ESPERADO (según Analisis_Sesiones_CMadrid_real.md):');
    logger.info('   ESTABILIDAD: 2 sesiones');
    logger.info('   - Sesión 1: 09:33:44 - 10:38:20');
    logger.info('   - Sesión 2: 12:41:48 - 14:05:45');
    logger.info('   GPS: 1 sesión');
    logger.info('   - Sesión 1: 09:33:37 - 09:57:27');
    logger.info('   ROTATIVO: 2 sesiones');
    logger.info('   - Sesión 1: 09:33:37 - 10:38:25');
    logger.info('   - Sesión 2: 12:41:43 - 14:05:48');
}

main().catch((e) => logger.error(e));

