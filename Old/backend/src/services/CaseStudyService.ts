/**
 * CaseStudyService - Servicio para gestionar Casos de Estudio
 * 
 * Permite crear, leer, actualizar y eliminar casos de estudio para formación.
 * Un caso de estudio es una sesión o tramo guardado con anotaciones y categorización.
 * 
 * @version 1.0
 * @date 2026-01-13
 */

import { Pool } from 'pg';
import { logger } from '../utils/logger';

interface CaseStudy {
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
    sessionDate?: Date;
    thumbnailUrl?: string;
    isFavorite: boolean;
    correctAnswers?: {
        criticalEvents: string[];
        mainIssues: string[];
    } | null;
    createdBy?: string;
    organizationId: string;
    createdAt: Date;
    updatedAt: Date;
}

interface CreateCaseStudyParams {
    title: string;
    description?: string;
    type: 'buena-practica' | 'error-comun' | 'caso-critico';
    tags?: string[];
    score?: number;
    sessionId?: string;
    vehicleId: string;
    vehicleName?: string;
    eventCount?: number;
    duration?: number;
    distance?: number;
    avgSpeed?: number;
    maxSpeed?: number;
    rotativoTime?: number;
    sessionDate?: Date;
    thumbnailUrl?: string;
    isFavorite?: boolean;
    correctAnswers?: {
        criticalEvents: string[];
        mainIssues: string[];
    } | null;
    createdBy?: string;
    organizationId: string;
}

interface UpdateCaseStudyParams {
    title?: string;
    description?: string;
    type?: 'buena-practica' | 'error-comun' | 'caso-critico';
    tags?: string[];
    score?: number;
    isFavorite?: boolean;
    correctAnswers?: {
        criticalEvents: string[];
        mainIssues: string[];
    } | null;
}

interface CaseStudyFilters {
    organizationId: string;
    type?: string;
    tags?: string[];
    vehicleId?: string;
    isFavorite?: boolean;
    minScore?: number;
    maxScore?: number;
    searchQuery?: string;
    limit?: number;
    offset?: number;
}

export class CaseStudyService {
    private pool: Pool;

    constructor(pool: Pool) {
        this.pool = pool;
    }

    /**
     * Crear un nuevo caso de estudio
     */
    async createCaseStudy(params: CreateCaseStudyParams): Promise<CaseStudy> {
        const client = await this.pool.connect();
        try {
            const query = `
                INSERT INTO case_studies (
                    title, description, type, tags, score,
                    session_id, vehicle_id, vehicle_name,
                    event_count, duration, distance, avg_speed, max_speed, rotativo_time,
                    session_date, thumbnail_url, is_favorite, correct_answers,
                    created_by, organization_id
                ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, $18, $19, $20)
                RETURNING *
            `;

            const values = [
                params.title,
                params.description || null,
                params.type,
                params.tags || [],
                params.score || null,
                params.sessionId || null,
                params.vehicleId,
                params.vehicleName || null,
                params.eventCount || 0,
                params.duration || null,
                params.distance || null,
                params.avgSpeed || null,
                params.maxSpeed || null,
                params.rotativoTime || null,
                params.sessionDate || null,
                params.thumbnailUrl || null,
                params.isFavorite || false,
                params.correctAnswers ? JSON.stringify(params.correctAnswers) : null,
                params.createdBy || null,
                params.organizationId
            ];

            const result = await client.query(query, values);

            logger.info('✅ Caso de estudio creado:', {
                id: result.rows[0].id,
                title: params.title,
                type: params.type,
                organizationId: params.organizationId
            });

            return this.mapRowToCaseStudy(result.rows[0]);
        } catch (error) {
            logger.error('❌ Error creando caso de estudio:', error);
            throw error;
        } finally {
            client.release();
        }
    }

    /**
     * Obtener caso de estudio por ID
     */
    async getCaseStudyById(id: string, organizationId: string): Promise<CaseStudy | null> {
        const client = await this.pool.connect();
        try {
            const query = `
                SELECT * FROM case_studies
                WHERE id = $1 AND organization_id = $2
            `;

            const result = await client.query(query, [id, organizationId]);

            if (result.rows.length === 0) {
                return null;
            }

            return this.mapRowToCaseStudy(result.rows[0]);
        } catch (error) {
            logger.error('❌ Error obteniendo caso de estudio:', error);
            throw error;
        } finally {
            client.release();
        }
    }

