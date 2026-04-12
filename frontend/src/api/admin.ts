import { apiService } from '../services/api';
import {
    AdminApiResponse,
    AdminFilters,
    AdminSettings,
    AdminStats,
    ApiKeyDTO,
    AuditLogDTO,
    FeatureFlag,
    MissionControlStatus,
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
            if (!response?.success) throw new Error(response?.error || 'Error eliminando vehículo');
        } catch (error) {
            logger.error('Error eliminando vehículo', { error, vehicleId });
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

    static async createOrganization(orgData: Partial<OrganizationDTO>): Promise<OrganizationDTO> {
        try {
            const response = await apiService.post<AdminApiResponse<OrganizationDTO>>(
                '/api/organizations',
                orgData
            );

            if (!response?.success) {
                throw new Error(response?.error || 'Error creando organización');
            }

            if (!response.data) {
                throw new Error('Error al crear la organización');
            }

            return response.data as unknown as OrganizationDTO;
        } catch (error) {
            logger.error('Error creando organización', { error, orgData });
            throw error;
        }
    }

    static async deleteOrganization(orgId: string): Promise<void> {
        try {
            const response = await apiService.delete<AdminApiResponse<void>>(
                `/api/organizations/${orgId}`
            );

            if (!response?.success) {
                throw new Error(response?.error || 'Error eliminando organización');
            }
        } catch (error) {
            logger.error('Error eliminando organización', { error, orgId });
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

    // Gestión de API Keys (stub: backend no expone /api/admin/api-keys)
    static async getApiKeys(_orgId?: string): Promise<ApiKeyDTO[]> {
        return Promise.resolve([]);
    }

    static async createApiKey(_apiKeyData: Partial<ApiKeyDTO>): Promise<ApiKeyDTO> {
        return Promise.reject(new Error('API Keys no disponible en este entorno'));
    }

    static async updateApiKey(_apiKeyId: string, _apiKeyData: Partial<ApiKeyDTO>): Promise<ApiKeyDTO> {
        return Promise.reject(new Error('API Keys no disponible en este entorno'));
    }

    static async revokeApiKey(_apiKeyId: string): Promise<void> {
        return Promise.reject(new Error('API Keys no disponible en este entorno'));
    }

    // Gestión de Feature Flags (stub: backend no expone /api/admin/feature-flags)
    static async getFeatureFlags(_orgId?: string): Promise<FeatureFlag[]> {
        return Promise.resolve([]);
    }

    static async updateFeatureFlag(_flagId: string, _flagData: Partial<FeatureFlag>): Promise<FeatureFlag> {
        return Promise.reject(new Error('Feature flags no disponible en este entorno'));
    }

    // Configuración de seguridad (stub: backend no expone /api/admin/security/*)
    static async getSecuritySettings(): Promise<SecuritySettings> {
        return Promise.resolve({} as SecuritySettings);
    }

    static async updateSecuritySettings(_settings: SecuritySettings): Promise<SecuritySettings> {
        return Promise.reject(new Error('Configuración de seguridad no disponible en este entorno'));
    }

    // Eventos de seguridad (stub)
    static async getSecurityEvents(_filters: Record<string, unknown> = {}): Promise<SecurityEventDTO[]> {
        return Promise.resolve([]);
    }

    static async resolveSecurityEvent(_eventId: string, _resolution: string): Promise<SecurityEventDTO> {
        return Promise.reject(new Error('Eventos de seguridad no disponible en este entorno'));
    }

    // Logs de auditoría (stub)
    static async getAuditLogs(_filters: Record<string, unknown> = {}): Promise<AuditLogDTO[]> {
        return Promise.resolve([]);
    }

    // Estadísticas de administración (stub: backend no expone /api/admin/stats)
    static async getAdminStats(): Promise<AdminStats> {
        return Promise.resolve({
            totalUsers: 0,
            totalOrganizations: 0,
            activeSessions: 0,
            securityEvents: { total: 0, critical: 0, high: 0, medium: 0, low: 0 },
            apiUsage: { totalRequests: 0, averageResponseTime: 0, errorRate: 0, topEndpoints: [] },
            systemHealth: { uptime: 0, memoryUsage: 0, cpuUsage: 0, diskUsage: 0, databaseConnections: 0 },
            recentActivity: { newUsers: 0, newOrganizations: 0, securityEvents: 0, apiCalls: 0 }
        });
    }

    static async getMissionControlStatus(): Promise<MissionControlStatus> {
        try {
            const response = await apiService.get<AdminApiResponse<MissionControlStatus>>(
                '/api/admin/mission-control'
            );
            if (!response?.success) throw new Error(response?.error || 'Error obteniendo estado del sistema');
            if (!response.data) throw new Error('No se recibieron datos de mission control');
            return response.data as unknown as MissionControlStatus;
        } catch (error) {
            logger.error('Error obteniendo estado de mission control', { error });
            throw error;
        }
    }

    static async backupDatabase(): Promise<{ message: string }> {
        try {
            const response = await apiService.post<AdminApiResponse<{ message: string }>>(
                '/api/ingestion/backup-db'
            );
            if (!response?.success) throw new Error(response?.error || 'Error iniciando backup');
            return response.data as unknown as { message: string };
        } catch (error) {
            logger.error('Error iniciando backup de base de datos', { error });
            throw error;
        }
    }

    // Ingestión de archivos
    static async scanFolder(params: { folderPath?: string; startDate?: string; scanAll?: boolean }): Promise<{ message: string; filesDetected: number; jobsCreated: number }> {
        try {
            const response = await apiService.post<AdminApiResponse<{ message: string; filesDetected: number; jobsCreated: number }>>(
                '/api/ingestion/scan',
                params
            );
            if (!response?.success) throw new Error(response?.error || 'Error ejecutando escaneo');
            return response.data as unknown as { message: string; filesDetected: number; jobsCreated: number };
        } catch (error) {
            logger.error('Error ejecutando escaneo', { error, params });
            throw error;
        }
    }

    static async processIngestionJobs(limit: number = 10): Promise<{ message: string; processed: number; pending: number }> {
        try {
            const response = await apiService.post<AdminApiResponse<{ message: string; processed: number; pending: number }>>(
                '/api/ingestion/process',
                { limit }
            );
            if (!response?.success) throw new Error(response?.error || 'Error procesando jobs');
            return response.data as unknown as { message: string; processed: number; pending: number };
        } catch (error) {
            logger.error('Error procesando jobs de ingesta', { error, limit });
            throw error;
        }
    }

    static async getIngestionJobs(params: { status?: string; limit?: number; offset?: number } = {}): Promise<{ jobs: unknown[]; total: number }> {
        try {
            const response = await apiService.get<AdminApiResponse<{ jobs: unknown[]; total: number }>>(
                '/api/ingestion/jobs',
                { params }
            );
            if (!response?.success) throw new Error(response?.error || 'Error obteniendo jobs');
            return (response.data ?? { jobs: [], total: 0 }) as unknown as { jobs: unknown[]; total: number };
        } catch (error) {
            logger.error('Error obteniendo jobs de ingesta', { error, params });
            throw error;
        }
    }

    // Pipeline monitoring
    static async getPipelineStatus(params: { page?: number; limit?: number; status?: string; fileType?: string } = {}): Promise<{ items: unknown[]; pagination: { page: number; limit: number; total: number; totalPages: number }; stats: { total: number; pending: number; processing: number; completed: number; failed: number; completionRate: string } }> {
        try {
            const response = await apiService.get<AdminApiResponse<{ items: unknown[]; pagination: { page: number; limit: number; total: number; totalPages: number }; stats: { total: number; pending: number; processing: number; completed: number; failed: number; completionRate: string } }>>(
                '/api/ingestion/pipeline-status',
                { params }
            );
            if (!response?.success) throw new Error(response?.error || 'Error obteniendo estado del pipeline');
            return (response.data ?? { items: [], pagination: { page: 1, limit: 10, total: 0, totalPages: 0 }, stats: { total: 0, pending: 0, processing: 0, completed: 0, failed: 0, completionRate: '0%' } }) as unknown as { items: unknown[]; pagination: { page: number; limit: number; total: number; totalPages: number }; stats: { total: number; pending: number; processing: number; completed: number; failed: number; completionRate: string } };
        } catch (error) {
            logger.error('Error obteniendo estado del pipeline', { error, params });
            throw error;
        }
    }

    // Alert Rules
    static async getAlertRules(): Promise<unknown[]> {
        try {
            const response = await apiService.get<AdminApiResponse<unknown[]>>(
                '/api/alert-rules'
            );
            if (!response?.success) throw new Error(response?.error || 'Error obteniendo reglas de alerta');
            return (response.data ?? []) as unknown[];
        } catch (error) {
            logger.error('Error obteniendo reglas de alerta', { error });
            throw error;
        }
    }

    static async createAlertRule(rule: unknown): Promise<unknown> {
        try {
            const response = await apiService.post<AdminApiResponse<unknown>>(
                '/api/alert-rules',
                rule
            );
            if (!response?.success) throw new Error(response?.error || 'Error creando regla de alerta');
            return response.data as unknown;
        } catch (error) {
            logger.error('Error creando regla de alerta', { error, rule });
            throw error;
        }
    }

    static async updateAlertRule(id: string, rule: unknown): Promise<unknown> {
        try {
            const response = await apiService.put<AdminApiResponse<unknown>>(
                `/api/alert-rules/${id}`,
                rule
            );
            if (!response?.success) throw new Error(response?.error || 'Error actualizando regla de alerta');
            return response.data as unknown;
        } catch (error) {
            logger.error('Error actualizando regla de alerta', { error, id, rule });
            throw error;
        }
    }

    static async deleteAlertRule(id: string): Promise<void> {
        try {
            const response = await apiService.delete<AdminApiResponse<void>>(
                `/api/alert-rules/${id}`
            );
            if (!response?.success) throw new Error(response?.error || 'Error eliminando regla de alerta');
        } catch (error) {
            logger.error('Error eliminando regla de alerta', { error, id });
            throw error;
        }
    }

    static async toggleAlertRule(id: string, enabled: boolean): Promise<unknown> {
        try {
            const response = await apiService.patch<AdminApiResponse<unknown>>(
                `/api/alert-rules/${id}/toggle`,
                { enabled }
            );
            if (!response?.success) throw new Error(response?.error || 'Error cambiando estado de regla');
            return response.data as unknown;
        } catch (error) {
            logger.error('Error cambiando estado de regla de alerta', { error, id, enabled });
            throw error;
        }
    }

    // Training management (ADMIN_TRAINING)
    static async getTrainingUsers(): Promise<unknown[]> {
        try {
            const response = await apiService.get<AdminApiResponse<unknown[]>>(
                '/api/training/admin/users'
            );
            if (!response?.success) throw new Error(response?.error || 'Error obteniendo usuarios de training');
            return (response.data ?? []) as unknown[];
        } catch (error) {
            logger.error('Error obteniendo usuarios de training', { error });
            throw error;
        }
    }

    static async getTrainingKiosks(): Promise<unknown[]> {
        try {
            const response = await apiService.get<AdminApiResponse<unknown[]>>(
                '/api/training/admin/kiosks'
            );
            if (!response?.success) throw new Error(response?.error || 'Error obteniendo kiosks');
            return (response.data ?? []) as unknown[];
        } catch (error) {
            logger.error('Error obteniendo kiosks de training', { error });
            throw error;
        }
    }

    static async getTrainingRoutes(): Promise<unknown[]> {
        try {
            const response = await apiService.get<AdminApiResponse<unknown[]>>(
                '/api/training/admin/routes'
            );
            if (!response?.success) throw new Error(response?.error || 'Error obteniendo rutas');
            return (response.data ?? []) as unknown[];
        } catch (error) {
            logger.error('Error obteniendo rutas de training', { error });
            throw error;
        }
    }

    // Observability
    static async getObservabilityStats(): Promise<unknown> {
        try {
            const response = await apiService.get<AdminApiResponse<unknown>>(
                '/api/system/observability/stats'
            );
            if (!response?.success) throw new Error(response?.error || 'Error obteniendo stats de observabilidad');
            return response.data as unknown;
        } catch (error) {
            logger.error('Error obteniendo stats de observabilidad', { error });
            throw error;
        }
    }

    static async getObservabilityLogs(params: { limit?: number; offset?: number; level?: string } = {}): Promise<{ logs: unknown[]; total: number }> {
        try {
            const response = await apiService.get<AdminApiResponse<{ logs: unknown[]; total: number }>>(
                '/api/system/observability/logs',
                { params }
            );
            if (!response?.success) throw new Error(response?.error || 'Error obteniendo logs');
            return (response.data ?? { logs: [], total: 0 }) as unknown as { logs: unknown[]; total: number };
        } catch (error) {
            logger.error('Error obteniendo logs de observabilidad', { error, params });
            throw error;
        }
    }

    static async getObservabilityHealth(): Promise<unknown> {
        try {
            const response = await apiService.get<AdminApiResponse<unknown>>(
                '/api/system/observability/health'
            );
            if (!response?.success) throw new Error(response?.error || 'Error obteniendo health');
            return response.data as unknown;
        } catch (error) {
            logger.error('Error obteniendo health de observabilidad', { error });
            throw error;
        }
    }

    // Configuración general (stub: backend no expone /api/admin/settings)
    static async getAdminSettings(): Promise<AdminSettings> {
        return Promise.resolve({} as AdminSettings);
    }

    static async updateAdminSettings(_settings: AdminSettings): Promise<AdminSettings> {
        return Promise.reject(new Error('Configuración de administración no disponible en este entorno'));
    }

    // ── Gestión de dispositivos (backend: /api/admin/devices) ──

    static async generateDeviceToken(vehicleId: string): Promise<{
        vehicleId: string;
        vehicleName: string;
        identifier: string;
        token: string;
        expiresAt: string | null;
    }> {
        try {
            const response = await apiService.post<AdminApiResponse<{
                vehicleId: string;
                vehicleName: string;
                identifier: string;
                token: string;
                expiresAt: string | null;
            }>>(`/api/admin/devices/${vehicleId}/token`, {});

            if (!response?.success) {
                throw new Error(response?.error || 'Error generando token');
            }
            if (!response.data) {
                throw new Error('No se recibió token');
            }
            return response.data as { vehicleId: string; vehicleName: string; identifier: string; token: string; expiresAt: string | null };
        } catch (error) {
            logger.error('Error generando token de dispositivo', { error, vehicleId });
            throw error;
        }
    }

    static async revokeDeviceToken(vehicleId: string): Promise<void> {
        try {
            const response = await apiService.delete<AdminApiResponse<void>>(
                `/api/admin/devices/${vehicleId}/token`
            );
            if (!response?.success) {
                throw new Error(response?.error || 'Error revocando token');
            }
        } catch (error) {
            logger.error('Error revocando token de dispositivo', { error, vehicleId });
            throw error;
        }
    }

    static async getDeviceTokenStatus(vehicleId: string): Promise<{
        vehicleId: string;
        hasToken: boolean;
        expiresAt: string | null;
    }> {
        try {
            const response = await apiService.get<AdminApiResponse<{
                vehicleId: string;
                hasToken: boolean;
                expiresAt: string | null;
            }>>(`/api/admin/devices/${vehicleId}/token/status`);

            if (!response?.success) {
                throw new Error(response?.error || 'Error obteniendo estado de token');
            }
            return (response.data ?? { vehicleId, hasToken: false, expiresAt: null }) as {
                vehicleId: string;
                hasToken: boolean;
                expiresAt: string | null;
            };
        } catch (error) {
            logger.error('Error obteniendo estado de token', { error, vehicleId });
            throw error;
        }
    }

    static async getConnectedDevices(): Promise<{
        totalConnected: number;
        vehicles: string[];
    }> {
        try {
            const response = await apiService.get<AdminApiResponse<{
                totalConnected: number;
                vehicles: string[];
            }>>('/api/admin/devices/connected');

            if (!response?.success) {
                throw new Error(response?.error || 'Error obteniendo dispositivos conectados');
            }
            return (response.data ?? { totalConnected: 0, vehicles: [] }) as {
                totalConnected: number;
                vehicles: string[];
            };
        } catch (error) {
            logger.error('Error obteniendo dispositivos conectados', { error });
            throw error;
        }
    }

    static async sendDeviceCommand(
        vehicleId: string,
        command: 'DIAGNOSTIC' | 'CONFIG_UPDATE' | 'REBOOT' | 'PING',
        data?: Record<string, unknown>
    ): Promise<{ vehicleId: string; command: string; status: string }> {
        try {
            const response = await apiService.post<AdminApiResponse<{
                vehicleId: string;
                command: string;
                status: string;
            }>>(`/api/admin/devices/${vehicleId}/command`, { command, data });

            if (!response?.success) {
                throw new Error(response?.error || 'Error enviando comando');
            }
            if (!response.data) {
                throw new Error('No se recibió confirmación del comando');
            }
            return response.data as { vehicleId: string; command: string; status: string };
        } catch (error) {
            logger.error('Error enviando comando a dispositivo', { error, vehicleId, command });
            throw error;
        }
    }

    static async getDevicesStatus(): Promise<Array<{
        vehicleId: string;
        name: string;
        identifier: string | null;
        hasToken: boolean;
        expiresAt: string | null;
        isConnected: boolean;
    }>> {
        try {
            const response = await apiService.get<AdminApiResponse<Array<{
                vehicleId: string;
                name: string;
                identifier: string | null;
                hasToken: boolean;
                expiresAt: string | null;
                isConnected: boolean;
            }>>>('/api/admin/devices/status');

            if (!response?.success) {
                throw new Error(response?.error || 'Error obteniendo estado de dispositivos');
            }
            return (response.data ?? []) as Array<{
                vehicleId: string;
                name: string;
                identifier: string | null;
                hasToken: boolean;
                expiresAt: string | null;
                isConnected: boolean;
            }>;
        } catch (error) {
            logger.error('Error obteniendo estado de dispositivos', { error });
            throw error;
        }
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
