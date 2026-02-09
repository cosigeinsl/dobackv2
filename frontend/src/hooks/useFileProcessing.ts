import { useState, useRef } from 'react';
import { apiService } from '../services/api';
import { logger } from '../utils/logger';

export const useFileProcessing = () => {
    const [isProcessingAuto, setIsProcessingAuto] = useState(false);
    const [autoProcessProgress, setAutoProcessProgress] = useState(0);
    const [autoProcessResults, setAutoProcessResults] = useState<any>(null);
    const [autoProcessError, setAutoProcessError] = useState<string | null>(null);
    const [isRegeneratingEvents, setIsRegeneratingEvents] = useState(false);
    
    const pollIntervalRef = useRef<NodeJS.Timeout | null>(null);
    const timeoutRef = useRef<NodeJS.Timeout | null>(null);
    const mountedRef = useRef(true);

    const startAutoProcess = async () => {
        setIsProcessingAuto(true);
        setAutoProcessError(null);
        setAutoProcessResults(null);
        setAutoProcessProgress(0);
        mountedRef.current = true;

        // ✅ MEJORA: useRef para manejar cleanup de intervals/timeouts
        let pollInterval: NodeJS.Timeout | null = null;
        let timeoutId: NodeJS.Timeout | null = null;
        const mounted = true;

        try {
            logger.info('🚀 Iniciando procesamiento automático de todos los vehículos...');

            // ✅ MEJORA: Guardar timestamp del procesamiento (rate limiting)
            localStorage.setItem('lastProcessingTimestamp', Date.now().toString());

            // ✅ NUEVO: Leer configuración guardada de localStorage
            let uploadConfig = null;
            try {
                const savedConfig = localStorage.getItem('uploadConfig');
                if (savedConfig) {
                    uploadConfig = JSON.parse(savedConfig);
                    logger.info('⚙️ Usando configuración personalizada', uploadConfig);
                }
            } catch (e) {
                logger.error('Error leyendo configuración:', e);
            }

            // Simular progreso inicial
            setAutoProcessProgress(10);

            // Llamar al endpoint de procesamiento automático CON configuración
            const response = await apiService.post('/api/upload/process-all-cmadrid', {
                config: uploadConfig // ✅ NUEVO: Pasar configuración al backend
            });

            // ✅ El backend ahora devuelve inmediatamente con el ID del reporte
            if (response.success && (response.data as any)?.reportId) {
                const reportId = (response.data as any).reportId;
                logger.info(`📝 Procesamiento iniciado con reportId: ${reportId}`);

                setAutoProcessProgress(20);

                // ✅ MEJORA: Polling con cleanup automático
                pollInterval = setInterval(async () => {
                    if (!mounted) {
                        if (pollInterval) clearInterval(pollInterval);
                        return;
                    }

                    try {
                        const statusResponse = await apiService.get(`/api/processing-reports/status/${reportId}`);

                        if (statusResponse.success && (statusResponse as any).report) {
                            const report = (statusResponse as any).report;

                            if (report.status === 'COMPLETED') {
                                if (pollInterval) clearInterval(pollInterval);
                                if (timeoutId) clearTimeout(timeoutId);
                                setAutoProcessProgress(100);
                                setAutoProcessResults(report.reportData);

                                logger.info('✅ Procesamiento completado', {
                                    duration: report.duration,
                                    totalFiles: report.totalFiles,
                                    totalSessions: report.totalSessions
                                });
                            } else if (report.status === 'FAILED') {
                                if (pollInterval) clearInterval(pollInterval);
                                if (timeoutId) clearTimeout(timeoutId);
                                setAutoProcessError(report.errorMessage || 'Error en el procesamiento');
                                setAutoProcessProgress(0);
                            } else if (report.status === 'PROCESSING') {
                                // Simular progreso basado en tiempo
                                setAutoProcessProgress(prev => Math.min(prev + 5, 90));
                            }
                        }
                    } catch (error) {
                        logger.error('Error consultando estado del reporte:', error);
                    }
                }, 5000); // Consultar cada 5 segundos

                pollIntervalRef.current = pollInterval;

                // ✅ MEJORA: Timeout de seguridad con cleanup
                timeoutId = setTimeout(() => {
                    if (pollInterval) clearInterval(pollInterval);
                    if (mounted && autoProcessResults === null) {
                        setAutoProcessError('Timeout: El procesamiento está tardando más de lo esperado. Usa el botón "Ver Último Reporte" para verificar.');
                        setIsProcessingAuto(false);
                    }
                }, 900000); // 15 minutos

                timeoutRef.current = timeoutId;

            } else if (response.success) {
                // Fallback para compatibilidad con respuesta antigua
                setAutoProcessProgress(100);
                setAutoProcessResults(response.data);

                // ✅ NUEVO: Guardar reporte en localStorage
                try {
                    localStorage.setItem('lastProcessingReport', JSON.stringify(response.data));
                    logger.info('💾 Reporte de procesamiento guardado en localStorage');
                } catch (error) {
                    logger.error('Error guardando reporte en localStorage:', error);
                }

                logger.info('✅ Procesamiento automático completado');
            } else {
                setAutoProcessError(response.error || 'Error en el procesamiento automático');
            }
        } catch (error: any) {
            // Si es timeout, dar un mensaje específico
            if (error?.code === 'ECONNABORTED' && error?.message?.includes('timeout')) {
                const timeoutMsg = '⏱️ Timeout: El procesamiento está tardando más de lo esperado. Continúa en segundo plano. Revisa el historial en unos minutos.';
                setAutoProcessError(timeoutMsg);
                logger.error('Timeout en procesamiento automático:', error.message);
            } else {
                const errorMessage = error?.response?.data?.error || error?.message || 'Error de conexión durante el procesamiento';
                setAutoProcessError(errorMessage);
                logger.error('Error en procesamiento automático:', error);
            }
        } finally {
            setIsProcessingAuto(false);
        }
    };

    const stopAutoProcess = () => {
        mountedRef.current = false;
        if (pollIntervalRef.current) {
            clearInterval(pollIntervalRef.current);
            pollIntervalRef.current = null;
        }
        if (timeoutRef.current) {
            clearTimeout(timeoutRef.current);
            timeoutRef.current = null;
        }
        setIsProcessingAuto(false);
    };

    const viewLastReport = async () => {
        try {
            logger.info('📊 Consultando último reporte de procesamiento...');

            const response = await apiService.get('/api/processing-reports/latest');

            if (response.success && (response as any).report) {
                setAutoProcessResults((response as any).report);
                logger.info('✅ Reporte cargado exitosamente');
                return (response as any).report;
            } else {
                setAutoProcessError('No se encontró ningún reporte de procesamiento previo');
                return null;
            }
        } catch (error: any) {
            const errorMessage = error?.response?.data?.message || error?.message || 'Error al cargar el reporte';
            setAutoProcessError(errorMessage);
            logger.error('Error cargando último reporte:', error);
            return null;
        }
    };

    const regenerateEvents = async () => {
        setIsRegeneratingEvents(true);
        setAutoProcessError(null);

        try {
            logger.info('🔄 Regenerando eventos de estabilidad...');
            const response = await apiService.post('/api/generate-events', {}, {
                timeout: 300000 // 5 minutos timeout
            });

            if (response.success) {
                logger.info('✅ Eventos regenerados correctamente', response.data);

                // Mostrar alerta de éxito
                const data = response.data as any;
                const { sesionesProcesadas = 0, totalEventosGenerados = 0, totalEventosBD = 0 } = data;
                setAutoProcessError(null);
                setAutoProcessResults({
                    message: `✅ Regeneración completada: ${totalEventosGenerados} eventos generados en ${sesionesProcesadas} sesiones. Total en BD: ${totalEventosBD}`,
                    type: 'success'
                });

                return { success: true, data };
            } else {
                setAutoProcessError(response.error || 'Error regenerando eventos');
                return { success: false, error: response.error };
            }
        } catch (error: any) {
            const errorMessage = error?.response?.data?.error || error?.message || 'Error regenerando eventos';
            setAutoProcessError(`Error regenerando eventos: ${errorMessage}`);
            logger.error('Error regenerando eventos:', error);
            return { success: false, error: errorMessage };
        } finally {
            setIsRegeneratingEvents(false);
        }
    };

    const clearProcessingState = () => {
        setAutoProcessResults(null);
        setAutoProcessError(null);
        setAutoProcessProgress(0);
    };

    return {
        isProcessingAuto,
        autoProcessProgress,
        autoProcessResults,
        autoProcessError,
        isRegeneratingEvents,
        startAutoProcess,
        stopAutoProcess,
        viewLastReport,
        regenerateEvents,
        clearProcessingState
    };
};
