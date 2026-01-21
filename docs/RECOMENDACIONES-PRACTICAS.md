# 💡 Recomendaciones Prácticas - DobackSoft

**Fecha:** 2026-01-13  
**Basado en:** Análisis del código, documentación y problemas históricos

---

## 🎯 PRIORIDAD 1: Usar el Modo DEBUG Implementado

### **✅ Activar Ahora Mismo:**

```bash
# En PowerShell (antes de iniciar backend)
$env:DEBUG_MODE="true"

# O añadir a config.env
DEBUG_MODE=true
```

### **📊 Casos de Uso Inmediatos:**

1. **Problemas de Upload:**
   - Si un archivo no se procesa correctamente
   - Si faltan sesiones después del upload
   - Si hay errores de correlación temporal
   - **→ Activa DEBUG_MODE y revisa `.cursor/debug.log`**

2. **Problemas de Detección de Eventos:**
   - Si eventos no se detectan cuando deberían
   - Si la severidad es incorrecta
   - Si hay falsos positivos/negativos
   - **→ Activa DEBUG_MODE y busca hipótesis C, D, E en logs**

3. **Problemas de KPIs:**
   - Si los valores no coinciden con los datos
   - Si hay inconsistencias en cálculos
   - **→ Activa DEBUG_MODE (aunque KPIs aún no está instrumentado)**

---

## 🔴 PRIORIDAD 2: Instrumentar Cálculo de KPIs

### **Por qué es crítico:**
Según la documentación, hay **problemas históricos** con KPIs:
- ❌ Cálculo de SI incorrecto (`(100-eventos)/100` en lugar de SI real)
- ❌ Normalización inconsistente (0-1 vs 0-100)
- ❌ Filtros que no funcionan correctamente
- ❌ Valores inflados/incorrectos

### **Recomendación:**
**Instrumentar `KPIsSummaryService.ts` inmediatamente** usando el mismo patrón que Upload y Eventos.

**Beneficio esperado:**
- Identificar exactamente dónde fallan los cálculos
- Ver valores intermedios en cada paso
- Reducir 60% de inconsistencias

---

## 🟡 PRIORIDAD 3: Activar Logging a BD (Opcional)

### **Cuándo activarlo:**
- ✅ En **desarrollo/staging** para análisis
- ✅ Cuando necesites **auditoría** de acciones
- ✅ Para **debugging en producción** sin acceso a servidor
- ❌ **NO** en producción a menos que sea necesario (consume recursos)

### **Configuración:**
```bash
ENABLE_DB_LOGGING=true
DB_LOG_LEVEL=info  # Solo error, warn, info (no debug)
```

### **Uso recomendado:**
- Activar solo cuando investigues un problema específico
- Desactivar después para no llenar la BD
- Configurar limpieza automática de logs >30 días

---

## 📋 PRIORIDAD 4: Mejoras de Código Identificadas

### **1. Problemas Históricos Documentados:**

#### **Cálculo de SI Incorrecto:**
- **Ubicación:** `kpis.ts:368`
- **Problema:** Usa fórmula inventada `(100-eventos)/100`
- **Solución:** Usar SI real de `StabilityMeasurement`
- **Estado:** ⚠️ Requiere corrección

#### **Filtros No Funcionan:**
- **Ubicación:** `kpis.ts:113`
- **Problema:** Si no hay fechas, devuelve TODAS las sesiones
- **Solución:** Validar filtros antes de consultar
- **Estado:** ⚠️ Requiere corrección

#### **Clasificación de Velocidad:**
- **Ubicación:** `speedAnalysis.ts:70`
- **Problema:** Solo 'leve' o 'grave', falta 'moderada'
- **Solución:** Añadir categoría moderada (10-20 km/h)
- **Estado:** ⚠️ Requiere corrección

### **2. Recomendación:**
**Usar Modo DEBUG para identificar estos problemas en runtime:**
1. Activar `DEBUG_MODE=true`
2. Reproducir el problema
3. Analizar logs para ver valores reales
4. Corregir con evidencia

---

## 🎓 PRIORIDAD 5: Mejores Prácticas

### **1. Flujo de Debugging Recomendado:**

```
1. Problema reportado
   ↓
2. Activar DEBUG_MODE=true
   ↓
3. Reproducir problema
   ↓
4. Analizar .cursor/debug.log
   ↓
5. Identificar hipótesis (A, B, C, D, E, F)
   ↓
6. Corregir con evidencia
   ↓
7. Verificar con runId="post-fix"
   ↓
8. Desactivar DEBUG_MODE
```

