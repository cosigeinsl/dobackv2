// @ts-nocheck
/**
 * Evaluations API Service
 * 
 * Cliente para interactuar con endpoints de evaluaciones
 * 
 * @version 1.0
 * @date 2026-01-13
 */

import { apiService } from './api';
import { logger } from '../utils/logger';

export interface Evaluation {
    id: string;
    sessionId: string;
    instructorId: string;
    conductorId?: string;
    conductorName?: string;
    score: number;
    status: 'aprobado' | 'mejorable' | 'suspendido';
    eventCount?: number;
    duration?: number;
    notes?: string;
    rating?: number;
    strongPoints?: string[];
    improvementAreas?: string[];
    vehicleId?: string;
    vehicleName?: string;
    sessionDate?: string;
    organizationId: string;
    createdAt: string;
    updatedAt: string;
}

export interface CreateEvaluationData {
    sessionId: string;
    conductorName?: string;
    conductorId?: string;
    score: number;
    status: 'aprobado' | 'mejorable' | 'suspendido';
    eventCount?: number;
    duration?: number;
    notes: string;
    rating?: number;
    strongPoints?: string[];
    improvementAreas?: string[];
    vehicleId?: string;
    vehicleName?: string;
    sessionDate?: string;
}

export interface UpdateEvaluationData {
    score?: number;
    status?: 'aprobado' | 'mejorable' | 'suspendido';
    notes?: string;
    rating?: number;
    strongPoints?: string[];
    improvementAreas?: string[];
}

export interface EvaluationFilters {
    instructorId?: string;
    conductorId?: string;
    status?: 'aprobado' | 'mejorable' | 'suspendido';
    minScore?: number;
    maxScore?: number;
    startDate?: string;
    endDate?: string;
    limit?: number;
    offset?: number;
}

export const evaluationsService = {
    /**
     * Listar evaluaciones con filtros
     */
    async list(filters?: EvaluationFilters): Promise<{ evaluations: Evaluation[], total: number }> {
        try {
            logger.info('📋 Listando evaluaciones', filters);

            const params = new URLSearchParams();
            if (filters?.instructorId) params.append('instructorId', filters.instructorId);
            if (filters?.conductorId) params.append('conductorId', filters.conductorId);
            if (filters?.status) params.append('status', filters.status);
            if (filters?.minScore !== undefined) params.append('minScore', filters.minScore.toString());
            if (filters?.maxScore !== undefined) params.append('maxScore', filters.maxScore.toString());
            if (filters?.startDate) params.append('startDate', filters.startDate);
            if (filters?.endDate) params.append('endDate', filters.endDate);
            if (filters?.limit) params.append('limit', filters.limit.toString());
            if (filters?.offset) params.append('offset', filters.offset.toString());

            const response = await apiService.get<Evaluation[]>(`/api/evaluations?${params.toString()}`);

            if (response.success) {
                const data = response.data as Evaluation[];
                logger.info('✅ Evaluaciones obtenidas', { count: data.length });
                return {
                    evaluations: data,
                    total: (response as { total?: number }).total ?? data.length
                };
            }

            throw new Error(response.message || 'Error obteniendo evaluaciones');
        } catch (error) {
            logger.error('❌ Error listando evaluaciones:', error);
            throw error;
        }
    },

    /**
     * Obtener evaluación específica
     */
    async get(id: string): Promise<Evaluation> {
        try {
            logger.info('📄 Obteniendo evaluación', { id });

            const response = await apiService.get<Evaluation>(`/api/evaluations/${id}`);

            if (response.success) {
                logger.info('✅ Evaluación obtenida');
                return response.data as Evaluation;
            }

            throw new Error(response.message || 'Error obteniendo evaluación');
        } catch (error) {
            logger.error('❌ Error obteniendo evaluación:', error);
            throw error;
        }
    },

    /**
     * Crear nueva evaluación
     */
    async create(data: CreateEvaluationData): Promise<Evaluation> {
        try {
            logger.info('📝 Creando evaluación', data);

            const response = await apiService.post<Evaluation>('/api/evaluations', data);

            if (response.success) {
                logger.info('✅ Evaluación creada', { id: (response.data as Evaluation).id });
                return response.data as Evaluation;
            }

            throw new Error(response.message || 'Error creando evaluación');
        } catch (error) {
            logger.error('❌ Error creando evaluación:', error);
            throw error;
        }
    },

    /**
     * Actualizar evaluación
     */
    async update(id: string, data: UpdateEvaluationData): Promise<Evaluation> {
        try {
            logger.info('📝 Actualizando evaluación', { id, data });

            const response = await apiService.put(`/api/evaluations/${id}`, data);

            if (response.success) {
                logger.info('✅ Evaluación actualizada', { id });
                return response.data as Evaluation;
            }

            throw new Error(response.message || 'Error actualizando evaluación');
        } catch (error) {
            logger.error('❌ Error actualizando evaluación:', error);
            throw error;
        }
    },

    /**
     * Eliminar evaluación
     */
    async delete(id: string): Promise<void> {
        try {
            logger.info('🗑️ Eliminando evaluación', { id });

            const response = await apiService.delete(`/api/evaluations/${id}`);

            if (response.success) {
                logger.info('✅ Evaluación eliminada', { id });
                return;
            }

            throw new Error(response.message || 'Error eliminando evaluación');
        } catch (error) {
            logger.error('❌ Error eliminando evaluación:', error);
            throw error;
        }
    },

    /**
     * Obtener progreso de conductor
     */
    async getConductorProgress(conductorId: string): Promise<Record<string, unknown>> {
        try {
            logger.info('📊 Obteniendo progreso de conductor', { conductorId });

            const response = await apiService.get(`/api/evaluations/conductor/${conductorId}/progress`);

            if (response.success) {
                logger.info('✅ Progreso obtenido');
                return response.data;
            }

            throw new Error(response.message || 'Error obteniendo progreso');
        } catch (error) {
            logger.error('❌ Error obteniendo progreso:', error);
            throw error;
        }
    },

    /**
     * Obtener estadísticas de evaluaciones
     */
    async getStats(): Promise<Record<string, unknown>> {
        try {
            logger.info('📊 Obteniendo estadísticas de evaluaciones');

            const response = await apiService.get('/api/evaluations/stats');

            if (response.success) {
                logger.info('✅ Estadísticas obtenidas', response.data);
                return response.data;
            }

            throw new Error(response.message || 'Error obteniendo estadísticas');
        } catch (error) {
            logger.error('❌ Error obteniendo estadísticas:', error);
            throw error;
        }
    }
};

export default evaluationsService;
