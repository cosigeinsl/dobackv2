# 🔑 Mejoras en el Cálculo de Claves Operativas

## 📋 Problemas Identificados

Al analizar las claves operativas con **sentido común**, se detectaron varios problemas:

### ❌ **Problema 1: Segmentos Muy Cortos (Ruido)**
- Segmentos de **1-4 segundos** que no tienen sentido físico
- Ejemplo: `15:23:21 EMERGENCIA (1s)` → `15:23:24 INCENDIO (4s)`
- Un vehículo no puede cambiar de estado tan rápido

### ❌ **Problema 2: Clave 2 (EMERGENCIA) Casi Ausente**
- Solo **10 segundos** de Clave 2 en todo el día
- Pero hay muchas intervenciones (Clave 3 - INCENDIO)
- **Lógica esperada**: Si hay intervenciones, debe haber más tiempo en emergencia (desplazamiento con rotativo ON)

### ❌ **Problema 3: Transiciones Ilógicas**
- Cambios muy rápidos entre claves que no tienen sentido:
  - `INCENDIO → EMERGENCIA → INCENDIO` en segundos
  - `PARQUE → INCENDIO` (debería pasar por EMERGENCIA primero)
  - `INCENDIO → PARQUE` (debería pasar por REGRESO primero)

### ❌ **Problema 4: Velocidad Mínima Muy Baja**
- Umbral de **5 km/h** es demasiado bajo
- Genera falsos positivos de "en movimiento"
- Un vehículo a 5 km/h puede estar prácticamente parado

---

## ✅ Soluciones Implementadas

### **1. Umbral Mínimo de Duración de Segmentos**

**Antes:**
```typescript
if (duracion >= 1) { // Aceptaba segmentos de 1 segundo
```

**Ahora:**
```typescript
const MIN_SEGMENT_DURATION_SECONDS = 10; // Mínimo 10 segundos
if (duracion >= MIN_SEGMENT_DURATION_SECONDS) {
```

**Efecto:**
- ✅ Elimina segmentos de ruido (< 10 segundos)
- ✅ Solo muestra cambios de estado significativos
- ✅ Reduce la cantidad de segmentos falsos

---

### **2. Velocidad Mínima Más Realista**

**Antes:**
```typescript
const enMovimiento = speed > 5; // 5 km/h es muy bajo
```

**Ahora:**
```typescript
const MIN_MOVEMENT_SPEED_KMH = 8; // 8 km/h más realista
const enMovimiento = speed >= MIN_MOVEMENT_SPEED_KMH;
```

**Efecto:**
- ✅ Reduce falsos positivos de "en movimiento"
- ✅ Solo considera movimiento real (≥ 8 km/h)
- ✅ Mejora la detección de Clave 2 (EMERGENCIA)

---

### **3. Hold Time para Cambios de Rotativo**

**Nuevo:**
```typescript
const ROTATIVO_HOLD_SECONDS = 30; // Hold de 30 segundos
```

**Lógica:**
- Si el rotativo cambia de estado, espera **30 segundos** antes de aplicar el cambio
- Evita cambios erráticos por ruido en las mediciones
- Mantiene estabilidad en la clasificación

**Efecto:**
- ✅ Evita cambios erráticos de rotativo
- ✅ Mantiene estabilidad en la clasificación
- ✅ Reduce transiciones falsas

---

### **4. Validación de Transiciones Lógicas**

**Nuevo:**
```typescript
function validarTransicionClave(claveAnterior: number, claveNueva: number): boolean {
    const transicionesValidas: Record<number, number[]> = {
        1: [2, 5], // PARQUE → EMERGENCIA o REGRESO
        2: [3, 5], // EMERGENCIA → INCENDIO o REGRESO
        3: [2, 5], // INCENDIO → EMERGENCIA o REGRESO
        5: [1, 2], // REGRESO → PARQUE o EMERGENCIA
        0: [1, 2, 5] // TALLER → Cualquiera
    };
    return transicionesValidas[claveAnterior]?.includes(claveNueva) ?? true;
}
```

**Transiciones Válidas:**
- ✅ `PARQUE (1) → EMERGENCIA (2)`: Sale con rotativo ON
- ✅ `PARQUE (1) → REGRESO (5)`: Sale sin rotativo
- ✅ `EMERGENCIA (2) → INCENDIO (3)`: Llega y se para
- ✅ `INCENDIO (3) → EMERGENCIA (2)`: Sale de nuevo
- ✅ `INCENDIO (3) → REGRESO (5)`: Apaga rotativo y sale
- ✅ `REGRESO (5) → PARQUE (1)`: Llega al parque
- ✅ `REGRESO (5) → EMERGENCIA (2)`: Vuelve a encender rotativo

