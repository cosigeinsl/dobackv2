# 🔴 CAUSA RAÍZ IDENTIFICADA: DOBACK024 - 20/11/2025

## 📊 Datos de la Auditoría

### Archivo Raw ROTATIVO
- ✅ Total de mediciones: 16,235
- ✅ Rotativo ON (estado 1 o 2): 7,429 (45.8%)
- ✅ Rotativo OFF (estado 0): 8,806 (54.2%)

### Base de Datos
**Sesión 3** (la más importante, 16:00-18:05):
- ✅ 10,834 mediciones de rotativo guardadas
- ✅ 7,288 mediciones con rotativo ON (67%)
- ❌ **PERO**: Solo genera Clave 1 (PARQUE) y Clave 5 (REGRESO)
- ❌ **FALTAN**: Clave 2 (EMERGENCIA) y Clave 3 (INCENDIO)

## 🐛 El Problema

### Código Actual en `OperationalKeyCalculator.ts`

```typescript:176-199:backend/src/services/OperationalKeyCalculator.ts
function determineOperationalKeyFromContext(params: {
    enParque: boolean;
    enTaller: boolean;
    movement: MovementState;
    rotativoState: number | null;
}): OperationalKey | null {
    if (params.enTaller && params.movement === 'stationary' && params.rotativoState !== 1) {
        return 0;
    }

    if (params.enParque) {
        return 1;  // ← PROBLEMA: SIEMPRE retorna 1 cuando está en parque
    }

    if (params.rotativoState === null) {
        return null;  // ← PROBLEMA: Debería retornar 5 en lugar de null
    }

    if (params.rotativoState > 0) {
        return params.movement === 'moving' ? 2 : 3;
    }

    return 5;
}
```

### Problemas Identificados

#### Problema 1: Prioridad de PARQUE
**Línea 186-188**: Cuando el vehículo está dentro de la geocerca PARQUE, **SIEMPRE** retorna clave 1, sin importar si el rotativo está encendido.

**Escenario real**:
1. Vehículo sale del parque con rotativo encendido (09:30:00)
2. GPS tarda algunos segundos en actualizar posición
3. Durante esos segundos, el sistema detecta:
   - `enParque = true` (todavía dentro del radio del parque)
   - `rotativoState = 1` (rotativo ON)
4. **Resultado**: Asigna Clave 1 (PARQUE) en lugar de Clave 2 (EMERGENCIA)

#### Problema 2: `rotativoState === null`
**Línea 190-191**: Cuando no hay medición de rotativo cercana, retorna `null` en lugar de asumir clave 5.

**Escenario real**:
1. Vehículo fuera del parque
2. No hay medición de rotativo en los últimos 5 minutos
3. **Resultado**: `rotativoState = null` → `clave = null` → No se genera segmento

### Timeout de Retención de Estado Rotativo

```typescript:99-100:backend/src/services/OperationalKeyCalculator.ts
const ROTATIVO_STATE_HOLD_MS_ON = 5 * 60 * 1000;  // 5 minutos
const ROTATIVO_STATE_HOLD_MS_OFF = 12 * 60 * 60 * 1000;  // 12 horas
```

**Línea 380-387** aplicación del timeout:
```typescript
let rotativoState: number | null = null;
if (lastRotativoState) {
    const diffMs = measurement.timestamp.getTime() - lastRotativoState.timestamp.getTime();
    const holdMs = lastRotativoState.state > 0 ? ROTATIVO_STATE_HOLD_MS_ON : ROTATIVO_STATE_HOLD_MS_OFF;
    if (diffMs <= holdMs && diffMs >= 0) {
        rotativoState = lastRotativoState.state;
    }
}
```

**Problema**: Si la última medición de rotativo fue hace más de 5 minutos y estaba ON, `rotativoState` se establece en `null` aunque el rotativo siga encendido.

## ✅ Soluciones Propuestas

### Solución 1: Ajustar Prioridad de Claves

