# Precisión Real de Distancia GPS - Análisis Crítico

**Fecha:** 2025-11-18  
**Pregunta:** ¿Cuáles son los km recorridos REALES? ¿Son estimaciones o aproximaciones?

---

## 🎯 Respuesta Directa

### ❌ **NO HAY "KM EXACTOS" AL 100%**

**Razón fundamental:**
- El GPS tiene **precisión inherente limitada** (típicamente 3-5 metros en condiciones óptimas)
- En condiciones urbanas (edificios, túneles, árboles): **5-15 metros de error**
- Con múltiples puntos GPS, estos errores se **acumulan**

**Conclusión:** Siempre habrá una **incertidumbre** en el cálculo de distancia GPS.

---

## 📊 Fuentes de Error en Distancia GPS

### 1. **Error de Precisión GPS (Inherente)**

**Precisión típica:**
- GPS civil: **3-5 metros** en condiciones óptimas
- GPS en ciudad: **5-15 metros** (edificios, árboles)
- GPS en túneles/garajes: **50-100 metros** o sin señal

**Impacto en distancia:**
- Con 10,000 puntos GPS y error de 5m por punto
- Error acumulado potencial: **50 km** (si todos los errores se suman en la misma dirección)
- En la práctica: **±2-5%** de error típico

### 2. **Ruido GPS (Zigzags, Rebotes)**

**Problemas:**
- Puntos GPS que "rebotan" (saltan de un lado a otro)
- Zigzags que no existen en la realidad
- Puntos fuera de la ruta real

**Ejemplo:**
```
Ruta real: A → B (línea recta, 1 km)
GPS muestra: A → A1 → A2 → A3 → B (zigzag, 1.2 km)
Error: +0.2 km (20% sobreestimación)
```

**Impacto:** Puede sumar **10-30%** de distancia falsa

### 3. **Frecuencia de Muestreo**

**Problema:**
- GPS no captura cada metro recorrido
- Si muestrea cada 10 segundos a 50 km/h = **138 metros entre puntos**
- Movimiento entre puntos se asume en línea recta (Haversine)

**Impacto:**
- Subestima en curvas (asume línea recta)
- Sobreestima si hay zigzags entre puntos
- Error típico: **±1-3%**

### 4. **Filtros Aplicados**

**Filtros que afectan la distancia:**
- Zona Madrid: Elimina puntos fuera de zona (correcto)
- Satélites >= 4: Elimina puntos de baja calidad (correcto)
- Saltos >10 km: Elimina errores grandes (correcto)
- Rebotes >160 km/h: Elimina velocidades imposibles (correcto)
- Smoothing: Reduce zigzags (puede eliminar movimiento real)

**Impacto:**
- Cada filtro puede eliminar puntos válidos o inválidos
- Error acumulado: **±2-5%**

---

## 🔬 Análisis de Precisión Real

### Método 1: Cálculo Sin Filtros (Raw GPS)

**Distancia:** 2,687.80 km

**Problemas:**
- ❌ Incluye ruido GPS (zigzags, rebotes)
- ❌ Incluye puntos fuera de Madrid
- ❌ Incluye puntos de baja calidad
- ❌ Sobreestima distancia real

**Precisión estimada:** ±10-15% (sobreestima)

---

### Método 2: Con Filtros, Sin Smoothing

**Distancia:** 2,687.80 km (mismo que sin filtros en este caso)

**Problemas:**
- ✅ Filtros eliminan puntos inválidos
- ❌ Aún incluye zigzags y ruido GPS
- ❌ Sobreestima distancia real

**Precisión estimada:** ±5-10% (sobreestima)

---

### Método 3: Con Filtros + Smoothing Alpha 0.6

**Distancia:** 2,001.2 km

**Ventajas:**
- ✅ Elimina zigzags y ruido GPS
- ✅ Suaviza trayectorias
- ✅ Más cercano a ruta real

**Problemas:**
- ⚠️ Puede eliminar algo de movimiento real en curvas cerradas
- ⚠️ Reducción del 25% puede ser demasiado o poco

**Precisión estimada:** ±3-5% (más preciso, pero aún incertidumbre)

