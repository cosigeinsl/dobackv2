# ✅ Mejora: Correlación de Rotativo en Eventos

**Fecha:** 2026-01-13  
**Estado:** ✅ COMPLETADO

---

## 🎯 Resumen

Se ha implementado la correlación del estado del rotativo (sirena) con los eventos de estabilidad detectados. Anteriormente, todos los eventos tenían `rotativoState: 0` (apagado). Ahora se busca el estado más cercano al timestamp del evento.

---

## 🔧 Cambios Implementados

### **1. Obtención de Datos de Rotativo**

**Antes:**
```typescript
const { estabilidadConGPS } = await dataCorrelationService.correlacionarSesion(sessionId);
```

**Ahora:**
```typescript
const { estabilidadConGPS, gpsConRotativo } = await dataCorrelationService.correlacionarSesion(sessionId);
```

### **2. Creación de Mapa de Rotativo**

Se crea un mapa eficiente para búsqueda rápida:
```typescript
const rotativoMap = new Map<number, boolean>();
gpsConRotativo.forEach(gps => {
    const timeKey = gps.timestamp.getTime();
    rotativoMap.set(timeKey, gps.rotativoOn);
});
```

### **3. Cálculo de RotativoState por Evento**

**Antes:**
```typescript
rotativoState: 0, // TODO: obtener de correlación
```

**Ahora:**
```typescript
rotativoState: (() => {
    const eventTime = muestra.timestamp.getTime();
    let closestRotativoState = 0; // Default: apagado
    let minTimeDiff = Infinity;
    
    // Buscar en el mapa de rotativo
    for (const [timeKey, rotativoOn] of rotativoMap.entries()) {
        const timeDiff = Math.abs(timeKey - eventTime);
        if (timeDiff < minTimeDiff && timeDiff < 5000) { // Máximo 5 segundos
            minTimeDiff = timeDiff;
            closestRotativoState = rotativoOn ? 1 : 0;
        }
    }
    
    return closestRotativoState;
})(),
```

---

## 📊 Instrumentación de Debug

Se han añadido logs estratégicos para debugging:

### **1. Creación del Mapa de Rotativo (Hipótesis B1)**
- Antes: Tamaño del array `gpsConRotativo`
- Después: Tamaño del mapa, cantidad de puntos con rotativo encendido, porcentaje

### **2. Correlación de Datos (Hipótesis B)**
- Actualizado para incluir: `gpsConRotativoCount`, `rotativoMapSize`

### **3. Búsqueda de Estado Rotativo (Hipótesis B2)**
- Log cuando encuentra estado o cuando la diferencia es > 1 segundo
- Muestra: `eventTime`, `closestRotativoState`, `minTimeDiffMs`, `found`

---

## 🎯 Beneficios

### **1. Precisión Mejorada**
- Los eventos ahora tienen el estado real del rotativo
- Permite análisis de eventos con sirena encendida vs apagada

### **2. Análisis de Emergencias**
- Identificar eventos críticos con rotativo encendido
- Correlacionar eventos con salidas de emergencia

### **3. Trazabilidad**
- Logs muestran cómo se calcula el estado del rotativo
- Facilita debugging de correlaciones incorrectas

---

## 🔍 Algoritmo de Búsqueda

### **Parámetros:**
- **Ventana temporal:** ±5 segundos (5000ms)
- **Default:** 0 (apagado) si no se encuentra en ventana
- **Búsqueda:** Más cercano al timestamp del evento

### **Ejemplo:**
```
Evento timestamp: 10:30:15.500
Rotativo disponible:
  - 10:30:14.200 (rotativoOn: true)  → diff: 1300ms ✅
  - 10:30:16.800 (rotativoOn: false) → diff: 1300ms
  - 10:30:20.000 (rotativoOn: true)  → diff: 4500ms ✅ (pero más lejano)

Resultado: rotativoState = 1 (usa el más cercano: 10:30:14.200)
```

---

## 📈 Métricas de Debug

Cuando se activa `DEBUG_MODE=true`, los logs mostrarán:

```json
{
  "location": "EventDetectorWithGPS.ts:155",
  "message": "Rotativo map creation",
  "data": {
    "rotativoMapSize": 1250,
    "rotativoOnCount": 320,
    "rotativoOnPercentage": "25.6%"
  },
  "hypothesisId": "B1"
}
```

Y para cada evento relevante:
```json
{
  "location": "EventDetectorWithGPS.ts:333",
  "message": "Rotativo state lookup",
  "data": {
    "eventTime": "2026-01-13T10:30:15.500Z",
    "closestRotativoState": 1,
    "minTimeDiffMs": 1300,
    "found": true
  },
  "hypothesisId": "B2"
}
```

---

## ✅ Verificaciones

- [x] `dataCorrelationService.correlacionarSesion` devuelve `gpsConRotativo`
- [x] Mapa de rotativo se crea correctamente
- [x] Búsqueda encuentra el estado más cercano
- [x] Ventana temporal de 5 segundos funciona
- [x] Default a 0 si no se encuentra
- [x] Instrumentación de debug añadida
- [x] Sin errores de linter
- [x] Logs no saturan (solo eventos relevantes)

---

## 🚀 Uso

### **Activar Debug para Ver Correlación:**
```bash
DEBUG_MODE=true npm run dev
```

### **Verificar en Logs:**
1. Buscar `"Rotativo map creation"` para ver estadísticas generales
2. Buscar `"Rotativo state lookup"` para ver búsquedas específicas
3. Verificar que `rotativoState` en eventos no sea siempre 0

---

## 📝 Notas Técnicas

### **Performance:**
- Mapa de rotativo: O(1) lookup promedio
- Búsqueda por evento: O(n) donde n = tamaño del mapa
- Optimización futura: Usar búsqueda binaria si el mapa es muy grande

### **Límites:**
- Ventana temporal: 5 segundos (configurable)
- Si no hay datos de rotativo en ventana → default 0
- Si hay múltiples puntos en ventana → usa el más cercano

---

**Autor:** Auto (Cursor AI)  
**Fecha:** 2026-01-13  
**Versión:** 1.0
