/**
 * 🔍 VALIDACIÓN DE PRECISIÓN: Comparar KPIs con Archivos Originales
 * 
 * Este script valida que los valores calculados por el sistema coinciden
 * con los valores REALES calculados desde los archivos originales.
 * 
 * NO valida fórmulas matemáticas, valida PRECISIÓN:
 * - ¿La distancia calculada coincide con la distancia REAL?
 * - ¿Los eventos detectados coinciden con los eventos REALES?
 * - ¿El rotativo calculado coincide con el rotativo REAL?
 */

import { prisma } from '../../lib/prisma';
import { logger } from '../../utils/logger';
import { parseGPSFile, parseStabilityFile, parseRotativoFile } from '../../utils/sessionParsers';
import * as fs from 'fs';
import * as path from 'path';

interface ValidationResult {
    vehicleIdentifier: string;
    from: string;
    to: string;
    
    // 📁 Valores desde archivos originales
    fileDistanceKm: number;
    fileEventsTotal: number;
    fileEventsGrave: number;
    fileEventsModerada: number;
    fileEventsLeve: number;
    fileRotativoOnSeconds: number;
    fileRotativoOnPercentage: number;
    
    // 💾 Valores en base de datos
    dbDistanceKm: number;
    dbEventsTotal: number;
    dbEventsGrave: number;
    dbEventsModerada: number;
    dbEventsLeve: number;
    dbRotativoOnSeconds: number;
    
    // 📊 Valores calculados por sistema (endpoints)
    systemDistanceKm: number;
    systemEventsTotal: number;
    systemEventsGrave: number;
    systemEventsModerada: number;
    systemEventsLeve: number;
    systemRotativoPercentage: number;
    
    // ⚠️ Diferencias
    distanceDiff: number;
    distanceDiffPercent: number;
    eventsDiff: number;
    rotativoDiff: number;
    rotativoDiffPercent: number;
    
    // 🔍 Diagnóstico
    filesFound: string[];
    filesMissing: string[];
    gpsPointsInFiles: number;
    gpsPointsInDB: number;
    eventsInFiles: number;
    eventsInDB: number;
    rotativoSamplesInFiles: number;
    rotativoSamplesInDB: number;
    issues: string[];
}

/**
 * Buscar archivos originales en el sistema de archivos
 */
function findOriginalFiles(vehicleIdentifier: string, from: Date, to: Date): {
    gpsFiles: string[];
    stabilityFiles: string[];
    rotativoFiles: string[];
} {
    // Buscar en múltiples ubicaciones posibles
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
        logger.warn(`Ruta no encontrada. Buscado en: ${possiblePaths.join(', ')}`);
        return { gpsFiles: [], stabilityFiles: [], rotativoFiles: [] };
    }
    
    if (!fs.existsSync(basePath)) {
        logger.warn(`Ruta no encontrada: ${basePath}`);
        return { gpsFiles: [], stabilityFiles: [], rotativoFiles: [] };
    }
    
    const gpsPath = path.join(basePath, 'GPS');
    const stabilityPath = path.join(basePath, 'estabilidad');
    const rotativoPath = path.join(basePath, 'ROTATIVO');
    
    const gpsFiles: string[] = [];
    const stabilityFiles: string[] = [];
    const rotativoFiles: string[] = [];
    
    // Buscar archivos GPS
    if (fs.existsSync(gpsPath)) {
        const files = fs.readdirSync(gpsPath)
            .filter(f => f.endsWith('.txt') && f.includes(vehicleIdentifier.toUpperCase()))
            .map(f => path.join(gpsPath, f))
            .filter(f => {
                // Filtrar por fecha en el nombre del archivo
                const dateMatch = f.match(/(\d{8})/);
                if (!dateMatch) return false;
                const fileDate = new Date(
                    parseInt(dateMatch[1].substring(0, 4)),
                    parseInt(dateMatch[1].substring(4, 6)) - 1,
                    parseInt(dateMatch[1].substring(6, 8))
                );
                return fileDate >= from && fileDate <= to;
            });
        gpsFiles.push(...files);
    }
    
    // Buscar archivos Estabilidad
    if (fs.existsSync(stabilityPath)) {
        const files = fs.readdirSync(stabilityPath)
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
                return fileDate >= from && fileDate <= to;
            });
        stabilityFiles.push(...files);
    }
    
    // Buscar archivos Rotativo
    if (fs.existsSync(rotativoPath)) {
        const files = fs.readdirSync(rotativoPath)
            .filter(f => f.endsWith('.txt') && f.includes(vehicleIdentifier.toUpperCase()))
            .map(f => path.join(rotativoPath, f))
            .filter(f => {
                const dateMatch = f.match(/(\d{8})/);
                if (!dateMatch) return false;
                const fileDate = new Date(
                    parseInt(dateMatch[1].substring(0, 4)),
                    parseInt(dateMatch[1].substring(4, 6)) - 1,
                    parseInt(dateMatch[1].substring(6, 8))
                );
                return fileDate >= from && fileDate <= to;
            });
        rotativoFiles.push(...files);
    }
    
    return { gpsFiles, stabilityFiles, rotativoFiles };
}

