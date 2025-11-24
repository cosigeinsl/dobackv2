/**
 * Servicio compartido de procesamiento de señales
 * Adaptado de doback_processing.py para TypeScript
 * 
 * Funcionalidades:
 * - Resampleo uniforme de señales
 * - Suavizado (media móvil, mediana, EMA)
 * - Recorte de outliers
 * - Decimación para visualización
 */

export type SmoothingMethod = 'none' | 'mean' | 'median' | 'ema';

export interface SignalDataPoint {
    timestamp: Date;
    [key: string]: number | Date;
}

export interface ProcessingOptions {
    targetHz?: number;
    smoothMethod?: SmoothingMethod;
    smoothWindowSeconds?: number;
    clipOutliers?: boolean;
    lowerPercentile?: number;
    upperPercentile?: number;
    maxPoints?: number;
}

/**
 * Resamplea una señal a una frecuencia uniforme usando interpolación temporal
 */
export function resampleToUniformGrid(
    data: SignalDataPoint[],
    targetHz: number,
    timeKey: string = 'timestamp'
): SignalDataPoint[] {
    if (targetHz <= 0 || data.length === 0) {
        return data;
    }

    // Ordenar por tiempo
    const sorted = [...data].sort((a, b) => 
        (a[timeKey] as Date).getTime() - (b[timeKey] as Date).getTime()
    );

    const startTime = sorted[0][timeKey] as Date;
    const endTime = sorted[sorted.length - 1][timeKey] as Date;
    const durationMs = endTime.getTime() - startTime.getTime();
    
    if (durationMs <= 0) {
        return data;
    }

    // Calcular intervalo en milisegundos
    const dtMs = Math.max(1, Math.round(1000 / targetHz));
    
    // Crear cuadrícula uniforme
    const uniformGrid: Date[] = [];
    for (let t = startTime.getTime(); t <= endTime.getTime(); t += dtMs) {
        uniformGrid.push(new Date(t));
    }

    // Interpolar valores para cada punto de la cuadrícula
    const result: SignalDataPoint[] = [];
    let dataIndex = 0;

    for (const targetTime of uniformGrid) {
        // Encontrar los dos puntos más cercanos
        while (dataIndex < sorted.length - 1 && 
               (sorted[dataIndex + 1][timeKey] as Date).getTime() < targetTime.getTime()) {
            dataIndex++;
        }

        const point: SignalDataPoint = { timestamp: targetTime };

        if (dataIndex >= sorted.length - 1) {
            // Usar último punto
            const last = sorted[sorted.length - 1];
            for (const key in last) {
                if (key !== timeKey) {
                    point[key] = last[key] as number;
                }
            }
        } else {
            // Interpolar linealmente
            const prev = sorted[dataIndex];
            const next = sorted[dataIndex + 1];
            const prevTime = (prev[timeKey] as Date).getTime();
            const nextTime = (next[timeKey] as Date).getTime();
            
            if (nextTime === prevTime) {
                // Mismo tiempo, usar previo
                for (const key in prev) {
                    if (key !== timeKey) {
                        point[key] = prev[key] as number;
                    }
                }
            } else {
                const alpha = (targetTime.getTime() - prevTime) / (nextTime - prevTime);
                for (const key in prev) {
                    if (key !== timeKey && key in next) {
                        const prevVal = prev[key] as number;
                        const nextVal = next[key] as number;
                        point[key] = prevVal + alpha * (nextVal - prevVal);
                    }
                }
            }
        }

        result.push(point);
    }

    return result;
}

/**
 * Aplica suavizado a las columnas especificadas
 */
export function applySmoothing(
    data: SignalDataPoint[],
    columns: string[],
    method: SmoothingMethod = 'mean',
    windowSeconds: number = 1.0,
    samplingHz: number = 10.0
): SignalDataPoint[] {
    if (method === 'none' || data.length === 0) {
        return data;
    }

    const result = data.map(p => ({ ...p }));
    const windowSamples = Math.max(3, Math.round(windowSeconds * samplingHz));

    // Filtrar columnas que existen
    const existingCols = columns.filter(col => 
        data.some(p => col in p && typeof p[col] === 'number')
    );

    if (existingCols.length === 0) {
        return result;
    }

    if (method === 'mean') {
        // Media móvil
        for (const col of existingCols) {
            for (let i = 0; i < result.length; i++) {
                const start = Math.max(0, i - Math.floor(windowSamples / 2));
                const end = Math.min(result.length, i + Math.ceil(windowSamples / 2));
                let sum = 0;
                let count = 0;
                
                for (let j = start; j < end; j++) {
                    const val = result[j][col] as number;
                    if (typeof val === 'number' && !isNaN(val)) {
                        sum += val;
                        count++;
                    }
                }
                
                result[i][col] = count > 0 ? sum / count : result[i][col];
            }
        }
    } else if (method === 'median') {
        // Mediana móvil
        for (const col of existingCols) {
            for (let i = 0; i < result.length; i++) {
                const start = Math.max(0, i - Math.floor(windowSamples / 2));
                const end = Math.min(result.length, i + Math.ceil(windowSamples / 2));
                const values: number[] = [];
                
                for (let j = start; j < end; j++) {
                    const val = result[j][col] as number;
                    if (typeof val === 'number' && !isNaN(val)) {
                        values.push(val);
                    }
                }
                
                if (values.length > 0) {
                    values.sort((a, b) => a - b);
                    const mid = Math.floor(values.length / 2);
                    result[i][col] = values.length % 2 === 0
                        ? (values[mid - 1] + values[mid]) / 2
                        : values[mid];
                }
            }
        }
    } else if (method === 'ema') {
        // Exponential Moving Average
        const alpha = Math.min(0.99, Math.max(0.01, 2 / (windowSamples + 1)));
        
        for (const col of existingCols) {
            let ema = result[0][col] as number;
            if (typeof ema !== 'number' || isNaN(ema)) {
                // Encontrar primer valor válido
                for (let i = 1; i < result.length; i++) {
                    const val = result[i][col] as number;
                    if (typeof val === 'number' && !isNaN(val)) {
                        ema = val;
                        break;
                    }
                }
            }
            
            for (let i = 0; i < result.length; i++) {
                const val = result[i][col] as number;
                if (typeof val === 'number' && !isNaN(val)) {
                    ema = alpha * val + (1 - alpha) * ema;
                    result[i][col] = ema;
                } else {
                    result[i][col] = ema;
                }
            }
        }
    }

    return result;
}

