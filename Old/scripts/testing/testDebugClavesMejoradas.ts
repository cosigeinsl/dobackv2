/**
 * 🔍 SCRIPT DE PRUEBA: Validar mejoras en cálculo de claves operativas
 * 
 * Este script ejecuta el análisis de debug con los archivos reales y muestra
 * los resultados mejorados de las claves operativas.
 * 
 * Uso:
 *   cd backend
 *   npx ts-node ../scripts/testing/testDebugClavesMejoradas.ts
 */

import * as fs from 'fs';
import * as path from 'path';

const { logger } = require('../utils/logger');

// Rutas relativas desde el directorio backend
const BACKEND_DIR = path.join(__dirname, '../../backend');
const ARCHIVOS_DIR = path.join(BACKEND_DIR, 'data/datosDoback/CMadrid/doback028');
const GPS_DIR = path.join(ARCHIVOS_DIR, 'GPS');
const EST_DIR = path.join(ARCHIVOS_DIR, 'ESTABILIDAD');
const ROT_DIR = path.join(ARCHIVOS_DIR, 'ROTATIVO');

// Importar parsers usando require (más compatible)
const { parseGPSRobust } = require(path.join(BACKEND_DIR, 'src/services/parsers/RobustGPSParser'));
const { parseEstabilidadRobust } = require(path.join(BACKEND_DIR, 'src/services/parsers/RobustStabilityParser'));
const { parseRotativoRobust } = require(path.join(BACKEND_DIR, 'src/services/parsers/RobustRotativoParser'));
const FECHA_BASE = new Date('2025-12-04');

// Importar la función de cálculo de claves (copiada del debug.ts)
interface ClaveOperativa {
    clave: number;
    nombre: string;
    startTime: Date;
    endTime: Date;
    duracionSegundos: number;
}

