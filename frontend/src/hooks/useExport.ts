import { useCallback, useState } from 'react';
import { CSVExportOptions, CSVExportService } from '../services/csvExport';
import { PDFExportOptions, PDFExportService } from '../services/pdfExport';
import { reportApi } from '../services/reportApiService';
import { logger } from '../utils/logger';

export interface ExportOptions {
    format: 'CSV' | 'PDF';
    includeGPS?: boolean;
    includeStability?: boolean;
    includeRotativo?: boolean;
    includeEvents?: boolean;
    includeCharts?: boolean;
    includeMaps?: boolean;
    includeRecommendations?: boolean;
    dateRange?: {
        start: Date;
        end: Date;
    };
    vehicleIds?: string[];
}

export interface UseExportReturn {
    isExporting: boolean;
    error: string | null;
    exportTelemetry: (options: ExportOptions) => Promise<void>;
    exportSession: (sessionId: string, options: ExportOptions) => Promise<void>;
    exportEvents: (options: ExportOptions) => Promise<void>;
    clearError: () => void;
}

export const useExport = (): UseExportReturn => {
    const [isExporting, setIsExporting] = useState(false);
    const [error, setError] = useState<string | null>(null);

    const clearError = useCallback(() => {
        setError(null);
    }, []);

    const exportTelemetry = useCallback(async (options: ExportOptions) => {
        setIsExporting(true);
        setError(null);

        try {
            logger.info('Iniciando exportación de telemetría', { options });

            if (options.format === 'CSV') {
                const csvOptions: CSVExportOptions = {
                    vehicleIds: options.vehicleIds,
                    startDate: options.dateRange?.start,
                    endDate: options.dateRange?.end,
                    includeGPS: options.includeGPS,
                    includeStability: options.includeStability,
                    includeRotativo: options.includeRotativo,
                    includeEvents: options.includeEvents
                };

                const result = await CSVExportService.exportTelemetryCSV(csvOptions);

                if (!result.success) {
                    throw new Error(result.error || 'Error exportando a CSV');
                }

                logger.info('Exportación CSV de telemetría completada', { fileName: result.fileName });
            } else if (options.format === 'PDF') {
                // V2: Delegar al backend PDF Engine
                const v2Options: Record<string, any> = {
                    includeCharts: options.includeCharts,
                    includeMap: options.includeMaps,
                    includeEvents: options.includeEvents,
                    includeRecommendations: options.includeRecommendations,
                };
                if (options.dateRange) {
                    v2Options.dateRange = {
                        from: options.dateRange.start.toISOString().split('T')[0],
                        to: options.dateRange.end.toISOString().split('T')[0],
                    };
                }
                if (options.vehicleIds?.length) {
                    v2Options.vehicleIds = options.vehicleIds;
                }

                const result = await reportApi.generateAndDownload('dashboard', v2Options);

                if (!result.success) {
                    throw new Error(result.error || 'Error exportando a PDF');
                }

                logger.info('Exportación PDF v2 de telemetría completada', { fileName: result.data?.fileName });
            }

        } catch (err) {
            const errorMessage = err instanceof Error ? err.message : 'Error desconocido en exportación';
            setError(errorMessage);
            logger.error('Error en exportación de telemetría', { error: err, options });
        } finally {
            setIsExporting(false);
        }
    }, []);

    const exportSession = useCallback(async (sessionId: string, options: ExportOptions) => {
        setIsExporting(true);
        setError(null);

        try {
            logger.info('Iniciando exportación de sesión', { sessionId, options });

            if (options.format === 'CSV') {
                const csvOptions: CSVExportOptions = {
                    vehicleIds: options.vehicleIds,
                    includeGPS: options.includeGPS,
                    includeStability: options.includeStability,
                    includeRotativo: options.includeRotativo,
                    includeEvents: options.includeEvents
                };

                const result = await CSVExportService.exportSessionCSV(sessionId, csvOptions);

                if (!result.success) {
                    throw new Error(result.error || 'Error exportando sesión a CSV');
                }

                logger.info('Exportación CSV de sesión completada', { sessionId, fileName: result.fileName });
            } else if (options.format === 'PDF') {
                // V2: Delegar al backend PDF Engine
                const result = await reportApi.generateAndDownload('session', { sessionId });

                if (!result.success) {
                    throw new Error(result.error || 'Error exportando sesión a PDF');
                }

                logger.info('Exportación PDF v2 de sesión completada', { sessionId, fileName: result.data?.fileName });
            }

        } catch (err) {
            const errorMessage = err instanceof Error ? err.message : 'Error desconocido en exportación';
            setError(errorMessage);
            logger.error('Error en exportación de sesión', { error: err, sessionId, options });
        } finally {
            setIsExporting(false);
        }
    }, []);

    const exportEvents = useCallback(async (options: ExportOptions) => {
        setIsExporting(true);
        setError(null);

        try {
            logger.info('Iniciando exportación de eventos', { options });

            if (options.format === 'CSV') {
                const csvOptions: CSVExportOptions = {
                    vehicleIds: options.vehicleIds,
                    startDate: options.dateRange?.start,
                    endDate: options.dateRange?.end
                };

                const result = await CSVExportService.exportEventsCSV(csvOptions);

                if (!result.success) {
                    throw new Error(result.error || 'Error exportando eventos a CSV');
                }

                logger.info('Exportación CSV de eventos completada', { fileName: result.fileName });
            } else if (options.format === 'PDF') {
                // V2: Delegar al backend PDF Engine
                const v2Options: Record<string, any> = {
                    includeCharts: options.includeCharts,
                    includeMap: options.includeMaps,
                    includeEvents: true,
                    includeRecommendations: options.includeRecommendations,
                };
                if (options.dateRange) {
                    v2Options.dateRange = {
                        from: options.dateRange.start.toISOString().split('T')[0],
                        to: options.dateRange.end.toISOString().split('T')[0],
                    };
                }
                if (options.vehicleIds?.length) {
                    v2Options.vehicleIds = options.vehicleIds;
                }

                const result = await reportApi.generateAndDownload('events', v2Options);

                if (!result.success) {
                    throw new Error(result.error || 'Error exportando eventos a PDF');
                }

                logger.info('Exportación PDF v2 de eventos completada', { fileName: result.data?.fileName });
            }

        } catch (err) {
            const errorMessage = err instanceof Error ? err.message : 'Error desconocido en exportación';
            setError(errorMessage);
            logger.error('Error en exportación de eventos', { error: err, options });
        } finally {
            setIsExporting(false);
        }
    }, []);

    return {
        isExporting,
        error,
        exportTelemetry,
        exportSession,
        exportEvents,
        clearError
    };
};
