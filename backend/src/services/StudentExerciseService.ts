/**
 * StudentExerciseService - Servicio para gestionar Ejercicios de Estudiantes
 * 
 * Permite a estudiantes hacer ejercicios sobre casos de estudio,
 * identificando eventos críticos y fallos.
 * 
 * @version 1.0
 * @date 2026-01-13
 */

import { Pool } from 'pg';
import { logger } from '../utils/logger';

export interface StudentExercise {
    id: string;
    caseStudyId: string;
    studentId?: string;
    studentName?: string;
    identifiedEvents: string[];
    identifiedIssues: string[];
    status: 'pending' | 'reviewed' | 'graded';
    organizationId: string;
    submittedAt: Date;
    reviewedAt?: Date;
    reviewedBy?: string;
    createdAt: Date;
    updatedAt: Date;
}

export interface CreateStudentExerciseParams {
    caseStudyId: string;
    studentId?: string;
    studentName?: string;
    identifiedEvents: string[];
    identifiedIssues: string[];
    organizationId: string;
}

export interface ReviewExerciseParams {
    score: number;
    status: 'aprobado' | 'mejorable' | 'suspendido';
    notes: string;
    rating?: number;
    strongPoints?: string[];
    improvementAreas?: string[];
    reviewedBy: string;
}

export interface ExerciseFilters {
    organizationId: string;
    caseStudyId?: string;
    studentId?: string;
    status?: 'pending' | 'reviewed' | 'graded';
    limit?: number;
    offset?: number;
}

export class StudentExerciseService {
    private pool: Pool;

    constructor(pool: Pool) {
        this.pool = pool;
    }

    /**
     * Crear un nuevo ejercicio de estudiante
     */
    async createExercise(params: CreateStudentExerciseParams): Promise<StudentExercise> {
        const client = await this.pool.connect();
        try {
            // Verificar que el caso de estudio existe y tiene correct_answers
            const caseStudyCheck = await client.query(
                'SELECT id, correct_answers FROM case_studies WHERE id = $1 AND organization_id = $2',
                [params.caseStudyId, params.organizationId]
            );

            if (caseStudyCheck.rows.length === 0) {
                throw new Error('Caso de estudio no encontrado');
            }

            if (!caseStudyCheck.rows[0].correct_answers) {
                throw new Error('Este caso de estudio no tiene ejercicio configurado');
            }

            const query = `
                INSERT INTO student_exercises (
                    case_study_id, student_id, student_name,
                    identified_events, identified_issues,
                    organization_id, status
                ) VALUES ($1, $2, $3, $4, $5, $6, 'pending')
                RETURNING *
            `;

            const values = [
                params.caseStudyId,
                params.studentId || null,
                params.studentName || null,
                params.identifiedEvents || [],
                params.identifiedIssues || [],
                params.organizationId
            ];

            const result = await client.query(query, values);

            logger.info('✅ Ejercicio de estudiante creado:', {
                id: result.rows[0].id,
                caseStudyId: params.caseStudyId,
                studentName: params.studentName
            });

            return this.mapRowToExercise(result.rows[0]);
        } catch (error) {
            logger.error('❌ Error creando ejercicio de estudiante:', error);
            throw error;
        } finally {
            client.release();
        }
    }

    /**
     * Obtener ejercicio por ID
     */
    async getExerciseById(id: string, organizationId: string): Promise<StudentExercise | null> {
        const client = await this.pool.connect();
        try {
            const query = `
                SELECT * FROM student_exercises
                WHERE id = $1 AND organization_id = $2
            `;

            const result = await client.query(query, [id, organizationId]);

            if (result.rows.length === 0) {
                return null;
            }

            return this.mapRowToExercise(result.rows[0]);
        } catch (error) {
            logger.error('❌ Error obteniendo ejercicio:', error);
            throw error;
        } finally {
            client.release();
        }
    }

    /**
     * Listar ejercicios con filtros
     */
    async listExercises(filters: ExerciseFilters): Promise<{ exercises: StudentExercise[]; total: number }> {
        const client = await this.pool.connect();
        try {
            const whereClauses: string[] = ['organization_id = $1'];
            const values: any[] = [filters.organizationId];
            let paramIndex = 2;

            if (filters.caseStudyId) {
                whereClauses.push(`case_study_id = $${paramIndex}`);
                values.push(filters.caseStudyId);
                paramIndex++;
            }

            if (filters.studentId) {
                whereClauses.push(`student_id = $${paramIndex}`);
                values.push(filters.studentId);
                paramIndex++;
            }

            if (filters.status) {
                whereClauses.push(`status = $${paramIndex}`);
                values.push(filters.status);
                paramIndex++;
            }

            const whereClause = whereClauses.join(' AND ');

            // Query para obtener el total
            const countQuery = `
                SELECT COUNT(*) as total
                FROM student_exercises
                WHERE ${whereClause}
            `;

            const countResult = await client.query(countQuery, values);
            const total = parseInt(countResult.rows[0].total, 10);

            // Query para obtener los ejercicios
            const limit = filters.limit || 20;
            const offset = filters.offset || 0;

            const exercisesQuery = `
                SELECT *
                FROM student_exercises
                WHERE ${whereClause}
                ORDER BY submitted_at DESC
                LIMIT $${paramIndex} OFFSET $${paramIndex + 1}
            `;

            const exercisesResult = await client.query(exercisesQuery, [...values, limit, offset]);

            const exercises = exercisesResult.rows.map(row => this.mapRowToExercise(row));

            return { exercises, total };
        } catch (error) {
            logger.error('❌ Error listando ejercicios:', error);
            throw error;
        } finally {
            client.release();
        }
    }

