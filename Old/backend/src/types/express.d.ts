// Express.Request.user is typed via Express.User in types/auth.ts (Express.User extends RequestUser).
// Do not augment Request.user here to avoid conflict with @types/passport (Request.user?: User).

declare global {
    namespace Express {
        interface Request {
            /** Tenant ID asignado por requireOrg middleware. undefined para ADMIN sin org asignada. */
            orgId?: string;
            /** Alias legacy — mismo valor que orgId, asignado por extractOrganizationId en auth.ts. */
            organizationId?: string;
            /** Metadata de la org activa asignada por requireOrg. */
            org?: {
                id: string;
                fromToken: boolean;
            };
            /** Datos básicos de organización asignados por auth middleware. */
            organization?: {
                id: string;
                name: string;
            };
            /** ID de request asignado por middleware de logging/trazabilidad. */
            requestId?: string;
            /** Estadísticas de compresión asignadas por compressionStatsMiddleware. */
            compressionStats?: Record<string, unknown>;

            // --- Middleware-specific properties set on req for downstream handlers ---

            /** Alertas procesadas por alertProcessorMiddleware. */
            alerts?: unknown[];
            /** Alertas activas cargadas por alertCheckerMiddleware. */
            activeAlerts?: { total: number; byType: Record<string, unknown[]> };
            /** Datos de simulación en curso asignados por simulationStartMiddleware. */
            simulation?: { sessionId: string; interval: ReturnType<typeof setInterval> };
            /** Métricas de estabilidad calculadas por stabilityProcessorMiddleware. */
            stabilityMetrics?: unknown;
            /** Límites de estabilidad asignados por stabilityLimitsMiddleware. */
            stabilityLimits?: { ltrMax: number; ssfMin: number; drsMax: number };
            /** Historial de estabilidad asignado por stabilityHistoryMiddleware. */
            stabilityHistory?: unknown;
            /** Configuración individual asignada por configGetMiddleware / configSetMiddleware. */
            config?: unknown;
            /** Lista de configuraciones asignada por configListMiddleware. */
            configs?: unknown[];
            /** Referencia al archivo de exportación generado por exportMiddleware. */
            exportFile?: { path: string; name: string; type: string; format: string; count: number };
            /** Resultado de verificación de mantenimiento asignado por maintenanceCheckMiddleware. */
            maintenanceChecks?: unknown[];
            /** Estadísticas calculadas por statsMiddleware. */
            stats?: unknown;
            /** Reporte generado por reportGeneratorMiddleware. */
            report?: unknown;
            /** Filtro de organización aplicado por applyOrganizationFilter (authorization middleware). */
            organizationFilter?: Record<string, unknown>;
        }
        interface User {
            /** Rol original antes de cambio temporal (modo "switch-role"). */
            originalRole?: string;
            /** Indica que el rol es temporal (modo training/demo). */
            tempRole?: boolean;
        }
    }
}

export {};
