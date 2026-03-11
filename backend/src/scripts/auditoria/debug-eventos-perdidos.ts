/**
 * 🔍 DEBUG: ¿Por qué se pierden eventos?
 * 
 * Este script analiza por qué solo se guardan 34 eventos de 410 posibles
 */

import { prisma } from '../../lib/prisma';
import { logger } from '../../utils/logger';
import { parseStabilityFile } from '../../utils/sessionParsers';
import * as fs from 'fs';
import * as path from 'path';

interface EventAnalysis {
    totalFromFiles: number;
    totalInDB: number;
    lostEvents: number;
    
    // Razones de pérdida
    noGPS: number;
    noSI: number;
    siTooHigh: number;
    notDetected: number;
    
    // Distribución de SI
    siDistribution: {
        grave: number[];
        moderada: number[];
        leve: number[];
        noEvento: number[];
    };
}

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

async function analyzeEvents(vehicleIdentifier: string, from: string, to: string): Promise<EventAnalysis> {
    const fromDate = new Date(from);
    const toDate = new Date(to);
    toDate.setHours(23, 59, 59, 999);
    
    // Buscar vehículo
    const vehicle = await prisma.vehicle.findFirst({
        where: {
            identifier: {
                equals: vehicleIdentifier,
                mode: 'insensitive'
            }
        }
    });
    
    if (!vehicle) {
        throw new Error(`Vehículo ${vehicleIdentifier} no encontrado`);
    }
    
    // Obtener sesiones
    const sessions = await prisma.session.findMany({
        where: {
            vehicleId: vehicle.id,
            startTime: {
                gte: fromDate,
                lte: toDate
            }
        },
        select: {
            id: true,
            startTime: true
        }
    });
    
    const sessionIds = sessions.map(s => s.id);
    
    // Obtener eventos de BD
    const dbEvents = await prisma.stability_events.findMany({
        where: {
            session_id: { in: sessionIds }
        }
    });
    
    // Buscar archivos de estabilidad
    const possiblePaths = [
        path.join(process.cwd(), 'data', 'datosDoback', 'CMadrid', vehicleIdentifier.toLowerCase()),
        path.join(process.cwd(), 'data', 'CMadrid', vehicleIdentifier.toLowerCase()),
        path.join(process.cwd(), 'backend', 'data', 'datosDoback', 'CMadrid', vehicleIdentifier.toLowerCase()),
        path.join(process.cwd(), 'backend', 'data', 'CMadrid', vehicleIdentifier.toLowerCase())
    ];
    
    let basePath: string | null = null;
    for (const possiblePath of possiblePaths) {
        if (fs.existsSync(possiblePath)) {
            basePath = possiblePath;
            break;
        }
    }
    
    if (!basePath) {
        throw new Error('No se encontraron archivos de estabilidad');
    }
    
    const stabilityPath = path.join(basePath, 'estabilidad');
    if (!fs.existsSync(stabilityPath)) {
        throw new Error('No se encontró carpeta de estabilidad');
    }
    
    const stabilityFiles = fs.readdirSync(stabilityPath)
        .filter(f => f.endsWith('.txt') && f.includes(vehicleIdentifier.toUpperCase()))
        .map(f => path.join(stabilityPath, f))
        .filter(f => {
            const dateMatch = f.match(/(\d{8})/);
            if (!dateMatch) return false;
            const fileDate = new Date(
                parseInt(dateMatch[1].substring(0, 4)),
                parseInt(dateMatch[1].substring(4, 6)) - 1,
                parseInt(dateMatch[1].substring(6, 8))
            );
            return fileDate >= fromDate && fileDate <= toDate;
        });
    
    // Analizar archivos
    let totalFromFiles = 0;
    const siDistribution = {
        grave: [] as number[],
        moderada: [] as number[],
        leve: [] as number[],
        noEvento: [] as number[]
    };
    
    for (const filePath of stabilityFiles) {
        try {
            const buffer = fs.readFileSync(filePath);
            const descartes: any = { ESTABILIDAD: [] };
            const stabilityData = parseStabilityFile(buffer, descartes);
            
            for (const measurement of stabilityData) {
                const si = measurement.si || 0;
                const normalizedSi = normalizeSi(si);
                
                if (normalizedSi >= 0.50) {
                    siDistribution.noEvento.push(normalizedSi);
                    continue;
                }
                
                totalFromFiles++;
                
                if (normalizedSi < 0.20) {
                    siDistribution.grave.push(normalizedSi);
                } else if (normalizedSi < 0.35) {
                    siDistribution.moderada.push(normalizedSi);
                } else {
                    siDistribution.leve.push(normalizedSi);
                }
            }
        } catch (error: any) {
            logger.warn(`Error procesando archivo ${filePath}:`, error.message);
        }
    }
    
    // Analizar eventos de BD
    let noGPS = 0;
    let noSI = 0;
    let siTooHigh = 0;
    
    for (const event of dbEvents) {
        const details = (event.details as any) || {};
        const si = details.si || details.valores?.si || 0;
        const normalizedSi = normalizeSi(si);
        
        if (!event.lat || !event.lon || event.lat === 0 || event.lon === 0) {
            noGPS++;
        }
        
        if (!si || si === 0) {
            noSI++;
        }
        
        if (normalizedSi >= 0.50) {
            siTooHigh++;
        }
    }
    
    return {
        totalFromFiles,
        totalInDB: dbEvents.length,
        lostEvents: totalFromFiles - dbEvents.length,
        noGPS,
        noSI,
        siTooHigh,
        notDetected: totalFromFiles - dbEvents.length - noGPS - noSI - siTooHigh,
        siDistribution
    };
}

