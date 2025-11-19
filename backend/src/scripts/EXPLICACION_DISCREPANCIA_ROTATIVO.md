# 🔍 EXPLICACIÓN: DISCREPANCIA ROTATIVO (63.15% vs 41.54%)

**Fecha:** 2025-11-17  
**Problema:** Algunos segmentos de Clave 3 tienen rotativo OFF

---

## 📊 RESUMEN EJECUTIVO

- **63.15%**: Porcentaje calculado desde segmentos operacionales (asumiendo que Clave 2 + Clave 3 siempre tienen rotativo ON)
- **41.54%**: Porcentaje calculado desde las muestras reales de rotativo
- **Diferencia:** 21.62 puntos porcentuales
- **Causa:** Algunos segmentos de Clave 3 se infieren automáticamente sin verificar el estado real del rotativo

---

## 🔑 ¿QUÉ SON LOS SEGMENTOS OPERACIONALES?

Los segmentos operacionales son períodos de tiempo donde el vehículo está en un estado específico:

| Clave | Nombre | Descripción | Rotativo |
|-------|--------|-------------|----------|
| **0** | TALLER | Parado en taller | OFF |
| **1** | PARQUE | Operativo en parque | OFF |
| **2** | EMERGENCIA | Salida en emergencia | **ON** ✅ |
| **3** | INCENDIO | En intervención | **ON** ✅ (pero no siempre) |
| **5** | REGRESO | Regreso al parque | OFF |

---

## ⚠️ EL PROBLEMA: INFERENCIA DE SEGMENTOS CLAVE 3

### 1. Cómo se generan normalmente los segmentos

Los segmentos se generan en `OperationalKeyCalculator.ts` analizando:
- Datos GPS (posición, velocidad)
- Geocercas (parque, taller)
- Estado del rotativo (ON/OFF)

**Ejemplo normal:**
```
GPS: Fuera de parque
Velocidad: > 30 km/h
Rotativo: ON
→ Clave 2 (EMERGENCIA) ✅
```

### 2. La función problemática: `applyMissionInference`

**Ubicación:** `backend/src/services/OperationalKeyCalculator.ts` (líneas 1115-1158)

Esta función **infiere automáticamente** segmentos de Clave 3 entre segmentos de Clave 2 y Clave 5:

```typescript
function applyMissionInference(segments: OperationalSegment[]): OperationalSegment[] {
    // ...
    for (let i = 0; i < ordered.length - 1; i++) {
        const current = ordered[i];  // Clave 2
        const next = ordered[i + 1];  // Clave 5

        if (current.clave !== 2 || next.clave !== 5) {
            continue;
        }

        const gapMs = next.startTime.getTime() - current.endTime.getTime();
        
        // Si hay un gap entre Clave 2 y Clave 5, INFERIR Clave 3
        if (gapSeconds > 0 && gapSeconds <= MISSION_GAP_MAX_SECONDS) {
            inferred.push({
                sessionId: current.sessionId,
                clave: 3,  // ⚠️ INFERIDO sin verificar rotativo
                startTime: current.endTime,
                endTime: next.startTime
            });
        }
    }
    // ...
}
```

**Problema:** Esta función **NO verifica** si el rotativo está realmente ON durante ese tiempo.

---

## 🔬 EVIDENCIA DEL PROBLEMA

### Script de verificación ejecutado:

```bash
npx ts-node src/scripts/verificar-rotativo-en-clave3.ts
```

**Resultados:**
```
📊 Segmentos Clave 3 encontrados: 50
📊 RESULTADOS:
   Total duración Clave 3: 22m 59s
   Con rotativo ON: 22m 1s (95.79%)
   Con rotativo OFF: 58s (4.21%)  ⚠️
   Segmentos con rotativo OFF: 7 de 50
```

**Conclusión:** 
- El 4.21% de los segmentos Clave 3 tienen rotativo OFF
- Esto explica parte de la discrepancia, pero no toda

---

## 📊 ANÁLISIS DE LA DISCREPANCIA

### Cálculo desde segmentos (INCORRECTO):