    /**
     * Listar casos de estudio con filtros
     */
    async listCaseStudies(filters: CaseStudyFilters): Promise<{ cases: CaseStudy[]; total: number }> {
        const client = await this.pool.connect();
        try {
            // Validar que organizationId existe
            if (!filters.organizationId) {
                throw new Error('Organization ID es requerido');
            }

            const whereClauses: string[] = ['organization_id = $1'];
            const values: unknown[] = [filters.organizationId];
            let paramIndex = 2;

            // Filtro por tipo
            if (filters.type) {
                whereClauses.push(`type = $${paramIndex}`);
                values.push(filters.type);
                paramIndex++;
            }

            // Filtro por vehículo
            if (filters.vehicleId) {
                whereClauses.push(`vehicle_id = $${paramIndex}`);
                values.push(filters.vehicleId);
                paramIndex++;
            }

            // Filtro por favoritos
            if (filters.isFavorite !== undefined) {
                whereClauses.push(`is_favorite = $${paramIndex}`);
                values.push(filters.isFavorite);
                paramIndex++;
            }

            // Filtro por score mínimo
            if (filters.minScore !== undefined) {
                whereClauses.push(`score >= $${paramIndex}`);
                values.push(filters.minScore);
                paramIndex++;
            }

            // Filtro por score máximo
            if (filters.maxScore !== undefined) {
                whereClauses.push(`score <= $${paramIndex}`);
                values.push(filters.maxScore);
                paramIndex++;
            }

            // Filtro por tags (AND - debe tener todos los tags)
            if (filters.tags && filters.tags.length > 0) {
                whereClauses.push(`tags @> $${paramIndex}::text[]`);
                values.push(filters.tags);
                paramIndex++;
            }

            // Búsqueda de texto
            if (filters.searchQuery) {
                whereClauses.push(`(
                    title ILIKE $${paramIndex} OR 
                    description ILIKE $${paramIndex} OR 
                    vehicle_name ILIKE $${paramIndex} OR
                    $${paramIndex + 1} = ANY(tags)
                )`);
                values.push(`%${filters.searchQuery}%`, filters.searchQuery);
                paramIndex += 2;
            }

            const whereClause = whereClauses.join(' AND ');

            // Query para obtener el total
            const countQuery = `
                SELECT COUNT(*) as total
                FROM case_studies
                WHERE ${whereClause}
            `;

            const countResult = await client.query(countQuery, values);
            const total = parseInt(countResult.rows[0].total, 10);

            // Query para obtener los casos
            const limit = filters.limit || 20;
            const offset = filters.offset || 0;

            const casesQuery = `
                SELECT *
                FROM case_studies
                WHERE ${whereClause}
                ORDER BY created_at DESC
                LIMIT $${paramIndex} OFFSET $${paramIndex + 1}
            `;

            const casesResult = await client.query(casesQuery, [...values, limit, offset]);

            const cases = casesResult.rows.map(row => {
                try {
                    return this.mapRowToCaseStudy(row);
                } catch (mapError) {
                    logger.error('❌ Error mapeando fila de caso de estudio:', {
                        error: mapError,
                        row: row
                    });
                    // Continuar con otras filas aunque una falle
                    return null;
                }
            }).filter(c => c !== null) as CaseStudy[];

            logger.info('📊 Casos de estudio listados:', {
                total,
                returned: cases.length,
                filters
            });

            return { cases, total };
        } catch (error: unknown) {
            logger.error('❌ Error listando casos de estudio:', {
                error: error instanceof Error ? error.message : String(error),
                stack: error instanceof Error ? error.stack : undefined,
                filters
            });
            // Verificar si es un error de tabla no existe
            if (error instanceof Error && error.message.includes('does not exist')) {
                throw new Error('La tabla case_studies no existe. Por favor, ejecuta las migraciones de base de datos.');
            }
            throw error;
        } finally {
            client.release();
        }
    }

    /**
     * Actualizar caso de estudio
     */
    async updateCaseStudy(id: string, organizationId: string, updates: UpdateCaseStudyParams): Promise<CaseStudy> {
        const client = await this.pool.connect();
        try {
            const setClauses: string[] = [];
            const values: unknown[] = [];
            let paramIndex = 1;

            if (updates.title !== undefined) {
                setClauses.push(`title = $${paramIndex}`);
                values.push(updates.title);
                paramIndex++;
            }

            if (updates.description !== undefined) {
                setClauses.push(`description = $${paramIndex}`);
                values.push(updates.description);
                paramIndex++;
            }

            if (updates.type !== undefined) {
                setClauses.push(`type = $${paramIndex}`);
                values.push(updates.type);
                paramIndex++;
            }

            if (updates.tags !== undefined) {
                setClauses.push(`tags = $${paramIndex}`);
                values.push(updates.tags);
                paramIndex++;
            }

            if (updates.score !== undefined) {
                setClauses.push(`score = $${paramIndex}`);
                values.push(updates.score);
                paramIndex++;
            }

            if (updates.isFavorite !== undefined) {
                setClauses.push(`is_favorite = $${paramIndex}`);
                values.push(updates.isFavorite);
                paramIndex++;
            }

            if (updates.correctAnswers !== undefined) {
                setClauses.push(`correct_answers = $${paramIndex}`);
                values.push(updates.correctAnswers ? JSON.stringify(updates.correctAnswers) : null);
                paramIndex++;
            }

            if (setClauses.length === 0) {
                throw new Error('No se proporcionaron campos para actualizar');
            }

            const query = `
                UPDATE case_studies
                SET ${setClauses.join(', ')}
                WHERE id = $${paramIndex} AND organization_id = $${paramIndex + 1}
                RETURNING *
            `;

            values.push(id, organizationId);

            const result = await client.query(query, values);

            if (result.rows.length === 0) {
                throw new Error('Caso de estudio no encontrado');
            }

            logger.info('✅ Caso de estudio actualizado:', { id, updates });

            return this.mapRowToCaseStudy(result.rows[0]);
        } catch (error) {
            logger.error('❌ Error actualizando caso de estudio:', error);
            throw error;
        } finally {
            client.release();
        }
    }