---

## 🎯 ¿Cuál es la Distancia "Real"?

### Respuesta Honesta:

**NO PODEMOS SABERLO CON CERTEZA ABSOLUTA**

**Razones:**
1. GPS tiene error inherente (3-15 metros)
2. No tenemos datos de odómetro del vehículo
3. No tenemos datos de rutas planificadas
4. Solo tenemos puntos GPS con incertidumbre

**Lo que SÍ podemos hacer:**
- ✅ Aplicar filtros para eliminar errores obvios
- ✅ Usar smoothing para reducir zigzags
- ✅ Validar que los valores son razonables
- ✅ Estimar el rango de incertidumbre

---

## 📊 Rango de Incertidumbre Estimado

### Para 2,001.2 km (Alpha 0.6):

**Rango probable:**
- **Mínimo:** 1,900 km (si smoothing eliminó algo de movimiento real)
- **Máximo:** 2,100 km (si aún hay algo de ruido GPS)
- **Más probable:** 1,950 - 2,050 km

**Incertidumbre:** ±5% (típico para GPS en ciudad)

---

## 🔍 Cómo Validar la Precisión

### Método 1: Comparar con Odómetro (Si Disponible)

**Si tienes acceso al odómetro del vehículo:**
- Comparar distancia GPS vs odómetro
- Calcular diferencia porcentual
- Ajustar algoritmo si es necesario

**Precisión esperada:** Odómetro suele tener ±2-3% de error

---

### Método 2: Validar con Rutas Conocidas

**Si conoces rutas específicas:**
- Comparar distancia GPS vs distancia real de ruta
- Validar en múltiples rutas
- Calcular error promedio

**Ejemplo:**
- Ruta conocida: 50 km
- GPS calcula: 52 km
- Error: +4%

---

### Método 3: Análisis Estadístico

**Validar que:**
- Distancia promedio por día es razonable
- Velocidad promedio es razonable
- No hay saltos imposibles
- Valores son consistentes entre sesiones

**Tu caso:**
- 2,001.2 km / 31 días = 64.6 km/día ✅ (razonable)
- 57.5 km/h promedio ✅ (razonable)
- Sin saltos >10 km ✅ (filtrado)

---

## 💡 Conclusión

### ¿Son Estimaciones o Aproximaciones?

**SÍ, son aproximaciones con incertidumbre inherente.**

**Nivel de precisión:**
- **Sin filtros:** ±10-15% (sobreestima)
- **Con filtros:** ±5-10% (sobreestima)
- **Con filtros + smoothing:** ±3-5% (más preciso)

**Distancia "real" probable:**
- **Rango:** 1,900 - 2,100 km
- **Valor más probable:** ~2,000 km
- **Incertidumbre:** ±5%

---

## 🔧 Recomendaciones

### Para Mejorar la Precisión:

1. **Validar con odómetro** (si disponible)
   - Comparar GPS vs odómetro
   - Ajustar algoritmo según diferencia

2. **Validar con rutas conocidas**
   - Probar en rutas con distancia conocida
   - Calibrar smoothing según resultados

3. **Usar múltiples fuentes**
   - GPS + acelerómetro (si disponible)
   - GPS + mapas (routing)
   - Validación cruzada

4. **Documentar incertidumbre**
   - Mostrar rango de valores posibles
   - Indicar nivel de confianza
   - No presentar como "exacto"

---

## 📝 Resumen Ejecutivo

### Pregunta: ¿Cuáles son los km recorridos REALES?

**Respuesta:**
- ❌ **NO hay km "exactos"** - GPS tiene error inherente
- ✅ **Rango probable:** 1,900 - 2,100 km
- ✅ **Valor calculado:** 2,001.2 km (con incertidumbre ±5%)
- ✅ **Es una aproximación**, no una medida exacta

**Para tener certeza absoluta necesitarías:**
- Odómetro del vehículo
- O validación con rutas conocidas
- O múltiples fuentes de datos

**Con solo GPS:** Incertidumbre de ±3-5% es lo mejor que podemos lograr.

---

**Fecha:** 2025-11-18  
**Autor:** Sistema de Auditoría DobackSoft

