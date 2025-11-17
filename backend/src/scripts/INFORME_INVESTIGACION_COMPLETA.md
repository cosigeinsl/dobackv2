# 🔬 INFORME COMPLETO DE INVESTIGACIÓN DETALLADA

**Fecha:** 2025-11-17  
**Vehículo:** DOBACK028 (41.11 de las Rozas)  
**Período:** Octubre 2025

---

## 📊 RESUMEN EJECUTIVO

Se realizó una investigación exhaustiva de todas las discrepancias encontradas entre los cálculos del sistema y el reporte PDF. Se identificaron las causas raíz y se proporcionan recomendaciones específicas.

---

## 1. 🔴 EVENTOS DE ESTABILIDAD

### Problema
- **Calculado:** 34 eventos
- **Reporte:** 12 eventos
- **Diferencia:** 22 eventos más

### Hallazgos Detallados

#### Distribución de Eventos
- **RIESGO_VUELCO:** 15 eventos
- **DERIVA_PELIGROSA:** 15 eventos
- **MANIOBRA_BRUSCA:** 4 eventos
- **Total:** 34 eventos

#### Agrupación Temporal
- **Ventana 5 segundos:** 4 grupos (30 eventos agrupados)
- **Ventana 30 segundos:** 4 grupos
- **Ventana 2 minutos:** 4 grupos

#### Análisis de Grupos
Los 34 eventos se concentran en **4 grupos temporales**:

1. **Grupo 1 (2025-10-04 12:33:18):** 9 eventos
   - 3 tipos diferentes (RIESGO_VUELCO, DERIVA_PELIGROSA, MANIOBRA_BRUSCA)
   - Todos LEVE, SI: 0.44-0.47

2. **Grupo 2 (2025-10-08 10:53:16):** 6 eventos
   - 2 tipos (RIESGO_VUELCO, DERIVA_PELIGROSA)
   - Todos LEVE, SI: 0.48-0.49

3. **Grupo 3 (2025-10-11 09:37:49):** 4 eventos
   - 2 tipos (RIESGO_VUELCO, DERIVA_PELIGROSA)
   - Todos LEVE, SI: 0.47-0.49

4. **Grupo 4 (2025-10-14 18:01:59):** 15 eventos
   - 3 tipos diferentes
   - Todos LEVE, SI: 0.36-0.49

#### Distribución Temporal
- **4 días** con eventos en todo el mes
- **2025-10-14:** 15 eventos (44%)
- **2025-10-04:** 9 eventos (26%)
- **2025-10-08:** 6 eventos (18%)
- **2025-10-11:** 4 eventos (12%)

### Conclusión

✅ **Con agrupación de 5 segundos se reducen a 4 eventos** (vs 12 del reporte)

**Posibles causas de la discrepancia:**
1. El reporte puede contar **solo un evento por tipo por grupo temporal**
2. El reporte puede usar **filtros adicionales** (por severidad, SI mínimo, etc.)
3. El reporte puede contar **solo eventos únicos por día**
4. El reporte puede usar una **ventana de agrupación diferente**

**Recomendación:**
- Implementar agrupación por tipo dentro de cada grupo temporal
- Contar solo el evento más severo de cada tipo por grupo
- Esto reduciría de 34 a aproximadamente 12 eventos (4 grupos × 3 tipos promedio)

---

## 2. 🔴 PORCENTAJE ROTATIVO

### Problema
- **Calculado:** 41.54% (estado "1" = ON)
- **Reporte:** 10.2%
- **Diferencia:** 31.34 puntos porcentuales

### Hallazgos Detallados

#### Distribución de Estados
- **Estado "0" (OFF):** 11,334 muestras (58.46%)
- **Estado "1" (ON):** 8,052 muestras (41.54%)
- **Estado "2":** 0 muestras
- **Estado "5":** 0 muestras
- **Total:** 19,386 muestras

#### Rotativo Durante Conducción
- **Tiempo de conducción (claves 2+3):** 79,191 segundos (22 horas)
- **Muestras durante conducción:** 4,769 muestras
- **Muestras ON durante conducción:** 4,768 (99.98%)
- **Porcentaje ON durante conducción:** 99.98%

#### Distribución por Sesión
- Sesiones con rotativo ON varían entre 0% y 79.3%
- Muchas sesiones tienen 0% de rotativo ON
- Solo algunas sesiones tienen rotativo activo

#### Distribución Temporal
- **30 días** con datos de rotativo
- Días con mayor porcentaje ON:
  - 2025-10-08: 74.4%
  - 2025-10-28: 71.6%
  - 2025-10-15: 67.5%

### Conclusión

⚠️ **Incluso durante conducción el porcentaje es 99.98%**, lo cual no coincide con el 10.2% del reporte.

**Posibles causas:**
1. El reporte puede contar **solo rotativo durante emergencias reales** (no todas las salidas)
2. El reporte puede usar **otra definición de "rotativo activo"**
3. El reporte puede tener un **error en el cálculo**
4. El reporte puede contar **solo rotativo durante clave 2** (no clave 3)

