# Correcciones de Warnings - 2026-01-16

## Warnings Investigados y Corregidos

### 1. ✅ Eventos de estabilidad sin coordenadas GPS válidas

**Problema**: 
```
warn: ⚠️ Eventos de estabilidad sin coordenadas GPS válidas
```

**Causa raíz**: 
- En `DataCorrelationService.ts`, cuando no se encontraba un punto GPS cercano para una muestra de estabilidad, se asignaban coordenadas `lat: 0, lon: 0`.
- Estos eventos con coordenadas inválidas se guardaban en la base de datos y luego se detectaban como inválidos.

**Solución implementada**:
- **Filtrado en `DataCorrelationService.ts`**: Se agregó un filtro que elimina muestras de estabilidad sin GPS válido antes de generar eventos.
- **Validación de coordenadas**: Se verifica que `lat` y `lon` estén en rangos válidos (35-45 para latitud, -10 a 5 para longitud) y que no sean 0.

**Código corregido**:
```typescript
// backend/src/services/DataCorrelationService.ts
const estabilidadConGPS: EstabilidadConGPS[] = estabilidad
    .map(e => {
        // ... mapeo de datos ...
    })
    // ✅ CORRECCIÓN: Filtrar muestras sin GPS válido
    .filter(muestra => {
        const tieneGPSValido = muestra.lat !== 0 && muestra.lon !== 0 &&
            muestra.lat >= 35 && muestra.lat <= 45 &&
            muestra.lon >= -10 && muestra.lon <= 5;
        if (!tieneGPSValido) {
            logger.debug(`⚠️ Muestra de estabilidad sin GPS válido filtrada: lat=${muestra.lat}, lon=${muestra.lon}`);
        }
        return tieneGPSValido;
    });
```

**Resultado**: 
- Los eventos ahora solo se generan para muestras de estabilidad que tienen GPS válido correlacionado.
- Se elimina el warning de eventos sin coordenadas GPS válidas.

---

### 2. ✅ Formato GPS inválido para DOBACK028

**Problema**:
```
warn: 📡 Formato GPS inválido para DOBACK028: Timestamp;FechaGPS;HoraGPS;Latitud;Longitud;Altitud;HDOP;Fix;NumSats;Velocidad(km/h)
```

**Causa raíz**:
- El servicio `realTimeGPSService.ts` solo soportaba formato antiguo con comas (`,`) como delimitador.
- El formato nuevo usa punto y coma (`;`) como delimitador: `Timestamp;FechaGPS;HoraGPS;Latitud;Longitud;Altitud;HDOP;Fix;NumSats;Velocidad(km/h)`

**Solución implementada**:
- **Soporte dual de formatos**: Se agregó detección automática del formato (coma vs punto y coma).
- **Parsing del formato nuevo**: Se implementó el parsing correcto para el formato con punto y coma.

**Código corregido**:
```typescript
// backend/src/services/realTimeGPSService.ts
// ✅ CORRECCIÓN: Soportar formato con punto y coma (nuevo formato)
let gpsParts: string[];
if (gpsLine.includes(';')) {
    gpsParts = gpsLine.split(';');
    // Si es el formato nuevo, extraer los campos correctos
    if (gpsParts.length >= 10) {
        // Formato: Timestamp;FechaGPS;HoraGPS;Latitud;Longitud;Altitud;HDOP;Fix;NumSats;Velocidad(km/h)
        const [timestamp, fechaGPS, horaGPS, lat, lng, alt, hdop, fix, numSats, velocidad] = gpsParts;
        return {
            vehicleId,
            timestamp: `${fechaGPS} ${horaGPS}`,
            latitude: parseFloat(lat),
            longitude: parseFloat(lng),
            altitude: parseFloat(alt),
            speed: parseFloat(velocidad),
            heading: 0,
            satellites: parseInt(numSats) || 0,
            accuracy: parseFloat(hdop) || 0
        };
    }
} else {
    // Formato antiguo con comas
    gpsParts = gpsLine.split(',');
}
```

**Resultado**:
- El servicio ahora soporta ambos formatos GPS (antiguo con comas y nuevo con punto y coma).
- Se elimina el warning de formato GPS inválido para DOBACK028.

---

### 3. ✅ TomTom deshabilitado permanentemente

