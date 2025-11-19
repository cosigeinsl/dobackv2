# Análisis de Diferencias en KPIs - Octubre 2025 DOBACK028

## Resumen Ejecutivo

Validación completa de KPIs desde datos crudos comparada con endpoint `/api/kpis/summary` y base de datos.

**Período:** Octubre 2025  
**Vehículo:** DOBACK028  
**Sesiones:** 140

## Diferencias Encontradas

### 1. Distancia Total (km)

| Fuente | Valor | Diferencia |
|--------|-------|------------|
| **Datos Crudos (GPS)** | 2,968.20 km | - |
| **Endpoint** | 2,886.50 km | -81.70 km (2.83%) |
| **Base de Datos (matchedDistance)** | 2,721.65 km | -246.55 km (9.07%) |

**Análisis:**
- **19 sesiones sin matchedDistance** (de 140 total)
- El endpoint probablemente usa `matchedDistance` cuando está disponible (2,721.65 km) pero luego calcula desde GPS y si la diferencia es >20%, usa GPS
- La diferencia entre endpoint (2,886.50) y cálculo desde GPS (2,968.20) puede deberse a:
  - Filtros ligeramente diferentes
  - Manejo de puntos entre sesiones
  - Límite de puntos procesados (el endpoint limita a 10,000 puntos por sesión)

**Filtros aplicados:**
- Zona Madrid: 40.15-40.80°N, -4.10 a -3.30°E
- Satélites >= 4 o null
- Saltos <= 10 km entre puntos consecutivos
- Rebotes GPS (velocidad > 160 km/h) excluidos

### 2. Horas de Conducción

| Fuente | Valor | Diferencia |
|--------|-------|------------|
| **Datos Crudos** | 34.83 h | - |
| **Endpoint** | 35.50 h | +0.67 h (1.88%) |
| **Base de Datos** | 34.83 h | 0 h |

**Análisis:**
- Calculado desde claves operacionales 2+3+5 (tiempo fuera de parque)
- Diferencia pequeña (1.88%) puede deberse a redondeo o lógica ligeramente diferente en el timeline aggregation

### 3. Velocidad Promedio

| Fuente | Valor | Diferencia |
|--------|-------|------------|
| **Datos Crudos** | 85.22 km/h | - |
| **Endpoint** | 81.20 km/h | -4.02 km/h (4.95%) |
| **Base de Datos** | 85.22 km/h | 0 km/h |

**Análisis:**
- Fórmula: `distancia / horas de conducción`
- La diferencia se debe a la diferencia en distancia y horas

### 4. Porcentaje Rotativo

| Fuente | Valor | Diferencia |
|--------|-------|------------|
| **Datos Crudos** | 57.04% | - |
| **Endpoint** | 56.90% | -0.14% (0.24%) |
| **Base de Datos** | 57.04% | 0% |

**Análisis:**
- ✅ **DIFERENCIA MÍNIMA** (0.24%) - dentro de tolerancia
- Calculado desde `rotativoMeasurement` filtrando por segmentos fuera de parque (claves 2, 3, 5)
- Usa intervalo fijo de 15 segundos por muestra
- Estado ON: `state === '1' || state === '2'`

### 5. Salidas de Emergencia

| Fuente | Valor | Diferencia |
|--------|-------|------------|
| **Datos Crudos** | 293 | - |
| **Endpoint** | 299 | +6 (2.05%) |
| **Base de Datos** | 293 | 0 |

**Análisis:**
- El endpoint cuenta **segmentos con clave 2**, no transiciones
- Diferencia de 6 segmentos puede deberse a:
  - Filtrado por fecha en el endpoint
  - Segmentos que cruzan el límite del período

### 6. Eventos de Estabilidad

| Severidad | Datos Crudos | Endpoint | BD | Estado |
|-----------|--------------|----------|----|--------|
| **Graves** | 0 | 0 | 0 | ✅ OK |
| **Moderadas** | 0 | 0 | 0 | ✅ OK |
| **Leves** | 34 | 34 | 34 | ✅ OK |

**Análisis:**
- ✅ **TODOS COINCIDEN** - eventos calculados correctamente

## Conclusiones

### KPIs 100% Validados ✅
- Eventos de estabilidad (graves, moderadas, leves)
- Porcentaje rotativo (diferencia <1%)

### KPIs con Diferencias Menores ⚠️
- **Distancia**: Diferencia 2.83% entre cálculo desde GPS y endpoint
  - **Causa probable**: Endpoint usa `matchedDistance` cuando está disponible, que puede estar desactualizado o calculado con lógica diferente
  - **Recomendación**: Verificar que `matchedDistance` se calcule con la misma lógica que el endpoint
  
- **Horas de conducción**: Diferencia 1.88%
  - **Causa probable**: Redondeo o lógica ligeramente diferente en timeline aggregation
  - **Recomendación**: Revisar lógica de timeline aggregation

- **Salidas de emergencia**: Diferencia de 6 segmentos (2.05%)
  - **Causa probable**: Filtrado por fecha o segmentos que cruzan límites
  - **Recomendación**: Verificar filtrado por fecha en el endpoint

### Recomendaciones

1. **Sincronizar cálculo de distancia**:
   - Asegurar que `matchedDistance` se calcule con la misma lógica que el endpoint
   - O hacer que el endpoint siempre calcule desde GPS (no use `matchedDistance`)

2. **Revisar timeline aggregation**:
   - Verificar que la lógica de cálculo de horas de conducción sea consistente

3. **Documentar lógica de salidas de emergencia**:
   - Clarificar si se cuentan segmentos o transiciones
   - Documentar cómo se manejan segmentos que cruzan límites de fecha

## Métodos de Cálculo Documentados

### Distancia
- **Fórmula**: Haversine entre puntos GPS consecutivos
- **Filtros**: Madrid, satélites>=4, saltos<=10km, rebotes excluidos
- **Fuente**: `gpsMeasurement` ordenado por sesión y timestamp

### Horas de Conducción
- **Fórmula**: Suma de duraciones de segmentos con claves 2, 3, 5
- **Fuente**: `operational_state_segments`

### Velocidad Promedio
- **Fórmula**: `distancia_km / horas_conduccion`
- **Nota**: Usa tiempo fuera de parque, no tiempo de movimiento

### Porcentaje Rotativo
- **Fórmula**: `(muestras_ON_fuera_parque × 15s) / tiempo_fuera_parque × 100`
- **Fuente**: `rotativoMeasurement` filtrado por segmentos fuera de parque
- **Estado ON**: `state === '1' || state === '2'`

### Salidas de Emergencia
- **Fórmula**: Conteo de segmentos con `clave === 2`
- **Fuente**: `operational_state_segments`

### Eventos de Estabilidad
- **Fórmula**: Conteo desde `stability_events` por severity
- **Clasificación**: GRAVE/CRITICAL, MODERADA, LEVE