function calcularClavesOperativasMejoradas(
    gpsMediciones: any[],
    rotativoMediciones: any[]
): {
    segmentos: ClaveOperativa[];
    distribucion: Record<number, { cantidad: number; duracionTotal: number }>;
    tiempoTotal: number;
} {
    const CLAVES: Record<number, string> = {
        0: 'TALLER',
        1: 'PARQUE',
        2: 'EMERGENCIA',
        3: 'INCENDIO',
        5: 'REGRESO'
    };

    const MAX_GAP_SECONDS = 600;
    const MIN_SEGMENT_DURATION_SECONDS = 10;
    const MIN_MOVEMENT_SPEED_KMH = 8;
    const ROTATIVO_HOLD_SECONDS = 30;
    const MIN_TRANSITION_TIME_SECONDS = 15;

    const segmentos: ClaveOperativa[] = [];
    const distribucion: Record<number, { cantidad: number; duracionTotal: number }> = {
        0: { cantidad: 0, duracionTotal: 0 },
        1: { cantidad: 0, duracionTotal: 0 },
        2: { cantidad: 0, duracionTotal: 0 },
        3: { cantidad: 0, duracionTotal: 0 },
        5: { cantidad: 0, duracionTotal: 0 }
    };

    if (gpsMediciones.length === 0) {
        return { segmentos, distribucion, tiempoTotal: 0 };
    }

    const rotativoSorted = [...rotativoMediciones].sort((a, b) =>
        a.timestamp.getTime() - b.timestamp.getTime()
    );

    let lastRotativoState: { state: string | null; timestamp: Date } | null = null;
    const findRotativoStateWithHold = (timestamp: Date): string | null => {
        let currentState: string | null = null;
        
        for (const r of rotativoSorted) {
            if (r.timestamp <= timestamp) {
                currentState = r.state;
            } else {
                break;
            }
        }

        if (lastRotativoState && currentState !== lastRotativoState.state) {
            const timeSinceChange = (timestamp.getTime() - lastRotativoState.timestamp.getTime()) / 1000;
            if (timeSinceChange < ROTATIVO_HOLD_SECONDS) {
                return lastRotativoState.state;
            }
        }

        if (currentState !== null) {
            lastRotativoState = { state: currentState, timestamp };
        }

        return currentState;
    };

    function validarTransicionClave(claveAnterior: number, claveNueva: number): boolean {
        const transicionesValidas: Record<number, number[]> = {
            1: [2, 5],
            2: [3, 5],
            3: [2, 5],
            5: [1, 2],
            0: [1, 2, 5]
        };
        return transicionesValidas[claveAnterior]?.includes(claveNueva) ?? true;
    }

    let currentClave = 1;
    let segmentStart = gpsMediciones[0].timestamp;
    let tiempoTotal = 0;
    let lastClaveChangeTime = segmentStart;
    const speedBuffer: number[] = [];
    const SPEED_BUFFER_SIZE = 3;

    for (let i = 0; i < gpsMediciones.length; i++) {
        const gps = gpsMediciones[i];
        const rawSpeed = gps.speed || 0;

        speedBuffer.push(rawSpeed);
        if (speedBuffer.length > SPEED_BUFFER_SIZE) {
            speedBuffer.shift();
        }
        const speed = speedBuffer.reduce((a, b) => a + b, 0) / speedBuffer.length;

        if (i > 0) {
            const prevGps = gpsMediciones[i - 1];
            const gapSeconds = (gps.timestamp.getTime() - prevGps.timestamp.getTime()) / 1000;

            if (gapSeconds > MAX_GAP_SECONDS) {
                const duracion = (prevGps.timestamp.getTime() - segmentStart.getTime()) / 1000;
                if (duracion >= MIN_SEGMENT_DURATION_SECONDS) {
                    segmentos.push({
                        clave: currentClave,
                        nombre: CLAVES[currentClave] || `CLAVE_${currentClave}`,
                        startTime: segmentStart,
                        endTime: prevGps.timestamp,
                        duracionSegundos: Math.round(duracion)
                    });
                    distribucion[currentClave].cantidad++;
                    distribucion[currentClave].duracionTotal += duracion;
                    tiempoTotal += duracion;
                }

                segmentStart = gps.timestamp;
                currentClave = 1;
                lastClaveChangeTime = gps.timestamp;
            }
        }

        const rotativoState = findRotativoStateWithHold(gps.timestamp);
        let nuevaClave = currentClave;

        const rotativoOn = rotativoState === 'ON' || rotativoState === '1' || rotativoState === '2' || Number(rotativoState) === 1;
        const enMovimiento = speed >= MIN_MOVEMENT_SPEED_KMH;

        if (rotativoOn && enMovimiento) {
            nuevaClave = 2;
        } else if (rotativoOn && !enMovimiento) {
            nuevaClave = 3;
        } else if (!rotativoOn && enMovimiento) {
            nuevaClave = 5;
        } else {
            nuevaClave = 1;
        }

        const timeSinceLastChange = (gps.timestamp.getTime() - lastClaveChangeTime.getTime()) / 1000;
        
        if (nuevaClave !== currentClave) {
            if (timeSinceLastChange < MIN_TRANSITION_TIME_SECONDS) {
                nuevaClave = currentClave;
            } else {
                const transicionValida = validarTransicionClave(currentClave, nuevaClave);
                if (!transicionValida) {
                    nuevaClave = currentClave;
                }
            }
        }

        if (nuevaClave !== currentClave || i === gpsMediciones.length - 1) {
            const endTime = i === gpsMediciones.length - 1 ? gps.timestamp : gpsMediciones[i - 1]?.timestamp || gps.timestamp;
            const duracion = (endTime.getTime() - segmentStart.getTime()) / 1000;

            if (duracion >= MIN_SEGMENT_DURATION_SECONDS) {
                segmentos.push({
                    clave: currentClave,
                    nombre: CLAVES[currentClave] || `CLAVE_${currentClave}`,
                    startTime: segmentStart,
                    endTime,
                    duracionSegundos: Math.round(duracion)
                });

                distribucion[currentClave].cantidad++;
                distribucion[currentClave].duracionTotal += Math.round(duracion);
                tiempoTotal += Math.round(duracion);
            }

            if (nuevaClave !== currentClave) {
                currentClave = nuevaClave;
                lastClaveChangeTime = gps.timestamp;
            }
            segmentStart = gps.timestamp;
        }
    }

    return { segmentos, distribucion, tiempoTotal };
}

