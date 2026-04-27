import { apiService } from '../services/api';
import {
    AdminApiResponse,
    AdminFilters,
    AdminSettings,
    AdminStats,
    ApiKeyDTO,
    AuditLogDTO,
    FeatureFlag,
    OrganizationDTO,
    SecurityEventDTO,
    SecuritySettings,
    UserDTO
} from '../types/admin';
import { logger } from '../utils/logger';

export class AdminAPI {
    // Gestión de usuarios (backend: /api/users)
    static async getUsers(filters: AdminFilters = {}): Promise<UserDTO[]> {
        try {
            const response = await apiService.get<AdminApiResponse<UserDTO[]>>(
                '/api/users',
                { params: filters }
            );

            if (!response?.success) {
                throw new Error(response?.error || 'Error obteniendo usuarios');
            }

            const data = response.data as UserDTO[] | { users?: UserDTO[] } | undefined;
            if (Array.isArray(data)) return data;
            if (data && typeof data === 'object' && Array.isArray(data.users)) {
                return data.users;
            }
            return [];
        } catch (error) {
            logger.error('Error obteniendo usuarios', { error, filters });
            throw error;
        }
    }

    static async getUser(userId: string): Promise<UserDTO> {
        try {
            const response = await apiService.get<AdminApiResponse<UserDTO>>(
                `/api/users/${userId}`
            );

            if (!response?.success) {
                throw new Error(response?.error || 'Error obteniendo usuario');
            }

            if (!response.data) {
                throw new Error('Usuario no encontrado');
            }

            return response.data as unknown as UserDTO;
        } catch (error) {
            logger.error('Error obteniendo usuario', { error, userId });
            throw error;
        }
    }

    static async createUser(userData: Partial<UserDTO>): Promise<UserDTO> {
        try {
            const response = await apiService.post<AdminApiResponse<UserDTO>>(
                '/api/users',
                userData
            );

            if (!response?.success) {
                throw new Error(response?.error || 'Error creando usuario');
            }

            if (!response.data) {
                throw new Error('Error al crear el usuario');
            }

            return response.data as unknown as UserDTO;
        } catch (error) {
            logger.error('Error creando usuario', { error, userData });
            throw error;
        }
    }

    static async updateUser(userId: string, userData: Partial<UserDTO>): Promise<UserDTO> {
        try {
            const response = await apiService.put<AdminApiResponse<UserDTO>>(
                `/api/users/${userId}`,
                userData
            );

            if (!response?.success) {
                throw new Error(response?.error || 'Error actualizando usuario');
            }

            if (!response.data) {
                throw new Error('Error al actualizar el usuario');
            }

            return response.data as unknown as UserDTO;
        } catch (error) {
            logger.error('Error actualizando usuario', { error, userId, userData });
            throw error;
        }
    }

    static async deleteUser(userId: string): Promise<void> {
        try {
            const response = await apiService.delete<AdminApiResponse<void>>(
                `/api/users/${userId}`
            );

            if (!response?.success) {
                throw new Error(response?.error || 'Error eliminando usuario');
            }
        } catch (error) {
            logger.error('Error eliminando usuario', { error, userId });
            throw error;
        }
    }

    // Gestión de vehículos (backend: /api/dashboard/vehicles)
    static async getVehicles(): Promise<Record<string, unknown>[]> {
        try {
            const response = await apiService.get<AdminApiResponse<Record<string, unknown>[]>>(
                '/api/dashboard/vehicles'
            );
            if (!response?.success) throw new Error(response?.error || 'Error obteniendo vehículos');
            return (Array.isArray(response.data) ? response.data : []) as Record<string, unknown>[];
        } catch (error) {
            logger.error('Error obteniendo vehículos', { error });
            return [];
        }
    }

    static async deleteVehicle(vehicleId: string): Promise<void> {
        try {
            const response = await apiService.delete<AdminApiResponse<void>>(
                `/api/vehicles/${vehicleId}`
            );
            if (!response?.success) {
                throw new Error(response?.error || 'Error eliminando vehículo');
            }
        } catch (error) {
            logger.error('Error eliminando vehículo', { error, vehicleId });
            throw error;
        }
    }

    // v15 T9-01: UnifiedAdmin.handleSaveVehicle llamaba a updateUser, escribiendo en User
    // cuando el admin creía estar editando un Vehicle. Bug silencioso en feature nueva.
    static async updateVehicle(vehicleId: string, vehicleData: Record<string, unknown>): Promise<Record<string, unknown>> {
        try {
            const response = await apiService.put<AdminApiResponse<Record<string, unknown>>>(
                `/api/vehicles/${vehicleId}`,
                vehicleData
            );
            if (!response?.success) {
                throw new Error(response?.error || 'Error actualizando vehículo');
            }
            if (!response.data) {
                throw new Error('Error al actualizar el vehículo');
            }
            return response.data as Record<string, unknown>;
        } catch (error) {
            logger.error('Error actualizando vehículo', { error, vehicleId });
            throw error;
        }
    }

