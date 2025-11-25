import { logger } from '../utils/logger';

// Servicio de auditoría temporal que evita errores cuando no existe el modelo en Prisma
export class AuditService {
    async logActivity(userId: string, action: string, description?: string): Promise<void> {
        logger.debug('AuditService.logActivity (stub)', { userId, action, description });
    }
}
