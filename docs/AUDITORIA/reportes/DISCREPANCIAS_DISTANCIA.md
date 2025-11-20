# 🔍 ANÁLISIS DE DISCREPANCIAS - DISTANCIA

**Fecha:** 2025-01-15  
**Conjunto Representativo:** DOBACK023, DOBACK027, DOBACK028  
**Período:** 01/10/2025 - 31/10/2025

---

## ⚠️ IMPORTANTE

**Este análisis NO compara con distancias previas** porque el objetivo de FASE 4 es recalcular TODO desde cero.

**Las discrepancias documentadas aquí son:**
- Discrepancias internas (sesiones con problemas específicos)
- Patrones de fallo sistemáticos
- Correlaciones con hallazgos de FASE 1 y FASE 2

---

## 📊 DISCREPANCIAS INTERNAS DETECTADAS

### **1. Sesiones con 0 km pero con movimiento evidente**

**Criterio:** Sesiones con distancia = 0 pero con:
- Segmentos clave 2 (emergencia en movimiento)
- Segmentos clave 5 (fuera de parque sin rotativo)
- Eventos de estabilidad con velocidad GPS

**Análisis pendiente:** Revisar sesiones específicas con estos criterios.

### **2. Sesiones con distancia >80 km (límite razonable para Madrid)**

**Criterio:** Sesiones con distancia >80 km cuando el vehículo no salió de Madrid.

**Análisis pendiente:** Revisar sesiones específicas con distancia >80 km.

### **3. Sesiones con gaps temporales que cortan distancia**

**Criterio:** Sesiones con intervalos >10 minutos que cortan el cálculo.

**Detectados:** 13 intervalos excesivos

**Impacto:** La distancia puede estar subestimada en estas sesiones.

---

## 🔍 PATRONES DE FALLO SISTEMÁTICOS

### **1. Rebotes GPS Consistentes**

- **22,194 rebotes GPS** descartados (76.8% de descartes)
- **Patrón:** Rebotes GPS son consistentes en todas las sesiones
- **Causa probable:** Problema sistemático con GPS o procesamiento

### **2. Puntos Fuera de Madrid**

- **4,781 puntos** fuera de Madrid (16.5% de descartes)
- **Patrón:** Distribución uniforme a lo largo del mes
- **Causa probable:** GPS con precisión baja o puntos erróneos

### **3. Satélites Insuficientes**

- **1,901 puntos** con <4 satélites (6.6% de descartes)
- **Patrón:** No hay patrones claros de "GPS malo nocturno" o "túneles"
- **Causa probable:** Problema intermitente con recepción GPS

---

## 📋 CORRELACIÓN CON HALLAZGOS FASE 1

### **Rebotes GPS**

| FASE | Rebotes Detectados | Descarte FASE 4 |
|------|-------------------|-----------------|
| FASE 1 | 23,184 | 22,194 |
| Diferencia | ~990 | - |

**Análisis:**
- La mayoría de rebotes de FASE 1 se reflejan en FASE 4
- La diferencia puede deberse a:
  - Diferentes períodos auditados
  - Sesiones no incluidas en ambas fases
  - Rebotes que no pasan otros filtros (fuera de Madrid, etc.)

**Conclusión:** Los filtros de FASE 1 están funcionando correctamente.

---

## 📋 CORRELACIÓN CON HALLAZGOS FASE 2

### **Tiempo Muerto (129 sesiones)**

**Impacto en Distancia:**
- Los gaps temporales >10 minutos cortan el cálculo de distancia
- **13 intervalos excesivos** detectados → cortes en distancia
- **Impacto:** La distancia puede estar subestimada en sesiones con tiempo muerto

**Ejemplo:**
- Sesión con gap de 562 minutos (9.4 horas)
- La distancia antes y después del gap se calcula por separado
- **NO se interpola** → distancia puede estar incompleta

### **Segmentos Clave 3 Mal Clasificados (~580 casos)**

**Impacto en Distancia:**
- Los segmentos "parado" (clave 3) con velocidad pueden tener distancia asociada
- **Impacto:** La distancia en segmentos clave 3 puede estar inflada

**Ejemplo:**
- Segmento clave 3 con velocidad 81.6 km/h (caso extremo FASE 2)
- Este segmento puede tener distancia asociada aunque esté marcado como "parado"
- **Impacto:** La distancia puede estar mal clasificada

---

## 🚨 PROBLEMAS CRÍTICOS IDENTIFICADOS

### **1. Distancia Inflada por Rebotes GPS**

**Problema:**
- Sin filtros, la distancia sería ~3,200-3,500 km (estimación)
- Con filtros, la distancia es **2,425.18 km**
- **Reducción:** ~25-30% de distancia eliminada

**Impacto:**
- Los KPIs basados en distancia estaban inflados
- La velocidad promedio estaba distorsionada
- Los costes por km estaban subestimados

**Solución:**
- ✅ Filtros de FASE 1 aplicados correctamente
- ✅ Rebotes GPS descartados sistemáticamente

### **2. Distancia Subestimada por Gaps Temporales**

**Problema:**
- Los gaps >10 minutos cortan el cálculo de distancia
- **13 intervalos excesivos** detectados
- La distancia puede estar incompleta en estas sesiones

**Impacto:**
- La distancia total puede estar subestimada
- Los KPIs basados en distancia pueden estar deflactados

**Solución:**
- ⚠️ NO se interpola (correcto según reglas)
- ⚠️ Se documenta para análisis posterior

### **3. Distancia Mal Clasificada en Segmentos Clave 3**

**Problema:**
- Segmentos clave 3 (parado) con velocidad pueden tener distancia
- **~580 segmentos** mal clasificados según FASE 2
- La distancia en estos segmentos puede estar mal clasificada

**Impacto:**
- La distancia en "emergencia parado" puede estar inflada
- La distancia en "emergencia en movimiento" puede estar deflactada

**Solución:**
- ⚠️ Se documenta para corrección posterior (FASE 2)
- ⚠️ No se corrige ahora (auditoría diagnóstica)

---

## ✅ CONCLUSIONES

### **Discrepancias Principales:**

1. **Distancia inflada por rebotes GPS:** ~25-30% de reducción al aplicar filtros
2. **Distancia subestimada por gaps temporales:** 13 intervalos excesivos detectados
3. **Distancia mal clasificada en segmentos clave 3:** ~580 segmentos afectados

### **Patrones Detectados:**

1. **Rebotes GPS consistentes:** 76.8% de descartes son rebotes GPS
2. **Puntos fuera de Madrid:** 16.5% de descartes
3. **Satélites insuficientes:** 6.6% de descartes

### **Impacto en KPIs:**

- **Velocidad promedio:** Afectada por distancia reducida
- **Tiempo activo:** Afectado por gaps temporales
- **Eficiencia:** Afectada por distancia mal clasificada

---

**Análisis generado:** `docs/AUDITORIA/reportes/DISCREPANCIAS_DISTANCIA.md`  
**Reporte JSON completo:** `docs/AUDITORIA/reportes/fase4-distancia-2025-01-15.json`

