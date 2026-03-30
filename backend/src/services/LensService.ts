/**
 * ✅ PLASMA: Servicio de Lentes de Interpretación
 * 
 * Los lentes permiten configurar umbrales y reglas de detección de eventos
 * sin modificar código, haciendo el sistema más flexible y adaptable.
 * 
 * @version 1.0
 * @author PLASMA
 */

import { Prisma } from '@prisma/client';
import { prisma } from '../lib/prisma';
import { createLogger } from '../utils/logger';

const logger = createLogger('LensService');

// Cache de lentes por defecto (evita queries repetidas)
const defaultLensCache = new Map<string, any>();
const CACHE_TTL_MS = 5 * 60 * 1000; // 5 minutos

/** Limpia la caché de lentes (por organización o toda) */
export function clearLensCache(organizationId?: string): void {
    if (organizationId) {
        defaultLensCache.delete(organizationId);
    } else {
        defaultLensCache.clear();
    }
}

export interface LensConfig {
    thresholds: {
        event: number;      // Umbral para detectar evento (default: 0.50)
        grave: number;      // Umbral para severidad GRAVE (default: 0.20)
        moderada: number;   // Umbral para severidad MODERADA (default: 0.35)
        leve: number;       // Umbral para severidad LEVE (default: 0.50)
    };
    rules?: {
        episodeGapMs?: number;      // Gap para cerrar episodio (default: 700)
        maxEpisodeMs?: number;      // Duración máxima de episodio (default: 30000)
        minSamples?: number;        // Mínimo de muestras para evento válido
    };
    metadata?: {
        description?: string;
        author?: string;
        version?: string;
    };
}

/**
 * Obtiene el lente por defecto para una organización (o global)
 */
export async function getDefaultLens(organizationId?: string): Promise<any> {
    try {
        // Buscar lente por defecto de la organización
        if (organizationId) {
            const orgLens = await prisma.lens.findFirst({
                where: {
                    organizationId,
                    isDefault: true,
                    isActive: true
                },
                orderBy: { createdAt: 'desc' }
            });
            
            if (orgLens) {
                logger.debug(`Lente por defecto encontrado para organización ${organizationId}: ${orgLens.name} v${orgLens.version}`);
                return orgLens;
            }
        }
        
        // Buscar lente por defecto global
        const globalLens = await prisma.lens.findFirst({
            where: {
                organizationId: null,
                isDefault: true,
                isActive: true
            },
            orderBy: { createdAt: 'desc' }
        });
        
        if (globalLens) {
            logger.debug(`Lente por defecto global encontrado: ${globalLens.name} v${globalLens.version}`);
            return globalLens;
        }
        
        // Si no existe, usar find-or-create para no disparar unique constraint (name, version)
        logger.warn('No se encontró lente por defecto, creando uno con valores actuales');
        const existingSameNameVersion = await prisma.lens.findFirst({
            where: {
                name: 'STABILITY_LENS_V1',
                version: '1.0',
                organizationId: organizationId ?? null
            },
            orderBy: { createdAt: 'desc' }
        });
        if (existingSameNameVersion) {
            logger.debug('Lente por defecto ya existía, usando el existente');
            return existingSameNameVersion;
        }
        try {
            return await createDefaultLens(organizationId);
        } catch (createError: unknown) {
            const anyDefault = await prisma.lens.findFirst({
                where: { name: 'STABILITY_LENS_V1', version: '1.0' },
                orderBy: { createdAt: 'desc' }
            });
            if (anyDefault) {
                logger.debug('Lente por defecto ya existía tras fallo de creación, usando el existente');
                return anyDefault;
            }
            throw createError;
        }
        
    } catch (error: unknown) {
        const msg = error instanceof Error ? error.message : String(error);
        const tableMissing = /does not exist|(not available)/i.test(msg);
        if (tableMissing) {
            logger.warn('Tabla Lens no existe en la BD; usando lente por defecto hardcodeado. Ejecuta: npx prisma db push');
        } else {
            logger.error(`Error obteniendo lente por defecto: ${msg}`);
        }
        // Fallback: retornar lente con valores hardcodeados actuales (sin id de BD; puede fallar FK en stability_events)
        return {
            id: 'default-hardcoded',
            name: 'STABILITY_LENS_V1',
            version: '1.0',
            config: {
                thresholds: {
                    event: 0.50,
                    grave: 0.20,
                    moderada: 0.35,
                    leve: 0.50
                },
                rules: {
                    episodeGapMs: 700,
                    maxEpisodeMs: 30000
                }
            },
            isDefault: true,
            isActive: true
        };
    }
}

