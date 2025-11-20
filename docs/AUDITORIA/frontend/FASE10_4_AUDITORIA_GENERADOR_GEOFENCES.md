# 🔍 FASE 10.4 - AUDITORÍA GENERADOR GEOFENCES REPORT

**Fecha:** 2025-11-18  
**Objetivo:** Auditar el script generador de geofences report y documentar campos faltantes

---

## 📋 RESUMEN EJECUTIVO

**Script analizado:** `scripts/analisis/generar-reporte-geocercas-rotativo-gps.ts`  
**Archivo generado:** `temp/analisis/geocercas-rotativo-gps/reporte_geocercas_rotativo_gps.json`  
**Endpoint consumidor:** `GET /api/kpis/geofences-report`

**Estado:** El script genera un JSON que es consumido directamente por el endpoint. El endpoint NO modifica los datos, solo los devuelve tal cual.

---

## 🔴 CAMPOS FALTANTES IDENTIFICADOS

### **1. Porcentajes de Rotativo (Prioridad MEDIA)**

**Problema actual:**
- El script devuelve `rotativoMissingRatio` (0-1)
- El script devuelve `rotativoMeasuredRatio` (0-1)
- El script devuelve `rotativoMeasuredRatioByKey` (ratios 0-1)
- El frontend multiplica por 100 para obtener porcentajes → ❌ PROHIBIDO

**Campos que deben agregarse:**

#### **A. En `VehicleReportPayload` (nivel vehículo):**
```typescript
interface VehicleReportPayload {
    // ... campos existentes ...
    rotativoMissingPercentage: number;        // ✅ 0-100 (nuevo)
    rotativoMeasuredPercentage: number;       // ✅ 0-100 (nuevo)
    rotativoMeasuredPercentageByKey: {        // ✅ 0-100 (nuevo)
        '2': number;
        '3': number;
        otros: number;
    };
}
```

#### **B. En `SessionReport` (nivel sesión):**
```typescript
interface SessionReport {
    // ... campos existentes ...
    rotativoMissingPercentage: number;        // ✅ 0-100 (nuevo)
    sessionClave2RotativoPercentage: number | null;  // ✅ 0-100 (nuevo)
    sessionClave5RotativoPercentage: number | null;  // ✅ 0-100 (nuevo)
}
```

**Ubicación en código:**
- `VehicleReportPayload` línea 112-162
- `SessionReport` línea 230-253
- Función `exportJson` línea 1942-2059

---

### **2. Distancia Total Agregada (Prioridad MEDIA)**

**Problema actual:**
- El script devuelve `resumen` con `distanciaKm` por clave
- El frontend suma estas distancias → ❌ PROHIBIDO
- No hay `totalDistanceKm` agregado por vehículo

**Campo que debe agregarse:**

```typescript
interface VehicleReportPayload {
    // ... campos existentes ...
    totalDistanceKm: number;  // ✅ Suma de todas las distanciasKm del resumen (nuevo)
}
```

**Ubicación en código:**
- `VehicleReportPayload` línea 112-162
- Función `exportJson` línea 1942-2059
- El cálculo debe hacerse en `exportJson` sumando `summary.map(e => e.distanceKm)`

---

### **3. Porcentajes de Rotativo por Clave en Sesiones (Prioridad MEDIA)**

**Problema actual:**
- `SessionReport` tiene `rotativoMeasuredRatioByKey` (ratios 0-1)
- El frontend necesita porcentajes específicos para clave 2 y clave 5
- No hay campos dedicados para estos porcentajes

**Campos que deben agregarse:**

```typescript
interface SessionReport {
    // ... campos existentes ...
    sessionClave2RotativoPercentage: number | null;  // ✅ 0-100
    sessionClave5RotativoPercentage: number | null;  // ✅ 0-100
}
```

