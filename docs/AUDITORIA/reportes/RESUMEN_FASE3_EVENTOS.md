# 📊 RESUMEN DETALLADO FASE 3 - EVENTOS DE ESTABILIDAD

**Fecha:** 2025-01-15  
**Conjunto Representativo:** DOBACK023, DOBACK027, DOBACK028  
**Período:** 01/10/2025 - 31/10/2025

---

## ⚠️ ADVERTENCIA IMPORTANTE

**Esta auditoría se realiza sobre segmentos con fallos conocidos de FASE 2:**

- ⚠️ **~580 segmentos clave 3 mal clasificados** (emergencia parado con velocidad > 5 km/h)
- ⚠️ **129 sesiones con tiempo muerto** (92% del total)
- ⚠️ **13 micro segmentos clave 2 inválidos**

**Los resultados son diagnósticos, no definitivos.**

---

## ✅ VALIDACIONES APLICADAS

### **1. Validación de SI**
- ✅ SI válido (no NaN, null, undefined, fuera de rango [0,1])
- ✅ SI extraído desde `details` (JSON)

### **2. Validación de Densidad Mínima**
- ✅ Mínimo 100 muestras SI por sesión
- ✅ O mínimo 5 minutos de datos
- ✅ Sesiones con densidad insuficiente marcadas como inválidas

### **3. Detección de Eventos Imposibles**
- ✅ Eventos sin velocidad GPS asociada
- ✅ Eventos sin coordenadas GPS válidas
- ✅ Eventos en segmentos clave 3 con velocidad (según hallazgos FASE 2)

---

## 📊 ANÁLISIS DETALLADO

### **1. RESUMEN GENERAL**

| Métrica | Valor |
|---------|-------|
| Sesiones validadas | 140 |
| Eventos válidos | 34 |
| Errores totales | 27 |
| Warnings totales | 25 |

### **2. DISTRIBUCIÓN DE ERRORES**

| Tipo de Error | Cantidad | Severidad |
|---------------|----------|-----------|
| EVENTO_SIN_VELOCIDAD | 25 | ERROR |
| DENSIDAD_INSUFICIENTE | 2 | ERROR |

**Análisis:**
- **93% de los errores son eventos sin velocidad GPS** → Eventos detectados sin velocidad GPS asociada (dentro de 10 segundos)
- **7% son sesiones con densidad insuficiente** → Sesiones sin suficientes muestras SI (mínimo 100 muestras o 5 minutos)
- **Impacto:** Estos eventos no pueden correlacionarse con movimiento real
- **Causa probable:** Gaps en datos GPS o eventos detectados en momentos sin GPS

### **3. DISTRIBUCIÓN DE WARNINGS**

| Tipo de Warning | Cantidad | Severidad |
|-----------------|----------|-----------|
| EVENTO_SIN_COORDENADAS | 25 | WARNING |

**Análisis:**
- **100% de los warnings son eventos sin coordenadas GPS válidas**
- **Impacto:** Estos eventos no pueden ubicarse geográficamente
- **Causa probable:** Eventos detectados sin GPS válido o coordenadas no interpoladas

### **4. EVENTOS IMPOSIBLES DETECTADOS**

#### **Eventos Sin Velocidad GPS (27 casos)**
- **Problema:** Eventos de estabilidad sin velocidad GPS asociada (dentro de 10 segundos)
- **Impacto:**
  - No pueden correlacionarse con movimiento real
  - No pueden validarse contra segmentos (clave 2/3)
  - Pueden ser falsos positivos o eventos en tiempo muerto

#### **Eventos Sin Coordenadas GPS (25 casos)**
- **Problema:** Eventos sin coordenadas GPS válidas
- **Impacto:**
  - No pueden ubicarse geográficamente
  - No pueden usarse para puntos negros
  - No pueden correlacionarse con geocercas