    // Gestión de organizaciones (backend: /api/organizations)
    static async getOrganizations(): Promise<OrganizationDTO[]> {
        try {
            const response = await apiService.get<AdminApiResponse<OrganizationDTO[]>>(
                '/api/organizations'
            );

            if (!response?.success) {
                throw new Error(response?.error || 'Error obteniendo organizaciones');
            }

            return (response.data ?? []) as unknown as OrganizationDTO[];
        } catch (error) {
            logger.error('Error obteniendo organizaciones', { error });
            throw error;
        }
    }

    static async getOrganization(orgId: string): Promise<OrganizationDTO> {
        try {
            const response = await apiService.get<AdminApiResponse<OrganizationDTO>>(
                `/api/organizations/${orgId}`
            );

            if (!response?.success) {
                throw new Error(response?.error || 'Error obteniendo organización');
            }

            if (!response.data) {
                throw new Error('Organización no encontrada');
            }

            return response.data as unknown as OrganizationDTO;
        } catch (error) {
            logger.error('Error obteniendo organización', { error, orgId });
            throw error;
        }
    }

    static async updateOrganization(orgId: string, orgData: Partial<OrganizationDTO>): Promise<OrganizationDTO> {
        try {
            const response = await apiService.put<AdminApiResponse<OrganizationDTO>>(
                `/api/organizations/${orgId}`,
                orgData
            );

            if (!response?.success) {
                throw new Error(response?.error || 'Error actualizando organización');
            }

            if (!response.data) {
                throw new Error('Error al actualizar la organización');
            }

            return response.data as unknown as OrganizationDTO;
        } catch (error) {
            logger.error('Error actualizando organización', { error, orgId, orgData });
            throw error;
        }
    }

    /** MANAGER y ADMIN: actualizar viewMode/anonymize de la propia organización */
    static async updateMyOrganizationSettings(orgData: { viewMode?: string; anonymize?: boolean }): Promise<OrganizationDTO> {
        try {
            const response = await apiService.put<AdminApiResponse<OrganizationDTO>>(
                '/api/auth/me/organization-settings',
                orgData
            );

            if (!response?.success) {
                throw new Error(response?.error || 'Error actualizando configuración');
            }

            if (!response.data) {
                throw new Error('Error al actualizar la configuración');
            }

            return response.data as unknown as OrganizationDTO;
        } catch (error) {
            logger.error('Error actualizando configuración de organización', { error, orgData });
            throw error;
        }
    }

    // v15 T9-04 / RISK-15: los 5 grupos de stubs siguientes están catalogados como deuda
    // técnica declarada. Los backends no existen. Marcados @deprecated para que cualquier
    // consumo futuro encienda warning en IDE/linter. No borrar sin reemplazo — ver Risk
    // Register RISK-15 condiciones de cierre.

    /** @deprecated v15 T9-04/RISK-15: stub — backend no expone /api/admin/api-keys. */
    static async getApiKeys(_orgId?: string): Promise<ApiKeyDTO[]> {
        return Promise.resolve([]);
    }

    /** @deprecated v15 T9-04/RISK-15: stub — backend no expone /api/admin/api-keys. */
    static async createApiKey(_apiKeyData: Partial<ApiKeyDTO>): Promise<ApiKeyDTO> {
        return Promise.reject(new Error('API Keys no disponible en este entorno'));
    }

    /** @deprecated v15 T9-04/RISK-15: stub — backend no expone /api/admin/api-keys. */
    static async updateApiKey(_apiKeyId: string, _apiKeyData: Partial<ApiKeyDTO>): Promise<ApiKeyDTO> {
        return Promise.reject(new Error('API Keys no disponible en este entorno'));
    }

    /** @deprecated v15 T9-04/RISK-15: stub — backend no expone /api/admin/api-keys. */
    static async revokeApiKey(_apiKeyId: string): Promise<void> {
        return Promise.reject(new Error('API Keys no disponible en este entorno'));
    }

    /** @deprecated v15 T9-04/RISK-15: stub — backend no expone /api/admin/feature-flags. */
    static async getFeatureFlags(_orgId?: string): Promise<FeatureFlag[]> {
        return Promise.resolve([]);
    }

    /** @deprecated v15 T9-04/RISK-15: stub — backend no expone /api/admin/feature-flags. */
    static async updateFeatureFlag(_flagId: string, _flagData: Partial<FeatureFlag>): Promise<FeatureFlag> {
        return Promise.reject(new Error('Feature flags no disponible en este entorno'));
    }

    /** @deprecated v15 T9-04/RISK-15: stub — backend no expone /api/admin/security/*. */
    static async getSecuritySettings(): Promise<SecuritySettings> {
        return Promise.resolve({} as SecuritySettings);
    }