**Cálculo necesario:**
- `sessionClave2RotativoPercentage = (keyMetrics.clave2.rotativoOnSamples / keyMetrics.clave2.samples) * 100`
- `sessionClave5RotativoPercentage = (keyMetrics.clave5.rotativoOnSamples / keyMetrics.clave5.samples) * 100`

**Ubicación en código:**
- `SessionReport` línea 230-253
- Función `buildSessionReports` línea ~2100-2276

---

### **4. Tiempo Máximo de Rotativo ON (Prioridad BAJA)**

**Problema actual:**
- El script tiene `rotativoIntervals` con `durationMs`
- No hay campo `longestRotativoOnMinutes` por sesión
- El frontend calcula esto → ❌ PROHIBIDO

**Campo que debe agregarse:**

```typescript
interface SessionReport {
    // ... campos existentes ...
    longestRotativoOnMinutes: number;  // ✅ Duración máxima de intervalo con rotativo ON (nuevo)
}
```

**Cálculo necesario:**
- Filtrar `rotativoIntervals` donde `state > 0`
- Encontrar el máximo `durationMs`
- Convertir a minutos: `maxDurationMs / 60000`

**Ubicación en código:**
- `SessionReport` línea 230-253
- Función `buildSessionReports` línea ~2100-2276
- Los `rotativoIntervals` están disponibles en el contexto

---

## 📊 ESTRUCTURA ACTUAL vs ESTRUCTURA REQUERIDA

### **Estructura Actual:**

```typescript
interface VehicleReportPayload {
    rotativoMeasuredRatio: number;              // ❌ Ratio 0-1
    rotativoMeasuredRatioByKey: CoverageApiRatios;  // ❌ Ratios 0-1
    resumen: Array<{
        distanciaKm: number;  // ✅ Por clave
        // ❌ NO hay totalDistanceKm agregado
    }>;
    sessions: SessionReport[];
}

interface SessionReport {
    rotativoMissingRatio: number;  // ❌ Ratio 0-1
    rotativoMeasuredRatioByKey: Record<ClaveType, number>;  // ❌ Ratios 0-1
    // ❌ NO hay sessionClave2RotativoPercentage
    // ❌ NO hay sessionClave5RotativoPercentage
    // ❌ NO hay longestRotativoOnMinutes
}
```

### **Estructura Requerida:**

```typescript
interface VehicleReportPayload {
    rotativoMeasuredRatio: number;              // ✅ Mantener (compatibilidad)
    rotativoMeasuredRatioByKey: CoverageApiRatios;  // ✅ Mantener (compatibilidad)
    rotativoMissingPercentage: number;          // ✅ NUEVO: 0-100
    rotativoMeasuredPercentage: number;        // ✅ NUEVO: 0-100
    rotativoMeasuredPercentageByKey: {         // ✅ NUEVO: 0-100
        '2': number;
        '3': number;
        otros: number;
    };
    totalDistanceKm: number;                    // ✅ NUEVO: Suma agregada
    resumen: Array<{
        distanciaKm: number;  // ✅ Mantener
    }>;
    sessions: SessionReport[];
}

interface SessionReport {
    rotativoMissingRatio: number;  // ✅ Mantener (compatibilidad)
    rotativoMissingPercentage: number;  // ✅ NUEVO: 0-100
    rotativoMeasuredRatioByKey: Record<ClaveType, number>;  // ✅ Mantener (compatibilidad)
    sessionClave2RotativoPercentage: number | null;  // ✅ NUEVO: 0-100
    sessionClave5RotativoPercentage: number | null;  // ✅ NUEVO: 0-100
    longestRotativoOnMinutes: number;  // ✅ NUEVO
}
```

---

## 🔧 CAMBIOS NECESARIOS EN EL SCRIPT

### **1. Modificar `VehicleReportPayload` interface**

**Archivo:** `scripts/analisis/generar-reporte-geocercas-rotativo-gps.ts`  
**Línea:** 112