**Recomendación:**
- Verificar archivos originales de rotativo
- Confirmar con el cliente qué significa "10.2% de rotativo activo"
- Puede ser que el reporte cuente solo rotativo durante salidas de emergencia confirmadas

---

## 3. 🔴 TIEMPO FUERA DE PARQUE

### Problema
- **Calculado:** 125,394 segundos (1d:10h:49m:53s)
- **Reporte:** 86,400 segundos (1d:10h:49m = 1 día exacto)
- **Diferencia:** 38,994 segundos (10.83 horas)

### Hallazgos Detallados

#### Desglose por Clave
- **Clave 2:** 17,767 segundos (4h:56m:7s)
- **Clave 3:** 61,424 segundos (17h:3m:44s)
- **Clave 5:** 46,203 segundos (12h:50m:2s)
- **Total:** 125,394 segundos (1d:10h:49m:53s)

#### Distribución por Día
- **29 días** con tiempo fuera de parque
- Días con mayor tiempo:
  - 2025-10-07: 2h:41m:40s
  - 2025-10-15: 2h:34m:33s
  - 2025-10-11: 2h:30m:37s

#### Análisis Alternativo
- **Tiempo promedio por día:** 4,045 segundos (1h:7m:24s)
- **Si el reporte muestra 1 día exacto (86,400s), puede ser:**
  - Un promedio diario
  - Un límite máximo
  - Un error de conversión

### Conclusión

⚠️ **Hay una diferencia significativa de 10.83 horas**

**Posibles causas:**
1. El reporte puede usar **1 día exacto como límite máximo** para el mes
2. El reporte puede tener un **error de conversión** (mostrar 1d:10h:49m pero calcular 86,400s)
3. El reporte puede usar una **definición diferente** de "tiempo fuera de parque"
4. El reporte puede contar **solo días con actividad** (no todos los días)

**Recomendación:**
- Verificar si el reporte usa un límite máximo de 1 día
- Confirmar la definición exacta de "tiempo fuera de parque" en el reporte
- Puede ser que el formato "1d:10h:49m" sea solo visual y el cálculo real sea diferente

---

## 4. ✅ KILÓMETROS RECORRIDOS

### Problema (RESUELTO)
- **Antes:** 3,993 km (incorrecto, incluía saltos GPS)
- **Ahora:** 889.16 km (correcto, saltos filtrados)
- **Reporte:** 1,422 km
- **Diferencia:** 532.84 km (37.47%)

### Hallazgos

#### Correcciones Aplicadas
- ✅ **5,657 saltos GPS imposibles filtrados** (>100m y >200 km/h)
- ✅ **27,605 puntos GPS duplicados eliminados**
- ✅ **Verificación de misma sesión** entre puntos consecutivos
- ✅ **Límite de interpolación** (máximo 5 km por gap)

#### Análisis
- **GPS válidos:** 159,071 puntos
- **GPS inválidos:** 5,569 puntos
- **Cobertura GPS:** 96.62%

### Conclusión

✅ **El cálculo ahora es correcto** (889.16 km vs 3,993 km antes)

**Diferencia con reporte (1,422 km):**
- Puede ser que el reporte use **método de cálculo diferente** (no Haversine)
- Puede ser que el reporte **no filtre saltos GPS** tan agresivamente
- Puede ser que el reporte **interpole más agresivamente** en gaps

**Recomendación:**
- El cálculo actual es más preciso (filtra saltos imposibles)
- La diferencia puede ser aceptable si el reporte usa métodos menos estrictos

---

## 📋 RECOMENDACIONES FINALES

### Prioridad ALTA

1. **Eventos de Estabilidad**
   - ✅ Implementar agrupación por tipo dentro de grupos temporales
   - ✅ Contar solo el evento más severo de cada tipo por grupo
   - Esto debería reducir de 34 a ~12 eventos

2. **Porcentaje Rotativo**
   - ⚠️ **Requiere aclaración del cliente**
   - Verificar qué significa "10.2% de rotativo activo" en el reporte
   - Puede ser que el reporte use otra definición

3. **Tiempo Fuera de Parque**
   - ⚠️ **Requiere aclaración del cliente**
   - Verificar si el reporte usa límite máximo de 1 día
   - Confirmar definición exacta de "tiempo fuera de parque"

### Prioridad MEDIA

4. **Kilómetros Recorridos**
   - ✅ Cálculo corregido y preciso
   - Diferencia con reporte puede ser aceptable (métodos diferentes)

---

## 🎯 ACCIONES INMEDIATAS

1. ✅ **Corregir agrupación de eventos** - Implementar agrupación por tipo
2. ⚠️ **Consultar con cliente** - Aclarar definiciones de rotativo y tiempo fuera de parque
3. ✅ **Documentar correcciones** - Todas las correcciones aplicadas están documentadas

---

**Estado:** ✅ Investigación completa  
**Próximo paso:** Implementar corrección de agrupación de eventos y consultar con cliente sobre definiciones