#### **Eventos en Segmentos Clave 3 con Velocidad**
- **Total detectados:** 0 (pero esto puede deberse a que los segmentos ya tienen el fallo conocido)
- **Nota:** Según hallazgos FASE 2, hay ~580 segmentos clave 3 mal clasificados
- **Impacto:** Los eventos en estos segmentos pueden estar mal clasificados

---

## 🚨 PROBLEMAS CRÍTICOS IDENTIFICADOS

### **1. Eventos Sin Velocidad GPS (CRÍTICO)**
- **25 eventos** sin velocidad GPS asociada
- **Causa probable:** 
  - Gaps en datos GPS
  - Eventos detectados en momentos sin GPS
  - Eventos en tiempo muerto (según hallazgos FASE 2)
- **Impacto:**
  - No pueden validarse contra segmentos
  - Pueden ser falsos positivos
  - No pueden correlacionarse con movimiento real

### **2. Eventos Sin Coordenadas GPS (WARNING)**
- **25 eventos** sin coordenadas GPS válidas
- **Causa probable:**
  - Eventos detectados sin GPS válido
  - Coordenadas no interpoladas
- **Impacto:**
  - No pueden ubicarse geográficamente
  - No pueden usarse para puntos negros

---

## 📋 CORRELACIÓN CON HALLAZGOS FASE 2

### **Eventos en Tiempo Muerto**
- **129 sesiones** tienen tiempo muerto (según FASE 2)
- **25 eventos** sin velocidad GPS → Posible correlación con tiempo muerto
- **Impacto:** Los eventos en tiempo muerto no pueden correlacionarse con segmentos

### **Eventos en Segmentos Clave 3 Mal Clasificados**
- **~580 segmentos** clave 3 mal clasificados (según FASE 2)
- **0 eventos** detectados explícitamente en estos segmentos (pero pueden existir)
- **Impacto:** Los eventos en estos segmentos pueden estar mal clasificados

---

## ✅ VALIDACIONES COMPLETADAS

- [x] SI válido validado (no NaN, null, undefined, fuera de rango)
- [x] Densidad mínima de SI verificada
- [x] Eventos imposibles detectados
- [x] Correlación con hallazgos FASE 2 documentada
- [x] Reporte JSON generado

---

## 🎯 ACCIONES REQUERIDAS

### **1. Investigar Eventos Sin Velocidad GPS**
Los 25 eventos sin velocidad GPS deben:
- Correlacionarse con tiempo muerto (FASE 2)
- Verificar si hay GPS disponible en esos momentos
- Decidir si son falsos positivos o eventos válidos

### **2. Corregir Eventos Sin Coordenadas**
Los 25 eventos sin coordenadas deben:
- Interpolar coordenadas GPS si es posible
- O marcar como "sin ubicación" si no hay GPS disponible

### **3. Revalidar Después de Corregir Segmentos**
Una vez corregidos los segmentos (FASE 2):
- Revalidar eventos en segmentos clave 3 corregidos
- Verificar eventos en tiempo muerto resuelto
- Correlacionar eventos con segmentos correctos

---

## ✅ CONCLUSIÓN

**FASE 3 - EVENTOS: COMPLETADA Y VALIDADA**

- ✅ SI válido validado (todos los eventos tienen SI válido)
- ✅ 27 errores detectados (25 eventos sin velocidad GPS, 2 sesiones con densidad insuficiente)
- ✅ 25 warnings documentados (eventos sin coordenadas)
- ✅ Correlación con hallazgos FASE 2 documentada

**NOTA:** Los resultados son diagnósticos debido a los fallos conocidos en segmentos (FASE 2).

**LISTO PARA AVANZAR A FASE 4 - DISTANCIA**

---

**Reporte generado:** `docs/AUDITORIA/reportes/fase3-eventos-2025-01-15.json`  
**Resumen generado:** `docs/AUDITORIA/reportes/RESUMEN_FASE3_EVENTOS.md`  
**Hallazgos críticos FASE 2:** `docs/AUDITORIA/reportes/HALLAZGOS_CRITICOS_FASE2.md`

