/**
 * EvaluationService - Servicio para gestionar evaluaciones de sesiones
 * 
 * 🔒 SEGURIDAD: Reescrito completamente con Pool y parámetros $1, $2...
 * para prevenir SQL Injection
 * 
 * @version 2.0 - SEGURO
 * @date 2026-01-13
 */

import { Pool } from 'pg';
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
    sessionDate?: Date;
    exerciseId?: string; // ID del ejercicio si viene de un ejercicio
    organizationId: string;
    createdAt: Date;
    updatedAt: Date;
}

export interface CreateEvaluationParams {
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
    sessionDate?: Date;
    exerciseId?: string; // ID del ejercicio si viene de un ejercicio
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
    conductorId?: string;
    status?: 'aprobado' | 'mejorable' | 'suspendido';
    minScore?: number;
    maxScore?: number;
    startDate?: string;
    endDate?: string;
    limit?: number;
    offset?: number;
}

export class EvaluationService {
    private pool: Pool;

    constructor(pool: Pool) {
        this.pool = pool;
    }

    /**
     * Mapper de snake_case a camelCase
     */
    private mapToEvaluation(row: Record<string, unknown>): Evaluation {
        return {
            id: row.id,
            sessionId: row.session_id,
            instructorId: row.instructor_id,
            conductorId: row.conductor_id,
            conductorName: row.conductor_name,
            score: row.score,
            status: row.status,
            eventCount: row.event_count,
            duration: row.duration,
            notes: row.notes,
            rating: row.rating,
            strongPoints: row.strong_points,
            improvementAreas: row.improvement_areas,
            vehicleId: row.vehicle_id,
            vehicleName: row.vehicle_name,
            sessionDate: row.session_date,
            exerciseId: row.exercise_id,
            organizationId: row.organization_id,
            createdAt: row.created_at,
            updatedAt: row.updated_at
        } as Evaluation;
    }

    /**
     * Crear nueva evaluación
     */
    async createEvaluation(params: CreateEvaluationParams): Promise<Evaluation> {
        const client = await this.pool.connect();
        try {
            logger.info('📝 Creando evaluación', {
                sessionId: params.sessionId,
                instructorId: params.instructorId,
                score: params.score,
                status: params.status
            });

            // Evitar duplicados: una sola evaluación por sesión por organización
            const existingQuery = `
                SELECT id FROM evaluations
                WHERE session_id = $1 AND organization_id = $2
                LIMIT 1
            `;
            const existingResult = await client.query(existingQuery, [params.sessionId, params.organizationId]);
            if (existingResult.rows.length > 0) {
                logger.warn('⚠️ Ya existe evaluación para esta sesión, actualizando', {
                    sessionId: params.sessionId,
                    existingId: existingResult.rows[0].id
                });
                const updateResult = await client.query(
                    `UPDATE evaluations SET
                        score = $1, status = $2, event_count = $3, duration = $4,
                        notes = $5, rating = $6, strong_points = $7, improvement_areas = $8,
                        vehicle_id = $9, vehicle_name = $10, session_date = $11, updated_at = now()
                    WHERE id = $12 AND organization_id = $13
                    RETURNING *`,
                    [
                        params.score, params.status, params.eventCount || null, params.duration || null,
                        params.notes || null, params.rating || null, params.strongPoints || null, params.improvementAreas || null,
                        params.vehicleId || null, params.vehicleName || null, params.sessionDate || null,
                        existingResult.rows[0].id, params.organizationId
                    ]
                );
                return this.mapToEvaluation(updateResult.rows[0]);
            }

            const query = `
                INSERT INTO evaluations (
                    session_id, instructor_id, conductor_id, conductor_name,
                    score, status, event_count, duration, notes, rating,
                    strong_points, improvement_areas, vehicle_id, vehicle_name,
                    session_date, exercise_id, organization_id
                ) VALUES (
                    $1, $2, $3, $4, $5, $6, $7, $8, $9, $10,
                    $11, $12, $13, $14, $15, $16, $17
                )
                RETURNING *
            `;

            const values = [
                params.sessionId,
                params.instructorId,
                params.conductorId || null,
                params.conductorName || null,
                params.score,
                params.status,
                params.eventCount || null,
                params.duration || null,
                params.notes || null,
                params.rating || null,
                params.strongPoints || null,
                params.improvementAreas || null,
                params.vehicleId || null,
                params.vehicleName || null,
                params.sessionDate || null,
                params.exerciseId || null,
                params.organizationId
            ];

            const result = await client.query(query, values);
            const evaluation = this.mapToEvaluation(result.rows[0]);

            logger.info('✅ Evaluación creada', { id: evaluation.id });
            return evaluation;
        } catch (error) {
            logger.error('❌ Error creando evaluación:', error);
            throw error;
        } finally {
            client.release();
        }
    }

