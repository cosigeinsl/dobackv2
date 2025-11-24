/**
 * ⚠️ DEPRECATED: Este archivo está deprecado.
 * 
 * Por favor, importa directamente desde '../lib/prisma' en lugar de '../config/prisma'
 * 
 * Este archivo se mantiene temporalmente para compatibilidad, pero causa dependencias circulares.
 * Todos los imports deberían usar: import { prisma } from '../lib/prisma';
 */

// Re-exportar directamente desde lib/prisma
// NOTA: Esto puede causar dependencias circulares. Usa lib/prisma directamente.
export { prisma, disconnectPrisma, withPrismaReconnect } from '../lib/prisma';
export { prisma as default } from '../lib/prisma';
