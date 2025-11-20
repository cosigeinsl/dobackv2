# 🚨 HALLAZGOS CRÍTICOS FASE 2 - SEGMENTOS

**Fecha:** 2025-01-15  
**Estado:** Documentado - NO corregido (auditoría diagnóstica)

---

## ⚠️ IMPORTANTE

**Estos hallazgos se documentan como "estado actual" de los datos operacionales.**

**NO se han corregido aún** - La auditoría continúa sobre estos datos para identificar todos los problemas antes de aplicar correcciones.

**Toda la auditoría posterior (FASE 3, 4, 5, etc.) se realiza sobre estos segmentos con fallos conocidos.**

---

## 🔴 PROBLEMA CRÍTICO #1: Clave 3 Mal Clasificada

### **Descripción:**
- **~580 segmentos** marcados como **"Emergencia parado" (clave 3)** pero con velocidad > 5 km/h
- **82% de los errores** detectados en FASE 2
- Incluye casos extremos:
  - Velocidades 5-6 km/h: ~150 casos (justo por encima del umbral)
  - Velocidades 6-10 km/h: ~250 casos
  - Velocidades 10-15 km/h: ~120 casos
  - Velocidades > 15 km/h: ~60 casos
  - **Caso extremo:** 81.6 km/h

### **Traducción Real:**
- El **tiempo en clave 3 está inflado**
- El **tiempo en clave 2 (emergencia en movimiento) está deflactado**
- Cualquier KPI que use:
  - "emergencia parado"
  - "tiempo en intervención"
  - "tiempo en desplazamiento"
  está **contaminado por esta mala clasificación**

### **Causa Probable:**
Bug en la lógica de `generateOperationalSegments` - El criterio actual no respeta la velocidad real.

### **Solución Requerida (PENDIENTE):**
- Ajustar la lógica (p.ej. clave 3 solo si **velocidad media** < X km/h y distancia < Y m)
- Recalcular segmentos históricos (o al menos del periodo auditado)
- Revisar `determineOperationalKeyFromContext` en `OperationalKeyCalculator.ts`

### **Impacto en Auditorías Posteriores:**
- **FASE 3 (Eventos):** Los eventos detectados en segmentos clave 3 pueden estar en realidad en segmentos clave 2
- **FASE 4 (Distancia):** La distancia calculada puede estar afectada por segmentos mal clasificados
- **FASE 5 (Velocidad):** Las velocidades promedio pueden estar distorsionadas
- **FASE 7 (Rotativo):** El porcentaje de rotativo puede estar incorrecto

---

## 🔴 PROBLEMA CRÍTICO #2: Tiempo Muerto

### **Descripción:**
- **129 sesiones** (92% del total) con tiempo no cubierto por ningún segmento
- **Promedio:** ~3-7 minutos por sesión
- **Máximo detectado:** 418.7 segundos (7.0 minutos)

### **Traducción Real:**
- Hay **tiempo de sesión no cubierto por ningún segmento**
- Los KPIs basados en duración por clave **no suman el 100% del tiempo**
- Eso significa que:
  - Tiempos "fuera de parque"
  - Distribución por clave 0/1/2/3/5
  son **ligeramente inconsistentes**

### **Causa Probable:**
Gaps en datos o errores en generación de segmentos. El sistema no genera segmentos que cubran todo el intervalo.

### **Solución Requerida (PENDIENTE):**
- Decidir:
  - o bien generar un segmento "desconocido / sin clasificar",
  - o extender el segmento anterior/posterior según reglas claras
- Revisar `buildSegmentsFromSamples` en `OperationalKeyCalculator.ts`

### **Impacto en Auditorías Posteriores:**
- **FASE 3 (Eventos):** Los eventos en tiempo muerto no se pueden correlacionar con segmentos
- **FASE 4 (Distancia):** La distancia puede estar incompleta
- **FASE 5 (Velocidad):** Los tiempos de conducción pueden estar subestimados
- **FASE 7 (Rotativo):** El porcentaje de rotativo puede estar incorrecto

---

## 🟡 PROBLEMA MENOR #3: Micro Segmentos Clave 2 Inválidos

### **Descripción:**
- **10 segmentos** clave 2 sin velocidad
- **3 segmentos** clave 2 con movimiento < 10m

### **Traducción Real:**
- Son **micro-segmentos falsos** o mal detectados
- Ensucian KPIs de "tiempo en desplazamiento" y pueden liar gráficas

### **Causa Probable:**
Segmentos generados incorrectamente sin validación de movimiento real.

### **Solución Requerida (PENDIENTE):**
- Fusionar / descartar según un mínimo de duración y/o de distancia
- Revisar validación de movimiento en generación de segmentos

### **Impacto en Auditorías Posteriores:**
- **FASE 3 (Eventos):** Eventos en estos micro-segmentos pueden ser falsos positivos
- **FASE 4 (Distancia):** Pueden inflar ligeramente la distancia total
- **FASE 5 (Velocidad):** Pueden distorsionar velocidades promedio

---

## 📋 RESUMEN PARA AUDITORÍAS POSTERIORES

### **Estado Actual de los Segmentos:**
- ✅ **3,373 segmentos válidos** analizados
- ❌ **709 errores** detectados (~21% de segmentos con algún problema)
- ⚠️ **8 warnings** documentados

### **Problemas Conocidos:**
1. **Clave 3 mal clasificada** (~580 casos, 82% de errores)
2. **Tiempo muerto** (129 sesiones, 92% del total)
3. **Micro segmentos clave 2 inválidos** (13 casos)

### **Implicaciones:**
- **Toda la auditoría posterior se realiza sobre estos segmentos con fallos conocidos**
- **Los resultados son diagnósticos, no definitivos**
- **Las correcciones se aplicarán después de completar todas las fases**

---

**Este documento debe consultarse antes de cada fase posterior de la auditoría.**

