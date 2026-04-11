/**
 * DeviceTokenService — Gestión de tokens para vehículos WebSocket
 *
 * Genera y valida tokens de larga duración para dispositivos (RPi) que
 * se conectan via WebSocket /ws/vehicle.
 *
 * API:
 *   - generateToken(vehicleId): Genera un nuevo token para un vehículo
 *   - validateToken(token): Valida un token y retorna { vehicleId, organizationId }
 *   - revokeToken(vehicleId): Revoca el token de un vehículo
 */

import bcrypt from 'bcrypt';
import { prisma } from '../../lib/prisma';
import { createLogger } from '../../utils/logger';
import { generateSecureId } from '../../utils/secureId';

const logger = createLogger('DeviceTokenService');

const SALT_ROUNDS = 10;
const TOKEN_PREFIX = 'dbt_'; // Doback Token

/**
 * Resultado de validación de token
 */
export interface DeviceAuthResult {
    vehicleId: string;
    organizationId: string;
    deviceIdentifier: string;
}

/**
 * Genera un nuevo token para un vehículo.
 * El token se almacena como hash bcrypt en VehicleConfiguration.authToken.
 */
export async function generateToken(vehicleId: string): Promise<{ token: string; expiresAt: Date | null }> {
    // Verificar que el vehículo existe
    const vehicle = await prisma.vehicle.findUnique({
        where: { id: vehicleId },
        select: { id: true, identifier: true, organizationId: true }
    });

    if (!vehicle) {
        throw new Error(`Vehículo no encontrado: ${vehicleId}`);
    }

    // Generar token raw
    const rawToken = `${TOKEN_PREFIX}${generateSecureId('token')}`;

    // Hashear el token
    const tokenHash = await bcrypt.hash(rawToken, SALT_ROUNDS);

    // Upsert VehicleConfiguration con el token
    const now = new Date();
    await prisma.vehicleConfiguration.upsert({
        where: { vehicleId },
        create: {
            vehicleId,
            authToken: tokenHash,
            authTokenExpiresAt: null,
            stabilityThresholds: {},
            telemetryThresholds: {},
            maintenanceSchedule: {},
            updatedAt: now,
            createdAt: now
        },
        update: {
            authToken: tokenHash,
            authTokenExpiresAt: null,
            updatedAt: now
        }
    });

    logger.info('[DeviceTokenService] Token generado para vehículo', {
        vehicleId,
        identifier: vehicle.identifier,
        orgId: vehicle.organizationId
    });

    // Retornar el token raw (solo una vez, para mostrar al admin)
    return { token: rawToken, expiresAt: null };
}

/**
 * Valida un token de dispositivo.
 * Retorna la información del vehículo si el token es válido.
 */
export async function validateToken(token: string): Promise<DeviceAuthResult | null> {
    if (!token || !token.startsWith(TOKEN_PREFIX)) {
        return null;
    }

    try {
        // Buscar configuraciones con authToken
        const configs = await prisma.vehicleConfiguration.findMany({
            where: {
                authToken: { not: null }
            },
            select: {
                vehicleId: true,
                authToken: true,
                authTokenExpiresAt: true,
                Vehicle: {
                    select: {
                        identifier: true,
                        organizationId: true
                    }
                }
            }
        });

        // Buscar coincidencia
        for (const config of configs) {
            if (!config.authToken) continue;

            const valid = await bcrypt.compare(token, config.authToken);
            if (valid) {
                // Verificar que no haya expirado
                if (config.authTokenExpiresAt && config.authTokenExpiresAt < new Date()) {
                    logger.warn('[DeviceTokenService] Token expirado', {
                        vehicleId: config.vehicleId
                    });
                    return null;
                }

                logger.debug('[DeviceTokenService] Token válido', {
                    vehicleId: config.vehicleId,
                    orgId: config.Vehicle.organizationId
                });

                return {
                    vehicleId: config.vehicleId,
                    organizationId: config.Vehicle.organizationId,
                    deviceIdentifier: config.Vehicle.identifier
                };
            }
        }

        return null;
    } catch (err) {
        logger.error('[DeviceTokenService] Error validando token', {
            error: err instanceof Error ? err.message : String(err)
        });
        return null;
    }
}

/**
 * Revoca el token de un vehículo.
 */
export async function revokeToken(vehicleId: string): Promise<void> {
    await prisma.vehicleConfiguration.update({
        where: { vehicleId },
        data: {
            authToken: null,
            authTokenExpiresAt: null,
            updatedAt: new Date()
        }
    });

    logger.info('[DeviceTokenService] Token revocado', { vehicleId });
}

/**
 * Obtiene el estado del token de un vehículo.
 */
export async function getTokenStatus(vehicleId: string): Promise<{ hasToken: boolean; expiresAt: Date | null } | null> {
    const config = await prisma.vehicleConfiguration.findUnique({
        where: { vehicleId },
        select: {
            authToken: true,
            authTokenExpiresAt: true
        }
    });

    if (!config) {
        return null;
    }

    return {
        hasToken: !!config.authToken,
        expiresAt: config.authTokenExpiresAt
    };
}