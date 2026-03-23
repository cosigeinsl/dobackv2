/**
 * Hook para exportación Word en páginas principales
 * Similar a useFormacionReport pero para Panel, Puntos Negros, Velocidad, Sesiones
 */

import { useState, useCallback } from 'react';
import { apiService } from '../services/api';
import { logger } from '../utils/logger';
import { getOrganizationId } from '../config/organization';

export interface KPIRow {
    id?: string;
    name?: string;
    value?: number | string;
    [key: string]: unknown;
}

export interface SpeedViolationRow {
    id?: string;
    lat?: number;
    lng?: number;
    speed?: number;
    speedLimit?: number;
    timestamp?: string;
    vehicleId?: string;
    [key: string]: unknown;
}

export interface BlackSpotRow {
    id?: string;
    lat?: number;
    lng?: number;
    severity?: string;
    eventCount?: number;
    [key: string]: unknown;
}

export interface EventRow {
    id?: string;
    timestamp?: string;
    type?: string;
    severity?: string;
    lat?: number;
    lng?: number;
    [key: string]: unknown;
}

interface WordExportOptions {
    title: string;
    tabName: string;
    data: {
        kpis?: KPIRow[];
        speedViolations?: SpeedViolationRow[];
        blackSpots?: BlackSpotRow[];
        events?: EventRow[];
        filters?: Record<string, unknown>;
    };
}

export function useWordExport() {
    const [isGenerating, setIsGenerating] = useState(false);
    const [error, setError] = useState<string | null>(null);

    const generateWordReport = useCallback(async (options: WordExportOptions) => {
        setIsGenerating(true);
        setError(null);

        try {
            logger.info('Generando informe Word', { tabName: options.tabName });

            const organizationId = getOrganizationId();
            if (!organizationId) {
                throw new Error('Organization ID no encontrado');
            }

            // Preparar datos para el backend
            const requestData = {
                title: options.title,
                tabName: options.tabName,
                organizationId,
                data: options.data,
                date: new Date().toISOString()
            };

            const response = await apiService.post<{ downloadUrl: string; filePath: string; size: number }>(
                '/api/word-export/generate',
                requestData
            );

            if (!response.success || !response.data) {
                throw new Error(response.error || 'Error generando informe Word');
            }

            // Descargar archivo automáticamente
            const downloadUrl = response.data.downloadUrl;
            const link = document.createElement('a');
            link.href = downloadUrl;
            link.download = `informe-${options.tabName.toLowerCase().replace(/\s+/g, '-')}-${Date.now()}.docx`;
            document.body.appendChild(link);
            link.click();
            document.body.removeChild(link);

            logger.info('Informe Word generado y descargado exitosamente', {
                tabName: options.tabName,
                size: response.data.size
            });

            return response.data;
        } catch (err: unknown) {
            const error = err as Error & { message?: string };
            const errorMessage = error?.message || 'Error desconocido al generar informe Word';
            logger.error('Error generando informe Word', { error: errorMessage, tabName: options.tabName });
            setError(errorMessage);
            throw err;
        } finally {
            setIsGenerating(false);
        }
    }, []);

    return {
        generateWordReport,
        isGenerating,
        error
    };
}
