# 📊 Análisis de Viabilidad: StabilometreHUD

## ✅ **RESUMEN EJECUTIVO**

**Es totalmente posible implementar el StabilometreHUD** con las siguientes consideraciones:

### **Ventajas:**
- ✅ Los datos necesarios (SI) están disponibles en el sistema
- ✅ La arquitectura actual permite la integración sin cambios mayores
- ✅ La lógica de dominio es determinista y fácil de implementar

### **Desafíos Críticos:**
- ⚠️ **BLOQUEADOR REAL**: El SI solo está disponible cuando hay eventos de estabilidad (`currentInstant.stability?.si`)
- ⚠️ Para funcionar correctamente, necesitamos SI en **cada instante** del timeline
- ⚠️ **NO interpolar desde eventos** (falsea la señal) - solo desde mediciones o mostrar "NO DATA"
- ⚠️ **LEDs son acumulativos** (barra de riesgo), no solo uno activo

---

## 🔍 **ANÁLISIS TÉCNICO**

### **1. Datos Disponibles Actualmente**

#### **En el Timeline:**
```typescript
interface TimelinePoint {
    // ... otros campos ...
    stability?: {
        tipo: string;
        severidad: string;
        si?: number;  // ⚠️ Solo disponible cuando hay evento
    };
}
```

#### **En la Base de Datos:**
- `StabilityMeasurement.si` existe para cada medición (timestamp)
- Los eventos de estabilidad tienen `details.si`
- **Problema**: El timeline solo incluye `stability` cuando hay un evento detectado

### **2. Solución Propuesta (CORREGIDA)**

#### **Opción A: Modificar Backend (OBLIGATORIO - NO HAY FALLBACK REAL)**

**⚠️ CRÍTICO: NO usar Map exacto por timestamp - GPS y measurements no coinciden al milisegundo.**

**Decisión de arquitectura:**
1. ~~**SI embebido en cada TimelinePoint**~~ (descartado: payload más grande, menos escalable)
2. **Canal separado de SI** (payload más eficiente, requiere consulta por tiempo)

**✅ DECISIÓN OFICIAL: Canal Separado**

**Razones:**
- Timeline ya puede ser pesado (muchos puntos por día)
- SI puede muestrearse a diferente frecuencia que GPS
- Separación de responsabilidades más limpia
- Escalable si en el futuro necesitamos más canales temporales

**Implementación (Canal Separado):**
```typescript
// En generateTimelineFromSessions:
// 1. Cargar StabilityMeasurements ordenados por timestamp (una sola query)
// 2. Para cada punto GPS, hacer JOIN TEMPORAL:
//    - Buscar measurement más cercano dentro de maxGapMs (ej. 2s)
//    - Si no hay measurement a ≤ maxGapMs → si = null → HUD "NO DATA"
// 3. Crear serie temporal SI: Array<{ tMs: number; si: number | null }>
// 4. Añadir siSeries al TimelineResult

interface TimelineResult {
    timeline: TimelinePoint[];
    siSeries: Array<{ tMs: number; si: number | null }>; // Serie temporal alineada
    // ...
}
```

**Join Temporal (previous-within-gap):**
```typescript
// Política de tolerancia (configurable):
const DEFAULT_MAX_GAP_MS = 2000; // 2 segundos (default)
// Configurable por constants / env / settings
// Logueable en debug para entender por qué aparece NO DATA

// Para cada punto GPS:
function findPreviousSIWithinGap(
    gpsTimeMs: number,
    measurements: Array<{ timestamp: Date; si: number }>,
    maxGapMs: number = DEFAULT_MAX_GAP_MS
): number | null {
    // Búsqueda binaria para encontrar último measurement ≤ gpsTimeMs
    // Estrategia: "previous" (last known value) - NO "nearest" (evita mirar al futuro)
    // Si gap > maxGapMs → retornar null (NO DATA)
    // Si gap ≤ maxGapMs → retornar si del measurement anterior más cercano
    // 
    // Ventajas sobre "nearest":
    // - No mira al futuro (causalidad temporal)
    // - Evita saltos visuales al hacer scrub
    // - Sensación más estable (como hardware real)
}
```

**Ventajas:**
- ✅ Datos precisos con tolerancia realista
- ✅ No requiere coincidencia exacta de timestamps
- ✅ Política clara de "NO DATA" cuando gap es demasiado grande
- ✅ Payload más eficiente (canal separado)
- ✅ Escalable para futuros canales temporales

**Desventajas:**
- ⚠️ Requiere búsqueda binaria en frontend (O(log n))
- ⚠️ Requiere modificación del backend

