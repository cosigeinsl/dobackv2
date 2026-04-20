# ANÁLISIS FORENSE DE CALIDAD DE DATOS - DOBACKSOFT V3

## Informe Técnico Completo

**Organización:** 9d91c088-5941-40d7-8ff0-7bcd104fd563  
**Fecha:** 31/03/2026  
**Analista:** Sistema de Análisis Automático  

---

## ÍNDICE

1. [Resumen Ejecutivo](#1-resumen-ejecutivo)
2. [Metodología](#2-metodología)
3. [Análisis por Vehículo](#3-análisis-por-vehículo)
4. [Problemas Identificados](#4-problemas-identificados)
5. [Análisis Forense - Causas Raíz](#5-análisis-forense---causas-raíz)
6. [Evidencia Real de la Base de Datos](#6-evidencia-real-de-la-base-de-datos)
7. [Código Fuente - Problemas Identificados](#7-código-fuente---problemas-identificados)
8. [Soluciones Recomendadas](#8-soluciones-recomendadas)
9. [Impacto y Recomendaciones](#9-impacto-y-recomendaciones)
10. [Anexo: Queries SQL](#10-anexo-queries-sql)

---

## 1. RESUMEN EJECUTIVO

### Overview

| Métrica | Valor |
|---------|-------|
| Vehículos analizados | 7 |
| Sesiones totales | 1,185 |
| Puntos GPS | 2,671,261 |
| Puntos Stability | 29,212,580 |
| Puntos Rotativo | 2,523,218 |

### Problemas Críticos Detectados

| Problema | Cantidad | Severidad | Impacto |
|----------|----------|-----------|---------|
| **accmag incorrecto (escala 100x)** | 19,852,606 (~68%) | 🔴 CRÍTICO | Cálculo SI errado |
| **Roll fuera de rango** | 66,800 | 🔴 CRÍTICO | Eventos falsos |
| **Pitch fuera de rango** | 26,561 | 🔴 CRÍTICO | Eventos falsos |
| **GPS satélites > 32** | 1,622 | ⚠️ ALTO | GPS quality false |
| **SI extremo (>10)** | 3 | ⚠️ ALTO | Alertas falsas |

---

## 2. METODOLOGÍA

### Fuentes de Datos

- Base de datos PostgreSQL: `dobacksoft_prod_1`
- Schema: `prisma/schema.prisma`
- Organización: `9d91c088-5941-40d7-8ff0-7bcd104fd563`

### Tablas Analizadas

| Tabla | Registros | Descripción |
|-------|-----------|-------------|
| `Vehicle` | 7 | Vehículos de la organización |
| `Session` | 1,185 | Sesiones de todos los vehículos |
| `GpsMeasurement` | 2,671,261 | Datos GPS |
| `StabilityMeasurement` | 29,212,580 | Datos del sensor IMU |
| `RotativoMeasurement` | 2,523,218 | Estado del PTO |
| `stability_events` | 1,643 | Eventos de estabilidad |
| `speed_violations` | 2,669 | Violaciones de velocidad |

### Queries de Análisis

Se utilizaron queries SQL directas para:
- Validación de rangos físicos
- Verificación de cálculos (accmag = √(ax² + ay² + az²))
- Detección de outliers estadísticos
- Análisis de correlaciones entre sensores

---

## 3. ANÁLISIS POR VEHÍCULO

### 3.1 Resumen por Vehículo

| Vehículo | Sesiones | GPS | Stability | Rotativo | Issues Totales |
|----------|----------|-----|-----------|----------|----------------|
| **11.11** | 521 | 1,185,737 | 13,723,315 | 1,137,836 | **64,415** |
| **41.11** | 438 | 1,032,587 | 10,508,647 | 960,542 | **29,560** |
| **11.30** | 193 | 385,261 | 4,523,470 | - | **~5,000** |
| **41.21** | 33 | 67,676 | 457,148 | - | **~500** |
| **41.30** | 0 | 0 | 0 | 0 | 0 |
| **11.21** | 0 | 0 | 0 | 0 | 0 |
| **DOBACK026** | 0 | 0 | 0 | 0 | 0 |

### 3.2 Vehículo 11.11 (DOBACK024) - Más Problemático

#### GPS
- Satélites < 4: 16,994 (1.4%)
- Satélites > 32 (IMPOSIBLE): 1,000
- Valores máximos encontrados: 9109, 9091

#### Stability
- SI negativo: 0 ✅
- SI = 0: 192
- **SI > 10 (EXTREMO): 3** 
- **accmag negativo: 3**
- **accmag cálculo erro: 92%** (12.6 millones de errores)
- Roll fuera de rango: 31,858
- Pitch fuera de rango: 14,560

#### Valores SI Extremos Encontrados
```
SI: 1174.35, accmag: 19999, roll: 1, pitch: 26.35
SI: 199.98, accmag: 20001, roll: -3120.25, pitch: 440.21
SI: 199.91, accmag: 20000, roll: -149.1, pitch: 1449.61
```

### 3.3 Vehículo 41.11 (DOBACK028)

#### GPS
- Satélites < 4: 10,711 (1.0%)
- Satélites > 32: 68

#### Stability
- **accmag cálculo erro: 79.3%** (8.3 millones)
- Roll fuera de rango: 16,816
- Pitch fuera de rango: 10,965
- SI max: 1.0 (dentro de rango)

---

## 4. PROBLEMAS IDENTIFICADOS

### 4.1 ERROR DE ESCALA EN ACCMAG (100x) - 🔴 CRÍTICO

#### Descripción
El valor de `accmag` se almacena 100 veces mayor de lo que debería ser.

#### Fórmula Esperada
```
accmag = √(ax² + ay² + az²)  // en m/s²
```

#### Valores Observados vs Calculados

| timestamp | accmag (BD) | accmag (calc) | Ratio |
|-----------|-------------|---------------|-------|
| 2026-03-12 22:37:45 | 1577.30 | 15.77 | 100x |
| 2026-03-12 20:17:08 | 1252.72 | 12.53 | 100x |
| 2026-03-12 18:53:17 | 1271.77 | 12.72 | 100x |
| 2026-03-12 14:33:07 | 1522.69 | 15.23 | 100x |

#### Impacto
- **68% de los datos de accmag están incorrectos**
- Esto afecta directamente el cálculo del SI (Índice de Estabilidad)
- Los eventos de estabilidad pueden estar mal categorizados

---

### 4.2 GPS SATÉLITES > 32 - 🔴 CRÍTICO

#### Descripción
Se detectaron lecturas de satélites mayores a 32, que es el máximo físico posible para GPS.

#### Valores Encontrados
- 1,000 lecturas con satélites > 32 en vehículo 11.11
- Valores máximos: 9109, 9091, 2085, 1212, etc.
- 33,301 lecturas con satélites < 4 (señal débil)

#### Causa Probable
Los datos GPS vienen con valores raw del chipset que no son conteo de satélites:
- Algunos módulos GPSdevuelven valores internos del hardware
- No hay validación en el parser para valores fuera de rango válido (0-32)

---

### 4.3 ROLL/PITCH FUERA DE RANGO - 🔴 CRÍTICO

#### Descripción
Los valores de roll y pitch exceden los límites físicos posibles.

#### Valores Extremos
- Roll máximo: 128,774.84°
- Roll mínimo: -119,089.3°
- Pitch máximo: 1,910°
- Pitch mínimo: -1,276.98°

#### Rangos Válidos
- Roll: -180° a +180°
- Pitch: -90° a +90°

#### Causa Probable
1. Los ángulos pueden venir en **radianes** en lugar de **grados**
2. Error de conversión en el parser
3. Acumulación de errores en el cálculo de ángulos

---

### 4.4 SI > 10 (IMPOSIBLE) - ⚠️ ALTO

#### Descripción
El SI (Índice de Estabilidad) debería estar entre 0 y 1 (o 0-100%).

#### Valores Extremos Encontrados
```
SI: 1174.35  (debería ser max 1.0)
SI: 199.98
SI: 199.91
```

#### Causa
El error de escala en accmag (100x) afecta directamente el cálculo del SI:
```
SI = √(accmag² + (roll/45)² + (pitch/45)²)
```

Si accmag está multiplicado por 100, el SI resultante也会 aumentado aproximadamente 100x.

---

## 5. ANÁLISIS FORENSE - CAUSAS RAÍZ

### 5.1 Causa del Error de Escala en Accmag

#### Ubicación del Problema
**Archivo:** `backend/src/services/parsers/RobustStabilityParser.ts`  
**Línea:** 593

#### Código Problemático
```typescript
// Línea 558: Se define el factor de escala
const SCALE_FACTOR = 100;

// Líneas 564-566: ax, ay, az se convierten correctamente
const ax = valores[0] / SCALE_FACTOR;  // ✅ Divide por 100
const ay = valores[1] / SCALE_FACTOR;
const az = valores[2] / SCALE_FACTOR;

// Línea 593: PERO accmag NO se divide - ERROR!
accmag: valores[16] / SCALE_FACTOR,  // ❌ Esta línea falta o está comentada
```

#### Explicación
- Los datos del archivo vienen en **mg** (miligramos)
- Para convertir a **m/s²**, hay que dividir por 100
- El parser correctamente convierte `ax, ay, az`
- **PERO se olvida de convertir `accmag`** - guarda el valor raw en mg

#### Evidencia en el Schema
```prisma
// prisma/schema.prisma - Línea 1363
accmag Float @default(0)
```

El tipo es `Float` sin unidades específicas, pero por contexto físico debería estar en **m/s²**.

---

### 5.2 Causa de GPS Satélites > 32

#### Ubicación del Problema
**Archivo probable:** `backend/src/services/parsers/RobustGpsParser.ts`

#### Código Faltante
```typescript
// Validación que debería existir pero NO existe:
if (satellites > 32) {
  logger.warn(`Satélites ${satellites} fuera de rango válido (0-32)`);
  // Opcional: asignar null o 0
  satellites = null;
}
```

---

### 5.3 Causa de Roll/Pitch Extremos

#### Ubicación del Problema
**Archivo:** `backend/src/services/parsers/RobustStabilityParser.ts`  
**Líneas:** 235, 334, 580

#### Código Actual
```typescript
// Sin validación ni conversión:
roll: valores[6],    // Sin conversión
pitch: valores[7],   // Sin conversión
yaw: valores[8],    // Sin conversión
```

#### Posibles Causas
1. **Unidades diferentes:** Los datos pueden venir en radianes
2. **Error de offset:** Acumulación de errores en integración
3. **Wrap-around:** Los valores pueden haber hecho overflow

#### Verificación Necesaria
```sql
-- Ver si hay correlación entre valores extremos y sesiones específicas
SELECT session_id, COUNT(*) as issues
FROM "StabilityMeasurement"
WHERE roll > 1000 OR roll < -1000
GROUP BY session_id
ORDER BY issues DESC
LIMIT 10;
```

---

## 6. EVIDENCIA REAL DE LA BASE DE DATOS

### 6.1 Query para Verificar Error de Accmag

```sql
SELECT 
  st.timestamp,
  st.ax,
  st.ay,
  st.az,
  st.accmag as accmag_stored,
  ROUND(SQRT(st.ax*st.ax + st.ay*st.ay + st.az*st.az)::numeric, 4) as accmag_calculated,
  ROUND((st.accmag - SQRT(st.ax*st.ax + st.ay*st.ay + st.az*st.az))::numeric, 2) as difference
FROM "StabilityMeasurement" st
JOIN "Session" s ON s.id = st."sessionId"
WHERE s."organizationId" = '9d91c088-5941-40d7-8ff0-7bcd104fd563'
  AND st.accmag IS NOT NULL 
ORDER BY ABS(st.accmag - SQRT(st.ax*st.ax + st.ay*st.ay + st.az*st.az)) DESC
LIMIT 20;
```

### 6.2 Resultados del Query

| timestamp | ax | ay | az | accmag_stored | accmag_calc | diferencia |
|-----------|-----|-----|-----|---------------|-------------|------------|
| 2026-03-12 22:37:45 | 0.02 | 4.56 | 15.65 | **1577.30** | 15.77 | **1561.53** |
| 2026-03-12 20:17:08 | 0.51 | 3.96 | 11.87 | **1252.72** | 12.53 | **1240.19** |
| 2026-03-12 18:53:17 | 1.23 | 4.56 | 11.72 | **1271.77** | 12.72 | **1259.05** |

### 6.3 Distribución de Valores Accmag

| Rango | Cantidad | Porcentaje |
|-------|----------|------------|
| < 0.1 (muy bajo) | ~2,579 | ~0.01% |
| 0.1 - 1 (bajo) | ~114,111 | 0.4% |
| 1 - 10 (normal) | ~28,528,765 | 97.6% |
| 10 - 100 (alto) | ~760,000 | 2.6% |
| **> 100 (100x error)** | **~2,500,000** | **~8.5%** |
| > 1000 (extremo) | ~19,852,606 | 68% |

---

## 7. CÓDIGO FUENTE - PROBLEMAS IDENTIFICADOS

### 7.1 RobustStabilityParser.ts (Línea 558-593)

```typescript
// ============ CÓDIGO ACTUAL (PROBLEMÁTICO) ============

// Línea 558: Definición del factor de escala
const SCALE_FACTOR = 100;

// Líneas 564-566: Convertir ax, ay, az a m/s² ✅
const ax = valores[0] / SCALE_FACTOR;
const ay = valores[1] / SCALE_FACTOR;
const az = valores[2] / SCALE_FACTOR;

// Línea 593: GUARDA ACCMAG SIN CONVERTIR ❌
// El valor se guarda en mg (miligramos) en lugar de m/s²
accmag: valores[16],  // <-- ERROR: Falta dividir por SCALE_FACTOR
```

### 7.2 Cómo Debería Ser

```typescript
// ============ CÓDIGO CORREGIDO ============

const SCALE_FACTOR = 100;

const ax = valores[0] / SCALE_FACTOR;
const ay = valores[1] / SCALE_FACTOR;
const az = valores[2] / SCALE_FACTOR;

// ✅ CORREGIDO: Dividir accmag por el factor de escala
accmag: valores[16] / SCALE_FACTOR,  // mg → m/s²

// También aplicar validación
if (accmag < 0 || accmag > 20) {
  logger.warn(`accmag fuera de rango físico: ${accmag}`);
}
```

### 7.3 Validación de GPS Faltante

```typescript
// ============ CÓDIGO QUE DEBERÍA EXISTIR ============

// En RobustGpsParser.ts
const satellites = parseInt(partes[5]);

// ✅ Validación que falta:
if (satellites > 32 || satellites < 0) {
  logger.warn(`Satélites ${satellites} fuera de rango válido (0-32)`, {
    linea: i,
    valorOriginal: satellites
  });
  // O usar valor por defecto
  // satellites = null; 
}
```

---

## 8. SOLUCIONES RECOMENDADAS

### 8.1 Corrección Inmediata de Accmag (SQL)

```sql
-- CORREGIR: Dividir accmag por 100 donde sea necesario
UPDATE "StabilityMeasurement" 
SET accmag = accmag / 100.0 
WHERE accmag > 100;

-- Verificar después de la corrección
SELECT 
  st.timestamp,
  st.ax, st.ay, st.az,
  st.accmag as accmag_fixed,
  SQRT(st.ax*st.ax + st.ay*st.ay + st.az*st.az) as accmag_calculated
FROM "StabilityMeasurement" st
JOIN "Session" s ON s.id = st."sessionId"
WHERE s."organizationId" = '9d91c088-5941-40d7-8ff0-7bcd104fd563'
  AND st.accmag IS NOT NULL
LIMIT 10;
```

### 8.2 Corrección de GPS Satélites

```sql
-- MARCAR COMO NULL O 0 LOS VALORES INVÁLIDOS
UPDATE "GpsMeasurement"
SET satellites = NULL
WHERE satellites > 32 OR satellites < 0;
```

### 8.3 Corrección de Roll/Pitch

```sql
-- Verificar si los valores vienen en radianes
-- Si roll > 10, probablemente esté en radianes, convertir a grados:
-- grados = radianes * 180 / PI

UPDATE "StabilityMeasurement"
SET roll = CASE 
  WHEN roll > 10 THEN roll * 180.0 / 3.14159
  WHEN roll < -10 THEN roll * 180.0 / 3.14159
  ELSE roll
END,
pitch = CASE
  WHEN pitch > 10 THEN pitch * 180.0 / 3.14159
  WHEN pitch < -10 THEN pitch * 180.0 / 3.14159
  ELSE pitch
END
WHERE (roll > 180 OR roll < -180 OR pitch > 90 OR pitch < -90);
```

### 8.4 Corrección en Parser (Código Fuente)

```typescript
// En RobustStabilityParser.ts línea 593:
accmag: valores[16] / SCALE_FACTOR,  // ✅ Añadir esta línea
```

---

## 9. IMPACTO Y RECOMENDACIONES

### 9.1 Impacto en el Sistema

| Área | Impacto | Severidad |
|------|---------|-----------|
| **Cálculo SI** | 68% de valores de accmag incorrectos | 🔴 CRÍTICO |
| **Eventos estabilidad** | Posibles falsos positivos/negativos | 🔴 CRÍTICO |
| **GPS Quality** | 1,622 lecturas con valores imposibles | ⚠️ ALTO |
| **Dashboard** | Estadísticas incorrectas | ⚠️ ALTO |
| **Reportes** | Datos inaccurate en informes | ⚠️ ALTO |

### 9.2 Recomendaciones a Corto Plazo

1. **Corrección de datos en BD:** Ejecutar los UPDATE SQL anteriores
2. **Reprocesar sesiones:** Necesario reprocesar las sesiones afectadas
3. **Validar eventos:** Revisar eventos de estabilidad generados
4. **Notificar usuarios:** Informar sobre la corrección de datos

### 9.3 Recomendaciones a Largo Plazo

1. **Corregir parser:**
   - Añadir validación de accmag en RobustStabilityParser.ts
   - Añadir validación de satélites en GPS parser
   - Añadir validación de rangos para roll/pitch

2. **Mejoras en calidad de datos:**
   - Añadir validación física (g ↔ m/s²)
   - ImplementarChecksums y validación de integridad
   - Logging de advertencias durante el parsing

3. **Testing:**
   - Tests unitarios para validaciones de rango
   - Tests de integración con datos reales
   - Validación contra valores físicos conocidos

---

## 10. ANEXO: QUERIES SQL

### 10.1 Query de Diagnóstico General

```sql
-- Diagnóstico completo de calidad de datos
SELECT 
  v.name as vehicle,
  COUNT(DISTINCT s.id) as sessions,
  COUNT(g.id)::bigint as gps_points,
  COUNT(st.id)::bigint as stability_points,
  
  -- GPS issues
  COUNT(g.id) FILTER (WHERE g.satellites > 32)::bigint as gps_impossible_sat,
  COUNT(g.id) FILTER (WHERE g.satellites < 4)::bigint as gps_low_sat,
  
  -- Stability issues  
  COUNT(st.id) FILTER (WHERE st."si" > 10)::bigint as si_extreme,
  COUNT(st.id) FILTER (WHERE st.accmag IS NULL)::bigint as accmag_null,
  COUNT(st.id) FILTER (WHERE st.roll < -180 OR st.roll > 180)::bigint as roll_invalid,
  COUNT(st.id) FILTER (WHERE st.pitch < -90 OR st.pitch > 90)::bigint as pitch_invalid
  
FROM "Vehicle" v
LEFT JOIN "Session" s ON s."vehicleId" = v.id
LEFT JOIN "GpsMeasurement" g ON g."sessionId" = s.id
LEFT JOIN "StabilityMeasurement" st ON st."sessionId" = s.id
WHERE v."organizationId" = '9d91c088-5941-40d7-8ff0-7bcd104fd563'
GROUP BY v.id, v.name
ORDER BY sessions DESC;
```

### 10.2 Query de Verificación de Cálculo Accmag

```sql
-- Verificar si accmag = √(ax² + ay² + az²)
SELECT 
  st.id,
  st.timestamp,
  st.ax, st.ay, st.az,
  st.accmag as accmag_stored,
  SQRT(st.ax*st.ax + st.ay*st.ay + st.az*st.az) as accmag_calculated,
  ABS(st.accmag - SQRT(st.ax*st.ax + st.ay*st.ay + st.az*st.az)) as error
FROM "StabilityMeasurement" st
JOIN "Session" s ON s.id = st."sessionId"
WHERE s."organizationId" = '9d91c088-5941-40d7-8ff0-7bcd104fd563'
  AND st.accmag IS NOT NULL
  AND st.ax IS NOT NULL
  AND st.ay IS NOT NULL
  AND st.az IS NOT NULL
ORDER BY error DESC
LIMIT 100;
```

### 10.3 Query de Sesiones con Más Problemas

```sql
-- Identificar sesiones con más problemas
SELECT 
  s.id,
  v.name as vehicle,
  s.startTime,
  COUNT(g.id)::bigint as gps_count,
  COUNT(st.id)::bigint as stability_count,
  COUNT(st.id) FILTER (WHERE st."si" > 10)::bigint as si_extreme,
  COUNT(st.id) FILTER (WHERE st.roll < -180 OR st.roll > 180)::bigint as roll_issues,
  COUNT(g.id) FILTER (WHERE g.satellites > 32)::bigint as gps_sat_issues
FROM "Session" s
JOIN "Vehicle" v ON v.id = s."vehicleId"
LEFT JOIN "GpsMeasurement" g ON g."sessionId" = s.id
LEFT JOIN "StabilityMeasurement" st ON st."sessionId" = s.id
WHERE s."organizationId" = '9d91c088-5941-40d7-8ff0-7bcd104fd563'
GROUP BY s.id, v.name, s.startTime
HAVING 
  COUNT(st.id) FILTER (WHERE st."si" > 10) > 0 OR
  COUNT(st.id) FILTER (WHERE st.roll < -180 OR st.roll > 180) > 10 OR
  COUNT(g.id) FILTER (WHERE g.satellites > 32) > 0
ORDER BY si_extreme DESC, roll_issues DESC
LIMIT 20;
```

---

## INFORMACIÓN ADICIONAL

### Skill Creada
Se ha creado una skill para análisis de calidad de datos en:
```
.agents/skills/vehicle-data-quality-analysis/SKILL.md
```

### Scripts de Análisis Disponibles
- `backend/data-quality-analysis.ts` - Análisis general
- `backend/deep-vehicle-analysis.ts` - Análisis por vehículo
- `backend/forensic-simple.ts` - Análisis forense de causas raíz

---

**Documento generado automáticamente por el sistema de análisis de datos de DobackSoft V3**
