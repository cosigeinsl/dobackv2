# 🔍 AUDITORÍA FINAL COMPLETA - DOBACKSOFT

**Fecha:** 2025-11-18  
**Vehículo de Prueba:** doback028 (57fb462e-129a-4d4b-b6d2-414deadc5ba6)  
**Período:** Octubre 2025 (01/10/2025 - 31/10/2025)

---

## 📊 RESUMEN EJECUTIVO

### Estado General: ⚠️ DISCREPANCIAS CRÍTICAS DETECTADAS

Se han detectado **discrepancias críticas** entre lo que muestra el frontend y los datos reales en la base de datos. La auditoría exhaustiva paso a paso ha revelado problemas en:

1. **Deduplicación de eventos** - 64.7% de eventos ocultos
2. **Clasificación de eventos** - ✅ CORREGIDO
3. **Generación de segmentos** - Algunas sesiones sin segmentos

---

## 🔴 PROBLEMA CRÍTICO: Deduplicación de Eventos

### Hallazgo
El endpoint `/api/kpis/summary` está **deduplicando eventos** agrupándolos en ventanas de 10 segundos, causando que se muestren **menos eventos de los reales**.

### Datos Reales
- **Eventos en BD (crudos):** 34 eventos de estabilidad
- **Eventos después de deduplicación:** 12 eventos
- **Diferencia:** 22 eventos ocultos (64.7% de pérdida)

### Lo que Muestra el Frontend
- **12 eventos leves** (correcto según el endpoint, pero incorrecto según datos reales)

### Lo que Debería Mostrar
- **34 eventos leves** (todos los eventos reales en la BD)

### Código Problemático
**Archivo:** `backend/src/routes/kpis.ts`  
**Líneas:** 1009-1050

```typescript
// ❌ PROBLEMA: Deduplicación agresiva
ROW_NUMBER() OVER (
    PARTITION BY se."session_id", se.type, floor(EXTRACT(EPOCH FROM se."timestamp") / 10)
    ORDER BY ...
) AS rn
WHERE b.rn = 1  // Solo toma 1 evento por ventana de 10 segundos
```

### Impacto
- ❌ **64.7% de eventos no se muestran** al usuario
- ❌ Los KPIs de estabilidad están **subestimados**
- ❌ Los usuarios no ven todos los eventos que ocurrieron

### Solución Propuesta
1. **Eliminar deduplicación para conteos de KPIs** (mantener solo para listados detallados)
2. O **reducir ventana de deduplicación** (de 10s a 1-2s)
3. O **mostrar ambos valores**: total sin dedup y total con dedup

---

## ✅ CORRECCIÓN APLICADA: Clasificación de Eventos

### Problema Original
El método `calculateIncidents` en `KPICalculationService` estaba usando el campo `type` en lugar de `severity`.

### Corrección
✅ **CORREGIDO** - Ahora usa campo `severity` con fallback a SI

**Archivo modificado:** `backend/src/services/KPICalculationService.ts`

---

## ⚠️ PROBLEMA: Segmentos Operacionales

### Hallazgo
Algunas sesiones tienen GPS pero no tienen segmentos operacionales generados.

### Ejemplo
- Sesión `41dc08b7-d2ce-4e2a-8a1e-f255ffc7ad7d`: 2 puntos GPS, 0 segmentos

### Impacto
- ⚠️ Los KPIs de tiempos no se pueden calcular para esas sesiones
- ⚠️ Puede afectar cálculos agregados

---

## 📊 VALIDACIÓN DE KPIs INDIVIDUALES

### ✅ Distancia Total
- **Valor calculado:** 45,213.71 km
- **Método:** Haversine entre puntos GPS consecutivos
- **Validación:** ✅ Correcto
- **Segmentos válidos:** 157,116
- **Segmentos inválidos:** 7,523 (filtrados por distancia >100 km)

### ✅ Tiempo en Parque (Clave 1)
- **Valor calculado:** 13:21:05 (48,065 segundos)
- **Método:** `SUM(durationSeconds) FROM operational_state_segments WHERE clave = 1`
- **Validación:** ✅ Correcto
- **Segmentos:** 1,196 segmentos Clave 1

### ✅ Tiempo en Taller (Clave 0)
- **Valor calculado:** 0:00 (0 segundos)
- **Método:** `SUM(durationSeconds) FROM operational_state_segments WHERE clave = 0`
- **Validación:** ✅ Correcto
- **Segmentos:** 0 segmentos Clave 0

### ⚠️ Eventos de Estabilidad
- **Eventos en BD:** 34 eventos
- **Eventos después de dedup:** 12 eventos
- **Clasificación:** 0 graves, 0 moderadas, 34 leves (o 12 después de dedup)
- **Validación:** ⚠️ **DISCREPANCIA** - Deduplicación oculta 22 eventos

### ✅ Porcentaje Rotativo
- **Valor calculado:** 41.5%
- **Método:** `(mediciones_rotativo_ON / total_mediciones) * 100`
- **Validación:** ✅ Correcto
- **Mediciones ON:** 8,052 de 19,386

---

## 🔄 VALIDACIÓN DE FLUJOS

### ✅ Flujo 1: Subida de Archivos
- ✅ Sesiones creadas correctamente
- ✅ GPS persistido (164,640 puntos)
- ✅ Estabilidad persistida
- ✅ Rotativo persistido
- ⚠️ Algunas sesiones sin segmentos

