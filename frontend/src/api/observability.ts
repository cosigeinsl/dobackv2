import { apiService } from '../services/api';
import {
    AlertDTO,
    HealthCheckDTO,
    LogEntryDTO,
    MetricDTO,
    ObservabilityFilters,
    ObservabilitySettings,
    ObservabilityStats,
    PerformanceMetricsDTO,
    SystemHealthDTO,
    SystemMetricsDTO,
    TestResultDTO,
    TestSuiteDTO
} from '../types/observability';
import { logger } from '../utils/logger';

export class ObservabilityAPI {
    // Gestión de logs
    static async getLogs(filters: ObservabilityFilters = {}): Promise<LogEntryDTO[]> {
        try {
            const response = await apiService.get<LogEntryDTO[]>(
                '/api/observability/logs',
                { params: filters }
            );

            if (!response) {
                throw new Error('Respuesta inválida del servidor');
            }

            if (!response.success) {
                throw new Error(response.error || 'Error obteniendo logs');
            }

            return response.data || [];
        } catch (error: unknown) {
            const err = error as { response?: { data?: { error?: string }; status?: number }; message?: string };
            const errorMessage = err?.response?.data?.error || err?.message || 'Error obteniendo logs';
            logger.error('Error obteniendo logs', { error: err, filters, errorMessage, status: err?.response?.status });
            throw new Error(errorMessage);
        }
    }

    static async getLog(logId: string): Promise<LogEntryDTO> {
        try {
            const response = await apiService.get<LogEntryDTO>(
                `/api/observability/logs/${logId}`
            );

            if (!response.success) {
                throw new Error(response.error || 'Error obteniendo log');
            }

            if (!response.data) {
                throw new Error('Log no encontrado');
            }

            return response.data;
        } catch (error: unknown) {
            const err = error as { response?: { data?: { error?: string }; status?: number }; message?: string };
            const errorMessage = err?.response?.data?.error || err?.message || 'Error obteniendo log';
            logger.error('Error obteniendo log', { error: err, logId, errorMessage, status: err?.response?.status });
            throw new Error(errorMessage);
        }
    }

    // Gestión de métricas
    static async getMetrics(filters: ObservabilityFilters = {}): Promise<MetricDTO[]> {
        try {
            const response = await apiService.get<MetricDTO[]>(
                '/api/observability/metrics',
                { params: filters }
            );

            if (!response.success) {
                throw new Error(response.error || 'Error obteniendo métricas');
            }

            return response.data || [];
        } catch (error: unknown) {
            const err = error as { response?: { data?: { error?: string }; status?: number }; message?: string };
            const errorMessage = err?.response?.data?.error || err?.message || 'Error obteniendo métricas';
            logger.error('Error obteniendo métricas', { error: err, filters, errorMessage, status: err?.response?.status });
            throw new Error(errorMessage);
        }
    }

    static async getSystemMetrics(): Promise<SystemMetricsDTO> {
        try {
            const response = await apiService.get<SystemMetricsDTO>(
                '/api/observability/metrics/system'
            );

            if (!response) {
                throw new Error('Respuesta inválida del servidor');
            }

            if (!response.success) {
                throw new Error(response.error || 'Error obteniendo métricas del sistema');
            }

            if (!response.data) {
                throw new Error('Métricas del sistema no encontradas');
            }

            return response.data;
        } catch (error: unknown) {
            const err = error as { response?: { data?: { error?: string }; status?: number }; message?: string };
            const errorMessage = err?.response?.data?.error || err?.message || 'Error obteniendo métricas del sistema';
            logger.error('Error obteniendo métricas del sistema', { error: err, errorMessage, status: err?.response?.status });
            throw new Error(errorMessage);
        }
    }

    static async getPerformanceMetrics(): Promise<PerformanceMetricsDTO> {
        try {
            const response = await apiService.get<PerformanceMetricsDTO>(
                '/api/observability/metrics/performance'
            );

            if (!response.success) {
                throw new Error(response.error || 'Error obteniendo métricas de rendimiento');
            }

            if (!response.data) {
                throw new Error('Métricas de rendimiento no encontradas');
            }

            return response.data;
        } catch (error: unknown) {
            const err = error as { response?: { data?: { error?: string }; status?: number }; message?: string };
            const errorMessage = err?.response?.data?.error || err?.message || 'Error obteniendo métricas de rendimiento';
            logger.error('Error obteniendo métricas de rendimiento', { error: err, errorMessage, status: err?.response?.status });
            throw new Error(errorMessage);
        }
    }

