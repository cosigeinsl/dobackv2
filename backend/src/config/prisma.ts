/**
 * 🔄 RE-EXPORT DE PRISMA
 * 
 * Este archivo re-exporta Prisma desde lib/prisma.ts
 * para mantener compatibilidad con imports existentes.
 * 
 * ⚠️ IMPORTANTE: Re-exportar directamente sin crear nuevas referencias
 */

// Re-exportar directamente desde lib/prisma (sin crear nuevas variables intermedias)
export { prisma, disconnectPrisma, withPrismaReconnect } from '../lib/prisma';
export { prisma as default } from '../lib/prisma';
