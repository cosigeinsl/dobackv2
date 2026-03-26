// Express.Request.user is typed via Express.User in types/auth.ts (Express.User extends RequestUser).
// Do not augment Request.user here to avoid conflict with @types/passport (Request.user?: User).

declare global {
    namespace Express {
        interface Request {
            /** Tenant ID asignado por requireOrg middleware. undefined para ADMIN sin org asignada. */
            orgId?: string;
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