    // Health checks
    static async getHealth(): Promise<SystemHealthDTO> {
        try {
            const response = await apiService.get<SystemHealthDTO>(
                '/api/observability/health'
            );

            if (!response) {
                throw new Error('Respuesta inválida del servidor');
            }

            if (!response.success) {
                throw new Error(response.error || 'Error obteniendo estado de salud');
            }

            if (!response.data) {
                throw new Error('Estado de salud no encontrado');
            }

            return response.data;
        } catch (error: unknown) {
            const err = error as { response?: { data?: { error?: string }; status?: number }; message?: string };
            const errorMessage = err?.response?.data?.error || err?.message || 'Error obteniendo estado de salud';
            logger.error('Error obteniendo estado de salud', { error: err, errorMessage, status: err?.response?.status });
            throw new Error(errorMessage);
        }
    }

    static async getHealthCheck(checkName: string): Promise<HealthCheckDTO> {
        try {
            const response = await apiService.get<HealthCheckDTO>(
                `/api/observability/health/${checkName}`
            );

            if (!response.success) {
                throw new Error(response.error || 'Error obteniendo health check');
            }

            if (!response.data) {
                throw new Error('Health check no encontrado');
            }

            return response.data;
        } catch (error: unknown) {
            const err = error as { response?: { data?: { error?: string }; status?: number }; message?: string };
            const errorMessage = err?.response?.data?.error || err?.message || 'Error obteniendo health check';
            logger.error('Error obteniendo health check', { error: err, checkName, errorMessage, status: err?.response?.status });
            throw new Error(errorMessage);
        }
    }

    // Gestión de alertas
    static async getAlerts(filters: ObservabilityFilters = {}): Promise<AlertDTO[]> {
        try {
            const response = await apiService.get<AlertDTO[]>(
                '/api/observability/alerts',
                { params: filters }
            );

            if (!response.success) {
                throw new Error(response.error || 'Error obteniendo alertas');
            }

            return response.data || [];
        } catch (error: unknown) {
            const err = error as { response?: { data?: { error?: string }; status?: number }; message?: string };
            const errorMessage = err?.response?.data?.error || err?.message || 'Error obteniendo alertas';
            logger.error('Error obteniendo alertas', { error: err, filters, errorMessage, status: err?.response?.status });
            throw new Error(errorMessage);
        }
    }

    static async getAlert(alertId: string): Promise<AlertDTO> {
        try {
            const response = await apiService.get<AlertDTO>(
                `/api/observability/alerts/${alertId}`
            );

            if (!response.success) {
                throw new Error(response.error || 'Error obteniendo alerta');
            }

            if (!response.data) {
                throw new Error('Alerta no encontrada');
            }

            return response.data;
        } catch (error: unknown) {
            const err = error as { response?: { data?: { error?: string }; status?: number }; message?: string };
            const errorMessage = err?.response?.data?.error || err?.message || 'Error obteniendo alerta';
            logger.error('Error obteniendo alerta', { error: err, alertId, errorMessage, status: err?.response?.status });
            throw new Error(errorMessage);
        }
    }

    static async acknowledgeAlert(alertId: string, message?: string): Promise<AlertDTO> {
        try {
            const response = await apiService.post<AlertDTO>(
                `/api/observability/alerts/${alertId}/acknowledge`,
                { message }
            );

            if (!response.success) {
                throw new Error(response.error || 'Error reconociendo alerta');
            }

            if (!response.data) {
                throw new Error('Error al reconocer la alerta');
            }

            return response.data;
        } catch (error: unknown) {
            const err = error as { response?: { data?: { error?: string }; status?: number }; message?: string };
            const errorMessage = err?.response?.data?.error || err?.message || 'Error reconociendo alerta';
            logger.error('Error reconociendo alerta', { error, alertId, message, errorMessage, status: err?.response?.status });
            throw new Error(errorMessage);
        }
    }