/**
 * Calcular distancia desde archivos GPS originales
 */
async function calculateDistanceFromFiles(gpsFiles: string[]): Promise<{
    distanceKm: number;
    pointsCount: number;
}> {
    let totalDistanceKm = 0;
    let totalPoints = 0;
    
    const toRad = (deg: number) => (deg * Math.PI) / 180;
    const haversineKm = (lat1: number, lon1: number, lat2: number, lon2: number): number => {
        const R = 6371; // Radio de la Tierra en km
        const dLat = toRad(lat2 - lat1);
        const dLon = toRad(lon2 - lon1);
        const a = Math.sin(dLat / 2) * Math.sin(dLat / 2) +
            Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) *
            Math.sin(dLon / 2) * Math.sin(dLon / 2);
        const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
        return R * c;
    };
    
    for (const filePath of gpsFiles) {
        try {
            const buffer = fs.readFileSync(filePath);
            const descartes: Record<string, unknown> = { GPS: [] };
            const gpsData = parseGPSFile(buffer, descartes);
            
            totalPoints += gpsData.length;
            
            // Aplicar filtros estrictos (mismos que en el sistema)
            const validPoints = gpsData.filter((point: Record<string, unknown>) => {
                if (!point.latitude || !point.longitude) return false;
                if (point.latitude === 0 && point.longitude === 0) return false;
                
                // Solo Madrid
                if (point.latitude < 40.15 || point.latitude > 40.80) return false;
                if (point.longitude < -4.10 || point.longitude > -3.30) return false;
                
                // Satélites
                const satellitesCount = typeof point.satellites === 'number' ? point.satellites : null;
                if (satellitesCount !== null && satellitesCount < 4) return false;
                
                return true;
            });
            
            // Calcular distancia punto por punto
            for (let i = 1; i < validPoints.length; i++) {
                const prev = validPoints[i - 1];
                const curr = validPoints[i];
                
                const segmentKm = haversineKm(
                    prev.latitude, prev.longitude,
                    curr.latitude, curr.longitude
                );
                
                // Filtrar saltos > 10 km
                if (segmentKm <= 10) {
                    totalDistanceKm += segmentKm;
                }
            }
        } catch (error: unknown) {
            logger.warn(`Error procesando archivo GPS ${filePath}:`, (error as { message?: string }).message);
        }
    }
    
    return { distanceKm: totalDistanceKm, pointsCount: totalPoints };
}

/**
 * Contar eventos desde archivos de estabilidad originales
 */
