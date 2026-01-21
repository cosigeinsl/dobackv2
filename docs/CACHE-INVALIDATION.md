# Guía de Invalidación de Caché

**Fecha:** 2026-01-13  
**Objetivo:** Documentar cómo invalidar caché correctamente

---

## ¿Cuándo Invalidar Caché?

El caché debe invalidarse cuando:
- Se sube un nuevo archivo
- Se procesa una sesión
- Se actualizan datos que afectan los resultados cacheados
- Se modifica configuración que afecta cálculos

---

## Invalidación Automática

### Por Organización

Cuando se sube un archivo o se procesa una sesión, se invalida automáticamente el caché de esa organización:

```typescript
// Automático en middleware
import { invalidateOrgCache } from '../middleware/cache';

router.post('/api/sessions',
  authenticate,
  invalidateOrgCache(), // Invalida caché de la organización
  controller.createSession
);
```

### Por Patrón

Invalidar caché específico por patrón:

```typescript
import { invalidateCachePattern } from '../middleware/cache';

router.post('/api/kpis/recalculate',
  authenticate,
  invalidateCachePattern('kpis:*'), // Invalida todos los KPIs
  controller.recalculate
);
```

---

## Invalidación Manual

### KPIs

```typescript
import { kpiCacheService } from '../services/KPICacheService';

// Invalidar KPIs de una organización
await kpiCacheService.invalidate(organizationId);

// Limpiar todo el caché de KPIs
await kpiCacheService.clear();
```

### Reportes

```typescript
import { ReportCache } from '../utils/cache/ReportCache';

// Limpiar caché de reportes
await ReportCache.clear();

// Invalidar datos de sesión específica
await redisService.del(`session:${sessionId}`);
await redisService.del(`metrics:${sessionId}`);
```

### Caché General

```typescript
import { redisService } from '../services/redisService';

// Eliminar clave específica
await redisService.del('cache:key');

// Eliminar por patrón
await redisService.delPattern('kpis:org-123:*');

// Limpiar todo (¡usar con cuidado!)
await redisService.flushAll();
```

---

## Patrones de Invalidación

### Patrón 1: Invalidar al Subir Archivo

```typescript
// En el procesador de archivos
async function processFile(fileId: string, organizationId: string) {
  // ... procesar archivo ...
  
  // Invalidar caché de KPIs de la organización
  await kpiCacheService.invalidate(organizationId);
  
  // Invalidar caché de sesiones
  await redisService.delPattern(`session:${organizationId}:*`);
}
```

### Patrón 2: Invalidar al Actualizar Configuración

```typescript
// Al cambiar configuración que afecta cálculos
async function updateConfig(organizationId: string) {
  // ... actualizar configuración ...
  
  // Invalidar todo el caché de la organización
  await kpiCacheService.invalidate(organizationId);
  await redisService.delPattern(`*:org:${organizationId}*`);
}
```

### Patrón 3: Invalidar por Fecha

```typescript
// Invalidar caché de un rango de fechas específico
async function invalidateDateRange(organizationId: string, date: Date) {
  const dateStr = date.toISOString().split('T')[0];
  await redisService.delPattern(`kpi:${organizationId}*${dateStr}*`);
}
```

---

## Mejores Prácticas

### 1. Invalidar Solo lo Necesario

❌ **Mal:**
```typescript
// Invalidar todo el caché
await redisService.flushAll();
```

✅ **Bien:**
```typescript
// Invalidar solo lo relacionado
await kpiCacheService.invalidate(organizationId);
```

### 2. Invalidar Después de Operaciones Exitosas

```typescript
router.post('/api/sessions',
  authenticate,
  async (req, res) => {
    // ... crear sesión ...
    
    // Solo invalidar si fue exitoso
    if (res.statusCode === 200) {
      await kpiCacheService.invalidate(req.orgId);
    }
  }
);
```

### 3. Usar Middleware para Invalidación Automática

```typescript
// Invalidar automáticamente en endpoints de escritura
router.post('/api/data',
  authenticate,
  invalidateOrgCache(), // Invalida automáticamente
  controller.createData
);
```

---

## Verificación

### Verificar Caché Existe

```typescript
import { redisService } from '../services/redisService';

const exists = await redisService.exists('cache:key');
console.log('Existe:', exists);
```

### Ver Claves en Caché

```typescript
const keys = await redisService.keys('kpi:*');
console.log('Claves de KPIs:', keys);
```

### Ver Estadísticas

```typescript
const stats = await redisService.getStats();
console.log('Estadísticas:', stats);
// {
//   connected: true,
//   dbSize: 150,
//   usedMemory: "2.5M",
//   hitRate: 85.5
// }
```

---

## TTLs por Tipo

| Tipo | TTL | Razón |
|------|-----|-------|
| **KPIs** | 5 minutos | Datos cambian frecuentemente |
| **Sesiones** | 10 minutos | Datos relativamente estables |
| **Métricas** | 15 minutos | Datos más estables |
| **Gráficas** | 30 minutos | Datos muy estables |

---

## Solución de Problemas

### Caché no se invalida

1. **Verificar Redis conectado:**
   ```typescript
   const connected = redisService.isConnected();
   console.log('Redis conectado:', connected);
   ```

2. **Verificar patrón:**
   ```typescript
   const keys = await redisService.keys('pattern:*');
   console.log('Claves encontradas:', keys);
   ```

3. **Verificar logs:**
   - Buscar: "Cache invalidado"
   - Buscar: "Error invalidando cache"

### Caché se invalida demasiado

- Revisar middlewares de invalidación
- Asegurar que solo se invalida cuando es necesario
- Considerar invalidación más específica

---

**Autor:** Auto (Cursor AI)  
**Fecha:** 2026-01-13