#### **Opción B: Canal Separado (ALTERNATIVA EFICIENTE)**

```typescript
// Backend entrega serie temporal SI separada
interface TimelineResult {
    timeline: TimelinePoint[];
    siSeries: Array<{ tMs: number; si: number }>; // Serie temporal alineada
    // ...
}

// Frontend consulta por tiempo (búsqueda binaria)
function getSIAtTime(tMs: number, siSeries: Array<{ tMs: number; si: number }>): number | null {
    // Búsqueda binaria O(log n)
}
```

**Ventajas:**
- ✅ Payload más eficiente
- ✅ Separación de responsabilidades
- ✅ Permite diferentes frecuencias de muestreo

**Desventajas:**
- ⚠️ Requiere búsqueda binaria en frontend
- ⚠️ Más complejo de implementar

#### **❌ Opción C: Interpolación desde Eventos (PROHIBIDA)**

**NO hacer esto:**
- Los eventos son esporádicos (SI < 50%)
- Falsea la señal (se "aplana" en zonas seguras)
- No representa el estado real del vehículo

**Política de "NO DATA":**
- **maxGapMs**: Tolerancia máxima entre GPS point y measurement (ej. 2s, 5s o 10s)
- Si no hay measurement a ≤ maxGapMs → `si = null` → HUD "NO DATA"
- **NUNCA inventar valores** (no usar 100% por defecto)

**Comportamiento UI/audio en "NO DATA":**
- LEDs en gris (apagados)
- Texto "NO DATA" visible
- Audio siempre OFF (no beep)
- Indicador visual de estado degradado

---

## 📐 **ARQUITECTURA PROPUESTA**

### **1. StabilometreDomain (Lógica Pura)**

**Ubicación:** `frontend/src/utils/stabilometre/domain.ts`

```typescript
export type BeepMode = 'NONE' | '1Hz' | '4Hz' | 'CONTINUOUS';

export interface StabilometreState {
    ledsOn: boolean[];  // Array de 10 booleans (ACUMULATIVO: si LED5 está on, 1-5 están on)
    beepMode: BeepMode;
    flashMode: boolean;  // true si remaining < 5% (solo debug/admin)
    zone: 'SAFE' | 'WARNING' | 'DANGER' | 'CRITICAL';  // ⚠️ Zona del HUD (NO confundir con severidad de eventos)
    remainingStabilityPercent: number;
    hasData: boolean;  // false si no hay SI disponible (mostrar "NO DATA")
}

/**
 * Calcula el estado del Stabilometre a partir del Remaining Stability %
 * 
 * ⚠️ CRÍTICO: LEDs son ACUMULATIVOS (barra de riesgo/alarma), no solo uno activo
 * ⚠️ SEMÁNTICA CORREGIDA: Más LEDs encendidos = PEOR (nivel de alarma)
 * 
 * Reglas DOBACK V2 (corregidas):
 * El dispositivo es un "warning device": cuando la estabilidad BAJA hasta un umbral,
 * se activa ese nivel de alarma (más LEDs = más riesgo).
 * 
 * - remaining ≤ 10% → LEDs 1-10 encendidos + beep ongoing (CRÍTICO)
 * - remaining ≤ 20% → LEDs 1-9 encendidos + beep ongoing (PELIGRO)
 * - remaining ≤ 30% → LEDs 1-8 encendidos + beep 4Hz (ALERTA ALTA)
 * - remaining ≤ 35% → LEDs 1-7 encendidos + beep 1Hz (ALERTA)
 * - remaining ≤ 40% → LEDs 1-6 encendidos + beep 1Hz (ADVERTENCIA)
 * - remaining ≤ 50% → LEDs 1-5 encendidos + beep NONE (ATENCIÓN)
 * - remaining ≤ 55% → LEDs 1-4 encendidos + beep NONE (SEGURO)
 * - remaining ≤ 65% → LEDs 1-3 encendidos + beep NONE (SEGURO)
 * - remaining ≤ 70% → LEDs 1-2 encendidos + beep NONE (SEGURO)
 * - remaining ≤ 75% → LED1 encendido + beep NONE (SEGURO)
 * - remaining > 75% → Ningún LED encendido (ESTABILIDAD PERFECTA)
 *   - Visualmente: estado "idle" (carcasa gris + texto "OK" o indicador verde)
 * - remaining < 5% → LEDs 1-10 PARPADEAN + beep ongoing (solo debug/admin)
 * 
 * Semántica:
 * - SI (0..1) = remaining stability fraction (1=perfecta, 0=crítica)
 * - RemainingStability% = round(SI * 100)
 * - Más LEDs encendidos = menor estabilidad = mayor riesgo = más alarma
 */
export function calculateStabilometreState(
    remainingStabilityPercent: number
): StabilometreState {
    // Lógica determinista pura
    // LEDs acumulativos: si remaining <= threshold, todos los LEDs hasta ese nivel se encienden
    // Ejemplo: remaining = 30% → LEDs 1-8 encendidos (nivel de alarma 8)
    // ...
}
```

