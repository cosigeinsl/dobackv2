/**
 * 🔐 VALIDADOR: FOREIGN KEYS
 * 
 * Valida que los IDs de usuario, organización y vehículo existan en la BD
 * ANTES de intentar crear sesiones, evitando errores de foreign key constraint.
 */

import { prisma } from '../../../lib/prisma';
import { createLogger } from '../../../utils/logger';

const logger = createLogger('ForeignKeyValidator');

export class ForeignKeyValidator {
    /**
     * Valida que un usuario existe en la BD
     */
    static async validateUser(userId: string): Promise<boolean> {
        try {
            const user = await prisma.user.findUnique({
                where: { id: userId }
            });

            if (!user) {
                logger.error(`Usuario no encontrado: ${userId}`);
                return false;
            }

            logger.info(`✅ Usuario validado: ${user.email}`);
            return true;
        } catch (error: unknown) {
            logger.error(`Error validando usuario: ${error instanceof Error ? error.message : String(error)}`);
            return false;
        }
    }

    /**
     * Valida que una organización existe en la BD
     */
    static async validateOrganization(organizationId: string): Promise<boolean> {
        try {
            const org = await prisma.organization.findUnique({
                where: { id: organizationId }
            });

            if (!org) {
                logger.error(`Organización no encontrada: ${organizationId}`);
                return false;
            }

            logger.info(`✅ Organización validada: ${org.name}`);
            return true;
        } catch (error: unknown) {
            logger.error(`Error validando organización: ${error instanceof Error ? error.message : String(error)}`);
            return false;
        }
    }

    /**
     * Valida que un vehículo existe en la BD Y pertenece a la organización indicada
     */
    static async validateVehicle(vehicleId: string, organizationId?: string): Promise<boolean> {
        try {
            const vehicle = await prisma.vehicle.findUnique({
                where: { id: vehicleId }
            });

            if (!vehicle) {
                logger.error(`Vehículo no encontrado: ${vehicleId}`);
                return false;
            }

            if (organizationId && vehicle.organizationId !== organizationId) {
                logger.error(`Vehículo ${vehicleId} pertenece a org ${vehicle.organizationId}, no a ${organizationId}`);
                return false;
            }

            logger.info(`✅ Vehículo validado: ${vehicle.identifier}`);
            return true;
        } catch (error: unknown) {
            logger.error(`Error validando vehículo: ${error instanceof Error ? error.message : String(error)}`);
            return false;
        }
    }

    /**
     * Valida todas las foreign keys necesarias para crear una sesión
     */
    static async validateAll(
        userId: string,
        organizationId: string,
        vehicleId?: string
    ): Promise<{
        valid: boolean;
        errors: string[];
    }> {
        const errors: string[] = [];

        // Validar usuario
        const userValid = await this.validateUser(userId);
        if (!userValid) {
            errors.push(`Usuario inválido: ${userId}`);
        }

        // Validar organización
        const orgValid = await this.validateOrganization(organizationId);
        if (!orgValid) {
            errors.push(`Organización inválida: ${organizationId}`);
        }

        // Validar vehículo (opcional) — incluye check de pertenencia a org
        if (vehicleId) {
            const vehicleValid = await this.validateVehicle(vehicleId, organizationId);
            if (!vehicleValid) {
                errors.push(`Vehículo inválido o no pertenece a la organización: ${vehicleId}`);
            }
        }

        const valid = errors.length === 0;

        if (valid) {
            logger.info('✅ Todas las foreign keys son válidas');
        } else {
            logger.error(`❌ Errores de validación: ${errors.join(', ')}`);
        }

        return { valid, errors };
    }

    /**
     * Busca o crea un vehículo por identificador.
     * Si el identifier ya existe en otra organización, crea uno con identifier con prefijo de org (único global).
     */
    static async getOrCreateVehicle(
        identifier: string,
        organizationId: string
    ): Promise<string> {
        const identifierPattern = /^DOBACK\d{2,3}$/i;
        if (!identifierPattern.test(identifier)) {
            const error = `Identificador de vehículo inválido: "${identifier}". Formato esperado: DOBACK## o DOBACK###`;
            logger.error(`❌ ${error}`);
            throw new Error(error);
        }

        const normalizedIdentifier = identifier.toUpperCase();
        const orgScopedId = `${organizationId}-${normalizedIdentifier}`;

        // Buscar por identifier, identifier con prefijo de org o por brand (vehículos demo con identifier custom y brand DOBACK###)
        let vehicle = await prisma.vehicle.findFirst({
            where: {
                organizationId,
                OR: [
                    { identifier: normalizedIdentifier },
                    { identifier: orgScopedId },
                    { brand: normalizedIdentifier }
                ]
            }
        });

        if (vehicle) {
            logger.info(`✅ Vehículo encontrado: ${normalizedIdentifier} (${vehicle.id})`);
            return vehicle.id;
        }

        try {
            logger.warn(`⚠️ Vehículo ${normalizedIdentifier} no existe, creando automáticamente...`, {
                identifier: normalizedIdentifier,
                organizationId,
                nota: 'Vehículo creado automáticamente durante procesamiento de archivos'
            });

            vehicle = await prisma.vehicle.create({
                data: {
                    identifier: normalizedIdentifier,
                    name: normalizedIdentifier,
                    model: 'UNKNOWN',
                    licensePlate: `PENDING-${normalizedIdentifier}-${Date.now().toString(36)}`,
                    organizationId,
                    type: 'OTHER',
                    status: 'ACTIVE',
                    updatedAt: new Date()
                }
            });

            logger.info(`✅ Vehículo creado automáticamente: ${normalizedIdentifier} (${vehicle.id})`);
            return vehicle.id;
        } catch (error: unknown) {
            const prismaError = error as { code?: string; meta?: { target?: string[] } };
            if (prismaError?.code === 'P2002' && prismaError?.meta?.target?.includes?.('identifier')) {
                // Identifier ya existe (otra org): buscar en esta org o crear con identifier con prefijo de org
                const existing = await prisma.vehicle.findFirst({
                    where: {
                        identifier: normalizedIdentifier,
                        organizationId
                    }
                });
                if (existing) {
                    logger.info(`✅ Vehículo encontrado después de P2002 (misma org): ${normalizedIdentifier} (${existing.id})`);
                    return existing.id;
                }
                vehicle = await prisma.vehicle.create({
                    data: {
                        identifier: orgScopedId,
                        name: normalizedIdentifier,
                        model: 'UNKNOWN',
                        licensePlate: `PENDING-${normalizedIdentifier}-${Date.now().toString(36)}`,
                        organizationId,
                        type: 'OTHER',
                        status: 'ACTIVE',
                        updatedAt: new Date()
                    }
                });
                logger.info(`✅ Vehículo creado con identifier con prefijo de org (otra org ya usa ${normalizedIdentifier}): ${orgScopedId}`, { organizationId });
                return vehicle.id;
            }
            logger.error(`❌ Error creando/buscando vehículo ${normalizedIdentifier}:`, error);
            throw error;
        }
    }
}