    /**
     * Obtener ejercicios pendientes de revisión
     */
    async getPendingExercises(organizationId: string): Promise<StudentExercise[]> {
        const client = await this.pool.connect();
        try {
            const query = `
                SELECT e.*, cs.title as case_study_title
                FROM student_exercises e
                JOIN case_studies cs ON e.case_study_id = cs.id
                WHERE e.organization_id = $1 AND e.status = 'pending'
                ORDER BY e.submitted_at ASC
            `;

            const result = await client.query(query, [organizationId]);

            return result.rows.map(row => this.mapRowToExercise(row));
        } catch (error) {
            logger.error('❌ Error obteniendo ejercicios pendientes:', error);
            throw error;
        } finally {
            client.release();
        }
    }

    /**
     * Comparar ejercicio con respuestas correctas
     */
    async compareWithCorrectAnswers(exerciseId: string, organizationId: string): Promise<{
        correctEvents: number;
        totalCorrectEvents: number;
        missedEvents: string[];
        falsePositives: string[];
        identifiedIssues: string[];
        correctIssues?: string[];
    }> {
        const client = await this.pool.connect();
        try {
            // Obtener ejercicio
            const exercise = await this.getExerciseById(exerciseId, organizationId);
            if (!exercise) {
                throw new Error('Ejercicio no encontrado');
            }

            // Obtener caso de estudio con respuestas correctas
            const caseStudyResult = await client.query(
                'SELECT correct_answers FROM case_studies WHERE id = $1 AND organization_id = $2',
                [exercise.caseStudyId, organizationId]
            );

            if (caseStudyResult.rows.length === 0 || !caseStudyResult.rows[0].correct_answers) {
                throw new Error('Caso de estudio no tiene respuestas correctas configuradas');
            }

            const correctAnswers = JSON.parse(caseStudyResult.rows[0].correct_answers);
            const correctEvents = correctAnswers.criticalEvents || [];
            const correctIssues = correctAnswers.mainIssues || [];

            // Comparar eventos
            const identifiedEventsSet = new Set(exercise.identifiedEvents);
            const correctEventsSet = new Set(correctEvents);

            const correctEventsCount = correctEvents.filter((e: string) => identifiedEventsSet.has(e)).length;
            const missedEvents = correctEvents.filter((e: string) => !identifiedEventsSet.has(e));
            const falsePositives = exercise.identifiedEvents.filter((e: string) => !correctEventsSet.has(e));

            return {
                correctEvents: correctEventsCount,
                totalCorrectEvents: correctEvents.length,
                missedEvents,
                falsePositives,
                identifiedIssues: exercise.identifiedIssues,
                correctIssues
            };
        } catch (error) {
            logger.error('❌ Error comparando ejercicio:', error);
            throw error;
        } finally {
            client.release();
        }
    }

    /**
     * Marcar ejercicio como revisado
     */
    async markAsReviewed(exerciseId: string, organizationId: string, reviewedBy: string): Promise<StudentExercise> {
        const client = await this.pool.connect();
        try {
            const query = `
                UPDATE student_exercises
                SET status = 'reviewed', reviewed_at = NOW(), reviewed_by = $1
                WHERE id = $2 AND organization_id = $3
                RETURNING *
            `;

            const result = await client.query(query, [reviewedBy, exerciseId, organizationId]);

            if (result.rows.length === 0) {
                throw new Error('Ejercicio no encontrado');
            }

            logger.info('✅ Ejercicio marcado como revisado:', { exerciseId, reviewedBy });

            return this.mapRowToExercise(result.rows[0]);
        } catch (error) {
            logger.error('❌ Error marcando ejercicio como revisado:', error);
            throw error;
        } finally {
            client.release();
        }
    }

    /**
     * Marcar ejercicio como calificado
     */
    async markAsGraded(exerciseId: string, organizationId: string): Promise<StudentExercise> {
        const client = await this.pool.connect();
        try {
            const query = `
                UPDATE student_exercises
                SET status = 'graded'
                WHERE id = $1 AND organization_id = $2
                RETURNING *
            `;

            const result = await client.query(query, [exerciseId, organizationId]);

            if (result.rows.length === 0) {
                throw new Error('Ejercicio no encontrado');
            }

            logger.info('✅ Ejercicio marcado como calificado:', { exerciseId });

            return this.mapRowToExercise(result.rows[0]);
        } catch (error) {
            logger.error('❌ Error marcando ejercicio como calificado:', error);
            throw error;
        } finally {
            client.release();
        }
    }

    /**
     * Mapear fila de base de datos a objeto StudentExercise
     */
    private mapRowToExercise(row: any): StudentExercise {
        return {
            id: row.id,
            caseStudyId: row.case_study_id,
            studentId: row.student_id,
            studentName: row.student_name,
            identifiedEvents: row.identified_events || [],
            identifiedIssues: row.identified_issues || [],
            status: row.status,
            organizationId: row.organization_id,
            submittedAt: row.submitted_at,
            reviewedAt: row.reviewed_at,
            reviewedBy: row.reviewed_by,
            createdAt: row.created_at,
            updatedAt: row.updated_at
        };
    }
}
