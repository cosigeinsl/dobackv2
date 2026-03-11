/**
 * 🔍 ANALIZAR VALORES DE SI REALES EN ARCHIVOS
 * 
 * Este script analiza los valores de SI reales en los archivos para entender
 * por qué hay 395 graves y 0 moderadas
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
        const filePath = path.join(process.cwd(), 'backend', 'data', 'datosDoback', 'CMadrid', vehicleId.toLowerCase(), 'estabilidad', 'ESTABILIDAD_DOBACK028_20251002.txt');
        
        logger.info(`\n🔍 Analizando valores de SI en: ${filePath}\n`);
        
        const buffer = fs.readFileSync(filePath);
        const descartes: any = { ESTABILIDAD: [] };
        const stabilityData = parseStabilityFile(buffer, descartes);
        
        logger.info(`📊 Total de mediciones: ${stabilityData.length}`);
        
        // Analizar valores de SI
        const siValues: number[] = [];
        const siRawValues: any[] = [];
        const siNormalizedValues: number[] = [];
        
        for (const measurement of stabilityData) {
            const rawSi = measurement.si;
            const normalizedSi = normalizeSi(rawSi);
            
            siValues.push(normalizedSi);
            siRawValues.push(rawSi);
            siNormalizedValues.push(normalizedSi);
        }
        
        // Estadísticas
        const minSi = Math.min(...siValues);
        const maxSi = Math.max(...siValues);
        const avgSi = siValues.reduce((a, b) => a + b, 0) / siValues.length;
        
        logger.info(`\n📊 ESTADÍSTICAS DE SI (normalizado):`);
        logger.info(`   Mínimo: ${minSi.toFixed(6)}`);
        logger.info(`   Máximo: ${maxSi.toFixed(6)}`);
        logger.info(`   Promedio: ${avgSi.toFixed(6)}`);
        
        // Distribución
        let graves = 0;
        let moderadas = 0;
        let leves = 0;
        let noEventos = 0;
        
        for (const si of siValues) {
            if (si < 0.20) graves++;
            else if (si < 0.35) moderadas++;
            else if (si < 0.50) leves++;
            else noEventos++;
        }
        
        logger.info(`\n📊 DISTRIBUCIÓN:`);
        logger.info(`   Graves (SI < 0.20): ${graves}`);
        logger.info(`   Moderadas (0.20 ≤ SI < 0.35): ${moderadas}`);
        logger.info(`   Leves (0.35 ≤ SI < 0.50): ${leves}`);
        logger.info(`   No eventos (SI ≥ 0.50): ${noEventos}`);
        
        // Mostrar primeros 20 valores de SI crudos y normalizados
        logger.info(`\n📋 PRIMEROS 20 VALORES DE SI:`);
        logger.info(`   Raw SI → Normalized SI`);
        for (let i = 0; i < Math.min(20, siRawValues.length); i++) {
            const raw = siRawValues[i];
            const normalized = siNormalizedValues[i];
            const classification = normalized < 0.20 ? 'GRAVE' : normalized < 0.35 ? 'MODERADA' : normalized < 0.50 ? 'LEVE' : 'NO EVENTO';
            logger.info(`   ${raw} → ${normalized.toFixed(6)} (${classification})`);
        }
        
        // Buscar valores de SI que generan graves
        logger.info(`\n🔍 VALORES DE SI QUE GENERAN GRAVES (primeros 10):`);
        let count = 0;
        for (let i = 0; i < siRawValues.length && count < 10; i++) {
            const normalized = siNormalizedValues[i];
            if (normalized < 0.20) {
                logger.info(`   Raw: ${siRawValues[i]}, Normalized: ${normalized.toFixed(6)}`);
                count++;
            }
        }
        
        process.exit(0);
    } catch (error: any) {
        logger.error('❌ Error:', error);
        logger.error(error.stack);
        process.exit(1);
    }
})();

