/**
 * Conductores API Service
 *
 * Cliente para interactuar con endpoints de conductores
 *
 * @version 1.0
 * @date 2026-01-13
 */

import { apiService } from './api';
import { logger } from '../utils/logger';

export interface Conductor {
    id: string;
    name: string;
    email?: string;
    phone?: string;
    dni?: string;
    licenseType?: string;
    licenseNumber?: string;
    licenseExpiry?: Date;
    status: 'activo' | 'inactivo' | 'graduado' | 'suspendido';
    level: 'novato' | 'principiante' | 'intermedio' | 'avanzado' | 'experto' | 'master';
    notes?: string;
    photoUrl?: string;
    organizationId: string;
    instructorId?: string;
    createdAt: string;
    updatedAt: string;
}

export interface ConductorProgress {
    id: string;
    conductorId: string;
    totalHours: number;
    totalKm: number;
    totalSessions: number;
    totalEvaluations: number;
    averageScore?: number;
    bestScore?: number;
    worstScore?: number;
    lastScore?: number;
    approvedSessions: number;
    failedSessions: number;
    improvementRate?: number;
    xpPoints: number;
    badges: string[];
    firstSessionDate?: string;
    lastSessionDate?: string;
    updatedAt: string;
}

export interface ConductorBadge {
    id: string;
    conductorId: string;
    badgeCode: string;
    badgeName: string;
    badgeDescription?: string;
    badgeIcon?: string;
    badgeCategory?: string;
    earnedAt: string;
    sessionId?: string;
}

export interface CreateConductorData {
    name: string;
    email?: string;
    phone?: string;
    dni?: string;
    licenseType?: string;
    licenseNumber?: string;
    licenseExpiry?: string;
    notes?: string;
    instructorId?: string;
}

export interface UpdateConductorData {
    name?: string;
    email?: string;
    phone?: string;
    dni?: string;
    licenseType?: string;
    licenseNumber?: string;
    licenseExpiry?: string;
    status?: 'activo' | 'inactivo' | 'graduado' | 'suspendido';
    level?: 'novato' | 'principiante' | 'intermedio' | 'avanzado' | 'experto' | 'master';
    notes?: string;
    instructorId?: string;
}

export interface ConductorFilters {
    status?: string;
    level?: string;
    instructorId?: string;
    search?: string;
    limit?: number;
    offset?: number;
}