    /**
     * Obtener evaluación por ID
     */
    async getEvaluationById(id: string, organizationId: string): Promise<Evaluation | null> {
        const client = await this.pool.connect();
        try {
            const query = `
                SELECT * FROM evaluations
                WHERE id = $1 AND organization_id = $2
                LIMIT 1
            `;

            const result = await client.query(query, [id, organizationId]);
            return result.rows[0] ? this.mapToEvaluation(result.rows[0]) : null;
        } catch (error) {
            logger.error('❌ Error obteniendo evaluación:', error);
            throw error;
        } finally {
            client.release();
        }
    }

    /**
     * Listar evaluaciones con filtros
     */
    async listEvaluations(filters: EvaluationFilters): Promise<{ evaluations: Evaluation[], total: number }> {
        const client = await this.pool.connect();
        try {
            logger.info('📋 Listando evaluaciones', filters);

            const limit = filters.limit || 20;
            const offset = filters.offset || 0;

            // Construir cláusulas WHERE de forma SEGURA
            const whereConditions: string[] = ['organization_id = $1'];
            const values: unknown[] = [filters.organizationId];
            let paramIndex = 2;

            if (filters.instructorId) {
                whereConditions.push(`instructor_id = $${paramIndex}`);
                values.push(filters.instructorId);
                paramIndex++;
            }

            if (filters.conductorId) {
                whereConditions.push(`conductor_id = $${paramIndex}`);
                values.push(filters.conductorId);
                paramIndex++;
            }

            if (filters.status) {
                whereConditions.push(`status = $${paramIndex}`);
                values.push(filters.status);
                paramIndex++;
            }

            if (filters.minScore !== undefined) {
                whereConditions.push(`score >= $${paramIndex}`);
                values.push(filters.minScore);
                paramIndex++;
            }

            if (filters.maxScore !== undefined) {
                whereConditions.push(`score <= $${paramIndex}`);
                values.push(filters.maxScore);
                paramIndex++;
            }

            if (filters.startDate) {
                whereConditions.push(`session_date >= $${paramIndex}`);
                values.push(filters.startDate);
                paramIndex++;
            }

            if (filters.endDate) {
                whereConditions.push(`session_date <= $${paramIndex}`);
                values.push(filters.endDate);
                paramIndex++;
            }

            const whereClause = whereConditions.join(' AND ');

            // Query de conteo
            const countQuery = `SELECT COUNT(*) FROM evaluations WHERE ${whereClause}`;
            const countResult = await client.query(countQuery, values);
            const total = parseInt(countResult.rows[0].count, 10);

            // Query de datos
            const dataQuery = `
                SELECT * FROM evaluations
                WHERE ${whereClause}
                ORDER BY created_at DESC
                LIMIT $${paramIndex} OFFSET $${paramIndex + 1}
            `;
            const dataValues = [...values, limit, offset];
            const dataResult = await client.query(dataQuery, dataValues);

            const evaluations = dataResult.rows.map(row => this.mapToEvaluation(row));

            logger.info('✅ Evaluaciones listadas', { count: evaluations.length, total });
            return { evaluations, total };
        } catch (error) {
            logger.error('❌ Error listando evaluaciones:', error);
            throw error;
        } finally {
            client.release();
        }
    }

    /**
     * Actualizar evaluación
     */
    async updateEvaluation(
        id: string,
        organizationId: string,
        params: UpdateEvaluationParams
    ): Promise<Evaluation> {
        const client = await this.pool.connect();
        try {
            logger.info('🔄 Actualizando evaluación', { id });

            const updates: string[] = [];
            const values: unknown[] = [];
            let paramIndex = 1;

            if (params.score !== undefined) {
                updates.push(`score = $${paramIndex}`);
                values.push(params.score);
                paramIndex++;
            }

            if (params.status) {
                updates.push(`status = $${paramIndex}`);
                values.push(params.status);
                paramIndex++;
            }

            if (params.notes !== undefined) {
                updates.push(`notes = $${paramIndex}`);
                values.push(params.notes);
                paramIndex++;
            }

            if (params.rating !== undefined) {
                updates.push(`rating = $${paramIndex}`);
                values.push(params.rating);
                paramIndex++;
            }

            if (params.strongPoints) {
                updates.push(`strong_points = $${paramIndex}`);
                values.push(params.strongPoints);
                paramIndex++;
            }

            if (params.improvementAreas) {
                updates.push(`improvement_areas = $${paramIndex}`);
                values.push(params.improvementAreas);
                paramIndex++;
            }

            if (updates.length === 0) {
                throw new Error('No hay campos para actualizar');
            }

            updates.push('updated_at = NOW()');

            const query = `
                UPDATE evaluations
                SET ${updates.join(', ')}
                WHERE id = $${paramIndex} AND organization_id = $${paramIndex + 1}
                RETURNING *
            `;
            values.push(id, organizationId);

            const result = await client.query(query, values);

            if (result.rows.length === 0) {
                throw new Error('Evaluación no encontrada');
            }

            const evaluation = this.mapToEvaluation(result.rows[0]);
            logger.info('✅ Evaluación actualizada', { id: evaluation.id });
            return evaluation;
        } catch (error) {
            logger.error('❌ Error actualizando evaluación:', error);
            throw error;
        } finally {
            client.release();
        }
    }

