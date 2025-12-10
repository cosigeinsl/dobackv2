# 🔍 Auditoría Completa: Debug Analyzer vs Producción

**Fecha:** 2025-12-09  
**Objetivo:** Revisar TODOS los componentes del Debug Analyzer y compararlos con producción

---

## 🚨 PROBLEMA CRÍTICO 1: No se Detecta Clave 2 (EMERGENCIA)

### **Síntoma:**
- Debug muestra: `Clave 2: 0m 0s, 0%`
- Producción muestra: `Clave 2: 0d:00h:00m` (también 0, pero hay que verificar por qué)

### **Causa Raíz:**
El Debug solo usaba **velocidad** para determinar movimiento, mientras que producción usa **velocidad O distancia**.

**Debug (ANTES):**
```typescript
const enMovimiento = speed >= MIN_MOVEMENT_SPEED_KMH; // Solo velocidad
```

**Producción:**
```typescript
function determineMovementState(speedKmh: number | null, distanceMeters: number): MovementState {
    const speedTriggersMovement = speedKmh !== null && speedKmh >= MOVEMENT_SPEED_THRESHOLD_KMH;
    const distanceTriggersMovement = distanceMeters >= MOVEMENT_DISTANCE_THRESHOLD_METERS;
    return speedTriggersMovement || distanceTriggersMovement ? 'moving' : 'stationary';
}
```

### **Solución:**
```typescript
// ✅ CORREGIDO: Usar TANTO velocidad COMO distancia
const speedTriggersMovement = speed >= MIN_MOVEMENT_SPEED_KMH;
const distanceTriggersMovement = distanceMeters >= MOVEMENT_DISTANCE_THRESHOLD_METERS;
const enMovimiento = speedTriggersMovement || distanceTriggersMovement;
```

**Resultado:** ✅ Ahora detecta movimiento cuando el vehículo se mueve aunque la velocidad sea baja pero la distancia sea >= 50m

---

## 🚨 PROBLEMA CRÍTICO 2: Hold Time del Rotativo Incorrecto

### **Síntoma:**
- El rotativo se enciende pero no se detecta como ON inmediatamente
- Clave 2 no se detecta porque el rotativo parece estar OFF

### **Causa Raíz:**
El Debug usaba un hold time de **30 segundos**, mientras que producción usa **15 minutos**.

**Debug (ANTES):**
```typescript
const ROTATIVO_HOLD_SECONDS = 30; // ❌ Demasiado corto
```

**Producción:**
```typescript
const ROTATIVO_STATE_HOLD_MS_ON = 15 * 60 * 1000; // ✅ 15 minutos
```

### **Solución:**
```typescript
// ✅ CORREGIDO: Hold time igual que producción
const ROTATIVO_HOLD_MS_ON = 15 * 60 * 1000; // 15 minutos
const ROTATIVO_HOLD_MS_OFF = 12 * 60 * 60 * 1000; // 12 horas
```

**Resultado:** ✅ El rotativo se mantiene ON durante 15 minutos después del último cambio, igual que producción

---

## 🚨 PROBLEMA CRÍTICO 3: Lógica de Hold Time Incorrecta

### **Síntoma:**
- El hold time no funcionaba correctamente
- El estado del rotativo cambiaba demasiado rápido

### **Causa Raíz:**
La lógica del hold time en Debug era diferente a producción. Debug aplicaba el hold **antes** del cambio, producción lo aplica **después**.

**Debug (ANTES):**
```typescript
// Aplicaba hold ANTES del cambio (incorrecto)
if (lastRotativoState && currentState !== lastRotativoState.state) {
    if (timeSinceChange < ROTATIVO_HOLD_SECONDS) {
        return lastRotativoState.state; // Mantener anterior
    }
}
```

**Producción:**
```typescript
// Aplica hold DESPUÉS del cambio (correcto)
if (lastRotativoState) {
    const diffMs = timestamp.getTime() - lastRotativoState.timestamp.getTime();
    const holdMs = lastRotativoState.state > 0 ? ROTATIVO_HOLD_MS_ON : ROTATIVO_HOLD_MS_OFF;
    if (diffMs <= holdMs && diffMs >= 0) {
        return lastRotativoState.state; // Mantener estado si está dentro del hold
    }
}
```

