/**
 * 🔍 ANALIZAR DISTRIBUCIÓN COMPLETA DE SI
 * 
 * Este script analiza la distribución completa de valores de SI en los archivos
 * para entender por qué hay 395 graves y 0 moderadas
 */

import { parseStabilityFile } from '../../utils/sessionParsers';
import * as fs from 'fs';
import * as path from 'path';
import { logger } from '../../utils/logger';

function normalizeSi(rawSi: any): number {
    if (rawSi === null || rawSi === undefined) return 0;
    const value = Number(rawSi);
    if (!Number.isFinite(value)) return 0;
    
    if (value >= 0 && value <= 1) return value;
    if (value > 1 && value <= 120) return Math.min(Math.max(value / 100, 0), 1);
    if (value > 0 && value < 0.2) {
        const scaled = value * 100;
        if (scaled <= 1.2) return Math.min(Math.max(scaled, 0), 1);
    }
    if (value < 0) return 0;
    return Math.min(Math.max(value, 0), 1);
}

(async () => {
    try {
        const vehicleId = 'DOBACK028';
        
        // Buscar en múltiples ubicaciones posibles
        const possiblePaths = [
            path.join(process.cwd(), 'data', 'datosDoback', 'CMadrid', vehicleId.toLowerCase(), 'estabilidad'),
            path.join(process.cwd(), 'backend', 'data', 'datosDoback', 'CMadrid', vehicleId.toLowerCase(), 'estabilidad'),
            path.join(process.cwd(), 'data', 'CMadrid', vehicleId.toLowerCase(), 'estabilidad'),
            path.join(process.cwd(), 'backend', 'data', 'CMadrid', vehicleId.toLowerCase(), 'estabilidad')
        ];
        
        let basePath: string | null = null;
        for (const possiblePath of possiblePaths) {
            if (fs.existsSync(possiblePath)) {
                basePath = possiblePath;
                break;
            }
        }
        
        if (!basePath) {
            throw new Error(`No se encontró carpeta de estabilidad. Buscado en: ${possiblePaths.join(', ')}`);
        }
        
        logger.info(`\n🔍 Analizando distribución de SI en archivos de estabilidad\n`);
        
        const files = fs.readdirSync(basePath)
            .filter(f => f.endsWith('.txt') && f.includes(vehicleId.toUpperCase()))
            .slice(0, 5); // Analizar primeros 5 archivos
        
        logger.info(`📁 Analizando ${files.length} archivos...\n`);
        
        let totalMeasurements = 0;
        const siValues: number[] = [];
        const siByCategory = {
            grave: [] as number[],
            moderada: [] as number[],
            leve: [] as number[],
            noEvento: [] as number[]
        };
        
        for (const fileName of files) {
            const filePath = path.join(basePath, fileName);
            logger.info(`📄 Procesando: ${fileName}`);
            
            try {
                const buffer = fs.readFileSync(filePath);
                const descartes: any = { ESTABILIDAD: [] };
                const stabilityData = parseStabilityFile(buffer, descartes);
                
                logger.info(`   ✅ ${stabilityData.length} mediciones parseadas`);
                
                for (const measurement of stabilityData) {
                    const rawSi = measurement.si;
                    const normalizedSi = normalizeSi(rawSi);
                    
                    siValues.push(normalizedSi);
                    totalMeasurements++;
                    
                    if (normalizedSi < 0.20) {
                        siByCategory.grave.push(normalizedSi);
                    } else if (normalizedSi < 0.35) {
                        siByCategory.moderada.push(normalizedSi);
                    } else if (normalizedSi < 0.50) {
                        siByCategory.leve.push(normalizedSi);
                    } else {
                        siByCategory.noEvento.push(normalizedSi);
                    }
                }
            } catch (error: any) {
                logger.error(`   ❌ Error procesando ${fileName}:`, error.message);
            }
        }
        
        logger.info(`\n📊 ESTADÍSTICAS GENERALES:`);
        logger.info(`   Total de mediciones: ${totalMeasurements}`);
        logger.info(`   Total de valores de SI: ${siValues.length}`);
        
        if (siValues.length > 0) {
            // Calcular estadísticas sin usar spread operator para evitar stack overflow
            let minSi = siValues[0];
            let maxSi = siValues[0];
            let sumSi = 0;
            for (const si of siValues) {
                if (si < minSi) minSi = si;
                if (si > maxSi) maxSi = si;
                sumSi += si;
            }
            const avgSi = sumSi / siValues.length;
            
            // Para percentiles, usar muestra representativa si hay muchos valores
            let sortedSi: number[];
            if (siValues.length > 100000) {
                // Muestra aleatoria para evitar problemas de memoria
                const sampleSize = 100000;
                const step = Math.floor(siValues.length / sampleSize);
                const sample = [];
                for (let i = 0; i < siValues.length; i += step) {
                    sample.push(siValues[i]);
                }
                sortedSi = sample.sort((a, b) => a - b);
            } else {
                sortedSi = [...siValues].sort((a, b) => a - b);
            }
            const medianSi = sortedSi[Math.floor(sortedSi.length / 2)];
            const p25 = sortedSi[Math.floor(sortedSi.length * 0.25)];
            const p75 = sortedSi[Math.floor(sortedSi.length * 0.75)];
            
            logger.info(`\n   Mínimo: ${minSi.toFixed(6)}`);
            logger.info(`   Máximo: ${maxSi.toFixed(6)}`);
            logger.info(`   Promedio: ${avgSi.toFixed(6)}`);
            logger.info(`   Mediana: ${medianSi.toFixed(6)}`);
            logger.info(`   Percentil 25: ${p25.toFixed(6)}`);
            logger.info(`   Percentil 75: ${p75.toFixed(6)}`);
        }
        
        logger.info(`\n📊 DISTRIBUCIÓN POR CATEGORÍA:`);
        logger.info(`   Graves (SI < 0.20): ${siByCategory.grave.length} (${((siByCategory.grave.length / totalMeasurements) * 100).toFixed(2)}%)`);
        logger.info(`   Moderadas (0.20 ≤ SI < 0.35): ${siByCategory.moderada.length} (${((siByCategory.moderada.length / totalMeasurements) * 100).toFixed(2)}%)`);
        logger.info(`   Leves (0.35 ≤ SI < 0.50): ${siByCategory.leve.length} (${((siByCategory.leve.length / totalMeasurements) * 100).toFixed(2)}%)`);
        logger.info(`   No eventos (SI ≥ 0.50): ${siByCategory.noEvento.length} (${((siByCategory.noEvento.length / totalMeasurements) * 100).toFixed(2)}%)`);
        
        if (siByCategory.grave.length > 0) {
            let minGrave = siByCategory.grave[0];
            let maxGrave = siByCategory.grave[0];
            let sumGrave = 0;
            for (const si of siByCategory.grave) {
                if (si < minGrave) minGrave = si;
                if (si > maxGrave) maxGrave = si;
                sumGrave += si;
            }
            const avgGrave = sumGrave / siByCategory.grave.length;
            
            logger.info(`\n   📊 Estadísticas GRAVES:`);
            logger.info(`      Mínimo: ${minGrave.toFixed(6)}`);
            logger.info(`      Máximo: ${maxGrave.toFixed(6)}`);
            logger.info(`      Promedio: ${avgGrave.toFixed(6)}`);
            
            // Mostrar primeros 10 valores graves
            logger.info(`\n   📋 Primeros 10 valores GRAVES:`);
            siByCategory.grave.slice(0, 10).forEach((si, idx) => {
                logger.info(`      ${idx + 1}. ${si.toFixed(6)}`);
            });
        }
        
        if (siByCategory.moderada.length > 0) {
            let minMod = siByCategory.moderada[0];
            let maxMod = siByCategory.moderada[0];
            let sumMod = 0;
            for (const si of siByCategory.moderada) {
                if (si < minMod) minMod = si;
                if (si > maxMod) maxMod = si;
                sumMod += si;
            }
            const avgMod = sumMod / siByCategory.moderada.length;
            
            logger.info(`\n   📊 Estadísticas MODERADAS:`);
            logger.info(`      Mínimo: ${minMod.toFixed(6)}`);
            logger.info(`      Máximo: ${maxMod.toFixed(6)}`);
            logger.info(`      Promedio: ${avgMod.toFixed(6)}`);
        }
        
        if (siByCategory.leve.length > 0) {
            let minLeve = siByCategory.leve[0];
            let maxLeve = siByCategory.leve[0];
            let sumLeve = 0;
            for (const si of siByCategory.leve) {
                if (si < minLeve) minLeve = si;
                if (si > maxLeve) maxLeve = si;
                sumLeve += si;
            }
            const avgLeve = sumLeve / siByCategory.leve.length;
            
            logger.info(`\n   📊 Estadísticas LEVES:`);
            logger.info(`      Mínimo: ${minLeve.toFixed(6)}`);
            logger.info(`      Máximo: ${maxLeve.toFixed(6)}`);
            logger.info(`      Promedio: ${avgLeve.toFixed(6)}`);
        }
        
        // Histograma de distribución
        logger.info(`\n📊 HISTOGRAMA DE DISTRIBUCIÓN (10 bins):`);
        const bins = 10;
        const binSize = 1.0 / bins;
        const histogram: number[] = new Array(bins).fill(0);
        
        for (const si of siValues) {
            const binIndex = Math.min(Math.floor(si / binSize), bins - 1);
            histogram[binIndex]++;
        }
        
        for (let i = 0; i < bins; i++) {
            const binStart = (i * binSize).toFixed(2);
            const binEnd = ((i + 1) * binSize).toFixed(2);
            const count = histogram[i];
            const percentage = ((count / siValues.length) * 100).toFixed(2);
            const bar = '█'.repeat(Math.floor((count / siValues.length) * 50));
            logger.info(`   [${binStart} - ${binEnd}): ${count.toString().padStart(6)} (${percentage.padStart(5)}%) ${bar}`);
        }
        
        process.exit(0);
    } catch (error: any) {
        logger.error('❌ Error:', error);
        logger.error(error.stack);
        process.exit(1);
    }
})();