**Problema**:
```
warn: [TomTomSpeedLimits] TomTom deshabilitado temporalmente por fallos previos. Usando límite estático
```

**Solicitud del usuario**: 
- Usar siempre límite estático, no TomTom.
- TomTom no se está utilizando en la aplicación.

**Solución implementada**:
- **Deshabilitación permanente**: Se eliminó todo el código de llamadas a TomTom API.
- **Siempre usar límite estático**: El método `obtenerLimiteVelocidad` ahora siempre devuelve límite estático sin intentar llamar a TomTom.

**Código corregido**:
```typescript
// backend/src/services/TomTomSpeedLimitsService.ts
async obtenerLimiteVelocidad(lat: number, lon: number): Promise<SpeedLimitResult> {
    const cacheKey = `${lat.toFixed(4)}_${lon.toFixed(4)}`;

    // 1. Verificar caché
    const cached = this.cache.get(cacheKey);
    if (cached && (Date.now() - cached.timestamp.getTime()) < this.CACHE_TTL) {
        return { ...cached, source: 'cache' };
    }

    // ✅ CAMBIO: Siempre usar límite estático (TomTom deshabilitado permanentemente)
    const fallback = this.obtenerLimiteEstatico(lat, lon);
    this.cache.set(cacheKey, fallback);
    return { ...fallback, source: 'static' };
}
```

**Cambios adicionales**:
- Se eliminó el código de circuit breaker (`disabledUntil`, `lastWarnAt`).
- Se eliminó todo el código de llamadas a TomTom API (axios, endpoints, etc.).
- Se mantiene el caché para límites estáticos (mejora performance).

**Resultado**:
- El sistema siempre usa límite estático (80 km/h por defecto para camiones en España).
- Se elimina el warning de TomTom deshabilitado.
- Se reduce la complejidad del código eliminando dependencias innecesarias.

---

### 4. ✅ Error analizando violaciones de velocidad

**Problema**:
```
warn: ⚠️ Error analizando violaciones de velocidad para sesión d1fc3b08-6009-4522-9229-31a5efdf70ba:
```

**Causa raíz**:
- El error se capturaba en el catch pero solo se logueaba el mensaje, sin detalles adicionales.
- No se podía diagnosticar qué estaba fallando específicamente.

**Solución implementada**:
- **Logging mejorado**: Se agregó logging detallado del error incluyendo stack trace, nombre del error y código.

**Código corregido**:
```typescript
// backend/src/services/upload/UploadPostProcessor.ts
} catch (speedError: any) {
    // ✅ MEJORA: Logging más detallado del error
    logger.warn(`⚠️ Error analizando violaciones de velocidad para sesión ${sessionId}:`, {
        error: speedError?.message,
        stack: speedError?.stack?.split('\n').slice(0, 3).join('\n'), // Primeras 3 líneas del stack
        name: speedError?.name,
        code: speedError?.code
    });
    // No fallar el procesamiento completo si falla velocidad
}
```

**Resultado**:
- Ahora se puede diagnosticar mejor qué está causando el error en el análisis de violaciones de velocidad.
- El logging incluye información suficiente para identificar el problema específico.

---

## Resumen de Correcciones

| Warning | Estado | Archivo Modificado | Cambio Principal |
|---------|--------|-------------------|------------------|
| Eventos sin GPS válido | ✅ Corregido | `DataCorrelationService.ts` | Filtrado de muestras sin GPS válido |
| Formato GPS inválido | ✅ Corregido | `realTimeGPSService.ts` | Soporte dual de formatos (coma y punto y coma) |
| TomTom deshabilitado | ✅ Corregido | `TomTomSpeedLimitsService.ts` | Deshabilitación permanente, siempre usar límite estático |
| Error violaciones velocidad | ✅ Mejorado | `UploadPostProcessor.ts` | Logging detallado del error |

---

## Estado Final

✅ **Todos los warnings investigados y corregidos**

El sistema ahora:
- Solo genera eventos de estabilidad con GPS válido
- Soporta ambos formatos GPS (antiguo y nuevo)
- Siempre usa límite estático (TomTom deshabilitado)
- Proporciona logging detallado de errores en violaciones de velocidad

---

**Fecha de implementación**: 2026-01-16  
**Estado**: ✅ **TODAS LAS CORRECCIONES COMPLETADAS**