async function main() {
    logger.info('🔍 TEST: Validación de mejoras en cálculo de claves operativas\n');
    logger.info('='.repeat(80));

    try {
        // Leer archivos desde subcarpetas
        const gpsFile = path.join(GPS_DIR, 'GPS_DOBACK028_20251204.txt');
        const estFile = path.join(EST_DIR, 'ESTABILIDAD_DOBACK028_20251204.txt');
        const rotFile = path.join(ROT_DIR, 'ROTATIVO_DOBACK028_20251204.txt');

        if (!fs.existsSync(gpsFile) || !fs.existsSync(estFile) || !fs.existsSync(rotFile)) {
            logger.error('❌ Archivos no encontrados en:', ARCHIVOS_DIR);
            process.exit(1);
        }

        logger.info('📁 Leyendo archivos...');
        const gpsBuffer = fs.readFileSync(gpsFile);
        const estBuffer = fs.readFileSync(estFile);
        const rotBuffer = fs.readFileSync(rotFile);

        logger.info('📊 Parseando archivos...');
        const gpsResult = parseGPSRobust(gpsBuffer, FECHA_BASE);
        const estResult = parseEstabilidadRobust(estBuffer, FECHA_BASE);
        const rotResult = parseRotativoRobust(rotBuffer, FECHA_BASE);

        const gpsPuntos = gpsResult.puntos || [];
        const rotMediciones = rotResult.mediciones || [];

        logger.info(`✅ GPS: ${gpsPuntos.length} puntos`);
        logger.info(`✅ Rotativo: ${rotMediciones.length} mediciones\n`);

        logger.info('🔑 Calculando claves operativas (versión mejorada)...\n');
        const resultado = calcularClavesOperativasMejoradas(gpsPuntos, rotMediciones);

        logger.info('='.repeat(80));
        logger.info('RESULTADOS MEJORADOS');
        logger.info('='.repeat(80));
        logger.info(`\n📊 Distribución de Claves:\n`);

        const totalMinutos = Math.round(resultado.tiempoTotal / 60);
        for (const [clave, datos] of Object.entries(resultado.distribucion)) {
            const minutos = Math.round(datos.duracionTotal / 60);
            const segundos = Math.round(datos.duracionTotal % 60);
            const porcentaje = resultado.tiempoTotal > 0 ? (datos.duracionTotal / resultado.tiempoTotal * 100).toFixed(1) : '0.0';
            const nombre = ['TALLER', 'PARQUE', 'EMERGENCIA', 'INCENDIO', 'REGRESO'][Number(clave)] || 'DESCONOCIDA';
            
            logger.info(`Clave ${clave} - ${nombre}:`);
            logger.info(`  Segmentos: ${datos.cantidad}`);
            logger.info(`  Duración: ${minutos}m ${segundos}s (${porcentaje}%)`);
            logger.info('');
        }

        logger.info(`\n⏱️  Tiempo total: ${totalMinutos} minutos`);
        logger.info(`📋 Total segmentos: ${resultado.segmentos.length}\n`);

        logger.info('='.repeat(80));
        logger.info('SEGMENTOS DETECTADOS (primeros 20)');
        logger.info('='.repeat(80));
        logger.info('');

        for (const seg of resultado.segmentos.slice(0, 20)) {
            const inicio = seg.startTime.toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
            const fin = seg.endTime.toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
            const duracion = `${Math.floor(seg.duracionSegundos / 60)}m ${seg.duracionSegundos % 60}s`;
            logger.info(`${seg.clave} - ${seg.nombre.padEnd(12)} ${inicio} → ${fin} (${duracion})`);
        }

        if (resultado.segmentos.length > 20) {
            logger.info(`\n... y ${resultado.segmentos.length - 20} más`);
        }

        logger.info('\n✅ Análisis completado\n');

    } catch (error: any) {
        logger.error('❌ Error:', error.message);
        logger.error(error.stack);
        process.exit(1);
    }
}

if (require.main === module) {
    main();
}