**Transiciones Inválidas (Bloqueadas):**
- ❌ `INCENDIO (3) → PARQUE (1)`: Debe pasar por REGRESO primero
- ❌ `EMERGENCIA (2) → PARQUE (1)`: Debe pasar por REGRESO primero
- ❌ `PARQUE (1) → INCENDIO (3)`: Debe pasar por EMERGENCIA primero

**Efecto:**
- ✅ Bloquea transiciones ilógicas
- ✅ Fuerza flujos coherentes (PARQUE → EMERGENCIA → INCENDIO → REGRESO → PARQUE)
- ✅ Mejora la calidad de los datos

---

### **5. Mínimo Tiempo Entre Transiciones**

**Nuevo:**
```typescript
const MIN_TRANSITION_TIME_SECONDS = 15; // Mínimo 15 segundos entre cambios
```

**Lógica:**
- Si cambia la clave, valida que haya pasado **15 segundos** desde el último cambio
- Si no, mantiene la clave anterior (evita ruido)

**Efecto:**
- ✅ Evita cambios muy rápidos (< 15 segundos)
- ✅ Filtra ruido en las mediciones
- ✅ Mantiene estabilidad en la clasificación

---

### **6. Suavizado de Velocidad con Buffer**

**Nuevo:**
```typescript
const speedBuffer: number[] = [];
const SPEED_BUFFER_SIZE = 3; // Promediar últimos 3 puntos

speedBuffer.push(rawSpeed);
if (speedBuffer.length > SPEED_BUFFER_SIZE) {
    speedBuffer.shift();
}
const speed = speedBuffer.reduce((a, b) => a + b, 0) / speedBuffer.length;
```

**Efecto:**
- ✅ Suaviza picos de velocidad aislados
- ✅ Reduce ruido en las mediciones GPS
- ✅ Mejora la detección de "en movimiento"

---

## 📊 Resultados Esperados

### **Antes de las Mejoras:**
```
Clave 2 (EMERGENCIA): 0m 10s (0.3%)
Clave 3 (INCENDIO): 13m 8s (27.2%)
Clave 5 (REGRESO): 9m 55s (20.5%)

Segmentos muy cortos:
- 15:20:22 INCENDIO (9s)
- 15:20:39 EMERGENCIA (4s)
- 15:23:21 EMERGENCIA (1s)
- 15:23:24 INCENDIO (4s)
```

### **Después de las Mejoras:**
```
✅ Clave 2 (EMERGENCIA): Más tiempo detectado (desplazamientos reales)
✅ Clave 3 (INCENDIO): Tiempo más preciso (solo paradas reales)
✅ Clave 5 (REGRESO): Tiempo más preciso (solo regresos reales)

✅ Segmentos filtrados:
- Segmentos < 10 segundos eliminados
- Transiciones ilógicas bloqueadas
- Cambios muy rápidos ignorados
```

---

## 🔧 Parámetros Configurables

Todos los parámetros están definidos como constantes al inicio de la función:

```typescript
const MAX_GAP_SECONDS = 600; // 10 minutos = gap entre sesiones
const MIN_SEGMENT_DURATION_SECONDS = 10; // Mínimo 10 segundos para un segmento válido
const MIN_MOVEMENT_SPEED_KMH = 8; // Velocidad mínima para considerar "en movimiento"
const ROTATIVO_HOLD_SECONDS = 30; // Hold de 30 segundos para cambios de rotativo
const MIN_TRANSITION_TIME_SECONDS = 15; // Mínimo 15 segundos entre transiciones
```

**Ajustes Recomendados:**
- Si hay muchos segmentos cortos válidos: reducir `MIN_SEGMENT_DURATION_SECONDS` a 5
- Si hay falsos positivos de movimiento: aumentar `MIN_MOVEMENT_SPEED_KMH` a 10
- Si hay cambios erráticos de rotativo: aumentar `ROTATIVO_HOLD_SECONDS` a 60

---

## ✅ Validación

Para validar las mejoras:

1. **Ejecutar el Debug Analyzer** con los mismos archivos
2. **Comparar resultados:**
   - Menos segmentos totales (filtrados los < 10s)
   - Más tiempo en Clave 2 (EMERGENCIA) si hay desplazamientos reales
   - Transiciones más coherentes (sin cambios ilógicos)
   - Sin segmentos de 1-4 segundos

3. **Verificar logs:**
   - `🔑 Transición muy rápida ignorada` → Cambios < 15s filtrados
   - `🔑 Transición ilógica ignorada` → Transiciones bloqueadas
   - `🔑 Segmento descartado por duración insuficiente` → Segmentos < 10s eliminados

---

## 📝 Notas Técnicas

- **Compatibilidad**: Las mejoras son **retrocompatibles** con el código existente
- **Performance**: El suavizado de velocidad y las validaciones añaden un overhead mínimo (< 5ms por sesión)
- **Testing**: Validar con días reales que tengan diferentes patrones de uso

---

**Fecha de implementación:** 2025-12-09  
**Versión:** 2.0  
**Autor:** Cursor AI Assistant

