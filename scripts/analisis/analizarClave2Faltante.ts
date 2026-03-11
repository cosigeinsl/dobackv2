/**
 * 🔍 ANÁLISIS: ¿Por qué no hay Clave 2 (EMERGENCIA)?
 * 
 * Analiza los datos reales para entender por qué no se detecta Clave 2
 * cuando el rotativo está ON y el vehículo debería estar en movimiento.
 */

import * as fs from 'fs';
import * as path from 'path';
import { parseGPSRobust } from '../../backend/src/services/parsers/RobustGPSParser';
import { parseRotativoRobust } from '../../backend/src/services/parsers/RobustRotativoParser';

const { logger } = require('../utils/logger');

const ARCHIVOS_DIR = path.join(__dirname, '../../backend/data/datosDoback/CMadrid/doback028');

interface AnalisisPunto {
    timestamp: Date;
    rotativoOn: boolean;
    velocidad: number;
    enMovimiento: boolean;
    deberiaSerClave2: boolean;
    razon: string;
}

function analizarClave2() {
    logger.info('🔍 Analizando por qué no hay Clave 2 (EMERGENCIA)...\n');

    // Leer archivos
    const gpsFile = path.join(ARCHIVOS_DIR, 'GPS', 'GPS_DOBACK028_20251204.txt');
    const rotFile = path.join(ARCHIVOS_DIR, 'ROTATIVO', 'ROTATIVO_DOBACK028_20251204.txt');

    if (!fs.existsSync(gpsFile) || !fs.existsSync(rotFile)) {
        logger.error('❌ Archivos no encontrados');
        return;
    }

    const gpsBuffer = fs.readFileSync(gpsFile);
    const rotBuffer = fs.readFileSync(rotFile);

    const baseDate = new Date('2025-12-04T00:00:00Z');
    const gpsResult = parseGPSRobust(gpsBuffer, baseDate);
    const rotResult = parseRotativoRobust(rotBuffer, baseDate);

    const gpsPuntos = gpsResult.puntos || [];
    const rotMediciones = rotResult.mediciones || [];

    logger.info(`📊 GPS puntos: ${gpsPuntos.length}`);
    logger.info(`📊 Rotativo mediciones: ${rotMediciones.length}\n`);

    // Indexar rotativo por timestamp
    const rotativoMap = new Map<number, boolean>();
    for (const r of rotMediciones) {
        const ts = r.timestamp.getTime();
        const isOn = r.state === 'ON' || r.state === '1' || Number(r.state) === 1;
        rotativoMap.set(ts, isOn);
    }

    // Analizar puntos GPS donde rotativo está ON
    const MIN_MOVEMENT_SPEED_KMH = 8;
    const puntosConRotativoOn: AnalisisPunto[] = [];
    let ultimoRotativoState: { state: boolean; timestamp: number } | null = null;
    const ROTATIVO_HOLD_SECONDS = 30;

    for (const gps of gpsPuntos) {
        const gpsTs = gps.timestamp.getTime();
        
        // Buscar estado de rotativo más cercano
        let rotativoOn = false;
        let rotativoTimestamp = 0;
        
        for (const r of rotMediciones) {
            const rTs = r.timestamp.getTime();
            if (rTs <= gpsTs) {
                const isOn = r.state === 'ON' || r.state === '1' || Number(r.state) === 1;
                rotativoOn = isOn;
                rotativoTimestamp = rTs;
            } else {
                break;
            }
        }

        // Aplicar hold time (si cambió recientemente, mantener estado anterior)
        if (ultimoRotativoState && rotativoOn !== ultimoRotativoState.state) {
            const timeSinceChange = (gpsTs - ultimoRotativoState.timestamp) / 1000;
            if (timeSinceChange < ROTATIVO_HOLD_SECONDS) {
                rotativoOn = ultimoRotativoState.state; // Mantener estado anterior
            }
        }

        if (ultimoRotativoState?.state !== rotativoOn) {
            ultimoRotativoState = { state: rotativoOn, timestamp: gpsTs };
        }

        // Si rotativo está ON, analizar
        if (rotativoOn) {
            const velocidad = gps.speed || 0;
            const enMovimiento = velocidad >= MIN_MOVEMENT_SPEED_KMH;
            const deberiaSerClave2 = rotativoOn && enMovimiento;

            let razon = '';
            if (!deberiaSerClave2) {
                if (velocidad < MIN_MOVEMENT_SPEED_KMH) {
                    razon = `Velocidad ${velocidad.toFixed(1)} km/h < ${MIN_MOVEMENT_SPEED_KMH} km/h`;
                } else {
                    razon = 'Desconocido';
                }
            } else {
                razon = '✅ Debería ser Clave 2';
            }

            puntosConRotativoOn.push({
                timestamp: gps.timestamp,
                rotativoOn,
                velocidad,
                enMovimiento,
                deberiaSerClave2,
                razon
            });
        }
    }

    logger.info(`\n📊 Puntos con rotativo ON: ${puntosConRotativoOn.length}`);
    logger.info(`📊 Puntos que deberían ser Clave 2: ${puntosConRotativoOn.filter(p => p.deberiaSerClave2).length}\n`);

    // Agrupar por períodos
    const periodos: Array<{
        inicio: Date;
        fin: Date;
        puntos: AnalisisPunto[];
        velocidadMax: number;
        velocidadMin: number;
        velocidadPromedio: number;
        enMovimientoCount: number;
        deberiaSerClave2Count: number;
    }> = [];

    let periodoActual: typeof periodos[0] | null = null;
    const GAP_SECONDS = 60; // 1 minuto de gap = nuevo período

    for (const punto of puntosConRotativoOn) {
        if (!periodoActual) {
            periodoActual = {
                inicio: punto.timestamp,
                fin: punto.timestamp,
                puntos: [punto],
                velocidadMax: punto.velocidad,
                velocidadMin: punto.velocidad,
                velocidadPromedio: punto.velocidad,
                enMovimientoCount: punto.enMovimiento ? 1 : 0,
                deberiaSerClave2Count: punto.deberiaSerClave2 ? 1 : 0
            };
        } else {
            const gapSeconds = (punto.timestamp.getTime() - periodoActual.fin.getTime()) / 1000;
            
            if (gapSeconds > GAP_SECONDS) {
                // Nuevo período
                periodos.push(periodoActual);
                periodoActual = {
                    inicio: punto.timestamp,
                    fin: punto.timestamp,
                    puntos: [punto],
                    velocidadMax: punto.velocidad,
                    velocidadMin: punto.velocidad,
                    velocidadPromedio: punto.velocidad,
                    enMovimientoCount: punto.enMovimiento ? 1 : 0,
                    deberiaSerClave2Count: punto.deberiaSerClave2 ? 1 : 0
                };
            } else {
                // Continuar período actual
                periodoActual.fin = punto.timestamp;
                periodoActual.puntos.push(punto);
                periodoActual.velocidadMax = Math.max(periodoActual.velocidadMax, punto.velocidad);
                periodoActual.velocidadMin = Math.min(periodoActual.velocidadMin, punto.velocidad);
                periodoActual.velocidadPromedio = periodoActual.puntos.reduce((sum, p) => sum + p.velocidad, 0) / periodoActual.puntos.length;
                if (punto.enMovimiento) periodoActual.enMovimientoCount++;
                if (punto.deberiaSerClave2) periodoActual.deberiaSerClave2Count++;
            }
        }
    }

    if (periodoActual) {
        periodos.push(periodoActual);
    }

    logger.info(`\n📊 Períodos con rotativo ON: ${periodos.length}\n`);

    // Mostrar períodos que deberían ser Clave 2
    for (let i = 0; i < periodos.length; i++) {
        const p = periodos[i];
        const duracionSegundos = (p.fin.getTime() - p.inicio.getTime()) / 1000;
        const porcentajeMovimiento = (p.enMovimientoCount / p.puntos.length) * 100;
        const porcentajeClave2 = (p.deberiaSerClave2Count / p.puntos.length) * 100;

        logger.info(`\n🔹 Período ${i + 1}:`);
        logger.info(`   Inicio: ${p.inicio.toLocaleTimeString('es-ES')}`);
        logger.info(`   Fin: ${p.fin.toLocaleTimeString('es-ES')}`);
        logger.info(`   Duración: ${Math.round(duracionSegundos)}s (${Math.round(duracionSegundos / 60)} min)`);
        logger.info(`   Puntos: ${p.puntos.length}`);
        logger.info(`   Velocidad: min=${p.velocidadMin.toFixed(1)}, max=${p.velocidadMax.toFixed(1)}, prom=${p.velocidadPromedio.toFixed(1)} km/h`);
        logger.info(`   En movimiento: ${p.enMovimientoCount}/${p.puntos.length} (${porcentajeMovimiento.toFixed(1)}%)`);
        logger.info(`   Debería ser Clave 2: ${p.deberiaSerClave2Count}/${p.puntos.length} (${porcentajeClave2.toFixed(1)}%)`);

        if (porcentajeClave2 > 50) {
            logger.info(`   ⚠️  ESTE PERÍODO DEBERÍA SER CLAVE 2 (EMERGENCIA)`);
        } else if (porcentajeMovimiento > 0) {
            logger.info(`   ⚠️  Tiene movimiento pero no suficiente para Clave 2`);
        }
    }

    // Resumen
    const periodosConClave2 = periodos.filter(p => {
        const porcentaje = (p.deberiaSerClave2Count / p.puntos.length) * 100;
        return porcentaje > 50;
    });

    logger.info(`\n\n📊 RESUMEN:`);
    logger.info(`   Períodos con rotativo ON: ${periodos.length}`);
    logger.info(`   Períodos que deberían ser Clave 2: ${periodosConClave2.length}`);
    logger.info(`   Total puntos con rotativo ON: ${puntosConRotativoOn.length}`);
    logger.info(`   Puntos que deberían ser Clave 2: ${puntosConRotativoOn.filter(p => p.deberiaSerClave2).length}`);
}

analizarClave2();