```typescript
interface VehicleReportPayload {
    schemaVersion: string;
    generadoEn: string;
    vehicleId: string;
    vehicleName: string | null;
    rotativoMeasuredRatio: number;  // ✅ Mantener
    rotativoMeasuredRatioByKey: CoverageApiRatios;  // ✅ Mantener
    rotativoMissingPercentage: number;  // ✅ NUEVO: 0-100
    rotativoMeasuredPercentage: number;  // ✅ NUEVO: 0-100
    rotativoMeasuredPercentageByKey: {  // ✅ NUEVO: 0-100
        '2': number;
        '3': number;
        otros: number;
    };
    totalDistanceKm: number;  // ✅ NUEVO: Suma agregada
    offlineDurationMaxMin: number;
    offlineEventsCount: number;
    resumen: Array<{...}>;
    // ... resto de campos ...
}
```

---

### **2. Modificar `SessionReport` interface**

**Archivo:** `scripts/analisis/generar-reporte-geocercas-rotativo-gps.ts`  
**Línea:** 230

```typescript
interface SessionReport {
    // ... campos existentes ...
    rotativoMissingRatio: number;  // ✅ Mantener
    rotativoMissingPercentage: number;  // ✅ NUEVO: 0-100
    rotativoMeasuredRatioByKey: Record<ClaveType, number>;  // ✅ Mantener
    sessionClave2RotativoPercentage: number | null;  // ✅ NUEVO: 0-100
    sessionClave5RotativoPercentage: number | null;  // ✅ NUEVO: 0-100
    longestRotativoOnMinutes: number;  // ✅ NUEVO
    // ... resto de campos ...
}
```

---

### **3. Modificar función `buildSessionReports`**

**Archivo:** `scripts/analisis/generar-reporte-geocercas-rotativo-gps.ts`  
**Línea:** ~2100-2276

**Cambios necesarios:**

1. **Calcular porcentajes de rotativo:**
```typescript
const rotativoMissingPercentage = rotativoMissingRatio * 100;
const sessionClave2RotativoPercentage = report.keyMetrics.clave2.samples > 0
    ? (report.keyMetrics.clave2.rotativoOnSamples / report.keyMetrics.clave2.samples) * 100
    : null;
const sessionClave5RotativoPercentage = report.keyMetrics.clave5.samples > 0
    ? (report.keyMetrics.clave5.rotativoOnSamples / report.keyMetrics.clave5.samples) * 100
    : null;
```

2. **Calcular tiempo máximo de rotativo ON:**
```typescript
// Obtener intervalos de rotativo ON para esta sesión
const sessionRotativoIntervals = rotativoIntervals.filter(
    interval => interval.sessionId === sessionId && interval.state > 0
);
const longestRotativoOnMinutes = sessionRotativoIntervals.length > 0
    ? Math.max(...sessionRotativoIntervals.map(i => i.durationMs)) / 60000
    : 0;
```

3. **Agregar campos al report:**
```typescript
const report: SessionReport = {
    // ... campos existentes ...
    rotativoMissingPercentage,  // ✅ NUEVO
    sessionClave2RotativoPercentage,  // ✅ NUEVO
    sessionClave5RotativoPercentage,  // ✅ NUEVO
    longestRotativoOnMinutes,  // ✅ NUEVO
    // ... resto de campos ...
};
```

---

### **4. Modificar función `exportJson`**

**Archivo:** `scripts/analisis/generar-reporte-geocercas-rotativo-gps.ts`  
**Línea:** 1942-2059

**Cambios necesarios:**

1. **Calcular totalDistanceKm:**
```typescript
const totalDistanceKm = summary.reduce((sum, entry) => sum + entry.distanceKm, 0);
```

2. **Calcular porcentajes de rotativo:**
```typescript
const rotativoMissingPercentage = (1 - coverage.overallRatio) * 100;
const rotativoMeasuredPercentage = coverage.overallRatio * 100;
const rotativoMeasuredPercentageByKey = {
    '2': coverage.apiRatios['2'] * 100,
    '3': coverage.apiRatios['3'] * 100,
    otros: coverage.apiRatios.otros * 100
};
```