**Cambiar la lógica para dar prioridad al rotativo ON**:

```typescript
function determineOperationalKeyFromContext(params: {
    enParque: boolean;
    enTaller: boolean;
    movement: MovementState;
    rotativoState: number | null;
}): OperationalKey | null {
    // ✅ CORRECCIÓN 1: Verificar rotativo ON ANTES de parque
    // Si el rotativo está encendido, es emergencia o incendio (clave 2 o 3)
    if (params.rotativoState === 1) {
        return params.movement === 'moving' ? 2 : 3;
    }

    // Taller tiene prioridad si está parado sin rotativo
    if (params.enTaller && params.movement === 'stationary' && params.rotativoState !== 1) {
        return 0;
    }

    // Parque si está dentro y rotativo OFF o null
    if (params.enParque) {
        return 1;
    }

    // ✅ CORRECCIÓN 2: Si rotativo es null, asumir clave 5
    // (fuera de parque sin información de rotativo)
    if (params.rotativoState === null) {
        return 5;  // Regreso o fuera de parque sin rotativo
    }

    // Si rotativo está OFF (state = 0), es clave 5
    if (params.rotativoState === 0) {
        return 5;
    }

    // Fallback (no debería llegar aquí)
    return null;
}
```

### Solución 2: Aumentar Timeout de Retención

**Cambiar timeout de 5 minutos a 10-15 minutos para rotativo ON**:

```typescript
const ROTATIVO_STATE_HOLD_MS_ON = 15 * 60 * 1000;  // 15 minutos (antes: 5)
const ROTATIVO_STATE_HOLD_MS_OFF = 12 * 60 * 60 * 1000;  // 12 horas (sin cambio)
```

### Solución 3: Mejorar Logging

**Añadir logs para diagnosticar**:

```typescript
logger.debug('🔍 Determinando clave operacional', {
    timestamp: measurement.timestamp,
    enParque: geofenceContext.enParque,
    enTaller: geofenceContext.enTaller,
    movement,
    rotativoState,
    lastRotativoTimestamp: lastRotativoState?.timestamp,
    diffMs: lastRotativoState ? measurement.timestamp.getTime() - lastRotativoState.timestamp.getTime() : null,
    claveAsignada: clave
});
```

## 📋 Plan de Corrección

1. **Modificar `determineOperationalKeyFromContext`**:
   - Dar prioridad al rotativo ON
   - Cambiar `return null` por `return 5` cuando `rotativoState === null`

2. **Aumentar timeout de retención**:
   - De 5 minutos a 15 minutos para rotativo ON

3. **Regenerar segmentos**:
   - Ejecutar `generateOperationalSegments()` para las 3 sesiones del 20/11

4. **Verificar resultados**:
   - Consultar BD para confirmar claves 2 y 3
   - Calcular % rotativo manualmente
   - Verificar que sea ≈51.4%

5. **Invalidar caché**:
   - Limpiar caché de KPIs del frontend

6. **Testing**:
   - Recargar panel de control
   - Verificar que muestre 51.4%

## 🎯 Resultado Esperado

**Antes de la corrección** (actual):
- Clave 1 (PARQUE): 137 min
- Clave 5 (REGRESO): 120 min
- % Rotativo: 0.0%

**Después de la corrección** (esperado):
- Clave 1 (PARQUE): ~31 min
- Clave 2 (EMERGENCIA): ~53 min
- Clave 3 (INCENDIO): ~59 min
- Clave 5 (REGRESO): ~106 min
- % Rotativo: **51.4%** ✅

---

**Fecha Identificación**: 2025-11-23
**Archivos Afectados**:
- `backend/src/services/OperationalKeyCalculator.ts` (líneas 176-199, 99-100)
**Sesiones Afectadas**:
- `90b56ebb-c9a4-44c1-aae8-20f05c810e63`
- `8e04ceb5-4d2d-40fc-bd5f-9edb2dc9534a`
- `731227d0-1554-4360-9ff0-19b791836dc3`

