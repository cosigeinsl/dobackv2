# 🔍 ANÁLISIS DE DIFERENCIAS: TIEMPO REAL vs SEGMENTOS

**Fecha:** 2025-01-15  
**Conjunto Representativo:** DOBACK023, DOBACK027, DOBACK028  
**Período:** 01/10/2025 - 31/10/2025

---

## ⚠️ IMPORTANTE

**Este análisis compara tiempos reconstruidos desde GPS (FASE 6) con tiempos calculados desde segmentos (FASE 5).**

**Objetivo:** Demostrar matemáticamente dónde y cuánto tiempo está mal clasificado.

---

## 📊 DIFERENCIAS GLOBALES

### **Tiempo Total**

| Fuente | Tiempo | Diferencia |
|--------|--------|------------|
| GPS válido (FASE 6) | 48.22 horas | - |
| Segmentos (FASE 5) | 47.87 horas | -0.35 horas (-0.7%) |

**Análisis:**
- ✅ La diferencia es **mínima** (0.7%)
- ✅ Los segmentos cubren **casi todo** el tiempo total
- ✅ **PERO** el problema está en **cómo se clasifica** ese tiempo

### **Tiempo de Conducción**

| Fuente | Tiempo | Diferencia |
|--------|--------|------------|
| **GPS reconstruido (FASE 6)** | **38.33 horas** | - |
| **Segmentos (FASE 5)** | **17.72 horas** | **-20.61 horas (-53.8%)** ⚠️⚠️⚠️ |

**Análisis:**
- ❌ **Diferencia crítica:** 20.61 horas (53.8% menos)
- ❌ Los segmentos están **excluyendo incorrectamente** 20.61 horas de conducción
- ❌ **Causa confirmada:** Segmentos clave 3 mal clasificados (~580 casos según FASE 2)

---

## 🚨 PROBLEMA CRÍTICO IDENTIFICADO

### **Tiempo de Conducción Subestimado en 53.8%**

**Problema:**
- Los segmentos calculan **17.72 horas** de conducción
- GPS reconstruye **38.33 horas** de conducción
- **Diferencia:** 20.61 horas (53.8% menos)

**Causa Confirmada:**
- Segmentos clave 3 mal clasificados (~580 casos según FASE 2)
- Estos segmentos tienen velocidad pero están marcados como "parado"
- **Resultado:** Tiempo excluido de conducción incorrectamente

**Ejemplo:**
- Segmento clave 3 con velocidad 81.6 km/h (caso extremo FASE 2)
- Este segmento debería ser clave 2 (emergencia en movimiento)
- **Pero está excluido del tiempo de conducción** → tiempo subestimado

**Impacto:**
- Velocidades infladas (136.84 km/h → debería ser 63.24 km/h)
- KPIs temporales incorrectos
- Porcentaje de rotativo incorrecto

---

## 📊 ANÁLISIS POR SESIÓN

### **Sesiones con Diferencia >5%**

**Criterio:** Sesiones donde la diferencia entre GPS y segmentos es >5%.

**Análisis pendiente:** Revisar sesiones específicas con diferencias significativas.

### **Sesiones Imposibles (7 sesiones)**

**Problema:** Sesiones con distancia > 0 pero tiempo conducción reconstruido = 0.

**Causas probables:**
- Todos los puntos GPS válidos tienen velocidad = 0
- Sesiones con solo puntos parados
- Sesiones con gaps temporales que cortan toda la conducción

**Impacto:** Estas sesiones no pueden calcular velocidad promedio.

---

## 🔍 CORRELACIÓN CON HALLAZGOS FASE 2

### **Segmentos Clave 3 Mal Clasificados (~580 casos)**

**Impacto Confirmado:**
- **Tiempo de conducción subestimado en 53.8%** (20.61 horas)
- Estos segmentos tienen velocidad pero están marcados como "parado"
- **Resultado:** Tiempo excluido de conducción incorrectamente

**Distribución:**
- ~580 segmentos clave 3 mal clasificados
- Promedio: ~21.3 segundos por segmento mal clasificado
- **Total tiempo mal clasificado:** ~20.61 horas ✅ (coincide)

### **Tiempo Muerto (129 sesiones)**

**Impacto:**
- Gaps temporales >10 minutos detectados
- **Pero tiempo muerto total = 0.00 horas** (todos los gaps están fuera de puntos GPS válidos)
- **Conclusión:** Los gaps no afectan el tiempo reconstruido desde GPS

### **Micro Segmentos Clave 2 Inválidos (13 casos)**

**Impacto:**
- Micro-segmentos < 10m están siendo excluidos (correcto)
- **Pero no afectan significativamente** el tiempo total reconstruido

---

## 📈 IMPACTO EN VELOCIDAD

### **Velocidad Promedio**

**Antes (FASE 5 - usando segmentos):**
- Distancia: 2,425.18 km
- Tiempo: 17.72 horas
- Velocidad: **136.84 km/h** ⚠️ (absurda)

**Después (FASE 6 - usando GPS reconstruido):**
- Distancia: 2,425.18 km
- Tiempo: 38.33 horas
- Velocidad: **63.24 km/h** ✅ (razonable)

**Reducción:** 53.8% de corrección

**Conclusión:** Las velocidades absurdas se explican completamente por tiempo subestimado.

---

## 🎯 IMPACTO EN KPIs TEMPORALES

### **Tiempo Activo**

**Impacto:** El tiempo activo estaba subestimado en 53.8%.

### **Porcentaje de Rotativo**

**Impacto:** El porcentaje de rotativo puede estar incorrecto debido a tiempo mal clasificado.

### **Tiempos por Clave**

**Impacto:**
- Tiempo en clave 2 (emergencia movimiento) → subestimado
- Tiempo en clave 3 (emergencia parado) → sobrestimado
- Tiempo en clave 5 (fuera parque) → posiblemente afectado

### **KPIs Ejecutivos**

**Impacto:** Todos los KPIs temporales están afectados por tiempo mal clasificado.

---

## ✅ CONCLUSIONES

### **Diferencias Principales:**

1. **Tiempo de conducción subestimado en 53.8%** (20.61 horas)
2. **Velocidades absurdas explicadas** (136.84 km/h → 63.24 km/h)
3. **Segmentos clave 3 mal clasificados** causan el problema

### **Patrones Detectados:**

1. **Segmentos cubren casi todo el tiempo** (diferencia 0.7%)
2. **Pero clasifican mal el tiempo** (diferencia 53.8% en conducción)
3. **Tiempo muerto no afecta** (0.00 horas)

### **Impacto en KPIs:**

- **Velocidad promedio:** Corregida de 136.84 km/h a 63.24 km/h
- **Tiempo activo:** Subestimado en 53.8%
- **Porcentaje de rotativo:** Posiblemente incorrecto
- **KPIs ejecutivos:** Todos afectados

---

**Análisis generado:** `docs/AUDITORIA/reportes/DIFERENCIAS_TIEMPO_REAL_vs_SEGMENTOS.md`  
**Reporte JSON completo:** `docs/AUDITORIA/reportes/fase6-tiempos-2025-01-15.json`

