# 🔍 AUDITORÍA TÉCNICA COMPLETA DOBACKSOFT

**Fecha:** 2025-11-17T23:32:42.719Z

## 📊 Resumen

- **Total Componentes:** 8
- ✅ **OK:** 4
- ⚠️ **Warnings:** 4
- ❌ **Errores:** 0
- 🔍 **A Revisar:** 0

## 📋 Resultados por Componente

### Parsers (GPS, CAN, Estabilidad, Rotativo)

**Estado:** OK

#### Hallazgos:
- ✅ parseGPSFile encontrada
- ✅ GPS: Filtro de velocidad >200km/h implementado
- ✅ GPS: Validación de coordenadas implementada
- ✅ parseStabilityFile encontrada
- ✅ Estabilidad: Normalización SI a [0,1] implementada
- ✅ parseRotativoFile encontrada
- ✅ Rotativo: Parsing de estados numéricos implementado
- ✅ parseCANFile encontrada

#### Fórmulas:
- **SI_Normalizado:** SI = Math.max(0, Math.min(1, SI_raw))

### Flujo de Subida (Upload → Parsing → Persistencia)

**Estado:** OK

#### Hallazgos:
- ✅ UnifiedFileProcessorV2 encontrado
- ✅ Correlación temporal implementada
- ✅ Validación de sesiones implementada
- ✅ Sesiones en BD: 178
- ✅ Puntos GPS en BD: 221842
- ✅ Mediciones Estabilidad en BD: 2868552

### Cálculos de KPIs

**Estado:** WARNING

#### Hallazgos:
- ✅ KPICalculationService.ts encontrado
- ✅ KPICalculationService.ts: Cálculo Haversine implementado
- ✅ KPICalculationService.ts: Tiempo en parque desde segmentos Clave 1
- ✅ KPICalculationService.ts: Tiempo en taller desde segmentos Clave 0
- ✅ KPICalculationService.ts: Cálculo de rotativo implementado
- ✅ AdvancedKPICalculationService.ts encontrado
- ⚠️ AdvancedKPICalculationService.ts: Cálculo de distancia puede no usar Haversine
- ✅ AdvancedKPICalculationService.ts: Cálculo de rotativo implementado
- ✅ calculateVehicleKPI.ts encontrado
- ⚠️ calculateVehicleKPI.ts: Cálculo de distancia puede no usar Haversine
- ✅ calculateVehicleKPI.ts: Cálculo de rotativo implementado

#### Recomendaciones:
- 🔍 Revisar que todos los servicios usen las mismas fórmulas base
- 🔍 Verificar que no haya cálculos duplicados o inconsistentes

#### Fórmulas:
- **Distancia_Haversine:** d = 2 * R * atan2(√a, √(1-a)) donde a = sin²(Δlat/2) + cos(lat1) * cos(lat2) * sin²(Δlon/2)
- **Tiempo_Parque:** SUM(durationSeconds) WHERE clave = 1
- **Tiempo_Taller:** SUM(durationSeconds) WHERE clave = 0

### Segmentos Operacionales (Claves 0-5)

**Estado:** OK

#### Hallazgos:
- ✅ OperationalKeyCalculator encontrado
- ✅ Función generateOperationalSegments encontrada
- ✅ Lógica para Clave 3 encontrada
- ✅ Segmentos en BD: 4682
- 📊 Distribución de claves:
-    - Clave 1: 1776 segmentos
-    - Clave 2: 366 segmentos
-    - Clave 3: 2433 segmentos
-    - Clave 5: 107 segmentos

#### Fórmulas:
- **Clave_0:** TALLER: enTaller && stationary && rotativo !== 1
- **Clave_1:** PARQUE: enParque
- **Clave_2:** EMERGENCIA: rotativo > 0 && moving
- **Clave_3:** INCENDIO: rotativo > 0 && stationary
- **Clave_5:** REGRESO: rotativo === 0 && fueraParque

### Endpoints Backend (API)

**Estado:** WARNING

