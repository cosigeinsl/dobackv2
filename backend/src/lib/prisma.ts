/**
 * 🔒 PRISMA CLIENT
 * 
 * USO:
 * import { prisma } from '../lib/prisma';
 * 
 * @version 3.0 (Prisma 7)
 * @date 2026-04-14
 */

import { PrismaClient } from '@prisma/client';
import { PrismaPg } from '@prisma/adapter-pg';
import { Pool } from 'pg';
import { createLogger } from '../utils/logger';
import { createAuditedPrismaClient } from '../harness/audit/AuditTrailService';

const logger = createLogger('PrismaClient');

// Crear pool de PostgreSQL
const pool = new Pool({
    connectionString: process.env.DATABASE_URL,
});

// Crear adapter de PostgreSQL
const adapter = new PrismaPg(pool);

// Crear instancia de Prisma Client (sin conectar automáticamente)
// La conexión la maneja server.ts de forma síncrona antes de aceptar peticiones
let _prismaClient: PrismaClient;

try {
    // ✅ CORRECCIÓN: Verificar que Prisma Client está generado antes de crear instancia
    // Esto evita errores durante hot-reload cuando el cliente no está listo
    if (typeof PrismaClient === 'undefined') {
        logger.error('Prisma Client no está disponible. Ejecuta: npx prisma generate');
        throw new Error('Prisma Client no está disponible. Ejecuta: npx prisma generate');
    }

    const _base = new PrismaClient({
        adapter,
        log: process.env.NODE_ENV === 'test' ? [] : (process.env.NODE_ENV === 'development' ? ['warn', 'error'] : ['error']),
        errorFormat: 'pretty',
    });
    // $extends retorna un superset API-compatible; cast seguro para 250+ imports tipados como PrismaClient
    _prismaClient = createAuditedPrismaClient(_base) as unknown as PrismaClient;
    logger.info('Prisma Client inicializado (esperando conexión desde server.ts)');
} catch (error: unknown) {
    // ✅ MEJORA: Mensaje más descriptivo para errores de inicialización
    const errMsg = error instanceof Error ? error.message : '';
    if (errMsg.includes('did not initialize')) {
        logger.error('ERROR CRITICO: Prisma Client no está generado. Ejecuta: npx prisma generate --schema=./prisma/schema.prisma');
        logger.error('Si el servidor está corriendo, deténlo primero y luego regenera Prisma Client');
    } else {
        logger.error('ERROR CRITICO al crear Prisma Client:', error);
    }
    throw error;
}

// Exportar directamente la instancia (sin Proxy para evitar dependencias circulares)
// El Proxy causaba problemas cuando se re-exportaba desde config/prisma.ts
export const prisma = _prismaClient;

/**
 * Wrapper para operaciones de Prisma con reconexión automática
 * 
 * Si Prisma Client se desconecta, intenta reconectar automáticamente
 */
export async function withPrismaReconnect<T>(
    operation: () => Promise<T>,
    retries: number = 3
): Promise<T> {
    let lastError: unknown;

    // ✅ CRÍTICO: Verificar y forzar conexión ANTES del primer intento
    try {
        await _prismaClient.$connect();
    } catch (preConnectError) {
        logger.warn('Preconexión falló, continuando con intentos normales:', preConnectError);
    }

    for (let attempt = 0; attempt <= retries; attempt++) {
        try {
            return await operation();
        } catch (error: unknown) {
            lastError = error;

            // Verificar si es un error de conexión
            const errorMsg = error instanceof Error ? error.message : '';
            const isConnectionError = errorMsg && (
                errorMsg.includes('not yet connected') ||
                errorMsg.includes('Engine is not yet connected') ||
                errorMsg.includes('Response from the Engine was empty')
            );

            if (isConnectionError && attempt < retries) {
                logger.warn(`Prisma Client desconectado (intento ${attempt + 1}/${retries}), intentando reconectar...`);
                try {
                    // Intentar desconectar y reconectar
                    await _prismaClient.$disconnect().catch(() => { });
                    await _prismaClient.$connect();
                    logger.info('Prisma Client reconectado exitosamente');
                    // Continuar con el siguiente intento
                    continue;
                } catch (reconnectError) {
                    logger.error('Error al reconectar Prisma Client:', reconnectError);
                    // Esperar un poco antes del siguiente intento
                    await new Promise(resolve => setTimeout(resolve, 1000 * (attempt + 1)));
                }
            } else {
                // No es un error de conexión o se agotaron los intentos
                break;
            }
        }
    }

    // Si llegamos aquí, todos los intentos fallaron
    logger.error('Error en operación de Prisma después de múltiples intentos:', lastError);
    throw lastError;
}

/**
 * Cerrar conexiones gracefully (solo llamar manualmente cuando sea necesario)
 */
export async function disconnectPrisma() {
    try {
        await _prismaClient.$disconnect();
        logger.info('Prisma desconectado exitosamente');
    } catch (error: unknown) {
        logger.error('Error al desconectar Prisma', { error: error instanceof Error ? error.message : String(error) });
    }
}

export default prisma;

