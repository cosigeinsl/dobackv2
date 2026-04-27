/**
 * 🔍 SCRIPT DE ANÁLISIS: Comparar resultados del Debug con archivos reales
 * 
 * Este script analiza línea a línea los archivos reales y compara con los resultados
 * del Debug para detectar posibles fallos en el procesamiento.
 * 
 * Uso:
 *   npx ts-node scripts/analisis/analizarDebugVsArchivos.ts
 */

import * as fs from 'fs';
import * as path from 'path';

const { logger } = require('../utils/logger');

// Rutas relativas desde el directorio backend
const BACKEND_DIR = path.join(__dirname, '../../backend');
const ARCHIVOS_DIR = path.join(BACKEND_DIR, 'data/datosDoback/CMadrid/doback028');

// Importar parsers usando require (más compatible)
const { parseGPSRobust } = require(path.join(BACKEND_DIR, 'src/services/parsers/RobustGPSParser'));
const { parseEstabilidadRobust } = require(path.join(BACKEND_DIR, 'src/services/parsers/RobustStabilityParser'));
const { parseRotativoRobust } = require(path.join(BACKEND_DIR, 'src/services/parsers/RobustRotativoParser'));
const FECHA_BASE = new Date('2025-12-04');

interface AnalisisResultado {
    gps: {
        totalLineas: number;
        lineasValidas: number;
        lineasInvalidas: number;
        outliersVelocidad: Array<{
            linea: number;
            timestamp: string;
            velocidad: number;
            velocidadAnterior: number;
            velocidadPosterior: number;
            razon: string;
        }>;
    };
    estabilidad: {
        totalLineas: number;
        lineasValidas: number;
        lineasInvalidas: number;
        outliers: Array<{
            linea: number;
            timestamp: string;
            ax: number;
            ay: number;
            gx: number;
            roll: number;
            razon: string;
        }>;
    };
    rotativo: {
        totalLineas: number;
        lineasValidas: number;
    };
}