### **2. StabilometreHUD (Componente Visual)**

**Ubicación:** `frontend/src/components/debug/StabilometreHUD.tsx`

**Características:**
- 10 LEDs visuales (circulares o tipo barra)
- Zonas de color: SAFE (1-4), WARNING (5-7), DANGER (8-10)
- Indicador de "Remaining Stability: XX%"
- Modo flash (solo si `allowHiddenFlash` y `flashMode === true`)
- Toggle para activar/desactivar
- Botón mute

### **3. BeepEngine (Motor Acústico)**

**Ubicación:** `frontend/src/utils/stabilometre/BeepEngine.ts`

**Características:**
- Genera beeps según `beepMode`
- Sincronizado con `isPlaying`
- Se detiene inmediatamente en pause/seek
- Respeta restricción de navegador (requiere interacción del usuario)
- **Audio arming**: hasta que el usuario pulse play, el beep está "armado" pero silencioso
- **Modo silencioso por defecto**: empezar muteado y mostrar icono de "activar audio"

**Implementación:**
```typescript
class BeepEngine {
    private audioContext: AudioContext | null = null;
    private beepInterval: number | null = null;
    private oscillator: OscillatorNode | null = null;
    private isArmed: boolean = false;  // Audio arming
    private isMuted: boolean = true;    // Mute por defecto
    
    arm(): void;  // Armar audio (requiere interacción del usuario)
    start(beepMode: BeepMode, isPlaying: boolean): void;
    stop(): void;
    update(beepMode: BeepMode, isPlaying: boolean): void;
    setMuted(muted: boolean): void;
}
```

### **4. Integración en OperationalTimelinePlayer**

**Modificaciones necesarias:**

1. **Obtener SI en cada instante (Canal Separado):**
   ```typescript
   const currentSI = useMemo(() => {
       if (!currentInstant?.tMs || !siSeries) return null;
       
       // Búsqueda binaria en serie temporal SI
       const si = getSIFromSeries(currentInstant.tMs, siSeries);
       
       // Si no hay datos: retornar null (NO inventar valores)
       return si;
   }, [currentInstant, siSeries]);
   
   // Función de búsqueda binaria (O(log n))
   function getSIFromSeries(
       targetTimeMs: number,
       siSeries: Array<{ tMs: number; si: number | null }>
   ): number | null {
       // Búsqueda binaria para encontrar SI más cercano
       // Si no hay datos en ventana → retornar null
   }
   ```

2. **Calcular Remaining Stability:**
   ```typescript
   const remainingStabilityPercent = useMemo(() => {
       if (currentSI === null || currentSI === undefined) {
           return null; // ⚠️ NO inventar 100% - mostrar "NO DATA"
       }
       // SI (0..1) = remaining stability fraction
       // RemainingStability% = round(SI * 100)
       return Math.round(currentSI * 100);
   }, [currentSI]);
   ```

3. **Calcular estado del Stabilometre:**
   ```typescript
   const stabilometreState = useMemo(() => {
       return calculateStabilometreState(remainingStabilityPercent);
   }, [remainingStabilityPercent]);
   ```

4. **Renderizar HUD:**
   ```typescript
   <StabilometreHUD
       state={stabilometreState}
       isPlaying={isPlaying}
       onMute={handleMute}
       allowHiddenFlash={user?.role === 'ADMIN'}
       onAudioArm={() => beepEngine.arm()}  // Armar audio al interactuar
   />
   ```

---

## 🎯 **MEJORAS PROPUESTAS**

### **1. Backend: Exponer siSeries (Canal Separado)**

**Archivo:** `backend/src/services/TimelineGeneratorService.ts`

