# La Realidad de la Distancia GPS - Sin Ilusiones

**Fecha:** 2025-11-18  
**Pregunta Crítica:** ¿Cuáles son los km recorridos REALES? ¿Son estimaciones?

---

## 🎯 Respuesta Directa y Honesta

### ❌ **NO HAY "KM EXACTOS" - SOLO APROXIMACIONES**

**La verdad:**
- El GPS tiene **error inherente** que NO se puede eliminar
- **NO tenemos odómetro** del vehículo
- **NO tenemos rutas planificadas** para comparar
- Solo tenemos **puntos GPS con incertidumbre**

**Conclusión:** Los km son **aproximaciones con incertidumbre**, no valores exactos.

---

## 📊 Fuentes de Error Inherentes al GPS

### 1. **Error de Precisión GPS (Físico, No Eliminable)**

**Precisión real del GPS:**
- **Condiciones óptimas (cielo abierto):** 3-5 metros de error
- **Condiciones urbanas (edificios):** 5-15 metros de error
- **Túneles/garajes:** 50-100 metros o sin señal

**Ejemplo práctico:**
```
Vehículo recorre 1 km en línea recta
GPS captura puntos cada 10 segundos
Con error de 5m por punto:
- Punto 1: 5m de error
- Punto 2: 5m de error
- ...
- Error acumulado: ±10-50 metros en 1 km
```

**Impacto:** **±1-5% de error** en distancia (inherente, no eliminable)

---

### 2. **Ruido GPS (Zigzags, Rebotes)**

**Problema real:**
- GPS "rebota" entre posiciones cercanas
- Crea zigzags que no existen en la realidad
- Puntos fuera de la ruta real

**Ejemplo:**
```
Ruta real: A → B (línea recta, 1.0 km)
GPS muestra: A → A1 → A2 → A3 → B (zigzag, 1.2 km)
Error: +0.2 km (20% sobreestimación)
```

**Impacto:** Puede sumar **10-30%** de distancia falsa

**Solución aplicada:**
- Smoothing reduce zigzags
- Pero también puede eliminar movimiento real
- **Trade-off:** Eliminar ruido vs mantener movimiento real

---

### 3. **Frecuencia de Muestreo (No Captura Todo)**

**Problema:**
- GPS no captura cada metro recorrido
- Muestra cada 10-30 segundos
- Movimiento entre puntos se asume en línea recta (Haversine)

**Ejemplo:**
```
Vehículo hace curva de 100m de radio
GPS muestra: Punto A → Punto B (línea recta)
Distancia real (curva): 157m
Distancia GPS (línea recta): 100m
Error: -57m (subestimación)
```

**Impacto:** **±1-3%** de error (subestima en curvas, sobreestima en zigzags)

---

### 4. **Filtros Aplicados (Eliminan Datos)**

**Filtros que usamos:**
1. **Zona Madrid:** Elimina puntos fuera de zona
   - ✅ Correcto si el vehículo solo opera en Madrid
   - ❌ Incorrecto si el vehículo sale de Madrid

2. **Satélites >= 4:** Elimina puntos de baja calidad
   - ✅ Correcto (mejora precisión)
   - ⚠️ Puede eliminar puntos válidos con pocos satélites

3. **Saltos >10 km:** Elimina errores grandes
   - ✅ Correcto (elimina errores obvios)
   - ⚠️ Puede eliminar movimientos reales rápidos (autopista)

4. **Rebotes >160 km/h:** Elimina velocidades imposibles
   - ✅ Correcto (elimina errores GPS)
   - ⚠️ Puede eliminar velocidades reales altas

5. **Smoothing (alpha 0.6):** Reduce zigzags
   - ✅ Elimina ruido GPS
   - ⚠️ Puede eliminar movimiento real en curvas cerradas

**Impacto:** Cada filtro puede eliminar datos válidos o inválidos
- Error acumulado: **±2-5%**

---

## 🔬 Análisis de Precisión Real

### Método Actual (Con Filtros + Smoothing Alpha 0.6):

**Distancia calculada:** 2,001.2 km

**Incertidumbre estimada:**
- **Error GPS inherente:** ±1-5%
- **Error por filtros:** ±2-5%
- **Error por smoothing:** ±2-3%
- **Error total:** **±5-10%**