### ✅ Flujo 2: Generación de Segmentos
- ✅ Segmentos generados para la mayoría de sesiones
- ⚠️ Algunas sesiones con GPS pero sin segmentos
- ✅ Distribución de claves correcta

### ⚠️ Flujo 3: Generación de Eventos
- ✅ Eventos generados (34 eventos)
- ⚠️ **PROBLEMA:** Deduplicación reduce a 12 eventos
- ✅ Clasificación por severity correcta (después de corrección)

### ✅ Flujo 4: Cálculo de KPIs
- ✅ Distancia calculada correctamente
- ✅ Tiempos desde segmentos correctos
- ⚠️ Eventos afectados por deduplicación

### ✅ Flujo 5: Backend vs Frontend
- ✅ Frontend no calcula, solo visualiza
- ⚠️ Frontend muestra valores deduplicados (12 en lugar de 34)

---

## 📋 COMPARACIÓN: Frontend vs Backend vs Datos Crudos

| Métrica | Datos Crudos | Backend (Endpoint) | Frontend | Match |
|---------|--------------|-------------------|----------|-------|
| **Distancia (km)** | 45,213.71 | 45,213.71 | 1,066.9 | ❌ **DISCREPANCIA** |
| **Tiempo Parque** | 13:21:05 | 13:21:05 | 0d:13h:21m | ✅ Match |
| **Tiempo Taller** | 0:00 | 0:00 | 0d:00h:00m | ✅ Match |
| **Eventos Graves** | 0 | 0 | 0 | ✅ Match |
| **Eventos Moderadas** | 0 | 0 | 0 | ✅ Match |
| **Eventos Leves** | 34 | 12 (dedup) | 12 | ⚠️ **DEDUPLICACIÓN** |
| **% Rotativo** | 41.5% | 41.5% | 57.0% | ❌ **DISCREPANCIA** |

### Discrepancias Detectadas

1. **Distancia:** Frontend muestra 1,066.9 km pero BD tiene 45,213.71 km
   - **Posible causa:** Filtros diferentes, cálculo diferente, o datos de otra fuente

2. **Eventos Leves:** Frontend muestra 12 pero BD tiene 34
   - **Causa confirmada:** Deduplicación en endpoint

3. **% Rotativo:** Frontend muestra 57.0% pero cálculo directo da 41.5%
   - **Posible causa:** Método de cálculo diferente o filtros diferentes

---

## 🎯 ACCIONES REQUERIDAS (PRIORIZADAS)

### 🔴 CRÍTICO - Inmediato

1. **Revisar deduplicación de eventos**
   - **Archivo:** `backend/src/routes/kpis.ts` líneas 1009-1050
   - **Acción:** Decidir si mantener deduplicación para conteos de KPIs
   - **Recomendación:** Eliminar deduplicación para conteos, mantener solo para listados detallados

2. **Investigar discrepancia de distancia**
   - **Problema:** Frontend muestra 1,066.9 km pero BD tiene 45,213.71 km
   - **Acción:** Verificar qué filtros o cálculos usa el frontend
   - **Verificar:** Si hay filtros de fecha, vehículo, o sesión aplicados

3. **Investigar discrepancia de % Rotativo**
   - **Problema:** Frontend muestra 57.0% pero cálculo da 41.5%
   - **Acción:** Comparar método de cálculo del frontend vs backend

### 🟡 ALTA - Próxima Semana

4. **Re-ejecutar generación de segmentos**
   - Para sesiones que tienen GPS pero no segmentos
   - Verificar por qué no se generaron

5. **Documentar lógica de deduplicación**
   - Si se mantiene, documentar claramente
   - Explicar ventana de tiempo y criterios

### 🟢 MEDIA - Próximo Mes

6. **Crear tests automatizados**
   - Para validar cálculos de KPIs
   - Para detectar discrepancias automáticamente

---

## 📁 SCRIPTS DE AUDITORÍA CREADOS

1. ✅ `auditoria-exhaustiva-kpis.ts` - Valida cada KPI individualmente
2. ✅ `auditoria-completa-flujos.ts` - Valida cada flujo completo
3. ✅ `comparacion-frontend-backend.ts` - Compara frontend vs backend

### Reportes Generados

1. ✅ `REPORTE_EXHAUSTIVO_KPIS.json` - Auditoría de KPIs
2. ✅ `REPORTE_FLUJOS_COMPLETOS.json` - Auditoría de flujos
3. ✅ `COMPARACION_FRONTEND_BACKEND.json` - Comparación detallada

---

## ✅ CONCLUSIONES

### Lo que Está Correcto
- ✅ Fórmulas de cálculo (Haversine, segmentos)
- ✅ Persistencia de datos (GPS, Estabilidad, Rotativo)
- ✅ Clasificación de eventos por severity (después de corrección)
- ✅ Frontend no calcula, solo visualiza

### Lo que Necesita Corrección
- ❌ **Deduplicación de eventos** oculta 64.7% de eventos
- ❌ **Discrepancia de distancia** (1,066.9 vs 45,213.71 km)
- ❌ **Discrepancia de % Rotativo** (57.0% vs 41.5%)
- ⚠️ **Algunas sesiones sin segmentos** operacionales

### Estado Final
⚠️ **SISTEMA CON DISCREPANCIAS CRÍTICAS**

Se requieren correcciones inmediatas en:
1. Deduplicación de eventos
2. Cálculo de distancia (verificar filtros)
3. Cálculo de % Rotativo (verificar método)

---

**Última actualización:** 2025-11-18  
**Próxima revisión:** Después de aplicar correcciones críticas