**Modificación:**
```typescript
// Después de cargar GPS points, cargar StabilityMeasurements
const stabilityMeasurements = await prisma.stabilityMeasurement.findMany({
    where: { sessionId: { in: sessionIds } },
    select: { timestamp: true, si: true },
    orderBy: { timestamp: 'asc' }
});

// Crear serie temporal SI con JOIN temporal
const siSeries: Array<{ tMs: number; si: number | null }> = [];

for (let i = 0; i < orderedGPS.length; i++) {
    const p = orderedGPS[i];
    const gpsTimeMs = p.timestamp.getTime();
    
    // JOIN TEMPORAL: previous-within-gap (last known value ≤ tMs)
    // NO usar "nearest" (puede mirar al futuro y causar saltos)
    const si = findPreviousSIWithinGap(
        gpsTimeMs,
        stabilityMeasurements,
        maxGapMs  // Configurable: default 2000ms (2s)
    );
    
    siSeries.push({
        tMs: gpsTimeMs,
        si: si  // null si gap > maxGapMs → HUD "NO DATA"
    });
}

// Añadir siSeries a TimelineResult
return {
    timeline: timelinePoints,
    siSeries: siSeries,  // ✅ Canal separado
    // ... otros campos ...
};
```

**Estrategia JOIN Temporal:**
- **Previous-within-gap** (recomendado): Busca el último valor conocido ≤ tMs dentro de maxGapMs
- **Ventajas**: No mira al futuro, evita saltos, sensación más estable y causal
- **Alternativa (no recomendada)**: Nearest puede "adelantarse" y causar saltos visuales

**Ventajas:**
- ✅ Datos precisos en cada instante
- ✅ Canal separado (más limpio y escalable)
- ✅ Política clara de "NO DATA" cuando gap > maxGapMs
- ✅ Mejor experiencia de usuario (sin saltos raros)

### **2. Feature Flags**

**Ubicación:** `frontend/src/hooks/useStabilometreSettings.ts`

```typescript
interface StabilometreSettings {
    enabled: boolean;
    muted: boolean;
    allowHiddenFlash: boolean;  // Solo admin/debug
}

export function useStabilometreSettings(): {
    settings: StabilometreSettings;
    toggleEnabled: () => void;
    toggleMuted: () => void;
} {
    // Usar localStorage o contexto para persistir preferencias
}
```

---

## ⚠️ **CONSIDERACIONES DE SEGURIDAD**

### **1. Nivel Oculto (<5%)**

**Regla:** NO mostrar explícitamente el nivel crítico al usuario final.

**Implementación:**
- En UI normal: Si `remainingStability < 5%`, mostrar como "DANGER" pero sin indicar el valor exacto
- En modo admin/debug: Mostrar "FLASH / Rollover imminent" con el valor exacto
- En logs/reportes: Incluir el nivel crítico para análisis post-evento

### **2. Sincronización Estricta**

**Reglas:**
- Beep solo activo cuando `isPlaying === true`
- Al hacer scrub, recalcular estado instantáneamente
- Al cambiar de sesión/vehículo, resetear completamente
- No dejar beeps "colgados" al cambiar de página

---

## 📋 **CRITERIOS DE ACEPTACIÓN**

✅ **Funcionalidad:**
- [ ] Con remaining=60% → LEDs 1-4 encendidos (acumulativo), beep NONE
- [ ] Con remaining=40% → LEDs 1-6 encendidos, beep 1Hz
- [ ] Con remaining=30% → LEDs 1-8 encendidos, beep 4Hz
- [ ] Con remaining=20% → LEDs 1-9 encendidos, beep continuo
- [ ] Con remaining=10% → LEDs 1-10 encendidos, beep ongoing
- [ ] Con remaining=4% → LEDs 1-10 parpadean SOLO en debug/admin, beep ongoing
- [ ] Sin datos SI (gap > maxGapMs) → LEDs gris apagados, texto "NO DATA", audio OFF
- [ ] **Semántica correcta**: Más LEDs = peor (nivel de alarma), no mejor

✅ **Sincronización:**
- [ ] Al pausar reproducción → beep se corta inmediatamente
- [ ] Al mover el timeline → cambia al modo correcto en <200ms
- [ ] Al cambiar de sesión/vehículo → el beep nunca "se queda colgado"

✅ **UX:**
- [ ] Toggle para activar/desactivar HUD
- [ ] Botón mute funcional (muteado por defecto)
- [ ] Audio arming: armar al interactuar (play/pause)
- [ ] Preferencias persisten entre sesiones
- [ ] Nivel crítico solo visible en admin/debug
- [ ] Separación clara: zona HUD vs severidad de eventos

---

## 🚀 **PLAN DE IMPLEMENTACIÓN**

### **Fase 1: Lógica de Dominio (Sin UI)**
1. Crear `StabilometreDomain` con función pura
2. Crear tests unitarios para validar reglas DOBACK V2
3. Verificar que los cálculos son correctos

