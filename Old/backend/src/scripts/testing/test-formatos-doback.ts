/**
 * 🧪 SCRIPT DE PRUEBA - FORMATOS DOBACK
 * 
 * Prueba los parsers con archivos reales de ambos formatos:
 * - Formato antiguo (doback028)
 * - Formato nuevo (doback024)
 * 
 * Verifica:
 * - Detección correcta de formato
 * - Procesamiento de múltiples sesiones
 * - Validaciones implementadas
 * - Consistencia entre tipos
 */

import fs from 'fs';
import path from 'path';
import {
    parseStabilityFile,
    parseGPSFile,
    parseRotativoFile,
    validateSessionConsistency,
    type ParsedFileResult
} from '../../utils/sessionParsers';
import { createLogger } from '../../utils/logger';

const logger = createLogger('TestFormatos');

// Rutas de archivos de prueba
const BASE_PATH = path.join(__dirname, '../../../data/datosDoback/CMadrid');

interface TestResult {
    formato: 'antiguo' | 'nuevo';
    tipo: string;
    vehiculo: string;
    fecha: string;
    sesiones: number;
    mediciones: number;
    warnings: string[];
    errors: string[];
    sessionNumbers: number[];
    valid: boolean;
}

async function testFile(
    filePath: string,
    tipo: 'ESTABILIDAD' | 'GPS' | 'ROTATIVO',
    vehiculo: string
): Promise<TestResult | null> {
    try {
        if (!fs.existsSync(filePath)) {
            logger.warn(`Archivo no encontrado: ${filePath}`);
            return null;
        }

        const buffer = fs.readFileSync(filePath);
        const descartes: Record<string, unknown[]> = {
            ESTABILIDAD: [],
            GPS: [],
            ROTATIVO: [],
            CAN: []
        };

        let result: ParsedFileResult<unknown>;
        switch (tipo) {
            case 'ESTABILIDAD':
                result = parseStabilityFile(buffer, descartes);
                break;
            case 'GPS':
                result = parseGPSFile(buffer, descartes);
                break;
            case 'ROTATIVO':
                result = parseRotativoFile(buffer, descartes);
                break;
            default:
                return null;
        }

        return {
            formato: (result.metadata.fileFormat === 'new' ? 'nuevo' : 'antiguo') as 'antiguo' | 'nuevo',
            tipo,
            vehiculo,
            fecha: result.metadata.date,
            sesiones: result.metadata.totalSessions,
            mediciones: result.metadata.totalMeasurements,
            warnings: result.warnings,
            errors: result.errors,
            sessionNumbers: result.metadata.sessionNumbers,
            valid: result.errors.length === 0
        };
    } catch (error: any) {
        logger.error(`Error procesando ${filePath}:`, error);
        return {
            formato: 'antiguo',
            tipo,
            vehiculo,
            fecha: '',
            sesiones: 0,
            mediciones: 0,
            warnings: [],
            errors: [error.message],
            sessionNumbers: [],
            valid: false
        };
    }
}

async function testFormatoNuevo() {
    logger.info('🧪 PROBANDO FORMATO NUEVO (doback024)');
    logger.info('='.repeat(60));

    const vehiculo = 'doback024';
    const fecha = '20251120';
    const basePath = path.join(BASE_PATH, vehiculo);

    const files = {
        ESTABILIDAD: path.join(basePath, 'estabilidad', `ESTABILIDAD_DOBACK024_${fecha}.txt`),
        GPS: path.join(basePath, 'GPS', `GPS_DOBACK024_${fecha}.txt`),
        ROTATIVO: path.join(basePath, 'ROTATIVO', `ROTATIVO_DOBACK024_${fecha}.txt`)
    };

    const results: Record<string, TestResult | null> = {};

    // Probar cada tipo
    for (const [tipo, filePath] of Object.entries(files)) {
        logger.info(`\n📄 Procesando ${tipo}...`);
        results[tipo] = await testFile(filePath, tipo as any, vehiculo);
        
        if (results[tipo]) {
            const r = results[tipo]!;
            logger.info(`   ✅ Formato: ${r.formato}`);
            logger.info(`   ✅ Sesiones: ${r.sesiones}`);
            logger.info(`   ✅ Mediciones: ${r.mediciones}`);
            logger.info(`   ✅ Números de sesión: [${r.sessionNumbers.join(', ')}]`);
            
            if (r.warnings.length > 0) {
                logger.warn(`   ⚠️ Warnings (${r.warnings.length}):`);
                r.warnings.slice(0, 5).forEach(w => logger.warn(`      - ${w}`));
                if (r.warnings.length > 5) {
                    logger.warn(`      ... y ${r.warnings.length - 5} más`);
                }
            }
            
            if (r.errors.length > 0) {
                logger.error(`   ❌ Errors (${r.errors.length}):`);
                r.errors.slice(0, 5).forEach(e => logger.error(`      - ${e}`));
            }
        }
    }

    // Validar consistencia
    if (results.ESTABILIDAD && results.GPS && results.ROTATIVO) {
        logger.info('\n🔍 Validando consistencia entre tipos...');
        
        // Necesitamos los resultados completos para validar
        const estBuffer = fs.readFileSync(files.ESTABILIDAD);
        const gpsBuffer = fs.readFileSync(files.GPS);
        const rotBuffer = fs.readFileSync(files.ROTATIVO);
        
        const descartes: any = { ESTABILIDAD: [], GPS: [], ROTATIVO: [], CAN: [] };
        const estResult = parseStabilityFile(estBuffer, descartes);
        const gpsResult = parseGPSFile(gpsBuffer, descartes);
        const rotResult = parseRotativoFile(rotBuffer, descartes);
        
        const consistency = validateSessionConsistency(estResult, gpsResult, rotResult);
        
        if (consistency.valid) {
            logger.info('   ✅ Consistencia válida');
        } else {
            logger.error('   ❌ Inconsistencias detectadas:');
            consistency.errors.forEach(e => logger.error(`      - ${e}`));
        }
        
        if (consistency.warnings.length > 0) {
            logger.warn('   ⚠️ Advertencias:');
            consistency.warnings.forEach(w => logger.warn(`      - ${w}`));
        }
        
        logger.info('\n📊 Resumen de consistencia:');
        logger.info(`   ESTABILIDAD: ${consistency.details.estSessions} sesiones`);
        logger.info(`   GPS: ${consistency.details.gpsSessions} sesiones`);
        logger.info(`   ROTATIVO: ${consistency.details.rotSessions} sesiones`);
    }

    return results;
}