3. **Agregar campos al payload:**
```typescript
const payload: VehicleReportPayload = {
    // ... campos existentes ...
    rotativoMissingPercentage,  // ✅ NUEVO
    rotativoMeasuredPercentage,  // ✅ NUEVO
    rotativoMeasuredPercentageByKey,  // ✅ NUEVO
    totalDistanceKm,  // ✅ NUEVO
    // ... resto de campos ...
};
```

---

## 📋 CHECKLIST DE IMPLEMENTACIÓN

### **FASE 10.5 - Actualizar Generador**

- [ ] Modificar `VehicleReportPayload` interface
- [ ] Modificar `SessionReport` interface
- [ ] Calcular `totalDistanceKm` en `exportJson`
- [ ] Calcular `rotativoMissingPercentage` en `exportJson`
- [ ] Calcular `rotativoMeasuredPercentage` en `exportJson`
- [ ] Calcular `rotativoMeasuredPercentageByKey` en `exportJson`
- [ ] Calcular `rotativoMissingPercentage` en `buildSessionReports`
- [ ] Calcular `sessionClave2RotativoPercentage` en `buildSessionReports`
- [ ] Calcular `sessionClave5RotativoPercentage` en `buildSessionReports`
- [ ] Calcular `longestRotativoOnMinutes` en `buildSessionReports`
- [ ] Validar que el JSON generado incluye todos los campos nuevos
- [ ] Regenerar el JSON de prueba

### **FASE 10.6 - Actualizar Frontend**

- [ ] Eliminar multiplicación por 100 en `GeofencesReportTab.tsx`
- [ ] Eliminar suma de distancias en `useDashboardExport.ts`
- [ ] Eliminar cálculo de porcentajes en `useDashboardExport.ts`
- [ ] Eliminar cálculo de tiempo máximo en `GeofencesReportTab.tsx`
- [ ] Usar campos nuevos del backend directamente
- [ ] Validar que la UI muestra los mismos valores que el backend

---

## ⚠️ NOTAS IMPORTANTES

1. **Compatibilidad hacia atrás:**
   - Mantener campos `rotativoMeasuredRatio` y `rotativoMissingRatio` (ratios 0-1)
   - Agregar nuevos campos con sufijo `Percentage` (0-100)
   - Esto permite migración gradual

2. **Regeneración del JSON:**
   - El script debe ejecutarse después de los cambios
   - El JSON se genera en: `temp/analisis/geocercas-rotativo-gps/reporte_geocercas_rotativo_gps.json`
   - El endpoint lee este archivo directamente

3. **Validación:**
   - Después de modificar el script, regenerar el JSON
   - Verificar que todos los campos nuevos están presentes
   - Validar que los porcentajes son 0-100 (no 0-1)

---

## 📄 ARCHIVOS A MODIFICAR

1. **`scripts/analisis/generar-reporte-geocercas-rotativo-gps.ts`**
   - Modificar interfaces (líneas 112, 230)
   - Modificar `buildSessionReports` (línea ~2100)
   - Modificar `exportJson` (línea 1942)

2. **`frontend/src/components/Dashboard/ExecutiveDashboard/tabs/GeofencesReportTab.tsx`**
   - Eliminar multiplicación por 100 (líneas 915, 920)

3. **`frontend/src/components/Dashboard/ExecutiveDashboard/hooks/useDashboardExport.ts`**
   - Eliminar suma de distancias (línea 776)
   - Eliminar cálculo de porcentajes (líneas 832, 456)

---

**Documento generado:** `docs/AUDITORIA/frontend/FASE10_4_AUDITORIA_GENERADOR_GEOFENCES.md`  
**Fecha:** 2025-11-18

