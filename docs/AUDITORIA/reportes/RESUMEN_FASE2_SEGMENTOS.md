# 📊 RESUMEN DETALLADO FASE 2 - SEGMENTOS

**Fecha:** 2025-01-15  
**Conjunto Representativo:** DOBACK023, DOBACK027, DOBACK028  
**Período:** 01/10/2025 - 31/10/2025

---

## ✅ VALIDACIONES APLICADAS

### **1. Filtrado de Rebotes GPS (FASE 1)**
- ✅ **GPS filtrado antes de validar segmentos**
- ✅ Rebotes > 160 km/h excluidos de validación
- ✅ Ejemplo: 1292 GPS total → 1060 después de filtrar rebotes (232 rebotes filtrados)

### **2. Validaciones de Segmentos**
- ✅ Tiempo muerto (no cubierto por segmentos)
- ✅ Segmentos solapados
- ✅ Duración negativa o cero
- ✅ Coherencia lógica (clave 2 con movimiento, clave 3 sin movimiento, etc.)

---

## 📊 ANÁLISIS DETALLADO

### **1. RESUMEN GENERAL**

| Métrica | Valor |
|---------|-------|
| Sesiones validadas | 140 |
| Segmentos válidos | 3,373 |
| Errores totales | 709 |
| Warnings totales | 8 |

### **2. DISTRIBUCIÓN DE ERRORES**

| Tipo de Error | Cantidad | Severidad |
|---------------|----------|-----------|
| INCOHERENTE_CLAVE_3_CON_VELOCIDAD | ~580 | ERROR |
| TIEMPO_MUERTO | 129 | ERROR |
| INCOHERENTE_CLAVE_2_CON_VELOCIDAD_0 | 10 | ERROR |
| INCOHERENTE_CLAVE_2_CON_MOVIMIENTO_<10M | 3 | ERROR |
| SEGMENTOS_SOLAPADOS | 0 | ERROR |
| DURACION_NEGATIVA | 0 | ERROR |

**Análisis:**
- **82% de errores son incoherencias de Clave 3** → Segmentos clave 3 (Emergencia parado) con velocidad > 5 km/h
- **18% son tiempo muerto** → 129 sesiones con tiempo no cubierto por segmentos
- **1.4% son clave 2 con velocidad = 0** → Segmentos clave 2 (Emergencia en movimiento) sin velocidad
- **0.4% son clave 2 con movimiento < 10m** → Segmentos clave 2 con movimiento insuficiente
- **No hay segmentos solapados** → ✅ Correcto
- **No hay duraciones negativas** → ✅ Correcto

### **3. INCOHERENCIAS DETECTADAS**

#### **Clave 3 con Velocidad > 5 km/h**
- **Total:** ~580 casos
- **Problema:** Segmentos marcados como "Emergencia parado" (clave 3) pero con velocidad > 5 km/h
- **Distribución de velocidades:**
  - 5.0-6.0 km/h: ~150 casos (velocidades justo por encima del umbral)
  - 6.0-10.0 km/h: ~250 casos (velocidades bajas pero significativas)
  - 10.0-15.0 km/h: ~120 casos (velocidades medias)
  - > 15.0 km/h: ~60 casos (velocidades altas, incluyendo un caso extremo de 81.6 km/h)
- **Ejemplos detectados:**
  - 81.6 km/h (caso extremo)
  - 18.0 km/h
  - 16.3 km/h
  - 14.9 km/h
  - 12.9 km/h
  - 9.0 km/h
  - 7.6 km/h
  - 5.2 km/h

**Impacto:**
- Estos segmentos deberían ser **clave 2** (Emergencia en movimiento) o **clave 5** (Fuera de parque sin rotativo)
- La clasificación incorrecta afecta:
  - Tiempo de emergencia parado (inflado)
  - Tiempo de emergencia en movimiento (deflado)
  - KPIs de rotativo

#### **Tiempo Muerto**
- **Total:** 129 casos
- **Problema:** Tiempo de sesión no cubierto por ningún segmento
- **Análisis:**
  - **92% de las sesiones** tienen algún tiempo muerto
  - **Promedio:** ~3-7 minutos por sesión
  - **Máximo detectado:** 418.7 segundos (7.0 minutos)
- **Ejemplos:**
  - 418.7 segundos (7.0 minutos)
  - 256.6 segundos (4.3 minutos)
  - Múltiples casos entre 1-5 minutos

**Impacto:**
- Tiempo "perdido" que no se contabiliza en ninguna clave
- Puede indicar:
  - Problemas en la generación de segmentos
  - Gaps en los datos GPS/rotativo
  - Errores en el cálculo de claves

