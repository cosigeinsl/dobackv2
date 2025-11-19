# 🚨 Problema: Exceso de Violaciones de Velocidad

## 📊 Situación Actual

**Problema reportado:** En un solo día (1 de octubre) aparecen **275 violaciones**:
- 58 Graves (>20 km/h)
- 102 Moderados (10-20 km/h)  
- 115 Leves (1-10 km/h)

## 🔍 Causa Raíz

### ¿Por qué hay tantas violaciones?

1. **Frecuencia de datos GPS:**
   - Los dispositivos GPS envían puntos cada **1-5 segundos**
   - Si un vehículo excede el límite durante **5 minutos**, se generan **60-300 violaciones**

2. **Deduplicación insuficiente:**
   - La deduplicación actual solo agrupa violaciones si están:
     - A menos de **3 segundos** de diferencia
     - A menos de **50 metros** de distancia
   - Si el vehículo se mueve más rápido, cada punto GPS genera una violación separada

3. **Ejemplo real:**
   ```
   Vehículo circula a 95 km/h en vía de 80 km/h durante 3 minutos
   GPS envía puntos cada 2 segundos
   → 90 puntos GPS = 90 violaciones
   → Para el cliente: es UN SOLO episodio de exceso
   ```

## 💡 Soluciones Propuestas

### **Opción 1: Agrupar por Episodios (RECOMENDADA)** ⭐

**Concepto:** Una violación por cada episodio continuo de exceso.

**Lógica:**
- Si hay exceso continuo durante más de X segundos → 1 violación
- Se guarda: inicio, fin, máximo exceso, duración, distancia
- Si hay pausa > 30 segundos sin exceso → nuevo episodio

**Ventajas:**
- ✅ Muestra claramente cuántos "momentos" de exceso hubo
- ✅ Reduce 275 violaciones a ~10-20 episodios
- ✅ Más útil para el cliente: "Hubo 15 momentos de exceso"

**Ejemplo:**
```
Antes: 275 violaciones (una por cada punto GPS)
Después: 15 episodios de exceso
  - Episodio 1: 14:23:10 - 14:25:30 (2min 20s), máximo 18 km/h
  - Episodio 2: 14:45:00 - 14:46:15 (1min 15s), máximo 25 km/h
  ...
```

---

### **Opción 2: Agrupar por Ventana de Tiempo**

**Concepto:** Una violación por cada X segundos (ej: 30s o 1 minuto).

**Lógica:**
- Agrupar todas las violaciones en ventanas de 30 segundos
- Mostrar solo el máximo exceso de cada ventana

**Ventajas:**
- ✅ Simple de implementar
- ✅ Reduce significativamente el número

**Desventajas:**
- ❌ Puede dividir un episodio largo en múltiples violaciones
- ❌ Menos intuitivo para el cliente

---

### **Opción 3: Agrupar por Distancia**

**Concepto:** Una violación por cada X metros (ej: 200-500m).

**Lógica:**
- Agrupar violaciones que ocurren dentro de un tramo de 200m
- Mostrar solo el máximo exceso del tramo

**Ventajas:**
- ✅ Útil para identificar "tramos problemáticos"
- ✅ Reduce el número significativamente

**Desventajas:**
- ❌ Puede agrupar violaciones de diferentes momentos si están cerca

---

### **Opción 4: Híbrida (Episodios + Máximo)**

**Concepto:** Combinar episodios con mostrar solo el máximo exceso.

**Lógica:**
1. Agrupar por episodios continuos
2. Dentro de cada episodio, mostrar solo el punto con máximo exceso
3. Guardar metadata: duración, distancia, promedio

**Ventajas:**
- ✅ Lo mejor de ambos mundos
- ✅ Muestra claramente cuántos episodios hubo
- ✅ Cada episodio muestra el peor momento

---

## 🎯 Recomendación

**Implementar Opción 1 (Agrupar por Episodios)** con los siguientes parámetros:

- **Episodio continuo:** Exceso sin pausa > 30 segundos
- **Datos a guardar:**
  - Timestamp de inicio
  - Timestamp de fin
  - Duración total
  - Distancia recorrida
  - Máximo exceso (y velocidad máxima)
  - Exceso promedio
  - Ubicación del máximo exceso (para el mapa)
  - Severidad (basada en el máximo exceso)

**Resultado esperado:**
- De 275 violaciones → ~10-20 episodios
- Cada episodio muestra: "Exceso de 2min 15s, máximo 18 km/h"
- El mapa muestra un marcador por episodio (en el punto de máximo exceso)

---

## 📋 Implementación Técnica

### Cambios necesarios:

1. **Backend (`speedAnalyzer.ts`):**
   - Modificar `detectarExcesosSesion()` para agrupar por episodios
   - Crear función `agruparPorEpisodios(excesos: ExcesoVelocidad[])`
   - Nuevo tipo: `EpisodioExceso` con metadata completa

2. **Base de datos:**
   - Opcional: Nueva tabla `speed_violation_episodes` o modificar `speed_violations`
   - Campos: `startTime`, `endTime`, `duration`, `maxExcess`, `avgExcess`, etc.

3. **Frontend:**
   - Mostrar "Episodios" en lugar de "Violaciones"
   - Popup con información del episodio completo
   - Timeline mostrando duración de cada episodio

---

## 🔄 Alternativa Rápida (Sin Cambios Backend)

Si queremos una solución rápida sin modificar el backend:

**Filtro en Frontend:**
- Agrupar violaciones que están a menos de 30 segundos
- Mostrar solo el máximo exceso de cada grupo
- Mantener el backend como está (para análisis detallado si se necesita)

**Ventaja:** Implementación rápida
**Desventaja:** No reduce el número de registros en BD, solo la visualización

---

## ❓ Preguntas para Decidir

1. ¿Prefieres ver "episodios" o mantener todas las violaciones pero agrupadas visualmente?
2. ¿Qué información es más útil para el cliente?
   - "Hubo 15 momentos de exceso" (episodios)
   - "Hubo 275 puntos donde se excedió" (actual)
3. ¿Necesitas el detalle punto por punto para algún análisis específico?