    static async resolveAlert(alertId: string, message?: string): Promise<AlertDTO> {
        try {
            const response = await apiService.post<AlertDTO>(
                `/api/observability/alerts/${alertId}/resolve`,
                { message }
            );

            if (!response.success) {
                throw new Error(response.error || 'Error resolviendo alerta');
            }

            if (!response.data) {
                throw new Error('Error al resolver la alerta');
            }

            return response.data;
        } catch (error: unknown) {
            const err = error as { response?: { data?: { error?: string }; status?: number }; message?: string };
            const errorMessage = err?.response?.data?.error || err?.message || 'Error resolviendo alerta';
            logger.error('Error resolviendo alerta', { error, alertId, message, errorMessage, status: err?.response?.status });
            throw new Error(errorMessage);
        }
    }

    // Gestión de tests
    static async getTestSuites(): Promise<TestSuiteDTO[]> {
        try {
            const response = await apiService.get<TestSuiteDTO[]>(
                '/api/observability/tests/suites'
            );

            if (!response) {
                throw new Error('Respuesta inválida del servidor');
            }

            if (!response.success) {
                throw new Error(response.error || 'Error obteniendo suites de tests');
            }

            return response.data || [];
        } catch (error: unknown) {
            const err = error as { response?: { data?: { error?: string }; status?: number }; message?: string };
            const errorMessage = err?.response?.data?.error || err?.message || 'Error obteniendo suites de tests';
            logger.error('Error obteniendo suites de tests', { error: err, errorMessage, status: err?.response?.status });
            throw new Error(errorMessage);
        }
    }

    static async getTestSuite(suiteId: string): Promise<TestSuiteDTO> {
        try {
            const response = await apiService.get<TestSuiteDTO>(
                `/api/observability/tests/suites/${suiteId}`
            );

            if (!response.success) {
                throw new Error(response.error || 'Error obteniendo suite de tests');
            }

            if (!response.data) {
                throw new Error('Suite de tests no encontrada');
            }

            return response.data;
        } catch (error: unknown) {
            const err = error as { response?: { data?: { error?: string }; status?: number }; message?: string };
            const errorMessage = err?.response?.data?.error || err?.message || 'Error obteniendo suite de tests';
            logger.error('Error obteniendo suite de tests', { error: err, suiteId, errorMessage, status: err?.response?.status });
            throw new Error(errorMessage);
        }
    }

    static async runTestSuite(suiteType: 'unit' | 'integration' | 'e2e' | 'performance'): Promise<TestSuiteDTO> {
        try {
            const response = await apiService.post<TestSuiteDTO>(
                '/api/observability/tests/run',
                { type: suiteType }
            );

            if (!response) {
                throw new Error('Respuesta inválida del servidor');
            }

            if (!response.success) {
                throw new Error(response.error || 'Error ejecutando suite de tests');
            }

            if (!response.data) {
                throw new Error('Error al ejecutar la suite de tests');
            }

            return response.data;
        } catch (error: unknown) {
            const err = error as { response?: { data?: { error?: string }; status?: number }; message?: string };
            const errorMessage = err?.response?.data?.error || err?.message || 'Error ejecutando suite de tests';
            logger.error('Error ejecutando suite de tests', { error: err, suiteType, errorMessage, status: err?.response?.status });
            throw new Error(errorMessage);
        }
    }

    static async getTestResult(testId: string): Promise<TestResultDTO> {
        try {
            const response = await apiService.get<TestResultDTO>(
                `/api/observability/tests/${testId}`
            );

            if (!response) {
                throw new Error('Respuesta inválida del servidor');
            }

            if (!response.success) {
                throw new Error(response.error || 'Error obteniendo resultado de test');
            }

            if (!response.data) {
                throw new Error('Resultado de test no encontrado');
            }

            return response.data;
        } catch (error: unknown) {
            const err = error as { response?: { data?: { error?: string }; status?: number }; message?: string };
            const errorMessage = err?.response?.data?.error || err?.message || 'Error obteniendo resultado de test';
            logger.error('Error obteniendo resultado de test', { error: err, testId, errorMessage, status: err?.response?.status });
            throw new Error(errorMessage);
        }
    }

    // Estadísticas de observabilidad
    static async getObservabilityStats(): Promise<ObservabilityStats> {
        try {
            const response = await apiService.get<ObservabilityStats>(
                '/api/observability/stats'
            );

            if (!response) {
                throw new Error('Respuesta inválida del servidor');
            }

            if (!response.success) {
                throw new Error(response.error || 'Error obteniendo estadísticas de observabilidad');
            }

            if (!response.data) {
                throw new Error('Estadísticas no encontradas');
            }

            return response.data;
        } catch (error: unknown) {
            const err = error as { response?: { data?: { error?: string }; status?: number }; message?: string };
            const errorMessage = err?.response?.data?.error || err?.message || 'Error obteniendo estadísticas de observabilidad';
            logger.error('Error obteniendo estadísticas de observabilidad', { error: err, errorMessage, status: err?.response?.status });
            throw new Error(errorMessage);
        }
    }