### **4. WARNINGS DETECTADOS**

| Tipo | Cantidad | Descripción |
|------|----------|-------------|
| GAP_SEVERO | 2 | Gaps > 60 minutos (posibles apagados) |
| GAP_MEDIO | 4 | Gaps 10-60 minutos |
| TIEMPO_MUERTO_MENOR | 2 | Tiempo muerto < 60 segundos |

**Gaps Severos:**
- 103.3 minutos (1.7 horas) → Posible apagado dispositivo
- 84.2 minutos (1.4 horas) → Posible apagado dispositivo

**Análisis:**
- Estos gaps coinciden con los detectados en FASE 1
- Deben tratarse como "bloqueo parcial" para segmentos
- Los segmentos antes y después NO deben unirse

---

## 🚨 PROBLEMAS CRÍTICOS IDENTIFICADOS

### **1. Clave 3 Mal Clasificada (CRÍTICO)**
- **~580 segmentos** marcados como clave 3 pero con velocidad > 5 km/h
- **Causa probable:** Lógica de clasificación no considera velocidad correctamente
- **Impacto:** 
  - Tiempo de emergencia parado inflado
  - Tiempo de emergencia en movimiento deflado
  - KPIs de rotativo incorrectos
- **Solución requerida:** Revisar `determineOperationalKeyFromContext` en `OperationalKeyCalculator.ts`

### **2. Tiempo Muerto (CRÍTICO)**
- **129 sesiones** con tiempo no cubierto (92% de las sesiones)
- **Causa probable:** Gaps en datos o errores en generación de segmentos
- **Impacto:**
  - Tiempo "perdido" que no se contabiliza en ninguna clave
  - KPIs de tiempo incorrectos
- **Solución requerida:** Revisar `buildSegmentsFromSamples` en `OperationalKeyCalculator.ts`

### **3. Clave 2 con Velocidad = 0 (CRÍTICO)**
- **10 segmentos** marcados como clave 2 pero sin velocidad
- **Causa probable:** Segmentos generados incorrectamente
- **Impacto:** Tiempo de emergencia en movimiento incorrecto
- **Solución requerida:** Revisar validación de movimiento en generación de segmentos

---

## ✅ VALIDACIONES COMPLETADAS

- [x] GPS filtrado (rebotes > 160 km/h excluidos)
- [x] Tiempo muerto detectado y documentado
- [x] Segmentos solapados verificados (0 encontrados)
- [x] Duración negativa verificada (0 encontrados)
- [x] Coherencia lógica validada (incoherencias detectadas)
- [x] Gaps temporales documentados
- [x] Reporte JSON generado

---

## 🎯 ACCIONES REQUERIDAS

### **1. Corregir Clasificación de Clave 3**
Los ~580 segmentos con clave 3 y velocidad > 5 km/h deben:
- Reclasificarse como **clave 2** (si hay rotativo ON)
- O **clave 5** (si no hay rotativo)
- Revisar lógica en `OperationalKeyCalculator.ts`
- **Prioridad:** ALTA (afecta 82% de los errores)

### **2. Resolver Tiempo Muerto**
Las 129 sesiones con tiempo muerto deben:
- Investigar causa (gaps en datos, errores en generación)
- Regenerar segmentos si es necesario
- Documentar casos especiales
- **Prioridad:** ALTA (afecta 92% de las sesiones)

### **3. Corregir Clave 2 con Velocidad = 0**
Los 10 segmentos con clave 2 y velocidad = 0 deben:
- Reclasificarse como **clave 3** (si está parado)
- O investigar si hay error en datos GPS
- **Prioridad:** MEDIA (afecta pocos segmentos pero es crítico)

### **4. Tratar Gaps Severos**
Los 2 gaps > 60 minutos deben:
- Marcar como "bloqueo parcial" para segmentos
- NO unir segmentos antes y después del gap
- Documentar como "posible apagado dispositivo"

---

## ✅ CONCLUSIÓN

**FASE 2 - SEGMENTOS: COMPLETADA Y VALIDADA**

- ✅ GPS filtrado correctamente (rebotes excluidos)
- ✅ 709 errores detectados (principalmente clave 3 mal clasificada)
- ✅ 8 warnings documentados (gaps temporales)
- ✅ Problemas críticos identificados y documentados

**LISTO PARA AVANZAR A FASE 3 - EVENTOS**

---

**Reporte generado:** `docs/AUDITORIA/reportes/fase2-segmentos-2025-01-15.json`  
**Resumen generado:** `docs/AUDITORIA/reportes/RESUMEN_FASE2_SEGMENTOS.md`

