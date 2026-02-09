/**
 * Hook para generar informes avanzados de formación
 */

import { useCallback, useState } from 'react';
import { FORMATION_REPORT_ENDPOINTS } from '../config/api';
import { apiService } from '../services/api';
import { logger } from '../utils/logger';

export interface FormacionReportOptions {
    includeMetrics?: boolean;
    includeEvents?: boolean;
    includeCharts?: boolean;
    includeMaps?: boolean;
    includeNarratives?: boolean;
    includeAnalysis?: boolean;
    includeComparison?: boolean;
}

export interface UseFormacionReportResult {
    generateReport: (
        type: 'visor' | 'comparison',
        sessionIds: string[],
        format: 'pdf' | 'word',
        options?: FormacionReportOptions
    ) => Promise<{ filePath: string; size: number; downloadUrl: string }>;
    isGenerating: boolean;
    error: string | null;
}

export const useFormacionReport = (): UseFormacionReportResult => {
    const [isGenerating, setIsGenerating] = useState(false);
    const [error, setError] = useState<string | null>(null);

    const generateReport = useCallback(async (
        type: 'visor' | 'comparison',
        sessionIds: string[],
        format: 'pdf' | 'word',
        options?: FormacionReportOptions
    ) => {
        setIsGenerating(true);
        setError(null);

        try {
            logger.info('Generando informe de formación', {
                type,
                sessionIds,
                format,
                options
            });

            const response = await apiService.post<{
                filePath: string;
                size: number;
                downloadUrl: string;
            }>(FORMATION_REPORT_ENDPOINTS.GENERATE, {
                type,
                sessionIds,
                format,
                options: {
                    includeMetrics: true,
                    includeEvents: true,
                    includeCharts: true,
                    includeMaps: true,
                    includeNarratives: true,
                    includeAnalysis: true,
                    includeComparison: type === 'comparison',
                    ...options
                }
            });

            if (!response.success || !response.data) {
                throw new Error(response.error || 'Error generando informe');
            }

            logger.info('Informe de formación generado exitosamente', {
                filePath: response.data.filePath,
                size: response.data.size
            });

            // Descargar archivo automáticamente
            const link = document.createElement('a');
            link.href = response.data.downloadUrl;
            link.download = `informe-formacion-${type}-${Date.now()}.${format === 'word' ? 'docx' : 'pdf'}`;
            document.body.appendChild(link);
            link.click();
            document.body.removeChild(link);

            return response.data;
        } catch (err: any) {
            const errorMessage = err.message || 'Error generando informe de formación';
            logger.error('Error generando informe de formación', {
                error: errorMessage,
                type,
                sessionIds,
                format
            });
            setError(errorMessage);
            throw err;
        } finally {
            setIsGenerating(false);
        }
    }, []);

    return {
        generateReport,
        isGenerating,
        error
    };
};