async function analizarArchivos(): Promise<AnalisisResultado> {
    logger.info('🔍 Iniciando análisis de archivos reales...\n');
    
    const resultado: AnalisisResultado = {
        gps: {
            totalLineas: 0,
            lineasValidas: 0,
            lineasInvalidas: 0,
            outliersVelocidad: []
        },
        estabilidad: {
            totalLineas: 0,
            lineasValidas: 0,
            lineasInvalidas: 0,
            outliers: []
        },
        rotativo: {
            totalLineas: 0,
            lineasValidas: 0
        }
    };
    
    // ========== ANALIZAR GPS ==========
    logger.info('📍 Analizando GPS...');
    const gpsPath = path.join(ARCHIVOS_DIR, 'GPS', 'GPS_DOBACK028_20251204.txt');
    const gpsBuffer = fs.readFileSync(gpsPath);
    const gpsResult = parseGPSRobust(gpsBuffer, FECHA_BASE);
    
    resultado.gps.totalLineas = gpsResult.estadisticas?.total || 0;
    resultado.gps.lineasValidas = gpsResult.estadisticas?.validas || 0;
    resultado.gps.lineasInvalidas = resultado.gps.totalLineas - resultado.gps.lineasValidas;
    
    // Detectar outliers de velocidad
    const puntosGPS = gpsResult.puntos || [];
    for (let i = 0; i < puntosGPS.length; i++) {
        const punto = puntosGPS[i];
        const speed = punto.speed || 0;
        
        if (speed > 50) { // Solo verificar picos altos
            const prevSpeed = i > 0 ? (puntosGPS[i - 1]?.speed || 0) : 0;
            const nextSpeed = i < puntosGPS.length - 1 ? (puntosGPS[i + 1]?.speed || 0) : 0;
            
            // Verificar si es un outlier (pico aislado)
            const esOutlier = 
                (prevSpeed > 0 && Math.abs(prevSpeed - speed) / speed >= 0.3) ||
                (nextSpeed > 0 && Math.abs(nextSpeed - speed) / speed >= 0.3);
            
            if (esOutlier) {
                resultado.gps.outliersVelocidad.push({
                    linea: i + 1,
                    timestamp: punto.timestamp.toISOString(),
                    velocidad: speed,
                    velocidadAnterior: prevSpeed,
                    velocidadPosterior: nextSpeed,
                    razon: `Pico aislado: ${speed.toFixed(1)} km/h (anterior: ${prevSpeed.toFixed(1)}, posterior: ${nextSpeed.toFixed(1)})`
                });
            }
        }
    }
    
    logger.info(`  ✅ ${resultado.gps.lineasValidas} líneas válidas de ${resultado.gps.totalLineas}`);
    logger.info(`  ⚠️  ${resultado.gps.outliersVelocidad.length} outliers de velocidad detectados\n`);
    
    // ========== ANALIZAR ESTABILIDAD ==========
    logger.info('📊 Analizando Estabilidad...');
    const estPath = path.join(ARCHIVOS_DIR, 'ESTABILIDAD', 'ESTABILIDAD_DOBACK028_20251204.txt');
    const estBuffer = fs.readFileSync(estPath);
    const estResult = parseEstabilidadRobust(estBuffer, FECHA_BASE);
    
    resultado.estabilidad.totalLineas = estResult.estadisticas?.total || 0;
    resultado.estabilidad.lineasValidas = estResult.estadisticas?.validas || 0;
    resultado.estabilidad.lineasInvalidas = resultado.estabilidad.totalLineas - resultado.estabilidad.lineasValidas;
    
    // Agrupar mediciones por timestamp y detectar outliers
    const mediciones = estResult.mediciones || [];
    const medicionesPorTimestamp = new Map<number, typeof mediciones>();
    
    for (const m of mediciones) {
        const ts = m.timestamp.getTime();
        if (!medicionesPorTimestamp.has(ts)) {
            medicionesPorTimestamp.set(ts, []);
        }
        medicionesPorTimestamp.get(ts)!.push(m);
    }
    
    // Detectar outliers en grupos con múltiples mediciones
    for (const [ts, grupo] of medicionesPorTimestamp.entries()) {
        if (grupo.length > 1) {
            const valores = grupo.map((m: any) => ({
                ax: Math.abs(Number(m.ax) || 0),
                ay: Math.abs(Number(m.ay) || 0),
                gx: Math.abs(Number(m.gx) || 0),
                roll: Math.abs(Number(m.roll) || 0)
            }));
            
            const medianas = {
                ax: valores.map((v: any) => v.ax).sort((a: number, b: number) => a - b)[Math.floor(valores.length / 2)],
                ay: valores.map((v: any) => v.ay).sort((a: number, b: number) => a - b)[Math.floor(valores.length / 2)],
                gx: valores.map((v: any) => v.gx).sort((a: number, b: number) => a - b)[Math.floor(valores.length / 2)],
                roll: valores.map((v: any) => v.roll).sort((a: number, b: number) => a - b)[Math.floor(valores.length / 2)]
            };
            
            for (let idx = 0; idx < grupo.length; idx++) {
                const m = grupo[idx];
                const ax = Math.abs(Number(m.ax) || 0);
                const ay = Math.abs(Number(m.ay) || 0);
                const gx = Math.abs(Number(m.gx) || 0);
                const roll = Math.abs(Number(m.roll) || 0);
                
                const esOutlier = 
                    (medianas.ax > 0 && ax > medianas.ax * 3) ||
                    (medianas.ay > 0 && ay > medianas.ay * 3) ||
                    (medianas.gx > 0 && gx > medianas.gx * 3) ||
                    (medianas.roll > 0 && roll > medianas.roll * 3);
                
                if (esOutlier) {
                    resultado.estabilidad.outliers.push({
                        linea: idx + 1,
                        timestamp: m.timestamp.toISOString(),
                        ax,
                        ay,
                        gx,
                        roll,
                        razon: `Valores anómalos: ax=${ax.toFixed(2)}, ay=${ay.toFixed(2)}, gx=${gx.toFixed(2)}, roll=${roll.toFixed(2)} (mediana: ax=${medianas.ax.toFixed(2)}, ay=${medianas.ay.toFixed(2)}, gx=${medianas.gx.toFixed(2)}, roll=${medianas.roll.toFixed(2)})`
                    });
                }
            }
        }
    }
    
    logger.info(`  ✅ ${resultado.estabilidad.lineasValidas} líneas válidas de ${resultado.estabilidad.totalLineas}`);
    logger.info(`  ⚠️  ${resultado.estabilidad.outliers.length} outliers detectados\n`);
    
    // ========== ANALIZAR ROTATIVO ==========
    logger.info('🔄 Analizando Rotativo...');
    const rotPath = path.join(ARCHIVOS_DIR, 'ROTATIVO', 'ROTATIVO_DOBACK028_20251204.txt');
    const rotBuffer = fs.readFileSync(rotPath);
    const rotResult = parseRotativoRobust(rotBuffer, FECHA_BASE);
    
    resultado.rotativo.totalLineas = rotResult.estadisticas?.total || 0;
    resultado.rotativo.lineasValidas = rotResult.mediciones?.length || 0;
    
    logger.info(`  ✅ ${resultado.rotativo.lineasValidas} líneas válidas de ${resultado.rotativo.totalLineas}\n`);
    
    return resultado;
}