    // Configuración de observabilidad
    static async getObservabilitySettings(): Promise<ObservabilitySettings> {
        try {
            const response = await apiService.get<ObservabilitySettings>(
                '/api/observability/settings'
            );

            if (!response) {
                throw new Error('Respuesta inválida del servidor');
            }

            if (!response.success) {
                throw new Error(response.error || 'Error obteniendo configuración de observabilidad');
            }

            if (!response.data) {
                throw new Error('Configuración no encontrada');
            }

            return response.data;
        } catch (error: unknown) {
            const err = error as { response?: { data?: { error?: string }; status?: number }; message?: string };
            const errorMessage = err?.response?.data?.error || err?.message || 'Error obteniendo configuración de observabilidad';
            logger.error('Error obteniendo configuración de observabilidad', { error: err, errorMessage, status: err?.response?.status });
            throw new Error(errorMessage);
        }
    }

    static async updateObservabilitySettings(settings: ObservabilitySettings): Promise<ObservabilitySettings> {
        try {
            const response = await apiService.put<ObservabilitySettings>(
                '/api/observability/settings',
                settings
            );

            if (!response.success) {
                throw new Error(response.error || 'Error actualizando configuración de observabilidad');
            }

            if (!response.data) {
                throw new Error('Error al actualizar la configuración');
            }

            return response.data;
        } catch (error: unknown) {
            const err = error as { response?: { data?: { error?: string }; status?: number }; message?: string };
            const errorMessage = err?.response?.data?.error || err?.message || 'Error actualizando configuración de observabilidad';
            logger.error('Error actualizando configuración de observabilidad', { error: err, settings, errorMessage, status: err?.response?.status });
            throw new Error(errorMessage);
        }
    }

    // Utilidades
    static async exportLogs(filters: ObservabilityFilters = {}, format: 'json' | 'csv' = 'json'): Promise<Blob> {
        try {
            const response = await apiService.get(
                '/api/observability/logs/export',
                {
                    params: { ...filters, format },
                    responseType: 'blob'
                }
            );

            return response.data as Blob;
        } catch (error: unknown) {
            const err = error as { message?: string };
            logger.error('Error exportando logs', { error: err, filters, format });
            throw error;
        }
    }

    static async exportMetrics(filters: ObservabilityFilters = {}, format: 'json' | 'csv' = 'json'): Promise<Blob> {
        try {
            const response = await apiService.get(
                '/api/observability/metrics/export',
                {
                    params: { ...filters, format },
                    responseType: 'blob'
                }
            );

            return response.data as Blob;
        } catch (error: unknown) {
            const err = error as { message?: string };
            logger.error('Error exportando métricas', { error: err, filters, format });
            throw error;
        }
    }

    // Suscribirse a eventos en tiempo real
    static subscribeToObservabilityEvents(_callback: (event: unknown) => void): () => void {
        // TODO: Implementar WebSocket para eventos en tiempo real
        logger.info('Suscribiéndose a eventos de observabilidad');

        // Por ahora, retornar función de cleanup vacía
        return () => {
            logger.info('Desuscribiéndose de eventos de observabilidad');
        };
    }

    // Borrar todas las sesiones y datos relacionados
    static async deleteAllSessions(): Promise<{ message: string; deleted: Record<string, unknown> }> {
        try {
            const response = await apiService.post<{ message: string; deleted: Record<string, unknown> }>(
                '/api/observability/sessions/delete-all'
            );
            
            if (!response.success) {
                throw new Error(response.error || 'Error borrando todas las sesiones');
            }

            return response.data;
        } catch (error: unknown) {
            const err = error as { response?: { data?: { error?: string }; status?: number }; message?: string };
            const errorMessage = err?.response?.data?.error || err?.message || 'Error borrando todas las sesiones';
            logger.error('Error borrando todas las sesiones', { error: err, errorMessage, status: err?.response?.status });
            throw new Error(errorMessage);
        }
    }
}