async function countEventsFromFiles(stabilityFiles: string[]): Promise<{
    total: number;
    grave: number;
    moderada: number;
    leve: number;
    pointsCount: number;
}> {
    let total = 0;
    let grave = 0;
    let moderada = 0;
    let leve = 0;
    let totalPoints = 0;
    
    function normalizeSi(rawSi: number | null | undefined): number | null {
        if (rawSi === null || rawSi === undefined) return null;
        const value = Number(rawSi);
        if (!Number.isFinite(value)) return null;
        
        // Si SI está en rango 0-1, usarlo directamente
        if (value >= 0 && value <= 1) return value;
        
        // ✅ CORREGIDO: Valores almacenados como porcentajes (90 → 0.9)
        // Misma fórmula que el código real (eventDetector.ts, kpis.ts, StabilityMeasurementRepository.ts)
        if (value > 1 && value <= 120) {
            return Math.min(Math.max(value / 100, 0), 1);
        }
        
        // Valores muy pequeños (0.009 → 0.9) se escalan cuando el resultado permanece bajo 1.2
        if (value > 0 && value < 0.2) {
            const scaled = value * 100;
            if (scaled <= 1.2) {
                return Math.min(Math.max(scaled, 0), 1);
            }
        }
        
        if (value < 0) return 0;
        
        return Math.min(Math.max(value, 0), 1);
    }
    
    for (const filePath of stabilityFiles) {
        try {
            const buffer = fs.readFileSync(filePath);
            const descartes: Record<string, unknown> = { ESTABILIDAD: [] };
            const stabilityData = parseStabilityFile(buffer, descartes);
            
            totalPoints += stabilityData.length;
            
            // Detectar eventos (SI < 0.50) - Igual que el sistema real
            // ✅ CORREGIDO: Ignorar valores nulos (SI = 0.000000)
            for (const measurement of stabilityData) {
                const si = measurement.si || 0;
                const normalizedSi = normalizeSi(si);
                
                // Ignorar valores nulos/inválidos (SI = 0.000000)
                if (normalizedSi === null || normalizedSi === 0) continue;
                
                // Solo contar eventos con SI < 0.50 (igual que sistema real)
                if (normalizedSi >= 0.50) continue;
                
                total++;
                
                // Clasificar por severidad (igual que sistema real)
                if (normalizedSi < 0.20) {
                    grave++;
                } else if (normalizedSi < 0.35) {
                    moderada++;
                } else {
                    leve++;
                }
            }
        } catch (error: unknown) {
            logger.warn(`Error procesando archivo de estabilidad ${filePath}:`, (error as { message?: string }).message);
        }
    }
    
    return { total, grave, moderada, leve, pointsCount: totalPoints };
}

/**
 * Calcular rotativo desde archivos originales
 */
async function calculateRotativoFromFiles(rotativoFiles: string[]): Promise<{
    onSeconds: number;
    samplesCount: number;
}> {
    let onSamples = 0;
    let totalSamples = 0;
    const ROTATIVO_SAMPLE_INTERVAL = 15; // segundos por muestra
    
    for (const filePath of rotativoFiles) {
        try {
            const buffer = fs.readFileSync(filePath);
            const descartes: Record<string, unknown> = { ROTATIVO: [] };
            const rotativoData = parseRotativoFile(buffer, descartes);
            
            totalSamples += rotativoData.length;
            
            // Contar muestras ON (state = 1 o 2, o string '1'/'2')
            for (const sample of rotativoData) {
                const state = typeof sample.state === 'string' ? parseInt(sample.state) : sample.state;
                if (state === 1 || state === 2) {
                    onSamples++;
                }
            }
        } catch (error: unknown) {
            logger.warn(`Error procesando archivo rotativo ${filePath}:`, (error as { message?: string }).message);
        }
    }
    
    const onSeconds = onSamples * ROTATIVO_SAMPLE_INTERVAL;
    
    return { onSeconds, samplesCount: totalSamples };
}

/**
 * Validar precisión de KPIs
 */
