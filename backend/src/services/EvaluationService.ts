/**
 * EvaluationService - Servicio para gestionar evaluaciones de sesiones
 * 
 * Funcionalidades:
 * - Crear evaluaciones de sesiones
 * - Obtener evaluaciones con filtros
 * - Actualizar evaluaciones
 * - Eliminar evaluaciones
 * - Obtener progreso de estudiantes
 * - Estadísticas de evaluaciones
 * 
 * @version 1.0
 * @date 2026-01-13
 */

import { prisma } from '../lib/prisma';
import { logger } from '../utils/logger';

export interface Evaluation {
    id: string;
    sessionId: string;
    instructorId: string;
    studentId?: string;
    studentName?: string;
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
    sessionDate?: Date;
    organizationId: string;
    createdAt: Date;
    updatedAt: Date;
}

export interface CreateEvaluationParams {
    sessionId: string;
    instructorId: string;
    studentId?: string;
    studentName?: string;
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
    sessionDate?: Date;
    organizationId: string;
}

export interface UpdateEvaluationParams {
    score?: number;
    status?: 'aprobado' | 'mejorable' | 'suspendido';
    notes?: string;
    rating?: number;
    strongPoints?: string[];
    improvementAreas?: string[];
}

export interface EvaluationFilters {
    organizationId: string;
    instructorId?: string;
    studentId?: string;
    status?: 'aprobado' | 'mejorable' | 'suspendido';
    minScore?: number;
    maxScore?: number;
    startDate?: string;
    endDate?: string;
    limit?: number;
    offset?: number;
}

export class EvaluationService {
    /**
     * Crear nueva evaluación
     */
    static async createEvaluation(params: CreateEvaluationParams): Promise<Evaluation> {
        try {
            logger.info('📝 Creando evaluación', {
                sessionId: params.sessionId,
                instructorId: params.instructorId,
                score: params.score,
                status: params.status
            });

            const evaluation = await prisma.$queryRaw<Evaluation[]>`
                INSERT INTO evaluations (
                    session_id, instructor_id, student_id, student_name,
                    score, status, event_count, duration, notes, rating,
                    strong_points, improvement_areas, vehicle_id, vehicle_name,
                    session_date, organization_id
                )
                VALUES (
                    ${params.sessionId}, ${params.instructorId}, ${params.studentId || null}, ${params.studentName || null},
                    ${params.score}, ${params.status}, ${params.eventCount || 0}, ${params.duration || null},
                    ${params.notes || null}, ${params.rating || null},
                    ${params.strongPoints || []}, ${params.improvementAreas || []},
                    ${params.vehicleId || null}, ${params.vehicleName || null},
                    ${params.sessionDate || null}, ${params.organizationId}
                )
                RETURNING *
            `;

            logger.info('✅ Evaluación creada exitosamente', { id: evaluation[0].id });
            return evaluation[0];
        } catch (error) {
            logger.error('❌ Error creando evaluación:', error);
            throw error;
        }
    }

    /**
     * Obtener evaluación por ID
     */
    static async getEvaluationById(id: string, organizationId: string): Promise<Evaluation | null> {
        try {
            const evaluation = await prisma.$queryRaw<Evaluation[]>`
                SELECT * FROM evaluations
                WHERE id = ${id} AND organization_id = ${organizationId}
                LIMIT 1
            `;

            return evaluation[0] || null;
        } catch (error) {
            logger.error('❌ Error obteniendo evaluación:', error);
            throw error;
        }
    }

    /**
     * Listar evaluaciones con filtros
     */
    static async listEvaluations(filters: EvaluationFilters): Promise<{ evaluations: Evaluation[], total: number }> {
        try {
            logger.info('📋 Listando evaluaciones', filters);

            const limit = filters.limit || 20;
            const offset = filters.offset || 0;

            // Construir cláusulas WHERE
            let whereConditions = `WHERE organization_id = ${filters.organizationId}`;

            if (filters.instructorId) {
                whereConditions += ` AND instructor_id = '${filters.instructorId}'`;
            }

            if (filters.studentId) {
                whereConditions += ` AND student_id = '${filters.studentId}'`;
            }

            if (filters.status) {
                whereConditions += ` AND status = '${filters.status}'`;
            }

            if (filters.minScore !== undefined) {
                whereConditions += ` AND score >= ${filters.minScore}`;
            }

            if (filters.maxScore !== undefined) {
                whereConditions += ` AND score <= ${filters.maxScore}`;
            }

            if (filters.startDate) {
                whereConditions += ` AND session_date >= '${filters.startDate}'`;
            }

            if (filters.endDate) {
                whereConditions += ` AND session_date <= '${filters.endDate}'`;
            }

            // Obtener evaluaciones
            const evaluations = await prisma.$queryRawUnsafe<Evaluation[]>(`
                SELECT * FROM evaluations
                ${whereConditions}
                ORDER BY created_at DESC
                LIMIT ${limit}
                OFFSET ${offset}
            `);

            // Obtener total
            const totalResult = await prisma.$queryRawUnsafe<[{ count: bigint }]>(`
                SELECT COUNT(*) as count FROM evaluations
                ${whereConditions}
            `);

            const total = Number(totalResult[0]?.count || 0);

            logger.info('✅ Evaluaciones obtenidas', { count: evaluations.length, total });

            return { evaluations, total };
        } catch (error) {
            logger.error('❌ Error listando evaluaciones:', error);
            throw error;
        }
    }