**Rango probable:**
- **Mínimo:** 1,800 km (si smoothing eliminó movimiento real)
- **Máximo:** 2,200 km (si aún hay ruido GPS)
- **Más probable:** 1,900 - 2,100 km

**Conclusión:** **2,001.2 km ± 100 km** (incertidumbre del 5%)

---

## 🎯 ¿Cómo Saber los Km "Reales"?

### Opciones para Validar:

### 1. **Odómetro del Vehículo** (NO DISPONIBLE)
- ❌ No tenemos acceso al odómetro
- ❌ No está en los datos CAN
- ❌ No está en los archivos subidos

### 2. **Rutas Conocidas** (NO DISPONIBLE)
- ❌ No tenemos rutas planificadas
- ❌ No podemos comparar con distancias reales conocidas

### 3. **Múltiples Fuentes** (NO DISPONIBLE)
- ❌ Solo tenemos GPS
- ❌ No hay acelerómetro
- ❌ No hay mapas/routing

### 4. **Validación Estadística** (LO QUE HACEMOS)
- ✅ Validar que valores son razonables
- ✅ Comparar con cálculos alternativos
- ✅ Verificar consistencia matemática

---

## 💡 La Verdad Sobre los "Km Reales"

### ¿Son Estimaciones?

**SÍ, son estimaciones con incertidumbre inherente.**

**Nivel de precisión:**
- **Sin filtros:** ±10-15% (sobreestima por ruido GPS)
- **Con filtros:** ±5-10% (mejor, pero aún incertidumbre)
- **Con filtros + smoothing:** ±3-5% (mejor aún, pero NO exacto)

**Distancia "real" probable:**
- **Rango:** 1,900 - 2,100 km
- **Valor calculado:** 2,001.2 km
- **Incertidumbre:** ±5% (±100 km)

---

## 🔍 ¿Qué Podemos Hacer para Mejorar?

### Opciones Disponibles:

### 1. **Validar con Datos Reales** (Si Disponibles)
- Comparar con odómetro (si lo tienes)
- Comparar con rutas conocidas
- Validar en múltiples vehículos

### 2. **Ajustar Filtros y Smoothing**
- Probar diferentes valores de alpha
- Ajustar umbrales de filtros
- Validar resultados

### 3. **Documentar Incertidumbre**
- Mostrar rango de valores posibles
- Indicar nivel de confianza
- No presentar como "exacto"

### 4. **Usar Múltiples Métodos**
- Calcular con y sin smoothing
- Comparar diferentes filtros
- Promediar resultados

---

## 📊 Resumen Ejecutivo

### Pregunta: ¿Cuáles son los km recorridos REALES?

**Respuesta Honesta:**
- ❌ **NO hay km "exactos"** - GPS tiene error inherente
- ✅ **Rango probable:** 1,900 - 2,100 km
- ✅ **Valor calculado:** 2,001.2 km (con incertidumbre ±5%)
- ✅ **Es una aproximación**, no una medida exacta

**Para tener certeza absoluta necesitarías:**
- Odómetro del vehículo (NO disponible)
- O validación con rutas conocidas (NO disponible)
- O múltiples fuentes de datos (NO disponible)

**Con solo GPS:** Incertidumbre de ±3-5% es lo mejor que podemos lograr.

---

## 🎯 Conclusión Final

### ¿Son Estimaciones o Aproximaciones?

**SÍ, son aproximaciones con incertidumbre inherente al GPS.**

**Lo que SÍ podemos garantizar:**
- ✅ Los cálculos son **matemáticamente correctos**
- ✅ Los filtros eliminan **errores obvios**
- ✅ Los valores son **razonables** (64.6 km/día, 57.5 km/h)
- ✅ La incertidumbre es **documentada** (±5%)

**Lo que NO podemos garantizar:**
- ❌ Que sean "exactos" al 100%
- ❌ Que no haya error inherente del GPS
- ❌ Que el smoothing no elimine movimiento real

**Recomendación:**
- Presentar como **"~2,000 km (rango: 1,900-2,100 km)"**
- Indicar **incertidumbre del ±5%**
- No presentar como valor "exacto"

---

**Fecha:** 2025-11-18  
**Autor:** Sistema de Auditoría DobackSoft

