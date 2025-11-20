# 🔴 PLAN DE AUDITORÍA CRÍTICA - Revisión desde Cero

**Fecha**: 2025-11-18  
**Objetivo**: Revisar TODOS los KPIs y pestañas siendo crítico, sin asumir nada

---

## 🎯 Principio Fundamental

> **NO asumir que ningún valor es correcto. Recalcular TODO desde datos crudos y comparar.**

---

## 📋 FASES DE AUDITORÍA CRÍTICA

### FASE 1: Distancia Total

**Objetivo**: Verificar que la distancia de 2685.7 km es correcta

**Pasos**:
1. Obtener TODOS los puntos GPS crudos para DOBACK028 en octubre 2025
2. Aplicar filtros estrictos:
   - ✅ Solo Madrid (40.15-40.80°N, -4.10 a -3.30°E)
   - ✅ Satélites >= 4 o null
   - ✅ Saltos <= 10 km
   - ✅ Rebotes <= 160 km/h
   - ✅ Intervalos <= 90 segundos
3. Calcular distancia con Haversine punto por punto
4. Comparar con:
   - `matchedDistance` de sesiones
   - Endpoint `/api/kpis/summary`
   - Endpoint `/api/telemetry-v2/sessions/daily-summary`
   - Dashboard

**Validación**:
- Si la distancia calculada desde GPS crudo es diferente a la mostrada → **PROBLEMA**
- Si hay diferencias > 5% entre endpoints → **PROBLEMA**

---

### FASE 2: Tiempo de Conducción

**Objetivo**: Verificar que las 17.77 horas son correctas

**Pasos**:
1. Obtener TODOS los puntos GPS crudos
2. Calcular tiempo de conducción real:
   - Velocidad > 2 km/h
   - Velocidad <= 160 km/h
   - Sin usar segmentos operacionales
3. Comparar con:
   - Endpoint `/api/kpis/summary`
   - Endpoint `/api/telemetry-v2/sessions/daily-summary`
   - Dashboard

**Validación**:
- Si el tiempo calculado desde GPS es diferente → **PROBLEMA**
- Si hay diferencias > 10% entre endpoints → **PROBLEMA**

---

### FASE 3: Velocidad Promedio

**Objetivo**: Verificar que 151.1 km/h es correcto o incorrecto

**Pasos**:
1. Calcular desde GPS crudo: `distancia_total / tiempo_conducción`
2. Comparar con:
   - Dashboard (151.1 km/h)
   - Endpoint `/api/kpis/summary`
   - Endpoint `/api/telemetry-v2/sessions/daily-summary`

**Validación**:
- Si la velocidad calculada desde GPS es diferente → **PROBLEMA**
- Si la velocidad es > 100 km/h para vehículo de bomberos → **PROBLEMA**

---

### FASE 4: Rotativo

**Objetivo**: Verificar que el 57% es correcto

**Pasos**:
1. Obtener TODAS las muestras rotativo crudas
2. Contar muestras ON (state = '1' o '2')
3. Calcular porcentaje sobre tiempo fuera de parque
4. Comparar con:
   - Dashboard
   - Endpoint `/api/kpis/summary`
   - Geofences report

**Validación**:
- Si el porcentaje calculado es diferente → **PROBLEMA**

---

### FASE 5: Eventos de Estabilidad

**Objetivo**: Verificar que 34 leves, 0 graves, 0 moderadas es correcto

**Pasos**:
1. Obtener TODOS los eventos de `stability_events`
2. Clasificar por severidad (SI < 0.20 grave, 0.20-0.35 moderada, >= 0.35 leve)
3. Comparar con:
   - Dashboard
   - Endpoint `/api/kpis/summary`

**Validación**:
- Si los conteos son diferentes → **PROBLEMA**

---

### FASE 6: Consistencia entre Endpoints

**Objetivo**: Verificar que todos los endpoints devuelven los mismos valores

**Endpoints a comparar**:
1. `/api/kpis/summary`
2. `/api/telemetry-v2/sessions/daily-summary`
3. `/api/telemetry-v2/sessions/all`
4. Dashboard (lo que ve el usuario)

**Validación**:
- Si hay diferencias > 1% entre endpoints → **PROBLEMA**

---

### FASE 7: Validación de Filtros GPS

**Objetivo**: Verificar que los filtros GPS son consistentes en todos los lugares

**Filtros a verificar**:
1. Coordenadas válidas (Madrid)
2. Satélites >= 4
3. Saltos <= 10 km
4. Rebotes <= 160 km/h
5. Intervalos <= 90 segundos

**Lugares donde se aplican**:
- `TelemetryV2Controller.calculateSessionSummary`
- `calculateDailySummariesForKPIs`
- `recalculateFromRawGPS` (auditoría crítica)
- Endpoint `/api/kpis/summary` (fallback GPS)

**Validación**:
- Si los filtros son diferentes en diferentes lugares → **PROBLEMA**

---

## 🛠️ Script de Auditoría Crítica

**Archivo**: `backend/src/scripts/auditoria/auditoria-critica-todos-kpis.ts`

**Funcionalidad**:
- Recalcula TODO desde GPS crudo
- Recalcula TODO desde rotativo crudo
- Recalcula TODO desde eventos crudos
- NO usa ningún valor precalculado
- Compara con endpoints

**Uso**:
```bash
npx tsx backend/src/scripts/auditoria/auditoria-critica-todos-kpis.ts DOBACK028 2025-10-01 2025-10-31
```

---

## 📊 Reporte Esperado

El script debe generar:
1. **Valores calculados desde crudo**:
   - Distancia (km)
   - Tiempo de conducción (horas)
   - Velocidad promedio (km/h)
   - % Rotativo
   - Eventos por severidad

2. **Comparación con endpoints**:
   - Diferencias encontradas
   - Porcentaje de diferencia
   - Problemas detectados

3. **Diagnóstico**:
   - Qué está mal
   - Dónde está el problema
   - Cómo corregirlo

---

## ✅ Criterios de Éxito

La auditoría crítica es exitosa cuando:
1. ✅ Todos los valores calculados desde crudo son coherentes
2. ✅ Todos los endpoints devuelven los mismos valores
3. ✅ El Dashboard muestra exactamente lo que calculan los endpoints
4. ✅ No hay diferencias > 1% entre cálculos
5. ✅ Los valores son razonables (velocidad < 100 km/h, etc.)

---

## 🚨 Acciones si se Detectan Problemas

1. **Documentar** el problema exacto
2. **Identificar** dónde está el error (endpoint, cálculo, filtro)
3. **Corregir** el código
4. **Revalidar** con el script de auditoría
5. **Verificar** en Dashboard que los valores son correctos

---

**Estado**: Script creado, pendiente de ejecución y validación