export const conductoresService = {
    /**
     * Listar conductores con filtros
     */
    async list(filters?: ConductorFilters): Promise<{ conductores: Conductor[]; total: number }> {
        try {
            logger.info('📋 Listando conductores', filters);

            const params = new URLSearchParams();
            if (filters?.status) params.append('status', filters.status);
            if (filters?.level) params.append('level', filters.level);
            if (filters?.instructorId) params.append('instructorId', filters.instructorId);
            if (filters?.search) params.append('search', filters.search);
            if (filters?.limit) params.append('limit', filters.limit.toString());
            if (filters?.offset) params.append('offset', filters.offset.toString());

            const response = await apiService.get<Conductor[]>(`/api/conductores?${params.toString()}`);

            if (response.success) {
                const data = response.data as Conductor[];
                logger.info('✅ Conductores obtenidos', { count: data.length });
                return {
                    conductores: data,
                    total: (response as { total?: number }).total ?? data.length
                };
            }

            throw new Error(response.message || 'Error obteniendo conductores');
        } catch (error) {
            logger.error('❌ Error listando conductores:', error);
            throw error;
        }
    },

    /**
     * Obtener conductor específico
     */
    async get(id: string): Promise<Conductor> {
        try {
            logger.info('📄 Obteniendo conductor', { id });

            const response = await apiService.get<Conductor>(`/api/conductores/${id}`);

            if (response.success) {
                logger.info('✅ Conductor obtenido');
                return response.data as Conductor;
            }

            throw new Error(response.message || 'Error obteniendo conductor');
        } catch (error) {
            logger.error('❌ Error obteniendo conductor:', error);
            throw error;
        }
    },

    /**
     * Crear nuevo conductor
     */
    async create(data: CreateConductorData): Promise<Conductor> {
        try {
            logger.info('📝 Creando conductor', data);

            const response = await apiService.post<Conductor>('/api/conductores', data);

            if (response.success) {
                logger.info('✅ Conductor creado', { id: (response.data as Conductor).id });
                return response.data as Conductor;
            }

            throw new Error(response.message || 'Error creando conductor');
        } catch (error) {
            logger.error('❌ Error creando conductor:', error);
            throw error;
        }
    },

    /**
     * Actualizar conductor
     */
    async update(id: string, data: UpdateConductorData): Promise<Conductor> {
        try {
            logger.info('📝 Actualizando conductor', { id, data });

            const response = await apiService.put<Conductor>(`/api/conductores/${id}`, data);

            if (response.success) {
                logger.info('✅ Conductor actualizado', { id });
                return response.data as Conductor;
            }

            throw new Error(response.message || 'Error actualizando conductor');
        } catch (error) {
            logger.error('❌ Error actualizando conductor:', error);
            throw error;
        }
    },

    /**
     * Eliminar conductor
     */
    async delete(id: string): Promise<void> {
        try {
            logger.info('🗑️ Eliminando conductor', { id });

            const response = await apiService.delete(`/api/conductores/${id}`);

            if (response.success) {
                logger.info('✅ Conductor eliminado', { id });
                return;
            }

            throw new Error(response.message || 'Error eliminando conductor');
        } catch (error) {
            logger.error('❌ Error eliminando conductor:', error);
            throw error;
        }
    },

    /**
     * Obtener progreso de conductor
     */
    async getProgress(conductorId: string): Promise<ConductorProgress> {
        try {
            logger.info('📊 Obteniendo progreso', { conductorId });

            const response = await apiService.get<ConductorProgress>(`/api/conductores/${conductorId}/progress`);

            if (response.success) {
                logger.info('✅ Progreso obtenido');
                return response.data as ConductorProgress;
            }

            throw new Error(response.message || 'Error obteniendo progreso');
        } catch (error) {
            logger.error('❌ Error obteniendo progreso:', error);
            throw error;
        }
    },

    /**
     * Obtener badges de conductor
     */
    async getBadges(conductorId: string): Promise<ConductorBadge[]> {
        try {
            logger.info('🏆 Obteniendo badges', { conductorId });

            const response = await apiService.get<ConductorBadge[]>(`/api/conductores/${conductorId}/badges`);

            if (response.success) {
                const badges = response.data as ConductorBadge[];
                logger.info('✅ Badges obtenidos', { count: badges.length });
                return badges;
            }

            throw new Error(response.message || 'Error obteniendo badges');
        } catch (error) {
            logger.error('❌ Error obteniendo badges:', error);
            throw error;
        }
    },

    /**
     * Otorgar badge manualmente
     */
    async awardBadge(conductorId: string, badgeCode: string, sessionId?: string): Promise<ConductorBadge> {
        try {
            logger.info('🏆 Otorgando badge', { conductorId, badgeCode });

            const response = await apiService.post<ConductorBadge>(`/api/conductores/${conductorId}/badges`, {
                badgeCode,
                sessionId
            });

            if (response.success) {
                const badge = response.data as ConductorBadge;
                logger.info('✅ Badge otorgado', { badge: badge.badgeName });
                return badge;
            }

            throw new Error(response.message || 'Error otorgando badge');
        } catch (error) {
            logger.error('❌ Error otorgando badge:', error);
            throw error;
        }
    },

    /**
     * Obtener estadísticas de conductores
     */
    async getStats(): Promise<Record<string, unknown>> {
        try {
            logger.info('📊 Obteniendo estadísticas de conductores');

            const response = await apiService.get('/api/conductores/stats');

            if (response.success) {
                logger.info('✅ Estadísticas obtenidas', response.data);
                return response.data as Record<string, unknown>;
            }

            throw new Error(response.message || 'Error obteniendo estadísticas');
        } catch (error) {
            logger.error('❌ Error obteniendo estadísticas:', error);
            throw error;
        }
    }
};

export default conductoresService;
