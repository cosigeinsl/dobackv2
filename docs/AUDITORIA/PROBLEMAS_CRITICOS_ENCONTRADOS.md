# ❌ PROBLEMAS CRÍTICOS ENCONTRADOS - ANÁLISIS KPI POR KPI

**Fecha:** 2025-11-18  
**Vehículo:** doback028 (57fb462e-129a-4d4b-b6d2-414deadc5ba6)  
**Período:** Octubre 2025 (01/10/2025 - 31/10/2025)

---

## 🔴 PROBLEMA #1: Filtro de Saltos GPS Incorrecto

### Estado Actual
- ❌ Filtro: `> 100 km` entre puntos consecutivos
- ✅ **DEBE SER:** `> 10 km`

### Corrección Aplicada
✅ **CORREGIDO** en:
- `backend/src/routes/kpis.ts` línea 884
- `backend/src/scripts/auditoria/validacion-subida-masiva.ts` línea 470
- `backend/src/scripts/auditoria/analisis-critico-datos.ts` línea 87

---

## 🔴 PROBLEMA #2: Validación de Distancia por Sesión Incorrecta

### Estado Actual
- ❌ Validación: `< 500 km/sesión` (muy generoso)
- ✅ **DEBE SER:** `< 100 km/sesión`

### Corrección Aplicada
✅ **CORREGIDO** en:
- `backend/src/scripts/auditoria/validacion-subida-masiva.ts` línea 595
- `backend/src/scripts/auditoria/analisis-critico-datos.ts` línea 167

---

## 🔴 PROBLEMA #3: Distancia Total Irreal

### Análisis Crítico

**Datos del Frontend:**
- Distancia: **3,181.2 km**
- Velocidad promedio: **179 km/h** ❌ (IRREAL)
- Horas de conducción: **0d:17h:46m** (17.78 horas)

**Cálculo Backend (con filtros correctos):**
- Distancia: **2,665.60 km**
- Velocidad promedio: **151.99 km/h** ❌ (IRREAL)
- Horas de conducción: **17.54 horas** (0d:17h:32m)

### Discrepancias

1. **Distancia:**
   - Frontend: 3,181.2 km
   - Backend: 2,665.60 km
   - **Diferencia: 515.6 km (16.2%)**

2. **Velocidad Promedio:**
   - Frontend: 179 km/h ❌ (IRREAL - esperado < 120 km/h)
   - Backend: 151.99 km/h ❌ (IRREAL - esperado < 120 km/h)
   - **Ambos son irrealmente altos**

3. **Horas de Conducción:**
   - Frontend: 0d:17h:46m (17.78 horas)
   - Backend: 17.54 horas (0d:17h:32m)
   - **Diferencia: 0.24 horas (1.4%) - ACEPTABLE**

---

## 🔴 PROBLEMA #4: Cálculo de Velocidad Promedio Incorrecto

### Análisis

**Fórmula actual:**
```typescript
const averageSpeed = drivingSeconds > 0 && kmTotal > 0
    ? kmTotal / (drivingSeconds / 3600)
    : 0;
```

**Problema:**
- `drivingSeconds` se calcula como `durations[2] + durations[5]`
- Si es 0, usa `timeOutside` que incluye `durations[3]` (parado)
- Esto distorsiona la velocidad porque incluye tiempo parado

**Ejemplo:**
- Distancia: 2,665.60 km
- Tiempo (con clave 3): 17.54 horas
- Velocidad: 2,665.60 / 17.54 = **151.99 km/h** ❌

**Si usamos solo tiempo en movimiento (claves 2 + 5):**
- Tiempo: ~17.54 horas (solo movimiento)
- Velocidad: 2,665.60 / 17.54 = **151.99 km/h** ❌ (sigue siendo irreal)

**El problema real es que la distancia o el tiempo están mal calculados.**

---

## 🔴 PROBLEMA #5: Diferencia Frontend vs Backend

### Posibles Causas

1. **Frontend usa datos cacheados o desactualizados**
2. **Frontend calcula distancia de forma diferente**
3. **Backend no está aplicando los mismos filtros que el frontend espera**
4. **Hay múltiples endpoints y el frontend usa uno diferente**

### Necesita Investigación

- ✅ Verificar qué endpoint usa el frontend exactamente
- ✅ Verificar si hay caché en el frontend
- ✅ Comparar respuesta del endpoint con lo que muestra el frontend
- ✅ Verificar si el frontend hace algún cálculo adicional

---

## 📊 RESUMEN DE ISSUES

| KPI | Frontend | Backend | Estado | Acción Requerida |
|-----|----------|---------|--------|------------------|
| **Distancia** | 3,181.2 km | 2,665.60 km | ⚠️ WARNING | Investigar diferencia (16.2%) |
| **Velocidad Promedio** | 179 km/h | 151.99 km/h | ❌ ERROR | Ambos irrealmente altos - revisar cálculo |
| **Horas Conducción** | 0d:17h:46m | 17.54h | ✅ OK | Diferencia mínima (1.4%) |
| **Eventos Leves** | 34 | 34 | ✅ OK | Coinciden |

---

## 🎯 ACCIONES REQUERIDAS

### Inmediato
1. ✅ Corregir filtro de saltos GPS: `> 10 km` (no > 100 km)
2. ✅ Corregir validación: `< 100 km/sesión` (no < 500 km/sesión)
3. ⚠️ **PENDIENTE:** Investigar por qué velocidad promedio es irrealmente alta
4. ⚠️ **PENDIENTE:** Investigar diferencia en distancia (16.2%)

### Análisis Necesario
5. Verificar qué endpoint exacto usa el frontend
6. Comparar respuesta del endpoint con valores del frontend
7. Verificar si hay caché que cause desincronización
8. Revisar cálculo de `drivingSeconds` - no debe incluir tiempo parado para velocidad

---

**Última actualización:** 2025-11-18  
**Estado:** ⚠️ PROBLEMAS CRÍTICOS IDENTIFICADOS - REQUIERE CORRECCIÓN