export async function validateKPIsPrecision(
    vehicleIdentifier: string,
    from: string,
    to: string
): Promise<ValidationResult> {
    logger.info(`🔍 Iniciando validación de precisión para ${vehicleIdentifier}`, { from, to });
    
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
    
    // 1. Buscar archivos originales
    const { gpsFiles, stabilityFiles, rotativoFiles } = findOriginalFiles(vehicleIdentifier, fromDate, toDate);
    
    logger.info(`📁 Archivos encontrados`, {
        gps: gpsFiles.length,
        stability: stabilityFiles.length,
        rotativo: rotativoFiles.length
    });
    
    // 2. Calcular valores desde archivos originales
    const fileDistance = await calculateDistanceFromFiles(gpsFiles);
    const fileEvents = await countEventsFromFiles(stabilityFiles);
    const fileRotativo = await calculateRotativoFromFiles(rotativoFiles);
    
    // 3. Obtener valores de base de datos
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
            matcheddistance: true
        }
    });
    
    const sessionIds = sessions.map(s => s.id);
    
    // Distancia desde BD
    const dbDistance = sessions.reduce((sum, s) => {
        const matchedDist = (s as Record<string, unknown>).matcheddistance as number | null;
        if (matchedDist && matchedDist > 0 && matchedDist < 100_000_000) {
            return sum + (matchedDist / 1000);
        }
        return sum;
    }, 0);
    
    // Eventos desde BD
    const dbEvents = await prisma.stability_events.findMany({
        where: {
            session_id: { in: sessionIds }
        }
    });
    
    // Contar eventos por severidad
    let dbGrave = 0;
    let dbModerada = 0;
    let dbLeve = 0;
    
    for (const event of dbEvents) {
        const details = (event.details as Record<string, unknown> & { si?: unknown; valores?: Record<string, unknown> }) || {};
        const si = details.si || details.valores?.si || 0;
        
        // ✅ CORREGIDO: Usar misma normalización que el código real
        function normalizeSiForDB(rawSi: unknown): number {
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
        
        const normalizedSi = normalizeSiForDB(si);
        
        if (normalizedSi < 0.20) dbGrave++;
        else if (normalizedSi < 0.35) dbModerada++;
        else if (normalizedSi < 0.50) dbLeve++;
    }
    
    // Rotativo desde BD
    const rotativoSamples = await prisma.rotativoMeasurement.findMany({
        where: {
            sessionId: { in: sessionIds },
            state: { in: ['1', '2'] }
        }
    });
    
    const dbRotativoSeconds = rotativoSamples.length * 15; // 15 segundos por muestra
    
    // Obtener tiempo fuera de parque para calcular % rotativo
    const operationalSegments = await prisma.operationalStateSegment.findMany({
        where: {
            sessionId: { in: sessionIds },
            clave: { in: [2, 3, 5] }
        },
        select: {
            durationSeconds: true
        }
    });
    
    const tiempoFueraParque = operationalSegments.reduce((sum, seg) => sum + (seg.durationSeconds || 0), 0);
    const fileRotativoPercentage = tiempoFueraParque > 0 ? (fileRotativo.onSeconds / tiempoFueraParque) * 100 : 0;
    
    // 4. Obtener valores del sistema (endpoints)
    let systemDistance = 0;
    let systemEventsTotal = 0;
    let systemEventsGrave = 0;
    let systemEventsModerada = 0;
    let systemEventsLeve = 0;
    let systemRotativoPercentage = 0;
    
    try {
        const API_URL = process.env.API_URL || 'http://localhost:9998';
        const response = await fetch(`${API_URL}/api/kpis/summary?vehicleId=${vehicle.id}&from=${from}&to=${to}`, {
            headers: {
                'Authorization': `Bearer ${process.env.AUDIT_TOKEN || ''}`,
                'Content-Type': 'application/json'
            }
        });
        
        if (response.ok) {
            const data = await response.json();
            if (data.success && data.data) {
                systemDistance = data.data.activity?.km_total || 0;
                systemEventsTotal = data.data.stability?.total_incidents || 0;
                systemEventsGrave = data.data.stability?.critical || 0;
                systemEventsModerada = data.data.stability?.moderate || 0;
                systemEventsLeve = data.data.stability?.light || 0;
                systemRotativoPercentage = data.data.activity?.rotativo_on_percentage || 0;
            }
        } else {
            logger.warn('⚠️ No se pudo obtener valores del sistema (endpoint requiere autenticación)');
        }
    } catch (error: unknown) {
        logger.warn('⚠️ Error llamando al endpoint del sistema:', (error as { message?: string }).message);
    }
    
    // 5. Calcular diferencias
    const distanceDiff = Math.abs(fileDistance.distanceKm - dbDistance);
    const distanceDiffPercent = dbDistance > 0 ? (distanceDiff / dbDistance) * 100 : 0;
    
    const eventsDiff = Math.abs(fileEvents.total - dbEvents.length);
    
    // 6. Generar reporte
    const result: ValidationResult = {
        vehicleIdentifier,
        from,
        to,
        
        // Archivos
        fileDistanceKm: fileDistance.distanceKm,
        fileEventsTotal: fileEvents.total,
        fileEventsGrave: fileEvents.grave,
        fileEventsModerada: fileEvents.moderada,
        fileEventsLeve: fileEvents.leve,
        fileRotativoOnSeconds: fileRotativo.onSeconds,
        fileRotativoOnPercentage: fileRotativoPercentage,
        
        // BD
        dbDistanceKm: dbDistance,
        dbEventsTotal: dbEvents.length,
        dbEventsGrave: dbGrave,
        dbEventsModerada: dbModerada,
        dbEventsLeve: dbLeve,
        dbRotativoOnSeconds: dbRotativoSeconds,
        
        // Sistema
        systemDistanceKm: systemDistance,
        systemEventsTotal: systemEventsTotal,
        systemEventsGrave: systemEventsGrave,
        systemEventsModerada: systemEventsModerada,
        systemEventsLeve: systemEventsLeve,
        systemRotativoPercentage: systemRotativoPercentage,
        
        // Diferencias
        distanceDiff,
        distanceDiffPercent,
        eventsDiff,
        rotativoDiff: Math.abs(fileRotativo.onSeconds - dbRotativoSeconds),
        rotativoDiffPercent: dbRotativoSeconds > 0 ? (Math.abs(fileRotativo.onSeconds - dbRotativoSeconds) / dbRotativoSeconds) * 100 : 0,
        
        // Diagnóstico
        filesFound: [...gpsFiles, ...stabilityFiles, ...rotativoFiles],
        filesMissing: [],
        gpsPointsInFiles: fileDistance.pointsCount,
        gpsPointsInDB: 0, // Se contará después
        eventsInFiles: fileEvents.pointsCount,
        eventsInDB: dbEvents.length,
        rotativoSamplesInFiles: fileRotativo.samplesCount,
        rotativoSamplesInDB: rotativoSamples.length,
        issues: []
    };
    
    // Detectar problemas
    if (distanceDiffPercent > 5) {
        result.issues.push(`⚠️ Diferencia en distancia: ${distanceDiffPercent.toFixed(2)}%`);
    }
    
    if (eventsDiff > 0) {
        result.issues.push(`⚠️ Diferencia en eventos: ${eventsDiff} eventos`);
    }
    
    if (gpsFiles.length === 0) {
        result.issues.push(`❌ No se encontraron archivos GPS originales`);
    }
    
    if (stabilityFiles.length === 0) {
        result.issues.push(`❌ No se encontraron archivos de estabilidad originales`);
    }
    
    return result;
}

