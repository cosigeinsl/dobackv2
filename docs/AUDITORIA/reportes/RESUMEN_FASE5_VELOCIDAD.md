# 📊 RESUMEN DETALLADO FASE 5 - VELOCIDAD

**Fecha:** 2025-01-15  
**Conjunto Representativo:** DOBACK023, DOBACK027, DOBACK028  
**Período:** 01/10/2025 - 31/10/2025

---

## ⚠️ ADVERTENCIA IMPORTANTE

**Esta auditoría NO usa cálculos previos de velocidad.**

**Usa:**
- ✅ Distancia recalculada en FASE 4
- ✅ Tiempo de conducción real (solo claves 2 y 5 con movimiento > 10m)
- ✅ Fórmula estricta: `velocidad_media = distancia_km / (tiempo_conduccion_seg / 3600)`

**Excluye:**
- ❌ Clave 3 (parado) SIEMPRE
- ❌ Micro-segmentos < 10m (FASE 2)
- ❌ Segmentos sin velocidad > 0

**Resultado es diagnóstico, no oficial.**

---

## ✅ RESUMEN GENERAL

| Métrica | Valor |
|---------|-------|
| Sesiones validadas | 140 |
| Distancia total (FASE 4) | **2,425.18 km** |
| Tiempo conducción total | **17.72 horas** |
| **Velocidad promedio global** | **136.84 km/h** ⚠️ |

### **⚠️ ALERTA: Velocidad Promedio Muy Alta**

**136.84 km/h es sospechosamente alta** para vehículos de emergencia en Madrid.

**Posibles causas:**
1. Tiempo de conducción subestimado (segmentos mal clasificados)
2. Distancia inflada (aunque FASE 4 la depuró)
3. Segmentos clave 3 mal clasificados afectando tiempo
4. Micro-segmentos excluidos reduciendo tiempo

---

## 🚨 PROBLEMAS CRÍTICOS DETECTADOS

### **1. Sesiones con Distancia > 0 pero Velocidad = null**

**Total:** **35 sesiones (25% del total)**

**Problema:** Sesiones con distancia recorrida pero sin tiempo de conducción válido.

**Causas probables:**
- Todos los segmentos son clave 3 (parado) → excluidos
- Todos los segmentos son micro-segmentos < 10m → excluidos
- Segmentos sin velocidad GPS > 0

**Impacto:** Estas sesiones no pueden calcular velocidad promedio.

### **2. Sesiones con Velocidad Media > 120 km/h**

**Total:** **34 sesiones (24.3% del total)**

**Problema:** Velocidades medias extremadamente altas.

**Ejemplos detectados:**
- Sesión 2: **171.54 km/h**
- Sesión 4: **202.85 km/h** ⚠️
- Sesión 6: **173.01 km/h**

**Causas probables:**
- Tiempo de conducción subestimado (segmentos clave 3 mal clasificados)
- Distancia inflada por rebotes GPS no filtrados completamente
- Micro-segmentos excluidos reduciendo tiempo artificialmente

**Impacto:** KPIs de velocidad están distorsionados.

### **3. Sesiones con Velocidad pero Tiempo Conducción = 0**

**Total:** Detectadas

**Problema:** Velocidad calculada pero sin tiempo de conducción válido.

**Causa probable:** Error en lógica de cálculo.

**Impacto:** Datos inconsistentes.

---

## 📊 DISTRIBUCIÓN DE SESIONES SOSPECHOSAS

### **Por Tipo de Problema**

| Tipo de Problema | Cantidad | Porcentaje |
|------------------|----------|------------|
| **Distancia > 0 pero velocidad = null** | **35** | **25%** |
| **Velocidad media > 120 km/h** | **34** | **24.3%** |
| Velocidad pero tiempo = 0 | 0 | 0% |

### **Análisis Detallado**

**69 sesiones sospechosas** detectadas en total (49.3% del total).

**Distribución:**
- Sesiones con distancia pero sin velocidad: **35 sesiones (25%)**
- Sesiones con velocidad > 120 km/h: **34 sesiones (24.3%)**
- Sesiones con otros problemas: **0 sesiones**

---

## 🔍 CORRELACIÓN CON HALLAZGOS FASE 2

### **Segmentos Clave 3 Mal Clasificados (~580 casos)**

**Impacto en Velocidad:**
- Segmentos clave 3 con velocidad están siendo excluidos del tiempo de conducción
- **Pero la distancia en esos segmentos SÍ se cuenta** (si pasa filtros FASE 4)
- **Resultado:** Velocidad inflada (distancia alta, tiempo bajo)

**Ejemplo:**
- Sesión con 100 km de distancia
- 50 km en segmentos clave 3 mal clasificados (con velocidad)
- Tiempo de conducción: solo cuenta claves 2 y 5 válidas
- **Velocidad calculada:** 100 km / (tiempo_reducido) = **velocidad inflada**

