 ccccccccccccccccccccccccccccccccccccccccxdv# 🔍 CÁLCULOS ENCONTRADOS EN FRONTEND - FASE 10

**Fecha:** 2025-01-15  
**Objetivo:** Identificar todos los cálculos en el frontend y clasificarlos según si deben eliminarse, revisarse o están permitidos.

---

## ⚠️ REGLAS DE CLASIFICACIÓN

- **❌ NEGADO:** Cálculo que debe desaparecer (debe venir del backend)
- **⚠️ DUDOSO:** Cálculo que debe revisarse (puede ser solo formateo o agregación para UI)
- **✅ PERMITIDO:** Cálculo permitido (solo formateo, transformación para UI, ordenar, paginar)

---

## 📊 RESUMEN GENERAL

| Categoría | Cantidad |
|-----------|----------|
| **Total archivos escaneados** | Ver reporte JSON |
| **Total cálculos encontrados** | Ver reporte JSON |
| **❌ Cálculos NEGADOS** | Ver reporte JSON |
| **⚠️ Cálculos DUDOSOS** | Ver reporte JSON |
| **✅ Cálculos PERMITIDOS** | Ver reporte JSON |

---

## ❌ CÁLCULOS NEGADOS (DEBEN ELIMINARSE)

### **1. Cálculos de Distancia**

**Archivo:** `frontend/src/components/sessions/SessionsAndRoutesView.tsx`  
**Línea:** 485, 544  
**Código:**
```typescript
const distanceKm = parseFloat(session.distance) || parseFloat(session.summary?.km) || 0;
summary.totalDistanceKm += session.distance;
```
**Razón:** Suma de distancias en frontend (debe venir del backend)  
**Acción:** Eliminar suma, usar total del backend

**Archivo:** `frontend/src/components/Dashboard/ExecutiveDashboard/hooks/useDashboardExport.ts`  
**Línea:** 776  
**Código:**
```typescript
const distance = resumen.reduce((acc, entry) => acc + (entry.distanciaKm ?? 0), 0);
```
**Razón:** Suma de distancias en frontend (debe venir del backend)  
**Acción:** Eliminar suma, usar total del backend

---

### **2. Cálculos de Velocidad**

**Archivo:** `frontend/src/components/sessions/SessionsAndRoutesView.tsx`  
**Línea:** 503, 547, 575  
**Código:**
```typescript
avgSpeed: parseFloat(session.avgSpeed) || parseFloat(session.summary?.avgSpeed) || 0,
summary.avgSpeedSum += session.avgSpeed;
avgSpeed: summary.avgSpeedSum / sessionCount,
```
**Razón:** Promedio de velocidad en frontend (debe venir del backend)  
**Acción:** Eliminar promedio, usar velocidad del backend

**Archivo:** `frontend/src/services/kpiService.ts`  
**Línea:** 491-494  
**Código:**
```typescript
calculateAverageSpeed(km: number, hours: number): number {
    if (hours === 0) return 0;
    return Math.round(km / hours);
}
```
**Razón:** Cálculo de velocidad promedio en frontend (debe venir del backend)  
**Acción:** Eliminar función, usar velocidad del backend

---

### **3. Cálculos de Tiempo**

**Archivo:** `frontend/src/components/Dashboard/ExecutiveDashboard/tabs/GeofencesReportTab.tsx`  
**Línea:** 337  
**Código:**
```typescript
.reduce((max, interval) => Math.max(max, interval.durationMs), 0);
```
**Razón:** Suma de tiempos en frontend (debe venir del backend)  
**Acción:** Eliminar suma, usar total del backend

**Archivo:** `frontend/src/components/sessions/SessionsAndRoutesView.tsx`  
**Línea:** 545  
**Código:**
```typescript
summary.totalDurationSeconds += session.durationSeconds;
```
**Razón:** Suma de tiempos en frontend (debe venir del backend)  
**Acción:** Eliminar suma, usar total del backend

