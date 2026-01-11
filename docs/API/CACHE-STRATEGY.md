# Estrategia de Cache Unificado

**Fecha:** Diciembre 2025  
**Versión:** 1.0

---

## Objetivo

El sistema de cache unificado mejora el rendimiento reduciendo llamadas API redundantes y proporcionando respuestas rápidas para datos que no cambian frecuentemente.

---

## Arquitectura

### Backend: unifiedCacheMiddleware

**Ubicación:** `backend/src/middleware/optimization.ts`

El middleware unificado cachea automáticamente todas las respuestas GET, aplicando TTL según el tipo de endpoint.

### Frontend: React Query

**Ubicación:** `frontend/src/hooks/useUnifiedDataLoader.ts`

React Query cachea datos en el cliente, sincronizándose con el cache del backend mediante headers HTTP.

---

## Configuración de TTL

| Tipo de Endpoint | TTL | Razón |
|-----------------|-----|-------|
| KPIs | 60s | Datos cambian frecuentemente |
| Hotspots | 120s | Datos más estables |
| Speed | 120s | Violaciones relativamente estables |
| Sessions | 60s | Sesiones cambian frecuentemente |
| AI | 5min | Datos de IA muy estables |
| Geofences | 10min | Geocercas muy estables |
| Processing | 30s | Estado de procesamiento cambia rápido |
| Default | 60s | Configuración por defecto |

---

## Headers de Cache

El middleware incluye los siguientes headers en las respuestas:

- `X-Cache-Status`: `HIT` o `MISS`
- `X-Cache-Timestamp`: Timestamp ISO de la respuesta
- `X-Cache-TTL`: TTL aplicado en milisegundos
- `X-Cache-Config`: Descripción de la configuración

### Ejemplo de Respuesta con Cache Hit:

```
HTTP/1.1 200 OK
X-Cache-Status: HIT
X-Cache-Timestamp: 2025-12-15T10:30:00.000Z
X-Cache-TTL: 60000
X-Cache-Config: KPIs cambian frecuentemente, TTL corto

{
  "success": true,
  "data": { ... },
  "cached": true,
  "timestamp": "2025-12-15T10:30:00.000Z"
}
```

---

## Invalidación de Cache

### Automática

El cache se invalida automáticamente cuando:
- Se realiza un POST/PUT/PATCH/DELETE en endpoints relacionados
- El TTL expira
- Se detecta un cambio en los parámetros de query

### Manual

Para invalidar cache manualmente:

```typescript
// En el backend
import { dashboardCache } from '../services/CacheService';

dashboardCache.delete(cacheKey);
```

---

## Estrategia de Cache por Endpoint

### KPIs (`/api/kpis/*`)

- **TTL**: 60 segundos
- **Razón**: Los KPIs se actualizan frecuentemente con nuevos datos
- **Invalidación**: Automática en uploads de archivos

### Hotspots (`/api/hotspots/*`)

- **TTL**: 120 segundos
- **Razón**: Los puntos negros son relativamente estables
- **Invalidación**: Automática en procesamiento de eventos

### Speed (`/api/speed/*`)

- **TTL**: 120 segundos
- **Razón**: Las violaciones de velocidad no cambian frecuentemente
- **Invalidación**: Automática en procesamiento de sesiones

### Sessions (`/api/telemetry-v2/sessions`)

- **TTL**: 60 segundos
- **Razón**: Las sesiones se agregan frecuentemente
- **Invalidación**: Automática en uploads

### AI (`/api/ai/*`)

- **TTL**: 5 minutos
- **Razón**: Los datos de IA son muy estables
- **Invalidación**: Manual o por TTL

---

## Métricas y Monitoreo

### Headers para Debugging

Incluir headers `X-Cache-*` en todas las respuestas facilita:
- Identificar cache hits/misses
- Ajustar TTL según métricas reales
- Diagnosticar problemas de rendimiento

### Logs

El middleware registra:
- Cache hits con key y endpoint
- Cache misses con key y endpoint
- Errores de parsing de respuestas

---

## Mejores Prácticas

1. **Usar unifiedCacheMiddleware** en todos los endpoints GET
2. **Configurar TTL apropiado** según frecuencia de cambio
3. **Invalidar cache** cuando se modifiquen datos relacionados
4. **Monitorear cache hit rate** para optimizar TTL
5. **Usar headers X-Cache-*** para debugging

---

## Troubleshooting

### Cache Hit Rate Bajo

**Causas posibles:**
- TTL muy corto
- Parámetros de query cambian frecuentemente
- Cache se invalida demasiado a menudo

**Soluciones:**
- Aumentar TTL si los datos son estables
- Normalizar parámetros de query
- Revisar lógica de invalidación

### Datos Obsoletos

**Causas posibles:**
- TTL muy largo
- Invalidación no funciona correctamente
- Cache no se limpia

**Soluciones:**
- Reducir TTL
- Verificar lógica de invalidación
- Limpiar cache manualmente si es necesario

---

## Próximas Mejoras

1. **Cache Warming**: Precargar datos frecuentes
2. **Cache Distribuido**: Usar Redis para cache compartido
3. **Métricas Avanzadas**: Dashboard de cache hit rate
4. **TTL Dinámico**: Ajustar TTL según uso real

