import { prisma } from '../lib/prisma';
import { logger } from '../utils/logger';

export class ErrorTrackingService {
    /**
     * Captura un error y lo agrupa con errores similares
     */
    async captureError(
        error: Error,
        context: {
            route?: string;
            method?: string;
            userId?: string;
            organizationId?: string;
            userAgent?: string;
            ipAddress?: string;
            stack?: string;
        }
    ) {
        try {
            const errorMessage = error.message || 'Unknown error';
            const errorStack = error.stack || context.stack || '';
            
            // Crear hash simple del error para agrupar similares
            const errorHash = this.createErrorHash(errorMessage, errorStack);

            // Buscar error similar existente
            const existingError = await prisma.error_events.findFirst({
                where: {
                    message: errorMessage,
                    organizationId: context.organizationId || null,
                    resolved: false
                },
                orderBy: {
                    lastSeen: 'desc'
                }
            });

            if (existingError) {
                // Incrementar contador y actualizar lastSeen
                await prisma.error_events.update({
                    where: { id: existingError.id },
                    data: {
                        count: existingError.count + 1,
                        lastSeen: new Date(),
                        context: {
                            ...(existingError.context as Record<string, unknown> || {}),
                            lastOccurrence: {
                                route: context.route,
                                method: context.method,
                                userId: context.userId,
                                timestamp: new Date().toISOString()
                            }
                        }
                    }
                });

                logger.debug('Error agrupado con error existente', {
                    errorId: existingError.id,
                    count: existingError.count + 1
                });
            } else {
                // Crear nuevo error
                // Generar ID único para error_events (requerido, no tiene default)
                const crypto = await import('crypto');
                await prisma.error_events.create({
                    data: {
                        id: crypto.randomUUID(),
                        message: errorMessage,
                        stack: errorStack,
                        type: error.constructor.name || 'Error',
                        route: context.route,
                        method: context.method,
                        userId: context.userId,
                        organizationId: context.organizationId,
                        userAgent: context.userAgent,
                        ipAddress: context.ipAddress,
                        context: {
                            errorHash,
                            firstOccurrence: {
                                route: context.route,
                                method: context.method,
                                userId: context.userId,
                                timestamp: new Date().toISOString()
                            }
                        },
                        firstSeen: new Date(),
                        lastSeen: new Date(),
                        count: 1,
                        resolved: false
                    }
                });

                logger.info('Nuevo error capturado', {
                    message: errorMessage,
                    route: context.route
                });
            }
        } catch (error) {
            logger.error('Error capturando error en ErrorTrackingService', { error });
            // No lanzar error para no interrumpir el flujo principal
        }
    }

    /**
     * Obtiene errores con filtros
     */
    async getErrors(filters: {
        organizationId?: string;
        resolved?: boolean;
        limit?: number;
        offset?: number;
    }) {
        try {
            const where: { organizationId?: string; resolved?: boolean } = {};

            if (filters.organizationId) {
                where.organizationId = filters.organizationId;
            }

            if (filters.resolved !== undefined) {
                where.resolved = filters.resolved;
            }

            const errors = await prisma.error_events.findMany({
                where,
                orderBy: { lastSeen: 'desc' },
                take: filters.limit || 50,
                skip: filters.offset || 0
            });

            const total = await prisma.error_events.count({ where });

            return {
                errors,
                total,
                limit: filters.limit || 50,
                offset: filters.offset || 0
            };
        } catch (error) {
            logger.error('Error obteniendo errores', { error });
            throw error;
        }
    }

    /**
     * Marca un error como resuelto
     */
    async resolveError(errorId: string) {
        try {
            await prisma.error_events.update({
                where: { id: errorId },
                data: {
                    resolved: true
                }
            });

            logger.info('Error marcado como resuelto', { errorId });
        } catch (error) {
            logger.error('Error resolviendo error', { error, errorId });
            throw error;
        }
    }

    /**
     * Crea un hash simple del error para agrupar similares
     */
    private createErrorHash(message: string, stack: string): string {
        // Usar las primeras líneas del stack para agrupar
        const stackLines = stack.split('\n').slice(0, 3).join('\n');
        const hash = `${message}:${stackLines}`;
        return hash.substring(0, 200); // Limitar longitud
    }
}
