/**
 * Case Studies Service - API calls para casos de estudio
 * 
 * @version 1.0
 * @date 2026-01-13
 */

import { apiService } from './api';
import { logger } from '../utils/logger';

export interface CaseStudy {
    id: string;
    title: string;
    description?: string;
    type: 'buena-practica' | 'error-comun' | 'caso-critico';
    tags: string[];
    score?: number;
    sessionId?: string;
    vehicleId: string;
    vehicleName?: string;
    eventCount: number;
    duration?: number;
    distance?: number;
    avgSpeed?: number;
    maxSpeed?: number;
    rotativoTime?: number;
    sessionDate?: string;
    thumbnailUrl?: string;
    isFavorite: boolean;
    createdBy?: string;
    organizationId: string;
    createdAt: string;
    updatedAt: string;
}

export interface CreateCaseStudyParams {
    title: string;
    description?: string;
    type: 'buena-practica' | 'error-comun' | 'caso-critico';
    tags?: string[];
    score?: number;
    sessionId: string;
    vehicleId: string;
    vehicleName?: string;
    eventCount: number;
    duration?: number;
    distance?: number;
    avgSpeed?: number;
    maxSpeed?: number;
    rotativoTime?: number;
    sessionDate?: string;
    isFavorite?: boolean;
}

export const caseStudiesService = {
    /**
     * Listar casos de estudio
     */
    async list(filters?: {
        type?: string;
        vehicleId?: string;
        isFavorite?: boolean;
        tags?: string[];
        searchQuery?: string;
        limit?: number;
        offset?: number;
    }) {
        try {
            const response = await apiService.get('/api/case-studies', { params: filters });
            return response;
        } catch (error) {
            logger.error('❌ Error listando casos de estudio:', error);
            throw error;
        }
    },

    /**
     * Obtener caso específico
     */
    async get(id: string) {
        try {
            const response = await apiService.get(`/api/case-studies/${id}`);
            return response;
        } catch (error) {
            logger.error('❌ Error obteniendo caso de estudio:', error);
            throw error;
        }
    },

    /**
     * Crear nuevo caso
     */
    async create(data: CreateCaseStudyParams) {
        try {
            const response = await apiService.post('/api/case-studies', data);
            return response;
        } catch (error) {
            logger.error('❌ Error creando caso de estudio:', error);
            throw error;
        }
    },

    /**
     * Actualizar caso
     */
    async update(id: string, updates: Partial<CaseStudy>) {
        try {
            const response = await apiService.put(`/api/case-studies/${id}`, updates);
            return response;
        } catch (error) {
            logger.error('❌ Error actualizando caso de estudio:', error);
            throw error;
        }
    },

    /**
     * Eliminar caso
     */
    async delete(id: string) {
        try {
            const response = await apiService.delete(`/api/case-studies/${id}`);
            return response;
        } catch (error) {
            logger.error('❌ Error eliminando caso de estudio:', error);
            throw error;
        }
    },

    /**
     * Toggle favorito
     */
    async toggleFavorite(id: string) {
        try {
            const response = await apiService.post(`/api/case-studies/${id}/favorite`, {});
            return response;
        } catch (error) {
            logger.error('❌ Error toggleando favorito:', error);
            throw error;
        }
    },

    /**
     * Obtener estadísticas
     */
    async getStats() {
        try {
            const response = await apiService.get('/api/case-studies/stats');
            return response;
        } catch (error) {
            logger.error('❌ Error obteniendo estadísticas:', error);
            throw error;
        }
    }
};