async function testFormatoAntiguo() {
    logger.info('\n🧪 PROBANDO FORMATO ANTIGUO (doback028)');
    logger.info('='.repeat(60));

    const vehiculo = 'doback028';
    const fecha = '20251001';
    const basePath = path.join(BASE_PATH, vehiculo);

    const files = {
        ESTABILIDAD: path.join(basePath, 'estabilidad', `ESTABILIDAD_DOBACK028_${fecha}.txt`),
        GPS: path.join(basePath, 'GPS', `GPS_DOBACK028_${fecha}.txt`),
        ROTATIVO: path.join(basePath, 'ROTATIVO', `ROTATIVO_DOBACK028_${fecha}.txt`)
    };

    const results: Record<string, TestResult | null> = {};

    // Probar cada tipo
    for (const [tipo, filePath] of Object.entries(files)) {
        logger.info(`\n📄 Procesando ${tipo}...`);
        results[tipo] = await testFile(filePath, tipo as any, vehiculo);
        
        if (results[tipo]) {
            const r = results[tipo]!;
            logger.info(`   ✅ Formato: ${r.formato}`);
            logger.info(`   ✅ Sesiones: ${r.sesiones}`);
            logger.info(`   ✅ Mediciones: ${r.mediciones}`);
            logger.info(`   ✅ Números de sesión: [${r.sessionNumbers.join(', ')}]`);
            
            if (r.warnings.length > 0) {
                logger.warn(`   ⚠️ Warnings (${r.warnings.length}):`);
                r.warnings.slice(0, 5).forEach(w => logger.warn(`      - ${w}`));
            }
            
            if (r.errors.length > 0) {
                logger.error(`   ❌ Errors (${r.errors.length}):`);
                r.errors.slice(0, 5).forEach(e => logger.error(`      - ${e}`));
            }
        }
    }

    return results;
}

async function main() {
    logger.info('🚀 INICIANDO PRUEBAS DE FORMATOS DOBACK');
    logger.info('='.repeat(60));

    try {
        // Probar formato nuevo
        const resultadosNuevo = await testFormatoNuevo();

        // Probar formato antiguo
        const resultadosAntiguo = await testFormatoAntiguo();

        // Resumen final
        logger.info('\n📋 RESUMEN FINAL');
        logger.info('='.repeat(60));

        logger.info('\n✅ FORMATO NUEVO (doback024):');
        Object.entries(resultadosNuevo).forEach(([tipo, result]) => {
            if (result) {
                logger.info(`   ${tipo}: ${result.sesiones} sesiones, ${result.mediciones} mediciones ${result.valid ? '✅' : '❌'}`);
            }
        });

        logger.info('\n✅ FORMATO ANTIGUO (doback028):');
        Object.entries(resultadosAntiguo).forEach(([tipo, result]) => {
            if (result) {
                logger.info(`   ${tipo}: ${result.sesiones} sesiones, ${result.mediciones} mediciones ${result.valid ? '✅' : '❌'}`);
            }
        });

        logger.info('\n✅ PRUEBAS COMPLETADAS');
    } catch (error: any) {
        logger.error('❌ Error en pruebas:', error);
        process.exit(1);
    }
}

// Ejecutar si se llama directamente
if (require.main === module) {
    main()
        .then(() => {
            logger.info('✅ Script de prueba completado');
            process.exit(0);
        })
        .catch((error) => {
            logger.error('❌ Error fatal:', error);
            process.exit(1);
        });
}

export { testFormatoNuevo, testFormatoAntiguo, testFile };