    /**
     * Eliminar caso de estudio
     */
    async deleteCaseStudy(id: string, organizationId: string): Promise<void> {
        const client = await this.pool.connect();
        try {
            const query = `
                DELETE FROM case_studies
                WHERE id = $1 AND organization_id = $2
                RETURNING id
            `;

            const result = await client.query(query, [id, organizationId]);

            if (result.rows.length === 0) {
                throw new Error('Caso de estudio no encontrado');
            }

            logger.info('✅ Caso de estudio eliminado:', { id, organizationId });
        } catch (error) {
            logger.error('❌ Error eliminando caso de estudio:', error);
            throw error;
        } finally {
            client.release();
        }
    }

    /**
     * Toggle favorito
     */
    async toggleFavorite(id: string, organizationId: string): Promise<CaseStudy> {
        const client = await this.pool.connect();
        try {
            const query = `
                UPDATE case_studies
                SET is_favorite = NOT is_favorite
                WHERE id = $1 AND organization_id = $2
                RETURNING *
            `;

            const result = await client.query(query, [id, organizationId]);

            if (result.rows.length === 0) {
                throw new Error('Caso de estudio no encontrado');
            }

            logger.info('✅ Favorito toggleado:', {
                id,
                isFavorite: result.rows[0].is_favorite
            });

            return this.mapRowToCaseStudy(result.rows[0]);
        } catch (error) {
            logger.error('❌ Error toggleando favorito:', error);
            throw error;
        } finally {
            client.release();
        }
    }

    /**
     * Obtener estadísticas de casos de estudio
     */
    async getStatistics(organizationId: string): Promise<{ total: number; buenaPractica: number; errorComun: number; casoCritico: number; favorites: number }> {
        const client = await this.pool.connect();
        try {
            const query = `
                SELECT
                    COUNT(*) as total,
                    COUNT(*) FILTER (WHERE type = 'buena-practica') as buena_practica,
                    COUNT(*) FILTER (WHERE type = 'error-comun') as error_comun,
                    COUNT(*) FILTER (WHERE type = 'caso-critico') as caso_critico,
                    COUNT(*) FILTER (WHERE is_favorite = true) as favorites
                FROM case_studies
                WHERE organization_id = $1
            `;

            const result = await client.query(query, [organizationId]);

            return {
                total: parseInt(result.rows[0].total, 10),
                buenaPractica: parseInt(result.rows[0].buena_practica, 10),
                errorComun: parseInt(result.rows[0].error_comun, 10),
                casoCritico: parseInt(result.rows[0].caso_critico, 10),
                favorites: parseInt(result.rows[0].favorites, 10)
            };
        } catch (error) {
            logger.error('❌ Error obteniendo estadísticas:', error);
            throw error;
        } finally {
            client.release();
        }
    }

    /**
     * Mapear fila de base de datos a objeto CaseStudy
     */
    private mapRowToCaseStudy(row: Record<string, unknown>): CaseStudy {
        // correct_answers es JSONB, ya viene parseado como objeto, no necesita JSON.parse()
        let correctAnswers: { criticalEvents: string[]; mainIssues: string[] } | null = null;
        if (row.correct_answers) {
            // Si es string, parsearlo; si ya es objeto, usarlo directamente
            if (typeof row.correct_answers === 'string') {
                try {
                    correctAnswers = JSON.parse(row.correct_answers);
                } catch (e) {
                    logger.warn('⚠️ Error parseando correct_answers:', e);
                    correctAnswers = null;
                }
            } else {
                // Ya es un objeto (JSONB)
                correctAnswers = row.correct_answers as { criticalEvents: string[]; mainIssues: string[] };
            }
        }

        return {
            id: row.id as string,
            title: row.title as string,
            description: row.description as string,
            type: row.type as 'buena-practica' | 'error-comun' | 'caso-critico',
            tags: (row.tags as string[]) || [],
            score: row.score as number,
            sessionId: row.session_id as string,
            vehicleId: row.vehicle_id as string,
            vehicleName: row.vehicle_name as string,
            eventCount: (row.event_count as number) || 0,
            duration: row.duration as number,
            distance: row.distance ? parseFloat(row.distance as string) : undefined,
            avgSpeed: row.avg_speed ? parseFloat(row.avg_speed as string) : undefined,
            maxSpeed: row.max_speed ? parseFloat(row.max_speed as string) : undefined,
            rotativoTime: row.rotativo_time as number,
            sessionDate: row.session_date as Date,
            thumbnailUrl: row.thumbnail_url as string,
            isFavorite: (row.is_favorite as boolean) || false,
            correctAnswers: correctAnswers,
            createdBy: row.created_by as string,
            organizationId: row.organization_id as string,
            createdAt: row.created_at as Date,
            updatedAt: row.updated_at as Date
        };
    }
}
