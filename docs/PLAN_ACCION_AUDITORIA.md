# 📋 PLAN DE ACCIÓN - Auditoría Completa del Sistema

## 🎯 Objetivo

Unificar y mejorar el sistema completo para que:
1. **Producción y Debug usen las mismas reglas**
2. **Las mejoras del Debug se apliquen a producción**
3. **Se documenten todas las reglas de validación**

---

## ✅ TAREAS PRIORITARIAS

### **1. Aplicar Mejoras del Debug a Producción**

**Archivo:** `backend/src/services/OperationalKeyCalculator.ts`

**Cambios necesarios:**
- [ ] Aumentar umbral mínimo de segmentos de **5s → 10s**
- [ ] Aumentar velocidad mínima de **5 km/h → 8 km/h**
- [ ] Añadir validación de transiciones lógicas
- [ ] Ajustar hold time rotativo (evaluar si 30s o mantener 15min)
- [ ] Añadir suavizado de velocidad con buffer

**Impacto:**
- ✅ Menos segmentos de ruido (< 10s)
- ✅ Mejor detección de movimiento real
- ✅ Transiciones más coherentes

---

### **2. Añadir Geofences al Debug**

**Archivo:** `backend/src/routes/debug.ts`

**Cambios necesarios:**
- [ ] Obtener geofences de la organización (si están disponibles)
- [ ] Usar geofences en `calcularClavesOperativas` para detectar PARQUE y TALLER
- [ ] Mantener las mejoras ya implementadas (umbrales, validaciones)

**Impacto:**
- ✅ Debug detectará PARQUE y TALLER correctamente
- ✅ Consistencia con producción

---

### **3. Documentar Reglas de Validación GPS**

**Archivo:** `docs/REGLAS_VALIDACION_GPS.md` (nuevo)

**Contenido:**
- [ ] Explicar por qué se descartan líneas
- [ ] Mostrar ejemplos de cada tipo de error
- [ ] Documentar umbrales y límites
- [ ] Explicar filtros de saltos GPS

---

### **4. Mejorar Reportes de Errores en Debug**

**Archivo:** `frontend/src/pages/DebugDailyAnalysis.tsx`

**Cambios necesarios:**
- [ ] Mostrar distribución de errores GPS (sin señal, coordenadas inválidas, saltos)
- [ ] Permitir exportar lista de líneas inválidas
- [ ] Mostrar ejemplos de cada tipo de error

---

## 📊 ANÁLISIS DE LÍNEAS GPS INVÁLIDAS

### **Resumen:**
- **Total:** 3,361 líneas
- **Válidas:** 2,346 (69.8%)
- **Inválidas:** 1,015 (30.2%)

### **Desglose de Inválidas:**
- **888 (87.5%)** - Sin señal GPS (coordenadas vacías) ✅ **NORMAL**
- **127 (12.5%)** - Coordenadas inválidas (fuera de rango, corruptas)
- **97** - Saltos GPS filtrados (también se cuentan como coordenadas inválidas)
- **0** - Timestamps corruptos

### **Conclusión:**
✅ **El 87.5% de las líneas inválidas son simplemente "sin señal GPS"**, lo cual es **normal** en un sistema GPS real. El sistema está funcionando correctamente al descartarlas.

---

## 🔧 INCONSISTENCIAS DETECTADAS

### **1. Cálculo de Claves Operativas**

| Aspecto | Producción | Debug | Acción |
|---------|-----------|-------|--------|
| Umbral mínimo | 5s | 10s | ✅ Aplicar 10s a producción |
| Velocidad mínima | 5 km/h | 8 km/h | ✅ Aplicar 8 km/h a producción |
| Geofences | ✅ Sí | ❌ No | ✅ Añadir geofences al debug |
| Validación transiciones | ❌ No | ✅ Sí | ✅ Aplicar a producción |
| Hold time rotativo | 15 min | 30s | ⚠️ Evaluar cuál es mejor |

### **2. Parser GPS**

| Aspecto | Producción | Debug | Estado |
|---------|-----------|-------|--------|
| Parser usado | `RobustGPSParser` | `RobustGPSParser` | ✅ Consistente |
| Validaciones | Mismas reglas | Mismas reglas | ✅ Consistente |
| Filtros saltos GPS | Sí | Sí | ✅ Consistente |

### **3. Eventos de Estabilidad**

| Aspecto | Producción | Debug | Estado |
|---------|-----------|-------|--------|
| Servicio usado | `eventDetector.ts` | `eventDetector.ts` | ✅ Consistente |
| Filtro outliers | Sí | Sí | ✅ Consistente |

### **4. Análisis de Velocidad**

| Aspecto | Producción | Debug | Estado |
|---------|-----------|-------|--------|
| Servicio usado | `speedAnalyzer.ts` | Misma lógica | ✅ Consistente |
| Límites TomTom | Sí | Sí | ✅ Consistente |
| Filtro outliers | Sí | Sí | ✅ Consistente |

---

## 📝 PRÓXIMOS PASOS

1. ✅ **Completado:** Mejoras en cálculo de claves (Debug)
2. ⏳ **Pendiente:** Aplicar mejoras a `OperationalKeyCalculator.ts`
3. ⏳ **Pendiente:** Añadir geofences al Debug
4. ⏳ **Pendiente:** Documentar reglas de validación GPS
5. ⏳ **Pendiente:** Mejorar reportes de errores en Debug
6. ⏳ **Pendiente:** Validar con más días reales

---

**Fecha:** 2025-12-09  
**Versión:** 1.0

