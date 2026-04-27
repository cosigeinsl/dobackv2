/**
 * ConductorService - Servicio para gestionar Conductores
 *
 * Funcionalidades:
 * - CRUD de conductores
 * - Gestión de progreso
 * - Sistema de badges/logros
 * - Estadísticas y reportes
 *
 * @version 1.0
 * @date 2026-01-13
 */

import { Pool } from 'pg';
import { logger } from '../utils/logger';

// ====================================
// INTERFACES
// ====================================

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
    createdAt: Date;
    updatedAt: Date;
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
    firstSessionDate?: Date;
    lastSessionDate?: Date;
    updatedAt: Date;
}

export interface ConductorBadge {
    id: string;
    conductorId: string;
    badgeCode: string;
    badgeName: string;
    badgeDescription?: string;
    badgeIcon?: string;
    badgeCategory?: string;
    earnedAt: Date;
    sessionId?: string;
}

export interface CreateConductorParams {
    name: string;
    email?: string;
    phone?: string;
    dni?: string;
    licenseType?: string;
    licenseNumber?: string;
    licenseExpiry?: Date;
    status?: 'activo' | 'inactivo' | 'graduado' | 'suspendido';
    level?: 'novato' | 'principiante' | 'intermedio' | 'avanzado' | 'experto' | 'master';
    notes?: string;
    photoUrl?: string;
    organizationId: string;
    instructorId?: string;
}

export interface UpdateConductorParams {
    name?: string;
    email?: string;
    phone?: string;
    dni?: string;
    licenseType?: string;
    licenseNumber?: string;
    licenseExpiry?: Date;
    status?: 'activo' | 'inactivo' | 'graduado' | 'suspendido';
    level?: 'novato' | 'principiante' | 'intermedio' | 'avanzado' | 'experto' | 'master';
    notes?: string;
    photoUrl?: string;
    instructorId?: string;
}

export interface ConductorFilters {
    organizationId: string;
    status?: string;
    level?: string;
    instructorId?: string;
    searchQuery?: string;
    limit?: number;
    offset?: number;
}

// ====================================
// BADGES DISPONIBLES
// ====================================

export const AVAILABLE_BADGES = {
    primera_sesion: {
        code: 'primera_sesion',
        name: 'Primera Sesión',
        description: 'Completar la primera sesión de formación',
        icon: '🎯',
        category: 'inicio',
        xpReward: 50
    },
    sin_eventos: {
        code: 'sin_eventos',
        name: 'Conducción Perfecta',
        description: 'Completar una sesión sin ningún evento',
        icon: '⭐',
        category: 'excelencia',
        xpReward: 100
    },
    mejora_10: {
        code: 'mejora_10',
        name: 'En Progreso',
        description: 'Mejorar 10 puntos respecto a la sesión anterior',
        icon: '📈',
        category: 'progreso',
        xpReward: 75
    },
    km_100: {
        code: 'km_100',
        name: 'Centenario',
        description: 'Acumular 100 kilómetros',
        icon: '🚗',
        category: 'distancia',
        xpReward: 150
    },
    km_500: {
        code: 'km_500',
        name: 'Viajero',
        description: 'Acumular 500 kilómetros',
        icon: '🛣️',
        category: 'distancia',
        xpReward: 300
    },
    horas_10: {
        code: 'horas_10',
        name: '10 Horas',
        description: 'Acumular 10 horas de conducción',
        icon: '⏱️',
        category: 'tiempo',
        xpReward: 200
    },
    puntuacion_90: {
        code: 'puntuacion_90',
        name: 'Excelencia',
        description: 'Obtener una puntuación de 90 o más',
        icon: '🏆',
        category: 'puntuacion',
        xpReward: 150
    },
    aprobado_consecutivo_5: {
        code: 'aprobado_consecutivo_5',
        name: 'Constancia',
        description: '5 sesiones aprobadas consecutivas',
        icon: '🔥',
        category: 'consistencia',
        xpReward: 250
    }
};

// ====================================
// SERVICIO
// ====================================