// Ejecutar si se llama directamente
(async () => {
    try {
        const vehicleId = process.argv[2] || 'DOBACK028';
        const from = process.argv[3] || '2025-10-01';
        const to = process.argv[4] || '2025-10-31';
        
        logger.info(`\n🔍 VALIDACIÓN DE PRECISIÓN DE KPIs`);
        logger.info(`Vehículo: ${vehicleId}`);
        logger.info(`Rango: ${from} a ${to}\n`);
        
        const result = await validateKPIsPrecision(vehicleId, from, to);
        
        logger.info('\n📊 RESULTADO VALIDACIÓN');
        logger.info('========================');
        logger.info(`\n📁 DESDE ARCHIVOS ORIGINALES:`);
        logger.info(`   Distancia: ${result.fileDistanceKm.toFixed(2)} km`);
        logger.info(`   Eventos: ${result.fileEventsTotal} (${result.fileEventsGrave} graves, ${result.fileEventsModerada} moderadas, ${result.fileEventsLeve} leves)`);
        logger.info(`   Rotativo ON: ${(result.fileRotativoOnSeconds / 3600).toFixed(2)} horas`);
        
        logger.info(`\n💾 DESDE BASE DE DATOS:`);
        logger.info(`   Distancia: ${result.dbDistanceKm.toFixed(2)} km`);
        logger.info(`   Eventos: ${result.dbEventsTotal} (${result.dbEventsGrave} graves, ${result.dbEventsModerada} moderadas, ${result.dbEventsLeve} leves)`);
        logger.info(`   Rotativo ON: ${(result.dbRotativoOnSeconds / 3600).toFixed(2)} horas`);
        
        logger.info(`\n📊 DIFERENCIAS:`);
        logger.info(`   Distancia: ±${result.distanceDiff.toFixed(2)} km (${result.distanceDiffPercent.toFixed(2)}%)`);
        logger.info(`   Eventos: ±${result.eventsDiff} eventos`);
        
        if (result.issues.length > 0) {
            logger.warn(`\n⚠️ PROBLEMAS DETECTADOS:`);
            result.issues.forEach(issue => logger.warn(`   ${issue}`));
        }
        
        // Guardar resultado
        const fs = require('fs');
        const outputPath = path.join(__dirname, '../../../../docs/AUDITORIA/reportes/validacion-precision-kpis.json');
        fs.writeFileSync(outputPath, JSON.stringify(result, null, 2));
        logger.info(`\n💾 Resultado guardado en: ${outputPath}`);
        
        process.exit(0);
    } catch (error: unknown) {
        logger.error('❌ Error en validación de precisión:', error);
        logger.error(error.stack);
        process.exit(1);
    }
})();

