/**
 * Script de Análisis: Dirección de Giro (ax vs roll)
 * 
 * Analiza la coherencia entre ax y roll en eventos existentes para determinar
 * la interpretación física correcta y decidir si usar ax o roll para calcular dirección.
 * 
 * Uso: npx ts-node scripts/analyze_turn_direction.ts
 */

import { PrismaClient } from '@prisma/client';

const { logger } = require('./utils/logger');
const prisma = new PrismaClient();
import * as fs from 'fs';
import * as path from 'path';

interface EventAnalysis {
    id: string;
    turn_direction: string | null;
    lateral_accel: number | null;
    ax_details: number | null;
    roll_details: number | null;
    ay_details: number | null;
    lat: number | null;
    lon: number | null;
    timestamp: Date;
}

async function analyzeTurnDirection() {
    logger.info('🔍 Analizando dirección de giro (ax vs roll)...\n');

    try {
        // Conectar a BD
        await prisma.$connect();
        logger.info('✅ Conectado a base de datos\n');

        // Query para obtener eventos con ax y roll
        const events = await prisma.$queryRaw<EventAnalysis[]>`
            SELECT 
                id,
                turn_direction,
                lateral_accel,
                (details->>'ax')::FLOAT as ax_details,
                (details->>'roll')::FLOAT as roll_details,
                (details->>'ay')::FLOAT as ay_details,
                lat,
                lon,
                timestamp
            FROM stability_events
            WHERE details ? 'ax'
                AND details ? 'roll'
                AND (details->>'roll')::FLOAT IS NOT NULL
                AND (details->>'ax')::FLOAT IS NOT NULL
            ORDER BY timestamp DESC
            LIMIT 500;
        `;

        if (events.length === 0) {
            logger.info('⚠️ No se encontraron eventos con ambos ax y roll en details');
            return;
        }

        logger.info(`📊 Analizando ${events.length} eventos con ax y roll disponibles\n`);

        // Análisis de coherencia
        let coherentes = 0;
        let incoherentes = 0;
        let sinDireccion = 0;

        const analysisResults: Array<{
            id: string;
            ax: number;
            roll: number;
            turn_direction: string | null;
            coherente: boolean;
            lat: number | null;
            lon: number | null;
            timestamp: Date;
        }> = [];

        events.forEach(e => {
            if (e.ax_details === null || e.roll_details === null) return;

            const ax = e.ax_details;
            const roll = e.roll_details;

            // Coherencia: ambos positivos o ambos negativos
            const coherente = (ax > 0 && roll > 0) || (ax < 0 && roll < 0) || (ax === 0 && roll === 0);

            if (coherente) {
                coherentes++;
            } else {
                incoherentes++;
            }

            if (!e.turn_direction) {
                sinDireccion++;
            }

            analysisResults.push({
                id: e.id,
                ax,
                roll,
                turn_direction: e.turn_direction,
                coherente,
                lat: e.lat,
                lon: e.lon,
                timestamp: e.timestamp
            });
        });

        logger.info('📈 Análisis de Coherencia:');
        logger.info(`   Coherentes (ax y roll mismo signo): ${coherentes} (${((coherentes / events.length) * 100).toFixed(1)}%)`);
        logger.info(`   Incoherentes (ax y roll signo opuesto): ${incoherentes} (${((incoherentes / events.length) * 100).toFixed(1)}%)`);
        logger.info(`   Sin dirección asignada: ${sinDireccion} (${((sinDireccion / events.length) * 100).toFixed(1)}%)\n`);

        // Análisis por turn_direction
        const byDirection = {
            derecha: { total: 0, coherentes: 0, ax_positivos: 0, roll_positivos: 0 },
            izquierda: { total: 0, coherentes: 0, ax_negativos: 0, roll_negativos: 0 },
            frontal: { total: 0 },
            recto: { total: 0 }
        };

        analysisResults.forEach(r => {
            if (!r.turn_direction) return;

            const dir = r.turn_direction as keyof typeof byDirection;
            if (dir in byDirection) {
                byDirection[dir].total++;
                if (dir === 'derecha') {
                    if (r.ax > 0) byDirection[dir].ax_positivos++;
                    if (r.roll > 0) byDirection[dir].roll_positivos++;
                    if (r.coherente) byDirection[dir].coherentes++;
                } else if (dir === 'izquierda') {
                    if (r.ax < 0) byDirection[dir].ax_negativos++;
                    if (r.roll < 0) byDirection[dir].roll_negativos++;
                    if (r.coherente) byDirection[dir].coherentes++;
                }
            }
        });

        logger.info('📊 Análisis por Dirección:');
        Object.entries(byDirection).forEach(([dir, stats]) => {
            if (stats.total > 0) {
                logger.info(`   ${dir}:`);
                logger.info(`      Total: ${stats.total}`);
                if ('coherentes' in stats) {
                    logger.info(`      Coherentes: ${stats.coherentes} (${((stats.coherentes / stats.total) * 100).toFixed(1)}%)`);
                }
                if ('ax_positivos' in stats) {
                    logger.info(`      ax > 0: ${stats.ax_positivos} (${((stats.ax_positivos / stats.total) * 100).toFixed(1)}%)`);
                    logger.info(`      roll > 0: ${stats.roll_positivos} (${((stats.roll_positivos / stats.total) * 100).toFixed(1)}%)`);
                }
                if ('ax_negativos' in stats) {
                    logger.info(`      ax < 0: ${stats.ax_negativos} (${((stats.ax_negativos / stats.total) * 100).toFixed(1)}%)`);
                    logger.info(`      roll < 0: ${stats.roll_negativos} (${((stats.roll_negativos / stats.total) * 100).toFixed(1)}%)`);
                }
            }
        });
        logger.info('');

        // Correlación entre ax y roll
        const axValues = analysisResults.map(r => r.ax);
        const rollValues = analysisResults.map(r => r.roll);

        // Calcular correlación de Pearson
        const meanAx = axValues.reduce((a, b) => a + b, 0) / axValues.length;
        const meanRoll = rollValues.reduce((a, b) => a + b, 0) / rollValues.length;

        const covariance = axValues.reduce((sum, ax, i) => {
            return sum + (ax - meanAx) * (rollValues[i] - meanRoll);
        }, 0) / axValues.length;

        const stdAx = Math.sqrt(axValues.reduce((sum, ax) => sum + Math.pow(ax - meanAx, 2), 0) / axValues.length);
        const stdRoll = Math.sqrt(rollValues.reduce((sum, roll) => sum + Math.pow(roll - meanRoll, 2), 0) / rollValues.length);

        const correlation = covariance / (stdAx * stdRoll);

        logger.info('🔗 Correlación ax vs roll:');
        logger.info(`   Correlación de Pearson: ${correlation.toFixed(3)}`);
        if (correlation > 0.7) {
            logger.info('   → Alta correlación positiva: ax y roll están relacionados\n');
        } else if (correlation > 0.3) {
            logger.info('   → Correlación moderada: ax y roll tienen relación parcial\n');
        } else {
            logger.info('   → Baja correlación: ax y roll no están fuertemente relacionados\n');
        }

        // Generar reporte CSV
        const csvPath = path.join(process.cwd(), 'scripts', 'turn_direction_analysis.csv');
        const csvHeader = 'event_id,ax,roll,turn_direction,coherente,lat,lon,timestamp\n';
        const csvRows = analysisResults.map(r => 
            `${r.id},${r.ax.toFixed(3)},${r.roll.toFixed(3)},${r.turn_direction ?? 'N/A'},${r.coherente},${r.lat ?? 'N/A'},${r.lon ?? 'N/A'},${r.timestamp.toISOString()}`
        ).join('\n');

        fs.writeFileSync(csvPath, csvHeader + csvRows);
        logger.info(`💾 Reporte CSV guardado en: ${csvPath}\n`);

        // Recomendaciones
        logger.info('💡 Recomendaciones:');
        if (coherentes / events.length > 0.8) {
            logger.info('   ✅ Alta coherencia (>80%): ax y roll están alineados');
            logger.info('   → Se puede usar roll como fuente principal (más preciso)');
            logger.info('   → Usar ax como fallback si roll no está disponible\n');
        } else if (coherentes / events.length > 0.5) {
            logger.info('   ⚠️ Coherencia moderada (50-80%): ax y roll tienen relación parcial');
            logger.info('   → Considerar usar roll con validación de coherencia');
            logger.info('   → Si no hay coherencia, usar ax como fallback\n');
        } else {
            logger.info('   ❌ Baja coherencia (<50%): ax y roll no están alineados');
            logger.info('   → Necesita investigación adicional');
            logger.info('   → Verificar si hay problemas en los datos o en la interpretación\n');
        }

    } catch (error: any) {
        logger.error('❌ Error:', error.message);
        logger.error(error);
    } finally {
        await prisma.$disconnect();
        logger.info('✅ Desconectado de base de datos');
        process.exit(0);
    }
}

// Ejecutar
analyzeTurnDirection().catch(logger.error);