    /**
     * Actualizar evaluación
     */
    static async updateEvaluation(id: string, organizationId: string, params: UpdateEvaluationParams): Promise<Evaluation> {
        try {
            logger.info('📝 Actualizando evaluación', { id, ...params });

            const updates: string[] = [];

            if (params.score !== undefined) {
                updates.push(`score = ${params.score}`);
            }

            if (params.status) {
                updates.push(`status = '${params.status}'`);
            }

            if (params.notes !== undefined) {
                updates.push(`notes = ${params.notes ? `'${params.notes.replace(/'/g, "''")}'` : 'NULL'}`);
            }

            if (params.rating !== undefined) {
                updates.push(`rating = ${params.rating}`);
            }

            if (params.strongPoints) {
                const pointsJson = JSON.stringify(params.strongPoints).replace(/'/g, "''");
                updates.push(`strong_points = '${pointsJson}'::text[]`);
            }

            if (params.improvementAreas) {
                const areasJson = JSON.stringify(params.improvementAreas).replace(/'/g, "''");
                updates.push(`improvement_areas = '${areasJson}'::text[]`);
            }

            if (updates.length === 0) {
                throw new Error('No hay campos para actualizar');
            }

            const evaluation = await prisma.$queryRawUnsafe<Evaluation[]>(`
                UPDATE evaluations
                SET ${updates.join(', ')}
                WHERE id = '${id}' AND organization_id = '${organizationId}'
                RETURNING *
            `);

            if (!evaluation[0]) {
                throw new Error('Evaluación no encontrada');
            }

            logger.info('✅ Evaluación actualizada exitosamente', { id });
            return evaluation[0];
        } catch (error) {
            logger.error('❌ Error actualizando evaluación:', error);
            throw error;
        }
    }

    /**
     * Eliminar evaluación
     */
    static async deleteEvaluation(id: string, organizationId: string): Promise<void> {
        try {
            logger.info('🗑️ Eliminando evaluación', { id });

            await prisma.$queryRaw`
                DELETE FROM evaluations
                WHERE id = ${id} AND organization_id = ${organizationId}
            `;

            logger.info('✅ Evaluación eliminada exitosamente', { id });
        } catch (error) {
            logger.error('❌ Error eliminando evaluación:', error);
            throw error;
        }
    }

    /**
     * Obtener progreso de un estudiante
     */
    static async getStudentProgress(studentId: string, organizationId: string): Promise<any> {
        try {
            logger.info('📊 Obteniendo progreso de estudiante', { studentId });

            const evaluations = await prisma.$queryRaw<Evaluation[]>`
                SELECT * FROM evaluations
                WHERE student_id = ${studentId} AND organization_id = ${organizationId}
                ORDER BY session_date ASC
            `;

            if (evaluations.length === 0) {
                return {
                    studentId,
                    totalEvaluations: 0,
                    averageScore: 0,
                    trend: 'neutral',
                    evaluations: []
                };
            }

            // Calcular estadísticas
            const scores = evaluations.map(e => e.score);
            const averageScore = scores.reduce((sum, score) => sum + score, 0) / scores.length;

            // Calcular tendencia (últimos 3 vs primeros 3)
            let trend = 'neutral';
            if (evaluations.length >= 6) {
                const firstThree = scores.slice(0, 3).reduce((sum, s) => sum + s, 0) / 3;
                const lastThree = scores.slice(-3).reduce((sum, s) => sum + s, 0) / 3;
                
                if (lastThree > firstThree + 5) {
                    trend = 'improving';
                } else if (lastThree < firstThree - 5) {
                    trend = 'declining';
                }
            }

            // Contar por estado
            const statusCounts = evaluations.reduce((acc, e) => {
                acc[e.status] = (acc[e.status] || 0) + 1;
                return acc;
            }, {} as Record<string, number>);

            logger.info('✅ Progreso calculado', { studentId, averageScore, trend });

            return {
                studentId,
                totalEvaluations: evaluations.length,
                averageScore: Math.round(averageScore),
                trend,
                statusCounts,
                evaluations
            };
        } catch (error) {
            logger.error('❌ Error obteniendo progreso:', error);
            throw error;
        }
    }

    /**
     * Obtener estadísticas de evaluaciones
     */
    static async getStatistics(organizationId: string): Promise<any> {
        try {
            logger.info('📊 Obteniendo estadísticas de evaluaciones', { organizationId });

            const stats = await prisma.$queryRaw<any[]>`
                SELECT
                    COUNT(*) as total,
                    AVG(score) as average_score,
                    COUNT(CASE WHEN status = 'aprobado' THEN 1 END) as aprobados,
                    COUNT(CASE WHEN status = 'mejorable' THEN 1 END) as mejorables,
                    COUNT(CASE WHEN status = 'suspendido' THEN 1 END) as suspendidos
                FROM evaluations
                WHERE organization_id = ${organizationId}
            `;

            logger.info('✅ Estadísticas obtenidas', stats[0]);

            return {
                total: Number(stats[0]?.total || 0),
                averageScore: Math.round(Number(stats[0]?.average_score || 0)),
                byStatus: {
                    aprobado: Number(stats[0]?.aprobados || 0),
                    mejorable: Number(stats[0]?.mejorables || 0),
                    suspendido: Number(stats[0]?.suspendidos || 0)
                }
            };
        } catch (error) {
            logger.error('❌ Error obteniendo estadísticas:', error);
            throw error;
        }
    }
}

export default EvaluationService;
