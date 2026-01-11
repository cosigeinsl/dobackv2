/**
 * 📊 SERVICIO DE CALIDAD DE KPIs
 * 
 * Calcula índice de estabilidad promedio y calificación.
 * 
 * @version 1.0 - Refactor Profundo 2026-01-05
 */

import { kpisRepository } from '../../repositories/KPIsRepository';
import { normalizeSI } from '../../utils/severity';
import { createLogger } from '../../utils/logger';

const logger = createLogger('KPIQualityService');

export interface QualityParams {
    sessionIds: string[];
}

export interface QualityResult {
    indice_promedio: number;
    calificacion: string;
    estrellas: string;
    total_muestras: number;
}

export class KPIQualityService {
    /**
     * Calcula métricas de calidad (índice SI promedio)
     */
    async computeQuality(params: QualityParams): Promise<QualityResult> {
        const { sessionIds } = params;

        const siAggregate = await kpisRepository.aggregateSI(sessionIds);

        const indicePromedio = normalizeSI(siAggregate._avg.si || 0) || 0;
        const totalMuestras = siAggregate._count.si || 0;

        let calificacion = 'DEFICIENTE';
        let estrellas = '⭐⭐';

        if (indicePromedio >= 0.90) {
            calificacion = 'EXCELENTE';
            estrellas = '⭐⭐⭐⭐⭐';
        } else if (indicePromedio >= 0.85) {
            calificacion = 'BUENA';
            estrellas = '⭐⭐⭐⭐';
        } else if (indicePromedio >= 0.75) {
            calificacion = 'REGULAR';
            estrellas = '⭐⭐⭐';
        }

        logger.info(`✅ Quality calculado: SI=${indicePromedio.toFixed(3)}, ${calificacion} ${estrellas}`);

        return {
            indice_promedio: indicePromedio,
            calificacion,
            estrellas,
            total_muestras: totalMuestras
        };
    }
}

export const kpiQualityService = new KPIQualityService();
