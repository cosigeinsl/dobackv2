/**
 * 🔄 RE-EXPORT DE PRISMA
 * 
 * Este archivo re-exporta Prisma desde lib/prisma.ts
 * para mantener compatibilidad con imports existentes.
 * 
 * ⚠️ IMPORTANTE: Importar directamente la instancia para evitar dependencias circulares
 */

// Importar directamente la instancia (no re-exportar para evitar getters circulares)
import { disconnectPrisma as _disconnectPrisma, prisma as _prisma, withPrismaReconnect as _withPrismaReconnect } from '../lib/prisma';

// Exportar las referencias directas (no getters)
export const prisma = _prisma;
export const disconnectPrisma = _disconnectPrisma;
export const withPrismaReconnect = _withPrismaReconnect;

// Re-exportar como default para compatibilidad
export default _prisma;