    /** @deprecated v15 T9-04/RISK-15: stub — backend no expone /api/admin/security/*. */
    static async updateSecuritySettings(_settings: SecuritySettings): Promise<SecuritySettings> {
        return Promise.reject(new Error('Configuración de seguridad no disponible en este entorno'));
    }

    /** @deprecated v15 T9-04/RISK-15: stub — backend no expone /api/admin/security/events. */
    static async getSecurityEvents(_filters: Record<string, unknown> = {}): Promise<SecurityEventDTO[]> {
        return Promise.resolve([]);
    }

    /** @deprecated v15 T9-04/RISK-15: stub — backend no expone /api/admin/security/events. */
    static async resolveSecurityEvent(_eventId: string, _resolution: string): Promise<SecurityEventDTO> {
        return Promise.reject(new Error('Eventos de seguridad no disponible en este entorno'));
    }

    /** @deprecated v15 T9-04/RISK-15: stub — backend no expone /api/admin/audit-logs (ver auditLog vía /api/admin/operations). */
    static async getAuditLogs(_filters: Record<string, unknown> = {}): Promise<AuditLogDTO[]> {
        return Promise.resolve([]);
    }

    // Estadísticas de administración (v15 T9-03).
    // ANTES: devolvía zeros hardcoded y UnifiedAdmin los interpretaba como systemHealth GOOD.
    // AHORA: rechaza explícitamente — el backend no expone /api/admin/stats todavía.
    // El caller (UnifiedAdmin) cae al fallback de conteos reales y systemHealth 'unknown'.
    static async getAdminStats(): Promise<AdminStats> {
        return Promise.reject(
            new Error('getAdminStats not implemented — backend does not expose /api/admin/stats yet')
        );
    }

    /** @deprecated v15 T9-04/RISK-15: stub — backend no expone /api/admin/settings. */
    static async getAdminSettings(): Promise<AdminSettings> {
        return Promise.resolve({} as AdminSettings);
    }

    /** @deprecated v15 T9-04/RISK-15: stub — backend no expone /api/admin/settings. */
    static async updateAdminSettings(_settings: AdminSettings): Promise<AdminSettings> {
        return Promise.reject(new Error('Configuración de administración no disponible en este entorno'));
    }

    // Suscribirse a eventos en tiempo real
    static subscribeToAdminEvents(_callback: (event: unknown) => void): () => void {
        // TODO: Implementar WebSocket para eventos en tiempo real
        logger.info('Suscribiéndose a eventos de administración');

        // Por ahora, retornar función de cleanup vacía
        return () => {
            logger.info('Desuscribiéndose de eventos de administración');
        };
    }

    // Panel de Operaciones (ADMIN only)
    static async getOrganizationsList(): Promise<OrganizationDTO[]> {
        try {
            const response = await apiService.get<AdminApiResponse<OrganizationDTO[]>>(
                '/api/admin/organizations'
            );
            if (!response?.success) throw new Error(response?.error || 'Error');
            return (response.data ?? []) as unknown as OrganizationDTO[];
        } catch (error) {
            logger.error('Error obteniendo organizaciones', { error });
            throw error;
        }
    }

    static async getOperations(orgId: string, days = 7): Promise<unknown> {
        try {
            const response = await apiService.get(
                `/api/admin/operations/${orgId}`,
                { params: { days } }
            );
            if (!response?.success) throw new Error(response?.error || 'Error');
            return response.data;
        } catch (error) {
            logger.error('Error obteniendo operaciones', { error, orgId });
            throw error;
        }
    }

    static async getAuditLog(orgId: string, limit = 100, offset = 0, type?: string): Promise<{ logs: unknown[]; total: number }> {
        try {
            const response = await apiService.get(
                `/api/admin/audit-log/${orgId}`,
                { params: { limit, offset, type } }
            );
            if (!response?.success) throw new Error(response?.error || 'Error');
            return response.data as { logs: unknown[]; total: number };
        } catch (error) {
            logger.error('Error obtaining audit log', { error, orgId });
            throw error;
        }
    }

    static async getDeletePreview(orgId: string): Promise<unknown> {
        try {
            const response = await apiService.get(
                `/api/admin/operations/${orgId}/delete-preview`
            );
            if (!response?.success) throw new Error(response?.error || 'Error obteniendo preview');
            return response.data;
        } catch (error) {
            logger.error('Error obteniendo delete preview', { error, orgId });
            throw error;
        }
    }

    static async deleteAllSessions(orgId: string): Promise<unknown> {
        try {
            const response = await apiService.post(
                `/api/admin/operations/${orgId}/delete-sessions`,
                {},
                { timeout: 600000 }
            );
            if (!response?.success) throw new Error(response?.error || 'Error eliminando sesiones');
            return response.data;
        } catch (error) {
            logger.error('Error eliminando sesiones', { error, orgId });
            throw error;
        }
    }
}