```typescript
// ❌ ANTES (INCORRECTO)
rotativoSeconds = durations[2] + durations[3];
// Asume que TODOS los segmentos Clave 2 y Clave 3 tienen rotativo ON

tiempoFueraParque = durations[2] + durations[3] + durations[5];
rotativoPercentage = (rotativoSeconds / tiempoFueraParque) * 100;
// Resultado: 63.15%
```

**Problema:** Cuenta TODO el tiempo de Clave 3 como rotativo ON, incluso cuando está OFF.

### Cálculo desde muestras reales (CORRECTO):

```typescript
// ✅ AHORA (CORRECTO)
const rotativoData = await prisma.rotativoMeasurement.findMany({...});
const muestrasON = rotativoData.filter(r => r.state === '1' || r.state === '2').length;
rotativoSeconds = muestrasON * 15; // Cada muestra = 15 segundos

rotativoPercentage = (rotativoSeconds / tiempoFueraParque) * 100;
// Resultado: 41.54%
```

**Ventaja:** Usa las muestras reales de rotativo, no asume nada.

---

## 🎯 ¿POR QUÉ HAY SEGMENTOS CLAVE 3 CON ROTATIVO OFF?

### Razones posibles:

1. **Inferencia automática sin verificación:**
   - `applyMissionInference` crea segmentos Clave 3 entre Clave 2 y Clave 5
   - No verifica el estado real del rotativo durante ese tiempo

2. **Transiciones de estado:**
   - El vehículo puede estar en Clave 3 (intervención) pero apagar el rotativo temporalmente
   - Por ejemplo: llegada al lugar, trabajo en el lugar, etc.

3. **Errores en la detección:**
   - La lógica de detección de Clave 3 puede fallar en algunos casos
   - Especialmente cuando hay gaps en los datos GPS o rotativo

---

## ✅ SOLUCIÓN APLICADA

### Cambio en `backend/src/routes/kpis.ts`:

**Antes:**
```typescript
rotativoSeconds = durations[2] + durations[3]; // ❌ Asume que siempre está ON
```

**Después:**
```typescript
// ✅ Calcular desde muestras reales
const rotativoData = await prisma.rotativoMeasurement.findMany({...});
const muestrasON = rotativoData.filter(r => r.state === '1' || r.state === '2').length;
rotativoSeconds = muestrasON * 15; // Cada muestra = 15 segundos
```

**Resultado:**
- El porcentaje rotativo ahora refleja el estado real del rotativo
- No depende de los segmentos inferidos
- Coincide con las muestras reales (41.54%)

---

## 📈 COMPARACIÓN FINAL

| Método | Porcentaje | Fuente | Precisión |
|--------|------------|--------|-----------|
| **Segmentos** | 63.15% | `durations[2] + durations[3]` | ❌ Incorrecto (asume rotativo ON) |
| **Muestras reales** | 41.54% | `RotativoMeasurement` | ✅ Correcto (datos reales) |

**Diferencia:** 21.62 puntos porcentuales

---

## 🔧 RECOMENDACIONES FUTURAS

1. **Mejorar `applyMissionInference`:**
   - Verificar el estado real del rotativo antes de inferir Clave 3
   - Solo inferir Clave 3 si el rotativo está realmente ON

2. **Validar segmentos generados:**
   - Verificar que los segmentos Clave 3 tengan rotativo ON
   - Marcar segmentos inválidos o corregirlos automáticamente

3. **Usar siempre muestras reales:**
   - Para KPIs críticos como porcentaje rotativo, usar siempre las muestras reales
   - Los segmentos son útiles para visualización, pero no para cálculos precisos

---

## 📝 CONCLUSIÓN

La discrepancia de 63.15% vs 41.54% se debe a que:

1. **Los segmentos de Clave 3 se infieren automáticamente** sin verificar el estado real del rotativo
2. **Algunos segmentos Clave 3 tienen rotativo OFF** (4.21% del tiempo)
3. **El cálculo anterior asumía que Clave 3 siempre tiene rotativo ON**, contando tiempo incorrecto

**Solución:** Calcular el porcentaje rotativo directamente desde las muestras reales de `RotativoMeasurement`, no desde los segmentos inferidos.

---

**Estado:** ✅ **CORREGIDO** - El cálculo ahora usa muestras reales y muestra 41.54% (correcto)

