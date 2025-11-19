# 🔍 PROBLEMA: matcheddistance en BD es 0.00

**Fecha**: 2025-11-18  
**Problema**: `matcheddistance` en BD es 0.00 cuando archivos muestran 2,700.91 km

---

## 🔍 ANÁLISIS

### Hallazgos

1. **Parser GPS funciona correctamente**:
   - ✅ Archivos GPS se parsean correctamente (formato 9 y 10 campos)
   - ✅ Distancia desde archivos: 2,700.91 km

2. **BD muestra 0.00 km**:
   - ⚠️ Campo `matcheddistance` en sesiones es null o 0
   - ⚠️ No se está calculando durante el procesamiento de archivos

### Causa Raíz

**El campo `matcheddistance` solo se actualiza cuando se procesa la ruta con `RouteProcessorService`**:

```typescript
// backend/src/services/geoprocessing/RouteProcessorService.ts
await prisma.session.update({
    where: { id: sessionId },
    data: {
        matcheddistance: finalDistance,
        matchedduration: finalDuration,
        matchedgeometry: geometryPayload ? JSON.stringify(geometryPayload) : null,
        matchedconfidence: matchedRoute.confidence,
        processingversion: PROCESSING_VERSION
    }
});
```

**Problema**: 
- Cuando se crean sesiones en `UnifiedFileProcessorV2.ts`, **NO se calcula `matcheddistance`**
- Solo se calcula si se llama explícitamente a `RouteProcessorService.processSession()`
- Esto no ocurre automáticamente después de subir archivos

### Flujo Actual

1. **Subida de archivos** → `UnifiedFileProcessorV2.procesarGrupo()`
2. **Creación de sesiones** → `guardarSesion()` (sin `matcheddistance`)
3. **Post-procesamiento** → `UploadPostProcessor.processSession()` (genera eventos, segmentos, geocercas)
4. **❌ NO se calcula `matcheddistance`** → Solo se calcula si se llama a `RouteProcessorService`

---

## ✅ SOLUCIÓN PROPUESTA

### Opción 1: Calcular distancia durante creación de sesión

Modificar `UnifiedFileProcessorV2.guardarSesion()` para calcular distancia desde GPS:

```typescript
// Calcular distancia desde GPS después de insertar mediciones
const gpsPoints = session.gpsMeasurements || [];
let totalDistance = 0;

if (gpsPoints.length > 1) {
    for (let i = 1; i < gpsPoints.length; i++) {
        const prev = gpsPoints[i - 1];
        const curr = gpsPoints[i];
        
        // Aplicar filtros (Madrid, satélites, saltos)
        if (/* filtros válidos */) {
            const distance = haversineDistance(prev.lat, prev.lon, curr.lat, curr.lon);
            if (distance <= 10) { // Filtrar saltos > 10 km
                totalDistance += distance;
            }
        }
    }
}

// Actualizar sesión con distancia calculada
await prisma.session.update({
    where: { id: dbSession.id },
    data: { matcheddistance: totalDistance * 1000 } // Convertir km a metros
});
```

### Opción 2: Calcular distancia en post-procesamiento

Modificar `UploadPostProcessor.processSession()` para calcular distancia:

```typescript
// Calcular distancia desde GPS
const gpsPoints = await prisma.gpsMeasurement.findMany({
    where: { sessionId },
    orderBy: { timestamp: 'asc' }
});

// Calcular distancia con filtros
const distance = calculateDistanceFromGPS(gpsPoints);

// Actualizar sesión
await prisma.session.update({
    where: { id: sessionId },
    data: { matcheddistance: distance * 1000 }
});
```

### Opción 3: Script de recálculo

Crear script para recalcular `matcheddistance` para sesiones existentes:

```typescript
// backend/src/scripts/recalcular-matcheddistance.ts
async function recalcularMatchedDistance(sessionId: string) {
    const gpsPoints = await prisma.gpsMeasurement.findMany({
        where: { sessionId },
        orderBy: { timestamp: 'asc' }
    });
    
    // Calcular distancia con filtros
    const distance = calculateDistanceFromGPS(gpsPoints);
    
    // Actualizar sesión
    await prisma.session.update({
        where: { id: sessionId },
        data: { matcheddistance: distance * 1000 }
    });
}
```

---

## 📋 RECOMENDACIÓN

**Opción 2** es la más adecuada porque:
- ✅ No modifica el flujo de creación de sesiones (más rápido)
- ✅ Se ejecuta automáticamente después de subir archivos
- ✅ Usa la misma lógica de filtros que el sistema
- ✅ No requiere cambios en `UnifiedFileProcessorV2`

---

**Estado**: Problema identificado. Solución propuesta.

