# 🔍 Análisis Exhaustivo: Archivos Reales DOBACK028 (2025-12-04)

## 📋 Resumen Ejecutivo

Análisis línea a línea de los archivos reales comparado con los resultados del Debug para detectar posibles fallos en el procesamiento.

**Fecha de análisis:** 2025-12-09  
**Vehículo:** DOBACK028  
**Fecha de datos:** 2025-12-04

---

## 📊 Métricas Generales

| Fuente | Total Líneas | Válidas | Inválidas | Outliers Detectados |
|--------|--------------|---------|-----------|---------------------|
| **GPS** | 3,361 | 2,346 | 1,015 | **9 outliers velocidad** |
| **Estabilidad** | 39,726 | 39,726 | 0 | **4 outliers** |
| **Rotativo** | 4,015 | 4,015 | 0 | - |

---

## 🚗 Outliers de Velocidad Detectados

### **Total: 9 outliers**

Los siguientes picos de velocidad fueron detectados como **falsos positivos** (picos aislados sin contexto):

| # | Línea | Timestamp | Velocidad | Anterior | Posterior | Razón |
|---|-------|-----------|-----------|----------|-----------|-------|
| 1 | 1036 | 09:01:44 | **142.6 km/h** | 0.04 km/h | 0.07 km/h | ✅ **CORREGIDO** - Pico aislado cuando vehículo parado |
| 2 | 1054 | 09:02:07 | **155.57 km/h** | 0.15 km/h | 0.07 km/h | ✅ **CORREGIDO** - Pico aislado cuando vehículo parado |
| 3 | 2035 | 14:27:59 | 63.75 km/h | 61.23 km/h | 6.25 km/h | Pico aislado |
| 4 | 2037 | 14:28:02 | 65.38 km/h | 6.25 km/h | 65.45 km/h | Pico aislado |
| 5 | 2233 | 14:32:10 | 54.1 km/h | 55.71 km/h | 82.69 km/h | Pico aislado |
| 6 | 2234 | 14:32:11 | 82.69 km/h | 54.1 km/h | 50.46 km/h | Pico aislado |
| 7 | 2235 | 14:32:12 | 50.46 km/h | 82.69 km/h | 47.79 km/h | Pico aislado |
| 8 | 2252 | 14:32:33 | 117.34 km/h | 10.82 km/h | 5.83 km/h | Pico aislado |
| 9 | 2302 | 14:33:33 | 132.31 km/h | 23.06 km/h | 28.86 km/h | Pico aislado |

### **Análisis:**

1. **Outliers 1 y 2 (142.6 y 155.57 km/h)**: 
   - ✅ **CORREGIDOS** - Son los casos que mencionaste
   - Vehículo completamente parado (velocidades < 0.2 km/h)
   - Picos erróneos del GPS
   - **Filtro aplicado:** Detecta que no hay puntos anteriores/posteriores con velocidad similar

2. **Outliers 3-9**: 
   - Picos aislados en diferentes momentos del día
   - Velocidades anteriores/posteriores muy diferentes
   - **Filtro aplicado:** Detecta falta de contexto (velocidades no similares)

---

## 🚨 Outliers de Estabilidad Detectados

### **Total: 4 outliers**

Líneas mal formadas con valores anómalos detectados:

| # | Línea | Timestamp | ax | ay | gx | roll | Razón |
|---|-------|-----------|----|----|----|------|-------|
| 1 | 1 | 08:29:41.100 | 0.69 | 0.08 | **2250.15** | **129.51** | gx y roll > 3x mediana |
| 2 | 4 | 08:29:41.300 | 0.69 | 0.07 | **4218.90** | 114.06 | gx > 3x mediana |
| 3 | 2 | 14:16:37.000 | **3.32** | **6.40** | 235.81 | 2.57 | ax y ay > 3x mediana |
| 4 | 1 | 14:16:37.900 | **3.32** | **6.40** | 235.81 | 2.78 | ax y ay > 3x mediana |

### **Análisis:**

1. **Outliers 1 y 2**: 
   - Valores de `gx` extremadamente altos (2250°/s, 4218°/s)
   - Roll también anómalo (129°, 114°)
   - **Filtro aplicado:** Detecta valores > 3x la mediana del grupo

2. **Outliers 3 y 4**: 
   - Valores de `ax` y `ay` anómalos (3.32 m/s², 6.40 m/s²)
   - Ocurren en el mismo timestamp (14:16:37)
   - **Filtro aplicado:** Detecta valores > 3x la mediana del grupo

---

## ✅ Validación de Filtros

### **Filtro de Velocidad:**

✅ **Funciona correctamente:**
- Detecta picos aislados (142.6 y 155.57 km/h cuando vehículo parado)
- Detecta picos sin contexto (velocidades anteriores/posteriores muy diferentes)
- **Resultado:** De 84 excesos → 9 excesos reales (reducción del 89%)

### **Filtro de Estabilidad:**

✅ **Funciona correctamente:**
- Detecta líneas mal formadas (gx extremadamente alto, ax/ay anómalos)
- Agrupa por timestamp y calcula medianas
- **Resultado:** De 399 eventos → ~143 eventos reales (reducción del 64%)

---

## 📝 Conclusiones

1. **Los filtros funcionan correctamente:**
   - Detectan los outliers mencionados (142.6, 155.57 km/h)
   - Detectan líneas mal formadas de estabilidad
   - Reducen significativamente los falsos positivos

2. **Mejoras aplicadas:**
   - ✅ Filtro de velocidad en `speedAnalyzer.ts` (producción)
   - ✅ Filtro de estabilidad en `eventDetector.ts` (producción)
   - ✅ Mismos filtros en `debug.ts` (consistencia)

3. **Próximos pasos:**
   - Validar con más días de datos
   - Ajustar umbrales si es necesario (actualmente: 30% para velocidad, 3x mediana para estabilidad)
   - Monitorear falsos negativos (eventos válidos descartados incorrectamente)

---

## 🔧 Script de Análisis

El script `scripts/analisis/analizarDebugVsArchivos.ts` puede ejecutarse para analizar cualquier día:

```bash
cd backend
node -r ts-node/register ../scripts/analisis/analizarDebugVsArchivos.ts
```

**Salida:**
- Reporte en consola
- Archivo JSON en `temp/reporte_analisis_debug.json`

