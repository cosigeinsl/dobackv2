/**
 * Script para limpiar el cache de violations
 * Ejecutar con: npx ts-node scripts/analisis/limpiar-cache-violations.ts
 */

import { dashboardCache } from '../../backend/src/services/CacheService';
import { logger } from '../../backend/src/utils/logger';

async function limpiarCacheViolations() {
    try {
        console.log('🔍 Limpiando cache de violations...');
        
        // Obtener todas las claves del cache
        const cacheKeys = (dashboardCache as any).keys?.() || [];
        
        console.log(`📊 Total de claves en cache: ${cacheKeys.length}`);
        
        // Filtrar claves relacionadas con violations
        const violationsKeys = cacheKeys.filter((key: string) => 
            key.includes('/violations') || 
            key.includes('violations') ||
            key.includes('speed')
        );
        
        console.log(`🔍 Claves relacionadas con violations: ${violationsKeys.length}`);
        
        // Eliminar cada clave
        let eliminadas = 0;
        for (const key of violationsKeys) {
            dashboardCache.delete(key);
            eliminadas++;
            console.log(`  ✅ Eliminada: ${key}`);
        }
        
        console.log(`\n✅ Cache limpiado: ${eliminadas} claves eliminadas`);
        
        // Verificar que se eliminaron
        const remainingKeys = (dashboardCache as any).keys?.() || [];
        const remainingViolationsKeys = remainingKeys.filter((key: string) => 
            key.includes('/violations') || 
            key.includes('violations') ||
            key.includes('speed')
        );
        
        if (remainingViolationsKeys.length > 0) {
            console.log(`\n⚠️ Aún quedan ${remainingViolationsKeys.length} claves relacionadas con violations:`);
            remainingViolationsKeys.forEach((key: string) => {
                console.log(`  - ${key}`);
            });
        } else {
            console.log(`\n✅ Todas las claves de violations han sido eliminadas`);
        }
        
    } catch (error) {
        console.error('❌ Error limpiando cache:', error);
        process.exit(1);
    }
}

// Ejecutar
limpiarCacheViolations();