export class ConductorService {
    private pool: Pool;

    constructor(pool: Pool) {
        this.pool = pool;
    }

    // ====================================
    // CRUD CONDUCTORES
    // ====================================

    async createConductor(params: CreateConductorParams): Promise<Conductor> {
        const client = await this.pool.connect();
        try {
            const query = `
                INSERT INTO conductores (
                    name, email, phone, dni,
                    license_type, license_number, license_expiry,
                    status, level, notes, photo_url,
                    organization_id, instructor_id
                ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13)
                RETURNING *
            `;

            const values = [
                params.name,
                params.email || null,
                params.phone || null,
                params.dni || null,
                params.licenseType || null,
                params.licenseNumber || null,
                params.licenseExpiry || null,
                params.status || 'activo',
                params.level || 'novato',
                params.notes || null,
                params.photoUrl || null,
                params.organizationId,
                params.instructorId || null
            ];

            const result = await client.query(query, values);
            const conductor = this.mapRowToConductor(result.rows[0]);

            // Crear registro de progreso inicial
            await this.initializeProgress(conductor.id);

            logger.info('✅ Conductor creado:', { id: conductor.id, name: conductor.name });
            return conductor;
        } catch (error) {
            logger.error('❌ Error creando conductor:', error);
            throw error;
        } finally {
            client.release();
        }
    }

    async getConductorById(id: string, organizationId: string): Promise<Conductor | null> {
        const client = await this.pool.connect();
        try {
            const result = await client.query(
                'SELECT * FROM conductores WHERE id = $1 AND organization_id = $2',
                [id, organizationId]
            );
            return result.rows[0] ? this.mapRowToConductor(result.rows[0]) : null;
        } catch (error) {
            logger.error('❌ Error obteniendo conductor:', error);
            throw error;
        } finally {
            client.release();
        }
    }

    async listConductores(filters: ConductorFilters): Promise<{ conductores: Conductor[]; total: number }> {
        const client = await this.pool.connect();
        try {
            const whereClauses: string[] = ['organization_id = $1'];
            const values: unknown[] = [filters.organizationId];
            let paramIndex = 2;

            if (filters.status) {
                whereClauses.push(`status = $${paramIndex}`);
                values.push(filters.status);
                paramIndex++;
            }

            if (filters.level) {
                whereClauses.push(`level = $${paramIndex}`);
                values.push(filters.level);
                paramIndex++;
            }

            if (filters.instructorId) {
                whereClauses.push(`instructor_id = $${paramIndex}`);
                values.push(filters.instructorId);
                paramIndex++;
            }

            if (filters.searchQuery) {
                whereClauses.push(`(name ILIKE $${paramIndex} OR email ILIKE $${paramIndex} OR dni ILIKE $${paramIndex})`);
                values.push(`%${filters.searchQuery}%`);
                paramIndex++;
            }

            const whereClause = whereClauses.join(' AND ');

            // Count total
            const countResult = await client.query(
                `SELECT COUNT(*) as total FROM conductores WHERE ${whereClause}`,
                values
            );
            const total = parseInt(countResult.rows[0].total, 10);

            // Get conductores
            const limit = filters.limit || 20;
            const offset = filters.offset || 0;

            const result = await client.query(
                `SELECT * FROM conductores WHERE ${whereClause} ORDER BY name ASC LIMIT $${paramIndex} OFFSET $${paramIndex + 1}`,
                [...values, limit, offset]
            );

            const conductores = result.rows.map(row => this.mapRowToConductor(row));

            logger.info('📋 Conductores listados:', { total, returned: conductores.length });
            return { conductores, total };
        } catch (error) {
            logger.error('❌ Error listando conductores:', error);
            throw error;
        } finally {
            client.release();
        }
    }