/**
 * Obtiene un lente por ID
 */
export async function getLensById(lensId: string): Promise<any> {
    const lens = await prisma.lens.findUnique({
        where: { id: lensId }
    });
    
    if (!lens) {
        throw new Error(`Lente no encontrado: ${lensId}`);
    }
    
    return lens;
}

/**
 * Crea un nuevo lente
 */
export async function createLens(config: {
    name: string;
    version?: string;
    description?: string;
    config: LensConfig;
    organizationId?: string;
    isDefault?: boolean;
}): Promise<any> {
    // Si se marca como default, desmarcar otros defaults de la misma organización
    if (config.isDefault) {
        await prisma.lens.updateMany({
            where: {
                organizationId: config.organizationId || null,
                isDefault: true
            },
            data: { isDefault: false }
        });
    }
    
    return await prisma.lens.create({
        data: {
            name: config.name,
            version: config.version || '1.0',
            description: config.description,
            config: config.config as unknown as Prisma.InputJsonValue,
            organizationId: config.organizationId,
            isDefault: config.isDefault || false,
            isActive: true
        }
    });
}

/**
 * Actualiza un lente existente
 */
export async function updateLens(lensId: string, updates: {
    config?: LensConfig;
    description?: string;
    isActive?: boolean;
    isDefault?: boolean;
}): Promise<any> {
    // Si se marca como default, desmarcar otros defaults
    if (updates.isDefault) {
        const lens = await prisma.lens.findUnique({ where: { id: lensId } });
        if (lens) {
            await prisma.lens.updateMany({
                where: {
                    organizationId: lens.organizationId || null,
                    isDefault: true,
                    id: { not: lensId }
                },
                data: { isDefault: false }
            });
            // Limpiar cache del lente actualizado
            clearLensCache(lens.organizationId || undefined);
        }
    }
    
    const updated = await prisma.lens.update({
        where: { id: lensId },
        data: {
            ...(updates.config && { config: updates.config as unknown as Prisma.InputJsonValue }),
            ...(updates.description !== undefined && { description: updates.description }),
            ...(updates.isActive !== undefined && { isActive: updates.isActive }),
            ...(updates.isDefault !== undefined && { isDefault: updates.isDefault })
        }
    });
    
    // Limpiar cache después de actualizar
    clearLensCache(updated.organizationId || undefined);
    
    return updated;
}

/**
 * Crea el lente por defecto con valores actuales (hardcodeados)
 */
async function createDefaultLens(organizationId?: string): Promise<any> {
    const defaultConfig: LensConfig = {
        thresholds: {
            event: 0.50,    // SI < 0.50 para detectar evento
            grave: 0.20,    // SI < 0.20 para severidad GRAVE
            moderada: 0.35, // 0.20 ≤ SI < 0.35 para severidad MODERADA
            leve: 0.50      // 0.35 ≤ SI < 0.50 para severidad LEVE
        },
        rules: {
            episodeGapMs: 700,      // Cerrar episodio si SI ≥ 0.50 durante 700ms
            maxEpisodeMs: 30000,    // Máximo 30s de duración de episodio
            minSamples: 3           // Mínimo 3 muestras (~300ms) para evento válido
        },
        metadata: {
            description: 'Lente por defecto con valores actuales del sistema',
            author: 'PLASMA',
            version: '1.0'
        }
    };
    
    return await createLens({
        name: 'STABILITY_LENS_V1',
        version: '1.0',
        description: 'Lente por defecto con umbrales actuales del sistema',
        config: defaultConfig,
        organizationId,
        isDefault: true
    });
}
