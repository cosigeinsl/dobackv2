/**
 * 🧪 SCRIPT DE PRUEBA - CORRECCIONES AUTOMÁTICAS
 * 
 * Prueba específicamente las correcciones automáticas implementadas
 * en archivos GPS con errores conocidos
 */

import fs from 'fs';
import path from 'path';
import {
    parseGPSFile
} from '../../utils/sessionParsers';
import { createLogger } from '../../utils/logger';

const logger = createLogger('TestCorrecciones');

// Rutas de archivos de prueba
const BASE_PATH = path.join(__dirname, '../../../data/datosDoback/CMadrid');

interface CorrectionStats {
    totalLines: number;
    correctedLines: number;
    discardedLines: number;
    corrections: {
        incompleteYear: number;
        doubleSeparators: number;
        invalidChars: number;
        incompleteTime: number;
        missingNegative: number;
    };
}

async function testCorrections() {
    logger.info('🔧 PROBANDO CORRECCIONES AUTOMÁTICAS');
    logger.info('='.repeat(60));

    const vehiculo = 'doback024';
    const fecha = '20251120';
    const filePath = path.join(BASE_PATH, vehiculo, 'GPS', `GPS_DOBACK024_${fecha}.txt`);

    if (!fs.existsSync(filePath)) {
        logger.error(`Archivo no encontrado: ${filePath}`);
        return;
    }

    logger.info(`📄 Procesando archivo: GPS_DOBACK024_${fecha}.txt`);

    const buffer = fs.readFileSync(filePath);
    const descartes: Record<string, unknown[]> = {
        ESTABILIDAD: [],
        GPS: [],
        ROTATIVO: [],
        CAN: []
    };

    // Parsear archivo
    const result = parseGPSFile(buffer, descartes);

    // Estadísticas
    const stats: CorrectionStats = {
        totalLines: 0,
        correctedLines: 0,
        discardedLines: descartes.GPS?.length || 0,
        corrections: {
            incompleteYear: 0,
            doubleSeparators: 0,
            invalidChars: 0,
            incompleteTime: 0,
            missingNegative: 0
        }
    };

    // Leer archivo línea por línea para contar totales
    const content = buffer.toString('utf-8');
    const lines = content.split('\n');
    
    // Contar líneas con errores conocidos
    let errorLinesFound = 0;
    const errorPatterns = {
        incompleteYear: /20\/11\/202[^5]|20\/12\/205/,
        doubleSeparators: /\/\//,
        invalidChars: /[A-Z*$]/,
        incompleteTime: /:\s*$|:\d{1}\s/,
        missingNegative: /;\d+\.\d+;/  // Longitud positiva en España
    };

    lines.forEach((line, index) => {
        if (line.includes(';') && !line.startsWith('GPS;') && !line.startsWith('Timestamp;')) {
            stats.totalLines++;
            
            // Detectar errores conocidos
            if (errorPatterns.incompleteYear.test(line)) {
                stats.corrections.incompleteYear++;
                errorLinesFound++;
            }
            if (errorPatterns.doubleSeparators.test(line)) {
                stats.corrections.doubleSeparators++;
            }
            if (errorPatterns.invalidChars.test(line)) {
                stats.corrections.invalidChars++;
            }
            if (errorPatterns.incompleteTime.test(line)) {
                stats.corrections.incompleteTime++;
            }
        }
    });

    // Calcular líneas corregidas (total procesadas - descartadas)
    stats.correctedLines = result.metadata.totalMeasurements;
    const expectedDiscarded = stats.totalLines - stats.correctedLines;
    const actualDiscarded = stats.discardedLines;

    logger.info('\n📊 RESULTADOS:');
    logger.info('='.repeat(60));
    logger.info(`Total de líneas en archivo: ${stats.totalLines}`);
    logger.info(`Líneas procesadas exitosamente: ${stats.correctedLines}`);
    logger.info(`Líneas descartadas: ${actualDiscarded}`);
    logger.info(`Líneas con errores detectadas: ${errorLinesFound}`);

    logger.info('\n🔧 CORRECCIONES APLICADAS:');
    logger.info(`  - Años incompletos detectados: ${stats.corrections.incompleteYear}`);
    logger.info(`  - Separadores dobles detectados: ${stats.corrections.doubleSeparators}`);
    logger.info(`  - Caracteres inválidos detectados: ${stats.corrections.invalidChars}`);
    logger.info(`  - Horas incompletas detectadas: ${stats.corrections.incompleteTime}`);

    logger.info('\n📈 ESTADÍSTICAS DE SESIONES:');
    logger.info(`  - Total de sesiones: ${result.metadata.totalSessions}`);
    logger.info(`  - Formato detectado: ${result.metadata.fileFormat}`);
    logger.info(`  - Números de sesión: [${result.metadata.sessionNumbers.join(', ')}]`);

    if (result.warnings.length > 0) {
        logger.info(`\n⚠️ WARNINGS (${result.warnings.length}):`);
        result.warnings.slice(0, 10).forEach(w => logger.info(`  - ${w}`));
        if (result.warnings.length > 10) {
            logger.info(`  ... y ${result.warnings.length - 10} más`);
        }
    }

    if (result.errors.length > 0) {
        logger.info(`\n❌ ERRORS (${result.errors.length}):`);
        result.errors.slice(0, 10).forEach(e => logger.info(`  - ${e}`));
        if (result.errors.length > 10) {
            logger.info(`  ... y ${result.errors.length - 10} más`);
        }
    }

    // Calcular tasa de recuperación
    const recoveryRate = errorLinesFound > 0 
        ? ((errorLinesFound - actualDiscarded) / errorLinesFound * 100).toFixed(1)
        : '0';
    
    logger.info('\n✅ TASA DE RECUPERACIÓN:');
    logger.info(`  - Líneas con errores: ${errorLinesFound}`);
    logger.info(`  - Líneas recuperadas: ${errorLinesFound - actualDiscarded}`);
    logger.info(`  - Tasa de recuperación: ${recoveryRate}%`);

    logger.info('\n✅ PRUEBA COMPLETADA');
}

// Ejecutar si se llama directamente
if (require.main === module) {
    testCorrections()
        .then(() => {
            logger.info('✅ Script de prueba completado');
            process.exit(0);
        })
        .catch((error) => {
            logger.error('❌ Error fatal:', error);
            process.exit(1);
        });
}

export { testCorrections };

