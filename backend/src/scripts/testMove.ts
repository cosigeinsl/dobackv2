import * as fs from 'fs';
import * as path from 'path';
import { logger } from '../utils/logger';

async function testMoveFile() {
    const sourceDir = path.join(__dirname, '..', '..', 'data', 'review');
    const targetDir = path.join(__dirname, '..', '..', 'data', 'processed');
    const fileName = '0005_ESTABILIDAD_DOBACK003_05-03-2025.txt';
    const sourcePath = path.join(sourceDir, fileName);
    const targetPath = path.join(targetDir, fileName);

    logger.info('=== Test de Movimiento de Archivo ===');
    logger.info(`Source: ${sourcePath}, Target: ${targetPath}`);

    try {
        // 1. Verificar que el archivo fuente existe
        if (!fs.existsSync(sourcePath)) {
            logger.error('❌ El archivo fuente no existe');
            return;
        }
        logger.info('✅ Archivo fuente encontrado');

        // 2. Verificar que el directorio destino existe
        if (!fs.existsSync(targetDir)) {
            logger.info('Creando directorio destino...');
            fs.mkdirSync(targetDir, { recursive: true });
        }
        logger.info('✅ Directorio destino verificado');

        // 3. Verificar permisos de lectura en el archivo fuente
        try {
            fs.accessSync(sourcePath, fs.constants.R_OK);
            logger.info('✅ Permisos de lectura OK');
        } catch (e) {
            logger.error('❌ No hay permisos de lectura en el archivo fuente');
            return;
        }

        // 4. Verificar permisos de escritura en el directorio destino
        try {
            fs.accessSync(targetDir, fs.constants.W_OK);
            logger.info('✅ Permisos de escritura OK');
        } catch (e) {
            logger.error('❌ No hay permisos de escritura en el directorio destino');
            return;
        }

        // 5. Intentar mover el archivo
        logger.info('Intentando mover archivo...');
        await fs.promises.rename(sourcePath, targetPath);
        logger.info('✅ Archivo movido exitosamente');
    } catch (error) {
        logger.error('❌ Error durante el movimiento:', error);
    }
}

// Ejecutar el test
testMoveFile().catch((err) => logger.error('Error en testMoveFile:', err));
