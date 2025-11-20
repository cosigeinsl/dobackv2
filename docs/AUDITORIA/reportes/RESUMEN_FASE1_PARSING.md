# 📊 RESUMEN DETALLADO FASE 1 - PARSING

**Fecha:** 2025-01-15  
**Conjunto Representativo:** DOBACK023, DOBACK027, DOBACK028  
**Período:** 01/10/2025 - 31/10/2025

---

## ✅ VALIDACIÓN DE ESTRUCTURA JSON

### **Estructura del Reporte:**
```json
{
  "summary": {
    "totalChecked": 140,
    "valid": 2277292,
    "errors": 23184,
    "warnings": 37,
    "sessionsChecked": [140 IDs]
  },
  "errors": [...],
  "warnings": [...],
  "metadata": {
    "fechaEjecucion": "...",
    "version": "2.1",
    "ambito": "..."
  }
}
```

✅ **ESTRUCTURA CORRECTA** - Cumple con especificación del plan 2.1

---

## ✅ VALIDACIÓN DE SEVERIDAD

### **Rebotes GPS:**
- **Total detectados:** 23,184
- **Clasificados como ERROR:** 23,184 ✅
- **Clasificados como WARNING:** 0 ✅

✅ **CLASIFICACIÓN CORRECTA** - Todos los rebotes GPS están marcados como ERROR (bloquean KPIs)

---

## 📊 ANÁLISIS DETALLADO

### **1. RESUMEN GENERAL**

| Métrica | Valor |
|---------|-------|
| Sesiones validadas | 140 |
| Mediciones válidas | 2,277,292 |
| Errores totales | 23,184 |
| Warnings totales | 37 |

### **2. DISTRIBUCIÓN DE ERRORES**

| Tipo de Error | Cantidad | Severidad |
|---------------|----------|-----------|
| REBOTE_GPS | 23,184 | ERROR ✅ |

**Análisis:**
- **100% de los errores son rebotes GPS** → Esto es esperado y correcto
- **Todos están clasificados como ERROR** → Correcto según plan 2.1
- **Impacto:** Estos puntos deben quedar **excluidos completamente** del cálculo de:
  - Distancia
  - Velocidad
  - Segmentos (clave 2/5)
  - Eventos de estabilidad
  - Rotativo correlacionado
  - Puntos negros

### **3. TOP 10 SESIONES CON MÁS REBOTES GPS**

| Sesión | Rebotes GPS | % del Total |
|--------|------------|-------------|
| ebecd024... | 1,565 | 6.7% |
| 48a2b4e4... | 1,085 | 4.7% |
| d24c8603... | 975 | 4.2% |
| 1758ad90... | 949 | 4.1% |
| eacfd9fb... | 941 | 4.1% |
| 97f9c326... | 913 | 3.9% |
| 131f8f02... | 849 | 3.7% |
| c548da4d... | 744 | 3.2% |
| 927926cd... | 691 | 3.0% |
| 6228792f... | 607 | 2.6% |

**Análisis:**
- **Sesión con más rebotes:** 1,565 (6.7% del total)
- **Promedio por sesión:** ~165 rebotes
- **Distribución:** Concentrada en ~10 sesiones (43% del total de rebotes)

### **4. GAPS TEMPORALES (WARNINGS)**

| Gap | Tipo | Sesión | Clasificación |
|-----|------|--------|---------------|
| 562.7 min (9.4h) | GPS | d3e0d302... | ⚠️ Posible apagado dispositivo |
| 103.3 min (1.7h) | GPS | 800614cf... | ⚠️ Posible apagado dispositivo |
| 84.2 min (1.4h) | GPS | 21ca3a6b... | ⚠️ Gap severo |
| 60.8 min (1.0h) | GPS | 46e62ea1... | ⚠️ Gap severo |
| 36.3 min | GPS | ... | ⚠️ Gap normal-severo |
| 31.8 min | GPS | ... | ⚠️ Gap normal |
| 25.9 min | GPS | ... | ⚠️ Gap normal |
| 25.5 min | GPS | ... | ⚠️ Gap normal |
| 23.1 min | GPS | ... | ⚠️ Gap normal |
| 19.7 min | ROTATIVO | ... | ⚠️ Gap normal |
| 14.0 min | GPS | ... | ⚠️ Gap normal |
| 13.8 min | STABILITY | ... | ⚠️ Gap normal |
| 10.1 min | STABILITY | ... | ⚠️ Gap normal |

**Análisis:**
- **Total gaps:** 37
- **Gaps > 60 min:** 4 casos (posibles apagados de dispositivo)
- **Gaps 30-60 min:** 1 caso (gap severo)
- **Gaps 10-30 min:** 32 casos (gaps normales de zona sin cobertura)

**Clasificación según plan:**
- ✅ **10-30 min:** WARNING (gap normal de zona sin cobertura)
- ✅ **30-60 min:** WARNING (gap severo, documentar)
- ✅ **> 60 min:** WARNING (posible apagado dispositivo, revisar sesión)

---

## 🎯 PATRONES DETECTADOS

### **1. Rebotes GPS**
- **Distribución:** Concentrada en ~10 sesiones (43% del total)
- **Velocidades detectadas:** 162-326 km/h
- **Impacto:** Estos puntos **deben excluirse** de todos los cálculos

### **2. Gaps Temporales**
- **Mayor gap:** 562.7 minutos (9.4 horas) → Posible apagado dispositivo
- **Gaps severos (> 60 min):** 4 casos → Requieren revisión de sesión
- **Gaps normales (10-30 min):** 32 casos → Zonas sin cobertura

---

## ✅ VALIDACIONES COMPLETADAS

- [x] Estructura JSON correcta según plan 2.1
- [x] Rebotes GPS clasificados como ERROR (no WARNING)
- [x] Gaps temporales clasificados como WARNING
- [x] Reporte generado y guardado
- [x] Análisis de patrones completado

---

## 🚨 ACCIONES REQUERIDAS PARA FASE 2

### **1. Exclusión de Rebotes GPS**
Los 23,184 rebotes GPS detectados **deben quedar excluidos** de:
- ✅ Cálculo de distancia (FASE 4)
- ✅ Cálculo de velocidad (FASE 5)
- ✅ Generación de segmentos (FASE 2)
- ✅ Correlación con rotativo (FASE 7)
- ✅ Detección de eventos (FASE 3)
- ✅ Puntos negros (FASE 9)

### **2. Revisión de Sesiones con Gaps Severos**
Las 4 sesiones con gaps > 60 minutos deben revisarse:
- d3e0d302... (562.7 min)
- 800614cf... (103.3 min)
- 21ca3a6b... (84.2 min)
- 46e62ea1... (60.8 min)

---

## ✅ CONCLUSIÓN

**FASE 1 - PARSING: COMPLETADA Y VALIDADA**

- ✅ Estructura JSON correcta
- ✅ Clasificación de severidad correcta
- ✅ 23,184 rebotes GPS detectados y clasificados como ERROR
- ✅ 37 gaps temporales detectados y clasificados como WARNING
- ✅ Patrones identificados y documentados

**LISTO PARA AVANZAR A FASE 2 - SEGMENTOS**

---

**Reporte generado:** `docs/AUDITORIA/reportes/fase1-parsing-2025-01-15.json`  
**Resumen generado:** `docs/AUDITORIA/reportes/RESUMEN_FASE1_PARSING.md`