    async updateConductor(id: string, organizationId: string, updates: UpdateConductorParams): Promise<Conductor> {
        const client = await this.pool.connect();
        try {
            const setClauses: string[] = [];
            const values: unknown[] = [];
            let paramIndex = 1;

            const fields: { [key: string]: string } = {
                name: 'name',
                email: 'email',
                phone: 'phone',
                dni: 'dni',
                licenseType: 'license_type',
                licenseNumber: 'license_number',
                licenseExpiry: 'license_expiry',
                status: 'status',
                level: 'level',
                notes: 'notes',
                photoUrl: 'photo_url',
                instructorId: 'instructor_id'
            };

            const updatesMap = updates as Record<string, unknown>;
            for (const [key, dbField] of Object.entries(fields)) {
                if (updatesMap[key] !== undefined) {
                    setClauses.push(`${dbField} = $${paramIndex}`);
                    values.push(updatesMap[key]);
                    paramIndex++;
                }
            }

            if (setClauses.length === 0) {
                throw new Error('No se proporcionaron campos para actualizar');
            }

            const query = `
                UPDATE conductores
                SET ${setClauses.join(', ')}
                WHERE id = $${paramIndex} AND organization_id = $${paramIndex + 1}
                RETURNING *
            `;

            values.push(id, organizationId);
            const result = await client.query(query, values);

            if (result.rows.length === 0) {
                throw new Error('Conductor no encontrado');
            }

            logger.info('✅ Conductor actualizado:', { id });
            return this.mapRowToConductor(result.rows[0]);
        } catch (error) {
            logger.error('❌ Error actualizando conductor:', error);
            throw error;
        } finally {
            client.release();
        }
    }

    async deleteConductor(id: string, organizationId: string): Promise<void> {
        const client = await this.pool.connect();
        try {
            const result = await client.query(
                'DELETE FROM conductores WHERE id = $1 AND organization_id = $2 RETURNING id',
                [id, organizationId]
            );

            if (result.rows.length === 0) {
                throw new Error('Conductor no encontrado');
            }

            logger.info('✅ Conductor eliminado:', { id });
        } catch (error) {
            logger.error('❌ Error eliminando conductor:', error);
            throw error;
        } finally {
            client.release();
        }
    }

    // ====================================
    // PROGRESO Y BADGES
    // ====================================

    private async initializeProgress(conductorId: string): Promise<void> {
        const client = await this.pool.connect();
        try {
            await client.query(`
                INSERT INTO conductor_progress (conductor_id)
                VALUES ($1)
                ON CONFLICT (conductor_id) DO NOTHING
            `, [conductorId]);
        } catch (error) {
            logger.error('❌ Error inicializando progreso:', error);
        } finally {
            client.release();
        }
    }

    async getConductorProgress(conductorId: string, organizationId?: string): Promise<ConductorProgress | null> {
        const client = await this.pool.connect();
        try {
            const result = organizationId
                ? await client.query(
                    `SELECT cp.* FROM conductor_progress cp
                     JOIN conductores c ON c.id = cp.conductor_id
                     WHERE cp.conductor_id = $1 AND c.organization_id = $2`,
                    [conductorId, organizationId]
                )
                : await client.query(
                    'SELECT * FROM conductor_progress WHERE conductor_id = $1',
                    [conductorId]
                );
            return result.rows[0] ? this.mapRowToProgress(result.rows[0]) : null;
        } catch (error) {
            logger.error('❌ Error obteniendo progreso:', error);
            throw error;
        } finally {
            client.release();
        }
    }