---

### **4. Cálculos de Rotativo**

**Archivo:** `frontend/src/components/Dashboard/ExecutiveDashboard/hooks/useDashboardExport.ts`  
**Línea:** 235, 239, 278, 452, 824  
**Código:**
```typescript
value: formatPercent(rotativoPercentage),
category: rotativoPercentage >= 60 ? 'success' : 'warning',
const rotativoRatio = total > 0 ? (withRotativo / total) * 100 : 0;
const rotativoRatio = aggregate.samples > 0 ? (aggregate.rotativoOn / aggregate.samples) * 100 : 0;
```
**Razón:** Cálculo de porcentaje de rotativo en frontend (debe venir del backend)  
**Acción:** Eliminar cálculo, usar porcentaje del backend

**Archivo:** `frontend/src/components/Dashboard/ExecutiveDashboard/tabs/GeofencesReportTab.tsx`  
**Línea:** 915, 920  
**Código:**
```typescript
{(selectedSession.rotativoMissingRatio * 100).toFixed(1)}%
{sessionClave2RotativoRatio !== null ? `${(sessionClave2RotativoRatio * 100).toFixed(1)}%` : 'N/A'}
```
**Razón:** Cálculo de porcentaje de rotativo en frontend (debe venir del backend)  
**Acción:** Eliminar cálculo, usar porcentaje del backend

---

## ⚠️ CÁLCULOS DUDOSOS (REVISAR)

### **1. Agregaciones para UI**

**Archivo:** `frontend/src/components/admin/GeofencesManagement.tsx`  
**Línea:** 246  
**Código:**
```typescript
{geofences.reduce((sum, g) => sum + (g._count?.events || 0), 0)}
```
**Razón:** Agregación de KPIs en frontend (revisar si debería venir del backend)  
**Acción:** Revisar: si agrega KPIs de múltiples sesiones, debería venir del backend. Si solo suma para UI, puede estar permitido

**Archivo:** `frontend/src/components/admin/ParksManagement.tsx`  
**Línea:** 218, 230  
**Código:**
```typescript
{parks.reduce((sum, p) => sum + (p._count?.vehicles || 0), 0)}
{parks.reduce((sum, p) => sum + (p._count?.zones || 0), 0)}
```
**Razón:** Agregación de KPIs en frontend (revisar si debería venir del backend)  
**Acción:** Revisar: si agrega KPIs de múltiples sesiones, debería venir del backend. Si solo suma para UI, puede estar permitido

**Archivo:** `frontend/src/components/AdvancedKPIDashboardEnhanced.tsx`  
**Línea:** 223, 328  
**Código:**
```typescript
const totalTime = timeInParque + timeEnTaller + timeFueraParque;
totalTime: timeWithRotative + timeWithoutRotative,
```
**Razón:** Agregación de KPIs en frontend (revisar si debería venir del backend)  
**Acción:** Revisar: si agrega KPIs de múltiples sesiones, debería venir del backend. Si solo suma para UI, puede estar permitido

---

### **2. Promedios para Gráficos**

**Archivo:** `frontend/src/components/AdvancedSensorChart.tsx`  
**Línea:** 56, 58, 360  
**Código:**
```typescript
const avg = values.reduce((sum, val) => sum + val, 0) / values.length;
const avgSquareDiff = squareDiffs.reduce((sum, sqDiff) => sum + sqDiff, 0) / squareDiffs.length;
```
**Razón:** Agregación de KPIs en frontend (revisar si debería venir del backend)  
**Acción:** Revisar: si calcula promedio de datos de sensores para gráficos, puede estar permitido. Si calcula promedio de KPIs, debería venir del backend.

---

## ✅ CÁLCULOS PERMITIDOS (SOLO PRESENTACIÓN)

### **1. Formateo de Números**