#### Hallazgos:
- ✅ kpis.ts encontrado
- ✅ Endpoint relacionado encontrado en kpis.ts
- ✅ Autenticación implementada en kpis.ts
- ✅ Filtro organizationId implementado en kpis.ts
- ✅ operationalKeys.ts encontrado
- ✅ Endpoint relacionado encontrado en operationalKeys.ts
- ✅ Autenticación implementada en operationalKeys.ts
- ✅ Filtro organizationId implementado en operationalKeys.ts
- ✅ sessionsUpload.ts encontrado
- ✅ Endpoint relacionado encontrado en sessionsUpload.ts
- ✅ Autenticación implementada en sessionsUpload.ts
- ✅ Filtro organizationId implementado en sessionsUpload.ts
- ✅ telemetry.ts encontrado
- ✅ Endpoint relacionado encontrado en telemetry.ts
- ✅ Autenticación implementada en telemetry.ts
- ✅ Filtro organizationId implementado en telemetry.ts
- ✅ stability.ts encontrado
- ✅ Endpoint relacionado encontrado en stability.ts
- ✅ Autenticación implementada en stability.ts
- ⚠️ Filtro organizationId puede estar faltando en stability.ts

### Base de Datos (Integridad, Relaciones, Índices)

**Estado:** WARNING

#### Hallazgos:
- ✅ Tabla Session: 178 registros
- ✅ Tabla GpsMeasurement: 221842 registros
- ✅ Tabla StabilityMeasurement: 2868552 registros
- ✅ Tabla RotativoMeasurement: 24685 registros
- ⚠️ Error accediendo a tabla CanMeasurement: TypeError: Cannot read properties of undefined (reading 'count')
- ✅ Tabla operational_state_segments: 4682 registros
- ✅ Tabla stability_events: 77 registros
- ✅ Sesiones con GPS: 178
- ✅ Sesiones con segmentos: 161
- ✅ No se encontraron GPS inválidos

### Frontend (Visualización, Cálculos)

**Estado:** OK

#### Hallazgos:
- ✅ components/kpi/NewExecutiveKPIDashboardReal.tsx encontrado
- ✅ components/kpi/NewExecutiveKPIDashboardReal.tsx: Usa API del backend
- ✅ components/Dashboard/ExecutiveDashboard/tabs/KPIsTab.tsx encontrado

### Exportación PDF

**Estado:** WARNING

#### Hallazgos:
- ✅ pdfExport.ts encontrado
- ⚠️ Exportación PDF para panel puede estar faltando
- ⚠️ Exportación PDF para estabilidad puede estar faltando
- ⚠️ Exportación PDF para telemetria puede estar faltando
- ⚠️ Exportación PDF para sesiones puede estar faltando

## 📐 Fórmulas Documentadas

### SI_Normalizado
SI = Math.max(0, Math.min(1, SI_raw))

### Distancia_Haversine
d = 2 * R * atan2(√a, √(1-a)) donde a = sin²(Δlat/2) + cos(lat1) * cos(lat2) * sin²(Δlon/2)

### Tiempo_Parque
SUM(durationSeconds) WHERE clave = 1

### Tiempo_Taller
SUM(durationSeconds) WHERE clave = 0

### Clave_0
TALLER: enTaller && stationary && rotativo !== 1

### Clave_1
PARQUE: enParque

### Clave_2
EMERGENCIA: rotativo > 0 && moving

### Clave_3
INCENDIO: rotativo > 0 && stationary

### Clave_5
REGRESO: rotativo === 0 && fueraParque

## ⚠️ Inconsistencias Detectadas

- ⚠️ AdvancedKPICalculationService.ts: Cálculo de distancia puede no usar Haversine
- ⚠️ calculateVehicleKPI.ts: Cálculo de distancia puede no usar Haversine
- ⚠️ Filtro organizationId puede estar faltando en stability.ts
- ⚠️ Error accediendo a tabla CanMeasurement: TypeError: Cannot read properties of undefined (reading 'count')
- ⚠️ Exportación PDF para panel puede estar faltando
- ⚠️ Exportación PDF para estabilidad puede estar faltando
- ⚠️ Exportación PDF para telemetria puede estar faltando
- ⚠️ Exportación PDF para sesiones puede estar faltando

## 💡 Recomendaciones Generales

- 🔍 Revisar que todos los servicios usen las mismas fórmulas base
- 🔍 Verificar que no haya cálculos duplicados o inconsistentes
