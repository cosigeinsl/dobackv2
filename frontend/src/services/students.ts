/**
 * Students API Service
 * 
 * Cliente para interactuar con endpoints de estudiantes
 * 
 * @version 1.0
 * @date 2026-01-13
 */

import { apiService } from './api';
import { logger } from '../utils/logger';

export interface Student {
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

export interface StudentProgress {
    id: string;
    studentId: string;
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

export interface StudentBadge {
    id: string;
    studentId: string;
    badgeCode: string;
    badgeName: string;
    badgeDescription?: string;
    badgeIcon?: string;
    badgeCategory?: string;
    earnedAt: string;
    sessionId?: string;
}

export interface CreateStudentData {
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

export interface UpdateStudentData {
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

export interface StudentFilters {
    status?: string;
    level?: string;
    instructorId?: string;
    search?: string;
    limit?: number;
    offset?: number;
}

export const studentsService = {
    /**
     * Listar estudiantes con filtros
     */
    async list(filters?: StudentFilters): Promise<{ students: Student[], total: number }> {
        try {
            logger.info('📋 Listando estudiantes', filters);

            const params = new URLSearchParams();
            if (filters?.status) params.append('status', filters.status);
            if (filters?.level) params.append('level', filters.level);
            if (filters?.instructorId) params.append('instructorId', filters.instructorId);
            if (filters?.search) params.append('search', filters.search);
            if (filters?.limit) params.append('limit', filters.limit.toString());
            if (filters?.offset) params.append('offset', filters.offset.toString());

            const response = await apiService.get(`/api/students?${params.toString()}`);

            if (response.success) {
                logger.info('✅ Estudiantes obtenidos', { count: response.data.length });
                return {
                    students: response.data,
                    total: response.total || response.data.length
                };
            }

            throw new Error(response.message || 'Error obteniendo estudiantes');
        } catch (error) {
            logger.error('❌ Error listando estudiantes:', error);
            throw error;
        }
    },

    /**
     * Obtener estudiante específico
     */
    async get(id: string): Promise<Student> {
        try {
            logger.info('📄 Obteniendo estudiante', { id });

            const response = await apiService.get(`/api/students/${id}`);

            if (response.success) {
                logger.info('✅ Estudiante obtenido');
                return response.data;
            }

            throw new Error(response.message || 'Error obteniendo estudiante');
        } catch (error) {
            logger.error('❌ Error obteniendo estudiante:', error);
            throw error;
        }
    },

    /**
     * Crear nuevo estudiante
     */
    async create(data: CreateStudentData): Promise<Student> {
        try {
            logger.info('📝 Creando estudiante', data);

            const response = await apiService.post('/api/students', data);

            if (response.success) {
                logger.info('✅ Estudiante creado', { id: response.data.id });
                return response.data;
            }

            throw new Error(response.message || 'Error creando estudiante');
        } catch (error) {
            logger.error('❌ Error creando estudiante:', error);
            throw error;
        }
    },

    /**
     * Actualizar estudiante
     */
    async update(id: string, data: UpdateStudentData): Promise<Student> {
        try {
            logger.info('📝 Actualizando estudiante', { id, data });

            const response = await apiService.put(`/api/students/${id}`, data);

            if (response.success) {
                logger.info('✅ Estudiante actualizado', { id });
                return response.data;
            }

            throw new Error(response.message || 'Error actualizando estudiante');
        } catch (error) {
            logger.error('❌ Error actualizando estudiante:', error);
            throw error;
        }
    },

    /**
     * Eliminar estudiante
     */
    async delete(id: string): Promise<void> {
        try {
            logger.info('🗑️ Eliminando estudiante', { id });

            const response = await apiService.delete(`/api/students/${id}`);

            if (response.success) {
                logger.info('✅ Estudiante eliminado', { id });
                return;
            }

            throw new Error(response.message || 'Error eliminando estudiante');
        } catch (error) {
            logger.error('❌ Error eliminando estudiante:', error);
            throw error;
        }
    },

    /**
     * Obtener progreso de estudiante
     */
    async getProgress(studentId: string): Promise<StudentProgress> {
        try {
            logger.info('📊 Obteniendo progreso', { studentId });

            const response = await apiService.get(`/api/students/${studentId}/progress`);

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
     * Obtener badges de estudiante
     */
    async getBadges(studentId: string): Promise<StudentBadge[]> {
        try {
            logger.info('🏆 Obteniendo badges', { studentId });

            const response = await apiService.get(`/api/students/${studentId}/badges`);

            if (response.success) {
                logger.info('✅ Badges obtenidos', { count: response.data.length });
                return response.data;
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
    async awardBadge(studentId: string, badgeCode: string, sessionId?: string): Promise<StudentBadge> {
        try {
            logger.info('🏆 Otorgando badge', { studentId, badgeCode });

            const response = await apiService.post(`/api/students/${studentId}/badges`, {
                badgeCode,
                sessionId
            });

            if (response.success) {
                logger.info('✅ Badge otorgado', { badge: response.data.badgeName });
                return response.data;
            }

            throw new Error(response.message || 'Error otorgando badge');
        } catch (error) {
            logger.error('❌ Error otorgando badge:', error);
            throw error;
        }
    },

    /**
     * Obtener estadísticas de estudiantes
     */
    async getStats(): Promise<any> {
        try {
            logger.info('📊 Obteniendo estadísticas de estudiantes');

            const response = await apiService.get('/api/students/stats');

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

export default studentsService;