    /**
     * Eliminar evaluación
     */
    async deleteEvaluation(id: string, organizationId: string): Promise<void> {
        const client = await this.pool.connect();
        try {
            logger.info('🗑️ Eliminando evaluación', { id });

            const query = `
                DELETE FROM evaluations
                WHERE id = $1 AND organization_id = $2
            `;

            await client.query(query, [id, organizationId]);

            logger.info('✅ Evaluación eliminada exitosamente', { id });
        } catch (error) {
            logger.error('❌ Error eliminando evaluación:', error);
            throw error;
        } finally {
            client.release();
        }
    }

    /**
     * Obtener progreso de un conductor
     */
    async getConductorProgress(conductorId: string, organizationId: string): Promise<any> {
        const client = await this.pool.connect();
        try {
            const query = `
                SELECT 
                    COUNT(*) as total_evaluations,
                    AVG(score) as average_score,
                    MAX(score) as best_score,
                    MIN(score) as worst_score,
                    COUNT(CASE WHEN status = 'aprobado' THEN 1 END) as approved,
                    COUNT(CASE WHEN status = 'suspendido' THEN 1 END) as failed,
                    COUNT(CASE WHEN status = 'mejorable' THEN 1 END) as improvable
                FROM evaluations
                WHERE conductor_id = $1 AND organization_id = $2
            `;

            const result = await client.query(query, [conductorId, organizationId]);
            const stats = result.rows[0];

            // Calcular tendencia (últimas 5 vs anteriores)
            const recentQuery = `
                SELECT score FROM evaluations
                WHERE conductor_id = $1 AND organization_id = $2
                ORDER BY created_at DESC
                LIMIT 5
            `;
            const recentResult = await client.query(recentQuery, [conductorId, organizationId]);
            const recentScores = recentResult.rows.map(r => r.score);
            const recentAvg = recentScores.length > 0
                ? recentScores.reduce((a, b) => a + b, 0) / recentScores.length
                : 0;

            const previousQuery = `
                SELECT score FROM evaluations
                WHERE conductor_id = $1 AND organization_id = $2
                ORDER BY created_at DESC
                OFFSET 5 LIMIT 5
            `;
            const previousResult = await client.query(previousQuery, [conductorId, organizationId]);
            const previousScores = previousResult.rows.map(r => r.score);
            const previousAvg = previousScores.length > 0
                ? previousScores.reduce((a, b) => a + b, 0) / previousScores.length
                : 0;

            const trend = previousAvg > 0 ? ((recentAvg - previousAvg) / previousAvg) * 100 : 0;

            return {
                totalEvaluations: parseInt(stats.total_evaluations, 10),
                averageScore: parseFloat(stats.average_score) || 0,
                bestScore: parseInt(stats.best_score, 10) || 0,
                worstScore: parseInt(stats.worst_score, 10) || 0,
                approved: parseInt(stats.approved, 10),
                failed: parseInt(stats.failed, 10),
                improvable: parseInt(stats.improvable, 10),
                trend: parseFloat(trend.toFixed(2))
            };
        } catch (error) {
            logger.error('❌ Error obteniendo progreso del conductor:', error);
            throw error;
        } finally {
            client.release();
        }
    }

    /**
     * Obtener estadísticas generales
     */
    async getStatistics(organizationId: string): Promise<any> {
        const client = await this.pool.connect();
        try {
            const query = `
                SELECT 
                    COUNT(*) as total_evaluations,
                    AVG(score) as average_score,
                    COUNT(CASE WHEN status = 'aprobado' THEN 1 END) as approved_count,
                    COUNT(CASE WHEN status = 'suspendido' THEN 1 END) as failed_count,
                    COUNT(CASE WHEN status = 'mejorable' THEN 1 END) as improvable_count,
                    COUNT(DISTINCT instructor_id) as total_instructors,
                    COUNT(DISTINCT conductor_id) as total_conductores
                FROM evaluations
                WHERE organization_id = $1
            `;

            const result = await client.query(query, [organizationId]);
            const stats = result.rows[0];

            return {
                totalEvaluations: parseInt(stats.total_evaluations, 10),
                averageScore: parseFloat(stats.average_score) || 0,
                approvedCount: parseInt(stats.approved_count, 10),
                failedCount: parseInt(stats.failed_count, 10),
                improvableCount: parseInt(stats.improvable_count, 10),
                totalInstructors: parseInt(stats.total_instructors, 10),
                totalConductores: parseInt(stats.total_conductores, 10)
            };
        } catch (error) {
            logger.error('❌ Error obteniendo estadísticas:', error);
            throw error;
        } finally {
            client.release();
        }
    }
}