function generarReporte(resultado: AnalisisResultado): void {
    logger.info('📋 GENERANDO REPORTE DE ANÁLISIS\n');
    logger.info('='.repeat(80));
    logger.info('RESUMEN GENERAL');
    logger.info('='.repeat(80));
    logger.info(`GPS: ${resultado.gps.lineasValidas}/${resultado.gps.totalLineas} válidas (${resultado.gps.lineasInvalidas} inválidas)`);
    logger.info(`Estabilidad: ${resultado.estabilidad.lineasValidas}/${resultado.estabilidad.totalLineas} válidas (${resultado.estabilidad.lineasInvalidas} inválidas)`);
    logger.info(`Rotativo: ${resultado.rotativo.lineasValidas}/${resultado.rotativo.totalLineas} válidas\n`);
    
    if (resultado.gps.outliersVelocidad.length > 0) {
        logger.info('='.repeat(80));
        logger.info(`OUTLIERS DE VELOCIDAD (${resultado.gps.outliersVelocidad.length})`);
        logger.info('='.repeat(80));
        for (const outlier of resultado.gps.outliersVelocidad.slice(0, 10)) {
            logger.info(`Línea ${outlier.linea}: ${outlier.timestamp}`);
            logger.info(`  Velocidad: ${outlier.velocidad.toFixed(1)} km/h`);
            logger.info(`  Anterior: ${outlier.velocidadAnterior.toFixed(1)} km/h, Posterior: ${outlier.velocidadPosterior.toFixed(1)} km/h`);
            logger.info(`  Razón: ${outlier.razon}\n`);
        }
        if (resultado.gps.outliersVelocidad.length > 10) {
            logger.info(`... y ${resultado.gps.outliersVelocidad.length - 10} más\n`);
        }
    }
    
    if (resultado.estabilidad.outliers.length > 0) {
        logger.info('='.repeat(80));
        logger.info(`OUTLIERS DE ESTABILIDAD (${resultado.estabilidad.outliers.length})`);
        logger.info('='.repeat(80));
        for (const outlier of resultado.estabilidad.outliers.slice(0, 10)) {
            logger.info(`Línea ${outlier.linea}: ${outlier.timestamp}`);
            logger.info(`  ax=${outlier.ax.toFixed(2)}, ay=${outlier.ay.toFixed(2)}, gx=${outlier.gx.toFixed(2)}, roll=${outlier.roll.toFixed(2)}`);
            logger.info(`  Razón: ${outlier.razon}\n`);
        }
        if (resultado.estabilidad.outliers.length > 10) {
            logger.info(`... y ${resultado.estabilidad.outliers.length - 10} más\n`);
        }
    }
    
    // Guardar reporte en archivo
    const reportePath = path.join(__dirname, '../../temp/reporte_analisis_debug.json');
    fs.mkdirSync(path.dirname(reportePath), { recursive: true });
    fs.writeFileSync(reportePath, JSON.stringify(resultado, null, 2));
    logger.info(`\n💾 Reporte completo guardado en: ${reportePath}`);
}

// Ejecutar análisis
async function main() {
    try {
        const resultado = await analizarArchivos();
        generarReporte(resultado);
    } catch (error) {
        console.error('❌ Error en análisis:', error);
        process.exit(1);
    }
}

if (require.main === module) {
    main();
}

export { analizarArchivos, generarReporte };