### **2. Cuándo NO usar DEBUG_MODE:**
- ❌ En producción (performance)
- ❌ Para logs rutinarios (usar logger normal)
- ❌ Cuando no hay problema específico

### **3. Cuándo SÍ usar DEBUG_MODE:**
- ✅ Debugging de problemas complejos
- ✅ Verificación de fixes
- ✅ Análisis de flujos críticos
- ✅ Desarrollo de nuevas features

---

## 🚀 PRIORIDAD 6: Próximas Áreas a Instrumentar

### **Orden Recomendado:**

1. **✅ COMPLETADO:** Upload (UnifiedFileProcessorV2)
2. **✅ COMPLETADO:** Detección de Eventos (EventDetectorWithGPS)
3. **🟡 SIGUIENTE:** Cálculo de KPIs (KPIsSummaryService) - **CRÍTICO**
4. **🟢 DESPUÉS:** Autenticación (middleware/auth.ts)
5. **🟢 OPCIONAL:** Frontend Hooks (useStabilityEvents, useKPIs)

### **Razón del orden:**
- KPIs tiene **problemas históricos documentados**
- Es crítico para el negocio (dashboard principal)
- Los usuarios reportan inconsistencias frecuentes

---

## 📊 PRIORIDAD 7: Monitoreo y Análisis

### **1. Activar Logging a BD para Análisis:**

```bash
# Solo cuando necesites analizar
ENABLE_DB_LOGGING=true
DB_LOG_LEVEL=error  # Solo errores para empezar
```

### **2. Consultas Útiles:**

```sql
-- Errores más frecuentes (últimos 7 días)
SELECT 
  message,
  route,
  COUNT(*) as count
FROM application_logs
WHERE level = 'error'
  AND timestamp > NOW() - INTERVAL '7 days'
GROUP BY message, route
ORDER BY count DESC
LIMIT 20;

-- Rutas más lentas
SELECT 
  route,
  method,
  AVG(duration) as avg_ms,
  COUNT(*) as requests
FROM application_logs
WHERE duration IS NOT NULL
  AND timestamp > NOW() - INTERVAL '24 hours'
GROUP BY route, method
ORDER BY avg_ms DESC
LIMIT 10;
```

### **3. Alertas Automáticas (Futuro):**
- Configurar alertas cuando `error` count > threshold
- Notificar cuando rutas críticas sean lentas
- Dashboard de métricas en tiempo real

---

## ✅ Checklist de Acciones Inmediatas

### **Esta Semana:**
- [ ] Activar `DEBUG_MODE=true` cuando tengas un problema
- [ ] Probar con un upload problemático
- [ ] Revisar logs en `.cursor/debug.log`
- [ ] Documentar hallazgos

### **Este Mes:**
- [ ] Instrumentar cálculo de KPIs
- [ ] Corregir problemas históricos de KPIs identificados
- [ ] Activar logging a BD para análisis de errores
- [ ] Crear dashboard de logs (opcional)

### **Este Trimestre:**
- [ ] Instrumentar autenticación
- [ ] Instrumentar frontend hooks críticos
- [ ] Implementar alertas automáticas
- [ ] Optimizar performance de logging

---

## 🎯 Resumen Ejecutivo

### **Haz Ahora:**
1. ✅ **Usa DEBUG_MODE** cuando tengas problemas
2. ✅ **Instrumenta KPIs** (siguiente prioridad)
3. ✅ **Corrige problemas históricos** con evidencia de DEBUG

### **Haz Después:**
1. 🟡 Activa logging a BD para análisis
2. 🟡 Instrumenta autenticación
3. 🟡 Crea dashboard de métricas

### **No Olvides:**
- ❌ DEBUG_MODE solo en desarrollo
- ❌ Logging a BD consume recursos (usar con moderación)
- ✅ Siempre verificar fixes con evidencia de logs

---

## 📚 Documentación de Referencia

- `docs/ANALISIS-IMPLEMENTACION-DEBUG-MODE.md` - Análisis completo
- `docs/IMPLEMENTACION-DEBUG-MODE-COMPLETADA.md` - Guía de uso
- `docs/LOGGING-A-BASE-DATOS.md` - Logging a BD
- `docs/RESUMEN-IMPLEMENTACION-COMPLETA.md` - Resumen técnico

---

**Autor:** Auto (Cursor AI)  
**Fecha:** 2026-01-13  
**Versión:** 1.0