**Archivo:** `frontend/src/components/Dashboard/ExecutiveDashboard/tabs/KPIsTab.tsx`  
**Línea:** 38-42, 44-50  
**Código:**
```typescript
const formatKm = (value: number | null | undefined): string => {
    const safe = typeof value === 'number' && Number.isFinite(value) ? value : 0;
    const decimals = safe >= 100 ? 0 : 2;
    return `${formatNumber(safe, { minimumFractionDigits: decimals, maximumFractionDigits: decimals })} km`;
};

const formatPercent = (value: number | null | undefined): string => {
    if (typeof value !== 'number' || Number.isNaN(value)) {
        return '0,0 %';
    }
    const normalized = value > 1 ? value : value * 100;
    return `${formatNumber(normalized, { minimumFractionDigits: 1, maximumFractionDigits: 1 })} %`;
};
```
**Razón:** Formateo de números (permitido)  
**Acción:** OK - Solo formateo

---

### **2. Formateo de Tiempo**

**Archivo:** `frontend/src/services/kpiService.ts`  
**Línea:** 482-486  
**Código:**
```typescript
formatDuration(seconds: number): string {
    const hours = Math.floor(seconds / 3600);
    const minutes = Math.floor((seconds % 3600) / 60);
    return `${hours.toString().padStart(2, '0')}:${minutes.toString().padStart(2, '0')}`;
}
```
**Razón:** Formateo de tiempo (permitido)  
**Acción:** OK - Solo formateo

---

### **3. Transformación para UI**

**Archivo:** `frontend/src/components/sessions/SessionsAndRoutesView.tsx`  
**Línea:** 562-578  
**Código:**
```typescript
const summaries: DailySummary[] = Array.from(dailySummaryMap.values())
    .map((summary) => {
        const sessionCount = summary.sessionIds.length || 1;
        return {
            ...
            avgSpeed: summary.avgSpeedSum / sessionCount,
            ...
        };
    })
    .sort((a, b) => {
        ...
    });
```
**Razón:** Transformación de arrays para UI (permitido)  
**Acción:** ⚠️ REVISAR: El cálculo de `avgSpeed` aquí es dudoso. Si `avgSpeedSum` viene del backend, está bien. Si se calcula en frontend, debe eliminarse.

---

## 📋 ACCIONES RECOMENDADAS

### **Prioridad ALTA (Eliminar inmediatamente):**

1. **Eliminar cálculos de distancia en frontend:**
   - `SessionsAndRoutesView.tsx` líneas 485, 544
   - `useDashboardExport.ts` línea 776

2. **Eliminar cálculos de velocidad en frontend:**
   - `SessionsAndRoutesView.tsx` líneas 503, 547, 575
   - `kpiService.ts` función `calculateAverageSpeed`

3. **Eliminar cálculos de rotativo en frontend:**
   - `useDashboardExport.ts` líneas 235, 239, 278, 452, 824
   - `GeofencesReportTab.tsx` líneas 915, 920

4. **Eliminar cálculos de tiempo en frontend:**
   - `GeofencesReportTab.tsx` línea 337
   - `SessionsAndRoutesView.tsx` línea 545

### **Prioridad MEDIA (Revisar):**

1. **Revisar agregaciones para UI:**
   - `GeofencesManagement.tsx` línea 246
   - `ParksManagement.tsx` líneas 218, 230
   - `AdvancedKPIDashboardEnhanced.tsx` líneas 223, 328

2. **Revisar promedios para gráficos:**
   - `AdvancedSensorChart.tsx` líneas 56, 58, 360

---

## 📄 REPORTE COMPLETO

Para ver el reporte completo con todos los cálculos encontrados, consultar:

`docs/AUDITORIA/reportes/fase10-frontend-YYYY-MM-DD.json`

---

**Reporte generado:** `docs/AUDITORIA/frontend/FRONTEND_CALCULOS_ENCONTRADOS.md`  
**Fecha:** 2025-01-15