### **Fase 2: Componente Visual**
1. Crear `StabilometreHUD` con 10 LEDs
2. Implementar zonas de color (SAFE/WARNING/DANGER)
3. Añadir indicador de porcentaje
4. Implementar modo flash (solo admin)

### **Fase 3: Motor Acústico**
1. Crear `BeepEngine` con Web Audio API
2. Implementar patrones (1Hz, 4Hz, CONTINUOUS)
3. Sincronizar con estado de reproducción

### **Fase 4: Integración**
1. Integrar en `OperationalTimelinePlayer`
2. Conectar con `siSeries` del backend (canal separado)
3. Implementar búsqueda binaria para obtener SI en cada instante
4. Añadir feature flags
5. Implementar persistencia de preferencias

### **Fase 5: Backend - SI Continuo (OBLIGATORIO)**
1. Modificar `TimelineGeneratorService` para exponer `siSeries` (canal separado)
   - Cargar StabilityMeasurements en una sola query
   - **JOIN TEMPORAL**: Para cada punto GPS, buscar measurement anterior (previous-within-gap)
   - Estrategia: "previous" (last known value ≤ tMs) - NO "nearest" (evita mirar al futuro)
   - Crear serie temporal SI: `Array<{ tMs: number; si: number | null }>`
   - Añadir `siSeries` a `TimelineResult`
2. **Decisión oficial**: Canal separado (más limpio y escalable)
3. **Política de gap**: maxGapMs = 2s (configurable por constants/env/settings)
   - Logueable en debug para entender por qué aparece NO DATA
4. Si gap > maxGapMs → `si = null` → HUD "NO DATA"
5. **NO usar interpolación desde eventos** (solo desde mediciones)
6. Validar que no aumenta significativamente el tamaño del payload

---

## ✅ **CONCLUSIÓN (FINAL - LISTA PARA IMPLEMENTACIÓN)**

**La implementación es totalmente viable** con las siguientes decisiones **FINALES**:

1. **Prioridad Alta (OBLIGATORIO):** Modificar backend para incluir SI continuo desde mediciones
   - **JOIN TEMPORAL** con ventana maxGapMs (no Map exacto)
   - **Canal separado** (decisión oficial: más limpio y escalable)
   - Si gap > maxGapMs → `si = null` → HUD "NO DATA"
   - **NO interpolar desde eventos** (falsea la señal)

2. **Prioridad Alta:** Implementar LEDs acumulativos con semántica correcta
   - **Más LEDs = PEOR** (nivel de alarma, no estabilidad restante)
   - remaining ≤ threshold → LEDs 1-N encendidos
   - remaining=30% → LEDs 1-8 encendidos (nivel de alarma 8)

3. **Prioridad Alta:** Política de "NO DATA" clara
   - maxGapMs = 2s (configurable por constants/env/settings, default 2000ms)
   - Logueable en debug para entender por qué aparece NO DATA
   - UI: LEDs gris apagados, texto "NO DATA", audio OFF
   - JOIN temporal: "previous-within-gap" (last known value ≤ tMs) - NO "nearest"

4. **Prioridad Media:** Separar zona HUD de severidad de eventos
   - Enum propio: `STABILOMETRE_ZONE` vs severidad de eventos

5. **Prioridad Media:** Audio arming + mute por defecto
   - Armar audio al interactuar
   - Muteado por defecto

6. **Prioridad Baja:** Optimizaciones de rendimiento y UX avanzadas

**Tiempo estimado:** 3-4 días de desarrollo + 1 día de testing

**Riesgos:** Medio (requiere modificación backend, pero arquitectura clara)

---

## 📋 **DECISIONES FINALES CERRADAS**

✅ **SI continuo desde mediciones** (no desde eventos)  
✅ **JOIN TEMPORAL: previous-within-gap** (last known value ≤ tMs, NO nearest)  
✅ **Canal separado** (decisión oficial)  
✅ **LEDs acumulativos con semántica correcta** (más LEDs = peor)  
✅ **Política de "NO DATA"** (maxGapMs configurable + comportamiento UI/audio)  
✅ **Separación zona HUD vs severidad eventos**  
✅ **Audio arming + mute por defecto**  
✅ **maxGapMs configurable** (default 2s, logueable en debug)  
✅ **Estado idle para >75%** (carcasa gris + texto "OK" o indicador verde)  

**Estado:** ✅ **LISTO PARA IMPLEMENTACIÓN** - Todas las decisiones críticas cerradas y coherentes

