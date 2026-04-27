/**
 * Hook para generar informes avanzados de formación
 */

import { useCallback, useState } from 'react';
import { API_CONFIG, FORMATION_REPORT_ENDPOINTS } from '../config/api';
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

            // Descargar archivo usando apiService para enviar Bearer token (el backend requiere Authorization header)
            const baseUrl = API_CONFIG.BASE_URL || '';
            const downloadUrl = response.data.downloadUrl.startsWith('http')
                ? response.data.downloadUrl
                : `${baseUrl}${response.data.downloadUrl}`;
            const downloadFileName = `informe-formacion-${type}-${Date.now()}.${format === 'word' ? 'docx' : 'pdf'}`;
            const blobRes = await apiService.getBlob(downloadUrl);
            if (!blobRes.ok) throw new Error(`Error descargando archivo: ${blobRes.status}`);
            const blob = blobRes.blob;
            const blobUrl = URL.createObjectURL(blob);
            const link = document.createElement('a');
            link.href = blobUrl;
            link.download = downloadFileName;
            document.body.appendChild(link);
            link.click();
            document.body.removeChild(link);
            URL.revokeObjectURL(blobUrl);

            return response.data;
        } catch (err: unknown) {
            const errorMessage = err instanceof Error ? err.message : 'Error generando informe de formación';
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