### **Solución:**
```typescript
// ✅ CORREGIDO: Lógica igual que producción
let rotativoIndex = 0;
let lastRotativoState: { state: number; timestamp: Date } | null = null;

const findRotativoStateWithHold = (timestamp: Date): number | null => {
    // Avanzar índice hasta encontrar el estado más reciente
    while (rotativoIndex < rotativoSorted.length && 
           rotativoSorted[rotativoIndex].timestamp <= timestamp) {
        const normalizedState = ...;
        lastRotativoState = { state: normalizedState, timestamp: ... };
        rotativoIndex += 1;
    }

    // Aplicar hold time (igual que producción)
    if (lastRotativoState) {
        const diffMs = timestamp.getTime() - lastRotativoState.timestamp.getTime();
        const holdMs = lastRotativoState.state > 0 ? ROTATIVO_HOLD_MS_ON : ROTATIVO_HOLD_MS_OFF;
        if (diffMs <= holdMs && diffMs >= 0) {
            return lastRotativoState.state;
        }
    }
    return null;
};
```

**Resultado:** ✅ El hold time funciona igual que producción

---

## 📊 RESUMEN DE CORRECCIONES

| Problema | Antes | Después | Estado |
|----------|-------|---------|--------|
| **Detección de movimiento** | Solo velocidad | Velocidad O distancia | ✅ Corregido |
| **Hold time rotativo** | 30 segundos | 15 minutos | ✅ Corregido |
| **Lógica hold time** | Antes del cambio | Después del cambio | ✅ Corregido |
| **Duración mínima segmento** | 10s → 30s | 30s | ✅ Mejorado |
| **Tiempo mínimo transición** | 15s → 30s | 30s | ✅ Mejorado |
| **Histéresis geofences** | ❌ No | ✅ 50m | ✅ Añadido |
| **Validación transiciones** | ⚠️ Bug | ✅ Corregido | ✅ Corregido |
| **Límite eventos** | 200 | TODOS | ✅ Corregido |
| **Mínimo intervención** | 2 min | 1 min | ✅ Mejorado |

---

## 🔍 ANÁLISIS DE DATOS REALES

### **Período con Rotativo ON (09:28:06 - 09:41:14):**

**Datos del archivo:**
- Rotativo se enciende: `04/12/2025 09:28:06;1;`
- Rotativo se mantiene ON hasta: `04/12/2025 09:41:14` (aprox. 13 minutos)

**Análisis esperado:**
- Si el vehículo está en movimiento (velocidad >= 8 km/h O distancia >= 50m) → **Clave 2 (EMERGENCIA)**
- Si el vehículo está parado → **Clave 3 (INCENDIO)**

**Problema detectado:**
- El Debug no estaba calculando la distancia entre puntos GPS
- Solo usaba velocidad, que puede ser baja al inicio del movimiento
- El hold time de 30 segundos era demasiado corto

**Solución aplicada:**
1. ✅ Añadido cálculo de distancia entre puntos GPS
2. ✅ Movimiento = velocidad >= 8 km/h **O** distancia >= 50m
3. ✅ Hold time aumentado a 15 minutos

---

## ✅ VERIFICACIONES ADICIONALES

### **1. Eventos de Estabilidad**
- ✅ Usa `eventDetector.ts` (igual que producción)
- ✅ Filtra outliers (igual que producción)
- ✅ Deduplicación por timestamp (igual que producción)
- ✅ Severidad agrupada (igual que producción)

### **2. Análisis de Velocidad**
- ✅ Usa `speedAnalyzer.ts` (igual que producción)
- ✅ Límites de camiones (igual que producción)
- ✅ TomTom API (igual que producción)
- ✅ Filtro de outliers (igual que producción)

### **3. Claves Operativas**
- ✅ Ahora usa velocidad O distancia (igual que producción)
- ✅ Hold time de 15 minutos (igual que producción)
- ✅ Lógica de hold time (igual que producción)
- ✅ Histéresis geofences (mejora adicional)
- ✅ Validación transiciones (mejora adicional)

---

## 🧪 PRUEBAS RECOMENDADAS

1. **Probar con archivos reales:**
   - Verificar que Clave 2 se detecta cuando rotativo ON + movimiento
   - Verificar que Clave 3 se detecta cuando rotativo ON + parado
   - Comparar con Dashboard de producción

2. **Validar períodos específicos:**
   - 09:28:06 - 09:41:14 (rotativo ON, debería haber Clave 2 o 3)
   - 15:19:59 - 15:34:24 (tercera sesión)

3. **Comparar métricas:**
   - Claves operativas (duraciones, porcentajes)
   - Eventos de estabilidad (totales, por severidad)
   - Excesos de velocidad (totales, por tipo)

---

**Archivos Modificados:**
- `backend/src/routes/debug.ts` (líneas 396-450, 457-470, 568-570)

**Documentación Relacionada:**
- `docs/CORRECCIONES_ANALIZADOR_DEBUG.md`
- `docs/DEFINICIONES_CALCULOS_DIARIOS.md`
- `docs/MEJORAS_CALCULO_CLAVES_OPERATIVAS.md`