/**
 * Recorta valores extremos según percentiles
 */
export function clipOutliers(
    data: SignalDataPoint[],
    columns: string[],
    lowerPercentile: number = 0.01,
    upperPercentile: number = 0.99
): SignalDataPoint[] {
    if (data.length === 0) {
        return data;
    }

    const result = data.map(p => ({ ...p }));

    for (const col of columns) {
        // Extraer valores válidos
        const values = data
            .map(p => p[col] as number)
            .filter(v => typeof v === 'number' && !isNaN(v))
            .sort((a, b) => a - b);

        if (values.length === 0) {
            continue;
        }

        // Calcular percentiles
        const lowerIdx = Math.floor(values.length * lowerPercentile);
        const upperIdx = Math.ceil(values.length * upperPercentile) - 1;
        const lower = values[Math.max(0, lowerIdx)];
        const upper = values[Math.min(values.length - 1, upperIdx)];

        // Recortar valores
        for (const point of result) {
            const val = point[col] as number;
            if (typeof val === 'number' && !isNaN(val)) {
                point[col] = Math.max(lower, Math.min(upper, val));
            }
        }
    }

    return result;
}

/**
 * Reduce el número de puntos para visualización eficiente
 */
export function decimateForPlotting(
    data: SignalDataPoint[],
    maxPoints: number = 6000
): SignalDataPoint[] {
    if (data.length <= maxPoints) {
        return data;
    }

    // Muestreo uniforme
    const step = data.length / maxPoints;
    const result: SignalDataPoint[] = [];

    for (let i = 0; i < maxPoints; i++) {
        const idx = Math.round(i * step);
        if (idx < data.length) {
            result.push(data[idx]);
        }
    }

    return result;
}

/**
 * Estima la frecuencia de muestreo de una señal
 */
export function estimateSamplingRate(
    data: SignalDataPoint[],
    timeKey: string = 'timestamp'
): number {
    if (data.length < 2) {
        return 0;
    }

    const sorted = [...data].sort((a, b) => 
        (a[timeKey] as Date).getTime() - (b[timeKey] as Date).getTime()
    );

    const startTime = sorted[0][timeKey] as Date;
    const endTime = sorted[sorted.length - 1][timeKey] as Date;
    const durationSeconds = (endTime.getTime() - startTime.getTime()) / 1000;

    if (durationSeconds <= 0) {
        return 0;
    }

    return data.length / durationSeconds;
}

/**
 * Pipeline completo de procesamiento para visualización
 */
export function processSignalForVisualization(
    data: SignalDataPoint[],
    columns: string[],
    options: ProcessingOptions = {}
): SignalDataPoint[] {
    const {
        targetHz,
        smoothMethod = 'mean',
        smoothWindowSeconds = 1.0,
        clipOutliers: clipOutliersFlag = true,
        lowerPercentile = 0.01,
        upperPercentile = 0.99,
        maxPoints = 6000
    } = options;

    if (data.length === 0) {
        return data;
    }

    // Filtrar columnas que existen
    const existingCols = columns.filter(col => 
        data.some(p => col in p && typeof p[col] === 'number')
    );

    if (existingCols.length === 0) {
        return data;
    }

    let processed = [...data];

    // 1. Recortar outliers (antes de resampleo para mejor interpolación)
    if (clipOutliersFlag) {
        processed = clipOutliers(processed, existingCols, lowerPercentile, upperPercentile);
    }

    // 2. Resampleo a cuadrícula uniforme
    let samplingHz: number;
    if (targetHz && targetHz > 0) {
        processed = resampleToUniformGrid(processed, targetHz);
        samplingHz = targetHz;
    } else {
        // Estimar Hz actual
        samplingHz = estimateSamplingRate(processed);
        if (samplingHz === 0) {
            samplingHz = 10.0; // Default
        }
    }

    // 3. Suavizado
    if (smoothMethod !== 'none') {
        processed = applySmoothing(
            processed,
            existingCols,
            smoothMethod,
            smoothWindowSeconds,
            samplingHz
        );
    }

    // 4. Decimación para visualización
    processed = decimateForPlotting(processed, maxPoints);

    return processed;
}

/**
 * Servicio principal exportado
 */
export const SignalProcessingService = {
    resampleToUniformGrid,
    applySmoothing,
    clipOutliers,
    decimateForPlotting,
    estimateSamplingRate,
    processSignalForVisualization
};

