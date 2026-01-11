# 🔍 Auditoría Completa del Sistema - Diagnóstico de Datos Faltantes

**Fecha:** 2025-01-XX  
**Problema:** Después de borrar la BD y subir meses de datos, no se muestran todos los datos, eventos, etc.

## 📋 Problemas Identificados

### 1. ⚠️ Límites en Consultas API

#### `/api/sessions/ranking` (index.ts:222)
- **Problema:** `take: 1000` limita a 1000 sesiones máximo
- **Impacto:** Si hay más de 1000 sesiones, no se muestran todas
- **Solución:** Implementar paginación o aumentar límite

#### `/api/stability-events` (stabilityEvents.ts:166)
- **Problema:** Límite por defecto de 100 eventos
- **Impacto:** Solo muestra los primeros 100 eventos
- **Solución:** Permitir `limit=all` o aumentar límite por defecto

### 2. ⚠️ Verificación de Eventos Existentes

#### `generateStabilityEventsForSession` (eventDetector.ts:1759)
- **Problema:** Si ya existen eventos para una sesión, NO los regenera
- **Impacto:** Si los eventos fueron generados incorrectamente, no se corrigen
- **Solución:** Agregar opción `force` para regenerar eventos

### 3. ⚠️ Filtrado de Eventos en Geocercas

#### `estaDentroDeGeocerca` (eventDetector.ts:820)
- **Problema:** Los eventos dentro de geocercas se descartan
- **Impacto:** Eventos válidos pueden no mostrarse si están en geocercas
- **Nota:** Esto es intencional según requerimiento del usuario

### 4. ⚠️ Post-Procesamiento

#### `ejecutarPostProcesamiento` (UnifiedFileProcessorV2.ts:1552)
- **Verificar:** ¿Se ejecuta para todas las sesiones?
- **Verificar:** ¿Hay errores silenciosos que impiden la generación?

## 🔧 Soluciones Propuestas

### 1. Eliminar/Aumentar Límites

```typescript
// En index.ts - /sessions/ranking
// ANTES:
take: 1000

// DESPUÉS:
// Opción 1: Sin límite (puede ser lento)
// Opción 2: Paginación
const page = parseInt(req.query.page as string) || 1;
const limit = parseInt(req.query.limit as string) || 1000;
take: limit,
skip: (page - 1) * limit
```

### 2. Permitir Regeneración de Eventos

```typescript
// En generateStabilityEventsForSession
// Agregar parámetro force
export async function generateStabilityEventsForSession(
    sessionId: string,
    force: boolean = false
): Promise<EventoDetectado[]> {
    // ...
    if (!force && count > 0) {
        // Saltar si ya existen
    }
    // ...
}
```

### 3. Script de Regeneración Masiva

Crear script para regenerar eventos/segmentos/violaciones para todas las sesiones:

```typescript
// scripts/regenerar-datos-sesiones.ts
// Regenera eventos, segmentos y violaciones para todas las sesiones
```

## 📊 Checklist de Verificación

- [ ] ¿Se están guardando todas las sesiones?
- [ ] ¿Se están generando eventos para todas las sesiones?
- [ ] ¿Se están generando segmentos para todas las sesiones?
- [ ] ¿Se están generando violaciones para todas las sesiones?
- [ ] ¿Los límites de API están ocultando datos?
- [ ] ¿Hay errores en los logs del post-procesamiento?
- [ ] ¿Los filtros de geocercas están funcionando correctamente?

## 🚀 Próximos Pasos

1. Ejecutar script de diagnóstico: `npx tsx src/scripts/diagnostico-completo-sistema.ts`
2. Revisar logs del backend durante la subida
3. Verificar que el post-procesamiento se ejecuta
4. Corregir límites en APIs
5. Crear script de regeneración si es necesario


