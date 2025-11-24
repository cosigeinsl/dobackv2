/**
 * 🔄 RE-EXPORT DE PRISMA
 * 
 * Este archivo re-exporta Prisma desde lib/prisma.ts
 * para mantener compatibilidad con imports existentes.
 * 
 * ⚠️ IMPORTANTE: Importar directamente la instancia para evitar dependencias circulares
 */

// Importar directamente la instancia (no usar Proxy ni re-export para evitar ciclos)
import { disconnectPrisma as _disconnectPrisma, prisma as _prismaInstance, withPrismaReconnect as _withPrismaReconnect } from '../lib/prisma';

// Exportar directamente la instancia (no crear nuevas referencias que puedan causar ciclos)
export const prisma = _prismaInstance;
export const disconnectPrisma = _disconnectPrisma;
export const withPrismaReconnect = _withPrismaReconnect;
export default _prismaInstance;