    async updateConductorProgress(conductorId: string, sessionData: {
        duration: number;
        distance: number;
        score?: number;
        approved: boolean;
    }): Promise<ConductorProgress> {
        const client = await this.pool.connect();
        try {
            // Actualizar progreso
            const query = `
                UPDATE conductor_progress SET
                    total_hours = total_hours + $2,
                    total_km = total_km + $3,
                    total_sessions = total_sessions + 1,
                    ${sessionData.score ? 'total_evaluations = total_evaluations + 1,' : ''}
                    ${sessionData.score ? 'last_score = $4,' : ''}
                    approved_sessions = approved_sessions + ${sessionData.approved ? 1 : 0},
                    failed_sessions = failed_sessions + ${sessionData.approved ? 0 : 1},
                    last_session_date = NOW(),
                    first_session_date = COALESCE(first_session_date, NOW())
                WHERE conductor_id = $1
                RETURNING *
            `;

            const values = [
                conductorId,
                sessionData.duration / 3600, // Convertir segundos a horas
                sessionData.distance
            ];
            if (sessionData.score) values.push(sessionData.score);

            const result = await client.query(query, values);

            // Verificar y otorgar badges
            await this.checkAndAwardBadges(conductorId, sessionData as unknown as { eventCount: number; distance: number; duration: number; score?: number });

            logger.info('✅ Progreso actualizado:', { conductorId });
            return this.mapRowToProgress(result.rows[0]);
        } catch (error) {
            logger.error('❌ Error actualizando progreso:', error);
            throw error;
        } finally {
            client.release();
        }
    }

    async getConductorBadges(conductorId: string, organizationId?: string): Promise<ConductorBadge[]> {
        const client = await this.pool.connect();
        try {
            const result = organizationId
                ? await client.query(
                    `SELECT cb.* FROM conductor_badges cb
                     JOIN conductores c ON c.id = cb.conductor_id
                     WHERE cb.conductor_id = $1 AND c.organization_id = $2
                     ORDER BY cb.earned_at DESC`,
                    [conductorId, organizationId]
                )
                : await client.query(
                    'SELECT * FROM conductor_badges WHERE conductor_id = $1 ORDER BY earned_at DESC',
                    [conductorId]
                );
            return result.rows.map(row => this.mapRowToBadge(row));
        } catch (error) {
            logger.error('❌ Error obteniendo badges:', error);
            throw error;
        } finally {
            client.release();
        }
    }

    async awardBadge(conductorId: string, badgeCode: string, sessionId?: string, organizationId?: string): Promise<ConductorBadge | null> {
        const badge = AVAILABLE_BADGES[badgeCode as keyof typeof AVAILABLE_BADGES];
        if (!badge) {
            logger.warn('⚠️ Badge no encontrado:', badgeCode);
            return null;
        }

        const client = await this.pool.connect();
        try {
            if (organizationId) {
                const ownerCheck = await client.query(
                    'SELECT id FROM conductores WHERE id = $1 AND organization_id = $2',
                    [conductorId, organizationId]
                );
                if (ownerCheck.rows.length === 0) {
                    logger.warn('⚠️ Conductor no pertenece a la organización', { conductorId, organizationId });
                    return null;
                }
            }

            const result = await client.query(`
                INSERT INTO conductor_badges (conductor_id, badge_code, badge_name, badge_description, badge_icon, badge_category, session_id)
                VALUES ($1, $2, $3, $4, $5, $6, $7)
                ON CONFLICT (conductor_id, badge_code) DO NOTHING
                RETURNING *
            `, [conductorId, badge.code, badge.name, badge.description, badge.icon, badge.category, sessionId || null]);

            if (result.rows[0]) {
                // Añadir XP
                await client.query(`
                    UPDATE conductor_progress SET xp_points = xp_points + $2 WHERE conductor_id = $1
                `, [conductorId, badge.xpReward]);

                logger.info('🏆 Badge otorgado:', { conductorId, badge: badge.name });
                return this.mapRowToBadge(result.rows[0]);
            }
            return null;
        } catch (error) {
            logger.error('❌ Error otorgando badge:', error);
            throw error;
        } finally {
            client.release();
        }
    }