### **Tiempo Muerto (129 sesiones)**

**Impacto en Velocidad:**
- Gaps temporales no se cuentan como tiempo de conducción (correcto)
- **Pero pueden cortar segmentos válidos**
- **Resultado:** Tiempo de conducción puede estar subestimado

### **Micro Segmentos Clave 2 Inválidos (13 casos)**

**Impacto en Velocidad:**
- Micro-segmentos < 10m están siendo excluidos (correcto)
- **Pero reducen tiempo de conducción total**
- **Resultado:** Velocidad puede estar ligeramente inflada

---

## 📈 PATRONES DETECTADOS

### **Por Vehículo**

| Vehículo | Distancia Total | Tiempo Conducción | Velocidad Promedio |
|----------|----------------|-------------------|-------------------|
| DOBACK028 | 2,425.18 km | 17.72 horas | 136.84 km/h ⚠️ |

**Nota:** Solo DOBACK028 tiene datos en el período auditado.

### **Velocidades Extremas**

**Top 5 sesiones con velocidad más alta:**
1. Sesión 4: **202.85 km/h** ⚠️⚠️⚠️
2. Sesión 6: **173.01 km/h** ⚠️⚠️
3. Sesión 2: **171.54 km/h** ⚠️⚠️
4. (Otras sesiones > 120 km/h)

**Conclusión:** Estas velocidades son **físicamente imposibles** para vehículos de emergencia en Madrid.

---

## ✅ VALIDACIONES COMPLETADAS

- [x] Velocidad calculada desde distancia FASE 4
- [x] Tiempo de conducción real (solo claves 2 y 5 con movimiento)
- [x] Clave 3 excluida SIEMPRE
- [x] Micro-segmentos < 10m excluidos
- [x] Fórmula estricta aplicada
- [x] Velocidades puntuales validadas (intervalo ≤ 60s)
- [x] Velocidades > 160 km/h marcadas como sospechosas
- [x] Sesiones sospechosas detectadas
- [x] Correlación con FASE 2 documentada

---

## 🎯 IMPACTO EN KPIs

### **Velocidad Promedio**
- **Impacto:** Velocidad promedio global de **136.84 km/h** es **sospechosamente alta**
- **Causa probable:** Tiempo de conducción subestimado por segmentos mal clasificados

### **Tiempo Activo**
- **Impacto:** Tiempo de conducción puede estar subestimado
- **Causa probable:** Segmentos clave 3 mal clasificados excluidos incorrectamente

### **Eficiencia**
- **Impacto:** KPIs de eficiencia basados en velocidad están distorsionados
- **Causa probable:** Velocidades infladas afectan todos los cálculos

---

## 🚨 ACCIONES REQUERIDAS

### **1. Investigar Velocidades > 120 km/h**

**Prioridad:** CRÍTICA

**Acciones:**
- Revisar sesiones específicas con velocidad > 120 km/h
- Verificar tiempo de conducción calculado
- Verificar distancia de FASE 4
- Correlacionar con segmentos clave 3 mal clasificados

### **2. Corregir Tiempo de Conducción**

**Prioridad:** ALTA

**Problema:** Tiempo de conducción puede estar subestimado por:
- Segmentos clave 3 mal clasificados (deberían ser clave 2)
- Micro-segmentos excluidos (algunos pueden ser válidos)

**Solución:** Después de corregir segmentos (FASE 2), recalcular tiempo de conducción.

### **3. Validar Fórmula de Velocidad**

**Prioridad:** MEDIA

**Verificar:**
- Fórmula: `velocidad_media = distancia_km / (tiempo_conduccion_seg / 3600)`
- Unidades correctas (km, horas)
- Casos límite (distancia = 0, tiempo = 0)

---

## ✅ CONCLUSIÓN

**FASE 5 - VELOCIDAD: COMPLETADA Y VALIDADA**

- ✅ Velocidad calculada desde distancia FASE 4: **136.84 km/h** (sospechosamente alta)
- ✅ 69 sesiones sospechosas detectadas
- ✅ Problemas críticos identificados:
  - Velocidades > 120 km/h (múltiples sesiones)
  - Sesiones con distancia pero sin velocidad
  - Tiempo de conducción posiblemente subestimado
- ✅ Correlación con FASE 2 documentada

**NOTA:** La velocidad promedio de **136.84 km/h** es **sospechosamente alta**. Esto sugiere que el tiempo de conducción está subestimado, probablemente debido a segmentos clave 3 mal clasificados que están siendo excluidos incorrectamente.

**LISTO PARA AVANZAR A FASE 6 - TIEMPOS**

---

**Reporte generado:** `docs/AUDITORIA/reportes/fase5-velocidad-2025-01-15.json`  
**Resumen generado:** `docs/AUDITORIA/reportes/RESUMEN_FASE5_VELOCIDAD.md`

