# 🔍 AUDITORÍA PROFUNDA DE KPIs

**Fecha:** 2025-11-17T23:36:28.617Z

## 📊 Fórmulas por Servicio

### KPICalculationService - Distancia (km)

- **Fórmula:** Haversine entre puntos GPS consecutivos
- **Ubicación:** KPICalculationService.ts:97-100
- **Usa Haversine:** ✅
- **Usa Segmentos:** ❌
- **Notas:**
  - ✅ Usa Haversine correctamente

### KPICalculationService - Tiempo en Parque

- **Fórmula:** SUM(durationSeconds) WHERE clave = 1 FROM operational_state_segments
- **Ubicación:** KPICalculationService.ts:434-449
- **Usa Haversine:** ❌
- **Usa Segmentos:** ✅
- **Notas:**
  - ✅ Usa segmentos Clave 1
  - ✅ Correcto

### KPICalculationService - Tiempo en Taller

- **Fórmula:** SUM(durationSeconds) WHERE clave = 0 FROM operational_state_segments
- **Ubicación:** KPICalculationService.ts:457-472
- **Usa Haversine:** ❌
- **Usa Segmentos:** ✅
- **Notas:**
  - ✅ Usa segmentos Clave 0
  - ✅ Correcto

### KPICalculationService - Porcentaje Rotativo

- **Fórmula:** Desconocida
- **Ubicación:** KPICalculationService.ts:201-223
- **Usa Haversine:** ❌
- **Usa Segmentos:** ❌
- **Notas:**
  - ✅ Calcula desde mediciones reales

### AdvancedKPICalculationService - Distancia (km)

- **Fórmula:** Haversine entre puntos GPS consecutivos (R = 6371 km)
- **Ubicación:** AdvancedKPICalculationService.ts:704-713
- **Usa Haversine:** ✅
- **Usa Segmentos:** ❌
- **Notas:**
  - ✅ Usa Haversine correctamente
  - ✅ Fórmula: d = 2 * R * atan2(√a, √(1-a)) donde a = sin²(Δlat/2) + cos(lat1) * cos(lat2) * sin²(Δlon/2)

### AdvancedKPICalculationService - Tiempos por Clave

- **Fórmula:** Desde operational_state_segments (clave 0, 1, 2, 5)
- **Ubicación:** AdvancedKPICalculationService.ts:614-654
- **Usa Haversine:** ❌
- **Usa Segmentos:** ✅
- **Notas:**
  - ✅ Usa segmentos operacionales
  - ✅ Sobrescribe cálculos previos

### calculateVehicleKPI - Tiempo en Parque/Taller

- **Fórmula:** Suma de intervalos entre puntos GPS según zona
- **Ubicación:** calculateVehicleKPI.ts:122-148
- **Usa Haversine:** ❌
- **Usa Segmentos:** ❌
- **Notas:**
  - ⚠️ Calcula desde puntos GPS, no desde segmentos
  - ⚠️ Puede diferir de cálculo basado en segmentos

### calculateVehicleKPI - Clave 2 y 5

- **Fórmula:** Rotativo ON/OFF && fueraParque, sumando intervalos GPS
- **Ubicación:** calculateVehicleKPI.ts:142-146
- **Usa Haversine:** ❌
- **Usa Segmentos:** ❌
- **Notas:**
  - ⚠️ Calcula desde puntos GPS, no desde segmentos
  - ⚠️ Puede diferir de cálculo basado en segmentos

## ⚠️ Inconsistencias Detectadas

### Distancia (km)

**Servicios que calculan este KPI:**
- KPICalculationService: Haversine entre puntos GPS consecutivos
- AdvancedKPICalculationService: Haversine entre puntos GPS consecutivos

**Inconsistencias:**
- ✅ Ambos servicios usan Haversine correctamente

## 💡 Recomendaciones

### Unificar Cálculos

Los siguientes KPIs se calculan de forma diferente en distintos servicios:

- **Tiempo en Parque/Taller**: 
  - `KPICalculationService` ✅ usa segmentos operacionales (Clave 0, 1)
  - `calculateVehicleKPI` ⚠️ calcula desde puntos GPS (puede diferir)

- **Clave 2 y 5**:
  - `AdvancedKPICalculationService` ✅ usa segmentos operacionales
  - `calculateVehicleKPI` ⚠️ calcula desde puntos GPS (puede diferir)

**Recomendación:** 
- ✅ **Distancias:** Todos los servicios usan Haversine correctamente
- ⚠️ **Tiempos:** Unificar `calculateVehicleKPI` para usar segmentos operacionales en lugar de calcular desde puntos GPS
- ✅ **Segmentos:** Priorizar cálculos desde `operational_state_segments` sobre cálculos desde puntos GPS individuales