    private async checkAndAwardBadges(conductorId: string, sessionData: { eventCount: number; distance: number; duration: number; score?: number }): Promise<void> {
        const progress = await this.getConductorProgress(conductorId);
        if (!progress) return;

        // Primera sesión
        if (progress.totalSessions === 1) {
            await this.awardBadge(conductorId, 'primera_sesion');
        }

        // Sin eventos (si eventCount = 0)
        if (sessionData.eventCount === 0) {
            await this.awardBadge(conductorId, 'sin_eventos');
        }

        // Kilómetros
        if (progress.totalKm >= 100 && progress.totalKm - sessionData.distance < 100) {
            await this.awardBadge(conductorId, 'km_100');
        }
        if (progress.totalKm >= 500 && progress.totalKm - sessionData.distance < 500) {
            await this.awardBadge(conductorId, 'km_500');
        }

        // Horas
        if (progress.totalHours >= 10 && progress.totalHours - (sessionData.duration / 3600) < 10) {
            await this.awardBadge(conductorId, 'horas_10');
        }

        // Puntuación alta
        if (sessionData.score && sessionData.score >= 90) {
            await this.awardBadge(conductorId, 'puntuacion_90');
        }
    }

    // ====================================
    // ESTADÍSTICAS
    // ====================================

    async getStatistics(organizationId: string): Promise<{ total: number; activos: number; graduados: number; novatos: number; avanzados: number }> {
        const client = await this.pool.connect();
        try {
            const result = await client.query(`
                SELECT
                    COUNT(*) as total,
                    COUNT(*) FILTER (WHERE status = 'activo') as activos,
                    COUNT(*) FILTER (WHERE status = 'graduado') as graduados,
                    COUNT(*) FILTER (WHERE level = 'novato') as novatos,
                    COUNT(*) FILTER (WHERE level = 'avanzado' OR level = 'experto' OR level = 'master') as avanzados
                FROM conductores
                WHERE organization_id = $1
            `, [organizationId]);

            return {
                total: parseInt(result.rows[0].total),
                activos: parseInt(result.rows[0].activos),
                graduados: parseInt(result.rows[0].graduados),
                novatos: parseInt(result.rows[0].novatos),
                avanzados: parseInt(result.rows[0].avanzados)
            };
        } catch (error) {
            logger.error('❌ Error obteniendo estadísticas:', error);
            throw error;
        } finally {
            client.release();
        }
    }

    // ====================================
    // MAPPERS
    // ====================================

    private mapRowToConductor(row: Record<string, unknown>): Conductor {
        return {
            id: row.id,
            name: row.name,
            email: row.email,
            phone: row.phone,
            dni: row.dni,
            licenseType: row.license_type,
            licenseNumber: row.license_number,
            licenseExpiry: row.license_expiry,
            status: row.status,
            level: row.level,
            notes: row.notes,
            photoUrl: row.photo_url,
            organizationId: row.organization_id,
            instructorId: row.instructor_id,
            createdAt: row.created_at,
            updatedAt: row.updated_at
        } as unknown as Conductor;
    }

    private mapRowToProgress(row: Record<string, unknown>): ConductorProgress {
        return {
            id: row.id,
            conductorId: row.conductor_id,
            totalHours: parseFloat(row.total_hours as string) || 0,
            totalKm: parseFloat(row.total_km as string) || 0,
            totalSessions: row.total_sessions || 0,
            totalEvaluations: row.total_evaluations || 0,
            averageScore: row.average_score ? parseFloat(row.average_score as string) : undefined,
            bestScore: row.best_score,
            worstScore: row.worst_score,
            lastScore: row.last_score,
            approvedSessions: row.approved_sessions || 0,
            failedSessions: row.failed_sessions || 0,
            improvementRate: row.improvement_rate ? parseFloat(row.improvement_rate as string) : undefined,
            xpPoints: row.xp_points || 0,
            badges: row.badges || [],
            firstSessionDate: row.first_session_date,
            lastSessionDate: row.last_session_date,
            updatedAt: row.updated_at
        } as unknown as ConductorProgress;
    }

    private mapRowToBadge(row: Record<string, unknown>): ConductorBadge {
        return {
            id: row.id,
            conductorId: row.conductor_id,
            badgeCode: row.badge_code,
            badgeName: row.badge_name,
            badgeDescription: row.badge_description,
            badgeIcon: row.badge_icon,
            badgeCategory: row.badge_category,
            earnedAt: row.earned_at,
            sessionId: row.session_id
        } as unknown as ConductorBadge;
    }
}