// Ejecutar
(async () => {
    try {
        const vehicleId = process.argv[2] || 'DOBACK028';
        const from = process.argv[3] || '2025-10-01';
        const to = process.argv[4] || '2025-10-31';
        
        logger.info(`\n🔍 DEBUG: Análisis de Eventos Perdidos`);
        logger.info(`Vehículo: ${vehicleId}`);
        logger.info(`Rango: ${from} a ${to}\n`);
        
        const analysis = await analyzeEvents(vehicleId, from, to);
        
        logger.info('\n📊 RESULTADO DEL ANÁLISIS');
        logger.info('========================');
        logger.info(`\n📁 Eventos desde archivos: ${analysis.totalFromFiles}`);
        logger.info(`💾 Eventos en BD: ${analysis.totalInDB}`);
        logger.info(`❌ Eventos perdidos: ${analysis.lostEvents}`);
        
        logger.info(`\n🔍 DISTRIBUCIÓN DE SI (desde archivos):`);
        logger.info(`   Graves (SI < 0.20): ${analysis.siDistribution.grave.length}`);
        logger.info(`   Moderadas (0.20 ≤ SI < 0.35): ${analysis.siDistribution.moderada.length}`);
        logger.info(`   Leves (0.35 ≤ SI < 0.50): ${analysis.siDistribution.leve.length}`);
        logger.info(`   No eventos (SI ≥ 0.50): ${analysis.siDistribution.noEvento.length}`);
        
        if (analysis.siDistribution.grave.length > 0) {
            const minGrave = Math.min(...analysis.siDistribution.grave);
            const maxGrave = Math.max(...analysis.siDistribution.grave);
            const avgGrave = analysis.siDistribution.grave.reduce((a, b) => a + b, 0) / analysis.siDistribution.grave.length;
            logger.info(`\n   📊 Estadísticas GRAVES:`);
            logger.info(`      Mínimo: ${minGrave.toFixed(3)}`);
            logger.info(`      Máximo: ${maxGrave.toFixed(3)}`);
            logger.info(`      Promedio: ${avgGrave.toFixed(3)}`);
        }
        
        if (analysis.siDistribution.moderada.length > 0) {
            const minMod = Math.min(...analysis.siDistribution.moderada);
            const maxMod = Math.max(...analysis.siDistribution.moderada);
            const avgMod = analysis.siDistribution.moderada.reduce((a, b) => a + b, 0) / analysis.siDistribution.moderada.length;
            logger.info(`\n   📊 Estadísticas MODERADAS:`);
            logger.info(`      Mínimo: ${minMod.toFixed(3)}`);
            logger.info(`      Máximo: ${maxMod.toFixed(3)}`);
            logger.info(`      Promedio: ${avgMod.toFixed(3)}`);
        }
        
        logger.info(`\n⚠️ RAZONES DE PÉRDIDA:`);
        logger.info(`   Sin GPS válido: ${analysis.noGPS}`);
        logger.info(`   Sin SI: ${analysis.noSI}`);
        logger.info(`   SI demasiado alto: ${analysis.siTooHigh}`);
        logger.info(`   No detectados: ${analysis.notDetected}`);
        
        // Guardar resultado
        const fs = require('fs');
        const outputPath = path.join(__dirname, '../../../../docs/AUDITORIA/reportes/debug-eventos-perdidos.json');
        fs.writeFileSync(outputPath, JSON.stringify(analysis, null, 2));
        logger.info(`\n💾 Resultado guardado en: ${outputPath}`);
        
        process.exit(0);
    } catch (error: any) {
        logger.error('❌ Error en análisis:', error);
        logger.error(error.stack);
        process.exit(1);
    }
})();

