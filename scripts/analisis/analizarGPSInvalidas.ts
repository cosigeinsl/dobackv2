/**
 * 🔍 SCRIPT DE ANÁLISIS: Analizar líneas GPS inválidas
 * 
 * Este script analiza el archivo GPS real y muestra:
 * - Por qué se consideran inválidas las líneas
 * - Distribución de tipos de errores
 * - Comparación con producción
 */

import * as fs from 'fs';
import * as path from 'path';

const BACKEND_DIR = path.join(__dirname, '../../backend');
const GPS_FILE = path.join(BACKEND_DIR, 'data/datosDoback/CMadrid/doback028/GPS/GPS_DOBACK028_20251204.txt');
const FECHA_BASE = new Date('2025-12-04');

const { parseGPSRobust } = require(path.join(BACKEND_DIR, 'src/services/parsers/RobustGPSParser'));
const { logger } = require('../utils/logger');

interface AnalisisResultado {
    totalLineas: number;
    lineasValidas: number;
    lineasInvalidas: number;
    erroresPorTipo: Record<string, number>;
    erroresDetallados: Array<{
        linea: number;
        tipo: string;
        descripcion: string;
        contenido: string;
    }>;
    estadisticas: {
        sinSenal: number;
        coordenadasInvalidas: number;
        timestampsCorruptos: number;
        saltosGPS: number;
    };
}

async function analizarGPS(): Promise<AnalisisResultado> {
    logger.info('🔍 Analizando archivo GPS...\n');
    logger.info(`📁 Archivo: ${GPS_FILE}\n`);

    if (!fs.existsSync(GPS_FILE)) {
        throw new Error(`Archivo no encontrado: ${GPS_FILE}`);
    }

    const buffer = fs.readFileSync(GPS_FILE);
    const resultado = parseGPSRobust(buffer, FECHA_BASE);

    // Agrupar errores por tipo
    const erroresPorTipo: Record<string, number> = {};
    const erroresDetallados: Array<{ linea: number; tipo: string; descripcion: string; contenido: string }> = [];

    // Leer archivo original para obtener contenido de líneas con error
    const contenido = buffer.toString('utf-8');
    const lineas = contenido.split('\n');

    for (const problema of resultado.problemas) {
        erroresPorTipo[problema.tipo] = (erroresPorTipo[problema.tipo] || 0) + 1;
        
        // Obtener contenido de la línea
        const contenidoLinea = lineas[problema.linea - 1] || 'N/A';
        erroresDetallados.push({
            linea: problema.linea,
            tipo: problema.tipo,
            descripcion: problema.descripcion,
            contenido: contenidoLinea.trim()
        });
    }

    return {
        totalLineas: resultado.estadisticas.total,
        lineasValidas: resultado.estadisticas.validas,
        lineasInvalidas: resultado.estadisticas.total - resultado.estadisticas.validas,
        erroresPorTipo,
        erroresDetallados: erroresDetallados.sort((a, b) => a.linea - b.linea),
        estadisticas: {
            sinSenal: resultado.estadisticas.sinSenal,
            coordenadasInvalidas: resultado.estadisticas.coordenadasInvalidas,
            timestampsCorruptos: resultado.estadisticas.timestampsCorruptos,
            saltosGPS: resultado.estadisticas.saltosGPS
        }
    };
}

function mostrarReporte(resultado: AnalisisResultado): void {
    logger.info('='.repeat(80));
    logger.info('REPORTE DE ANÁLISIS GPS');
    logger.info('='.repeat(80));
    logger.info();

    logger.info('📊 ESTADÍSTICAS GENERALES:');
    logger.info(`  Total líneas: ${resultado.totalLineas}`);
    logger.info(`  Líneas válidas: ${resultado.lineasValidas} (${((resultado.lineasValidas / resultado.totalLineas) * 100).toFixed(1)}%)`);
    logger.info(`  Líneas inválidas: ${resultado.lineasInvalidas} (${((resultado.lineasInvalidas / resultado.totalLineas) * 100).toFixed(1)}%)`);
    logger.info();

    logger.info('📋 DESGLOSE DE ERRORES:');
    logger.info(`  Sin señal GPS: ${resultado.estadisticas.sinSenal}`);
    logger.info(`  Coordenadas inválidas: ${resultado.estadisticas.coordenadasInvalidas}`);
    logger.info(`  Timestamps corruptos: ${resultado.estadisticas.timestampsCorruptos}`);
    logger.info(`  Saltos GPS: ${resultado.estadisticas.saltosGPS}`);
    logger.info();

    logger.info('🔍 ERRORES POR TIPO:');
    const tiposOrdenados = Object.entries(resultado.erroresPorTipo)
        .sort((a, b) => b[1] - a[1]);
    
    for (const [tipo, cantidad] of tiposOrdenados) {
        const porcentaje = ((cantidad / resultado.lineasInvalidas) * 100).toFixed(1);
        logger.info(`  ${tipo}: ${cantidad} (${porcentaje}%)`);
    }
    logger.info();

    logger.info('='.repeat(80));
    logger.info('EJEMPLOS DE ERRORES (primeros 20)');
    logger.info('='.repeat(80));
    logger.info();

    for (const error of resultado.erroresDetallados.slice(0, 20)) {
        logger.info(`Línea ${error.linea}: ${error.tipo}`);
        logger.info(`  Descripción: ${error.descripcion}`);
        logger.info(`  Contenido: ${error.contenido.substring(0, 100)}${error.contenido.length > 100 ? '...' : ''}`);
        logger.info();
    }

    if (resultado.erroresDetallados.length > 20) {
        logger.info(`... y ${resultado.erroresDetallados.length - 20} errores más\n`);
    }

    // Análisis específico de líneas vacías
    const lineasVacias = resultado.erroresDetallados.filter(e => 
        e.contenido.includes(';;;;;;;;;;') || 
        e.tipo === 'GPS_SIN_SENAL' ||
        e.contenido.trim() === ''
    );
    
    if (lineasVacias.length > 0) {
        logger.info('='.repeat(80));
        logger.info(`⚠️ LÍNEAS VACÍAS O SIN DATOS: ${lineasVacias.length}`);
        logger.info('='.repeat(80));
        logger.info('Estas líneas tienen timestamp pero no tienen coordenadas GPS.');
        logger.info('Son válidas desde el punto de vista del formato, pero no tienen datos útiles.');
        logger.info();
    }
}

async function main() {
    try {
        const resultado = await analizarGPS();
        mostrarReporte(resultado);
    } catch (error: any) {
        logger.error('❌ Error:', error.message);
        logger.error(error.stack);
        process.exit(1);
    }
}

if (require.main === module) {
    main();
}

